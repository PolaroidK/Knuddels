#requires -Version 7.0
<#
.SYNOPSIS
    Vollständige lokale Prüfung und MSI-Bau von MischWerk Live Studio.
.DESCRIPTION
    Den MSI-Installer baut allein installer/MischWerkLiveStudio.Installer.wixproj (dotnet build -p:Version=<Version>);
    dieses Skript ergänzt npm-Audit, alle Teststufen (npm-Tests einschließlich Abnahme des gebauten Programmpakets
    und .NET-Tests der Audioengine); die Repository-Prüfung übernimmt die Stammprüfung. Die MSI bleibt unter
    build/live-studio/installer/. Nichts wird unter <Dokumente>\Releases
    abgelegt: Releases baut und veröffentlicht nur GitHub; Brieftaube ruft sie von dort in die Releases-Ablage ab.
#>
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$projectRoot=$PSScriptRoot
$buildRoot=[IO.Path]::GetFullPath((Join-Path $projectRoot '../../build/live-studio'))
[xml]$props=Get-Content -LiteralPath (Join-Path $projectRoot 'Directory.Build.props') -Raw
$version=$props.Project.PropertyGroup.Version
$name=$props.Project.PropertyGroup.ReleaseAsset.Replace('$(Version)',$version)
$installerOutput=Join-Path $buildRoot 'installer'
$packageOutput=Join-Path $buildRoot 'obj/MischWerkLiveStudio.Installer/electron/win-unpacked'
$previousFirebaseCli=$env:FIREBASE_TEST_CLI
function Assert-Exit([string]$message) { if($LASTEXITCODE -ne 0) {throw $message} }
Push-Location $projectRoot
try {
    # npm ci, Firebase-Clientkonfiguration, FFmpeg, Audioengine, Electron-Paket und MSI (WiX-Projekt).
    if (Test-Path -LiteralPath $installerOutput) { Remove-Item -LiteralPath $installerOutput -Recurse -Force }
    dotnet build installer/MischWerkLiveStudio.Installer.wixproj -c Release --no-incremental "-p:Version=$version" -o $installerOutput
    Assert-Exit 'Der MSI-Installer konnte nicht erstellt werden.'
    # Erst nach npm ci (im MSI-Bau) sind die Abhängigkeiten der Prüfung vorhanden.
    node scripts/verify-packaged-server-default.js
    Assert-Exit 'Öffentliche SPCast-Sendervorgabe ist ungültig.'
    $audit= & npm audit --json
    $auditCode=$LASTEXITCODE
    [IO.File]::WriteAllText((Join-Path $buildRoot 'npm-audit-after.json'),($audit -join "`n"),[Text.UTF8Encoding]::new($false))
    if($auditCode -ne 0 -or ($audit -join "`n" | ConvertFrom-Json).metadata.vulnerabilities.total -ne 0) {throw 'npm audit enthält offene Befunde.'}
    & ./scripts/prepare-test-tools.ps1
    # Alle npm-Stufen; die Abnahme prüft das soeben gebaute Programmpaket.
    $env:LIVE_STUDIO_PAKET=$packageOutput
    npm run test:all
    Assert-Exit 'Die npm-Tests des Live Studios sind fehlgeschlagen.'
    $dotnetStages=Join-Path $projectRoot '../tools/dotnet-tests/Test-Stufen.ps1'
    & $dotnetStages -Bereich live-studio -Stufe 1
    & $dotnetStages -Bereich live-studio -Stufe 2
    # Stufe 3 der .NET-Tests: Test-Stufen.ps1 verlangt zu jeder gewählten Einheit einen .NET-Test, die Einheiten
    # dieses Bereichs liegen aber überwiegend in npm. Deshalb hier die .NET-Einheiten direkt.
    dotnet test tests/Mischwerk.AudioEngine.Tests -c Release --no-build --filter 'Category=Funktion:audio-engine|Category=Funktion:sprechtaste'
    Assert-Exit 'Die .NET-Funktionstests der Audioengine sind fehlgeschlagen.'
    $msi=Join-Path $installerOutput $name
    if (-not (Test-Path -LiteralPath $msi -PathType Leaf)) { throw "Die MSI $name fehlt." }
    Write-Host "Fertig geprüft: $msi"
} finally {
    $env:FIREBASE_TEST_CLI=$previousFirebaseCli
    $env:LIVE_STUDIO_PAKET=$null
    Pop-Location
}
