# Veröffentlicht die im Tag-Lauf gebaute und von der Installer-Abnahme geprüfte MSI als GitHub-Release des Bereichs
# emulator. Erwartet den Lauf für den Tag emulator/v<Version> (Directory.Build.props) und die MSI <ReleaseAsset> unter
# build/emulator/installer-abnahme/<Version> (Baustein windows-release, Test-WindowsInstaller.ps1 -Bereich emulator).
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
# Pfade relativ zur eigenen Skriptlage: project/emulator/tools → Repository-Stamm.
$area = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$emulator = Join-Path $area 'Emulator'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
Push-Location $repositoryRoot
try {
    if ($env:GITHUB_ACTIONS -cne 'true' -or -not $env:GITHUB_REF -or !$env:GITHUB_REF.StartsWith('refs/tags/emulator/v') -or !$env:GITHUB_REPOSITORY) { throw 'Eine Veröffentlichung benötigt den vorgesehenen GitHub-Tag-Lauf.' }
    [xml]$props = Get-Content -LiteralPath (Join-Path $area 'Directory.Build.props') -Raw
    $version = $props.Project.PropertyGroup.Version
    $package = Get-Content -LiteralPath (Join-Path $emulator 'package.json') -Raw | ConvertFrom-Json
    if ($version -notmatch '^\d+\.\d+$' -or $package.displayVersion -cne $version -or $package.build.buildVersion -cne $version) { throw 'Die Version in Directory.Build.props und package.json ist nicht eindeutig.' }
    $tag = "emulator/v$version"
    if ($env:GITHUB_REF_NAME -cne $tag) { throw "Version $version und Tag $($env:GITHUB_REF_NAME) stimmen nicht überein." }
    $head = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Build-Commit fehlt.' }
    $tagCommit = (& git rev-parse ($tag + '^{commit}')).Trim()
    if ($LASTEXITCODE -ne 0 -or $head -cne $tagCommit -or $head -cne $env:GITHUB_SHA) { throw 'Tag, Build und Workflow gehören nicht zum selben Commit.' }
    $changes = & git status --porcelain --untracked-files=all -- project/emulator
    if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Der veröffentlichte Quellstand des Bereichs wurde während des Builds verändert.' }

    $filename = $props.Project.PropertyGroup.ReleaseAsset.Replace('$(Version)', $version)
    if ($filename -cne "K-UserAppEmulator-$version.msi") { throw "Unerwarteter Auslieferungsname: $filename" }
    $installer = Join-Path $repositoryRoot "build/emulator/installer-abnahme/$version/$filename"
    if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { throw "Der geprüfte Installer fehlt: $installer" }
    $hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash

    $repository = $env:GITHUB_REPOSITORY
    & gh release view $tag --repo $repository *> $null
    if ($LASTEXITCODE -eq 0) { throw "Der Release $tag existiert bereits; vorhandene Releases werden nicht ersetzt." }
    $title = "$($props.Project.PropertyGroup.Product) $version"
    $notes = Join-Path $repositoryRoot 'project/emulator/docs/RELEASE_NOTES.md'
    if ((Get-Content -LiteralPath $notes -TotalCount 1 -Encoding utf8) -notmatch [regex]::Escape(" $version")) { throw "RELEASE_NOTES.md nennt nicht die Version $version." }
    & gh release create $tag $installer --repo $repository --title $title --notes-file $notes --verify-tag
    if ($LASTEXITCODE -ne 0) { throw 'Der GitHub-Release konnte nicht erstellt werden.' }
    # Den Abgleich der veröffentlichten Assets mit der geprüften MSI übernimmt danach der Baustein release-abgleich
    # (project/tools/release_assets.py) im Release-Job.
    Write-Host "Release $title veröffentlicht: https://github.com/$repository/releases/tag/$tag (SHA-256 $hash)"
}
finally { Pop-Location }
