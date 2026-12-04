[CmdletBinding()]
param([Parameter(Mandatory)][string]$PublishDirectory, [switch]$AllowPreview)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$publishRoot = (Resolve-Path -LiteralPath $PublishDirectory).Path
$required = @(
    'MischWerk.Musikredaktion.exe', 'MischWerk.Musikredaktion.dll', 'MischWerk-Musikredaktion.ico',
    'Aufbereitung.dll', 'Genre/discogs-genres.bin', 'Aufbereitung.Audio.dll', 'TagLibSharp.dll', 'NLayer.dll', 'AcoustID.dll',
    'Microsoft.Data.Sqlite.dll', 'SQLitePCLRaw.core.dll', 'e_sqlite3.dll', 'Lizenzen/Microsoft-Data-Sqlite-MIT.txt',
    'MischWerk.MusikDownload.dll', 'Download/Werkzeuge/yt-dlp.exe', 'Download/Werkzeuge/deno.exe',
    'Download/Werkzeuge/ffmpeg.exe', 'Download/Werkzeuge/ffprobe.exe', 'Download/Werkzeuge/tools-manifest.json',
    'Lizenzen/MusikDownload/LICENSE-Tonspur.txt', 'Lizenzen/MusikDownload/yt-dlp-LICENSE.txt',
    'Lizenzen/MusikDownload/yt-dlp-THIRD_PARTY_LICENSES.txt', 'Lizenzen/MusikDownload/deno-LICENSE.txt',
    'Lizenzen/MusikDownload/GPL-3.0.txt', 'Lizenzen/MusikDownload/Download-Build.txt',
    'MischWerk.MusikSchnitt.dll', 'Microsoft.ML.OnnxRuntime.dll', 'Whisper.net.dll',
    'onnxruntime.dll', 'runtimes/win-x64/whisper.dll',
    'Schnitt/Modelle/ffmpeg.exe', 'Schnitt/Modelle/yamnet.onnx',
    'Schnitt/Modelle/yamnet_class_map.csv', 'Schnitt/Modelle/ggml-base.bin',
    'Ramp/python.exe', 'Ramp/python314.dll', 'Ramp/python314.zip', 'Ramp/python314._pth',
    'Ramp/SeparateVocals.py', 'Ramp/runtime-files.json', 'Ramp/runtime-manifest.json', 'Ramp/LICENSE.txt',
    'Ramp/Modelle/955717e8-8726e21a.th', 'Ramp/Lizenzen/Demucs-MIT.txt',
    'Lizenzen/MusikSchnitt/FFmpeg-GPL-3.txt', 'Lizenzen/MusikSchnitt/FFmpeg-Build.txt',
    'Lizenzen/MusikSchnitt/YAMNet-LICENSE.txt', 'Lizenzen/MusikSchnitt/Whisper-LICENSE.txt',
    'Lizenzen/MusikSchnitt/Whisper-net-LICENSE.txt', 'Lizenzen/MusikSchnitt/ONNXRuntime-LICENSE.txt',
    'coreclr.dll', 'hostfxr.dll', 'PresentationFramework.dll',
    'Lizenzen/LGPL-2.1.txt', 'Lizenzen/THIRD-PARTY-NOTICES.md',
    'Lizenzen/COPYING.AcoustID.txt', 'Lizenzen/COPYING.Audio.txt', 'Lizenzen/LICENSE.NLayer.txt',
    'Lizenzen/DOTNET-RUNTIME-LICENSE.txt', 'Lizenzen/DOTNET-THIRD-PARTY-NOTICES.txt', 'Lizenzen/WINDOWSDESKTOP-RUNTIME-LICENSE.txt',
    'Lizenzen/UNICODE-LICENSE.txt', 'Lizenzen/Drittanbieter.txt',
    'Lizenzen/Quellen/TagLibSharp-2.3.0.0-Source.zip',
    'Lizenzen/Quellen/AcoustID-Quellcode.zip', 'Lizenzen/Quellen/Audio-Quellcode.zip',
    'Einrichtung/firebase-config.example.json'
)
foreach ($relative in $required) {
    $path = Join-Path $publishRoot $relative
    if (!(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path).Length -eq 0) {
        throw "Erforderliche Paketdatei fehlt oder ist leer: $relative"
    }
}
# Lizenzkopien im Paket: licenses/ ist die einzige Quelle; jede Kopie muss byte-gleich sein.
$licenseRoot = Join-Path $PSScriptRoot '../licenses'
$licenseTargets = @(
    @{ Source = $licenseRoot; Target = 'Lizenzen'; Filter = '*.txt' },
    @{ Source = (Join-Path $licenseRoot 'MusikDownload'); Target = 'Lizenzen/MusikDownload'; Filter = '*' },
    @{ Source = (Join-Path $licenseRoot 'MusikSchnitt'); Target = 'Lizenzen/MusikSchnitt'; Filter = '*' },
    @{ Source = (Join-Path $licenseRoot 'Ramp'); Target = 'Ramp/Lizenzen'; Filter = '*' }
)
foreach ($entry in $licenseTargets) {
    foreach ($source in Get-ChildItem -LiteralPath $entry.Source -File -Filter $entry.Filter) {
        if ($source.Name -eq 'COPYING.TagLibSharp.txt') { continue }
        $copy = Join-Path $publishRoot "$($entry.Target)/$($source.Name)"
        if (!(Test-Path -LiteralPath $copy -PathType Leaf) -or (Get-FileHash -LiteralPath $copy).Hash -ne (Get-FileHash -LiteralPath $source.FullName).Hash) {
            throw "Lizenzkopie fehlt oder weicht von licenses/ ab: $($entry.Target)/$($source.Name)"
        }
    }
}
$iconSource = Join-Path $PSScriptRoot '../src/MischWerk.Musikredaktion/Assets/MischWerk-Freigestellt.ico'
if ((Get-FileHash -LiteralPath (Join-Path $publishRoot 'MischWerk-Musikredaktion.ico')).Hash -ne (Get-FileHash -LiteralPath $iconSource).Hash) {
    throw 'Das ausdrücklich verwendete Verknüpfungssymbol weicht vom freigegebenen Windows-Symbol ab.'
}
$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../src/MusikSchnitt/assets-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($asset in $manifest) {
    if ((Get-FileHash -LiteralPath (Join-Path $publishRoot "Schnitt/Modelle/$($asset.name)") -Algorithm SHA256).Hash -ne $asset.sha256) {
        throw "Schnittmodell oder Audiowerkzeug stimmt nicht mit dem festgelegten Stand überein: $($asset.name)"
    }
}
$downloadManifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../src/MusikDownload/tools-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($file in $downloadManifest.files.PSObject.Properties) {
    $binary = Join-Path $publishRoot ("Download/Werkzeuge/" + $file.Name)
    if (!(Test-Path -LiteralPath $binary) -or (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash -ne $file.Value) {
        throw "Download-Werkzeug fehlt oder stimmt nicht mit dem Bezugsmanifest überein: $($file.Name)"
    }
}
$genreManifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../src/Aufbereitung.Core/discogs-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ((Get-FileHash -LiteralPath (Join-Path $publishRoot 'Genre/discogs-genres.bin') -Algorithm SHA256).Hash -ne $genreManifest.index_sha256) {
    throw 'Der Discogs-Auszug stimmt nicht mit dem festgelegten Stand überein.'
}
$runtimeRoot = Join-Path $publishRoot 'Ramp'
$runtimeInventory = Get-Content -LiteralPath (Join-Path $runtimeRoot 'runtime-files.json') -Raw | ConvertFrom-Json
if ($runtimeInventory.schema -ne 2 -or @($runtimeInventory.files).Count -lt 100) { throw 'Das Ramp-Dateiinventar fehlt oder ist ungültig.' }
$expectedRuntime = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$null = $expectedRuntime.Add('runtime-files.json')
foreach ($entry in $runtimeInventory.files) {
    $file = [IO.Path]::GetFullPath((Join-Path $runtimeRoot $entry.path))
    if ([IO.Path]::IsPathRooted($entry.path) -or !$file.StartsWith($runtimeRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or !$expectedRuntime.Add($entry.path.Replace('\', '/'))) { throw 'Ungültiger oder doppelter Ramp-Paketpfad.' }
    if (![IO.File]::Exists($file)) { throw "Ramp-Datei fehlt: $($entry.path)" }
    $runtimeStream = [IO.File]::OpenRead($file)
    try {
        if ($runtimeStream.Length -ne $entry.size -or [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($runtimeStream)) -ne $entry.sha256) { throw "Ramp-Datei wurde verändert: $($entry.path)" }
    } finally { $runtimeStream.Dispose() }
}
foreach ($file in Get-ChildItem -LiteralPath $runtimeRoot -File -Recurse) {
    if (!$expectedRuntime.Contains([IO.Path]::GetRelativePath($runtimeRoot, $file.FullName).Replace('\', '/'))) { throw 'Nicht deklarierte Datei in der Ramp-Runtime.' }
}
$unexpected = @(Get-ChildItem -LiteralPath $publishRoot -File -Recurse | Where-Object {
    $_.Name -match '(^firebase-config\.json$|^session\.bin$|^appsettings\.local\.json$|Prüfprotokoll|^testton\.mp3$|^schnitt-sprache\.wav$|\.credentials$|\.user$)' -or
    (!$_.FullName.StartsWith($runtimeRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -and $_.Name -match 'Tests')
})
if ($unexpected.Count -gt 0) { throw "Unerwartete private Dateien oder Prüfdateien im Paket: $($unexpected.Name -join ', ')" }
$clientPath = Join-Path $publishRoot 'Einrichtung/firebase-client.json'
if (!$AllowPreview -and !(Test-Path -LiteralPath $clientPath)) {
    throw 'Auslieferung abgebrochen: Die Client-Verbindung für die direkte Anmeldung fehlt im Paket.'
}
$preparedClient = Join-Path $PSScriptRoot '../../../build/musikredaktion/firebase-client.json'
if ((Test-Path -LiteralPath $preparedClient) -and !(Test-Path -LiteralPath $clientPath)) {
    throw 'Die vorbereitete Client-Verbindung für die direkte Anmeldung fehlt im Paket.'
}
if (Test-Path -LiteralPath $clientPath) {
    $client = Get-Content -LiteralPath $clientPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $allowed = @('ApiKey', 'ProjectId', 'DatabaseId', 'StorageBucket')
    if (@($client.PSObject.Properties.Name | Where-Object { $_ -notin $allowed }).Count -gt 0 -or
        [string]::IsNullOrWhiteSpace($client.ApiKey) -or [string]::IsNullOrWhiteSpace($client.StorageBucket) -or $client.ProjectId -ne 'radio-mischwerk' -or $client.DatabaseId -ne '(default)') {
        throw 'Die mitgelieferte Client-Verbindung enthält unerlaubte oder unvollständige Angaben.'
    }
    Write-Output 'Direkte Anmeldung vorbereitet; Paket enthält ausschließlich Client-Verbindungsdaten.'
}
$productVersion = "$(([xml](Get-Content -LiteralPath (Join-Path $repositoryRoot 'Directory.Build.props') -Raw)).Project.PropertyGroup.Version)".Trim()
$version = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $publishRoot 'MischWerk.Musikredaktion.exe')).FileVersion
if ($version -ne "$productVersion.0.0") { throw "Die App-Version passt nicht zur Produktversion $productVersion`: $version" }
$taglibSourceHash = (Get-FileHash -LiteralPath (Join-Path $publishRoot 'Lizenzen/Quellen/TagLibSharp-2.3.0.0-Source.zip')).Hash
if ($taglibSourceHash -ne '84A8E985C6CB09D9E98795D07FE4FB4966B32999910652D52B1903F7D159BC6D') {
    throw 'Die TagLibSharp-Quellbeigabe stimmt nicht mit dem dokumentierten Quellstand überein.'
}

# Die LGPL-Quellbeigabe muss den tatsächlich eingebundenen internen Audioquellen entsprechen.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead((Join-Path $publishRoot 'Lizenzen/Quellen/Audio-Quellcode.zip'))
try {
    foreach ($name in @('Mp3Frames.cs', 'ReplayGain.cs', 'ReplayGain.Filters.cs', 'Aufbereitung.Audio.csproj')) {
        $entry = $archive.GetEntry($name)
        if ($null -eq $entry) { throw "Audio-Quellbeigabe unvollständig: $name" }
        $reader = [IO.StreamReader]::new($entry.Open())
        try {
            $source = Join-Path $PSScriptRoot "../src/Aufbereitung.Audio/$name"
            # Git kann auf Windows LF in CRLF umsetzen; der Quellinhalt muss dennoch übereinstimmen.
            $archivedSource = $reader.ReadToEnd().Replace("`r`n", "`n")
            $currentSource = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $source)).Replace("`r`n", "`n")
            if ($archivedSource -cne $currentSource) {
                throw "Audio-Quellbeigabe ist veraltet: $name"
            }
        }
        finally { $reader.Dispose() }
    }
}
finally { $archive.Dispose() }
$diagnosticRoot = Join-Path $repositoryRoot ('../../build/musikredaktion/package-start-' + [Guid]::NewGuid().ToString('N'))
$arguments = @('--installationspruefung', ('"' + $diagnosticRoot + '"'))
if ($AllowPreview) { $arguments += '--vorschaupaket' }
$process = Start-Process -FilePath (Join-Path $publishRoot 'MischWerk.Musikredaktion.exe') -ArgumentList $arguments -WindowStyle Hidden -PassThru
$null = $process.Handle
if (!$process.WaitForExit(180000)) { throw 'Die isolierte Paketstartprüfung dauert unerwartet lange.' }
$diagnosticPath = Join-Path $diagnosticRoot 'Installationsergebnis.json'
if (!(Test-Path -LiteralPath $diagnosticPath)) { throw 'Das tatsächliche Programmpaket hat keinen Startnachweis erzeugt.' }
$diagnostic = Get-Content -LiteralPath $diagnosticPath -Raw | ConvertFrom-Json
if ($process.ExitCode -ne 0 -or !$diagnostic.Success -or !$diagnostic.SelfContained -or !$diagnostic.RampRuntimeStarted -or (!$AllowPreview -and !$diagnostic.DirectLoginConfigured)) {
    throw "Das tatsächliche Programmpaket besteht die isolierte Startprüfung nicht: $($diagnostic.Error) $($diagnostic.Cause)"
}
if ($diagnostic.NetworkUsed -or $diagnostic.PersonalProfileUsed) { throw 'Die Paketstartprüfung hat ihren isolierten Rahmen verlassen.' }
Write-Output 'Tatsächlicher Paketstart mit WPF-Anmeldeansicht, eigener Laufzeit und vier nativen Werkzeugen ohne persönliche Daten bestanden.'
Write-Output "Windows-x64-Paket geprüft: $publishRoot"
