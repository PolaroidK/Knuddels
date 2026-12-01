#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$manifest = Get-Content -LiteralPath (Join-Path $repositoryRoot 'project/MusikSchnitt/Ramp/runtime-manifest.json') -Raw | ConvertFrom-Json
$pythonAsset = @($manifest | Where-Object kind -eq 'python')
if ($pythonAsset.Count -ne 1) { throw 'Genau eine festgelegte Python-Runtime ist erforderlich.' }
$cache = Join-Path $repositoryRoot '../../build/musikredaktion/ramp-runtime-archives'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$archive = Join-Path $cache $pythonAsset[0].filename
if (!(Test-Path -LiteralPath $archive) -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $pythonAsset[0].sha256) {
    $temporary = $archive + '.download'
    Invoke-WebRequest -Uri $pythonAsset[0].url -OutFile $temporary -TimeoutSec 180
    if ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash -ne $pythonAsset[0].sha256) { throw 'Die Python-Prüfsumme stimmt nicht.' }
    [IO.File]::Move($temporary, $archive, $true)
}
# Eigene Bootstrap-Runtime statt einer global installierten Python-Version.
$bootstrap = Join-Path $repositoryRoot ('../../build/musikredaktion/ramp-bootstrap-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $bootstrap -Force | Out-Null
try {
    Expand-Archive -LiteralPath $archive -DestinationPath $bootstrap
    $runtimeArguments = @('-X', 'utf8', '-I', '-S', '-B', (Join-Path $PSScriptRoot 'Prepare-RampRuntime.py'), '--root', $repositoryRoot)
    & (Join-Path $bootstrap 'python.exe') @runtimeArguments
    if ($LASTEXITCODE -ne 0) { throw 'Die vollständige Ramp-Runtime konnte nicht vorbereitet werden.' }
} finally {
    $resolvedBootstrap = [IO.Path]::GetFullPath($bootstrap)
    $buildRoot = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/musikredaktion'))
    if ([IO.Path]::GetDirectoryName($resolvedBootstrap) -ne $buildRoot -or !([IO.Path]::GetFileName($resolvedBootstrap)).StartsWith('ramp-bootstrap-')) {
        throw 'Ungültiges Bootstrap-Bereinigungsziel.'
    }
    if (Test-Path -LiteralPath $resolvedBootstrap) {
        Add-Type -AssemblyName Microsoft.VisualBasic
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($resolvedBootstrap,
            [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)
    }
}
