#requires -Version 7.0
<# Prüft die Bereichswurzel project/quickkeys: Pflichtdateien, erlaubte Einträge, keine Stammdateien im Bereich,
   Linkziele von UEBERBLICK.md und keine Ausgaben außerhalb build/quickkeys/. README, AGENTS.md und agent-rules.json
   im Repository-Stamm prüft die zentrale Stammprüfung, nicht dieser Bereich. #>
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$root=(Get-QuickKeysPaths).AreaRoot
foreach($name in @('UEBERBLICK.md','CHANGELOG.md','KnuddelsHotkeys.csproj','Directory.Build.props','installer/KnuddelsQuickKeys.Installer.wixproj','installer/Package.wxs','installer/Set-AutostartTask.ps1','src/knuddels_hotkeys/Core/AppConfiguration.cs','docs/ENTWICKLUNG.md','docs/BEDIENUNG.md','docs/ARCHITEKTUR.md','docs/VORSCHAU.md','docs/RELEASE_NOTES.md','docs/screenshots/quickkeys-1.0.png','testplan.json','tests/KnuddelsHotkeys.Tests/KnuddelsHotkeys.Tests.csproj','tests/KnuddelsHotkeys.UiTests/KnuddelsHotkeys.UiTests.csproj')) {
    if(-not (Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
}
foreach($name in @('agents-rules.json','project','build','dist','docs/HISTORIE.md','tools/ci','installer/KnuddelsHotkeys.iss','tools/install-admin-autostart.ps1','tools/test-release-files.ps1')) {
    if(Test-Path -LiteralPath (Join-Path $root $name)) { throw "Abgelöste Datei oder Struktur: $name" }
}
# Bestehende Restschuld: KnuddelsHotkeys.csproj und KnuddelsHotkeys.slnx liegen in der Bereichswurzel (benannte Abweichung).
$allowed=@('UEBERBLICK.md','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md','.gitignore','global.json','NuGet.Config','Directory.Build.props','testplan.json','KnuddelsHotkeys.csproj','KnuddelsHotkeys.slnx','docs','installer','licenses','src','tests','tools')
foreach($entry in Get-ChildItem -LiteralPath $root -Force) {
    if($entry.Name -notin $allowed) { throw "Nicht erlaubter Eintrag in der Bereichswurzel: $($entry.Name)" }
}
$foreign=@(Get-ChildItem -LiteralPath $root -Force -Recurse | Where-Object { $_.Name -match '^(?i)(readme|agents)(\..*)?$' -or $_.Name -match '^(?i)agents?-rules\.json$' -or $_.Name -eq '.github' })
if($foreign.Count) { throw "Stammdateien gehören nicht in den Bereich: $(($foreign | ForEach-Object FullName) -join ', ')" }
$outputs=@(Get-ChildItem -LiteralPath $root -Directory -Force -Recurse | Where-Object { $_.Name -in @('bin','obj','build','dist','TestResults') })
if($outputs.Count) { throw "Ausgaben gehören nach build/quickkeys/ im Repository-Stamm: $(($outputs | ForEach-Object FullName) -join ', ')" }
$overview=Get-Content -LiteralPath (Join-Path $root 'UEBERBLICK.md') -Raw
$targets=@([regex]::Matches($overview,'\]\(([^)\s]+)\)') | ForEach-Object { $_.Groups[1].Value }) + @([regex]::Matches($overview,'src="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
foreach($target in ($targets | ForEach-Object { ($_ -split '#',2)[0] } | Where-Object { $_ -and $_ -notmatch '^[A-Za-z][A-Za-z0-9+.-]*:' } | Sort-Object -Unique)) {
    if(-not (Test-Path -LiteralPath (Join-Path $root $target) -PathType Leaf)) { throw "Linkziel aus UEBERBLICK.md fehlt: $target" }
    $tracked=& git -C $root ls-files -c -o --exclude-standard -- $target
    if($LASTEXITCODE -ne 0 -or -not $tracked) { throw "Linkziel aus UEBERBLICK.md ist nicht versioniert: $target" }
}
Write-Host 'Bereichsstruktur, Linkziele und erforderliche Ressourcen geprüft.'
