@echo off
setlocal
"%ProgramFiles%\dotnet\dotnet.exe" run --project "%~dp0project\KCodeStudio.csproj"
endlocal
