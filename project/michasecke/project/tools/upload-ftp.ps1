[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param(
  [switch]$SkipBuild,
  [switch]$TestConnection,
  [switch]$ForceFull,
  [switch]$KeepRemoteFiles,
  [switch]$UseTls,
  [string]$CredentialStore
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$utf8Output = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8Output
$OutputEncoding = $utf8Output
. (Join-Path $PSScriptRoot 'michasecke-ftp-client.ps1')

# Bereichswurzel project/michasecke; der Repository-Stamm liegt zwei Ebenen darüber.
$areaRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $areaRoot '..\..')).ProviderPath
$sourcePath = Join-Path $repoRoot 'build\michasecke\dist'
$manifestName = '.michasecke-deploy-manifest.json'
if ([string]::IsNullOrWhiteSpace($CredentialStore)) {
  $CredentialStore = Join-Path $repoRoot '.local\michasecke\ftp\credential.xml'
}

$credentialStoreFullPath = [System.IO.Path]::GetFullPath($CredentialStore)
$localStateDirectory = Split-Path -Parent $credentialStoreFullPath
$connectionPath = Join-Path $localStateDirectory 'connection.json'
$remoteManifestPath = Join-Path $localStateDirectory 'remote-deploy-manifest.json'
$currentManifestPath = Join-Path $localStateDirectory 'current-deploy-manifest.json'
$planPath = Join-Path $localStateDirectory 'deploy-plan.json'

if (-not (Test-Path -LiteralPath $credentialStoreFullPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $connectionPath -PathType Leaf)) {
  throw 'Der lokale FTP-Zugang fehlt. Zuerst project/tools/import-ftp-credentials.ps1 ausfuehren.'
}

if (-not $SkipBuild) {
  & npm.cmd run build --prefix (Join-Path $areaRoot 'project')
  if ($LASTEXITCODE -ne 0) { throw 'Der geprüfte Uploadstand konnte nicht erzeugt werden.' }
}
if (-not (Test-Path -LiteralPath $sourcePath -PathType Container)) {
  throw 'Der erzeugte FTP-Kandidat build/michasecke/dist/ fehlt.'
}

$credential = Import-Clixml -LiteralPath $credentialStoreFullPath
$connection = Get-Content -Raw -LiteralPath $connectionPath | ConvertFrom-Json
$serverUri = $null
if (-not [System.Uri]::TryCreate([string]$connection.server, [System.UriKind]::Absolute, [ref]$serverUri) -or
    $serverUri.Scheme -ne 'ftp' -or $serverUri.Host -ine 'appupload.knuddels.de') {
  throw 'Aus Sicherheitsgruenden ist nur ftp://appupload.knuddels.de als Uploadserver erlaubt.'
}
$remotePath = ([string]$connection.remotePath).TrimEnd('/')
if ($remotePath -cne '/ftp/michasecke') {
  throw 'Aus Sicherheitsgruenden ist nur der Zielordner /ftp/michasecke erlaubt.'
}

Initialize-MichaseckeFtpClient -Credential $credential -ServerUri $serverUri -RemotePath $remotePath -UseTls $UseTls.IsPresent
$targetLabel = $serverUri.GetLeftPart([System.UriPartial]::Authority).TrimEnd('/') + $remotePath
if ($TestConnection) {
  [void](Get-MichaseckeFtpNames)
  Write-Host 'FTP-Verbindung und Zielordner erfolgreich geprueft:' $targetLabel
  return
}

$remoteManifestLoaded = $false
if (-not $ForceFull -and -not $KeepRemoteFiles) {
  try {
    $remoteManifest = Get-MichaseckeFtpText -RelativePath $manifestName
    [System.IO.File]::WriteAllText($remoteManifestPath, $remoteManifest, (New-Object System.Text.UTF8Encoding($false)))
    $remoteManifestLoaded = $true
  } catch {
    Write-Host 'Kein verlässliches Remote-Manifest verfügbar; sicherer Vollspiegel wird verwendet.'
  }
}

$plannerArguments = @(
  (Join-Path $PSScriptRoot 'create-ftp-deploy-plan.js'),
  '--source', $sourcePath,
  '--plan', $planPath,
  '--manifest', $currentManifestPath
)
if ($remoteManifestLoaded) { $plannerArguments += @('--remote-manifest', $remoteManifestPath) }
if ($ForceFull -or $KeepRemoteFiles) { $plannerArguments += '--force-full' }
& node @plannerArguments
if ($LASTEXITCODE -ne 0) { throw 'Der FTP-Deploymentplan konnte nicht erstellt werden.' }

$plan = [System.IO.File]::ReadAllText($planPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$uploadPaths = @($plan.uploadPaths)
$deletePaths = @($plan.deletePaths)
$operationDescription = "$($plan.mode): $($uploadPaths.Count) Uploads, $($deletePaths.Count) gezielte Loeschungen"
Write-Host 'FTP-Deploymentplan:' $operationDescription
Write-Host 'Grund:' $plan.reason

if ($plan.mode -eq 'incremental' -and $uploadPaths.Count -eq 0 -and $deletePaths.Count -eq 0) {
  Write-Host 'FTP ist bereits aktuell; keine Remote-Aenderung erforderlich:' $targetLabel
  return
}
if (-not $PSCmdlet.ShouldProcess($targetLabel, $operationDescription)) { return }

if ($plan.mode -eq 'full' -and -not $KeepRemoteFiles) {
  Write-Host 'Vollspiegel-Rueckfall: bereinige ausschließlich den geschuetzten Zielordner:' $targetLabel
  foreach ($name in @(Get-MichaseckeFtpNames)) {
    Remove-MichaseckeFtpEntry -RelativePath $name
  }
}

$confirmedDirectories = @{}
function Confirm-UploadParent {
  param([string]$RelativePath)
  $parent = [System.IO.Path]::GetDirectoryName($RelativePath).Replace('\', '/')
  if (-not $parent) { return }
  $current = ''
  foreach ($segment in $parent.Split('/')) {
    $current = if ($current) { $current + '/' + $segment } else { $segment }
    if (-not $confirmedDirectories.ContainsKey($current)) {
      Confirm-MichaseckeFtpDirectory -RelativePath $current
      $confirmedDirectories[$current] = $true
    }
  }
}

function Send-PlannedFile {
  param([string]$RelativePath, [int]$Position, [int]$Total)
  Confirm-UploadParent -RelativePath $RelativePath
  $localPath = Join-Path $sourcePath ($RelativePath.Replace('/', '\'))
  Send-MichaseckeFtpFile -RelativePath $RelativePath -LocalPath $localPath | Out-Null
  Write-Host ('[' + $Position + '/' + $Total + ']') $RelativePath
}

$regularUploads = @($uploadPaths | Where-Object { $_ -ne 'app.config' })
$activationUpload = @($uploadPaths | Where-Object { $_ -eq 'app.config' })
$uploaded = 0
foreach ($relativePath in $regularUploads) {
  $uploaded++
  Send-PlannedFile -RelativePath $relativePath -Position $uploaded -Total $uploadPaths.Count
}
foreach ($relativePath in $deletePaths) {
  $removed = Remove-MichaseckeFtpFileIfPresent -RelativePath $relativePath
  Write-Host $(if ($removed) { '[entfernt]' } else { '[bereits entfernt]' }) $relativePath
}
foreach ($relativePath in $activationUpload) {
  $uploaded++
  Send-PlannedFile -RelativePath $relativePath -Position $uploaded -Total $uploadPaths.Count
}

if ($KeepRemoteFiles) {
  [void](Remove-MichaseckeFtpFileIfPresent -RelativePath $manifestName)
  Write-Host 'Kompatibilitaetsmodus ohne Bereinigung: Manifest entfernt, damit der naechste Lauf sicher vollstaendig prueft.'
} else {
  $manifestContent = [System.IO.File]::ReadAllText($currentManifestPath, [System.Text.Encoding]::UTF8)
  Send-MichaseckeFtpText -RelativePath $manifestName -Content $manifestContent | Out-Null
}

Write-Host "FTP-Upload erfolgreich abgeschlossen: $targetLabel ($($uploadPaths.Count) Uploads, $($deletePaths.Count) Loeschungen)."
