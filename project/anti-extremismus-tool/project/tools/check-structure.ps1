#requires -Version 7.0
<# Prüft die Bereichswurzel project/anti-extremismus-tool im Knuddels-Monorepo: Pflichtdateien, erlaubte Einträge der
   Bereichswurzel, keine README-, AGENTS-, Regel- oder .github-Dateien im Bereich, keine Werkzeugausgaben außerhalb von
   build/anti-extremismus-tool/, Linkziele der UEBERBLICK.md und die maßgebliche Produktversion. README, AGENTS.md und
   agent-rules.json im Repository-Stamm prüft die zentrale Stammprüfung, nicht dieser Bereich. #>
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$root=(Get-AetPaths).AreaRoot
foreach ($name in @('UEBERBLICK.md','CHANGELOG.md','SECURITY.md','project/Build.ps1','project/Directory.Build.props','project/src/AntiExtremismusTool/AntiExtremismusTool.csproj','project/src/AntiExtremismusTool.Core/AntiExtremismusTool.Core.csproj','project/data/catalog.json','project/assets/aet-source.png','project/assets/aet.png','project/installer/AntiExtremismusTool.iss','project/docs/RELEASE_NOTES.md','project/docs/ENTWICKLUNG.md','project/docs/BEDIENUNG.md','project/docs/VORSCHAU.md','project/docs/screenshots/kontextpruefung-beispiel.png','project/tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj','project/tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj')) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
}
foreach ($name in @('project/src/KAT-Native.cs','project/src/Knuddels-Aussage.csproj','Install-Knuddels-Aussage.ps1','tools','docs','project/tools/ci','KAT-Gemini.local.psd1','KAT-WebResearch.local.psd1')) {
    if (Test-Path -LiteralPath (Join-Path $root $name)) { throw "Abgelöste Datei oder Struktur ist noch vorhanden: $name" }
}
$allowed=@('UEBERBLICK.md','project','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md','SECURITY.md','.gitignore','.gitattributes','.editorconfig','global.json','NuGet.Config')
$unexpected=@(Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -notin $allowed })
if($unexpected.Count) { throw "Nicht erlaubte Einträge in der Bereichswurzel: $(($unexpected | ForEach-Object Name) -join ', ')" }
$foreign=@(Get-ChildItem -LiteralPath $root -Force -Recurse | Where-Object { $_.Name -match '^(?i)(readme|agents)(\..*)?$' -or $_.Name -match '^(?i)agents?-rules\.json$' -or $_.Name -eq '.github' })
if($foreign.Count) { throw "README-, AGENTS-, Regel- oder .github-Dateien gehören nicht in den Bereich: $(($foreign | ForEach-Object FullName) -join ', ')" }
$outputs=@(Get-ChildItem -LiteralPath $root -Directory -Force -Recurse | Where-Object { $_.Name -in @('bin','obj','build','dist','TestResults','node_modules') })
if($outputs.Count) { throw "Ausgaben gehören nach build/anti-extremismus-tool/ im Repository-Stamm: $(($outputs | ForEach-Object FullName) -join ', ')" }
[xml]$properties=Get-Content -LiteralPath (Join-Path $root 'project/Directory.Build.props') -Raw
$version=[string]$properties.Project.PropertyGroup.Version
if ($version -notmatch '^\d+\.\d+$') { throw 'Maßgebliche Produktversion <Version> in project/Directory.Build.props fehlt oder hat nicht das Format <Major>.<Minor>.' }
if ([string]$properties.Project.PropertyGroup.AssemblyVersion -ne "$version.0.0" -or [string]$properties.Project.PropertyGroup.FileVersion -ne "$version.0.0") { throw 'AssemblyVersion und FileVersion folgen nicht der Produktversion.' }
$installer=Get-Content -LiteralPath (Join-Path $root 'project/installer/AntiExtremismusTool.iss') -Raw
if ($installer -notmatch "(?m)^VersionInfoVersion=$([regex]::Escape($version))\.0\.0\s*$") { throw 'VersionInfoVersion im Installerskript folgt nicht der Produktversion.' }
# Relative Linkziele der UEBERBLICK.md müssen innerhalb des Repositorys liegen (die Stamm-README ist als Monorepo-Verweis
# vorgesehen), vorhanden und versioniert beziehungsweise nicht ignoriert sein.
$repositoryRoot=(Get-AetPaths).RepositoryRoot
$overview=Get-Content -LiteralPath (Join-Path $root 'UEBERBLICK.md') -Raw
$targets=[Collections.Generic.List[string]]::new()
foreach($match in [regex]::Matches($overview,'\]\(([^)\s]+)\)|src="([^"]+)"')) {
    $link=if($match.Groups[1].Success) { $match.Groups[1].Value } else { $match.Groups[2].Value }
    $link=($link -split '#',2)[0]
    if(-not $link -or $link -match '^[A-Za-z][A-Za-z0-9+.-]*:') { continue }
    if(-not $targets.Contains($link)) { $targets.Add($link) }
}
if($targets.Count -eq 0) { throw 'UEBERBLICK.md enthält keine relativen Verweise.' }
foreach($link in $targets) {
    $full=[IO.Path]::GetFullPath((Join-Path $root ([Uri]::UnescapeDataString($link))))
    if(-not $full.StartsWith($repositoryRoot.TrimEnd('\','/')+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw "Verweis verlässt das Repository: $link" }
    if(-not (Test-Path -LiteralPath $full -PathType Leaf)) { throw "Linkziel aus UEBERBLICK.md fehlt: $link" }
    $listed=& git -C $root ls-files --cached --others --exclude-standard -- $link
    if($LASTEXITCODE -ne 0 -or -not $listed) { throw "Linkziel aus UEBERBLICK.md ist nicht versioniert oder ignoriert: $link" }
}
Write-Host "Bereichsstruktur, Produktversion $version, erforderliche Ressourcen und $($targets.Count) Verweise der UEBERBLICK.md geprüft."
