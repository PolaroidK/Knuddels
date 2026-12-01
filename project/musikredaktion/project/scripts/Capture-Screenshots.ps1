[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$work = Join-Path $repositoryRoot ('../../build/musikredaktion/screenshots-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
$drive = @('R:', 'S:', 'T:', 'U:', 'V:', 'W:', 'X:', 'Y:', 'Z:') | Where-Object { !(Test-Path ($_ + '\')) } | Select-Object -First 1
if (!$drive) { throw 'Für datensparsame Aufnahmen wird ein freier temporärer Laufwerksbuchstabe benötigt.' }
& subst.exe $drive $work
if ($LASTEXITCODE -ne 0) { throw 'Neutrales Testlaufwerk konnte nicht eingerichtet werden.' }
Push-Location $repositoryRoot
try {
    & dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --screenshots --screenshot-root ($drive + '\Beispieldaten')
    if ($LASTEXITCODE -ne 0) { throw 'Screenshot-Aufnahme fehlgeschlagen; bisherige Bilder bleiben erhalten.' }
} finally {
    Pop-Location
    & subst.exe $drive /D
    if ($LASTEXITCODE -ne 0) { throw 'Das temporäre Testlaufwerk konnte nicht freigegeben werden.' }
}
