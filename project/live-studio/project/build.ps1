#requires -Version 7.0
[CmdletBinding()]
param(
    [string]$OutputDirectory
)
$ErrorActionPreference='Stop'
$projectRoot=$PSScriptRoot
$areaRoot=Split-Path -Parent $projectRoot
$buildRoot=Join-Path $areaRoot '../../build/live-studio'
if (-not $OutputDirectory) {
    $documents=[Environment]::GetFolderPath('MyDocuments')
    if (-not $documents) { throw 'Der Windows-Dokumente-Ordner konnte nicht ermittelt werden. OutputDirectory ausdrücklich angeben.' }
    $OutputDirectory=Join-Path $documents 'Releases/Windows/MischWerk Live Studio'
}
$releaseRoot=[IO.Path]::GetFullPath($OutputDirectory)
$packagePath=Join-Path $projectRoot 'package.json'
$originalPackage=[IO.File]::ReadAllText($packagePath)
$relativeOutput='../../../build/live-studio/electron/package-'+[Guid]::NewGuid().ToString('N')
$packageOutput=[IO.Path]::GetFullPath((Join-Path $projectRoot $relativeOutput))
$previousBuilderCache=$env:ELECTRON_BUILDER_CACHE
$previousFirebaseCli=$env:FIREBASE_TEST_CLI
$env:ELECTRON_BUILDER_CACHE=Join-Path $buildRoot 'tool-cache'
function Assert-Exit([string]$message) { if($LASTEXITCODE -ne 0) {throw $message} }
Push-Location $projectRoot
try {
    node scripts/check-repository.cjs
    Assert-Exit 'Repository-Regeln, Verweise oder Struktur sind ungültig.'
    npm ci --no-audit --no-fund
    Assert-Exit 'npm ci ist fehlgeschlagen.'
    New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
    $audit= & npm audit --json
    $auditCode=$LASTEXITCODE
    [IO.File]::WriteAllText((Join-Path $buildRoot 'npm-audit-after.json'),($audit -join "`n"),[Text.UTF8Encoding]::new($false))
    if($auditCode -ne 0 -or ($audit -join "`n" | ConvertFrom-Json).metadata.vulnerabilities.total -ne 0) {throw 'npm audit enthält offene Befunde.'}
    node scripts/verify-packaged-server-default.js
    Assert-Exit 'Öffentliche SPCast-Sendervorgabe ist ungültig.'
    & ./scripts/prepare-firebase-config.ps1
    & ./scripts/prepare-ffmpeg.ps1
    & ./scripts/publish-audio.ps1
    $audio=Join-Path $buildRoot 'audio-engine/Mischwerk.AudioEngine.exe'
    & $audio --verify-runtime
    Assert-Exit 'Die selbstständige Audiolaufzeit funktioniert nicht.'
    & ./scripts/prepare-test-tools.ps1
    & ./scripts/test-all.ps1 -SkipPreparation
    $metadata=$originalPackage | ConvertFrom-Json
    if($metadata.version -match '^\d+\.\d+$') {
        $metadata.version += '.0'
        [IO.File]::WriteAllText($packagePath,($metadata | ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
    }
    & ./node_modules/.bin/electron-builder.cmd --win nsis --x64 "--config.directories.output=$relativeOutput" '--config.electronDist=node_modules/electron/dist'
    Assert-Exit 'Windows-Installer konnte nicht erstellt werden.'
    # Quellmetadaten sofort wiederherstellen, auch bei späteren Prüffehlern.
    [IO.File]::WriteAllText($packagePath,$originalPackage,[Text.UTF8Encoding]::new($false))
    node scripts/test-packaged-app.js (Join-Path $packageOutput 'win-unpacked')
    Assert-Exit 'Funktionstest des gebauten Programmpakets fehlgeschlagen.'
    # Erst vollständig abnehmen, dann die bisherige fertige Ausgabe atomar ersetzen.
    $name='MischWerk-Live-Studio-Setup.exe'
    $source=Join-Path $packageOutput $name
    $expected=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash
    New-Item -ItemType Directory -Path $releaseRoot -Force | Out-Null
    $pending=Join-Path $releaseRoot ($name+'.'+[Guid]::NewGuid().ToString('N')+'.pending')
    try {
        Copy-Item -LiteralPath $source -Destination $pending
        if ((Get-FileHash -LiteralPath $pending -Algorithm SHA256).Hash -ne $expected) { throw 'Die geprüfte Auslieferung wurde nicht vollständig kopiert.' }
        [IO.File]::Move($pending,(Join-Path $releaseRoot $name),$true)
    } finally {
        if (Test-Path -LiteralPath $pending) {
            Add-Type -AssemblyName Microsoft.VisualBasic
            [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($pending,'OnlyErrorDialogs','SendToRecycleBin')
        }
    }
    Write-Host "Fertig und per SHA-256 geprüft: $(Join-Path $releaseRoot $name)"
} finally {
    [IO.File]::WriteAllText($packagePath,$originalPackage,[Text.UTF8Encoding]::new($false))
    $env:ELECTRON_BUILDER_CACHE=$previousBuilderCache
    $env:FIREBASE_TEST_CLI=$previousFirebaseCli
    Pop-Location
}
