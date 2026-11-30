#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$InstallerPath)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$work=Join-Path $paths.BuildRoot ('release-file-tests/'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
[xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/KnuddelsHotkeys.csproj') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
$filename='KnuddelsQuickKeys-Setup.exe'
$hash=(Get-FileHash -LiteralPath $InstallerPath).Hash
function Assert([bool]$Condition,[string]$Message) { if(-not $Condition) { throw $Message } }
try {
    $output=Join-Path $work 'Ausgabe mit Umlauten äöü'
    New-Item -ItemType Directory -Path $output | Out-Null
    $foreign=Join-Path $output 'Andere-Anwendung.exe'
    [IO.File]::WriteAllText($foreign,'Fremder Bestand bleibt erhalten.')
    $target=Publish-QuickKeysInstaller -Source $InstallerPath -OutputDirectory $output -Version $version
    Assert ((Get-FileHash -LiteralPath $target).Hash -eq $hash) 'Die Auslieferungskopie ist nicht bytegleich.'
    Assert ([IO.File]::ReadAllText($foreign) -eq 'Fremder Bestand bleibt erhalten.') 'Fremde Datei wurde verändert.'
    Write-Host 'BESTANDEN: vollständige Kopie, Umlaute und fremde Dateien.'

    $broken=Join-Path $work 'defekt.exe';[IO.File]::WriteAllText($broken,'Kein Installer')
    $failed=$false
    try { $null=Publish-QuickKeysInstaller -Source $broken -OutputDirectory $output -Version $version } catch { $failed=$true }
    Assert ($failed -and (Get-FileHash -LiteralPath $target).Hash -eq $hash) 'Defekte Quelle darf keine vorhandene Auslieferung ersetzen.'
    Write-Host 'BESTANDEN: defekte Quelle erhält die bisherige Auslieferung.'

    $unknownOutput=Join-Path $work 'Unbekannte Ausgabe'
    New-Item -ItemType Directory -Path $unknownOutput | Out-Null
    $unexpected=Join-Path $unknownOutput $filename;[IO.File]::WriteAllText($unexpected,'Unbekannte Identität')
    $failed=$false
    try { $null=Publish-QuickKeysInstaller -Source $InstallerPath -OutputDirectory $unknownOutput -Version $version } catch { $failed=$true }
    Assert ($failed -and [IO.File]::ReadAllText($unexpected) -eq 'Unbekannte Identität') 'Unbekannte bisherige Datei darf nicht gelöscht werden.'
    Move-QuickKeysToRecycleBin -LiteralPath $unexpected -AllowedRoot $work
    Write-Host 'BESTANDEN: unbekannte Installeridentität bleibt erhalten.'

    $lock=[IO.File]::Open($target,'Open','Read','Read')
    try {
        $failed=$false
        try { $null=Publish-QuickKeysInstaller -Source $InstallerPath -OutputDirectory $output -Version $version } catch { $failed=$true }
        Assert ($failed) 'Ein gesperrtes Ziel muss die Übernahme abbrechen.'
    } finally { $lock.Dispose() }
    Assert ((Get-FileHash -LiteralPath $target).Hash -eq $hash) 'Der gesperrte bisherige Installer wurde verändert.'
    Assert (@(Get-ChildItem -LiteralPath $output -Force -Filter '.quickkeys-ready-*').Count -eq 0) 'Bereitstellungsreste bleiben zurück.'
    Write-Host 'BESTANDEN: Übernahmefehler erhält bisherigen Installer und bereinigt eigene Zwischenstände.'
} finally { Move-QuickKeysToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot }
