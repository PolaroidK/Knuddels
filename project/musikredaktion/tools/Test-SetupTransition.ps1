#requires -Version 7.0
<#
.SYNOPSIS
    Prüft den Übergang vom früheren Inno-Setup zur MSI (nur auf einem isolierten GitHub-Runner).
.DESCRIPTION
    Installiert den veröffentlichten Inno-Starter (bis 1.2 nur für das Konto, Eintrag
    {9E87C1D6-EEB0-4CC5-BB93-56AC18A4B293}_is1 in HKCU) mit eingerichtetem Autostart, danach die MSI. Erwartet wird:
    das frühere Setup ist still entfernt, genau ein Eintrag „MischWerk Musikredaktion“ besteht, der Autostart zeigt unter
    der Kennung de.solvex.musikredaktion auf Programme\Solvex\MischWerk Musikredaktion. Die anschließende Deinstallation entfernt
    Programm, Eintrag und Autostart.
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$PreviousInstaller, [Parameter(Mandatory)][string]$Msi)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'Der Übergang wird nur auf einem isolierten GitHub-Runner installiert.'
}
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$work = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/musikredaktion/setup-transition'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
$PreviousInstaller = (Resolve-Path -LiteralPath $PreviousInstaller).Path
$Msi = (Resolve-Path -LiteralPath $Msi).Path
$oldKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{9E87C1D6-EEB0-4CC5-BB93-56AC18A4B293}_is1'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$product = 'MischWerk Musikredaktion'
$install = Join-Path $env:ProgramFiles 'Solvex\MischWerk Musikredaktion'
$expectedAutostart = '"' + (Join-Path $install 'MischWerk.Musikredaktion.exe') + '" --tray'

function Get-Entry {
    @(Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
      Get-ItemProperty | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -ceq $product })
}
function Get-RunValue([string]$Name) {
    $item = Get-ItemProperty -LiteralPath $runKey -ErrorAction SilentlyContinue
    if ($item -and $item.PSObject.Properties[$Name]) { return $item.$Name }
    return $null
}
function Invoke-Checked([string]$File, [string[]]$Arguments, [string]$Step) {
    $process = Start-Process -FilePath $File -ArgumentList $Arguments -Wait -PassThru
    if ($process.ExitCode -notin 0, 3010) { throw "$Step ist fehlgeschlagen (Code $($process.ExitCode))." }
}

if ((Test-Path -LiteralPath $oldKey) -or @(Get-Entry).Count) { throw "'$product' ist auf dem Runner bereits installiert." }
try {
    Invoke-Checked $PreviousInstaller @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-', "/LOG=`"$(Join-Path $work 'inno.log')`"") 'Installation des früheren Setups'
    if (-not (Test-Path -LiteralPath $oldKey)) { throw 'Das frühere Setup hat sich nicht für das Konto registriert.' }
    $oldLocation = (Get-ItemProperty -LiteralPath $oldKey).InstallLocation.TrimEnd('\')
    $oldExe = Join-Path $oldLocation 'MischWerk.Musikredaktion.exe'
    if (-not (Test-Path -LiteralPath $oldExe)) { throw "Das frühere Programm fehlt: $oldExe" }
    # Autostart wie von der App bis 1.2 eingerichtet.
    New-Item -Path $runKey -Force | Out-Null
    Set-ItemProperty -LiteralPath $runKey -Name $product -Value ('"' + $oldExe + '" --tray')

    Invoke-Checked msiexec.exe @('/i', "`"$Msi`"", '/qn', '/norestart', '/l*v', "`"$(Join-Path $work 'msi-installation.log')`"") 'Installation der MSI'
    if (Test-Path -LiteralPath $oldKey) { throw 'Der Eintrag des früheren Setups besteht weiter.' }
    if (Test-Path -LiteralPath $oldExe) { throw 'Das frühere Programm wurde nicht entfernt.' }
    $entries = @(Get-Entry)
    if ($entries.Count -ne 1) { throw "Erwartet genau einen Eintrag '$product', gefunden: $($entries.Count)." }
    if (-not (Test-Path -LiteralPath (Join-Path $install 'MischWerk.Musikredaktion.exe'))) { throw "Die MSI hat nicht nach $install installiert." }
    if ((Get-RunValue 'de.solvex.musikredaktion') -cne $expectedAutostart) { throw "Der Autostart zeigt nicht auf die neue Installation: $(Get-RunValue 'de.solvex.musikredaktion')" }

    Invoke-Checked msiexec.exe @('/x', "`"$Msi`"", '/qn', '/norestart', '/l*v', "`"$(Join-Path $work 'msi-deinstallation.log')`"") 'Deinstallation der MSI'
    if (@(Get-Entry).Count) { throw 'Nach der Deinstallation besteht der Eintrag weiter.' }
    if (Test-Path -LiteralPath (Join-Path $install 'MischWerk.Musikredaktion.exe')) { throw 'Die Deinstallation hat das Programm zurückgelassen.' }
    if ((Get-RunValue 'de.solvex.musikredaktion') -or (Get-RunValue $product)) { throw 'Die Deinstallation hat den Autostart zurückgelassen.' }
    Write-Host 'Übergang vom Inno-Setup: früheres Setup still entfernt, Autostart übernommen, Deinstallation vollständig.'
} finally {
    if (Test-Path -LiteralPath $oldKey) {
        $uninstaller = [regex]::Match((Get-ItemProperty -LiteralPath $oldKey).UninstallString, '^"([^"]+)"').Groups[1].Value
        if ($uninstaller) { Start-Process -FilePath $uninstaller -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait | Out-Null }
    }
    foreach ($entry in Get-Entry) { Start-Process msiexec.exe -ArgumentList @('/x', $entry.PSChildName, '/qn', '/norestart') -Wait | Out-Null }
    foreach ($name in 'de.solvex.musikredaktion', $product) { Remove-ItemProperty -LiteralPath $runKey -Name $name -ErrorAction SilentlyContinue }
}
