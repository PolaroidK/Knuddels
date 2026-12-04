#requires -Version 7.0
<#
.SYNOPSIS
    Packt die Electron-Anwendung im Modus „dir“ (win-unpacked) für den WiX-Installer.
.DESCRIPTION
    Aufgerufen vom Target BuildApplication in installer/MischWerkLiveStudio.Installer.wixproj, nachdem
    Firebase-Clientkonfiguration, FFmpeg und Audioengine vorbereitet sind. electron-builder verlangt eine
    dreistellige Version; die Versionsstelle package.json führt X.Y. Deshalb steht während des Packens
    vorübergehend X.Y.0 in package.json; die Quelldatei wird danach bytegenau wiederhergestellt, auch bei Fehlern.
    afterPack (scripts/after-pack.cjs) prüft Quellstand, Sendervorgabe, FFmpeg und Lizenzhinweise im Paket.
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$packagePath = Join-Path $projectRoot 'package.json'
$originalPackage = [IO.File]::ReadAllText($packagePath)
$output = [IO.Path]::GetFullPath($OutputDirectory)
$previousBuilderCache = $env:ELECTRON_BUILDER_CACHE
$env:ELECTRON_BUILDER_CACHE = [IO.Path]::GetFullPath((Join-Path $projectRoot '../../build/live-studio/tool-cache'))
Push-Location $projectRoot
try {
    $metadata = $originalPackage | ConvertFrom-Json
    if ($metadata.version -match '^\d+\.\d+$') {
        $metadata.version += '.0'
        [IO.File]::WriteAllText($packagePath, ($metadata | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
    }
    & ./node_modules/.bin/electron-builder.cmd --win dir --x64 "--config.directories.output=$output" '--config.electronDist=node_modules/electron/dist'
    if ($LASTEXITCODE -ne 0) { throw 'Das Electron-Programmpaket konnte nicht erstellt werden.' }
} finally {
    [IO.File]::WriteAllText($packagePath, $originalPackage, [Text.UTF8Encoding]::new($false))
    $env:ELECTRON_BUILDER_CACHE = $previousBuilderCache
    Pop-Location
}
if (-not (Test-Path -LiteralPath (Join-Path $output 'win-unpacked/MischWerk Live Studio.exe'))) { throw 'Das Electron-Programmpaket ist unvollständig.' }
