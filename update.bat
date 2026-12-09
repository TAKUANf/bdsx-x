@echo off
setlocal EnableExtensions

rem BDSX-X update. A double click is enough; stop the server of this folder first.
rem   1. It takes the newest version of the project from the repository this folder was
rem      cloned from (git pull).
rem   2. It runs "npm i". That installs the npm packages and, when the project now asks for
rem      other versions, Bedrock Dedicated Server and the BDSX core.
rem   3. It says what changed.
rem Worlds, server.properties, the allow list and permissions.json are kept.
rem
rem Usage:  update.bat [--no-pull]
rem         --no-pull  leaves step 1 out. bdsx.bat calls it this way, so that starting the
rem                    server never moves the project to another version.
rem
rem   BDSX_UPDATE_NOPAUSE  set to 1 to never wait for a key at the end
rem   BDSX_UPDATE_NOTES    the page that the last line points to

if not defined BDSX_UPDATE_NOTES set "BDSX_UPDATE_NOTES=https://github.com/TAKUANf/bdsx-x/releases"

set "RC=1"
cd /d "%~dp0"

set "BDSX_UPD_PULL=yes"
if /i "%~1"=="--no-pull" set "BDSX_UPD_PULL=no"
set "BDSX_UPD_OLD_REV="

rem ---------------------------------------------------------------- node.js
where node >nul 2>&1
if errorlevel 1 goto :no_node
where npm >nul 2>&1
if errorlevel 1 goto :no_node

rem ---------------------------------------------------------------- the server must not be running
rem a program that runs cannot be opened for writing; nothing is written here
if not exist "bedrock_server\bedrock_server.exe" goto :server_stopped
2>nul ( >>"bedrock_server\bedrock_server.exe" (call ) ) || goto :server_running
:server_stopped

rem ---------------------------------------------------------------- step 1: the project
if "%BDSX_UPD_PULL%"=="no" goto :install
if not exist ".git" goto :no_repo
where git >nul 2>&1
if errorlevel 1 goto :no_git
git rev-parse --abbrev-ref --symbolic-full-name @{u} >nul 2>&1
if errorlevel 1 goto :no_upstream
for /f "delims=" %%r in ('git rev-parse --short HEAD 2^>nul') do set "BDSX_UPD_OLD_REV=%%r"

rem npm writes package-lock.json again on some of its versions. Nobody edits that file by hand,
rem so when package.json is untouched, the project's copy comes back and cannot stop the pull.
git diff --quiet -- package.json >nul 2>&1
if errorlevel 1 goto :pull
git diff --quiet -- package-lock.json >nul 2>&1
if not errorlevel 1 goto :pull
git checkout -- package-lock.json >nul 2>&1
echo [update] package-lock.json had been rewritten by npm; the project's copy is back.

:pull
echo [update] Step 1 of 2: the newest version of the project (git pull)
rem git pull can replace this very file, and cmd.exe reads a batch file line by line while it
rem runs it. So nothing below is relied on after the pull: the same line jumps to the label
rem :install, which cmd.exe looks up in the file as it is then.
git pull --ff-only && (set "BDSX_UPD_PULL=done" & goto :install) || goto :pull_failed

:pull_failed
echo.
echo [update] git pull did not work, so nothing was updated. Git says why in the lines above.
echo [update] The usual cases:
echo [update]   - No connection to the repository: try again later.
echo [update]   - "Your local changes ... would be overwritten": you changed a file that the
echo [update]     update changes too. Run "git stash", then update.bat again, then
echo [update]     "git stash pop" to get your changes back.
echo [update]   - "Not possible to fast-forward": this folder has commits of its own. Bring the
echo [update]     update in yourself with "git pull --no-rebase" or "git pull --rebase".
echo [update] To install only what this folder asks for now, run: update.bat --no-pull
set "RC=1"
goto :finish

:no_repo
echo [update] This folder has no git history: it was installed as a zip. The project files
echo [update] cannot be updated here and stay as they are.
echo [update] For a newer project, install git (https://git-scm.com/download), run
echo [update] installer.bat in a new folder and move your worlds, settings and code there.
set "BDSX_UPD_PULL=skipped"
goto :install

:no_git
echo [update] git was not found, so the project files stay as they are.
echo [update] Install it from https://git-scm.com/download (or run: winget install Git.Git),
echo [update] open a new window and run update.bat again.
set "BDSX_UPD_PULL=skipped"
goto :install

:no_upstream
echo [update] This folder does not follow a branch of a repository (git has no upstream for
echo [update] it), so there is nothing to pull and the project files stay as they are.
set "BDSX_UPD_PULL=skipped"
goto :install

:server_running
echo [update] bedrock_server.exe of this folder is in use: the server seems to be running.
echo [update] Stop it (type "stop" in its window) and run update.bat again.
set "RC=1"
goto :finish

:no_node
echo [update] node.js with npm is needed and was not found.
echo [update] Install the LTS version from https://nodejs.org/
echo [update] (or run:  winget install OpenJS.NodeJS.LTS ), open a new window and run update.bat again.
set "RC=1"
goto :finish

rem ---------------------------------------------------------------- step 2: npm packages, the server, the core
rem The update.bat of the version before continues here after its git pull. Keep this label, and
rem keep reading BDSX_UPD_PULL (done, skipped or no) and BDSX_UPD_OLD_REV as that file set them.
:install
set "OLD_BDS=-"
set "OLD_CORE=-"
call :read_installed OLD_BDS OLD_CORE
rem the project was just pulled; the installer need not ask the repository again
if "%BDSX_UPD_PULL%"=="done" set "BDSX_SKIP_GIT_CHECK=true"
if "%BDSX_UPD_PULL%"=="done" goto :announce_step2
if "%BDSX_UPD_PULL%"=="skipped" goto :announce_step2
echo ^> npm i
goto :npm
:announce_step2
echo [update] Step 2 of 2: npm i (npm packages, Bedrock Dedicated Server, BDSX core)
:npm
call npm i
set "RC=%errorlevel%"
if not "%RC%"=="0" goto :install_failed
rem called with --no-pull (bdsx.bat does): what npm printed is enough
if "%BDSX_UPD_PULL%"=="done" goto :summary
if "%BDSX_UPD_PULL%"=="skipped" goto :summary
goto :finish

rem ---------------------------------------------------------------- step 3: what changed
:summary
set "NEW_BDS=-"
set "NEW_CORE=-"
call :read_installed NEW_BDS NEW_CORE
set "NEW_REV="
if "%BDSX_UPD_PULL%"=="done" for /f "delims=" %%r in ('git rev-parse --short HEAD 2^>nul') do set "NEW_REV=%%r"
set "CHANGED="
echo.
echo [update] Done.
if "%BDSX_UPD_PULL%"=="skipped" goto :summary_skipped
if "%BDSX_UPD_OLD_REV%"=="%NEW_REV%" goto :summary_same
echo [update]   Project: %BDSX_UPD_OLD_REV% -^> %NEW_REV%
set "CHANGED=1"
goto :summary_bds
:summary_same
echo [update]   Project: it already was the newest version (%NEW_REV%)
goto :summary_bds
:summary_skipped
echo [update]   Project: NOT updated, see the note above
:summary_bds
if "%NEW_BDS%"=="-" goto :summary_core
if "%OLD_BDS%"=="%NEW_BDS%" goto :summary_bds_same
set "CHANGED=1"
if "%OLD_BDS%"=="-" echo [update]   Bedrock Dedicated Server: %NEW_BDS% installed
if not "%OLD_BDS%"=="-" echo [update]   Bedrock Dedicated Server: %OLD_BDS% -^> %NEW_BDS%
goto :summary_core
:summary_bds_same
echo [update]   Bedrock Dedicated Server: %NEW_BDS%, as before
:summary_core
if "%NEW_CORE%"=="-" goto :summary_end
if "%OLD_CORE%"=="%NEW_CORE%" goto :summary_core_same
set "CHANGED=1"
if "%OLD_CORE%"=="-" echo [update]   BDSX core: %NEW_CORE% installed
if not "%OLD_CORE%"=="-" echo [update]   BDSX core: %OLD_CORE% -^> %NEW_CORE%
goto :summary_end
:summary_core_same
echo [update]   BDSX core: %NEW_CORE%, as before
:summary_end
if defined CHANGED echo [update] What is new: %BDSX_UPDATE_NOTES%
echo [update] Start the server with bdsx.bat.
goto :finish

:install_failed
echo.
echo [update] The update did not finish (npm i ended with %RC%).
echo [update] After fixing what it reported, run update.bat again.
goto :finish

rem ---------------------------------------------------------------- helpers
rem call :read_installed <variable for the server version> <variable for the core version>
rem what bedrock_server\installinfo.json says is installed; "-" where it says nothing
:read_installed
for /f "usebackq tokens=1,2 delims=/" %%a in (`node -p "try{var i=require('./bedrock_server/installinfo.json');(i.bdsVersion||'-')+'/'+(i.bdsxCoreVersion||'-')}catch(e){'-/-'}" 2^>nul`) do (
    set "%~1=%%a"
    set "%~2=%%b"
)
exit /b 0

:finish
if defined BDSX_UPDATE_NOPAUSE exit /b %RC%
rem started by a double click, the window would close before anything could be read
rem (then the command line of this window names this file)
setlocal EnableDelayedExpansion
set "STARTED_BY=!cmdcmdline!"
if not "!STARTED_BY:%~nx0=!"=="!STARTED_BY!" pause
exit /b %RC%
