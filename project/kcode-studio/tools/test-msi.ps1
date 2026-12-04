#requires -Version 7.0
<#
Prüft den Inhalt einer gebauten MSI ohne Installation: Identität (UpgradeCode, Produktname, Hersteller Solvex,
Version, Installation für alle Benutzer), Startmenüverknüpfung, Übergang vom früheren Inno-Setup und die
vollständige Dateiliste unter Programme\Solvex\KCode Studio. Die Dateien werden per administrativer Abbildung
(msiexec /a) nach build/kcode-studio/msi-check entpackt; die entpackte EXE startet ihren WPF-Selbsttest ohne Fenster.
Installation, Update und Deinstallation prüft der Baustein windows-release auf einem GitHub-Runner.
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$MsiPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$buildRoot=Get-KCodeBuildRoot
$product=Get-KCodeProductData
$msi=(Get-Item -LiteralPath $MsiPath -Force).FullName
Assert-KCodeInstaller -LiteralPath $msi -Version $product.Version
$work=Join-Path $buildRoot 'msi-check'
if(Test-Path -LiteralPath $work) { Remove-KCodePath -LiteralPath $work -AllowedRoot $buildRoot }
New-Item -ItemType Directory -Path $work -Force | Out-Null

function Get-MsiRows([string]$Query,[int]$Columns) {
    $installer=New-Object -ComObject WindowsInstaller.Installer
    $database=$installer.OpenDatabase($msi,0)
    try {
        $view=$database.OpenView($Query)
        [void]$view.Execute()
        $rows=[Collections.Generic.List[string[]]]::new()
        while($record=$view.Fetch()) {
            $rows.Add([string[]]@(for($i=1;$i -le $Columns;$i++) { [string]$record.StringData($i) }))
            [void][Runtime.InteropServices.Marshal]::ReleaseComObject($record)
        }
        [void]$view.Close()
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($view)
        return ,$rows
    } finally {
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($database)
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($installer)
        [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    }
}
function Assert([bool]$Condition,[string]$Message) { if(-not $Condition) { throw $Message } }

$previous=$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR
try {
    $allUsers=Get-MsiRows "SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ALLUSERS'" 1
    Assert ($allUsers.Count -eq 1 -and $allUsers[0][0] -eq '1') 'Die MSI installiert nicht für alle Benutzer (ALLUSERS=1).'
    $upgrades=Get-MsiRows 'SELECT `UpgradeCode`, `ActionProperty` FROM `Upgrade`' 2
    Assert (@($upgrades | Where-Object { $_[0] -eq '{F07EDAD1-FC94-47D1-B037-9E3AE85AFDA8}' }).Count -ge 1) 'MajorUpgrade fehlt.'
    $shortcuts=Get-MsiRows 'SELECT `Directory_`, `Name` FROM `Shortcut`' 2
    Assert ($shortcuts.Count -eq 1 -and $shortcuts[0][0] -eq 'ProgramMenuFolder' -and $shortcuts[0][1] -match '\|KCode Studio$|^KCode Studio$') 'Genau eine Startmenüverknüpfung „KCode Studio“ erwartet.'
    $actions=@((Get-MsiRows 'SELECT `Action` FROM `CustomAction`' 1) | ForEach-Object { $_[0] })
    Assert ('RemoveOldSetup' -in $actions -and 'RemoveOldUserSetup' -in $actions) 'Entfernen des früheren Inno-Setups fehlt.'
    $searches=@((Get-MsiRows 'SELECT `Key` FROM `RegLocator`' 1) | ForEach-Object { $_[0] })
    Assert (@($searches | Where-Object { $_ -like '*{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1' }).Count -eq 3) 'Suche nach dem früheren Inno-Setup (HKLM 64/32 Bit, HKCU) fehlt.'

    $image=Join-Path $work 'abbild'
    $log=Join-Path $work 'abbild.log'
    $process=Start-Process msiexec.exe -ArgumentList @('/a',"`"$msi`"",'/qn',"TARGETDIR=`"$image`"",'/l*v',"`"$log`"") -Wait -PassThru
    Assert ($process.ExitCode -eq 0) "Administrative Abbildung der MSI fehlgeschlagen (msiexec $($process.ExitCode))."
    $app=Join-Path $image 'PFiles64/Solvex/KCode Studio'
    $expected=@('KCode-Studio.exe','README.txt','LICENSE.txt','dotnet-LICENSE.TXT','dotnet-THIRD-PARTY-NOTICES.TXT','windowsdesktop-LICENSE.txt') | Sort-Object
    Assert (Test-Path -LiteralPath $app -PathType Container) 'Programmordner Programme\Solvex\KCode Studio fehlt in der MSI.'
    $actual=@(Get-ChildItem -LiteralPath $app -Recurse -Force | ForEach-Object { [IO.Path]::GetRelativePath($app,$_.FullName) }) | Sort-Object
    Assert (($actual -join '|') -ceq ($expected -join '|')) "Dateiliste weicht ab: $($actual -join ', ')"
    $areaRoot=Get-KCodeAreaRoot
    Assert ((Get-FileHash -LiteralPath (Join-Path $app 'README.txt')).Hash -eq (Get-FileHash -LiteralPath (Join-Path $areaRoot 'installer/INSTALLATION.txt')).Hash) 'README.txt ist nicht die Offline-Kurzanleitung.'
    Assert ((Get-FileHash -LiteralPath (Join-Path $app 'LICENSE.txt')).Hash -eq (Get-FileHash -LiteralPath (Join-Path $areaRoot 'LICENSE')).Hash) 'LICENSE.txt ist nicht die MIT-Lizenz des Bereichs.'
    foreach($pair in @(@('dotnet-LICENSE.TXT','licenses/dotnet-LICENSE.txt'),@('dotnet-THIRD-PARTY-NOTICES.TXT','licenses/dotnet-ThirdPartyNotices.txt'),@('windowsdesktop-LICENSE.txt','licenses/windowsdesktop-LICENSE.txt'))) {
        Assert ((Get-FileHash -LiteralPath (Join-Path $app $pair[0])).Hash -eq (Get-FileHash -LiteralPath (Join-Path $areaRoot $pair[1])).Hash) "$($pair[0]) ist nicht der Text aus $($pair[1])."
    }
    $exe=Join-Path $app 'KCode-Studio.exe'
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    Assert ($metadata.ProductName -ceq $product.Product -and $metadata.CompanyName -ceq $product.Company -and $metadata.ProductVersion -eq $product.Version) 'Produktidentität oder Version der EXE stimmt nicht.'
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=Join-Path $work 'runtime'
    $selfTest=Start-Process -FilePath $exe -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
    Assert ($selfTest.ExitCode -eq 0) "Selbsttest der entpackten EXE fehlgeschlagen ($($selfTest.ExitCode))."
    Write-Host 'BESTANDEN: MSI-Identität, MajorUpgrade, Startmenü, Übergang vom Inno-Setup, Dateiliste, Lizenzen und WPF-Selbsttest.'
} finally {
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=$previous
    Remove-KCodePath -LiteralPath $work -AllowedRoot $buildRoot
}
