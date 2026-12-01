@echo off
setlocal
pushd "%~dp0project"
if errorlevel 1 exit /b 1
if "%~1"=="" (
  npm start
) else (
  npm start -- %*
)
set "result=%errorlevel%"
popd
exit /b %result%
