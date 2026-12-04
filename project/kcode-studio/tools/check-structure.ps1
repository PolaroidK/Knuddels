#requires -Version 7.0
<#
Prüft die Bereichswurzel project/kcode-studio im Knuddels-Monorepo: Pflichtdateien, erlaubte Einträge der
Bereichswurzel, keine README-, AGENTS-, Regel- oder .github-Dateien im Bereich, Linkziele in UEBERBLICK.md
sowie keine Werkzeugausgaben außerhalb von build/kcode-studio/. Stammdateien prüft die zentrale Stammprüfung.
#>
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
foreach($name in @('UEBERBLICK.md','CHANGELOG.md','LICENSE','Directory.Build.props','KCodeStudio.csproj','build.ps1','TargetProfile.cs','installer/INSTALLATION.txt','installer/KCodeStudio.Installer.wixproj','installer/Package.wxs','docs/KCODE-UNTERSTUETZUNG.md','docs/RELEASE_NOTES.md','docs/ENTWICKLUNG.md','docs/BEDIENUNG.md','docs/VORSCHAU.md','docs/screenshots/kcode-studio-vorschau.png','testplan.json','tests/KCodeStudio.Tests/KCodeStudio.Tests.csproj','tests/KCodeStudio.UiTests/KCodeStudio.UiTests.csproj')) {
    if(-not (Test-Path -LiteralPath (Join-Path $area $name) -PathType Leaf)) { throw "Erforderliche Datei fehlt: $name" }
}
# Bestehende Restschuld: Quellen, Projekt und Buildskript liegen direkt in der Bereichswurzel (benannte Abweichung).
$allowed=@('UEBERBLICK.md','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md','.gitignore','global.json','NuGet.Config','Directory.Build.props','testplan.json','KCodeStudio.csproj','build.ps1','assets','docs','installer','licenses','tests','tools')
$unexpected=@(Get-ChildItem -LiteralPath $area -Force | Where-Object { $_.Name -notin $allowed -and $_.Name -notlike '*.cs' })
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
# Genau ein WiX-Projekt (Baustein windows-release); Versionsstelle genau einmal in Directory.Build.props.
$wixProjects=@(Get-ChildItem -Path (Join-Path $area 'installer/*.wixproj') -File)
if($wixProjects.Count -ne 1) { throw 'installer/ braucht genau ein WiX-Projekt.' }
$legacy=@(Get-ChildItem -LiteralPath $area -Recurse -File -Force | Where-Object { $_.Extension -in '.iss','.nsi' })
if($legacy.Count) { throw "Inno- oder NSIS-Skripte gehören nicht mehr in den Bereich: $(($legacy | ForEach-Object Name) -join ', ')" }
$versionCount=@(Get-ChildItem -LiteralPath $area -Recurse -File -Include '*.props','*.csproj','*.wixproj' | Select-String -Pattern '<Version>[^<]*</Version>').Count
if($versionCount -ne 1) { throw '<Version> muss genau einmal stehen (Directory.Build.props).' }
$package=Get-Content -LiteralPath (Join-Path $area 'installer/Package.wxs') -Raw
# Installation für alle Benutzer unter Programme\Solvex\KCode Studio, MajorUpgrade und stilles Entfernen des früheren Inno-Setups.
foreach($pattern in @('Manufacturer="Solvex"','Scope="perMachine"','<MajorUpgrade ','<Directory Id="SOLVEXFOLDER" Name="Solvex">','<Directory Id="INSTALLFOLDER" Name="KCode Studio"','{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1','Id="RemoveOldSetup"','Id="RemoveOldUserSetup"')) {
    if(-not $package.Contains($pattern)) { throw "installer/Package.wxs: $pattern fehlt." }
}
Write-Host "Bereichsstruktur, erforderliche Ressourcen und $($targets.Count) Verweise der UEBERBLICK.md geprüft."
