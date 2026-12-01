[CmdletBinding()]
param([string]$PublishDirectory)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if (!$PublishDirectory) { $PublishDirectory = (Get-Content (Join-Path $repositoryRoot '../../build/musikredaktion/validated-publish-path.txt') -Raw).Trim() }
$root = Join-Path $repositoryRoot ('../../build/musikredaktion/delivery-guards-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root -Force | Out-Null
$prepare = Join-Path $PSScriptRoot 'Prepare-FirebaseClient.ps1'
$verify = Join-Path $PSScriptRoot 'Test-Publish.ps1'
$prepared = Join-Path $repositoryRoot '../../build/musikredaktion/firebase-client.json'
$package = Join-Path $PublishDirectory 'Einrichtung/firebase-client.json'
$backup = Join-Path $root 'client-backup.json'
Copy-Item -LiteralPath $package -Destination $backup
$checks = [Collections.Generic.List[string]]::new()
function Expect-Failure([scriptblock]$Action, [string]$Pattern, [string]$Description) {
    $rejected = $false
    try { & $Action | Out-Null } catch { $rejected = $_.Exception.Message -like $Pattern }
    if (!$rejected) { throw "Schutzprüfung fehlgeschlagen: $Description" }
    $checks.Add($Description)
}
try {
    $previousLocalAppData = $env:LOCALAPPDATA
    try {
        $env:LOCALAPPDATA = Join-Path $root 'fake-appdata'
        $personal = Join-Path $env:LOCALAPPDATA 'MischWerk/Musikredaktion/firebase-config.json'
        New-Item -ItemType Directory -Path (Split-Path $personal) -Force | Out-Null
        @{ ApiKey='synthetisch'; ProjectId='radio-mischwerk'; DatabaseId='(default)'; StorageBucket='synthetisch' } | ConvertTo-Json | Set-Content -LiteralPath $personal -Encoding utf8
        & $prepare -AllowPreview | Out-Null
        if (Test-Path -LiteralPath $prepared) { throw 'Die Vorschau hat ungefragt persönliche Konfiguration übernommen.' }
        $checks.Add('Vorschau ohne explizite Quelle ignoriert auch vorhandene persönliche Clientkonfiguration')
    } finally { $env:LOCALAPPDATA = $previousLocalAppData }
    $version = "$(([xml](Get-Content -LiteralPath (Join-Path $repositoryRoot 'project/MischWerk.Musikredaktion/MischWerk.Musikredaktion.csproj') -Raw)).Project.PropertyGroup.Version)".Trim()
    $copy = Join-Path $PSScriptRoot 'Copy-ReleaseToReleases.ps1'
    $setup = Join-Path $root 'synthetischer-installer.exe'
    $delivery = Join-Path $root 'ablage'
    Set-Content -LiteralPath $setup -Value 'synthetisch' -Encoding utf8
    & $copy -SourcePath $setup -OutputDirectory $delivery | Out-Null
    $names = @(Get-ChildItem -LiteralPath $delivery -Force | ForEach-Object Name)
    if ($names.Count -ne 1 -or $names[0] -cne "MischWerk-Musikredaktion-Setup-$version.exe") { throw "Die Ablage verwendet nicht die Produktversion: $($names -join ', ')" }
    $checks.Add('Release-Ablage benennt den Installer nach der Produktversion')
    Set-Content -LiteralPath (Join-Path $delivery 'MischWerk-Musikredaktion-Setup-0.0.exe') -Value 'alt' -Encoding utf8
    Expect-Failure { & $copy -SourcePath $setup -OutputDirectory $delivery } '*enthält weitere Dateien*' 'Release-Ablage duldet keine weiteren Dateien'
    $missing = Join-Path $root 'nicht-vorhanden.json'
    Expect-Failure { & $prepare -ConfigPath $missing } '*fehlt*' 'Fehlende Release-Verbindung verhindert die Auslieferung'
    if (Test-Path -LiteralPath $prepared) { throw 'Ein fehlgeschlagener Lauf hat eine veraltete Client-Verbindung behalten.' }
    $checks.Add('Veraltete Verbindung nach fehlgeschlagener Vorbereitung entfernt')
    & $prepare -ConfigPath $missing -AllowPreview | Out-Null
    if (Test-Path -LiteralPath $prepared) { throw 'Ein Vorschaupaket hat eine Produktionsverbindung übernommen.' }
    $checks.Add('Ausdrückliches Vorschaupaket übernimmt keine alte Verbindung')
    Move-Item -LiteralPath $package -Destination (Join-Path $root 'package-client.json')
    Expect-Failure { & $verify -PublishDirectory $PublishDirectory } '*Client-Verbindung*fehlt*' 'Paketprüfung weist ein Release ohne direkte Anmeldung zurück'
    & $verify -PublishDirectory $PublishDirectory -AllowPreview | Out-Null
    $checks.Add('Nur ausdrücklich freigegebenes Vorschaupaket darf ohne Login-Verbindung passieren')
    $fake = Join-Path $root 'synthetische-verbindung.json'
    @{ ApiKey='synthetisch'; ProjectId='anderes-projekt'; DatabaseId='(default)'; StorageBucket='synthetisch'; RefreshToken='darf-nicht-ins-paket' } | ConvertTo-Json | Set-Content -LiteralPath $fake -Encoding utf8
    Expect-Failure { & $prepare -ConfigPath $fake } '*MischWerk-Firebase-Projekt*' 'Falsches Firebase-Projekt wird abgewiesen'
    @{ ApiKey='synthetisch'; ProjectId='radio-mischwerk'; DatabaseId='(default)'; StorageBucket='synthetisch'; RefreshToken='darf-nicht-ins-paket' } | ConvertTo-Json | Set-Content -LiteralPath $fake -Encoding utf8
    & $prepare -ConfigPath $fake | Out-Null
    $sanitized = Get-Content -LiteralPath $prepared -Raw | ConvertFrom-Json
    if ($sanitized.PSObject.Properties.Count -eq 0 -or @($sanitized.PSObject.Properties.Name).Count -ne 4 -or $sanitized.PSObject.Properties.Name -contains 'RefreshToken') { throw 'Die Feldfilterung ist unvollständig.' }
    $checks.Add('Nur vier erlaubte Client-Felder werden übernommen')
    Copy-Item -LiteralPath $prepared -Destination $package
    $bad = Get-Content -LiteralPath $package -Raw | ConvertFrom-Json
    $bad | Add-Member -NotePropertyName RefreshToken -NotePropertyValue 'synthetisch'
    $bad | ConvertTo-Json | Set-Content -LiteralPath $package -Encoding utf8
    Expect-Failure { & $verify -PublishDirectory $PublishDirectory } '*unerlaubte*' 'Paket mit zusätzlichem Sitzungstoken wird zurückgewiesen'
    $checks | Set-Content -LiteralPath (Join-Path $root 'Ergebnis.txt') -Encoding utf8
    Write-Output "$($checks.Count) Auslieferungsschutzprüfungen bestanden. Nachweise: $root"
}
finally {
    Copy-Item -LiteralPath $backup -Destination $package -Force
    & $prepare -ConfigPath $backup | Out-Null
}
