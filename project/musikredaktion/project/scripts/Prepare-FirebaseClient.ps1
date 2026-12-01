[CmdletBinding()]
param([string]$ConfigPath, [switch]$AllowPreview)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if ([string]::IsNullOrWhiteSpace($ConfigPath) -and !$AllowPreview) {
    $ConfigPath = Join-Path $env:LOCALAPPDATA 'MischWerk/Musikredaktion/firebase-config.json'
}
$target = Join-Path $repositoryRoot '../../build/musikredaktion/firebase-client.json'
# Ein fehlgeschlagener neuer Lauf darf keine alte Verbindung freigeben.
if (Test-Path -LiteralPath $target) {
    Add-Type -AssemblyName Microsoft.VisualBasic
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($target, [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)
}
if ([string]::IsNullOrWhiteSpace($ConfigPath) -or !(Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
    # Ein Vorschau-Build ohne Verbindung darf keine frühere Produktionskonfiguration übernehmen.
    if (!$AllowPreview) { throw 'Für einen auslieferbaren Installer fehlt die externe Firebase-Client-Verbindung. Nur ausdrücklich mit -AllowPreview ist ein Vorschaupaket zulässig.' }
    Write-Output 'Keine Client-Verbindung angegeben: Paket wird ausschließlich als lokale Vorschau erstellt.'
    return
}
$config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($config.ApiKey) -or [string]::IsNullOrWhiteSpace($config.StorageBucket) -or $config.ProjectId -ne 'radio-mischwerk' -or $config.DatabaseId -ne '(default)') {
    throw 'Die Client-Verbindung muss das bestehende MischWerk-Firebase-Projekt mit der Standarddatenbank verwenden.'
}
# Ausschließlich öffentliche Client-Verbindungsdaten, niemals Konten, Token oder private Zusatzfelder.
$client = [ordered]@{ ApiKey = [string]$config.ApiKey; ProjectId = [string]$config.ProjectId; DatabaseId = [string]$config.DatabaseId }
$client.StorageBucket = [string]$config.StorageBucket
New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
$client | ConvertTo-Json | Set-Content -LiteralPath $target -Encoding utf8
Write-Output 'MischWerk-Client-Verbindung für direkte Anmeldung vorbereitet; keine Kontodaten übernommen.'
