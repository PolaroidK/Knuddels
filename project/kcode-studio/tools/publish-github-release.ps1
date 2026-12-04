#requires -Version 7.0
<#
Veröffentlicht ausschließlich die geprüfte MSI (<ReleaseAsset> aus Directory.Build.props) im GitHub-Release des Tags kcode-studio/v<Version>
des Repositories PolaroidK/Knuddels (Release-Titel „KCode Studio <Version>“). -Preview zeigt Tag, Titel und
Installer-Hash ohne GitHub-Zugriff; die eigentliche Veröffentlichung läuft nur im vorgesehenen Tag-Workflow.
Den Abgleich des veröffentlichten Assets führt danach der Workflow mit dem Baustein release-abgleich
(project/tools/release_assets.py) aus.
#>
[CmdletBinding()]
param([string]$SetupPath,[switch]$Preview)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$repository=Get-KCodeRepositoryRoot
$buildRoot=Get-KCodeBuildRoot
$productData=Get-KCodeProductData
$version=$productData.Version
$tag="kcode-studio/v$version"
$title="KCode Studio $version"
$name=$productData.ReleaseAsset
$setup=if($SetupPath) { $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($SetupPath) } else { Join-Path $buildRoot "release-check/$name" }
Assert-KCodeInstaller -LiteralPath $setup -Version $version
$notes=Join-Path $area 'docs/RELEASE_NOTES.md'
if(-not (Test-Path -LiteralPath $notes -PathType Leaf)) { throw 'Release-Hinweise fehlen.' }
$hash=(Get-FileHash -LiteralPath $setup).Hash
if($Preview) {
    Write-Host "Vorschau ohne Veröffentlichung: Tag $tag, Titel „$title“, Repository PolaroidK/Knuddels"
    Write-Host "Installer: $setup"
    Write-Host "SHA-256: $hash"
    return
}
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_EVENT_NAME -ne 'workflow_dispatch' -or -not $env:GITHUB_REPOSITORY) { throw 'Veröffentlichung nur im vorgesehenen GitHub-Workflow.' }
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
if($exists) { throw "Der Release $tag existiert bereits; bestehende Releases werden nicht überschrieben." }
& gh release create $tag $setup --verify-tag --target $commit --title $title --notes-file $notes --repo $repo
if($LASTEXITCODE -ne 0) { throw 'Release-Veröffentlichung fehlgeschlagen.' }
