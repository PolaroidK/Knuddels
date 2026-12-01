[CmdletBinding()]
param([string]$SnapshotDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $repositoryRoot
try {
    $files = @(& git -c core.quotepath=false ls-files --cached --others --exclude-standard | Sort-Object -Unique)
    if ($LASTEXITCODE -ne 0) { throw 'Die lokalen Build-Eingaben konnten nicht erfasst werden.' }
    $head = & git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Der Ausgangscommit konnte nicht gelesen werden.' }
    $status = @(& git status --porcelain=v1)
    if ($LASTEXITCODE -ne 0) { throw 'Der lokale Änderungsstand konnte nicht gelesen werden.' }
    if ($SnapshotDirectory) {
        $SnapshotDirectory = [IO.Path]::GetFullPath($SnapshotDirectory)
        $allowed = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/musikredaktion')) + [IO.Path]::DirectorySeparatorChar
        if (!$SnapshotDirectory.StartsWith($allowed, [StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $SnapshotDirectory)) { throw 'Eine neue Quellkopie muss in einem unbenutzten Unterordner von build liegen.' }
        New-Item -ItemType Directory -Path $SnapshotDirectory -Force | Out-Null
    }
    $entries = foreach ($relative in $files) {
        $source = Join-Path $repositoryRoot $relative
        if (!(Test-Path -LiteralPath $source -PathType Leaf)) { continue }
        $hash = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($SnapshotDirectory) {
            $target = Join-Path $SnapshotDirectory $relative
            New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
            Copy-Item -LiteralPath $source -Destination $target
            if ((Get-FileHash -LiteralPath $target).Hash.ToLowerInvariant() -ne $hash) { throw "Quellkopie weicht ab: $relative" }
        }
        [ordered]@{ Path=$relative; SHA256=$hash }
    }
    $canonical = ($entries | ForEach-Object { $_.Path + ':' + $_.SHA256 }) -join "`n"
    $fingerprint = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($canonical))).ToLowerInvariant()
    $currentRun = $env:GITHUB_ACTIONS -eq 'true' -and $status.Count -eq 0 -and $env:GITHUB_SHA -eq $head
    $report = [ordered]@{ BaseCommit=$head; Uncommitted=($status.Count -gt 0); CandidateSHA256=$fingerprint; Files=@($entries); GitHubRunForCandidate=$currentRun }
    $output = Join-Path $repositoryRoot '../../build/musikredaktion/local-source-evidence.json'
    $report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $output -Encoding utf8
    if ($SnapshotDirectory) {
        New-Item -ItemType Directory -Path (Join-Path $SnapshotDirectory 'build') -Force | Out-Null
        Copy-Item -LiteralPath $output -Destination (Join-Path $SnapshotDirectory 'build/local-source-evidence.json')
    }
    Write-Output "Lokaler, unveröffentlichter Quellstand: $fingerprint ($($entries.Count) Dateien)."
} finally { Pop-Location }
