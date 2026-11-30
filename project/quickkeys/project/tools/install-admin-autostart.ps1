# Registriert den erhöhten Anmelde-Autostart für eine installierte EXE.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$ExecutablePath,
    [switch]$EnableAutostart
)

$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Die Einrichtung benötigt einmalig Administratorrechte.'
}
$exe = (Resolve-Path -LiteralPath $ExecutablePath -ErrorAction Stop).Path
if ([IO.Path]::GetFileName($exe) -ne 'KnuddelsQuickKeys.exe') {
    throw "Keine Knuddels-QuickKeys-EXE: $exe"
}

$taskName = 'KnuddelsQuickKeys'
$legacyTaskName = 'KnuddelsHotkeys'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$legacyTask = Get-ScheduledTask -TaskName $legacyTaskName -ErrorAction SilentlyContinue
$existingEntry = Get-ItemProperty -LiteralPath $runKey -Name $taskName -ErrorAction SilentlyContinue
$legacyEntry = Get-ItemProperty -LiteralPath $runKey -Name $legacyTaskName -ErrorAction SilentlyContinue
# Eine Aktualisierung darf den vom Nutzer gesetzten Schalter nicht verändern.
$enabled = if ($EnableAutostart) { $true } elseif ($existingTask) {
    [bool]$existingTask.Settings.Enabled
} elseif ($legacyTask) {
    [bool]$legacyTask.Settings.Enabled
} else {
    $null -ne $existingEntry -or $null -ne $legacyEntry
}

$action = New-ScheduledTaskAction -Execute $exe -Argument '--tray' -WorkingDirectory (Split-Path -Parent $exe)
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity.User.Value
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $identity.User.Value -LogonType Interactive -RunLevel Highest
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
if ($legacyTask) {
    Unregister-ScheduledTask -TaskName $legacyTaskName -Confirm:$false
}
Remove-ItemProperty -LiteralPath $runKey -Name $taskName -ErrorAction SilentlyContinue
Remove-ItemProperty -LiteralPath $runKey -Name $legacyTaskName -ErrorAction SilentlyContinue
