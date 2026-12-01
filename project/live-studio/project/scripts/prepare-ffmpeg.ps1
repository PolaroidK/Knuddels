#requires -Version 7.0
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$areaRoot=Split-Path -Parent $projectRoot
$manifest=Get-Content (Join-Path $projectRoot 'assets/ffmpeg-manifest.json') -Raw | ConvertFrom-Json
$runtimeRoot=Join-Path $areaRoot '../../build/live-studio/ffmpeg-runtime'
$ready=$true
foreach ($property in $manifest.files.PSObject.Properties) {
    $file=Join-Path $runtimeRoot $property.Name
    if (-not (Test-Path -LiteralPath $file) -or (Get-FileHash -LiteralPath $file).Hash.ToLowerInvariant() -ne $property.Value.sha256) { $ready=$false }
}
if ($ready) { Write-Host 'Festgelegte FFmpeg-Laufzeit einschließlich aller DLLs und Lizenz geprüft.'; return }
$downloads=Join-Path $areaRoot '../../build/live-studio/downloads'
New-Item -ItemType Directory -Path $downloads -Force | Out-Null
$archivePath=Join-Path $downloads 'ffmpeg-9.0.2.zip'
if (-not (Test-Path -LiteralPath $archivePath) -or (Get-FileHash -LiteralPath $archivePath).Hash.ToLowerInvariant() -ne $manifest.archiveSha256) {
    Invoke-WebRequest -Uri $manifest.url -OutFile $archivePath
}
if ((Get-FileHash -LiteralPath $archivePath).Hash.ToLowerInvariant() -ne $manifest.archiveSha256) { throw 'FFmpeg-Archiv-Prüfsumme stimmt nicht.' }
New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
$archive=[IO.Compression.ZipFile]::OpenRead($archivePath)
try {
    foreach ($property in $manifest.files.PSObject.Properties) {
        $entry=$archive.GetEntry($property.Value.entry)
        if ($null -eq $entry) { throw 'Eine benötigte FFmpeg-Datei fehlt im Archiv.' }
        $target=Join-Path $runtimeRoot $property.Name
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$target,$true)
        if ((Get-FileHash -LiteralPath $target).Hash.ToLowerInvariant() -ne $property.Value.sha256) { throw 'FFmpeg-Dateiprüfsumme stimmt nicht.' }
    }
} finally { $archive.Dispose() }
Write-Host 'FFmpeg 9.0.2 (LGPL, Windows x64) vorbereitet und geprüft.'
