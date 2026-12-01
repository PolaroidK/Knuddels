[CmdletBinding()]
param(
    [string]$InstallerPath,
    [string]$PublishDirectory,
    [string]$PreviousInstaller,
    [ValidatePattern('^[0-9a-fA-F]{64}$')][string]$PreviousInstallerSHA256 = 'EC7BD23983C22C7F81D503E7F8CCF3949D651B27278AC79E6FEF8CA968409329',
    [switch]$AllowPreview
)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if (!$InstallerPath) {
    $validated = Join-Path $repositoryRoot '../../build/musikredaktion/validated-installer-path.txt'
    if (!(Test-Path -LiteralPath $validated -PathType Leaf)) { throw 'Kein geprüfter Installer vorhanden. Zuerst Build-Release.ps1 ausführen oder -InstallerPath angeben.' }
    $InstallerPath = (Get-Content -LiteralPath $validated -Raw).Trim()
}
if (!$PublishDirectory) { $PublishDirectory = (Get-Content (Join-Path $repositoryRoot '../../build/musikredaktion/validated-publish-path.txt') -Raw).Trim() }
$InstallerPath = (Resolve-Path -LiteralPath $InstallerPath).Path
$PublishDirectory = (Resolve-Path -LiteralPath $PublishDirectory).Path
$appId = '{9E87C1D6-EEB0-4CC5-BB93-56AC18A4B293}_is1'
$key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$appId"
foreach ($hive in @('HKCU:', 'HKLM:')) {
    if (Test-Path -LiteralPath "$hive\Software\Microsoft\Windows\CurrentVersion\Uninstall\$appId") {
        throw 'Eine bestehende MischWerk-Installation verhindert den isolierten Installer-Test. Einen separaten Windows-Testbenutzer verwenden.'
    }
}
if ($PreviousInstaller) {
    $PreviousInstaller = (Resolve-Path -LiteralPath $PreviousInstaller).Path
    if ((Get-FileHash -LiteralPath $PreviousInstaller).Hash -ne $PreviousInstallerSHA256 -or [Diagnostics.FileVersionInfo]::GetVersionInfo($PreviousInstaller).ProductVersion.Trim() -ne '1.0') {
        throw 'Der Referenz-Installer entspricht nicht dem bestätigten Prüfwert und dem veröffentlichten Installer 1.0.'
    }
}
$root = [IO.Path]::GetFullPath((Join-Path $repositoryRoot ('../../build/musikredaktion/installer-check-' + [Guid]::NewGuid().ToString('N'))))
$install = Join-Path $root 'Programm mit Umlauten ä'
$profile = Join-Path $root 'Isolierte Benutzerdaten'
New-Item -ItemType Directory -Path $profile -Force | Out-Null
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Read-Autostart { (Get-ItemProperty -LiteralPath $runKey -Name 'MischWerk Musikredaktion' -ErrorAction SilentlyContinue).'MischWerk Musikredaktion' }
$autostartBefore = Read-Autostart
$private = Join-Path $env:LOCALAPPDATA 'MischWerk/Musikredaktion'
$privateBefore = @{}
foreach ($name in @('firebase-config.json','session.bin','music-folders.json')) {
    $path = Join-Path $private $name
    $privateBefore[$name] = if (Test-Path -LiteralPath $path) { (Get-FileHash -LiteralPath $path).Hash } else { $null }
}
$stages = [Collections.Generic.List[string]]::new()
$shortcuts = @{}
foreach ($folder in @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('DesktopDirectory'))) {
    $shortcut = Join-Path $folder 'MischWerk Musikredaktion.lnk'
    $backup = Join-Path $root ([Guid]::NewGuid().ToString('N') + '.lnk')
    $present = Test-Path -LiteralPath $shortcut
    if ($present) { Copy-Item -LiteralPath $shortcut -Destination $backup }
    $shortcuts[$shortcut] = @{ Present=$present; Backup=$backup }
}
$settings = Join-Path $profile 'music-folders.json'
@{ MusicFolderPath = (Join-Path $profile 'Musik') } | ConvertTo-Json | Set-Content -LiteralPath $settings -Encoding utf8
$settingsHash = (Get-FileHash -LiteralPath $settings).Hash
$audio = Join-Path $profile 'Eigener Testton.mp3'
Copy-Item -LiteralPath (Join-Path $repositoryRoot 'project/MischWerk.Musikredaktion.Tests/Fixtures/testton.mp3') -Destination $audio
$audioHash = (Get-FileHash -LiteralPath $audio).Hash
function Invoke-CheckedProcess([string]$File, [string[]]$Arguments) {
    $p = Start-Process -FilePath $File -ArgumentList $Arguments -PassThru -WindowStyle Hidden
    $null = $p.Handle
    if (!$p.WaitForExit(240000)) { $p.Kill($true); throw "Zeitüberschreitung: $File" }
    if ($p.ExitCode -ne 0) { throw "Prozess fehlgeschlagen ($($p.ExitCode)): $File" }
}
function Install-Package([string]$File, [string]$Stage, [switch]$CreateShortcuts) {
    $log = Join-Path $root ($Stage + '.log')
    $arguments = @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"`"/DIR=$install`"","`"/LOG=$log`"")
    $arguments += if ($CreateShortcuts) { @('/TASKS="desktopicon"') } else { @('/NOICONS','/TASKS=""') }
    try { Invoke-CheckedProcess $File $arguments }
    catch {
        if (Test-Path -LiteralPath $log) {
            Write-Output "Installer-Diagnose für $Stage (letzte Zeilen):"
            Get-Content -LiteralPath $log -Tail 35 | Write-Output
        }
        throw
    }
    if (!(Test-Path -LiteralPath $key)) { throw 'Die Benutzerinstallation wurde nicht registriert.' }
    $registered = (Get-ItemProperty -LiteralPath $key).InstallLocation
    if ([IO.Path]::GetFullPath($registered).TrimEnd('\') -ne [IO.Path]::GetFullPath($install).TrimEnd('\')) { throw 'Die Installation hat den isolierten Zielpfad verlassen.' }
}
function Check-Installed([string]$Stage, [bool]$ExpectSession) {
    $client = 'Einrichtung/firebase-client.json'
    if (!(Test-Path -LiteralPath (Join-Path $PublishDirectory $client)) -and (Test-Path -LiteralPath (Join-Path $install $client))) {
        throw "Das installierte Vorschaupaket hat eine alte gebündelte Client-Verbindung behalten: $Stage"
    }
    foreach ($file in Get-ChildItem -LiteralPath $PublishDirectory -File -Recurse | Where-Object Extension -ne '.pdb') {
        $relative = [IO.Path]::GetRelativePath($PublishDirectory, $file.FullName)
        $target = Join-Path $install $relative
        if (!(Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { throw "Installierte Datei weicht ab: $relative" }
    }
    $args = @('--installationspruefung',"`"$profile`"")
    if ($AllowPreview) { $args += '--vorschaupaket' }
    Invoke-CheckedProcess (Join-Path $install 'MischWerk.Musikredaktion.exe') $args
    $result = Get-Content (Join-Path $profile 'Installationsergebnis.json') -Raw | ConvertFrom-Json
    if (!$result.Success -or !$result.SelfContained -or $result.SessionRestored -ne $ExpectSession -or (!$AllowPreview -and !$result.DirectLoginConfigured)) {
        throw "Installationsdiagnose fehlgeschlagen: $Stage; Erfolg=$($result.Success), eigene Laufzeit=$($result.SelfContained), Sitzung wiederhergestellt=$($result.SessionRestored), erwartet=$ExpectSession, Client vorhanden=$($result.DirectLoginConfigured)."
    }
    Copy-Item -LiteralPath (Join-Path $profile 'Installationsergebnis.json') -Destination (Join-Path $root ($Stage + '.json'))
    $stages.Add($Stage)
}
function Find-Uninstaller {
    if (!(Test-Path -LiteralPath $key)) { return $null }
    $registration = Get-ItemProperty -LiteralPath $key
    $match = [regex]::Match($registration.UninstallString, '^"([^"]+)"$')
    if (!$match.Success) { throw 'Der registrierte Deinstallationsaufruf ist nicht eindeutig.' }
    $file = [IO.Path]::GetFullPath($match.Groups[1].Value)
    if ([IO.Path]::GetDirectoryName($file) -ne [IO.Path]::GetFullPath($install) -or [IO.Path]::GetFileName($file) -notmatch '^unins[0-9]+\.exe$' -or !(Test-Path -LiteralPath $file)) {
        throw 'Der registrierte Uninstaller gehört nicht zur isolierten Testinstallation.'
    }
    $file
}
function Uninstall-Package([string]$Stage) {
    $uninstaller = Find-Uninstaller
    if (!$uninstaller) { throw 'Die Testinstallation besitzt keinen registrierten Uninstaller.' }
    Invoke-CheckedProcess $uninstaller @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART',"`"/LOG=$(Join-Path $root ($Stage + '.log'))`"")
    # Der Inno-Startprozess kann vor seinem Aufräumprozess enden. Keine neue Installation in dessen Dateien starten.
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    while ((Test-Path -LiteralPath $key) -or @(Get-ChildItem -LiteralPath $install -Filter 'unins*.exe' -ErrorAction SilentlyContinue).Count -gt 0) {
        if ([DateTime]::UtcNow -ge $deadline) { throw 'Der Uninstaller hat seine Aufräumarbeiten nicht abgeschlossen.' }
        Start-Sleep -Milliseconds 100
    }
    if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath (Join-Path $install 'MischWerk.Musikredaktion.exe'))) { throw 'Die Deinstallation hat Programm oder Registrierung zurückgelassen.' }
    if (!(Test-Path -LiteralPath (Join-Path $profile 'Synthetisches-Profil/session.bin'))) { throw 'Die Deinstallation hat Benutzerdaten entfernt.' }
    if ((Get-FileHash -LiteralPath $settings).Hash -ne $settingsHash -or (Get-FileHash -LiteralPath $audio).Hash -ne $audioHash) { throw 'Einstellungen oder synthetische Musik wurden bei der Installation verändert.' }
    $stages.Add($Stage)
}
$testAlias = $null
$mappingCreated = $false
try {
    # Die tiefen Paketpfade bleiben auch im langen frischen Checkout unter
    # MAX_PATH. Das tatsächliche Prüfziel bleibt im eigenen build/-Ordner.
    $used = [Environment]::GetLogicalDrives()
    $letter = 90..68 | ForEach-Object { [string][char]$_ } | Where-Object { ($_ + ':\') -notin $used } | Select-Object -First 1
    if (!$letter) { throw 'Für den isolierten Installer-Test fehlt ein freier temporärer Laufwerksbuchstabe.' }
    $testAlias = $letter + ':'
    & subst.exe $testAlias $root
    if ($LASTEXITCODE -ne 0) { throw 'Der kurze isolierte Installationspfad konnte nicht angelegt werden.' }
    $mappingCreated = $true
    $install = [IO.Path]::Combine($testAlias + '\', 'Programm mit Umlauten ä')
    Install-Package $InstallerPath 'Erstinstallation'
    Check-Installed 'Erststart' $false
    Uninstall-Package 'Erste-Deinstallation'
    if ($PreviousInstaller) { Install-Package $PreviousInstaller 'Alter-Starter' }
    Install-Package $InstallerPath 'Aktualisierung'
    Check-Installed 'Start-nach-Aktualisierung' $true
    Install-Package $InstallerPath 'Wiederholte-Aktualisierung' -CreateShortcuts
    Check-Installed 'Start-nach-Wiederholung' $true
    $shell = New-Object -ComObject WScript.Shell
    foreach ($shortcut in $shortcuts.Keys) {
        if (!(Test-Path -LiteralPath $shortcut)) { throw 'Eine ausdrücklich angeforderte Programmverknüpfung fehlt.' }
        $link = $shell.CreateShortcut($shortcut)
        if ($link.TargetPath -ne (Join-Path $install 'MischWerk.Musikredaktion.exe') -or $link.IconLocation -ne ((Join-Path $install 'MischWerk-Musikredaktion.ico') + ',0')) {
            throw 'Die Programmverknüpfung verwendet nicht die installierte EXE und das eigene aktuelle Symbol.'
        }
    }
    Uninstall-Package 'Abschließende-Deinstallation'
    foreach ($name in $privateBefore.Keys) {
        $path = Join-Path $private $name
        $after = if (Test-Path -LiteralPath $path) { (Get-FileHash -LiteralPath $path).Hash } else { $null }
        if ($after -ne $privateBefore[$name]) { throw 'Persönliche Einstellungen wurden verändert.' }
    }
    if ((Read-Autostart) -cne $autostartBefore) { throw 'Der bestehende Autostarteintrag wurde verändert.' }
}
finally {
    try {
    # Nur die von diesem Lauf angelegte Installation darf entfernt werden.
    if (Test-Path -LiteralPath $key) {
        $registered = (Get-ItemProperty -LiteralPath $key).InstallLocation
        if ($registered -and [IO.Path]::GetFullPath($registered).TrimEnd('\') -eq [IO.Path]::GetFullPath($install).TrimEnd('\')) {
            $cleanup = Find-Uninstaller
            if ($cleanup) { Invoke-CheckedProcess $cleanup @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') }
        }
    }
    foreach ($shortcut in $shortcuts.Keys) {
        $state = $shortcuts[$shortcut]
        if ($state.Present) { Copy-Item -LiteralPath $state.Backup -Destination $shortcut -Force }
        elseif (Test-Path -LiteralPath $shortcut) {
            $shell = New-Object -ComObject WScript.Shell
            $target = $shell.CreateShortcut($shortcut).TargetPath
            if ($target -eq (Join-Path $install 'MischWerk.Musikredaktion.exe')) { Remove-Item -LiteralPath $shortcut }
            else { throw 'Eine zwischenzeitlich fremd geänderte Verknüpfung bleibt erhalten.' }
        }
    }
    }
    finally {
        if ($mappingCreated) {
            if (Test-Path -LiteralPath $key) { throw 'Die isolierte Testinstallation ist noch registriert; ihre temporäre Zuordnung bleibt zur geordneten Bereinigung bestehen.' }
            $mapping = @(& subst.exe | Where-Object { $_.StartsWith($testAlias + '\:', [StringComparison]::OrdinalIgnoreCase) })
            if ($mapping.Count -ne 1 -or ($mapping[0] -split '=>', 2)[1].Trim() -ine $root) { throw 'Die temporäre Testzuordnung wurde verändert und bleibt zur Sicherheit bestehen.' }
            & subst.exe $testAlias /D
            if ($LASTEXITCODE -ne 0) { throw 'Die temporäre Testzuordnung konnte nicht freigegeben werden.' }
        }
    }
}
foreach ($shortcut in $shortcuts.Keys) {
    $state = $shortcuts[$shortcut]
    if ($state.Present) {
        if (!(Test-Path -LiteralPath $shortcut) -or (Get-FileHash -LiteralPath $shortcut).Hash -ne (Get-FileHash -LiteralPath $state.Backup).Hash) { throw 'Eine ursprüngliche Verknüpfung wurde nicht erhalten.' }
    } elseif (Test-Path -LiteralPath $shortcut) { throw 'Eine zusätzliche Verknüpfung blieb nach der Testbereinigung zurück.' }
}
[ordered]@{ Success=$true; InstallerSHA256=(Get-FileHash -LiteralPath $InstallerPath).Hash; PreviousStarterTested=[bool]$PreviousInstaller; Stages=@($stages.ToArray()); PersonalDataUnchanged=$true; ShortcutsRestored=$true; IsolatedDirectory=$true; VirtualMachine=$false } |
    ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $root 'Ergebnis.json') -Encoding utf8
$root | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/musikredaktion/validated-installer-check-path.txt') -Encoding utf8
Write-Output "Installer: Erststart, Aktualisierung, Wiederholung und Deinstallation bestanden. Nachweise: $root"
