@echo off
setlocal EnableExtensions

rem BDSX-X installer. This one file is enough to set BDSX up:
rem   1. it downloads the project (git clone, or a zip when git is not installed),
rem   2. it runs "npm i" there, which installs the npm packages, Bedrock Dedicated Server
rem      (after you agreed to the Minecraft EULA) and the BDSX core,
rem   3. it tells you how to start the server.
rem
rem Usage:  installer.bat [target folder]
rem         Without an argument the project goes into the folder "bdsx-x" next to this file.
rem
rem For mirrors and tests, these environment variables replace the defaults:
rem   BDSX_INSTALL_REPO     git URL of the project
rem   BDSX_INSTALL_BRANCH   branch to install
rem   BDSX_INSTALL_ZIP      URL of the project as a zip (used when git is not installed)
rem   BDSX_INSTALL_NOGIT    set to 1 to take the zip also when git is installed
rem   BDSX_INSTALL_NOPAUSE  set to 1 to never wait for a key at the end

if not defined BDSX_INSTALL_REPO set "BDSX_INSTALL_REPO=https://github.com/TAKUANf/bdsx-x.git"
if not defined BDSX_INSTALL_BRANCH set "BDSX_INSTALL_BRANCH=master"
if not defined BDSX_INSTALL_ZIP set "BDSX_INSTALL_ZIP=https://github.com/TAKUANf/bdsx-x/archive/refs/heads/%BDSX_INSTALL_BRANCH%.zip"

set "RC=1"
set "TARGET=%~dp0bdsx-x"
rem inside a project that is already there, this file installs that project
if exist "%~dp0bdsx.bat" set "TARGET=%~dp0."
if not "%~1"=="" set "TARGET=%~f1"
for %%i in ("%TARGET%") do set "TARGET=%%~fi"

echo [installer] BDSX-X goes into "%TARGET%"

rem ---------------------------------------------------------------- node.js
where node >nul 2>&1
if errorlevel 1 goto :no_node
where npm >nul 2>&1
if errorlevel 1 goto :no_node
set "NODE_MAJOR=0"
for /f "usebackq" %%v in (`node -p "parseInt(process.versions.node)"`) do set "NODE_MAJOR=%%v"
if %NODE_MAJOR% LSS 18 echo [installer] Warning: node.js %NODE_MAJOR% is old. BDSX-X is tested with node.js 22; version 18 or newer is recommended.

rem ---------------------------------------------------------------- the project
if exist "%TARGET%\bdsx.bat" goto :have_project
if exist "%TARGET%\*" goto :check_empty
goto :download

:check_empty
dir /b /a "%TARGET%" 2>nul | findstr "^" >nul
if errorlevel 1 goto :download
echo [installer] "%TARGET%" exists and is not empty, and it is not a BDSX project.
echo [installer] Give another folder: installer.bat ^<target folder^>
goto :finish

:download
if defined BDSX_INSTALL_NOGIT goto :download_zip
where git >nul 2>&1
if errorlevel 1 goto :download_zip
echo [installer] git clone %BDSX_INSTALL_REPO% (branch %BDSX_INSTALL_BRANCH%)
git clone --branch "%BDSX_INSTALL_BRANCH%" "%BDSX_INSTALL_REPO%" "%TARGET%"
if errorlevel 1 goto :download_failed
goto :have_project

:download_zip
echo [installer] Taking the project as a zip (git is not installed or not wanted).
echo [installer] It works the same; to update it later, install git or download it again.
rem unpacked beside the target, so that the folder can be renamed into place
set "BDSX_TMP_DIR=%TARGET%.download"
set "BDSX_TMP_ZIP=%TARGET%.download.zip"
if exist "%BDSX_TMP_DIR%" rmdir /s /q "%BDSX_TMP_DIR%"
if exist "%BDSX_TMP_ZIP%" del /f /q "%BDSX_TMP_ZIP%"
echo [installer] downloading %BDSX_INSTALL_ZIP%
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri $env:BDSX_INSTALL_ZIP -OutFile $env:BDSX_TMP_ZIP; Expand-Archive -LiteralPath $env:BDSX_TMP_ZIP -DestinationPath $env:BDSX_TMP_DIR"
if errorlevel 1 goto :download_failed
del /f /q "%BDSX_TMP_ZIP%"
rem the zip holds one folder, named after the repository and the branch
set "EXTRACTED="
for /d %%d in ("%BDSX_TMP_DIR%\*") do set "EXTRACTED=%%~fd"
if not defined EXTRACTED goto :download_failed
if not exist "%EXTRACTED%\bdsx.bat" goto :download_failed
if exist "%TARGET%\*" rmdir "%TARGET%"
move "%EXTRACTED%" "%TARGET%" >nul
if errorlevel 1 goto :download_failed
rmdir /s /q "%BDSX_TMP_DIR%"
goto :have_project

:download_failed
echo [installer] The project could not be downloaded.
if defined BDSX_TMP_ZIP if exist "%BDSX_TMP_ZIP%" del /f /q "%BDSX_TMP_ZIP%"
if defined BDSX_TMP_DIR if exist "%BDSX_TMP_DIR%" rmdir /s /q "%BDSX_TMP_DIR%"
goto :finish

rem ---------------------------------------------------------------- npm packages, the server, the core
:have_project
pushd "%TARGET%"
if errorlevel 1 goto :finish
echo [installer] npm i (npm packages, Bedrock Dedicated Server, BDSX core)
call npm i
set "RC=%errorlevel%"
popd
if not "%RC%"=="0" goto :install_failed

echo.
echo [installer] Done. Start the server with:
echo [installer]     "%TARGET%\bdsx.bat"
echo [installer] Your own code starts in "%TARGET%\index.ts".
goto :finish

:install_failed
echo.
echo [installer] The installation did not finish (npm i ended with %RC%).
echo [installer] After fixing what it reported, run this file again or run update.bat in "%TARGET%".
goto :finish

:no_node
echo [installer] node.js with npm is needed and was not found.
echo [installer] Install the LTS version from https://nodejs.org/
echo [installer] (or run:  winget install OpenJS.NodeJS.LTS ), open a new window and run this file again.
goto :finish

:finish
if defined BDSX_INSTALL_NOPAUSE exit /b %RC%
rem started by a double click, the window would close before anything could be read
rem (then the command line of this window names this file)
setlocal EnableDelayedExpansion
set "STARTED_BY=!cmdcmdline!"
if not "!STARTED_BY:%~nx0=!"=="!STARTED_BY!" pause
exit /b %RC%
