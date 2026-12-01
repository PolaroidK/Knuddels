[CmdletBinding()]
param([switch]$Publish, [string]$FirebaseConfigPath, [switch]$PreviewPackage)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path

function Invoke-Dotnet {
    param([Parameter(ValueFromRemainingArguments)][string[]]$Arguments)
    & dotnet @Arguments
    if ($LASTEXITCODE -ne 0) { throw "dotnet $($Arguments -join ' ') ist fehlgeschlagen (Exitcode $LASTEXITCODE)." }
}

Push-Location $repositoryRoot
try {
    & python (Join-Path $PSScriptRoot 'Check-Repository.py')
    if ($LASTEXITCODE -ne 0) { throw 'Repository-Regeln, Verweise oder Struktur sind ungültig.' }
    Invoke-Dotnet @('restore', 'project/MischWerk.Musikredaktion.slnx', '--locked-mode')
    Invoke-Dotnet @('build', 'project/MischWerk.Musikredaktion.slnx', '--configuration', 'Release', '--no-restore')
    Invoke-Dotnet @('run', '--project', 'project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj', '--configuration', 'Release', '--no-build', '--no-restore')
    Invoke-Dotnet @('run', '--project', 'project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj', '--configuration', 'Release', '--no-build', '--no-restore', '--', '--abnahme')

    $auditText = & dotnet list project/MischWerk.Musikredaktion.slnx package --vulnerable --include-transitive --no-restore --format json --output-version 1
    if ($LASTEXITCODE -ne 0) { throw 'Die NuGet-Sicherheitsprüfung konnte nicht ausgeführt werden.' }
    $auditPath = Join-Path $repositoryRoot '../../build/musikredaktion/nuget-audit.json'
    $auditText | Set-Content -LiteralPath $auditPath -Encoding utf8
    $audit = $auditText -join "`n" | ConvertFrom-Json
    if (@($audit.problems | Where-Object { $null -ne $_ }).Count -gt 0) { throw "Die NuGet-Prüfung meldet Probleme; Details: $auditPath" }
    $vulnerabilities = @($audit.projects | ForEach-Object {
        $_.frameworks | ForEach-Object {
            @($_.topLevelPackages) + @($_.transitivePackages) | Where-Object { $_.vulnerabilities }
        }
    })
    if ($vulnerabilities.Count -gt 0) { throw "Bekannte Paket-Sicherheitsprobleme gefunden; Details: $auditPath" }
    Write-Output 'NuGet: keine bekannten Sicherheitsprobleme gemeldet.'

    if ($Publish) {
        & (Join-Path $PSScriptRoot 'Prepare-GenreIndex.ps1')
        & (Join-Path $PSScriptRoot 'Prepare-FirebaseClient.ps1') -ConfigPath $FirebaseConfigPath -AllowPreview:$PreviewPackage
        # Jeder Lauf erhält einen neuen Ordner; vorhandene Dateien können keinen Erfolg vortäuschen.
        $publishDir = Join-Path $repositoryRoot ('../../build/musikredaktion/validation-publish-' + [Guid]::NewGuid().ToString('N'))
        Invoke-Dotnet @('publish', 'project/MischWerk.Musikredaktion/MischWerk.Musikredaktion.csproj', '--configuration', 'Release', '--runtime', 'win-x64', '--self-contained', 'true', '--no-restore', '--output', $publishDir)
        & (Join-Path $PSScriptRoot 'Test-Publish.ps1') -PublishDirectory $publishDir -AllowPreview:$PreviewPackage
        $publishDir | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/musikredaktion/validated-publish-path.txt') -Encoding utf8
    }
    git rev-parse --verify --quiet HEAD | Out-Null
    if ($LASTEXITCODE -eq 0) { & (Join-Path $PSScriptRoot 'Capture-SourceEvidence.ps1') }
}
finally { Pop-Location }
