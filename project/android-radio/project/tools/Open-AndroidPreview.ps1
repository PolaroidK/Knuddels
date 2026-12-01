param([switch]$Restart)

$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$taskLogs = Join-Path $taskRoot '../../build/android-radio/android-preview'
New-Item -ItemType Directory -Path $taskLogs -Force | Out-Null
$taskSdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$taskAdb = Join-Path $taskSdk 'platform-tools/adb.exe'
$taskEmulator = Join-Path $taskSdk 'emulator/emulator.exe'
$taskSerial = 'emulator-5580'
$taskAvd = 'Pixel_9_Pro_XL'

function Invoke-PreviewAdb {
    $taskArguments = @($args)
    $taskOutput = & $taskAdb -s $taskSerial @taskArguments
    if ($LASTEXITCODE -ne 0) { throw "ADB-Aufruf fehlgeschlagen: $($taskArguments[0])" }
    return $taskOutput
}

Push-Location $taskRoot
try {
    if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
    $env:PATH = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:PATH
    & ./project/gradlew.bat -p project :android:assembleDebug '-PwishRelay.useFirebaseInDebug=true' '-PpublicRadio.usePreviewData=false' *> (Join-Path $taskLogs 'build.log')
    if ($LASTEXITCODE -ne 0) { throw 'Der aktuelle Debug-Build ist fehlgeschlagen. Es wird keine alte APK als Ersatz installiert.' }
    $taskState = & $taskAdb -s $taskSerial get-state 2>$null
    $taskRunning = $LASTEXITCODE -eq 0 -and $taskState -eq 'device'
    if ($taskRunning) {
        $taskName = Invoke-PreviewAdb emu avd name
        if ($taskName[0] -ne $taskAvd) { throw 'Port 5580 gehört nicht zum vorgesehenen Vorschau-AVD.' }
    }
    if ($Restart -and $taskRunning) {
        Invoke-PreviewAdb shell sync | Out-Null
        Invoke-PreviewAdb shell reboot -p | Out-Null
        for ($taskWait = 0; $taskWait -lt 60; $taskWait++) {
            $taskQemu = Get-CimInstance Win32_Process | Where-Object {
                $_.Name -eq 'qemu-system-x86_64.exe' -and $_.CommandLine -match '-port\s+5580'
            }
            if (-not $taskQemu) { break }
            Start-Sleep -Milliseconds 500
        }
        if ($taskQemu) { throw 'Die bisherige Emulatorinstanz ist noch nicht vollständig beendet.' }
        $taskRunning = $false
    }
    if (-not $taskRunning) {
        # Die Startkonsole bleibt verborgen; das separate Qt-Gerätefenster bleibt sichtbar.
        Start-Process -FilePath $taskEmulator -ArgumentList @('-avd', $taskAvd, '-no-snapshot', '-no-boot-anim', '-memory', '6144', '-port', '5580', '-scale', '0.3') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $taskLogs 'emulator.log') -RedirectStandardError (Join-Path $taskLogs 'emulator-error.log')
    }
    $taskReady = $false
    for ($taskWait = 0; $taskWait -lt 120; $taskWait++) {
        $taskBoot = & $taskAdb -s $taskSerial shell getprop sys.boot_completed 2>$null
        if ($LASTEXITCODE -eq 0 -and "$taskBoot".Trim() -eq '1') { $taskReady = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $taskReady) { throw 'Der Vorschauemulator ist nicht bereit.' }
    # Derselbe stabile Renderer wie im isolierten Aufnahmeweg; vermeidet verlorene Text-Layer im AVD.
    Invoke-PreviewAdb shell setprop debug.hwui.renderer skiagl | Out-Null
    Invoke-PreviewAdb shell setprop debug.hwui.use_partial_updates false | Out-Null
    $taskApk = Join-Path $taskRoot '../../build/android-radio/android/outputs/apk/debug/android-debug.apk'
    Invoke-PreviewAdb install -r $taskApk | Out-Null
    $taskPackagePaths = @(Invoke-PreviewAdb shell pm path de.solvex.radiomischwerk)
    $taskInstalled = $taskPackagePaths[0].Trim().Substring(8)
    $taskInstalledHash = ((Invoke-PreviewAdb shell sha256sum $taskInstalled) -split '\s+')[0]
    $taskBuildHash = (Get-FileHash -LiteralPath $taskApk -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($taskInstalledHash -ne $taskBuildHash) { throw 'Die installierte APK entspricht nicht dem aktuellen Build.' }
    Invoke-PreviewAdb shell sync | Out-Null
    Invoke-PreviewAdb shell input keyevent KEYCODE_WAKEUP | Out-Null
    Invoke-PreviewAdb shell wm dismiss-keyguard | Out-Null
    Invoke-PreviewAdb shell am force-stop de.solvex.radiomischwerk | Out-Null
    Invoke-PreviewAdb shell am start -W -n de.solvex.radiomischwerk/.MainActivity | Out-Null
    [pscustomobject]@{ verified = $true; serial = $taskSerial; apkSha256 = $taskBuildHash; consoleHidden = $true } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskLogs 'installed.json') -Encoding utf8
    Write-Output 'Aktueller Debug-Stand installiert, per SHA-256 bestätigt und im Emulator geöffnet.'
} finally { Pop-Location }
