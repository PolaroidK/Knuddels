# Legt die freigegebene Firebase-Clientverbindung für den nächsten MSI-Bau unter build/verwaltung/config/firebase-client.json
# im Repository-Stamm ab; der Publish im WiX-Projekt liefert sie als Einrichtung/firebase-client.json mit.
# Übernommen werden ausschließlich die vier öffentlichen Clientfelder, niemals Konten oder Sitzungen.
# -Remove entfernt die abgelegte Verbindung; danach entsteht wieder ein Prüfpaket ohne Produktionsverbindung.
[CmdletBinding(DefaultParameterSetName = 'Set')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Set')][string]$FirebaseConfigPath,
    [Parameter(Mandatory, ParameterSetName = 'Remove')][switch]$Remove
)
$ErrorActionPreference = 'Stop'
$configDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../build/verwaltung/config'))
$clientPath = Join-Path $configDirectory 'firebase-client.json'
if ($Remove) {
    Remove-Item -LiteralPath $clientPath -ErrorAction SilentlyContinue
    Write-Output 'Gebündelte Clientverbindung entfernt.'
    return
}
$sourcePath = (Resolve-Path -LiteralPath $FirebaseConfigPath).Path
if ($sourcePath -eq $clientPath) { throw 'Die Quelle muss außerhalb von build/verwaltung/config im Repository-Stamm liegen.' }
$inputConfig = Get-Content -LiteralPath $sourcePath -Raw | ConvertFrom-Json
if (!$inputConfig.ApiKey -or $inputConfig.ApiKey.StartsWith('DEIN') -or $inputConfig.ProjectId -cne 'radio-mischwerk' -or $inputConfig.DatabaseId -cne '(default)') { throw 'Die Clientdatei ist unvollständig oder gehört nicht zum freigegebenen Projekt.' }
New-Item -ItemType Directory -Path $configDirectory -Force | Out-Null
[ordered]@{ ApiKey = $inputConfig.ApiKey; ProjectId = $inputConfig.ProjectId; DatabaseId = $inputConfig.DatabaseId; StorageBucket = $inputConfig.StorageBucket } | ConvertTo-Json | Set-Content -LiteralPath $clientPath -Encoding utf8
Write-Output 'Freigegebene Clientverbindung für den MSI-Bau abgelegt.'
