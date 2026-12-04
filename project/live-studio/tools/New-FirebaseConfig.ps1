#requires -Version 7.0
<#
.SYNOPSIS
    Legt die öffentliche Firebase-Clientkonfiguration für Quellstart und MSI-Bau unter build/live-studio/config/ ab.
.DESCRIPTION
    Quelle ist MISCHWERK_FIREBASE_CONFIG_JSON, -ConfigPath oder die lokale ignorierte Datei
    .local/live-studio/firebase-config.json im Repository-Stamm (Vorlage: firebase-config.json.example der
    Bereichswurzel). Übernommen werden ausschließlich apiKey und projectId.
#>
[CmdletBinding()]
param([string]$ConfigPath)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$targetPath=Join-Path $projectRoot '../../build/live-studio/config/firebase-config.json'
try {
    if ($env:MISCHWERK_FIREBASE_CONFIG_JSON) { $text=$env:MISCHWERK_FIREBASE_CONFIG_JSON }
    else {
        $candidates=if ($ConfigPath) { @($ConfigPath) } else {
            @($targetPath,(Join-Path $projectRoot '../../.local/live-studio/firebase-config.json'),(Join-Path $env:APPDATA 'de.solvex.livestudio/firebase-config.json'),(Join-Path $env:APPDATA 'mischwerk/firebase-config.json'))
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
