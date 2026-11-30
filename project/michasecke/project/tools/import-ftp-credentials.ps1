[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidateScript({ Test-Path -LiteralPath $_ -PathType Leaf })]
  [string]$CredentialDocument,

  [string]$CredentialStore
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# Bereichswurzel project/michasecke; der Repository-Stamm liegt zwei Ebenen darüber.
$areaRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $areaRoot '..\..')).ProviderPath
if ([string]::IsNullOrWhiteSpace($CredentialStore)) {
  $CredentialStore = Join-Path $repoRoot '.local\michasecke\ftp\credential.xml'
}

$credentialStoreFullPath = [System.IO.Path]::GetFullPath($CredentialStore)
$localRoot = [System.IO.Path]::GetFullPath((Join-Path $repoRoot '.local\michasecke'))
if (-not $credentialStoreFullPath.StartsWith($localRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'Der verschlüsselte FTP-Zugang muss innerhalb von .local\michasecke im Repository-Stamm gespeichert werden.'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-DocxParagraphs {
  param([string]$Path)

  $archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Path).ProviderPath)
  try {
    $entry = $archive.GetEntry('word/document.xml')
    if ($null -eq $entry) {
      throw 'Die Word-Datei enthaelt keinen lesbaren Dokumentinhalt.'
    }

    $stream = $entry.Open()
    try {
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8, $true)
      try {
        [xml]$documentXml = $reader.ReadToEnd()
      }
      finally {
        $reader.Dispose()
      }
    }
    finally {
      $stream.Dispose()
    }
  }
  finally {
    $archive.Dispose()
  }

  $namespaceManager = New-Object System.Xml.XmlNamespaceManager($documentXml.NameTable)
  $namespaceManager.AddNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')

  foreach ($paragraph in $documentXml.SelectNodes('//w:p', $namespaceManager)) {
    $parts = @($paragraph.SelectNodes('.//w:t', $namespaceManager) | ForEach-Object { $_.InnerText })
    $text = ($parts -join '').Trim()
    if (-not [string]::IsNullOrWhiteSpace($text)) {
      $text
    }
  }
}

function Get-LabeledValue {
  param(
    [string[]]$Paragraphs,
    [string]$LabelPattern
  )

  foreach ($paragraph in $Paragraphs) {
    if ($paragraph -match ('^\s*(?:' + $LabelPattern + ')\s*:\s*(.+?)\s*$')) {
      return $Matches[1]
    }
  }
  return $null
}

$paragraphs = @(Get-DocxParagraphs -Path $CredentialDocument)
$username = Get-LabeledValue -Paragraphs $paragraphs -LabelPattern 'Benutzername|Username|FTP-Benutzer(?:name)?'
$plainPassword = Get-LabeledValue -Paragraphs $paragraphs -LabelPattern 'Passwort|Password|Kennwort'
$server = Get-LabeledValue -Paragraphs $paragraphs -LabelPattern 'FTP-Server(?:\s*\([^)]*\))?|Server|Host'

if ([string]::IsNullOrWhiteSpace($username) -or
    [string]::IsNullOrWhiteSpace($plainPassword) -or
    [string]::IsNullOrWhiteSpace($server)) {
  throw 'Server, Benutzername oder Passwort konnten nicht eindeutig aus der Word-Datei gelesen werden.'
}

$serverUri = $null
if (-not [System.Uri]::TryCreate($server.Trim(), [System.UriKind]::Absolute, [ref]$serverUri) -or
    $serverUri.Scheme -ne 'ftp') {
  throw 'In der Word-Datei wurde keine gueltige FTP-Serveradresse gefunden.'
}

$credentialDirectory = Split-Path -Parent $credentialStoreFullPath
New-Item -ItemType Directory -Path $credentialDirectory -Force | Out-Null

$securePassword = ConvertTo-SecureString $plainPassword -AsPlainText -Force
$credential = New-Object System.Management.Automation.PSCredential($username.Trim(), $securePassword)
$credential | Export-Clixml -LiteralPath $credentialStoreFullPath -Force

$connection = [ordered]@{
  server = $serverUri.GetLeftPart([System.UriPartial]::Authority).TrimEnd('/')
  remotePath = '/ftp/michasecke'
}
$connectionPath = Join-Path $credentialDirectory 'connection.json'
$connection | ConvertTo-Json | Set-Content -LiteralPath $connectionPath -Encoding UTF8

$plainPassword = $null
$securePassword = $null
$credential = $null

Write-Host 'FTP-Zugang lokal und Windows-benutzergebunden verschluesselt gespeichert.'
Write-Host 'Festes Uploadziel:' ($connection.server + $connection.remotePath)
