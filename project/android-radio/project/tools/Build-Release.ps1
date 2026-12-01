#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$ExportDirectory = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Releases\Android\Radio MischWerk'),
    [switch]$SkipReleaseExport
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$areaRoot = Split-Path -Parent $projectRoot
$expectedCertificate = '3b4a029b8aec50d3a35e12c80a85f7672d14c82edda374f4f72a7af9d53b2907'
Push-Location $areaRoot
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
    $artifacts = @()
    foreach ($variant in @(@{ Module='android'; Folder='App'; Suffix='APP'; Minimum=31 }, @{ Module='wear'; Folder='Watch'; Suffix='WATCH'; Minimum=30 })) {
        $name = "Radio MischWerk_${versionName}_$($variant.Suffix).apk"
        $path = Join-Path $areaRoot "..\..\build\android-radio\dist\$($variant.Module)\$name"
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
        $artifacts += [ordered]@{
            module=$variant.Module; localPath="../../build/android-radio/dist/$($variant.Module)/$name"
            githubAsset="Radio-MischWerk_${versionName}_$($variant.Suffix).apk"
            exportSubdirectory=$variant.Folder; minSdk=$variant.Minimum
            applicationId='de.solvex.radiomischwerk'; versionName=$versionName; versionCode=$versionCode
            signerSha256=$expectedCertificate
            sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
            bytes=(Get-Item -LiteralPath $path).Length
        }
    }

    if (-not $SkipReleaseExport) {
        foreach ($artifact in $artifacts) {
            $source = Join-Path $areaRoot $artifact.localPath
            $destinationDirectory = Join-Path $ExportDirectory $artifact.exportSubdirectory
            New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
            $destination = Join-Path $destinationDirectory (Split-Path -Leaf $source)
            $temporary = $destination + '.tmp'
            try {
                Copy-Item -LiteralPath $source -Destination $temporary -Force
                if ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash.ToLowerInvariant() -ne $artifact.sha256) { throw 'Export-Prüfsumme stimmt nicht.' }
                Move-Item -LiteralPath $temporary -Destination $destination -Force
            }
            finally {
                if (Test-Path -LiteralPath $temporary) {
                    Add-Type -AssemblyName Microsoft.VisualBasic
                    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($temporary, 'OnlyErrorDialogs', 'SendToRecycleBin')
                }
            }
        }
    }
    Write-Host "Radio MischWerk $versionName / Build ${versionCode}: beide Release-Signaturen, APK-Metadaten, Store-Inhalte, R8-Nachweise und Prüfsummen bestätigt."
}
finally { Pop-Location }
