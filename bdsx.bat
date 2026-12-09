@echo off
setlocal

set "serverExit=0"
pushd "%~dp0" || exit /b 1

rem check modules
if not exist "node_modules" (
    call update.bat --no-pull || goto _failed
)

if not exist "bedrock_server\bedrock_server.exe" (
    call update.bat --no-pull || goto _failed
)

rem remove junk
del /f bedrock_server\bdsx_shell_data.ini >nul 2>nul

rem loop begin
:_loop

rem shellprepare
call npm run -s shellprepare
set "prepareExit=%errorlevel%"
if %prepareExit% equ 1 goto _launch
if %prepareExit% neq 2 goto _end
rmdir /s /q .\node_modules
call update.bat --no-pull
set "prepareExit=%errorlevel%"
if %prepareExit% neq 0 goto _end
goto _loop

rem launch
:_launch
cd bedrock_server || goto _failed
bedrock_server.exe ..
set "serverExit=%errorlevel%"
>>bdsx_shell_data.ini echo exit=%serverExit%
cd ..

rem loop end
goto _loop
:_failed
set "prepareExit=%errorlevel%"
:_end

if %prepareExit% neq 0 set "serverExit=%prepareExit%"
popd
exit /b %serverExit%
