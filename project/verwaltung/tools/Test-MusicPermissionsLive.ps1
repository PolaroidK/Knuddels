# Schreibfreier Betreibercheck gegen das Produktivsystem für Rechteschema 3. Nur auf ausdrücklichen Auftrag ausführen.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][switch]$UseExistingProtectedMusicSession
)
$ErrorActionPreference = 'Stop'
if (!$UseExistingProtectedMusicSession) { throw 'Dieser separate Betreibercheck benötigt den ausdrücklichen Zugriff auf die vorhandene geschützte Sitzung.' }
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$schemaVersion = 3
# Erwarteter Katalog: dieselbe maßgebliche Liste wie im Verwaltungsclient (ExpectedPermissionKeys).
$clientSource = Get-Content -LiteralPath (Join-Path $repositoryRoot 'src/MischWerk.Verwaltung.Core/Services/AdministrationClient.Permissions.cs') -Raw
$catalogMatch = [regex]::Match($clientSource, 'ExpectedPermissionKeys\s*=\s*\[(?<keys>[^\]]+)\]')
if (!$catalogMatch.Success) { throw 'ExpectedPermissionKeys wurde im Verwaltungsclient nicht gefunden.' }
$expected = @([regex]::Matches($catalogMatch.Groups['keys'].Value, '"(?<key>[A-Za-z]+)"') | ForEach-Object { $_.Groups['key'].Value })
if ($expected.Count -lt 1 -or @($expected | Select-Object -Unique).Count -ne $expected.Count) { throw 'ExpectedPermissionKeys ist leer oder enthält doppelte Schlüssel.' }
# Datenordner der Musikredaktion ab 1.3; bis zur Übernahme durch das Programm der bisherige Ort.
$profile = Join-Path $env:LOCALAPPDATA 'de.solvex.musikredaktion'
if (!(Test-Path -LiteralPath (Join-Path $profile 'session.bin'))) { $profile = Join-Path $env:LOCALAPPDATA 'MischWerk/Musikredaktion' }
$sessionPath = Join-Path $profile 'session.bin'
# Installationsort der MSI nach Version 1.2; bis zum Update der Ort der MSI 1.2 beziehungsweise des früheren Inno-Setups.
$configPath = @('Solvex/MischWerk Verwaltung', 'Solvex/Verwaltung' | ForEach-Object { Join-Path $env:ProgramFiles "$_/Einrichtung/firebase-client.json" }) +
    (Join-Path $env:LOCALAPPDATA 'Programs/MischWerk Verwaltung/Einrichtung/firebase-client.json') | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$configPath) { throw 'Keine installierte Clientverbindung der Verwaltung gefunden.' }
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
if ($config.ProjectId -cne 'radio-mischwerk' -or $config.DatabaseId -cne '(default)' -or $config.StorageBucket -cne 'radio-mischwerk.firebasestorage.app') { throw 'Der Betreibercheck ist ausschließlich für das bestätigte Radio-Projekt bestimmt.' }
$before = (Get-FileHash -LiteralPath $sessionPath).Hash
$http = [Net.Http.HttpClient]::new()
$http.Timeout = [TimeSpan]::FromSeconds(45)
$plain = $null; $session = $null; $renewed = $null; $token = $null
function Json-Request([string]$Method, [string]$Url, $Body, [bool]$Authenticated = $true) {
    $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($Method), $Url)
    try {
        if ($Authenticated) { $request.Headers.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $script:token) }
        if ($null -ne $Body) { $request.Content = [Net.Http.StringContent]::new(($Body | ConvertTo-Json -Depth 60 -Compress), [Text.Encoding]::UTF8, 'application/json') }
        $response = $script:http.Send($request)
        try {
            $text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
            $value = $null
            try { $value = $text | ConvertFrom-Json } catch { }
            [pscustomobject]@{ Status = [int]$response.StatusCode; Value = $value }
        } finally { $response.Dispose() }
    } finally { $request.Dispose() }
}
try {
    # Separates Prüfwerkzeug: Die Verwaltung selbst übernimmt weiterhin keine fremde Sitzung.
    $entropy = [Text.Encoding]::UTF8.GetBytes('MischWerk.Musikredaktion:radio-mischwerk:(default)')
    $plain = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($sessionPath), $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    $session = [Text.Encoding]::UTF8.GetString($plain) | ConvertFrom-Json
    if (!$session.UserId -or !$session.RefreshToken) { throw 'Die bestehende geschützte Anmeldung ist unvollständig.' }
    $formValues = [Collections.Generic.Dictionary[string,string]]::new()
    $formValues.Add('grant_type','refresh_token')
    $formValues.Add('refresh_token',[string]$session.RefreshToken)
    $form = [Net.Http.FormUrlEncodedContent]::new($formValues)
    try {
        $response = $http.PostAsync(('https://securetoken.googleapis.com/v1/token?key=' + [Uri]::EscapeDataString($config.ApiKey)), $form).GetAwaiter().GetResult()
        try {
            if (!$response.IsSuccessStatusCode) { throw 'Die bestehende Anmeldung konnte nicht erneuert werden.' }
            $renewed = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
        } finally { $response.Dispose() }
    } finally { $form.Dispose() }
    if ($renewed.user_id -cne $session.UserId -or !$renewed.id_token) { throw 'Die erneuerte Anmeldung gehört nicht zur bestehenden Kontozuordnung.' }
    $token = $renewed.id_token
    $base = 'https://europe-west3-radio-mischwerk.cloudfunctions.net/'
    $self = Json-Request 'POST' ($base+'manageAccountPermissions') @{operation='self'; schemaVersion=$schemaVersion}
    if ($self.Status -ne 200 -or !$self.Value.canManagePermissions) { throw 'Das vorhandene Konto ist nicht das serverseitig gebundene Verwaltungskonto.' }
    $keys = @($self.Value.catalog | ForEach-Object key)
    if ($keys.Count -ne $expected.Count -or @(Compare-Object $keys $expected -CaseSensitive).Count -ne 0) { throw 'Der tatsächliche Rechtekatalog passt nicht zu ExpectedPermissionKeys für Rechteschema 3.' }
    $all = @(); $page = $null
    do {
        $body = @{operation='list'; schemaVersion=$schemaVersion}; if ($page) { $body.pageToken = $page }
        $result = Json-Request 'POST' ($base+'manageAccountPermissions') $body
        if ($result.Status -ne 200) { throw 'Die geschützte Kontenliste ist nicht lesbar.' }
        $all += @($result.Value.accounts); $page = $result.Value.nextPageToken
    } while ($page)
    $owner = @($all | Where-Object isOwner)
    if ($owner.Count -ne 1 -or $owner[0].uid -cne $session.UserId) { throw 'Die feste Inhaberbindung ist nicht konsistent.' }
    $anonymous = Json-Request 'POST' ($base+'syncSharedMusic') @{operation='remove';documentId='ungueltiger-pruefpfad';expectedUpdateTime=$null} $false
    if ($anonymous.Status -ne 401) { throw 'Der neue Musikendpunkt weist fehlende Anmeldung nicht korrekt ab.' }
    # Ungültiges Jahr wird vor jedem Katalogzugriff verworfen; keine produktiven Testdaten anlegen.
    $invalidTags = Json-Request 'POST' ($base+'syncSharedMusic') @{
        operation='setTags'; documentId='invalid_tags_probe'; expectedUpdateTime=$null
        tags=@{ schema=1; scope='shared'; catalogId='invalid_tags_probe'; audioHashAlgorithm='mp3-audiobounds-sha256-v1'; audioSha256=('0'*64); revision=1; values=@{ year=10000 } }
    }
    if ($invalidTags.Status -ne 400 -or $invalidTags.Value.error.code -cne 'invalid_tags') { throw 'Die bereitgestellte Tag-Patch-Route weist den ungültigen Tagstand nicht korrekt ab.' }
    $database = 'https://firestore.googleapis.com/v1/projects/radio-mischwerk/databases/(default)/documents/'
    $catalog = Json-Request 'GET' ($database+'musikredaktion_catalog?pageSize=20') $null
    if ($catalog.Status -ne 200) { throw 'Der vorhandene gemeinsame Katalog ist nicht lesbar.' }
    $document = @($catalog.Value.documents | Where-Object { $_.fields.removed.booleanValue -ne $true -and $_.fields.downloadObject.stringValue -and $_.fields.title.stringValue -and $_.fields.artist.stringValue }) | Select-Object -First 1
    if (!$document) { throw 'Kein vorhandener geeigneter Titel für den schreibfreien Wiederholungscheck gefunden.' }
    $fields = $document.fields
    $entry = [ordered]@{}
    foreach ($key in @('title','artist','storageLocation','downloadObject','downloadSha256','downloadFileName','audioMetadata')) { $entry[$key] = [string]$fields.$key.stringValue }
    $entry.downloadSize = [long]$fields.downloadSize.integerValue
    $id = ($document.name -split '/')[-1]
    $noop = Json-Request 'POST' ($base+'syncSharedMusic') @{operation='upsert';documentId=$id;expectedUpdateTime=$document.updateTime;entry=$entry}
    if ($noop.Status -ne 200 -or !$noop.Value.saved -or !$noop.Value.unchanged) { throw 'Die unveränderte gemeinsame Fassung wurde nicht als schreibfreie Wiederholung bestätigt.' }
    $afterDocument = Json-Request 'GET' ($database+'musikredaktion_catalog/'+[Uri]::EscapeDataString($id)) $null
    if ($afterDocument.Status -ne 200 -or $afterDocument.Value.updateTime -cne $document.updateTime) { throw 'Die unveränderte Wiederholung hat die Katalogfassung verändert.' }
    $sameRights = $false
    foreach ($key in @('musicPublish','musicMetadataEdit','musicAudioEdit')) { if ($self.Value.permissions.$key -ne $true) { throw 'Die unveränderliche eigene Musikbefugnis fehlt.' } }
    foreach ($account in $all) {
        $accountKeys = @($account.permissions.PSObject.Properties.Name)
        if ($accountKeys.Count -ne $expected.Count -or @(Compare-Object $accountKeys $expected -CaseSensitive).Count -ne 0) { throw 'Die Kontenliste liefert nicht den Rechtekatalog von Rechteschema 3.' }
    }
    $target = $all | Where-Object { !$_.isOwner -and !$_.accountDisabled -and $_.revision -gt 0 } | Select-Object -First 1
    if ($target) {
        $result = Json-Request 'POST' ($base+'manageAccountPermissions') @{operation='save';schemaVersion=$schemaVersion;uid=$target.uid;expectedRevision=$target.revision;expectedNameRevision=$target.nameRevision;enabled=$target.enabled;displayName=$target.displayName;permissions=$target.permissions}
        if ($result.Status -ne 200 -or !$result.Value.saved -or !$result.Value.unchanged -or $result.Value.revision -ne $target.revision) { throw 'Die unveränderte Rechteauswahl wurde nicht ohne Datenänderung bestätigt.' }
        $sameRights = $true
    }
    if ((Get-FileHash -LiteralPath $sessionPath).Hash -cne $before) { throw 'Die geschützte gespeicherte Anmeldung wurde verändert.' }
    $proof = [ordered]@{ SchemaVersion=$schemaVersion; At=[DateTimeOffset]::UtcNow.ToString('O'); OwnerBindingVerified=$true; PermissionKeys=$keys; Accounts=$all.Count; AuthRequired=$true; InvalidTagsRejected=$true; ExistingCatalogRead=$true; ExistingCatalogNoop=$true; CatalogVersionUnchanged=$true; RightsNoopVerified=$sameRights; StoredSessionUnchanged=$true; NoPermissionAssignmentsChanged=$true; NoMusicWrites=$true; CredentialsPersisted=$false }
    $proof | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/verwaltung/music-permissions-live.json') -Encoding utf8
    Write-Output "Produktionsprüfung für Rechteschema $schemaVersion bestanden: Inhaberbindung, $($keys.Count) Fachrechte, geschützte Kontenliste, Auth-Sperre und unveränderte Katalogwiederholung. Bestehende Daten und gespeicherte Anmeldung unverändert."
}
catch { throw 'Der geschützte Produktionscheck wurde abgebrochen: ' + $_.Exception.Message }
finally {
    if ($plain) { [Array]::Clear($plain,0,$plain.Length) }
    $session=$null; $renewed=$null; $token=$null; $plain=$null
    $http.Dispose()
}
