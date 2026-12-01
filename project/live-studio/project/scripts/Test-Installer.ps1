#requires -Version 7.0
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
# Der feste Systempfad wird ausschließlich auf einem frischen, wegwerfbaren Windows-Runner getestet.
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$IsWindows) {
    throw 'Die Systeminstallation darf nur auf einem isolierten GitHub-gehosteten Windows-Runner geprüft werden.'
}
$areaRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$installer = Join-Path $areaRoot '../../build/live-studio/ci-release/MischWerk-Live-Studio-Setup.exe'
$install = Join-Path $env:ProgramFiles 'MischWerk'
$profile = Join-Path $env:APPDATA 'mischwerk'
if ((Test-Path -LiteralPath $install) -or (Test-Path -LiteralPath $profile)) {
    throw 'Vorhandene Installation oder Profildaten verhindern die isolierte Installerprüfung.'
}
$package = @(Get-ChildItem -LiteralPath (Join-Path $areaRoot '../../build/live-studio/electron') -Directory |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'win-unpacked/MischWerk Live Studio.exe') })
if ($package.Count -ne 1) { throw 'Genau ein zuvor geprüftes Programmpaket muss vorliegen.' }
$expected = Join-Path $package[0].FullName 'win-unpacked'
function Invoke-InstallerProcess([string]$File) {
    $process = Start-Process -FilePath $File -ArgumentList '/S' -WindowStyle Hidden -PassThru
    $null = $process.Handle
    if (!$process.WaitForExit(180000)) { $process.Kill($true); throw 'Installer-Zeitüberschreitung.' }
    if ($process.ExitCode -ne 0) { throw "Installer-Exitcode $($process.ExitCode)." }
}
function Assert-InstalledFiles {
    foreach ($file in Get-ChildItem -LiteralPath $expected -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath($expected, $file.FullName)
        $target = Join-Path $install $relative
        if (!(Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) {
            throw "Installierte Paketdatei weicht ab: $relative"
        }
    }
}
$marker = Join-Path $profile 'installer-test.json'
$uninstaller = $null
try {
    Invoke-InstallerProcess $installer
    $candidates = @(Get-ChildItem -LiteralPath $install -File -Filter 'Uninstall *.exe')
    if ($candidates.Count -ne 1) { throw 'Der Installer hat keinen eindeutigen eigenen Uninstaller erzeugt.' }
    $uninstaller = $candidates[0].FullName
    Assert-InstalledFiles
    & node (Join-Path $PSScriptRoot 'test-packaged-app.js') $install
    if ($LASTEXITCODE -ne 0) { throw 'Funktionsprüfung der tatsächlich installierten App fehlgeschlagen.' }
    New-Item -ItemType Directory -Path $profile -Force | Out-Null
    '{"synthetischesProfil":true}' | Set-Content -LiteralPath $marker -Encoding utf8
    $markerHash = (Get-FileHash -LiteralPath $marker).Hash
    Invoke-InstallerProcess $installer
    Assert-InstalledFiles
    if ((Get-FileHash -LiteralPath $marker).Hash -ne $markerHash) { throw 'Update hat das synthetische Profil verändert.' }
    Invoke-InstallerProcess $uninstaller
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    while (Test-Path -LiteralPath (Join-Path $install 'MischWerk Live Studio.exe')) {
        if ([DateTime]::UtcNow -ge $deadline) { throw 'Die Deinstallation wurde nicht abgeschlossen.' }
        Start-Sleep -Milliseconds 100
    }
    if ((Get-FileHash -LiteralPath $marker).Hash -ne $markerHash) { throw 'Deinstallation hat das synthetische Profil entfernt.' }
    @{ Success=$true; InstalledFilesByteIdentical=$true; InstalledAppRuntime=$true; SameVersionUpdate=$true; ProfilePreserved=$true; Uninstall=$true; IsolatedHostedRunner=$true } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $areaRoot '../../build/live-studio/installer-test-results.json') -Encoding utf8
    Write-Output 'Installer, tatsächlich installierte App, Wiederholungsupdate und Profilerhalt bei Deinstallation geprüft.'
} finally {
    # Auch ein fehlgeschlagener Test hinterlässt keine laufende eigene Installation.
    if ((Test-Path -LiteralPath (Join-Path $install 'MischWerk Live Studio.exe')) -and $uninstaller -and (Test-Path -LiteralPath $uninstaller)) {
        Invoke-InstallerProcess $uninstaller
    }
}
