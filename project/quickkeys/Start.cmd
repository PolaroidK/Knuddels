@echo off
rem C#/WPF-Quellstart. Die Anwendung fordert bei Bedarf selbst UAC an.
setlocal
set "PROJECT=%~dp0project\KnuddelsHotkeys.csproj"

where dotnet >nul 2>&1
if %errorlevel% neq 0 (
    echo .NET SDK wurde nicht gefunden. Bitte .NET 10 SDK installieren.
    pause
    goto :eof
)

start "" /b dotnet run --project "%PROJECT%" -- %*
