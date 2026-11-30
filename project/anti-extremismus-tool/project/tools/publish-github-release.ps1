#requires -Version 7.0
<# Veröffentlicht ausschließlich den vollständig geprüften Installer als GitHub-Release am Tag anti-extremismus-tool/v<Version>
   im Repository PolaroidK/Knuddels (Release-Titel „AntiExtremismusTool <Version>“). -Preview zeigt Tag, Titel und
   Installer-Hash ohne GitHub-Zugriff; die eigentliche Veröffentlichung läuft nur im vorgesehenen gehosteten Tag-Lauf.
   Ohne -InstallerPath wird build/anti-extremismus-tool/release-check/AntiExtremismusTool-Setup-<Version>.exe im
   Repository-Stamm verwendet. #>
[CmdletBinding()]
param([string]$InstallerPath,[switch]$Preview)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-AetPaths
$root=$paths.AreaRoot
$repository='PolaroidK/Knuddels'
[xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/Directory.Build.props') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
if($version -notmatch '^\d+\.\d+$') { throw 'Produktversion im Format <Major>.<Minor> erwartet.' }
$tag="anti-extremismus-tool/v$version"
$title="AntiExtremismusTool $version"
$name="AntiExtremismusTool-Setup-$version.exe"
if(-not $InstallerPath) { $InstallerPath=Join-Path $paths.BuildRoot "release-check/$name" }
$setup=[IO.Path]::GetFullPath($InstallerPath)
if([IO.Path]::GetFileName($setup) -cne $name) { throw "Ausgeliefert wird ausschließlich $name." }
Assert-AetInstaller -LiteralPath $setup -Version $version
$notes=Join-Path $root 'project/docs/RELEASE_NOTES.md'
if(-not (Test-Path -LiteralPath $notes -PathType Leaf)) { throw 'Release-Hinweise fehlen.' }
$hash=(Get-FileHash -LiteralPath $setup).Hash
if($Preview) {
    Write-Host "Vorschau ohne Veröffentlichung: Tag $tag, Titel „$title“, Repository $repository"
    Write-Host "Installer: $setup"
    Write-Host "SHA-256: $hash"
    return
}
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Veröffentlichung nur im vorgesehenen GitHub-Workflow.' }
if($env:GITHUB_REPOSITORY -cne $repository) { throw "Veröffentlichung nur im Repository $repository." }
if($env:GITHUB_EVENT_NAME -cne 'push' -or $env:GITHUB_REF -cne "refs/tags/$tag") { throw 'Tag und Produktversion stimmen nicht überein.' }
$commit=& git -C $paths.RepositoryRoot rev-parse HEAD
if($LASTEXITCODE -ne 0 -or $commit -cne $env:GITHUB_SHA) { throw 'Workflow und ausgecheckter Quellstand weichen ab.' }
$tagCommit=& git -C $paths.RepositoryRoot rev-parse "refs/tags/$tag^{commit}"
if($LASTEXITCODE -ne 0 -or $tagCommit -cne $commit) { throw 'Versionstag zeigt nicht auf den geprüften Commit.' }
$changes=& git -C $paths.RepositoryRoot status --porcelain --untracked-files=all -- project/anti-extremismus-tool
if($LASTEXITCODE -ne 0 -or $changes) { throw 'Der Quellstand des Bereichs wurde während des Builds verändert.' }
$releaseFiles=@(Get-ChildItem -LiteralPath (Split-Path -Parent $setup) -File -Recurse)
if($releaseFiles.Count -ne 1 -or $releaseFiles[0].FullName -ne $setup) { throw 'Die Prüfausgabe enthält nicht genau den geprüften Installer.' }
$remoteRef=& gh api "repos/$repository/git/ref/tags/$tag" | ConvertFrom-Json
if($LASTEXITCODE -ne 0) { throw 'Versionstag ist auf GitHub nicht vorhanden.' }
$remoteCommit=$remoteRef.object.sha
if($remoteRef.object.type -ceq 'tag') {
    $remoteTag=& gh api "repos/$repository/git/tags/$($remoteRef.object.sha)" | ConvertFrom-Json
    if($LASTEXITCODE -ne 0) { throw 'Annotierter Versionstag konnte nicht gelesen werden.' }
    $remoteCommit=$remoteTag.object.sha
}
if($remoteCommit -cne $commit) { throw 'GitHub-Versionstag zeigt nicht auf den geprüften Commit.' }
$encodedTag=[Uri]::EscapeDataString($tag)
$existing=& gh api "repos/$repository/releases/tags/$encodedTag" 2>&1
$exists=$LASTEXITCODE -eq 0
if(-not $exists -and ($existing -join "`n") -notmatch '404') { throw 'Vorhandene Releases konnten nicht geprüft werden.' }
if($exists) {
    & gh release upload $tag $setup --clobber --repo $repository
    if($LASTEXITCODE -ne 0) { throw 'Setup-Upload fehlgeschlagen.' }
    & gh release edit $tag --draft=false --target $commit --title $title --notes-file $notes --repo $repository
} else {
    & gh release create $tag $setup --verify-tag --target $commit --title $title --notes-file $notes --repo $repository
}
if($LASTEXITCODE -ne 0) { throw 'Release-Veröffentlichung fehlgeschlagen.' }
$release=& gh api "repos/$repository/releases/tags/$encodedTag" | ConvertFrom-Json
$assets=@($release.assets)
if($LASTEXITCODE -ne 0 -or $assets.Count -ne 1 -or $assets[0].name -cne $name) { throw 'Der GitHub-Release enthält nicht genau den geprüften Installer.' }
$work=Join-Path $paths.BuildRoot ('published-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    & gh release download $tag --repo $repository --pattern $name --dir $work
    if($LASTEXITCODE -ne 0) { throw 'Veröffentlichte Setup-EXE konnte nicht erneut geladen werden.' }
    $download=Join-Path $work $name
    Assert-AetInstaller -LiteralPath $download -Version $version
    if($hash -ne (Get-FileHash -LiteralPath $download).Hash) { throw 'Veröffentlichte Setup-EXE ist nicht bytegleich zum geprüften Bau.' }
    Write-Host "Tatsächliches GitHub-Release-Asset für $tag bytegleich geprüft."
} finally { Move-AetToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot }
