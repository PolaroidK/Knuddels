#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$SetupPath)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$buildRoot=Get-KCodeBuildRoot
$work=[IO.Path]::GetFullPath((Join-Path $buildRoot 'installation-test'))
if(-not $work.StartsWith($buildRoot.TrimEnd('\','/')+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Unzulässiger Installationsprüfpfad.' }
[xml]$properties=Get-Content -LiteralPath (Join-Path $area 'project/KCodeStudio.csproj') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
$key='Software\Microsoft\Windows\CurrentVersion\Uninstall\{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1'
foreach($hive in @('HKCU:','HKLM:')) {
    foreach($path in @("$hive\$key", "$hive\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1")) {
        if(Test-Path -LiteralPath $path) { throw 'Vorhandene echte Installation bleibt geschützt; Installerprüfung abgebrochen.' }
    }
}
if(Get-Process -Name KCode-Studio -ErrorAction SilentlyContinue) { throw 'KCode Studio läuft bereits; keine Installerprüfung.' }
if(Test-Path -LiteralPath $work) { throw 'Vorhandenen Prüfstand zuerst auf Herkunft und Nutzung prüfen.' }
Assert-KCodeInstaller -LiteralPath $SetupPath -Version $version
New-Item -ItemType Directory -Path $work -Force | Out-Null
$previous=$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR
$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=Join-Path $work 'runtime'
$uninstaller=Join-Path $work 'app/unins000.exe'
function Invoke-Checked([string]$File,[string[]]$Arguments) {
    $p=Start-Process -FilePath $File -ArgumentList $Arguments -WindowStyle Hidden -Wait -PassThru
    if($p.ExitCode -ne 0) { throw "Prüfprozess fehlgeschlagen: $([IO.Path]::GetFileName($File)) ($($p.ExitCode))" }
}
try {
    Invoke-Checked ([IO.Path]::GetFullPath($SetupPath)) @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-','/CURRENTUSER','/KCODETEST=1',('/DIR="'+(Join-Path $work 'app')+'"'))
    foreach($name in @('KCode-Studio.exe','README.txt','LICENSE.txt','dotnet-LICENSE.TXT','dotnet-THIRD-PARTY-NOTICES.TXT','windowsdesktop-LICENSE.txt','unins000.exe')) {
        if(-not (Test-Path -LiteralPath (Join-Path $work "app/$name"))) { throw "Installierte Datei fehlt: $name" }
    }
    $entry=Get-ItemProperty -LiteralPath "HKCU:\$key"
    if($entry.DisplayVersion -ne $version -or [IO.Path]::GetFullPath($entry.InstallLocation).TrimEnd('\') -ne (Join-Path $work 'app')) { throw 'Installierte Version oder Zielpfad weicht ab.' }
    Invoke-Checked (Join-Path $work 'app/KCode-Studio.exe') @('--self-test')
    Invoke-Checked $uninstaller @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART')
    if((Test-Path -LiteralPath "HKCU:\$key") -or (Test-Path -LiteralPath (Join-Path $work 'app/KCode-Studio.exe'))) { throw 'Deinstallation unvollständig.' }
    Write-Host 'BESTANDEN: isolierte Installation, Version, Laufzeit-/WPF-Start, Lizenzen und Deinstallation.'
} finally {
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=$previous
    if(Test-Path -LiteralPath $uninstaller) { Invoke-Checked $uninstaller @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') }
    if(Test-Path -LiteralPath "HKCU:\$key") { throw 'Prüfinstallation noch registriert; eigenen Prüfstand zur Fehlerbehebung erhalten.' }
    Move-KCodeToRecycleBin -LiteralPath $work -AllowedRoot $buildRoot
}
