#requires -Version 7.0
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$areaRoot=Split-Path -Parent $projectRoot
$workRoot=Join-Path $areaRoot '../../build/live-studio/test-work'
$emulatorCache=Join-Path $areaRoot '../../build/live-studio/test-tools/firebase-emulators'
if (-not $env:JAVA_HOME) {
    # Ohne JAVA_HOME ausschließlich ein isoliert abgelegtes JDK unter build/live-studio/test-tools verwenden
    # (z. B. test-tools/jdk-21/bin/java.exe oder test-tools/jdk/<Version>/bin/java.exe).
    $toolsRoot=Join-Path $areaRoot '../../build/live-studio/test-tools'
    $jdk=Get-ChildItem -LiteralPath $toolsRoot -Directory -Filter '*jdk*' -ErrorAction SilentlyContinue |
        ForEach-Object { $_; Get-ChildItem -LiteralPath $_.FullName -Directory -ErrorAction SilentlyContinue } |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'bin/java.exe') } | Select-Object -First 1
    if ($jdk) { $env:JAVA_HOME=$jdk.FullName }
}
if ($env:JAVA_HOME) { $env:PATH=(Join-Path $env:JAVA_HOME 'bin')+';'+$env:PATH }
$versionOutput=& java -version 2>&1 | Out-String
if ($versionOutput -notmatch 'version "(?:21|2[2-9]|[3-9][0-9])') { throw 'JDK ab Version 21 fehlt.' }
New-Item -ItemType Directory -Path $workRoot,$emulatorCache -Force | Out-Null
$env:FIREBASE_EMULATORS_PATH=$emulatorCache
$allocatedPorts=[Collections.Generic.HashSet[int]]::new()
function Get-TestPort {
  do {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
    $listener.Start()
    try { $candidate=$listener.LocalEndpoint.Port } finally { $listener.Stop() }
  } while (-not $allocatedPorts.Add($candidate))
  $candidate
}
$configuration=[ordered]@{
    firestore=@{rules=(Join-Path $areaRoot '../android-radio/project/firebase/firestore.rules')}
    emulators=@{auth=@{host='127.0.0.1';port=(Get-TestPort)};
        firestore=@{host='127.0.0.1';port=(Get-TestPort);websocketPort=(Get-TestPort)};
        hub=@{host='127.0.0.1';port=(Get-TestPort)};logging=@{host='127.0.0.1';port=(Get-TestPort)};ui=@{enabled=$false}}
}
$configPath=Join-Path $workRoot ('firebase-'+[Guid]::NewGuid().ToString('N')+'.json')
$configuration | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $configPath -Encoding utf8
$firebaseCli=if ($env:FIREBASE_TEST_CLI) { $env:FIREBASE_TEST_CLI } else { (Get-Command firebase.cmd -ErrorAction Stop).Source }
$runRoot=Join-Path $workRoot ('firestore-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $runRoot -Force | Out-Null
$command='node "'+(Join-Path $PSScriptRoot 'test-firestore-rules.js')+'"'
Push-Location $runRoot
try {
    & $firebaseCli emulators:exec --only auth,firestore --project demo-mischwerk --config $configPath $command
    if ($LASTEXITCODE -ne 0) { throw "Firestore-Sicherheitsregeln nicht bestanden (CLI-Exitcode $LASTEXITCODE)." }
} finally { Pop-Location }
