#requires -Version 7.0
[CmdletBinding()]
param([string]$ConfigPath)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$targetPath=Join-Path $projectRoot '../../build/live-studio/config/firebase-config.json'
try {
    if ($env:MISCHWERK_FIREBASE_CONFIG_JSON) { $text=$env:MISCHWERK_FIREBASE_CONFIG_JSON }
    else {
        $candidates=if ($ConfigPath) { @($ConfigPath) } else {
            @($targetPath,(Join-Path $projectRoot 'firebase/firebase-config.json'),(Join-Path $env:APPDATA 'de.solvex.livestudio/firebase-config.json'),(Join-Path $env:APPDATA 'mischwerk/firebase-config.json'))
        }
        $source=$candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        if (-not $source) { throw 'missing' }
        $text=[IO.File]::ReadAllText($source)
    }
    $config=$text | ConvertFrom-Json
    if ($config.projectId -ne 'radio-mischwerk' -or $config.apiKey -notmatch '^[A-Za-z0-9_-]{20,128}$') { throw 'invalid' }
    # Ausschließlich die beiden öffentlichen Firebase-Clientfelder übernehmen.
    $public=[ordered]@{apiKey=[string]$config.apiKey;projectId=[string]$config.projectId}
} catch { throw 'Gültige Firebase-Clientkonfiguration fehlt. ConfigPath oder MISCHWERK_FIREBASE_CONFIG_JSON verwenden.' }
New-Item -ItemType Directory -Path (Split-Path -Parent $targetPath) -Force | Out-Null
[IO.File]::WriteAllText($targetPath,($public | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
Write-Host 'Firebase-Clientkonfiguration mit erlaubten Feldern für das Paket vorbereitet.'
