param(
    [string]$App = 'hall-of-games',

    [ValidateRange(1, 65535)]
    [int]$Port = 0
)

$emulatorRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $emulatorRoot
$registry = Get-Content -Raw -LiteralPath (Join-Path $emulatorRoot 'emulator.apps.json') | ConvertFrom-Json
$appEntry = @($registry.apps | Where-Object { $_.alias -eq $App -or $_.aliases -contains $App }) | Select-Object -First 1
if (-not $appEntry) { throw "Unbekannte App: $App" }

function Test-TcpPortAvailable([int]$Candidate) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Candidate)
    try { $listener.Start(); return $true } catch { return $false } finally { $listener.Stop() }
}

if ($Port -eq 0) {
    $Port = [int]$appEntry.port
    for ($candidate = $Port; $candidate -lt ($Port + 100); $candidate++) {
        if (Test-TcpPortAvailable $candidate) {
            if ($candidate -ne $Port) { Write-Host "Port $Port ist belegt; verwende stattdessen Port $candidate." -ForegroundColor Yellow }
            $Port = $candidate
            break
        }
    }
}

Write-Host "K-UserAppEmulator - $App (Port $Port)" -ForegroundColor Cyan
Write-Host 'Beenden: Strg+C' -ForegroundColor DarkGray
$env:PORT = $Port
$env:EMULATOR_NO_BROWSER = '1'
& node server.js $appEntry.alias
