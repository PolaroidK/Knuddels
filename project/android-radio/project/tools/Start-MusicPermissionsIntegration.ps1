[CmdletBinding()]
param(
    [string]$JavaHome = 'C:\Program Files\Android\Android Studio\jbr',
    [string]$ImportDirectory,
    [switch]$FingerprintFixture
)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$work = Join-Path $repositoryRoot '../../build/android-radio/music-permissions-integration'
if (!(Test-Path -LiteralPath (Join-Path $JavaHome 'bin/java.exe'))) { throw 'Das für die Emulatoren benötigte JDK fehlt.' }
foreach ($port in @(18481,19499,19599,15501)) {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$port)
    try { $listener.Start() } finally { $listener.Stop() }
}
New-Item -ItemType Directory -Path $work -Force | Out-Null
if ($FingerprintFixture) {
    # Ausschließlich synthetische Emulatorwerte; echte Schlüssel bleiben im Secret Manager.
    $fixtureFiles = @{
        '.secret.local'='ACOUSTID_APPLICATION_KEY=synthetic-application-token'
        '.env.local'='MUSIC_FINGERPRINT_FIXTURE_URL=http://127.0.0.1:19699/lookup'
    }
    foreach ($name in $fixtureFiles.Keys) {
        $target = Join-Path $repositoryRoot ('project/firebase/functions-desktop/' + $name)
        if (Test-Path -LiteralPath $target) {
            if ((Get-Content -LiteralPath $target -Raw).Trim() -ne $fixtureFiles[$name]) { throw 'Eine andere vorhandene lokale Konfiguration bleibt unverändert; eigenen Demo-Prüfstand verwenden.' }
        } else { Set-Content -LiteralPath $target -Value $fixtureFiles[$name] -Encoding utf8 }
    }
}
$config = [ordered]@{
    functions = @(@{source=([IO.Path]::GetRelativePath($work,(Join-Path $repositoryRoot 'project/firebase/functions-desktop')).Replace('\','/'));codebase='desktop-admin'})
    firestore = @{rules=(Join-Path $repositoryRoot 'project/firebase/firestore.rules')}
    storage = @{rules=(Join-Path $repositoryRoot 'project/firebase/storage.rules')}
    emulators = @{
        auth=@{host='127.0.0.1';port=19499}
        firestore=@{host='127.0.0.1';port=18481;websocketPort=19151}
        storage=@{host='127.0.0.1';port=19599}
        functions=@{host='127.0.0.1';port=15501}
        ui=@{enabled=$false};singleProjectMode=$true
    }
}
$configPath = Join-Path $work 'firebase.json'
$config | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $configPath -Encoding utf8
$previousJava = $env:JAVA_HOME; $previousPath = $env:PATH
$previousCloud = $env:CLOUDSDK_CONFIG; $previousCredentials = $env:GOOGLE_APPLICATION_CREDENTIALS; $previousMetadata = $env:GCE_METADATA_HOST
$previousTemp = $env:TEMP; $previousTmp = $env:TMP; $previousTmpDir = $env:TMPDIR; $previousAppData = $env:APPDATA
try {
    $env:JAVA_HOME=$JavaHome; $env:PATH=(Join-Path $JavaHome 'bin')+';'+$previousPath
    $env:CLOUDSDK_CONFIG=Join-Path $work 'no-cloud-credentials'
    New-Item -ItemType Directory -Path $env:CLOUDSDK_CONFIG -Force | Out-Null
    $env:GOOGLE_APPLICATION_CREDENTIALS=$null; $env:GCE_METADATA_HOST='127.0.0.1:9'
    # Storage verwendet einen pro Betriebssystem-Tempordner gemeinsamen Blobpfad.
    # Getrennte Ports verhindern dessen Löschung durch einen zweiten Emulator nicht.
    $env:TEMP=Join-Path $work 'temp'; $env:TMP=$env:TEMP; $env:TMPDIR=$env:TEMP
    $env:APPDATA=Join-Path $work 'appdata'
    New-Item -ItemType Directory -Path $env:TEMP,$env:APPDATA -Force | Out-Null
    $arguments = @('emulators:start','--only','auth,firestore,storage,functions','--project','demo-mischwerk-music-integration','--config',$configPath,'--non-interactive')
    if ($ImportDirectory) {
        $resolvedImport = (Resolve-Path -LiteralPath $ImportDirectory).Path
        if (!(Test-Path -LiteralPath (Join-Path $resolvedImport 'firebase-export-metadata.json'))) { throw 'Der Emulator-Import besitzt keine Exportmetadaten.' }
        $arguments += @('--import',$resolvedImport)
    }
    Push-Location $work
    try {
        & node (Join-Path $PSScriptRoot 'node_modules/firebase-tools/lib/bin/firebase.js') @arguments
        if ($LASTEXITCODE -ne 0) { throw 'Der isolierte Integrations-Emulator wurde nicht fehlerfrei beendet.' }
    } finally { Pop-Location }
} finally {
    $env:JAVA_HOME=$previousJava; $env:PATH=$previousPath
    $env:CLOUDSDK_CONFIG=$previousCloud; $env:GOOGLE_APPLICATION_CREDENTIALS=$previousCredentials; $env:GCE_METADATA_HOST=$previousMetadata
    $env:TEMP=$previousTemp; $env:TMP=$previousTmp; $env:TMPDIR=$previousTmpDir; $env:APPDATA=$previousAppData
}
