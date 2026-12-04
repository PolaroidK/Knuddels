[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('live-studio', 'musikredaktion')][string]$Area,
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+(\.\d+)?$')][string]$Version,
    [Parameter(Mandatory)][string]$Title,
    [Parameter(Mandatory)][string]$Installer,
    [Parameter(Mandatory)][string]$Notes
)
$ErrorActionPreference = 'Stop'
$tag = "$Area/v$Version"
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or
    $env:GITHUB_REF -cne "refs/tags/$tag" -or !$env:GITHUB_REPOSITORY) {
    throw 'Nur der vorgesehene GitHub-Tag-Lauf darf veröffentlichen.'
}
$head = git rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $head -cne $env:GITHUB_SHA) { throw 'Der geprüfte Tag-Commit fehlt.' }
$tagCommit = git rev-parse ('refs/tags/' + $tag + '^{commit}')
if ($LASTEXITCODE -ne 0 -or $tagCommit -cne $head) { throw 'Der Versionstag zeigt nicht auf den geprüften Commit.' }
$installerPath = (Get-Item -LiteralPath $Installer).FullName
$repository = $env:GITHUB_REPOSITORY
$existing = gh api --paginate "repos/$repository/releases?per_page=100" --jq '.[].tag_name'
if ($LASTEXITCODE -ne 0) { throw 'Veröffentlichungen konnten nicht geprüft werden.' }
if ($tag -notin @($existing)) {
    gh release create $tag $installerPath --verify-tag --repo $repository --title "$Title $Version" --notes-file $Notes
    if ($LASTEXITCODE -ne 0) { throw 'Die Veröffentlichung ist fehlgeschlagen.' }
}
$remoteRef = gh api "repos/$repository/git/ref/tags/$([Uri]::EscapeDataString($tag))" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Der GitHub-Versionstag konnte nicht gelesen werden.' }
$remoteObject = $remoteRef.object
if ($remoteObject.type -ceq 'tag') {
    $remoteTag = gh api "repos/$repository/git/tags/$($remoteObject.sha)" | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Das GitHub-Tagobjekt konnte nicht gelesen werden.' }
    $remoteObject = $remoteTag.object
}
if ($remoteObject.type -cne 'commit' -or $remoteObject.sha -cne $head) {
    throw 'Der GitHub-Versionstag zeigt nicht auf den geprüften Build-Commit.'
}
Write-Output "Installer für $tag am Commit $head veröffentlicht."
