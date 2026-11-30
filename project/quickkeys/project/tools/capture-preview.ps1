#requires -Version 7.0
param([switch]$TypingHelper)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$work=Join-Path $paths.BuildRoot ('preview-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    $name=if($TypingHelper) {'quickkeys-tastaturhelfer.png'} else {'quickkeys-1.0.png'}
    $mode=if($TypingHelper) {'--capture-typing-preview'} else {'--capture-preview'}
    $source=Join-Path $work $name
    dotnet run --project (Join-Path $root 'project/KnuddelsHotkeys.csproj') -c Release -- $mode $source
    if($LASTEXITCODE -ne 0) { throw 'Passive WPF-Aufnahme fehlgeschlagen.' }
    $bytes=[IO.File]::ReadAllBytes($source)
    if($bytes.Length -lt 10000 -or [Convert]::ToHexString($bytes[0..7]) -ne '89504E470D0A1A0A') { throw 'Unvollständige PNG-Aufnahme.' }
    $directory=Join-Path $root 'project/docs/screenshots'
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $target=Join-Path $directory $name
    if(Test-Path -LiteralPath $target) { [IO.File]::Replace($source,$target,(Join-Path $work 'previous.png')) }
    else { [IO.File]::Move($source,$target) }
    Write-Host "Aktuelle echte WPF-Vorschau: $target"
} finally { Move-QuickKeysToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot }
