#requires -Version 7.0
[CmdletBinding()]
param([switch]$SkipPreparation)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$areaRoot=Split-Path -Parent $projectRoot
Push-Location $projectRoot
try {
    if (-not $SkipPreparation) {
        & (Join-Path $PSScriptRoot 'prepare-ffmpeg.ps1')
        & (Join-Path $PSScriptRoot 'publish-audio.ps1')
        & (Join-Path $PSScriptRoot 'prepare-test-tools.ps1')
    }
    $package=Get-Content package.json -Raw | ConvertFrom-Json
    $names=@($package.scripts.PSObject.Properties.Name | Where-Object { $_ -like 'test:*' -and $_ -ne 'test:all' })
    $logRoot=Join-Path $areaRoot ('../../build/live-studio/test-runs/'+[Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
    $results=@()
    foreach ($name in $names) {
        $started=Get-Date
        $log=Join-Path $logRoot ($name.Replace(':','-')+'.log')
        if ($name -eq 'test:hotkey' -and $env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted') {
            npm run $name -- -- --desktop-input *> $log
        } else {
            npm run $name *> $log
        }
        $code=$LASTEXITCODE
        $results+=[ordered]@{name=$name;passed=($code -eq 0);seconds=[Math]::Round(((Get-Date)-$started).TotalSeconds,2)}
        Write-Host "$name : $(if ($code -eq 0) {'bestanden'} else {'fehlgeschlagen'})"
        if ($code -ne 0) {
            Get-Content -LiteralPath $log -Tail 35 | Write-Host
        }
    }
    $passed=@($results | Where-Object { -not $_.passed }).Count -eq 0
    $summary=[ordered]@{passed=$passed;count=$results.Count;tests=$results}
    $summary | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $areaRoot '../../build/live-studio/test-results.json') -Encoding utf8
    if (-not $passed) { throw "Fachprüfungen fehlgeschlagen; Protokolle unter $logRoot" }
    Write-Host "$($results.Count) bestehende Prüfsuiten erfolgreich. Protokolle unter $logRoot"
} finally { Pop-Location }
