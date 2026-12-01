#requires -Version 7.0
# Legt einen geprüften Installer in <Dokumente>\Releases\Windows\MischWerk Musikredaktion ab.
# Ohne -SourcePath gilt ausschließlich der von Build-Installer.ps1 bestätigte Installerpfad.
[CmdletBinding()]
param([string]$SourcePath)
$ErrorActionPreference = 'Stop'

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$setupName = 'MischWerk-Musikredaktion-Setup-1.0.exe'
$source = $SourcePath
if (!$source) {
    $validated = Join-Path $repositoryRoot '../../build/musikredaktion/validated-installer-path.txt'
    if (!(Test-Path -LiteralPath $validated -PathType Leaf)) {
        throw 'Kein geprüfter Installer vorhanden. Zuerst Build-Release.ps1 ausführen oder -SourcePath angeben.'
    }
    $source = (Get-Content -LiteralPath $validated -Raw).Trim()
}
$documents = [Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)
$destination = Join-Path $documents 'Releases\Windows\MischWerk Musikredaktion'

if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Die Setup-Datei fehlt: $source"
}

New-Item -ItemType Directory -Path $destination -Force | Out-Null
$unexpected = Get-ChildItem -LiteralPath $destination -Force | Where-Object Name -ne $setupName
if ($unexpected) {
    $names = ($unexpected | ForEach-Object Name) -join ', '
    throw "Der Release-Ordner enthält weitere Dateien oder Ordner; bitte zuerst prüfen: $names"
}

if ([IO.Path]::GetFullPath($source) -ne [IO.Path]::GetFullPath((Join-Path $destination $setupName))) {
    Copy-Item -LiteralPath $source -Destination (Join-Path $destination $setupName) -Force
}
if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath (Join-Path $destination $setupName)).Hash) {
    throw 'Die abgelegte Setup-Datei stimmt nicht mit der Quelle überein.'
}
$finalFiles = @(Get-ChildItem -LiteralPath $destination -File -Force)
if ($finalFiles.Count -ne 1 -or $finalFiles[0].Name -ne $setupName) {
    throw 'Im Release-Ordner liegt nicht ausschließlich die Setup-Datei.'
}

Write-Output "Release-Installer abgelegt: $(Join-Path $destination $setupName)"
