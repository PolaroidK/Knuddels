param([switch]$CheckOnly, [switch]$LiveTeam, [switch]$LiveCharts, [switch]$Demo)

$ErrorActionPreference = 'Stop'
$previewRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$previewHtml = Join-Path $previewRoot 'project/firebase/hosting/preview/index.html'
$previewUrl = 'http://127.0.0.1:18765/preview/'

function Test-HomepagePreview {
    try {
        $page = Invoke-WebRequest -Uri $previewUrl -UseBasicParsing -TimeoutSec 2
        $styles = Invoke-WebRequest -Uri ($previewUrl + 'team-page.css') -UseBasicParsing -TimeoutSec 2
        return $page.StatusCode -eq 200 -and $page.Headers['X-MischWerk-Preview'] -eq '3' -and $page.Content -ceq [IO.File]::ReadAllText($previewHtml) -and
            $styles.StatusCode -eq 200 -and $styles.Headers['Content-Type'] -like 'text/css*'
    } catch { return $false }
}

try {
    if ($Demo -and ($LiveTeam -or $LiveCharts)) { throw 'Bitte entweder die isolierte Demo oder die Firebase-Vorschau wählen.' }
    if (-not (Test-HomepagePreview)) {
        $nodeCommand = Get-Command node.exe -ErrorAction Stop
        $previewLogs = Join-Path $previewRoot '../../build/android-radio/homepage-preview'
        New-Item -ItemType Directory -Path $previewLogs -Force | Out-Null
        $serverFile = Join-Path $PSScriptRoot 'serve-web.cjs'
        # Ohne sichtbares Konsolenfenster, ausschließlich an Loopback gebunden.
        $server = Start-Process -FilePath $nodeCommand.Source -ArgumentList ('"' + $serverFile + '"') -WorkingDirectory $previewRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $previewLogs 'server-output.log') -RedirectStandardError (Join-Path $previewLogs 'server-error.log')
        $ready = $false
        for ($attempt = 0; $attempt -lt 30; $attempt++) {
            if (Test-HomepagePreview) { $ready = $true; break }
            if ($server.HasExited) { break }
            Start-Sleep -Milliseconds 200
        }
        if (-not $ready) {
            throw 'Die lokale Homepage-Vorschau konnte nicht gestartet werden. Bitte prüfe, ob Port 18765 bereits von einem anderen Programm verwendet wird.'
        }
    }
    $openUrl = $previewUrl
    if (-not $Demo) {
        & node (Join-Path $PSScriptRoot 'configure-live-team-preview.cjs')
        if ($LASTEXITCODE -ne 0) { throw 'Die lokale Firebase-Freigabe konnte nicht vorbereitet werden.' }
        $openUrl = if ($LiveCharts) { $previewUrl + '?firebase=live#hoerercharts' } elseif ($LiveTeam) { $previewUrl + '?firebase=live#team' } else { $previewUrl + '?firebase=live' }
    }
    if ($CheckOnly) { Write-Output $openUrl; exit 0 }

    $chromePaths = @(
        (Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google/Chrome/Application/chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google/Chrome/Application/chrome.exe')
    )
    $chrome = $chromePaths | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $chrome) { throw 'Google Chrome wurde nicht gefunden. Die Vorschau ist unter http://127.0.0.1:18765/preview/ erreichbar.' }
    # Chrome ist die sichtbare, vom Desktop-Symbol angeforderte Vorschau.
    Start-Process -FilePath $chrome -ArgumentList $openUrl
} catch {
    if (-not $CheckOnly) {
        Add-Type -AssemblyName System.Windows.Forms
        [Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Radio MischWerk Homepage-Vorschau', 'OK', 'Error') | Out-Null
    }
    Write-Error $_
    exit 1
}
