#requires -Version 7.0
<#
Veröffentlicht ausschließlich den geprüften Installer im GitHub-Release des Tags kcode-studio/v<Version>
des Repositories PolaroidK/Knuddels (Release-Titel „KCode Studio <Version>“). -Preview zeigt Tag, Titel und
Installer-Hash ohne GitHub-Zugriff; die eigentliche Veröffentlichung läuft nur im vorgesehenen Tag-Workflow.
#>
[CmdletBinding()]
param([string]$SetupPath,[switch]$Preview)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$repository=Get-KCodeRepositoryRoot
$buildRoot=Get-KCodeBuildRoot
[xml]$properties=Get-Content -LiteralPath (Join-Path $area 'project/KCodeStudio.csproj') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
if($version -notmatch '^\d+\.\d+$') { throw 'Produktversion im Format <Major>.<Minor> erwartet.' }
$tag="kcode-studio/v$version"
$title="KCode Studio $version"
$name='KCode-Studio-Setup.exe'
$setup=if($SetupPath) { [IO.Path]::GetFullPath($SetupPath) } else { Join-Path $buildRoot "release-check/$name" }
Assert-KCodeInstaller -LiteralPath $setup -Version $version
$notes=Join-Path $area 'project/docs/RELEASE_NOTES.md'
if(-not (Test-Path -LiteralPath $notes -PathType Leaf)) { throw 'Release-Hinweise fehlen.' }
$hash=(Get-FileHash -LiteralPath $setup).Hash
if($Preview) {
    Write-Host "Vorschau ohne Veröffentlichung: Tag $tag, Titel „$title“, Repository PolaroidK/Knuddels"
    Write-Host "Installer: $setup"
    Write-Host "SHA-256: $hash"
    return
}
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_EVENT_NAME -ne 'push' -or -not $env:GITHUB_REPOSITORY) { throw 'Veröffentlichung nur im vorgesehenen GitHub-Workflow.' }
if($env:GITHUB_REF -cne "refs/tags/$tag") { throw 'Tag und Produktversion stimmen nicht überein.' }
$commit=& git -C $repository rev-parse HEAD
if($LASTEXITCODE -ne 0 -or $commit -ne $env:GITHUB_SHA) { throw 'Workflow und ausgecheckter Quellstand weichen ab.' }
$tagCommit=& git -C $repository rev-parse "refs/tags/$tag^{commit}"
if($LASTEXITCODE -ne 0 -or $tagCommit -ne $commit) { throw 'Versionstag zeigt nicht auf den geprüften Commit.' }
$changes=& git -C $repository status --porcelain --untracked-files=all -- project/kcode-studio
if($LASTEXITCODE -ne 0 -or $changes) { throw 'Der Quellstand des Bereichs wurde während des Builds verändert.' }
$releaseFiles=@(Get-ChildItem -LiteralPath (Split-Path -Parent $setup) -File -Recurse)
if($releaseFiles.Count -ne 1 -or $releaseFiles[0].FullName -ne $setup) { throw 'Die Prüfausgabe enthält nicht genau den geprüften Installer.' }
$repo=$env:GITHUB_REPOSITORY
$remoteRef=& gh api "repos/$repo/git/ref/tags/$tag" | ConvertFrom-Json
if($LASTEXITCODE -ne 0) { throw 'Versionstag ist auf GitHub nicht vorhanden.' }
$remoteCommit=$remoteRef.object.sha
if($remoteRef.object.type -eq 'tag') {
    $remoteTag=& gh api "repos/$repo/git/tags/$($remoteRef.object.sha)" | ConvertFrom-Json
    if($LASTEXITCODE -ne 0) { throw 'Annotierter Versionstag konnte nicht gelesen werden.' }
    $remoteCommit=$remoteTag.object.sha
}
if($remoteCommit -ne $commit) { throw 'GitHub-Versionstag zeigt nicht auf den geprüften Commit.' }
$encodedTag=[Uri]::EscapeDataString($tag)
$existing=& gh api "repos/$repo/releases/tags/$encodedTag" 2>&1
$exists=$LASTEXITCODE -eq 0
if(-not $exists -and ($existing -join "`n") -notmatch '404') { throw 'Vorhandene Releases konnten nicht geprüft werden.' }
if($exists) {
    & gh release upload $tag $setup --clobber --repo $repo
    if($LASTEXITCODE -ne 0) { throw 'Setup-Upload fehlgeschlagen.' }
    & gh release edit $tag --draft=false --target $commit --title $title --notes-file $notes --repo $repo
} else {
    & gh release create $tag $setup --verify-tag --target $commit --title $title --notes-file $notes --repo $repo
}
if($LASTEXITCODE -ne 0) { throw 'Release-Veröffentlichung fehlgeschlagen.' }
$release=& gh api "repos/$repo/releases/tags/$encodedTag" | ConvertFrom-Json
$assets=@($release.assets)
if($LASTEXITCODE -ne 0 -or $assets.Count -ne 1 -or $assets[0].name -cne $name) { throw 'Der GitHub-Release enthält nicht genau den geprüften Installer.' }
$work=Join-Path $buildRoot ('published-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
try {
    & gh release download $tag --repo $repo --pattern $name --dir $work
    if($LASTEXITCODE -ne 0) { throw 'Veröffentlichte Setup-EXE konnte nicht erneut geladen werden.' }
    $download=Join-Path $work $name
    Assert-KCodeInstaller -LiteralPath $download -Version $version
    if($hash -ne (Get-FileHash -LiteralPath $download).Hash) { throw 'Veröffentlichte Setup-EXE ist nicht bytegleich zum geprüften Bau.' }
    Write-Host "Tatsächliches GitHub-Release-Asset für $tag bytegleich geprüft."
} finally { Move-KCodeToRecycleBin -LiteralPath $work -AllowedRoot $buildRoot }
