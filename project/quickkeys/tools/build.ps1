#requires -Version 7.0
<# Prüft und baut ausschließlich den Windows-Installer (MSI aus installer/KnuddelsQuickKeys.Installer.wixproj). Pfade
   werden relativ zur Bereichswurzel project/quickkeys aufgelöst; alle Ausgaben bleiben im Repository-Stamm unter
   build/quickkeys/ (ohne -TestOutputDir: build/quickkeys/release-check). Hier wird weder installiert noch unter
   <Dokumente>\Releases abgelegt: Die Installer-Abnahme ist windows-release/Test-WindowsInstaller.ps1, die
   Releases-Ablage füllt ausschließlich Brieftaube aus dem veröffentlichten GitHub-Release. #>
[CmdletBinding()]
param([switch]$SkipTests,[string]$TestOutputDir)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$buildRoot=$paths.BuildRoot
Push-Location $root
try {
    if(-not $TestOutputDir) { $TestOutputDir=Join-Path $buildRoot 'release-check' }
    # Relative Prüfziele beziehen sich auf den Repository-Stamm, nicht auf das Aufrufverzeichnis.
    if(-not [IO.Path]::IsPathRooted($TestOutputDir)) { $TestOutputDir=Join-Path $paths.RepositoryRoot $TestOutputDir }
    $target=[IO.Path]::GetFullPath($TestOutputDir)
    $boundary=[IO.Path]::GetFullPath($buildRoot).TrimEnd('\')
    if(-not $target.StartsWith($boundary+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Die Ausgabe muss unter build/quickkeys/ im Repository-Stamm liegen.' }
    New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
    & "$PSScriptRoot/check-structure.ps1"
    dotnet run --project tools/BrandAssets/BrandAssets.csproj -c Release -- src/knuddels_hotkeys/assets/app-quickkeys-wpf.png src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico
    if($LASTEXITCODE -ne 0) { throw 'Windows-Symbol konnte nicht aus der PNG-Quelle erzeugt werden.' }
    $release=Get-QuickKeysRelease
    if(-not $SkipTests) {
        dotnet test tests/KnuddelsHotkeys.Tests/KnuddelsHotkeys.Tests.csproj -c Release --logger 'trx;LogFileName=QuickKeys.trx' --results-directory (Join-Path $buildRoot 'test-results')
        if($LASTEXITCODE -ne 0) { throw 'Fach- und Oberflächenprüfungen fehlgeschlagen.' }
    } else { Write-Warning 'Tests übersprungen; kein geprüfter Release-Build.' }
    # Der WiX-Build veröffentlicht die selbständige EXE samt Laufzeit-Lizenztexten und verpackt sie zur MSI.
    $package=Join-Path $buildRoot 'package'
    if(Test-Path -LiteralPath $package) { Remove-QuickKeysPath -LiteralPath $package -AllowedRoot $buildRoot }
    dotnet build installer/KnuddelsQuickKeys.Installer.wixproj -c Release --no-incremental "-p:Version=$($release.Version)" -o $package
    if($LASTEXITCODE -ne 0) { throw 'Installer konnte nicht erstellt werden.' }
    $msi=Join-Path $package $release.Asset
    Assert-QuickKeysInstaller -LiteralPath $msi -Version $release.Version
    & "$PSScriptRoot/test-package.ps1" -MsiPath $msi
    # Das Prüfziel enthält danach genau die geprüfte MSI.
    if(Test-Path -LiteralPath $target) { Remove-QuickKeysPath -LiteralPath $target -AllowedRoot $buildRoot }
    New-Item -ItemType Directory -Path $target | Out-Null
    $result=Join-Path $target $release.Asset
    Copy-Item -LiteralPath $msi -Destination $result
    if((Get-FileHash -LiteralPath $result).Hash -ne (Get-FileHash -LiteralPath $msi).Hash) { throw 'Die Kopie der MSI ist verändert.' }
    Write-Host "Fertige geprüfte MSI: $result"
} finally { Pop-Location }
