# Verwaltungseigene Vorprüfungen (Quellstand, Versionstag, Paketnachweis) vor dem gemeinsamen
# Veröffentlichungswerkzeug project/tools/Publish-WindowsInstaller.ps1, das Upload, Asset-Digest und
# bytegleichen Download prüft.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$workspaceRoot = (Resolve-Path (Join-Path $repositoryRoot '../..')).Path
Push-Location $repositoryRoot
try {
    if ($env:GITHUB_ACTIONS -cne 'true' -or !$env:GITHUB_REF.StartsWith('refs/tags/verwaltung/v') -or !$env:GITHUB_REPOSITORY) { throw 'Eine Veröffentlichung benötigt den vorgesehenen GitHub-Tag-Lauf.' }
    $version = ([xml](Get-Content project/Directory.Build.props -Raw)).Project.PropertyGroup.Version
    $tag = "verwaltung/v$version"
    if ($env:GITHUB_REF_NAME -cne $tag) { throw 'Version und Tag stimmen nicht überein.' }
    $head = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Build-Commit fehlt.' }
    $tagCommit = (& git rev-parse ($tag + '^{commit}')).Trim()
    if ($LASTEXITCODE -ne 0 -or $head -cne $tagCommit -or $head -cne $env:GITHUB_SHA) { throw 'Tag, Build und Workflow gehören nicht zum selben Commit.' }
    $changes = & git status --porcelain --untracked-files=all
    if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Der veröffentlichte Quellstand wurde während des Builds verändert.' }

    $repository = $env:GITHUB_REPOSITORY
    $remoteRef = & gh api "repos/$repository/git/ref/tags/$tag" | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Der Versionstag ist auf GitHub nicht eindeutig vorhanden.' }
    $remoteObject = $remoteRef.object
    if ($remoteObject.type -ceq 'tag') {
        $remoteTag = & gh api "repos/$repository/git/tags/$($remoteObject.sha)" | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0) { throw 'Das GitHub-Tagobjekt konnte nicht gelesen werden.' }
        $remoteObject = $remoteTag.object
    }
    if ($remoteObject.type -cne 'commit' -or $remoteObject.sha -cne $head) { throw 'Der GitHub-Versionstag zeigt nicht auf den geprüften Build-Commit.' }

    $filename = "MischWerk-Verwaltung-Setup-$version.exe"
    $files = @(Get-ChildItem -LiteralPath (Join-Path $workspaceRoot 'build/verwaltung/release') -File)
    if ($files.Count -ne 1 -or $files[0].Name -cne $filename) { throw 'Der Auslieferungsordner enthält nicht genau den vorgesehenen Installer.' }
    $installer = $files[0].FullName
    $evidence = Get-Content -LiteralPath (Join-Path $workspaceRoot 'build/verwaltung/source-evidence.json') -Raw | ConvertFrom-Json
    $hash = (Get-FileHash -LiteralPath $installer).Hash
    if ($evidence.PreviewPackage -or $evidence.ProductVersion -cne $version -or $evidence.InstallerSHA256 -cne $hash) { throw 'Kein vollständig geprüfter Nutzerinstaller vorhanden.' }
    foreach ($source in $evidence.Sources) {
        if ((Get-FileHash -LiteralPath (Join-Path $repositoryRoot $source.path)).Hash -cne $source.sha256) { throw "Buildquelle inzwischen verändert: $($source.path)" }
    }
    $notes = (Resolve-Path -LiteralPath 'project/docs/RELEASE_NOTES.md' -ErrorAction SilentlyContinue).Path
    if (!$notes -or !(Test-Path -LiteralPath $notes -PathType Leaf)) { throw 'Die Release-Hinweise fehlen.' }
    if ((Get-Content -LiteralPath $notes -Raw) -notmatch ('(?m)^MischWerk Verwaltung ' + [regex]::Escape($version) + '(?!\.?\d)')) { throw 'Die Release-Hinweise gehören nicht zur Produktversion.' }
}
finally { Pop-Location }

# Das gemeinsame Werkzeug erwartet den Repository-Stamm als Arbeitsverzeichnis (Downloadprüfung unter build/verwaltung/).
Push-Location $workspaceRoot
try {
    & (Join-Path $workspaceRoot 'project/tools/Publish-WindowsInstaller.ps1') -Area verwaltung -Version $version -Title 'MischWerk Verwaltung' -Installer $installer -Notes $notes
}
finally { Pop-Location }
