# -Screenshots erneuert die versionierten Aufnahmen in project/docs/screenshots.
# -PreviewScreenshots schreibt reine Vorschauaufnahmen nach build/verwaltung/screenshots im Repository-Stamm.
[CmdletBinding()]
param([switch]$Screenshots, [switch]$PreviewScreenshots)
$ErrorActionPreference = 'Stop'
if ($Screenshots -and $PreviewScreenshots) { throw '-Screenshots und -PreviewScreenshots dürfen nicht kombiniert werden.' }
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $repositoryRoot
try {
    & (Join-Path $PSScriptRoot 'Check-Repository.ps1')
    $rules = Get-Content ../../agent-rules.json -Raw | ConvertFrom-Json
    if ($rules.schema_version -ne 1 -or $rules.standard_source.version -ne $rules.common_standard.version -or $rules.standard_source.sha256 -notmatch '^[a-f0-9]{64}$') { throw 'Die Regeldatei besitzt keine konsistente Herkunft.' }
    if ($rules.repository_rules.scope -ne '.' -or !$rules.repository_rules.includes_descendants) { throw 'Der Regelgeltungsbereich fehlt.' }
    if (-not (Get-Content ../../AGENTS.md -Raw).Contains($rules.common_standard.prompt.agent_instructions.entry_file.content.Replace('agent-rules.json', $rules.repository_rules.rules_file))) { throw 'Der Agenteneinstieg weicht ab.' }
    if (@(Get-ChildItem project -Recurse -File -Filter '*README*').Count -ne 0 -or @(Get-ChildItem project -Recurse -File -Filter 'AGENTS*.md').Count -ne 0) { throw 'Zusätzliche README- oder Agenteneinstiege gefunden.' }
    foreach ($name in @('UEBERBLICK.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md', 'project/docs/ARCHITEKTUR.md', 'project/docs/ENTWICKLUNG.md', 'project/docs/INTEGRATION.md', 'project/docs/RELEASE_NOTES.md', 'project/docs/VORSCHAU.md', 'project/MischWerk.Verwaltung/Assets/verwaltung.ico', 'project/MischWerk.Verwaltung/Assets/verwaltung.png')) {
        if (!(Test-Path -LiteralPath $name -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
    }
    & dotnet restore project/MischWerk.Verwaltung.slnx --locked-mode
    if ($LASTEXITCODE -ne 0) { throw 'Restore mit Lockdateien fehlgeschlagen.' }
    & dotnet build project/MischWerk.Verwaltung.slnx -c Release --no-restore
    if ($LASTEXITCODE -ne 0) { throw 'Release-Build fehlgeschlagen.' }
    $testArguments = @('run', '--project', 'project/MischWerk.Verwaltung.Tests', '-c', 'Release', '--no-build', '--no-restore')
    # Das Prüfprogramm akzeptiert ausschließlich absolute Ziele in den beiden vorgesehenen Ablagen.
    $screenshotTarget = if ($Screenshots) { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../docs/screenshots')) }
        elseif ($PreviewScreenshots) { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../../build/verwaltung/screenshots')) }
    if ($screenshotTarget) { $testArguments += @('--', '--screenshots', $screenshotTarget) }
    & dotnet @testArguments
    if ($LASTEXITCODE -ne 0) { throw 'Fach- oder Oberflächenprüfung fehlgeschlagen.' }
    $auditText = & dotnet list project/MischWerk.Verwaltung.slnx package --vulnerable --include-transitive --no-restore --format json --output-version 1
    if ($LASTEXITCODE -ne 0) { throw 'NuGet-Sicherheitsprüfung fehlgeschlagen.' }
    $auditText | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/verwaltung/nuget-audit.json') -Encoding utf8
    $audit = ($auditText -join "`n") | ConvertFrom-Json
    if (@($audit.problems | Where-Object { $null -ne $_ }).Count -gt 0) { throw 'Die NuGet-Prüfung meldet unvollständige Ergebnisse.' }
    foreach ($component in $audit.projects) {
        foreach ($framework in $component.frameworks) {
            foreach ($package in @($framework.topLevelPackages) + @($framework.transitivePackages)) {
                if ($package.vulnerabilities) { throw 'Bekanntes NuGet-Sicherheitsproblem gefunden.' }
            }
        }
    }
    Write-Output 'Repository, Release-Build und synthetische Fach- und Oberflächenprüfungen bestanden.'
}
finally { Pop-Location }
