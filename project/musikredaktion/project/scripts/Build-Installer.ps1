#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$PublishDirectory, [Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$source = (Resolve-Path -LiteralPath $PublishDirectory).Path
$destination = [IO.Path]::GetFullPath($OutputDirectory)
$compiler = & (Join-Path $PSScriptRoot 'Prepare-InstallerCompiler.ps1')
# Lange frische Checkout-Pfade dürfen den 32-Bit-Compiler nicht an MAX_PATH
# scheitern lassen. Die kurzlebige Zuordnung zeigt nur auf das geprüfte Paket.
$used = [Environment]::GetLogicalDrives()
$letter = 90..68 | ForEach-Object { [string][char]$_ } | Where-Object { ($_ + ':\') -notin $used } | Select-Object -First 1
if (!$letter) { throw 'Für den Installerbau ist kein freier temporärer Laufwerksbuchstabe verfügbar.' }
$alias = $letter + ':'
$created = $false
try {
    & subst.exe $alias $source
    if ($LASTEXITCODE -ne 0) { throw 'Der kurze temporäre Paketpfad konnte nicht angelegt werden.' }
    $created = $true
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    & $compiler ('/DPublishDir=' + $alias + '\') ('/O' + $destination) (Join-Path $repositoryRoot 'project/installer/MischWerk-Musikredaktion.iss')
    if ($LASTEXITCODE -ne 0) { throw 'Installer-Erstellung fehlgeschlagen.' }
    $installer = Join-Path $destination 'MischWerk-Musikredaktion-Setup-1.2.exe'
    if (!(Test-Path -LiteralPath $installer -PathType Leaf)) { throw 'Der Compiler hat keinen Installer erzeugt.' }
    $installer | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/musikredaktion/validated-installer-path.txt') -Encoding utf8
}
finally {
    if ($created) {
        $mapping = @(& subst.exe | Where-Object { $_.StartsWith($alias + '\:', [StringComparison]::OrdinalIgnoreCase) })
        if ($mapping.Count -ne 1 -or ($mapping[0] -split '=>', 2)[1].Trim() -ine $source) { throw 'Die temporäre Laufwerkszuordnung wurde verändert und bleibt zur Sicherheit bestehen.' }
        & subst.exe $alias /D
        if ($LASTEXITCODE -ne 0) { throw 'Die temporäre Laufwerkszuordnung konnte nicht freigegeben werden.' }
    }
}
