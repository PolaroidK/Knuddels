#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$SetupPath,[Parameter(Mandatory)][string]$PublishDirectory)
$ErrorActionPreference='Stop'
Import-Module "$PSScriptRoot/ReleaseFiles.psm1" -Force
$paths=Get-QuickKeysPaths
$root=$paths.AreaRoot
$work=Join-Path $paths.BuildRoot ('package-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
$previous=$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR
try {
    # Primärquelle: jrathlev/InnoUnpacker-Windows-GUI, Release ui_2_2_14 (ui_2_2_13 ist upstream nicht mehr verfügbar).
    $zip=Join-Path $work 'innounp-2.zip'
    Invoke-WebRequest -Uri 'https://github.com/jrathlev/InnoUnpacker-Windows-GUI/releases/download/ui_2_2_14/innounp-2.zip' -OutFile $zip
    if((Get-FileHash -LiteralPath $zip).Hash -ne '078DDB005AA17E669F0B5545980BFF92200F7401418174172DCA0D75F9E5D8F0') { throw 'Unpacker-Download hat eine unerwartete SHA-256-Prüfsumme.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive=[IO.Compression.ZipFile]::OpenRead($zip)
    try {
        $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach($entry in $archive.Entries) {
            if($entry.FullName -match '(^[/\\]|[:]|(^|[/\\])\.\.([/\\]|$))' -or -not $seen.Add($entry.FullName)) { throw 'Unsicherer Pfad im geprüften Werkzeugarchiv.' }
        }
    } finally { $archive.Dispose() }
    $tool=Join-Path $work 'tool'
    Expand-Archive -LiteralPath $zip -DestinationPath $tool
    $unpacker=@(Get-ChildItem -LiteralPath $tool -Filter innounp.exe -File -Recurse)
    if($unpacker.Count -ne 1) { throw 'Unpacker fehlt oder ist nicht eindeutig.' }
    $output=Join-Path $work 'unpacked'
    & $unpacker[0].FullName -x -y "-d$output" ([IO.Path]::GetFullPath($SetupPath))
    if($LASTEXITCODE -ne 0) { throw 'Setup konnte nicht unabhängig entpackt werden.' }
    $app=Join-Path $output '{app}'
    $expected=@('KnuddelsQuickKeys.exe','app-quickkeys-wpf.ico','dotnet-LICENSE.TXT','dotnet-THIRD-PARTY-NOTICES.TXT','windowsdesktop-LICENSE.txt')
    $actual=@(Get-ChildItem -LiteralPath $app -File -Recurse)
    if($actual.Count -ne $expected.Count) { throw 'Unerwarteter installierbarer Paketinhalt.' }
    foreach($name in $expected) {
        $source=if($name -eq 'app-quickkeys-wpf.ico') {Join-Path $root 'project/src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico'} else {Join-Path $PublishDirectory $name}
        if((Get-FileHash -LiteralPath (Join-Path $app $name)).Hash -ne (Get-FileHash -LiteralPath $source).Hash) { throw "Paketinhalt weicht ab: $name" }
    }
    $script=Join-Path $output '{tmp}/install-admin-autostart.ps1'
    if((Get-FileHash -LiteralPath $script).Hash -ne (Get-FileHash -LiteralPath (Join-Path $root 'project/tools/install-admin-autostart.ps1')).Hash) { throw 'Autostart-Hilfsdatei weicht ab.' }
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=Join-Path $work 'runtime'
    $process=Start-Process -FilePath (Join-Path $app 'KnuddelsQuickKeys.exe') -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
    if($process.ExitCode -ne 0) { throw 'Passive WPF-Prüfung aus dem tatsächlichen Paket fehlgeschlagen.' }
    $invalid=Start-Process -FilePath (Join-Path $app 'KnuddelsQuickKeys.exe') -ArgumentList '--capture-preview' -WindowStyle Hidden -Wait -PassThru
    if($invalid.ExitCode -ne 2) { throw 'Ungültige Aufnahmeargumente müssen vor dem regulären App-Start abgewiesen werden.' }
    Write-Host 'BESTANDEN: tatsächliches Setup unabhängig entpackt, alle Paketdateien bytegleich, passive WPF-Ansicht aus enthaltener EXE geprüft.'
} finally {
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=$previous
    Move-QuickKeysToRecycleBin -LiteralPath $work -AllowedRoot $paths.BuildRoot
}
