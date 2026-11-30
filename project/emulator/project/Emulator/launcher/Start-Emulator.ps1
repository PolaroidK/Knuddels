<#+
.SYNOPSIS
    Zeigt die installierten Knuddels UserApps an und startet den Emulator.
#>

$emulatorRoot = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot 'Run-Emulator.ps1'
$registryPath = Join-Path $emulatorRoot 'emulator.apps.json'

function Test-TcpPortAvailable([int]$Port) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try {
        $listener.Start()
        return $true
    }
    catch { return $false }
    finally {
        $listener.Stop()
    }
}

function Get-AppPort([int]$PreferredPort) {
    for ($port = $PreferredPort; $port -lt ($PreferredPort + 100); $port++) {
        if (Test-TcpPortAvailable $port) {
            if ($port -ne $PreferredPort) {
                Write-Host "Port $PreferredPort ist belegt; verwende stattdessen Port $port." -ForegroundColor Yellow
            }
            return $port
        }
    }
    throw "Kein freier Port im Bereich $PreferredPort bis $($PreferredPort + 99) gefunden."
}

if (-not (Test-Path -LiteralPath $runner)) {
    throw "Der Emulator-Starter ist unvollstaendig: $runner fehlt."
}
if (-not (Test-Path -LiteralPath $registryPath)) {
    throw "Die App-Registry fehlt: $registryPath"
}

$apps = @((Get-Content -Raw -LiteralPath $registryPath | ConvertFrom-Json).apps)
if ($apps.Count -eq 0) { throw 'Die App-Registry enthält keine Apps.' }

Clear-Host
Write-Host 'K-UserAppEmulator' -ForegroundColor Cyan
Write-Host ''
for ($index = 0; $index -lt $apps.Count; $index++) {
    $app = $apps[$index]
    $appPath = Join-Path $emulatorRoot $app.path
    $suffix = if (Test-Path -LiteralPath $appPath) { '' } else { ' (Ordner fehlt)' }
    Write-Host ('  {0}) {1}{2}' -f ($index + 1), $app.name, $suffix)
}
Write-Host ''

do {
    $choice = Read-Host "Welche App moechtest du starten? (1-$($apps.Count))"
    $choiceNumber = 0
    [void][int]::TryParse($choice, [ref]$choiceNumber)
    $selectedApp = if ($choiceNumber -ge 1 -and $choiceNumber -le $apps.Count) { $apps[$choiceNumber - 1] } else { $null }
    if (-not $selectedApp) {
        Write-Host "Bitte eine Zahl von 1 bis $($apps.Count) eingeben." -ForegroundColor Yellow
    }
} while (-not $selectedApp)

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host 'Node.js wurde nicht gefunden. Bitte Node.js installieren und den Starter erneut ausfuehren.' -ForegroundColor Red
    Read-Host 'Zum Schliessen Eingabetaste druecken'
    exit 1
}

if (-not (Test-Path -LiteralPath (Join-Path $emulatorRoot 'node_modules\express'))) {
    Write-Host 'Die Emulator-Abhaengigkeiten fehlen. Fuehre jetzt npm install aus...' -ForegroundColor Yellow
    & npm.cmd install --prefix $emulatorRoot
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'npm install ist fehlgeschlagen.' -ForegroundColor Red
        Read-Host 'Zum Schliessen Eingabetaste druecken'
        exit $LASTEXITCODE
    }
}

$port = Get-AppPort ([int]$selectedApp.port)
$emulatorUrl = "http://localhost:$port"

Write-Host "Starte $($selectedApp.name) auf Port $port in einem eigenen Fenster..." -ForegroundColor Green
Start-Process -FilePath powershell.exe -ArgumentList @(
    '-NoExit',
    '-ExecutionPolicy', 'Bypass',
    '-File', $runner,
    '-App', $selectedApp.alias,
    '-Port', $port
)

Write-Host "Der Emulator laeuft unter $emulatorUrl." -ForegroundColor Green
Read-Host 'Dieses Starterfenster kann jetzt geschlossen werden'
