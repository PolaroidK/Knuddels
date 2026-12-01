$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$assetRoot = Join-Path $repositoryRoot '../../build/musikredaktion/musikschnitt-assets'
New-Item -ItemType Directory -Path $assetRoot -Force | Out-Null
$manifest = Get-Content -LiteralPath (Join-Path $repositoryRoot 'project/MusikSchnitt/assets-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
foreach ($asset in $manifest) {
    if ([IO.Path]::GetFileName([string]$asset.name) -ne [string]$asset.name) { throw 'Ungültiger Modellname.' }
    $target = Join-Path $assetRoot $asset.name
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $asset.sha256) { continue }
    $download = Join-Path $assetRoot ('.' + $asset.name + '.download')
    Write-Host "Lade Schnittmodell oder Audiowerkzeug: $($asset.name) …"
    if ($asset.kind -eq 'wheel') {
        $archivePath = Join-Path $assetRoot '.ffmpeg-wheel.download'
        Invoke-WebRequest -Uri $asset.url -OutFile $archivePath
        if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash -ne $asset.archive_sha256) { throw 'Die FFmpeg-Archivprüfsumme stimmt nicht.' }
        $archive = [IO.Compression.ZipFile]::OpenRead($archivePath)
        try {
            $entry = $archive.GetEntry([string]$asset.entry)
            if ($null -eq $entry) { throw 'FFmpeg fehlt im Archiv.' }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $download, $true)
        } finally { $archive.Dispose() }
        Remove-Item -LiteralPath $archivePath
    } else { Invoke-WebRequest -Uri $asset.url -OutFile $download }
    if ((Get-FileHash -LiteralPath $download -Algorithm SHA256).Hash -ne $asset.sha256) { throw "Die Prüfsumme stimmt nicht: $($asset.name)" }
    Move-Item -LiteralPath $download -Destination $target -Force
}
Write-Host 'Schnittmodelle und Audiowerkzeug geprüft.'
