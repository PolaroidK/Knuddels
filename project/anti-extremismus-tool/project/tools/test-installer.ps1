#requires -Version 7.0
<# Installiert und deinstalliert die geprüfte Setup-EXE ausschließlich unter build/anti-extremismus-tool/installation-test
   im Repository-Stamm mit /CURRENTUSER /AETTEST=1, ohne echte Autostarts oder Verknüpfungen anzufassen. Bei vorhandener
   echter Installation bricht die Prüfung ab und bleibt offen. #>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$SetupPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-AetPaths
$root=$paths.AreaRoot
$buildRoot=$paths.BuildRoot
$testRoot=[IO.Path]::GetFullPath((Join-Path $buildRoot 'installation-test'))
if (-not $testRoot.StartsWith($buildRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Ungültiger Testpfad.' }
[xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/Directory.Build.props') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
$key='Software\Microsoft\Windows\CurrentVersion\Uninstall\{B143052B-D171-46F8-9CBA-32ED47DD786E}_is1'
if ((Test-Path -LiteralPath "HKCU:\$key") -or (Test-Path -LiteralPath "HKLM:\$key")) { throw 'Vorhandene echte Installation nicht mit einem Test überschreiben.' }
if (Test-Path -LiteralPath $testRoot) { throw 'Installations-Testpfad existiert bereits.' }
function Get-TaskFingerprint {
    param([string]$Name)
    $xml=& "$env:WINDIR/System32/schtasks.exe" /Query /TN $Name /XML 2>$null
    if ($LASTEXITCODE -ne 0) { return 'absent' }
    return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes(($xml -join "`n"))))
}
$oldTask=Get-TaskFingerprint 'Knuddels-Aussage (KAT)'
$previousAetTask=Get-TaskFingerprint 'AntiExtremisTool (AET)'
$newTask=Get-TaskFingerprint 'AntiExtremismusTool (AET)'
$setup=[IO.Path]::GetFullPath($SetupPath)
if(-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw 'Die zu prüfende Setup-EXE fehlt.' }
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
$install=Start-Process -FilePath $setup -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-','/CURRENTUSER','/AETTEST=1','/NOICONS','/TASKS=',('/DIR="'+$testRoot+'"'),('/LOG="'+(Join-Path $buildRoot 'installer-test.log')+'"')) -WindowStyle Hidden -Wait -PassThru
if ($install.ExitCode -ne 0) { throw 'Testinstallation fehlgeschlagen.' }
$exe=Join-Path $testRoot 'AntiExtremismusTool.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw 'Installierte Programmdatei fehlt.' }
$metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
if ($metadata.ProductName -ne 'AntiExtremismusTool' -or $metadata.ProductVersion -ne $version) { throw 'Installierte Produktmetadaten stimmen nicht.' }
$entry=Get-ItemProperty -LiteralPath "HKCU:\$key"
if ($entry.DisplayName -ne 'AntiExtremismusTool (AET)' -or $entry.DisplayVersion -ne $version) { throw 'Windows-Deinstallationseintrag stimmt nicht.' }
if (-not (Test-Path -LiteralPath (Join-Path $testRoot 'Lizenzen/dotnet-LICENSE.txt'))) { throw 'Laufzeitlizenz fehlt.' }
Invoke-AetNativeTest -Executable $exe -ExtractionDirectory (Join-Path $buildRoot 'installed-test-runtime')
$remove=Start-Process -FilePath (Join-Path $testRoot 'unins000.exe') -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/AETTEST=1',('/LOG="'+(Join-Path $buildRoot 'uninstaller-test.log')+'"')) -WindowStyle Hidden -Wait -PassThru
if ($remove.ExitCode -ne 0) { throw 'Testdeinstallation fehlgeschlagen.' }
for($attempt=0;$attempt -lt 30 -and (Test-Path -LiteralPath $testRoot);$attempt++){Start-Sleep -Milliseconds 200}
if ((Test-Path -LiteralPath $exe) -or (Test-Path -LiteralPath "HKCU:\$key")) { throw 'Testinstallation wurde nicht vollständig deinstalliert.' }
if ((Get-TaskFingerprint 'Knuddels-Aussage (KAT)') -ne $oldTask -or (Get-TaskFingerprint 'AntiExtremismusTool (AET)') -ne $newTask) { throw 'Ein echter Autostart wurde im Test verändert.' }
if ((Get-TaskFingerprint 'AntiExtremisTool (AET)') -ne $previousAetTask) { throw 'Ein früherer echter AET-Autostart wurde im Test verändert.' }
Write-Host "Feste Installation, Version $version, eingebettetes Icon, native Hotkeyregistrierung, Windows-Eintrag, Lizenz und Deinstallation geprüft. Produktiver Autostart unverändert."
# Eine erwartbar fehlende Aufgabe liefert bei schtasks Exitcode 1. Erst nach
# sämtlichen erfolgreichen Prüfungen den Skript-Erfolg ausdrücklich melden.
exit 0
