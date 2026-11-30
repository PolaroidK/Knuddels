param(
    [string]$ExecutablePath = "$env:LOCALAPPDATA\Programs\K-UserAppEmulator\K-UserAppEmulator.exe"
)

$resolvedExecutable = Resolve-Path -LiteralPath $ExecutablePath -ErrorAction SilentlyContinue
if (-not $resolvedExecutable) {
    throw "Die installierte Emulator-EXE wurde nicht gefunden: $ExecutablePath"
}

$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'K-UserAppEmulator.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $resolvedExecutable.Path
$shortcut.WorkingDirectory = Split-Path -Parent $resolvedExecutable.Path
$shortcut.IconLocation = "$($resolvedExecutable.Path),0"
$shortcut.Description = 'K-UserAppEmulator'
$shortcut.Save()

Write-Host "Desktop-Verknüpfung erstellt: $shortcutPath"
