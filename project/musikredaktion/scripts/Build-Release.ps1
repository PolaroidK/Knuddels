#requires -Version 7.0
# Vollständiger lokaler Build: Prüfweg, Client-Verbindung, MSI über das WiX-Projekt unter installer/,
# Paketprüfung des darin veröffentlichten Programmordners und Schutzprüfungen. Die MSI bleibt unter
# build/musikredaktion/; die Releases-Ablage füllt ausschließlich Brieftaube aus dem veröffentlichten GitHub-Release.
[CmdletBinding()]
param([string]$FirebaseConfigPath, [switch]$PreviewPackage, [string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$buildRoot = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/musikredaktion'))
[xml]$props = Get-Content -LiteralPath (Join-Path $repositoryRoot 'Directory.Build.props') -Raw
$version = "$($props.Project.PropertyGroup.Version)".Trim()
if ($version -notmatch '^\d+\.\d+$') { throw "Die Produktversion fehlt oder ist ungültig: '$version'" }
$msiName = "$($props.Project.PropertyGroup.ReleaseAsset)".Trim().Replace('$(Version)', $version)
Push-Location $repositoryRoot
try {
    & (Join-Path $PSScriptRoot 'Test-Repository.ps1')
    & (Join-Path $PSScriptRoot 'Prepare-FirebaseClient.ps1') -ConfigPath $FirebaseConfigPath -AllowPreview:$PreviewPackage
    # Jeder Lauf erhält einen neuen Ordner; vorhandene Dateien können keinen Erfolg vortäuschen.
    $staging = Join-Path $buildRoot ('installer-stage-' + [Guid]::NewGuid().ToString('N'))
    $installerProject = @(Get-ChildItem -Path (Join-Path $repositoryRoot 'installer/*.wixproj') -File)
    if ($installerProject.Count -ne 1) { throw 'installer/ braucht genau ein WiX-Projekt.' }
    & dotnet build $installerProject[0].FullName -c Release --no-incremental "-p:Version=$version" -o $staging
    if ($LASTEXITCODE -ne 0) { throw 'Die MSI ließ sich nicht bauen.' }
    $source = Join-Path $staging $msiName
    if (!(Test-Path -LiteralPath $source -PathType Leaf)) { throw "Das WiX-Projekt hat $msiName nicht erzeugt." }
    # Geprüft wird genau der Programmordner, den das WiX-Projekt verpackt hat.
    $publishDir = Join-Path $buildRoot 'msi-paket'
    & (Join-Path $PSScriptRoot 'Test-Publish.ps1') -PublishDirectory $publishDir -AllowPreview:$PreviewPackage
    $publishDir | Set-Content -LiteralPath (Join-Path $buildRoot 'validated-publish-path.txt') -Encoding utf8
    if (!$PreviewPackage) { & (Join-Path $PSScriptRoot 'Test-DeliveryGuards.ps1') -PublishDirectory $publishDir }
    if (!$OutputDirectory) { $OutputDirectory = Join-Path $buildRoot ($PreviewPackage ? 'preview-installer' : 'installer') }
    $OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
    if (!$OutputDirectory.StartsWith($buildRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Lokale Builds bleiben unter $buildRoot; die Releases-Ablage füllt ausschließlich Brieftaube."
    }
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
    $destination = Join-Path $OutputDirectory $msiName
    $temporary = $destination + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    Copy-Item -LiteralPath $source -Destination $temporary
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $temporary).Hash) { throw 'Installer-Kopie stimmt nicht mit dem geprüften Ergebnis überein.' }
    [IO.File]::Move($temporary, $destination, $true)
    $destination | Set-Content -LiteralPath (Join-Path $buildRoot 'validated-installer-path.txt') -Encoding utf8
    Write-Output "Lokaler Installer: $destination"
    if ($PreviewPackage) { Write-Warning 'Vorschaupaket ohne Produktionsverbindung; keine Nutzerauslieferung.' }
} finally { Pop-Location }
