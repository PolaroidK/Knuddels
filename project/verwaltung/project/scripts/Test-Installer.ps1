[CmdletBinding()]
param([Parameter(Mandatory)][string]$InstallerPath, [Parameter(Mandatory)][string]$PublishDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$InstallerPath = (Resolve-Path -LiteralPath $InstallerPath).Path
$PublishDirectory = (Resolve-Path -LiteralPath $PublishDirectory).Path
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\MischWerk.Verwaltung.Installationstest_is1'
if (Test-Path -LiteralPath $key) { throw 'Eine frühere Prüfinstallation ist noch registriert. Zuerst ihren geprüften Deinstallationsweg verwenden.' }
$root = [IO.Path]::GetFullPath((Join-Path $repositoryRoot ('../../build/verwaltung/installer-check-' + [Guid]::NewGuid().ToString('N'))))
$installPath = Join-Path $root 'Programm mit Umlauten ä'
$group = 'MischWerk Verwaltung Prüfung ' + [Guid]::NewGuid().ToString('N')
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) "$group/MischWerk Verwaltung Prüfinstallation.lnk"
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'MischWerk Verwaltung Prüfinstallation.lnk'
if (Test-Path -LiteralPath $desktopShortcut) { throw 'Eine vorhandene Prüfverknüpfung wird nicht überschrieben.' }
New-Item -ItemType Directory -Path $root -Force|Out-Null
$personalPath = Join-Path $env:LOCALAPPDATA 'MischWerk/Verwaltung'
function Get-PersonalState {
    $state = [ordered]@{}
    if (Test-Path -LiteralPath $personalPath) {
        foreach ($file in (Get-ChildItem -LiteralPath $personalPath -File -Recurse | Sort-Object FullName)) { $state[$file.FullName] = (Get-FileHash -LiteralPath $file.FullName).Hash }
    }
    ConvertTo-Json -InputObject $state -Compress
}
$personalBefore = Get-PersonalState
function Invoke-CheckedProcess([string]$File, [string[]]$Arguments) {
    $process = Start-Process -FilePath $File -ArgumentList $Arguments -PassThru -WindowStyle Hidden
    $null = $process.Handle
    if (!$process.WaitForExit(60000)) { $process.Kill(); throw "Zeitlimit: $File" }
    if ($process.ExitCode -ne 0) { throw "Prozess fehlgeschlagen: $File ($($process.ExitCode))" }
}
function Assert-Registration {
    if (!(Test-Path -LiteralPath $key)) { throw 'Prüfinstallation nicht registriert.' }
    $location = (Get-ItemProperty -LiteralPath $key).InstallLocation
    if ([IO.Path]::GetFullPath($location).TrimEnd('\') -cne [IO.Path]::GetFullPath($installPath).TrimEnd('\')) { throw 'Die Prüfinstallation hat ihren isolierten Zielpfad verlassen.' }
}
function Install-Check([string]$Stage) {
    Invoke-CheckedProcess $InstallerPath @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$installPath`"","/GROUP=`"$group`"",'/TASKS=desktopicon',"/LOG=`"$(Join-Path $root ($Stage+'.log'))`"")
    Assert-Registration
    foreach ($file in Get-ChildItem -LiteralPath $PublishDirectory -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath($PublishDirectory, $file.FullName)
        $target = Join-Path $installPath $relative
        if (!(Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { throw "Installierter Paketinhalt weicht ab: $relative" }
    }
    if (!(Test-Path -LiteralPath (Join-Path $PublishDirectory 'Einrichtung/firebase-client.json')) -and (Test-Path -LiteralPath (Join-Path $installPath 'Einrichtung/firebase-client.json'))) { throw 'Eine alte gebündelte Clientverbindung blieb nach der Aktualisierung erhalten.' }
    Invoke-CheckedProcess (Join-Path $installPath 'MischWerk.Verwaltung.exe') @('--check-installation')
    $shell = New-Object -ComObject WScript.Shell
    foreach ($linkPath in @($shortcut,$desktopShortcut)) {
        if (!(Test-Path -LiteralPath $linkPath)) { throw 'Eine angeforderte Programmverknüpfung fehlt.' }
        $link = $shell.CreateShortcut($linkPath)
        if ($link.TargetPath -cne (Join-Path $installPath 'MischWerk.Verwaltung.exe') -or $link.IconLocation -cne ((Join-Path $installPath 'MischWerk-Verwaltung.ico') + ',0')) { throw 'Programmziel oder Verwaltungssymbol der Verknüpfung weicht ab.' }
    }
}
function Uninstall-Check {
    Assert-Registration
    $command = (Get-ItemProperty -LiteralPath $key).UninstallString
    $match = [regex]::Match($command, '^"([^"]+)"$')
    if (!$match.Success) { throw 'Der Deinstallationsaufruf ist nicht eindeutig.' }
    $uninstaller = [IO.Path]::GetFullPath($match.Groups[1].Value)
    if ([IO.Path]::GetDirectoryName($uninstaller) -cne [IO.Path]::GetFullPath($installPath) -or [IO.Path]::GetFileName($uninstaller) -notmatch '^unins[0-9]+\.exe$') { throw 'Der Uninstaller liegt außerhalb der Prüfinstallation.' }
    Invoke-CheckedProcess $uninstaller @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART')
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    while ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath (Join-Path $installPath 'MischWerk.Verwaltung.exe'))) {
        if ([DateTime]::UtcNow -gt $deadline) { throw 'Deinstallation unvollständig.' }
        Start-Sleep -Milliseconds 100
    }
    if ((Test-Path -LiteralPath $shortcut) -or (Test-Path -LiteralPath $desktopShortcut)) { throw 'Die Deinstallation hat Programmverknüpfungen zurückgelassen.' }
}
$success = $false
try {
    Install-Check 'Erstinstallation'
    $sentinel = Join-Path $installPath 'Eigene-Daten.json'
    '{"name":"Synthetische Prüfdaten"}' | Set-Content -LiteralPath $sentinel -Encoding utf8
    $sentinelHash = (Get-FileHash -LiteralPath $sentinel).Hash
    if (!(Test-Path -LiteralPath (Join-Path $PublishDirectory 'Einrichtung/firebase-client.json'))) {
        New-Item -ItemType Directory -Path (Join-Path $installPath 'Einrichtung') -Force | Out-Null
        '{"synthetic":"obsolete-client"}' | Set-Content -LiteralPath (Join-Path $installPath 'Einrichtung/firebase-client.json') -Encoding utf8
    }
    Install-Check 'Aktualisierung'
    Install-Check 'Wiederholte-Aktualisierung'
    if ((Get-FileHash -LiteralPath $sentinel).Hash -ne $sentinelHash) { throw 'Die Aktualisierung hat eigene Dateien verändert.' }
    Uninstall-Check
    if ((Get-FileHash -LiteralPath $sentinel).Hash -ne $sentinelHash -or (Get-PersonalState) -cne $personalBefore) { throw 'Installation oder Deinstallation hat Nutzerdaten verändert.' }
    $success = $true
}
finally {
    if (Test-Path -LiteralPath $key) { Uninstall-Check }
}
if (!$success) { throw 'Installerprüfung unvollständig.' }
[ordered]@{ Success=$true; InstallerSHA256=(Get-FileHash -LiteralPath $InstallerPath).Hash; FirstInstall=$true; RepeatedUpdate=$true; Uninstall=$true; StartMenuAndDesktopIcons=$true; PersonalDataUnchanged=$true; IsolatedAppId=$true; VirtualMachine=$false } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/verwaltung/installer-result.json') -Encoding utf8
Write-Output 'Installerprüfung bestanden: Erstinstallation, zwei Aktualisierungen, Paketinhalt, Verknüpfungen, Programmstart und Deinstallation; Nutzerdaten unverändert.'
