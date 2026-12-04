#requires -Version 7.0
<#
Prüft und baut ausschließlich den Windows-Installer (MSI) von KCode Studio.
Alle Ausgaben liegen ausschließlich unter build/kcode-studio/ im Repository-Stamm; die geprüfte MSI liegt danach
allein unter build/kcode-studio/release-check/. Die MSI baut allein das WiX-Projekt
installer/KCodeStudio.Installer.wixproj (dotnet build -p:Version=<Version>); installiert wird lokal nichts.
Releases werden nur auf GitHub gebaut und veröffentlicht; nach <Dokumente>\Releases legt sie Brieftaube ab.
#>
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/tools/ReleaseFiles.psm1" -Force
$area=Get-KCodeAreaRoot
$buildRoot=Get-KCodeBuildRoot
Push-Location $area
try {
    & "$PSScriptRoot/tools/check-structure.ps1"
    $product=Get-KCodeProductData
    dotnet run --project tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj -c Release
    if($LASTEXITCODE -ne 0) { throw 'KCode-Fach- und Oberflächenprüfungen fehlgeschlagen.' }
    $package=Join-Path $buildRoot 'package'
    if(Test-Path -LiteralPath $package) { Remove-KCodePath -LiteralPath $package -AllowedRoot $buildRoot }
    dotnet build installer/KCodeStudio.Installer.wixproj -c Release --no-incremental "-p:Version=$($product.Version)" -o $package
    if($LASTEXITCODE -ne 0) { throw 'Installer konnte nicht erstellt werden.' }
    $msi=@(Get-ChildItem -Path (Join-Path $package '*.msi') -File)
    if($msi.Count -ne 1 -or $msi[0].Name -cne $product.ReleaseAsset) { throw "Der Build liefert nicht genau die erwartete MSI $($product.ReleaseAsset)." }
    & "$PSScriptRoot/tools/test-msi.ps1" -MsiPath $msi[0].FullName
    # Das Prüfziel enthält danach genau die geprüfte MSI (Eingabe für publish-github-release.ps1 im Workflow).
    $check=Join-Path $buildRoot 'release-check'
    if(Test-Path -LiteralPath $check) { Remove-KCodePath -LiteralPath $check -AllowedRoot $buildRoot }
    New-Item -ItemType Directory -Path $check | Out-Null
    $result=Join-Path $check $msi[0].Name
    Copy-Item -LiteralPath $msi[0].FullName -Destination $result
    Assert-KCodeInstaller -LiteralPath $result -Version $product.Version
    Write-Host "Geprüfte MSI: $result"
    Write-Host "SHA-256: $((Get-FileHash -LiteralPath $result -Algorithm SHA256).Hash)"
} finally { Pop-Location }
