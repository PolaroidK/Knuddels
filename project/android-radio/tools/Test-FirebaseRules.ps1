param([string]$JavaHome = 'C:\Program Files\Android\Android Studio\jbr')

$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $JavaHome 'bin/java.exe'))) { throw 'Java 21 oder neuer ist für den Emulator erforderlich; -JavaHome angeben.' }
$previousJavaHome = $env:JAVA_HOME
$previousPath = $env:PATH
try {
    $env:JAVA_HOME = $JavaHome
    $env:PATH = (Join-Path $JavaHome 'bin') + ';' + $env:PATH
    # Derselbe versionierte, plattformübergreifende Prüfweg wie in der CI.
    & node (Join-Path $projectDirectory 'tools/test-firebase-rules.cjs')
    if ($LASTEXITCODE -ne 0) { throw "Firebase-Regeltests fehlgeschlagen: $LASTEXITCODE" }
} finally {
    $env:JAVA_HOME = $previousJavaHome
    $env:PATH = $previousPath
}
