@echo off
setlocal
cmd /C ""%~dp0bdsx.bat""
set "bdsxExit=%errorlevel%"
pause
exit /b %bdsxExit%
