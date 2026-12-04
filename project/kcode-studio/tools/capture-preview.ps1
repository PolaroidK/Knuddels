#requires -Version 7.0
<#
Erneuert docs/screenshots/kcode-studio-vorschau.png aus der echten WPF-Ansicht: Der Grundtest rendert sie mit
synthetischen Texten und speichert sie nur mit gesetzter Variable KCODE_STUDIO_VORSCHAU. Der Prüfstand liegt unter
build/kcode-studio/ im Repository-Stamm und wird danach gelöscht.
#>
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$buildRoot=[IO.Path]::GetFullPath((Join-Path $area '../../build/kcode-studio'))
$work=Join-Path $buildRoot ('preview-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    $source=Join-Path $work 'kcode-studio-vorschau.png'
    $env:KCODE_STUDIO_VORSCHAU=$source
    try {
        dotnet test (Join-Path $area 'tests/KCodeStudio.UiTests/KCodeStudio.UiTests.csproj') -c Release --filter 'Category=Grundtest' --results-directory (Join-Path $work 'test-results')
        if($LASTEXITCODE -ne 0) { throw 'Vorschauerzeugung fehlgeschlagen.' }
    } finally { Remove-Item Env:\KCODE_STUDIO_VORSCHAU -ErrorAction SilentlyContinue }
    $bytes=[IO.File]::ReadAllBytes($source)
    if($bytes.Length -lt 10000 -or [Convert]::ToHexString($bytes[0..7]) -ne '89504E470D0A1A0A') { throw 'Keine vollständige PNG-Aufnahme.' }
    $directory=Join-Path $area 'docs/screenshots'
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $target=Join-Path $directory 'kcode-studio-vorschau.png'
    if(Test-Path -LiteralPath $target) {
        [IO.File]::Replace($source,$target,(Join-Path $work 'previous.png'))
    } else { [IO.File]::Move($source,$target) }
    Write-Host "Aktuelle echte WPF-Vorschau: $target"
} finally { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
