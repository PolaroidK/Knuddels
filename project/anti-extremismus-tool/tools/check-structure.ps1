#requires -Version 7.0
<# Prüft die Bereichswurzel project/anti-extremismus-tool im Knuddels-Monorepo: Pflichtdateien, erlaubte Einträge der
   Bereichswurzel, keine README-, AGENTS-, Regel- oder .github-Dateien im Bereich, keine Werkzeugausgaben außerhalb von
   build/anti-extremismus-tool/, Linkziele der UEBERBLICK.md und die maßgebliche Produktversion. README, AGENTS.md und
   agent-rules.json im Repository-Stamm prüft die zentrale Stammprüfung, nicht dieser Bereich. #>
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$root=(Get-AetPaths).AreaRoot
foreach ($name in @('UEBERBLICK.md','CHANGELOG.md','Build.ps1','Directory.Build.props','src/AntiExtremismusTool/AntiExtremismusTool.csproj','src/AntiExtremismusTool.Core/AntiExtremismusTool.Core.csproj','data/catalog.json','assets/aet-source.png','assets/aet.png','installer/AntiExtremismusTool.Installer.wixproj','installer/Package.wxs','docs/RELEASE_NOTES.md','docs/ENTWICKLUNG.md','docs/BEDIENUNG.md','docs/VORSCHAU.md','docs/screenshots/kontextpruefung-beispiel.png','tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj','tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj','testplan.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
}
foreach ($name in @('project','src/KAT-Native.cs','src/Knuddels-Aussage.csproj','Install-Knuddels-Aussage.ps1','tools/ci','KAT-Gemini.local.psd1','KAT-WebResearch.local.psd1','installer/AntiExtremismusTool.iss','tools/test-installer.ps1','tools/test-release-files.ps1')) {
    if (Test-Path -LiteralPath (Join-Path $root $name)) { throw "Abgelöste Datei oder Struktur ist noch vorhanden: $name" }
}
# Bestehende Restschuld: Build.ps1 in der Bereichswurzel und der Katalog unter data/ (benannte Abweichungen).
$allowed=@('UEBERBLICK.md','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md','.gitignore','global.json','NuGet.Config','Build.ps1','Directory.Build.props','testplan.json','assets','data','docs','installer','licenses','src','tests','tools')
$unexpected=@(Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -notin $allowed })
if($unexpected.Count) { throw "Nicht erlaubte Einträge in der Bereichswurzel: $(($unexpected | ForEach-Object Name) -join ', ')" }
$foreign=@(Get-ChildItem -LiteralPath $root -Force -Recurse | Where-Object { $_.Name -match '^(?i)(readme|agents)(\..*)?$' -or $_.Name -match '^(?i)agents?-rules\.json$' -or $_.Name -eq '.github' })
if($foreign.Count) { throw "README-, AGENTS-, Regel- oder .github-Dateien gehören nicht in den Bereich: $(($foreign | ForEach-Object FullName) -join ', ')" }
$outputs=@(Get-ChildItem -LiteralPath $root -Directory -Force -Recurse | Where-Object { $_.Name -in @('bin','obj','build','dist','TestResults','node_modules') })
if($outputs.Count) { throw "Ausgaben gehören nach build/anti-extremismus-tool/ im Repository-Stamm: $(($outputs | ForEach-Object FullName) -join ', ')" }
$release=Get-AetRelease
$version=$release.Version
if ($version -notmatch '^\d+\.\d+$') { throw 'Maßgebliche Produktversion <Version> in Directory.Build.props fehlt oder hat nicht das Format <Major>.<Minor>.' }
if ($release.Company -cne 'Solvex' -or $release.AssetTemplate -notmatch '-\$\(Version\)\.msi$') { throw 'Directory.Build.props braucht <Company>Solvex</Company> und <ReleaseAsset>…-$(Version).msi</ReleaseAsset>.' }
# Genau ein WiX-Projekt mit Hersteller Solvex, Installationsort Programme\Solvex\Anti-Extremismus-Tool (Ordnername bewusst abweichend von <Product>), MajorUpgrade und dem
# stillen Entfernen des früheren Inno-Setups (AppId {B143052B-D171-46F8-9CBA-32ED47DD786E}).
if (@(Get-ChildItem -Path (Join-Path $root 'installer/*.wixproj') -File).Count -ne 1) { throw 'installer/ braucht genau ein WiX-Projekt.' }
$installer=Get-Content -LiteralPath (Join-Path $root 'installer/Package.wxs') -Raw
foreach ($required in @('<MajorUpgrade ','Scope="perMachine"',"<Directory Id=`"INSTALLFOLDER`" Name=`"Anti-Extremismus-Tool`"",'{B143052B-D171-46F8-9CBA-32ED47DD786E}_is1','Id="RemoveOldSetup"','Id="RemoveOldUserSetup"')) {
    if (-not $installer.Contains($required)) { throw "Package.wxs enthält nicht: $required" }
}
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
