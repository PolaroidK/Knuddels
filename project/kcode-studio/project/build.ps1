#requires -Version 7.0
<#
Prüft und baut ausschließlich den Windows-Installer von KCode Studio.
Temporäre Ausgaben liegen ausschließlich unter build/kcode-studio/ im Repository-Stamm;
ein relativer -TestOutputDir wird gegen den Repository-Stamm aufgelöst, nie gegen das Aufrufverzeichnis.
#>
[CmdletBinding()]
param([switch]$SkipDesktopExport,[string]$DesktopReleaseDirectory,[string]$TestOutputDir)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/tools/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$repository=Get-KCodeRepositoryRoot
$buildRoot=Get-KCodeBuildRoot
Push-Location $area
try {
    if(@($PSBoundParameters.Keys | Where-Object {$_ -in @('SkipDesktopExport','DesktopReleaseDirectory','TestOutputDir')}).Count -gt 1) { throw 'Nur einen Ausgabeparameter verwenden.' }
    if($SkipDesktopExport) { $TestOutputDir='build/kcode-studio/release-check' }
    if($TestOutputDir) {
        $target=if([IO.Path]::IsPathRooted($TestOutputDir)) { [IO.Path]::GetFullPath($TestOutputDir) } else { [IO.Path]::GetFullPath((Join-Path $repository $TestOutputDir)) }
        $boundary=$buildRoot.TrimEnd('\','/')
        if(-not $target.StartsWith($boundary+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Isolierte Prüfausgabe muss unter build/kcode-studio/ im Repository-Stamm liegen.' }
    } elseif($DesktopReleaseDirectory) {
        $target=[IO.Path]::GetFullPath($DesktopReleaseDirectory)
    } else {
        $documents=[Environment]::GetFolderPath('MyDocuments')
        if(-not $documents) { throw 'Windows hat keinen Dokumente-Ordner geliefert.' }
        $target=Join-Path $documents 'Releases/Windows/KCode Studio'
    }
    & "$PSScriptRoot/tools/check-structure.ps1"
    [xml]$project=Get-Content -LiteralPath 'project/KCodeStudio.csproj' -Raw
    $version=[string]$project.Project.PropertyGroup.Version
    dotnet run --project project/tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj -c Release
    if($LASTEXITCODE -ne 0) { throw 'KCode-Fach- und Oberflächenprüfungen fehlgeschlagen.' }
    $publish=Join-Path $buildRoot 'installer-input-release'
    dotnet publish project/KCodeStudio.csproj -c Release -r win-x64 --self-contained true `
        -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
        -p:DebugType=none -p:DebugSymbols=false --output $publish
    if($LASTEXITCODE -ne 0) { throw 'Eigenständige Programmdatei konnte nicht gebaut werden.' }
    $exe=Join-Path $publish 'KCode-Studio.exe'
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if($metadata.ProductName -ne 'KCode Studio' -or $metadata.ProductVersion -ne $version) { throw 'Produktidentität oder Version stimmt nicht.' }
    Copy-Item -LiteralPath 'project/docs/INSTALLATION.txt' -Destination (Join-Path $publish 'README.txt') -Force
    Copy-Item -LiteralPath 'LICENSE' -Destination (Join-Path $publish 'LICENSE.txt') -Force
    # Tatsächlich aufgelöste Runtime-Packs statt einer zufälligen lokalen Paketversion.
    $resolved=& dotnet msbuild project/KCodeStudio.csproj -target:ResolveFrameworkReferences -property:RuntimeIdentifier=win-x64 -property:SelfContained=true -getItem:ResolvedRuntimePack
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
    & $compiler "/DMyAppVersion=$version" "/DBuildRoot=$buildRoot" (Join-Path $PSScriptRoot 'KCode-Studio.iss')
    if($LASTEXITCODE -ne 0) { throw 'Installer konnte nicht erstellt werden.' }
    $setup=Join-Path $buildRoot 'package/KCode-Studio-Setup.exe'
    Assert-KCodeInstaller -LiteralPath $setup -Version $version
    & "$PSScriptRoot/tools/test-installer.ps1" -SetupPath $setup
    & "$PSScriptRoot/tools/test-release-files.ps1" -InstallerPath $setup
    $result=Publish-KCodeInstaller -Source $setup -OutputDirectory $target -Version $version
    Write-Host "Fertiges geprüftes Setup: $result"
} finally { Pop-Location }
