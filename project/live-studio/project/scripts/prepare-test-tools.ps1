#requires -Version 7.0
$ErrorActionPreference='Stop'
$areaRoot=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$cliRoot=Join-Path $areaRoot '../../build/live-studio/test-tools/firebase-cli'
$toolSource=Join-Path (Split-Path -Parent $PSScriptRoot) 'tooling/firebase'
$adapterSource=Join-Path (Split-Path -Parent $PSScriptRoot) 'tooling/node-gyp-glob'
$adapterTarget=Join-Path (Split-Path -Parent $cliRoot) 'node-gyp-glob'
$matchingAdapter=$true
foreach($name in @('package.json','index.cjs')) {
    $target=Join-Path $adapterTarget $name
    if(-not (Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath (Join-Path $adapterSource $name)).Hash) { $matchingAdapter=$false }
}
$cliPackage=Join-Path $cliRoot 'node_modules/firebase-tools/package.json'
$version=if(Test-Path -LiteralPath $cliPackage) { (Get-Content -LiteralPath $cliPackage -Raw | ConvertFrom-Json).version } else { '' }
$toolLock=Join-Path $cliRoot 'package-lock.json'
$matchingLock=(Test-Path -LiteralPath $toolLock) -and ((Get-FileHash -LiteralPath $toolLock).Hash -eq (Get-FileHash -LiteralPath (Join-Path $toolSource 'package-lock.json')).Hash)
if($version -ne '15.36.0' -or -not $matchingLock -or -not $matchingAdapter) {
    New-Item -ItemType Directory -Path $cliRoot -Force | Out-Null
    New-Item -ItemType Directory -Path $adapterTarget -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $adapterSource 'package.json'),(Join-Path $adapterSource 'index.cjs') -Destination $adapterTarget -Force
    Copy-Item -LiteralPath (Join-Path $toolSource 'package.json'),(Join-Path $toolSource 'package-lock.json') -Destination $cliRoot -Force
    npm ci --prefix $cliRoot --no-audit --no-fund
    if($LASTEXITCODE -ne 0) { throw 'Das deklarierte Firebase-Testwerkzeug konnte nicht vorbereitet werden.' }
}
$auditText=npm audit --prefix $cliRoot --json
$auditCode=$LASTEXITCODE
$auditJson=$auditText -join "`n"
[IO.File]::WriteAllText((Join-Path $areaRoot '../../build/live-studio/npm-audit-tools.json'),$auditJson,[Text.UTF8Encoding]::new($false))
if($auditCode -ne 0 -or ($auditJson | ConvertFrom-Json).metadata.vulnerabilities.total -ne 0) { throw 'Die Firebase-Testwerkzeuge enthalten offene Audit-Befunde.' }
$env:FIREBASE_TEST_CLI=(Resolve-Path -LiteralPath (Join-Path $cliRoot 'node_modules/.bin/firebase.cmd')).Path
node (Join-Path $PSScriptRoot 'prepare-test-tools.js')
if($LASTEXITCODE -ne 0) { throw 'Das lokale Icecast-Testwerkzeug konnte nicht vorbereitet werden.' }
