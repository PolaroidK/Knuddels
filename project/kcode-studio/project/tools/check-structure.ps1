#requires -Version 7.0
<#
Prüft die Bereichswurzel project/kcode-studio im Knuddels-Monorepo: Pflichtdateien, erlaubte Einträge der
Bereichswurzel, keine README-, AGENTS-, Regel- oder .github-Dateien im Bereich, Linkziele in UEBERBLICK.md
sowie keine Werkzeugausgaben außerhalb von build/kcode-studio/. Stammdateien prüft die zentrale Stammprüfung.
#>
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
foreach($name in @('UEBERBLICK.md','CHANGELOG.md','LICENSE','Start-KCode-Anzeiger.cmd','project/Directory.Build.props','project/KCodeStudio.csproj','project/KCode-Studio.iss','project/build.ps1','project/TargetProfile.cs','project/docs/KCODE-UNTERSTUETZUNG.md','project/docs/INSTALLATION.txt','project/docs/RELEASE_NOTES.md','project/docs/ENTWICKLUNG.md','project/docs/BEDIENUNG.md','project/docs/VORSCHAU.md','project/docs/screenshots/kcode-studio-vorschau.png','project/tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj')) {
    if(-not (Test-Path -LiteralPath (Join-Path $area $name) -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
}
$allowed=@('UEBERBLICK.md','project','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md','SECURITY.md','Start-KCode-Anzeiger.cmd','.gitignore','.gitattributes','.editorconfig','global.json','NuGet.Config')
$unexpected=@(Get-ChildItem -LiteralPath $area -Force | Where-Object { $_.Name -notin $allowed })
if($unexpected.Count) { throw "Unzulässige Einträge in der Bereichswurzel: $(($unexpected | ForEach-Object Name) -join ', ')" }
$forbidden=@(Get-ChildItem -LiteralPath $area -Force -Recurse | Where-Object { $_.Name -match '^(?i)(readme(\..+)?|agents(\..+)?|agents?-rules\.json|\.github)$' })
if($forbidden.Count) { throw "README-, AGENTS-, Regel- oder .github-Dateien gehören nicht in den Bereich: $(($forbidden | ForEach-Object FullName) -join ', ')" }
$outputs=@(Get-ChildItem -LiteralPath $area -Directory -Force -Recurse | Where-Object { $_.Name -in @('bin','obj','build','dist','node_modules') })
if($outputs.Count) { throw "Werkzeugausgaben liegen im Bereich statt unter build/kcode-studio/: $(($outputs | ForEach-Object FullName) -join ', ')" }
# Relative Linkziele der UEBERBLICK.md müssen vorhanden und versioniert beziehungsweise zur Versionierung vorgesehen (nicht ignoriert) sein.
$overview=Get-Content -LiteralPath (Join-Path $area 'UEBERBLICK.md') -Raw
$targets=[Collections.Generic.List[string]]::new()
foreach($match in [regex]::Matches($overview,'\]\(([^)\s]+)\)|src="([^"]+)"')) {
    $link=if($match.Groups[1].Success) { $match.Groups[1].Value } else { $match.Groups[2].Value }
    $link=($link -split '#')[0]
    if(-not $link -or $link -match '^[a-z]+:') { continue }
    if(-not $targets.Contains($link)) { $targets.Add($link) }
}
if($targets.Count -eq 0) { throw 'UEBERBLICK.md enthält keine relativen Verweise.' }
foreach($link in $targets) {
    $full=[IO.Path]::GetFullPath((Join-Path $area ([Uri]::UnescapeDataString($link))))
    $rootReadme=[IO.Path]::GetFullPath((Join-Path $area '../../README.md'))
    if(-not $full.StartsWith($area.TrimEnd('\','/')+'\',[StringComparison]::OrdinalIgnoreCase) -and -not ($link -eq '../../README.md' -and $full -eq $rootReadme)) { throw "Verweis verlässt den Bereich: $link" }
    if(-not (Test-Path -LiteralPath $full -PathType Leaf)) { throw "Linkziel aus UEBERBLICK.md fehlt: $link" }
    $listed=& git -C $area ls-files --cached --others --exclude-standard -- $link
    if($LASTEXITCODE -ne 0 -or -not $listed) { throw "Linkziel aus UEBERBLICK.md ist nicht versioniert oder ignoriert: $link" }
}
Write-Host "Bereichsstruktur, erforderliche Ressourcen und $($targets.Count) Verweise der UEBERBLICK.md geprüft."
