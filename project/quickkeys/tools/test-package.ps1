#requires -Version 7.0
<# Prüft die tatsächlich gebaute MSI ohne Installation: administrative Extraktion (msiexec /a) unter build/quickkeys/,
   Datei für Datei gegen die Paketierungseingaben, Identität der EXE und passiver Selbsttest der enthaltenen EXE.
   Die MSI registriert dabei nichts auf dem Arbeitsrechner. #>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$MsiPath)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$release=Get-QuickKeysRelease
$msi=[IO.Path]::GetFullPath($MsiPath)
Assert-QuickKeysInstaller -LiteralPath $msi -Version $release.Version
$publish=Join-Path $paths.BuildRoot 'obj/KnuddelsQuickKeys.Installer/publish'
$work=Join-Path $paths.BuildRoot ('package-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
$previous=$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR
try {
    $output=Join-Path $work 'extrahiert'
    $process=Start-Process msiexec.exe -ArgumentList @('/a',"`"$msi`"",'/qn',"TARGETDIR=`"$output`"",'/l*v',"`"$(Join-Path $work 'extraktion.log')`"") -Wait -PassThru
    if($process.ExitCode -ne 0) { throw "MSI konnte nicht administrativ extrahiert werden (msiexec $($process.ExitCode))." }
    $app=Join-Path $output 'PFiles64/Solvex/QuickKeys'
    $expected=[ordered]@{
        'KnuddelsQuickKeys.exe'=(Join-Path $publish 'KnuddelsQuickKeys.exe')
        'Set-AutostartTask.ps1'=(Join-Path $root 'installer/Set-AutostartTask.ps1')
        'dotnet-LICENSE.TXT'=(Join-Path $root 'licenses/dotnet-LICENSE.txt')
        'dotnet-THIRD-PARTY-NOTICES.TXT'=(Join-Path $root 'licenses/dotnet-ThirdPartyNotices.txt')
        'windowsdesktop-LICENSE.txt'=(Join-Path $root 'licenses/windowsdesktop-LICENSE.txt')
    }
    $actual=@(Get-ChildItem -LiteralPath $output -File -Recurse | Where-Object FullName -ne (Join-Path $output ([IO.Path]::GetFileName($msi))))
    if($actual.Count -ne $expected.Count -or @($actual | Where-Object DirectoryName -ne ([IO.Path]::GetFullPath($app))).Count) { throw 'Unerwarteter installierbarer Paketinhalt.' }
    foreach($name in $expected.Keys) {
        if((Get-FileHash -LiteralPath (Join-Path $app $name)).Hash -ne (Get-FileHash -LiteralPath $expected[$name]).Hash) { throw "Paketinhalt weicht ab: $name" }
    }
    $exe=Join-Path $app 'KnuddelsQuickKeys.exe'
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if($metadata.ProductName -ne 'Knuddels QuickKeys' -or $metadata.CompanyName -ne 'Solvex' -or $metadata.ProductVersion -ne $release.Version) { throw 'Produktidentität oder Version der EXE stimmt nicht.' }
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=Join-Path $work 'runtime'
    $selfTest=Start-Process -FilePath $exe -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
    if($selfTest.ExitCode -ne 0) { throw 'Passive WPF-Prüfung aus dem tatsächlichen Paket fehlgeschlagen.' }
    $invalid=Start-Process -FilePath $exe -ArgumentList '--capture-preview' -WindowStyle Hidden -Wait -PassThru
    if($invalid.ExitCode -ne 2) { throw 'Ungültige Aufnahmeargumente müssen vor dem regulären App-Start abgewiesen werden.' }
    Write-Host 'BESTANDEN: tatsächliche MSI ohne Installation extrahiert, alle Paketdateien bytegleich, passive WPF-Ansicht aus enthaltener EXE geprüft.'
} finally {
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=$previous
    Remove-QuickKeysPath -LiteralPath $work -AllowedRoot $paths.BuildRoot
}
