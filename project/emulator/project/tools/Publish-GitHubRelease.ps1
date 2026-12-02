# Veröffentlicht den im Tag-Lauf gebauten Installer als GitHub-Release des Bereichs emulator.
# Erwartet den Lauf für den Tag emulator/v<displayVersion> und den Installer unter build/emulator/desktop-package.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
# Pfade relativ zur eigenen Skriptlage: project/emulator/project/tools → Repository-Stamm.
$emulator = (Resolve-Path (Join-Path $PSScriptRoot '../Emulator')).Path
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
Push-Location $repositoryRoot
try {
    if ($env:GITHUB_ACTIONS -cne 'true' -or -not $env:GITHUB_REF -or !$env:GITHUB_REF.StartsWith('refs/tags/emulator/v') -or !$env:GITHUB_REPOSITORY) { throw 'Eine Veröffentlichung benötigt den vorgesehenen GitHub-Tag-Lauf.' }
    $package = Get-Content -LiteralPath (Join-Path $emulator 'package.json') -Raw | ConvertFrom-Json
    $version = $package.displayVersion
    if ($version -notmatch '^\d+\.\d+$' -or $package.build.buildVersion -cne $version) { throw 'Die sichtbare Version in package.json ist nicht eindeutig.' }
    $tag = "emulator/v$version"
    if ($env:GITHUB_REF_NAME -cne $tag) { throw "Version $version und Tag $($env:GITHUB_REF_NAME) stimmen nicht überein." }
    $head = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Build-Commit fehlt.' }
    $tagCommit = (& git rev-parse ($tag + '^{commit}')).Trim()
    if ($LASTEXITCODE -ne 0 -or $head -cne $tagCommit -or $head -cne $env:GITHUB_SHA) { throw 'Tag, Build und Workflow gehören nicht zum selben Commit.' }
    $changes = & git status --porcelain --untracked-files=all -- project/emulator
    if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Der veröffentlichte Quellstand des Bereichs wurde während des Builds verändert.' }

    $filename = "K-UserAppEmulator-Setup-$version.exe"
    $installer = Join-Path $repositoryRoot "build/emulator/desktop-package/$filename"
    if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { throw "Der geprüfte Installer fehlt: $installer" }
    $hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash

    $repository = $env:GITHUB_REPOSITORY
    & gh release view $tag --repo $repository *> $null
    if ($LASTEXITCODE -eq 0) { throw "Der Release $tag existiert bereits; vorhandene Releases werden nicht ersetzt." }
    $title = "$($package.build.productName) $version"
    $notes = Join-Path $repositoryRoot 'project/emulator/project/docs/RELEASE_NOTES.md'
    if ((Get-Content -LiteralPath $notes -TotalCount 1 -Encoding utf8) -notmatch [regex]::Escape(" $version")) { throw "RELEASE_NOTES.md nennt nicht die Version $version." }
    & gh release create $tag $installer --repo $repository --title $title --notes-file $notes --verify-tag
    if ($LASTEXITCODE -ne 0) { throw 'Der GitHub-Release konnte nicht erstellt werden.' }

    # Den veröffentlichten Download bytegleich gegen den geprüften Installer abgleichen.
    $check = Join-Path $repositoryRoot 'build/emulator/release-check'
    if (Test-Path -LiteralPath $check) { Remove-Item -LiteralPath $check -Recurse -Force }
    New-Item -ItemType Directory -Path $check -Force | Out-Null
    & gh release download $tag --repo $repository --pattern $filename --dir $check
    if ($LASTEXITCODE -ne 0) { throw 'Der veröffentlichte Installer konnte nicht heruntergeladen werden.' }
    $downloaded = (Get-FileHash -LiteralPath (Join-Path $check $filename) -Algorithm SHA256).Hash
    if ($downloaded -cne $hash) { throw 'Der veröffentlichte Installer ist nicht bytegleich mit dem geprüften Build.' }
    Write-Host "Release $title veröffentlicht: https://github.com/$repository/releases/tag/$tag (SHA-256 $hash)"
}
finally { Pop-Location }
