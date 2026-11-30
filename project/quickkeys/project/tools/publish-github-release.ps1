#requires -Version 7.0
<# Veröffentlicht ausschließlich den vollständig geprüften Installer als GitHub-Release am Tag quickkeys/v<Version>
   im Repository PolaroidK/Knuddels. Läuft nur im vorgesehenen gehosteten GitHub-Tag-Lauf; ohne -InstallerPath wird
   build/quickkeys/release-check/KnuddelsQuickKeys-Setup.exe im Repository-Stamm verwendet. #>
[CmdletBinding()]
param([string]$InstallerPath)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Veröffentlichung nur im vorgesehenen GitHub-Workflow.' }
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$repository='PolaroidK/Knuddels'
if($env:GITHUB_REPOSITORY -cne $repository) { throw "Veröffentlichung nur im Repository $repository." }
[xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/KnuddelsHotkeys.csproj') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
$tag="quickkeys/v$version"
if($version -notmatch '^\d+\.\d+$' -or $env:GITHUB_EVENT_NAME -cne 'push' -or $env:GITHUB_REF -cne "refs/tags/$tag") { throw 'Tag und Produktversion stimmen nicht überein.' }
$name='KnuddelsQuickKeys-Setup.exe'
if(-not $InstallerPath) { $InstallerPath=Join-Path $paths.BuildRoot "release-check/$name" }
$setup=[IO.Path]::GetFullPath($InstallerPath)
if([IO.Path]::GetFileName($setup) -cne $name) { throw "Ausgeliefert wird ausschließlich $name." }
Assert-QuickKeysInstaller -LiteralPath $setup -Version $version
$commit=& git -C $paths.RepositoryRoot rev-parse HEAD
if($LASTEXITCODE -ne 0 -or $commit -cne $env:GITHUB_SHA) { throw 'Workflow und ausgecheckter Quellstand weichen ab.' }
$tagCommit=& git -C $paths.RepositoryRoot rev-parse "refs/tags/$tag^{commit}"
if($LASTEXITCODE -ne 0 -or $tagCommit -cne $commit) { throw 'Versionstag zeigt nicht auf den geprüften Commit.' }
$remoteRef=& gh api "repos/$repository/git/ref/tags/$tag" | ConvertFrom-Json
if($LASTEXITCODE -ne 0) { throw 'Versionstag ist auf GitHub nicht vorhanden.' }
$remoteCommit=if($remoteRef.object.type -ceq 'tag') { (& gh api "repos/$repository/git/tags/$($remoteRef.object.sha)" | ConvertFrom-Json).object.sha } else { $remoteRef.object.sha }
if($LASTEXITCODE -ne 0 -or $remoteCommit -cne $commit) { throw 'GitHub-Versionstag zeigt nicht auf den geprüften Commit.' }
$existing=@(& gh api --paginate "repos/$repository/releases?per_page=100" --jq '.[].tag_name')
if($LASTEXITCODE -ne 0) { throw 'Vorhandene Releases konnten nicht geprüft werden.' }
$notes=Join-Path $root 'project/docs/RELEASE_NOTES.md'
$title="Knuddels QuickKeys $version"
if($tag -in $existing) {
    & gh release upload $tag $setup --clobber --repo $repository
    if($LASTEXITCODE -ne 0) { throw 'Setup-Upload fehlgeschlagen.' }
    & gh release edit $tag --draft=false --target $commit --title $title --notes-file $notes --repo $repository
} else {
    & gh release create $tag $setup --verify-tag --target $commit --title $title --notes-file $notes --repo $repository
}
if($LASTEXITCODE -ne 0) { throw 'Release-Veröffentlichung fehlgeschlagen.' }
$work=Join-Path $paths.BuildRoot ('published-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    & gh release download $tag --repo $repository --pattern $name --dir $work
    if($LASTEXITCODE -ne 0) { throw 'Veröffentlichte Setup-EXE konnte nicht erneut geladen werden.' }
    $download=Join-Path $work $name
    Assert-QuickKeysInstaller -LiteralPath $download -Version $version
    if((Get-FileHash -LiteralPath $setup).Hash -ne (Get-FileHash -LiteralPath $download).Hash) { throw 'Veröffentlichte Setup-EXE ist nicht bytegleich zum geprüften Bau.' }
    Write-Host "Tatsächliches GitHub-Release-Asset $tag bytegleich geprüft."
} finally { Move-QuickKeysToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot }
