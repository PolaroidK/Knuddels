#requires -Version 7.0
<#
Erneuert die Vorschaubilder unter docs/screenshots/ aus der tatsächlichen passiven WPF-Ansicht mit synthetischen
Standardbausteinen (-TypingHelper: Reiter des Tastaturhelfers). Der Prüfstand liegt unter build/quickkeys/ im
Repository-Stamm und wird danach gelöscht.
#>
param([switch]$TypingHelper)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$buildRoot=[IO.Path]::GetFullPath((Join-Path $root '../../build/quickkeys'))
$work=Join-Path $buildRoot ('preview-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    $name=if($TypingHelper) {'quickkeys-tastaturhelfer.png'} else {'quickkeys-1.0.png'}
    $mode=if($TypingHelper) {'--capture-typing-preview'} else {'--capture-preview'}
    $source=Join-Path $work $name
    dotnet run --project (Join-Path $root 'src/KnuddelsHotkeys/KnuddelsHotkeys.csproj') -c Release -- $mode $source
    if($LASTEXITCODE -ne 0) { throw 'Passive WPF-Aufnahme fehlgeschlagen.' }
    $bytes=[IO.File]::ReadAllBytes($source)
    if($bytes.Length -lt 10000 -or [Convert]::ToHexString($bytes[0..7]) -ne '89504E470D0A1A0A') { throw 'Unvollständige PNG-Aufnahme.' }
    $directory=Join-Path $root 'docs/screenshots'
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $target=Join-Path $directory $name
    if(Test-Path -LiteralPath $target) { [IO.File]::Replace($source,$target,(Join-Path $work 'previous.png')) }
    else { [IO.File]::Move($source,$target) }
    Write-Host "Aktuelle echte WPF-Vorschau: $target"
} finally { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
