#requires -Version 7.0
[CmdletBinding()]
param([string]$FirebaseConfigPath, [switch]$PreviewPackage, [string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $repositoryRoot
try {
    & (Join-Path $PSScriptRoot 'Test-Repository.ps1') -Publish -FirebaseConfigPath $FirebaseConfigPath -PreviewPackage:$PreviewPackage
    $publishDir = (Get-Content -LiteralPath '../../build/musikredaktion/validated-publish-path.txt' -Raw).Trim()
    $staging = Join-Path $repositoryRoot ('../../build/musikredaktion/installer-stage-' + [Guid]::NewGuid().ToString('N'))
    & (Join-Path $PSScriptRoot 'Build-Installer.ps1') -PublishDirectory $publishDir -OutputDirectory $staging
    if (!$PreviewPackage) { & (Join-Path $PSScriptRoot 'Test-DeliveryGuards.ps1') -PublishDirectory $publishDir }
    if (!$OutputDirectory) {
        $OutputDirectory = if ($PreviewPackage) { Join-Path $repositoryRoot '../../build/musikredaktion/preview-installer' }
            else { Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Releases/Windows/MischWerk Musikredaktion' }
    }
    $OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
    $source = Join-Path $staging 'MischWerk-Musikredaktion-Setup-1.1.exe'
    $destination = Join-Path $OutputDirectory 'MischWerk-Musikredaktion-Setup-1.1.exe'
    $temporary = $destination + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    Copy-Item -LiteralPath $source -Destination $temporary
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $temporary).Hash) { throw 'Installer-Kopie stimmt nicht mit dem geprüften Ergebnis überein.' }
    [IO.File]::Move($temporary, $destination, $true)
    $destination | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/musikredaktion/validated-installer-path.txt') -Encoding utf8
    Write-Output "Lokaler Installer: $destination"
    if ($PreviewPackage) { Write-Warning 'Vorschaupaket ohne Produktionsverbindung; keine Nutzerauslieferung.' }
} finally { Pop-Location }
