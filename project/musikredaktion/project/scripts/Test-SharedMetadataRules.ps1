[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$JavaPath,
    [string]$EmulatorJar,
    [int]$Port = 8876,
    [switch]$Realtime
)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$rules = (Resolve-Path (Join-Path $repositoryRoot '../android-radio/project/firebase/firestore.rules')).Path
$JavaPath = (Resolve-Path -LiteralPath $JavaPath).Path
if (!$EmulatorJar) {
    $EmulatorJar = Join-Path $repositoryRoot '../../build/musikredaktion/tools/cloud-firestore-emulator-v1.22.0.jar'
    if (!(Test-Path -LiteralPath $EmulatorJar)) {
        New-Item -ItemType Directory -Path (Split-Path $EmulatorJar) -Force | Out-Null
        Invoke-WebRequest -Uri 'https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.22.0.jar' -OutFile $EmulatorJar
    }
}
$EmulatorJar = (Resolve-Path -LiteralPath $EmulatorJar).Path
if ((Get-FileHash -LiteralPath $EmulatorJar).Hash -ne '9B6498B7F62714D67F48F59B3818883CD682DBCD46B9F59511DE81C97BB5166C') { throw 'Der Firestore-Emulator weicht vom festgelegten Prüfwert ab.' }
$output = Join-Path $repositoryRoot ('../../build/musikredaktion/metadata-rules-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $output -Force | Out-Null
$projectId = 'demo-musikredaktion-metadata'
$origin = "http://127.0.0.1:$Port"
$documents = "$origin/v1/projects/$projectId/databases/(default)/documents"
$process = $null
$checks = 0
function Token([string]$uid) {
    function Part($value) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($value | ConvertTo-Json -Depth 8 -Compress))).TrimEnd('=').Replace('+','-').Replace('/','_') }
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    (Part @{alg='none';typ='JWT'}) + '.' + (Part @{sub=$uid;user_id=$uid;aud=$projectId;iss="https://securetoken.google.com/$projectId";iat=$now;exp=$now+3600;firebase=@{sign_in_provider='custom'}}) + '.'
}
function Write-Document([string]$id, $fields, [string]$token, [bool]$allowed, [string]$name) {
    $response = Invoke-WebRequest -Uri "$documents/$id" -Method Patch -Headers @{Authorization="Bearer $token"} -ContentType 'application/json' -Body (@{fields=$fields}|ConvertTo-Json -Depth 18 -Compress) -SkipHttpErrorCheck
    if ($allowed -and $response.StatusCode -ne 200 -or !$allowed -and $response.StatusCode -ne 403) {
        throw "$name`: erwartet $(if($allowed){200}else{403}), erhalten $($response.StatusCode): $($response.Content)"
    }
    $script:checks++; Write-Output "OK: $name"
}
function Catalog([bool]$authority=$false) {
    $hash = 'a'*64
    @{
        title=@{stringValue='Testtitel'};artist=@{stringValue='Testgenerator'};storageLocation=@{stringValue='musicLibrary'}
        downloadObject=@{stringValue="musikredaktion_downloads/titel/$hash"};downloadSha256=@{stringValue=$hash}
        downloadFileName=@{stringValue='Titel - Testgenerator.mp3'};downloadSize=@{integerValue='1234'}
        updatedAt=@{timestampValue='2026-11-12T12:00:00Z'};addedAt=@{timestampValue='2026-11-12T11:00:00Z'}
        removed=@{booleanValue=$false};audioMetadata=@{stringValue='{"Version":1}'};metadataAuthority=@{booleanValue=$authority}
    }
}
try {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Port)
    try {$listener.Start()} finally {$listener.Stop()}
    $process = Start-Process -FilePath $JavaPath -ArgumentList @('-Duser.language=en','-Duser.country=US','-jar',('"'+$EmulatorJar+'"'),'--host','127.0.0.1','--port',"$Port",'--project_id',$projectId,'--single_project_mode','true','--single_project_mode_error','true','--rules',('"'+$rules+'"')) -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $output 'emulator.out.log') -RedirectStandardError (Join-Path $output 'emulator.err.log')
    $ready = $false
    for($attempt=0;$attempt -lt 100;$attempt++) {
        if($process.HasExited){throw 'Der lokale Firestore-Emulator ist vorzeitig beendet.'}
        try { $null=Invoke-WebRequest -Uri $origin -TimeoutSec 1 -SkipHttpErrorCheck; $ready=$true;break }catch {Start-Sleep -Milliseconds 200}
    }
    if(!$ready){throw 'Der lokale Firestore-Emulator startet nicht.'}
    foreach($entry in @(@{uid='hauptkonto';owner=$true},@{uid='mitglied';owner=$false},@{uid='zukunft';owner=$false})) {
        Write-Document "accountPermissions/$($entry.uid)" @{version=@{integerValue='1'};revision=@{integerValue='1'};enabled=@{booleanValue=$true};ownerProtected=@{booleanValue=$entry.owner};permissions=@{mapValue=@{fields=@{musicPublish=@{booleanValue=$true};musicMetadataEdit=@{booleanValue=$true};musicAudioEdit=@{booleanValue=$true}}}}} 'owner' $true 'Aktives synthetisches Arbeitskonto eingerichtet'
    }
    Write-Document 'accountPermissions/pausiert' @{version=@{integerValue='1'};revision=@{integerValue='1'};enabled=@{booleanValue=$false};ownerProtected=@{booleanValue=$false};permissions=@{mapValue=@{fields=@{}}}} 'owner' $true 'Pausiertes synthetisches Konto eingerichtet'
    Write-Document 'musikredaktion_catalog/titel' (Catalog $true) 'owner' $true 'Katalog über den Emulator-Administrationspfad vorbereitet'
    foreach($uid in @('hauptkonto','mitglied','zukunft')) {
        $token=Token $uid
        Write-Document 'musikredaktion_catalog/neuer-titel' (Catalog $false) $token $false "$uid kann keinen direkten Katalogeintrag anlegen"
        Write-Document 'musikredaktion_catalog/titel' (Catalog $true) $token $false "$uid kann keinen direkten Katalogeintrag ersetzen"
        $changed=Catalog $true; $changed.removed.booleanValue=$true
        Write-Document 'musikredaktion_catalog/titel' $changed $token $false "$uid kann keinen direkten Löschvermerk setzen"
        $response=Invoke-WebRequest -Uri "$documents/musikredaktion_catalog/titel" -Headers @{Authorization="Bearer $token"} -SkipHttpErrorCheck
        if($response.StatusCode -ne 200) {throw 'Aktives Konto kann den gemeinsamen Katalog nicht lesen.'}; $checks++; Write-Output "OK: $uid empfängt unabhängig von alten Rollen"
        $response=Invoke-WebRequest -Uri "$documents/accountPermissions/$uid" -Headers @{Authorization="Bearer $token"} -SkipHttpErrorCheck
        if($response.StatusCode -ne 200) {throw 'Eigene Arbeitsfreigabe nicht lesbar.'}; $checks++; Write-Output "OK: $uid liest ausschließlich die eigene Arbeitsfreigabe"
    }
    foreach($uid in @('pausiert','gast')) {
        $response=Invoke-WebRequest -Uri "$documents/musikredaktion_catalog/titel" -Headers @{Authorization="Bearer $(Token $uid)"} -SkipHttpErrorCheck
        if($response.StatusCode -ne 403) {throw 'Nicht aktives Konto darf gemeinsame Musik lesen.'}; $checks++; Write-Output "OK: $uid erhält keine gemeinsame Musik ohne aktive Zuordnung"
    }
    Write-Document 'accountPermissions/mitglied' @{enabled=@{booleanValue=$true};ownerProtected=@{booleanValue=$true}} (Token 'mitglied') $false 'Ein Client vergibt sich keine Rechte oder Inhaberbindung'

    if ($Realtime) {
        & dotnet run --project (Join-Path $repositoryRoot 'project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj') --configuration Release --no-build --no-restore -- --realtime-emulator $Port
        if ($LASTEXITCODE -ne 0) { throw 'Die echte Änderungsstream-Prüfung gegen den lokalen Emulator ist fehlgeschlagen.' }
    }
    "${checks} lokale Berechtigungsprüfungen erfolgreich." | Tee-Object -FilePath (Join-Path $output 'Ergebnis.txt')
} finally {
    if($process -and !$process.HasExited) {Stop-Process -Id $process.Id -Force;$process.WaitForExit()}
}
