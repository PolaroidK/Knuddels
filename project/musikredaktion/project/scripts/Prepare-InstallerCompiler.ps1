[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$root = Join-Path $repositoryRoot '../../build/musikredaktion/tools/InnoCompiler-6.7.1'
$archive = Join-Path $repositoryRoot '../../build/musikredaktion/tools/innosetup-6.7.1.zip'
$expected = '00A5A07E8A4BD3A30364CB579D744677B37ADFC22E365099CB01B8BD1E651828'
New-Item -ItemType Directory -Path (Split-Path $archive) -Force | Out-Null
if (!(Test-Path -LiteralPath $archive) -or (Get-FileHash -LiteralPath $archive).Hash -ne $expected) {
    Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/tools.innosetup/6.7.1/tools.innosetup.6.7.1.nupkg' -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne $expected) { throw 'Der Installer-Compiler stimmt nicht mit dem festgelegten Paket überein.' }
# Auch bereits entpackte Dateien werden aus dem geprüften Archiv erneuert.
Expand-Archive -LiteralPath $archive -DestinationPath $root -Force
Join-Path $root 'tools/ISCC.exe'
