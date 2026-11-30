#requires -Version 7.0
<# Prüft und baut ausschließlich den Windows-Installer von AntiExtremismusTool. Pfade werden relativ zur
   Bereichswurzel project/anti-extremismus-tool aufgelöst; temporäre Ausgaben liegen im Repository-Stamm unter
   build/anti-extremismus-tool/. Ein relativer -TestOutputDir gilt ab dem Repository-Stamm, nie ab dem Aufrufverzeichnis. #>
[CmdletBinding()]
param([switch]$SkipTests,[switch]$SkipDesktopExport,[string]$TestOutputDir)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-AetPaths
$root=$paths.AreaRoot
$buildRoot=$paths.BuildRoot
Push-Location $root
try {
    if($SkipDesktopExport -and $TestOutputDir) { throw 'Nur einen isolierten Ausgabeparameter verwenden.' }
    if($SkipDesktopExport) { $TestOutputDir=Join-Path $buildRoot 'release-check' }
    if($TestOutputDir) {
        # Relative Prüfziele beziehen sich auf den Repository-Stamm, nicht auf das Aufrufverzeichnis.
        if(-not [IO.Path]::IsPathRooted($TestOutputDir)) { $TestOutputDir=Join-Path $paths.RepositoryRoot $TestOutputDir }
        $target=[IO.Path]::GetFullPath($TestOutputDir)
        $boundary=$buildRoot.TrimEnd('\','/')
        if(-not $target.StartsWith($boundary+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Isolierte Prüfausgaben gehören unter build/anti-extremismus-tool/ im Repository-Stamm.' }
    } else {
        $documents=[Environment]::GetFolderPath('MyDocuments')
        if(-not $documents) { throw 'Windows hat keinen Dokumente-Ordner geliefert.' }
        $target=Join-Path $documents 'Releases/Windows/AntiExtremismusTool'
    }
    New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
    & "$PSScriptRoot/check-structure.ps1"
    [xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/Directory.Build.props') -Raw
    $version=[string]$properties.Project.PropertyGroup.Version
    dotnet run --project project/tools/BrandAssets/BrandAssets.csproj -c Release -- project/assets
    if ($LASTEXITCODE -ne 0) { throw 'Icon-Erstellung fehlgeschlagen.' }
    if (-not $SkipTests) {
        foreach ($project in @('project/tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj','project/tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj')) {
            dotnet run --project $project -c Release
            if ($LASTEXITCODE -ne 0) { throw 'Funktionstests fehlgeschlagen.' }
        }
    }
    else { Write-Warning 'Tests übersprungen; nur für unveränderte, bereits geprüfte Paketierungswiederholungen.' }
    $publish=Join-Path $buildRoot 'installer-input'
    dotnet publish project/src/AntiExtremismusTool/AntiExtremismusTool.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=none -p:DebugSymbols=false -o $publish
    if ($LASTEXITCODE -ne 0) { throw 'C#-Publish fehlgeschlagen.' }
    $exe=Join-Path $publish 'AntiExtremismusTool.exe'
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if ($metadata.ProductName -ne 'AntiExtremismusTool' -or $metadata.ProductVersion -ne $version) { throw 'Programmname oder Version stimmen nicht.' }
    Invoke-AetNativeTest -Executable $exe -ExtractionDirectory (Join-Path $buildRoot 'native-test-runtime')
    Write-Host 'Veröffentlichte Anwendung: native Hotkeyregistrierung und eingebettetes Icon geprüft.'
    $compiler=@((Join-Path $env:LOCALAPPDATA 'Programs/Inno Setup 6/ISCC.exe'),'C:/Program Files (x86)/Inno Setup 6/ISCC.exe','C:/Program Files/Inno Setup 6/ISCC.exe') | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $compiler) { throw 'Inno Setup 6 fehlt.' }
    & $compiler "/DPublishDir=$publish" "/DBuildRoot=$buildRoot" "/DAppVersion=$version" project/installer/AntiExtremismusTool.iss
    if ($LASTEXITCODE -ne 0) { throw 'Setup-Erstellung fehlgeschlagen.' }
    $setup=Join-Path $buildRoot "package/AntiExtremismusTool-Setup-$version.exe"
    Assert-AetInstaller -LiteralPath $setup -Version $version
    if(-not $SkipTests) {
        & "$PSScriptRoot/test-installer.ps1" -SetupPath $setup
        if($LASTEXITCODE -ne 0) { throw 'Installer-Test fehlgeschlagen.' }
    }
    if(-not $SkipTests) {
        & "$PSScriptRoot/test-release-files.ps1" -InstallerPath $setup
    }
    $result=Publish-AetInstaller -Source $setup -OutputDirectory $target -Version $version
    Write-Host "Fertiger Bau: $result"
} finally { Pop-Location }
