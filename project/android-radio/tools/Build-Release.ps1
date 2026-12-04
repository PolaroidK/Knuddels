#requires -Version 5.1
[CmdletBinding()]
param()

# Baut und prüft beide signierten APKs unter build/android-radio/dist/. Die Ablage unter
# <Dokumente>\Releases übernimmt ausschließlich Brieftaube aus dem veröffentlichten GitHub-Release.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$expectedCertificate = '3b4a029b8aec50d3a35e12c80a85f7672d14c82edda374f4f72a7af9d53b2907'
Push-Location $projectRoot
try {
    & (Join-Path $projectRoot 'gradlew.bat') -p $projectRoot :core:model:test testDebugUnitTest lintDebug lintRelease verifyModuleDependencies packageAndroidRelease packageWearRelease --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Tests, Lint oder signierter Build fehlgeschlagen.' }

    $properties = Get-Content -LiteralPath (Join-Path $projectRoot 'gradle.properties')
    $versionName = ($properties | Where-Object { $_ -match '^release.versionName=' }) -replace '^release.versionName=', ''
    $versionCode = [int](($properties | Where-Object { $_ -match '^release.versionCode=' }) -replace '^release.versionCode=', '')
    if ([string]::IsNullOrWhiteSpace($versionName) -or $versionCode -lt 1) { throw 'Ungültige Release-Version.' }
    $sdk = $env:ANDROID_HOME
    if ([string]::IsNullOrWhiteSpace($sdk)) { $sdk = $env:ANDROID_SDK_ROOT }
    if ([string]::IsNullOrWhiteSpace($sdk)) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    $tools = Join-Path $sdk 'build-tools\36.0.0'
    foreach ($variant in @(@{ Module='android'; Suffix='APP'; Minimum=31 }, @{ Module='wear'; Suffix='WATCH'; Minimum=30 })) {
        $name = "Radio MischWerk_${versionName}_$($variant.Suffix).apk"
        $path = Join-Path $projectRoot "..\..\build\android-radio\dist\$($variant.Module)\$name"
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Release-Datei fehlt: $path" }
        $certificate = & (Join-Path $tools 'apksigner.bat') verify --verbose --print-certs $path
        if ($LASTEXITCODE -ne 0) { throw "Ungültige APK-Signatur: $name" }
        $fingerprint = @($certificate | Select-String -Pattern 'Signer #1 certificate SHA-256 digest: ([0-9a-fA-F]+)')
        if ($fingerprint.Count -ne 1 -or $fingerprint[0].Matches[0].Groups[1].Value.ToLowerInvariant() -ne $expectedCertificate) {
            throw "Die APK verwendet nicht das vorgesehene Solvex-Release-Zertifikat: $name"
        }
        $badging = (& (Join-Path $tools 'aapt2.exe') dump badging $path) -join "`n"
        if ($LASTEXITCODE -ne 0) { throw "APK-Metadaten nicht lesbar: $name" }
        $metadataPattern = "package: name='de.solvex.radiomischwerk' versionCode='$versionCode' versionName='$([regex]::Escape($versionName))'"
        if ($badging -notmatch $metadataPattern -or $badging -notmatch "(?m)^(?:minSdkVersion|sdkVersion):'$($variant.Minimum)'\r?$" -or $badging -match 'application-debuggable') {
            throw "Paket-, Versions- oder Gerätemetadaten stimmen nicht: $name"
        }
        & python (Join-Path $PSScriptRoot 'verify_store_apk.py') --module $variant.Module $path
        if ($LASTEXITCODE -ne 0) { throw "Die Store-Inhalte der APK sind unvollständig: $name" }
        & python (Join-Path $PSScriptRoot 'verify_r8_apk.py') --module $variant.Module $path
        if ($LASTEXITCODE -ne 0) { throw "Der R8-/Ressourcenoptimierungsnachweis fehlt: $name" }
    }

    Write-Host "Radio MischWerk $versionName / Build ${versionCode}: beide Release-Signaturen, APK-Metadaten, Store-Inhalte und R8-Nachweise bestätigt."
}
finally { Pop-Location }
