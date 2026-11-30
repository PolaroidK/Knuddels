#requires -Version 7.0
<# Prüft und baut ausschließlich den Windows-Installer. Pfade werden relativ zur Bereichswurzel project/quickkeys aufgelöst;
   temporäre Ausgaben liegen im Repository-Stamm unter build/quickkeys/. #>
[CmdletBinding()]
param([switch]$SkipTests,[switch]$SkipDesktopExport,[string]$DesktopReleaseDirectory,[string]$TestOutputDir)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$buildRoot=$paths.BuildRoot
Push-Location $root
try {
    if(@($PSBoundParameters.Keys | Where-Object {$_ -in @('SkipDesktopExport','DesktopReleaseDirectory','TestOutputDir')}).Count -gt 1) { throw 'Nur einen Ausgabeparameter verwenden.' }
    if($SkipDesktopExport) { $TestOutputDir=Join-Path $buildRoot 'release-check' }
    if($TestOutputDir) {
        # Relative Prüfziele beziehen sich auf den Repository-Stamm, nicht auf das Aufrufverzeichnis.
        if(-not [IO.Path]::IsPathRooted($TestOutputDir)) { $TestOutputDir=Join-Path $paths.RepositoryRoot $TestOutputDir }
        $target=[IO.Path]::GetFullPath($TestOutputDir)
        $boundary=[IO.Path]::GetFullPath($buildRoot).TrimEnd('\')
        if(-not $target.StartsWith($boundary+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Isolierte Prüfausgabe muss unter build/quickkeys/ im Repository-Stamm liegen.' }
    } elseif($DesktopReleaseDirectory) {
        if(-not [IO.Path]::IsPathRooted($DesktopReleaseDirectory)) { $DesktopReleaseDirectory=Join-Path $paths.RepositoryRoot $DesktopReleaseDirectory }
        $target=[IO.Path]::GetFullPath($DesktopReleaseDirectory)
    } else {
        $documents=[Environment]::GetFolderPath('MyDocuments')
        if(-not $documents) { throw 'Windows hat keinen Dokumente-Ordner geliefert.' }
        $target=Join-Path $documents 'Releases/Windows/Knuddels QuickKeys'
    }
    New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
    & "$PSScriptRoot/check-structure.ps1"
    dotnet run --project project/tools/BrandAssets/BrandAssets.csproj -c Release -- project/src/knuddels_hotkeys/assets/app-quickkeys-wpf.png project/src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico (Join-Path $buildRoot 'branding/setup-wizard.png')
    if($LASTEXITCODE -ne 0) { throw 'Windows-Symbol konnte nicht aus der PNG-Quelle erzeugt werden.' }
    [xml]$project=Get-Content -LiteralPath 'project/KnuddelsHotkeys.csproj' -Raw
    $version=[string]$project.Project.PropertyGroup.Version
    if($SkipTests -and -not $TestOutputDir) { throw '-SkipTests ist nur für lokale Zwischenbuilds mit isoliertem Prüfziel erlaubt.' }
    if(-not $SkipTests) {
        dotnet test project/tests/KnuddelsHotkeys.Tests/KnuddelsHotkeys.Tests.csproj -c Release --logger 'trx;LogFileName=QuickKeys.trx' --results-directory (Join-Path $buildRoot 'test-results')
        if($LASTEXITCODE -ne 0) { throw 'Fach- und Oberflächenprüfungen fehlgeschlagen.' }
    } else { Write-Warning 'Tests übersprungen; kein geprüfter Release-Build.' }
    $publish=Join-Path $buildRoot 'installer-input-release'
    dotnet publish project/KnuddelsHotkeys.csproj -c Release -r win-x64 --self-contained true `
        -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
        -p:DebugType=none -p:DebugSymbols=false --output $publish
    if($LASTEXITCODE -ne 0) { throw 'Eigenständige Programmdatei konnte nicht gebaut werden.' }
    $exe=Join-Path $publish 'KnuddelsQuickKeys.exe'
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if($metadata.ProductName -ne 'Knuddels QuickKeys' -or $metadata.ProductVersion -ne $version) { throw 'Produktidentität oder Version stimmt nicht.' }
    # Tatsächlich aufgelöste Runtime-Packs statt einer zufälligen lokalen Paketversion.
    $resolved=& dotnet msbuild project/KnuddelsHotkeys.csproj -target:ResolveFrameworkReferences -property:RuntimeIdentifier=win-x64 -property:SelfContained=true -getItem:ResolvedRuntimePack
    if($LASTEXITCODE -ne 0) { throw 'Runtime-Pack-Zuordnung fehlt.' }
    $packs=($resolved -join "`n" | ConvertFrom-Json -Depth 30).Items.ResolvedRuntimePack
    $runtime=$packs | Where-Object Identity -eq 'Microsoft.NETCore.App.Runtime.win-x64' | Select-Object -First 1
    $desktop=$packs | Where-Object Identity -eq 'Microsoft.WindowsDesktop.App.Runtime.win-x64' | Select-Object -First 1
    if(-not $runtime -or -not $desktop) { throw 'Gebündelte Runtime-Packs fehlen.' }
    foreach($name in @('LICENSE.TXT','THIRD-PARTY-NOTICES.TXT')) {
        Copy-Item -LiteralPath (Join-Path $runtime.PackageDirectory $name) -Destination (Join-Path $publish ('dotnet-'+$name)) -Force
    }
    Copy-Item -LiteralPath (Join-Path $desktop.PackageDirectory 'LICENSE') -Destination (Join-Path $publish 'windowsdesktop-LICENSE.txt') -Force
    $compiler=@((Join-Path $env:LOCALAPPDATA 'Programs/Inno Setup 6/ISCC.exe'),'C:/Program Files (x86)/Inno Setup 6/ISCC.exe','C:/Program Files/Inno Setup 6/ISCC.exe') | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
    if(-not $compiler) { throw 'Inno Setup 6 fehlt.' }
    & $compiler "/DAppVersion=$version" (Join-Path $root 'project/installer/KnuddelsHotkeys.iss')
    if($LASTEXITCODE -ne 0) { throw 'Installer konnte nicht erstellt werden.' }
    $setup=Join-Path $buildRoot 'package/KnuddelsQuickKeys-Setup.exe'
    Assert-QuickKeysInstaller -LiteralPath $setup -Version $version
    & "$PSScriptRoot/test-package.ps1" -SetupPath $setup -PublishDirectory $publish
    if(-not $SkipTests) { & "$PSScriptRoot/test-release-files.ps1" -InstallerPath $setup }
    $result=Publish-QuickKeysInstaller -Source $setup -OutputDirectory $target -Version $version
    Write-Host "Fertiges geprüftes Setup: $result"
} finally { Pop-Location }
