"""Run one isolated Windows BDS test with a job-wide 4 GiB commit ceiling."""

import argparse
import contextlib
import csv
import ctypes as ct
from ctypes import wintypes as wt
import msvcrt
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import threading
import time
import _winapi


MIB = 1024 * 1024
LIMIT = 4096 * MIB
MUTEX_NAME = r"Global\BDSX.IsolatedBedrockServerTest"
STARTED = re.compile(rb"\[[^\r\n\]]{1,100} INFO\] Server started\.(?:\x1b\[[\d;]*m)*\r?\n")
KERNEL = ct.WinDLL("kernel32", use_last_error=True)


def api(name, result, *params):
    func = getattr(KERNEL, name)
    func.argtypes, func.restype = params, result
    return func


class BasicLimits(ct.Structure):
    _fields_ = [
        ("process_time", ct.c_int64), ("job_time", ct.c_int64), ("flags", wt.DWORD),
        ("min_working_set", ct.c_size_t), ("max_working_set", ct.c_size_t),
        ("active_processes", wt.DWORD), ("affinity", ct.c_size_t),
        ("priority", wt.DWORD), ("scheduling", wt.DWORD),
    ]


class ExtendedLimits(ct.Structure):
    _fields_ = [
        ("basic", BasicLimits), ("io_counters", ct.c_uint64 * 6),
        ("process_memory", ct.c_size_t), ("job_memory", ct.c_size_t),
        ("peak_process_memory", ct.c_size_t), ("peak_job_memory", ct.c_size_t),
    ]


class PortAssociation(ct.Structure):
    _fields_ = [("key", ct.c_void_p), ("port", wt.HANDLE)]


create_mutex = api("CreateMutexW", wt.HANDLE, ct.c_void_p, wt.BOOL, wt.LPCWSTR)
release_mutex = api("ReleaseMutex", wt.BOOL, wt.HANDLE)
create_job = api("CreateJobObjectW", wt.HANDLE, ct.c_void_p, wt.LPCWSTR)
set_job = api("SetInformationJobObject", wt.BOOL, wt.HANDLE, ct.c_int, ct.c_void_p, wt.DWORD)
query_job = api("QueryInformationJobObject", wt.BOOL, wt.HANDLE, ct.c_int, ct.c_void_p, wt.DWORD, ct.c_void_p)
assign = api("AssignProcessToJobObject", wt.BOOL, wt.HANDLE, wt.HANDLE)
terminate_job = api("TerminateJobObject", wt.BOOL, wt.HANDLE, wt.UINT)
resume = api("ResumeThread", wt.DWORD, wt.HANDLE)
create_port = api("CreateIoCompletionPort", wt.HANDLE, wt.HANDLE, wt.HANDLE, ct.c_size_t, wt.DWORD)
next_event = api("GetQueuedCompletionStatus", wt.BOOL, wt.HANDLE, ct.POINTER(wt.DWORD),
                 ct.POINTER(ct.c_size_t), ct.POINTER(ct.c_void_p), wt.DWORD)


def checked(value):
    if not value:
        raise ct.WinError(ct.get_last_error())
    return value


@contextlib.contextmanager
def single_server():
    handle = checked(create_mutex(None, False, MUTEX_NAME))
    try:
        status = _winapi.WaitForSingleObject(handle, 0)
        if status == 258:
            raise RuntimeError("Another guarded BDS test owns the machine-wide mutex")
        if status not in (0, 128):  # acquired or abandoned by an exited supervisor
            raise RuntimeError(f"Could not acquire the BDS test mutex ({status})")
        try:
            tasklist = Path(os.environ["SystemRoot"], "System32", "tasklist.exe")
            listing = subprocess.check_output([str(tasklist), "/FO", "CSV", "/NH"], timeout=10,
                                              creationflags=subprocess.CREATE_NO_WINDOW)
            for row in csv.reader(listing.decode("mbcs", errors="replace").splitlines()):
                if row and row[0].casefold() == "bedrock_server.exe":
                    raise RuntimeError(f"A BDS process is already running (PID {row[1]})")
            yield
        finally:
            checked(release_mutex(handle))
    finally:
        _winapi.CloseHandle(handle)


def configure_job(cleanup, limit):
    job = checked(create_job(None, None))
    cleanup.callback(_winapi.CloseHandle, job)
    limits = ExtendedLimits()
    # JOB_OBJECT_LIMIT_{PROCESS_MEMORY, JOB_MEMORY, KILL_ON_JOB_CLOSE}
    limits.basic.flags = 0x100 | 0x200 | 0x2000
    limits.process_memory = limits.job_memory = limit
    checked(set_job(job, 9, ct.byref(limits), ct.sizeof(limits)))
    port = checked(create_port(wt.HANDLE(-1), None, 0, 1))
    cleanup.callback(_winapi.CloseHandle, port)
    association = PortAssociation(1, port)
    checked(set_job(job, 7, ct.byref(association), ct.sizeof(association)))
    return job, port


def memory_limit_event(port):
    code, key, extra = wt.DWORD(), ct.c_size_t(), ct.c_void_p()
    while next_event(port, ct.byref(code), ct.byref(key), ct.byref(extra), 0):
        if code.value in (9, 10):  # JOB_OBJECT_MSG_{PROCESS,JOB}_MEMORY_LIMIT
            return True
    if ct.get_last_error() != 258:  # WAIT_TIMEOUT means the port has no more messages
        raise ct.WinError(ct.get_last_error())
    return False


def run(exe, args, cwd, log, timeout, stop_on_start, limit=LIMIT, stop_delay=0):
    if not 0 < limit <= LIMIT or not 0 < timeout <= 300:
        raise ValueError("Use up to 4 GiB of commit and a timeout of 1 to 300 seconds")
    if not 0 <= stop_delay < timeout or (stop_delay and not stop_on_start):
        raise ValueError("--stop-delay requires --stop-on-start and must be shorter than the timeout")
    with single_server(), contextlib.ExitStack() as cleanup:
        job, port = configure_job(cleanup, limit)
        read_fd, write_fd = os.pipe()
        read_end = cleanup.enter_context(os.fdopen(read_fd, "rb", buffering=0))
        write_end = cleanup.enter_context(os.fdopen(write_fd, "wb", buffering=0))
        output = cleanup.enter_context(open(log, "xb", buffering=0))
        tail = cleanup.enter_context(open(log, "rb", buffering=0))
        stdin_handle = msvcrt.get_osfhandle(read_end.fileno())
        log_handle = msvcrt.get_osfhandle(output.fileno())
        startup = subprocess.STARTUPINFO()
        startup.dwFlags = subprocess.STARTF_USESTDHANDLES
        startup.hStdInput, startup.hStdOutput, startup.hStdError = stdin_handle, log_handle, log_handle
        startup.lpAttributeList = {"handle_list": [stdin_handle, log_handle]}
        for handle in startup.lpAttributeList["handle_list"]:
            os.set_handle_inheritable(handle, True)
        # Keep the primary thread handle to resume only after successful assignment.
        process, thread, pid, _ = _winapi.CreateProcess(
            str(exe), subprocess.list2cmdline([str(exe), *args]), None, None, True,
            subprocess.CREATE_NO_WINDOW | 0x4, None, str(cwd), startup)
        cleanup.callback(_winapi.CloseHandle, process)
        cleanup.callback(_winapi.CloseHandle, thread)
        assigned = False
        peak = 0
        try:
            checked(assign(job, process))
            assigned = True
            read_end.close()
            os.set_handle_inheritable(log_handle, False)
            if resume(thread) == 0xffffffff:
                raise ct.WinError(ct.get_last_error())
            deadline = time.monotonic() + timeout
            carry = b""
            stop_sent = False
            stop_at = None
            usage = ExtendedLimits()
            while True:
                checked(query_job(job, 9, ct.byref(usage), ct.sizeof(usage), None))
                peak = max(peak, usage.peak_job_memory)
                if memory_limit_event(port) or peak >= limit * 39 // 40:
                    print("Guard stopped the job at the memory limit", file=sys.stderr)
                    return 125
                if time.monotonic() >= deadline:
                    print("Guard stopped the job at its time limit", file=sys.stderr)
                    return 124
                if os.fstat(output.fileno()).st_size > 32 * MIB:
                    print("Guard stopped the job at its log limit", file=sys.stderr)
                    return 125
                if stop_on_start and not stop_sent:
                    if stop_at is None:
                        chunk = carry + tail.read(64 * 1024)
                        if STARTED.search(chunk):
                            stop_at = time.monotonic() + stop_delay
                        carry = chunk[-160:]
                    if stop_at is not None and time.monotonic() >= stop_at:
                        write_end.write(b"stop\r\n")
                        stop_sent = True
                if _winapi.WaitForSingleObject(process, 50) == 0:
                    result = _winapi.GetExitCodeProcess(process)
                    if stop_on_start and not stop_sent and result == 0:
                        print("Server exited before the requested start/stop cycle", file=sys.stderr)
                        return 125
                    return result
        finally:
            if assigned:
                checked(terminate_job(job, 125))  # also reap descendants left by an exited main process
            else:
                _winapi.TerminateProcess(process, 125)
            _winapi.WaitForSingleObject(process, _winapi.INFINITE)
            if assigned:
                final_usage = ExtendedLimits()
                checked(query_job(job, 9, ct.byref(final_usage), ct.sizeof(final_usage), None))
                peak = max(peak, final_usage.peak_job_memory)
            print(f"Guard PID {pid}, peak job commit {peak / MIB:.1f} MiB, log {log}", file=sys.stderr)


def copy_output(source, screen, log):
    """Copies what the server prints to the screen and to the transcript until the server closes its end."""
    with source:
        while True:
            chunk = source.read(64 * 1024)
            if not chunk:
                return
            for target in (screen, log):
                with contextlib.suppress(OSError, ValueError):  # a closed screen must not stop the transcript
                    target.write(chunk)
                    target.flush()


def run_interactive(exe, args, cwd, log, limit=LIMIT):
    """Run the server on this console for a person: the same job-wide ceiling and no time limit.

    The input is the console itself. The output goes through a pipe, so that everything on the screen is also
    appended to the transcript.
    """
    with single_server(), contextlib.ExitStack() as cleanup:
        job, port = configure_job(cleanup, limit)
        # The server owns Ctrl+C: it saves and stops by itself, and this supervisor waits for it.
        previous = signal.signal(signal.SIGINT, signal.SIG_IGN)
        cleanup.callback(signal.signal, signal.SIGINT, previous)
        transcript = cleanup.enter_context(open(log, "ab", buffering=0))
        transcript.write(f"\n===== {time.strftime('%Y-%m-%d %H:%M:%S')} {exe} {' '.join(args)} =====\n".encode())
        with contextlib.suppress(OSError):
            os.system("")  # lets a classic console window show the colours the server prints
        read_fd, write_fd = os.pipe()
        read_end = os.fdopen(read_fd, "rb", buffering=0)
        write_end = cleanup.enter_context(os.fdopen(write_fd, "wb", buffering=0))
        stdin_handle = msvcrt.get_osfhandle(sys.stdin.fileno())
        output_handle = msvcrt.get_osfhandle(write_end.fileno())
        startup = subprocess.STARTUPINFO()
        startup.dwFlags = subprocess.STARTF_USESTDHANDLES
        startup.hStdInput, startup.hStdOutput, startup.hStdError = stdin_handle, output_handle, output_handle
        startup.lpAttributeList = {"handle_list": [stdin_handle, output_handle]}
        for handle in startup.lpAttributeList["handle_list"]:
            os.set_handle_inheritable(handle, True)
        # Created suspended, and resumed only once it is in the job.
        process, thread, pid, _ = _winapi.CreateProcess(
            str(exe), subprocess.list2cmdline([str(exe), *args]), None, None, True, 0x4, None, str(cwd), startup)
        cleanup.callback(_winapi.CloseHandle, process)
        cleanup.callback(_winapi.CloseHandle, thread)
        # The pipe ends when the server exits, because this process no longer holds the writing end.
        write_end.close()
        copier = threading.Thread(target=copy_output, args=(read_end, sys.stdout.buffer, transcript), daemon=True)
        copier.start()
        assigned = False
        peak = 0
        try:
            checked(assign(job, process))
            assigned = True
            if resume(thread) == 0xffffffff:
                raise ct.WinError(ct.get_last_error())
            usage = ExtendedLimits()
            while _winapi.WaitForSingleObject(process, 100) != 0:
                checked(query_job(job, 9, ct.byref(usage), ct.sizeof(usage), None))
                peak = max(peak, usage.peak_job_memory)
                if memory_limit_event(port) or peak >= limit * 39 // 40:
                    print("Guard stopped the job at the memory limit", file=sys.stderr)
                    return 125
            return _winapi.GetExitCodeProcess(process)
        finally:
            if assigned:
                checked(terminate_job(job, 125))
            else:
                _winapi.TerminateProcess(process, 125)
            _winapi.WaitForSingleObject(process, _winapi.INFINITE)
            if assigned:
                final_usage = ExtendedLimits()
                checked(query_job(job, 9, ct.byref(final_usage), ct.sizeof(final_usage), None))
                peak = max(peak, final_usage.peak_job_memory)
            copier.join(10)
            summary = f"Guard PID {pid}, peak job commit {peak / MIB:.1f} MiB, transcript {log}"
            transcript.write((summary + "\n").encode())
            print(summary, file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--server-dir", type=Path, help="isolated directory containing bedrock_server.exe")
    parser.add_argument("--log", type=Path, help="new output file; with --interactive, the transcript to append to")
    parser.add_argument("--interactive", action="store_true",
                        help="play on this console under the same ceiling, with no time limit; the server "
                             "directory defaults to the one of this project and the transcript to "
                             "bdsx-console.log in the project")
    parser.add_argument("--timeout", type=int, default=60)
    parser.add_argument("--stop-on-start", action="store_true", help="send stop after the native startup log line")
    parser.add_argument("--stop-delay", type=int, default=0, help="seconds to run after startup before sending stop")
    parser.add_argument("args", nargs="*", help="arguments to BDS (default: ..)")
    opts = parser.parse_args()
    project = Path(__file__).resolve().parents[1]
    if opts.interactive:
        if opts.stop_on_start or opts.stop_delay:
            parser.error("--interactive takes no --stop-on-start or --stop-delay")
        cwd = (opts.server_dir or project / "bedrock_server").resolve(strict=True)
        log = (opts.log or project / "bdsx-console.log").resolve()
        return run_interactive((cwd / "bedrock_server.exe").resolve(strict=True), opts.args or [".."], cwd, log)
    if opts.server_dir is None or opts.log is None:
        parser.error("--server-dir and --log are required")
    cwd = opts.server_dir.resolve(strict=True)
    if (project / ".git").exists() and cwd == (project / "bedrock_server").resolve():
        parser.error("Use an isolated server directory to protect the workspace world and cache")
    return run((cwd / "bedrock_server.exe").resolve(strict=True), opts.args or [".."], cwd,
               opts.log.resolve(), opts.timeout, opts.stop_on_start, stop_delay=opts.stop_delay)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as err:
        sys.exit(f"BDS guard: {err}")
