#requires -Version 7.0
<# Prüft und baut ausschließlich den Windows-Installer von AntiExtremismusTool (unsignierte MSI aus
   installer/AntiExtremismusTool.Installer.wixproj). Pfade werden relativ zur Bereichswurzel
   project/anti-extremismus-tool aufgelöst; alle Ausgaben einschließlich der MSI bleiben im Repository-Stamm unter
   build/anti-extremismus-tool/ (MSI unter package/). Unter <Dokumente>\Releases legt dieses Skript nichts ab: Releases
   entstehen nur auf GitHub, und Brieftaube ruft sie von dort in die Releases-Ablage ab. #>
[CmdletBinding()]
param([switch]$SkipTests)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-AetPaths
$root=$paths.AreaRoot
$buildRoot=$paths.BuildRoot
$release=Get-AetRelease
$version=$release.Version
Push-Location $root
try {
    New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
    & "$PSScriptRoot/check-structure.ps1"
    dotnet run --project tools/BrandAssets/BrandAssets.csproj -c Release -- assets
    if ($LASTEXITCODE -ne 0) { throw 'Icon-Erstellung fehlgeschlagen.' }
    if (-not $SkipTests) {
        foreach ($project in @('tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj','tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj')) {
            # Alle xUnit-Stufen 1 bis 3 der Testprojekte; die Stufen einzeln führt project/tools/dotnet-tests/Test-Stufen.ps1 aus.
            dotnet test $project -c Release --filter 'Category!=Abnahme'
            if ($LASTEXITCODE -ne 0) { throw 'Tests fehlgeschlagen.' }
        }
    }
    else { Write-Warning 'Tests übersprungen; nur für unveränderte, bereits geprüfte Paketierungswiederholungen.' }
    # Das WiX-Projekt veröffentlicht die Anwendung selbst und erzeugt allein die vollständige MSI (Baustein windows-release).
    $package=Join-Path $buildRoot 'package'
    if(Test-Path -LiteralPath $package) { Remove-AetPath -LiteralPath $package -AllowedRoot $buildRoot }
    dotnet build installer/AntiExtremismusTool.Installer.wixproj -c Release --no-incremental "-p:Version=$version" -o $package
    if ($LASTEXITCODE -ne 0) { throw 'MSI-Erstellung fehlgeschlagen.' }
    $publish=Join-Path $buildRoot 'obj/AntiExtremismusTool.Installer/publish'
    $published=@(Get-ChildItem -LiteralPath $publish -File -Recurse)
    if ($published.Count -ne 1 -or $published[0].Name -cne 'AntiExtremismusTool.exe') { throw 'Die veröffentlichte Anwendung besteht nicht aus genau der eigenständigen EXE.' }
    $exe=$published[0].FullName
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if ($metadata.ProductName -cne $release.Product -or $metadata.CompanyName -cne $release.Company -or $metadata.ProductVersion -ne $version) { throw 'Programmname, Hersteller oder Version stimmen nicht.' }
    Invoke-AetNativeTest -Executable $exe -ExtractionDirectory (Join-Path $buildRoot 'native-test-runtime')
    Write-Host 'Veröffentlichte Anwendung: native Hotkeyregistrierung und eingebettetes Icon geprüft.'
    $setup=Join-Path $package $release.Asset
    if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw "Die MSI $($release.Asset) fehlt." }
    Assert-AetInstaller -LiteralPath $setup -Version $version
    # Installation, Update und Deinstallation prüft die Installer-Abnahme project/tools/windows-release/
    # Test-WindowsInstaller.ps1 ausschließlich auf einem GitHub-Runner; lokal wird nichts installiert.
    # Die Paketausgabe enthält danach genau die geprüfte MSI (Voraussetzung von publish-github-release.ps1).
    Get-ChildItem -LiteralPath $package -File | Where-Object Name -cne $release.Asset | ForEach-Object { Remove-AetPath -LiteralPath $_.FullName -AllowedRoot $buildRoot }
    Write-Host "Fertiger Bau: $setup"
} finally { Pop-Location }
