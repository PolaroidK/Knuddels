#requires -Version 7.0
# Stellt den mitgelieferten Discogs-Auszug aus der versionierten Fassung bereit, ohne Netzzugriff.
# Mit -Rebuild wird er aus dem festgelegten CC0-Monatsabzug neu erzeugt (Betreiberschritt;
# Discogs sperrt automatische Abrufe von CI-Rechnern). Voraussetzung: Lösung in Release gebaut.
[CmdletBinding()]
param([switch]$Rebuild)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$source = Join-Path $repositoryRoot 'project/Aufbereitung'
$manifest = Get-Content -LiteralPath (Join-Path $source 'discogs-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pack = Join-Path $source 'discogs-genres.pack'
$root = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/musikredaktion/genre-auszug'))
New-Item -ItemType Directory -Path $root -Force | Out-Null
$target = Join-Path $root 'discogs-genres.bin'
function Get-Sha([string]$Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash }
function Invoke-GenreTool([string[]]$Arguments) {
    & dotnet run --project (Join-Path $repositoryRoot 'project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj') --configuration Release --no-build --no-restore -- @Arguments
    if ($LASTEXITCODE -ne 0) { throw 'Der Discogs-Auszug konnte nicht bereitgestellt werden.' }
}
$temporary = Join-Path $root 'discogs-genres.neu'
if ($Rebuild) {
    $archive = Join-Path $root $manifest.name
    if (!(Test-Path -LiteralPath $archive) -or (Get-Sha $archive) -ne $manifest.sha256) {
        $download = $archive + '.download'
        Write-Output "Lade $($manifest.name) …"
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri $manifest.url -OutFile $download -TimeoutSec 900
        if ((Get-Sha $download) -ne $manifest.sha256) { throw 'Die Prüfsumme des Discogs-Abzugs stimmt nicht.' }
        [IO.File]::Move($download, $archive, $true)
    }
    Invoke-GenreTool @('--genre-auszug', '--abzug', $archive, '--ziel', $temporary, '--stand', $manifest.source)
    Invoke-GenreTool @('--genre-packen', '--quelle', $temporary, '--ziel', $pack)
    Write-Output "Auszug $(Get-Sha $temporary), versionierte Fassung $(Get-Sha $pack). Abweichungen in discogs-manifest.json nachführen."
}
if (!(Test-Path -LiteralPath $pack) -or (Get-Sha $pack) -ne $manifest.pack_sha256) { throw 'Die versionierte Fassung des Discogs-Auszugs fehlt oder weicht ab.' }
if ((Test-Path -LiteralPath $target) -and (Get-Sha $target) -eq $manifest.index_sha256) { Write-Output 'Discogs-Auszug geprüft.'; return }
Invoke-GenreTool @('--genre-entpacken', '--quelle', $pack, '--ziel', $temporary)
$hash = Get-Sha $temporary
if ($hash -ne $manifest.index_sha256) { throw "Der Discogs-Auszug weicht vom festgelegten Stand ab: $hash" }
[IO.File]::Move($temporary, $target, $true)
Write-Output 'Discogs-Auszug entpackt und geprüft.'
