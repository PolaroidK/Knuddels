#requires -Version 7.0
<# Erneuert die einzige versionierte Vorschau project/docs/screenshots/kontextpruefung-beispiel.png aus der tatsächlichen
   WPF-Ansicht mit synthetischem Text. Zwischenstände liegen ausschließlich unter build/anti-extremismus-tool/ im
   Repository-Stamm; das bisherige Bild wandert in den Windows-Papierkorb. #>
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-AetPaths
$root=$paths.AreaRoot
$work=Join-Path $paths.BuildRoot ('preview-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
Push-Location $root
try {
    $image=Join-Path $work 'kontextpruefung-beispiel.png'
    dotnet run --project project/tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj -c Release -- --screenshot-output $image
    if($LASTEXITCODE -ne 0) { throw 'Die Aufnahme der echten WPF-Ansicht ist fehlgeschlagen.' }
    $bytes=[IO.File]::ReadAllBytes($image)
    if($bytes.Length -lt 10000 -or [Convert]::ToHexString($bytes[0..7]) -ne '89504E470D0A1A0A') { throw 'Ungültige Vorschauaufnahme.' }
    $target=Join-Path $root 'project/docs/screenshots/kontextpruefung-beispiel.png'
    New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
    if(Test-Path -LiteralPath $target) { Move-AetToRecycleBin -LiteralPath $target -AllowedRoot $root }
    Move-Item -LiteralPath $image -Destination $target
    Write-Host "Vorschau erneuert: $target"
} finally {
    Pop-Location
    Move-AetToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot
}
