#requires -Version 7.0
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$buildRoot=Get-KCodeBuildRoot
$work=Join-Path $buildRoot ('preview-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    $source=Join-Path $work 'kcode-studio-vorschau.png'
    dotnet run --project (Join-Path $area 'project/tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj') -c Release -- --screenshot-output $source
    if($LASTEXITCODE -ne 0) { throw 'Vorschauerzeugung fehlgeschlagen.' }
    $bytes=[IO.File]::ReadAllBytes($source)
    if($bytes.Length -lt 10000 -or [Convert]::ToHexString($bytes[0..7]) -ne '89504E470D0A1A0A') { throw 'Keine vollständige PNG-Aufnahme.' }
    $directory=Join-Path $area 'project/docs/screenshots'
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $target=Join-Path $directory 'kcode-studio-vorschau.png'
    if(Test-Path -LiteralPath $target) {
        [IO.File]::Replace($source,$target,(Join-Path $work 'previous.png'))
    } else { [IO.File]::Move($source,$target) }
    Write-Host "Aktuelle echte WPF-Vorschau: $target"
} finally { Move-KCodeToRecycleBin -LiteralPath $work -AllowedRoot $buildRoot }
