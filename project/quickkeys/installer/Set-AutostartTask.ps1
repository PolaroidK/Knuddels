# Richtet die erhöhte Anmeldeaufgabe für die installierte EXE ein (CustomAction ConfigureAutostart der MSI).
# Läuft als verzögerte Aktion mit Systemrechten unter Windows PowerShell 5.1; das installierende Konto kommt als SID.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$ExecutablePath,
    [Parameter(Mandatory)]
    [ValidatePattern('^S-1-\d+(-\d+)+$')]
    [string]$UserSid,
    [switch]$EnableAutostart
)

$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath $ExecutablePath -ErrorAction Stop).Path
if ([IO.Path]::GetFileName($exe) -ne 'KnuddelsQuickKeys.exe') {
    throw "Keine Knuddels-QuickKeys-EXE: $exe"
}

# Aufgaben- und Run-Wertname ist die Solvex-Kennung; die bis Version 1.0 verwendeten Namen werden übernommen.
$taskName = 'de.solvex.quickkeys'
$legacyTaskNames = @('KnuddelsQuickKeys', 'KnuddelsHotkeys')
# Die Aktion läuft als SYSTEM; der Run-Schlüssel des installierenden Kontos liegt deshalb unter HKEY_USERS.
$runKey = "Registry::HKEY_USERS\$UserSid\Software\Microsoft\Windows\CurrentVersion\Run"
$existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$legacyTasks = @(foreach ($name in $legacyTaskNames) { Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue })
$runEntries = @(foreach ($name in @($taskName) + $legacyTaskNames) { Get-ItemProperty -LiteralPath $runKey -Name $name -ErrorAction SilentlyContinue })
# Eine Aktualisierung darf den vom Nutzer gesetzten Schalter nicht verändern; neu ist der Autostart aus.
$enabled = if ($EnableAutostart) { $true } elseif ($existingTask) {
    [bool]$existingTask.Settings.Enabled
} elseif ($legacyTasks.Count -gt 0) {
    [bool]$legacyTasks[0].Settings.Enabled
} else {
    $runEntries.Count -gt 0
}

$action = New-ScheduledTaskAction -Execute $exe -Argument '--tray' -WorkingDirectory (Split-Path -Parent $exe)
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $UserSid
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $UserSid -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $taskPrincipal -Settings $settings -Description 'Knuddels QuickKeys bei Anmeldung mit Administratorrechten ins Tray starten.' -Force | Out-Null
if ($enabled) {
    Enable-ScheduledTask -TaskName $taskName | Out-Null
} else {
    Disable-ScheduledTask -TaskName $taskName | Out-Null
}
$task = Get-ScheduledTask -TaskName $taskName
if ($task.Principal.RunLevel -ne 'Highest') { throw 'Prüfung der Administratorrechte fehlgeschlagen.' }
# Den bisherigen Start erst nach erfolgreicher Registrierung entfernen.
foreach ($legacyTask in $legacyTasks) {
    Unregister-ScheduledTask -TaskName $legacyTask.TaskName -Confirm:$false
}
foreach ($name in @($taskName) + $legacyTaskNames) {
    Remove-ItemProperty -LiteralPath $runKey -Name $name -ErrorAction SilentlyContinue
}
