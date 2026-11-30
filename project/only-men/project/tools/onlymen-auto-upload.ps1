<#
  OnlyMen – automatischer FTP-Uploader
  Liest die Zugangsdaten ausschließlich zur Laufzeit aus dem vorhandenen
  FileZilla-Site-Manager. Es werden keine Zugangsdaten in diesem Script,
  der Konfiguration oder im Log gespeichert.
#>
[CmdletBinding()]
param(
    [switch]$Configure,
    [switch]$Start
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Path (Split-Path -Path $PSScriptRoot -Parent) -Parent
$projectRoot = Join-Path -Path $repositoryRoot -ChildPath 'dist'
$stateDirectory = Join-Path $env:LOCALAPPDATA 'OnlyMenUploader'
$settingsPath = Join-Path $stateDirectory 'settings.json'
$logPath = Join-Path $stateDirectory 'uploader.log'
$mutexName = 'Global\OnlyMenAutoUploadWatcher'

function Write-UploadLog {
    param([string]$Message)
    $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $Message
    Add-Content -LiteralPath $logPath -Value $line -Encoding utf8
    Write-Host $line
}

function Test-RemotePath {
    param([string]$RemotePath)
    if ([string]::IsNullOrWhiteSpace($RemotePath) -or -not $RemotePath.StartsWith('/')) {
        throw 'Der Zielordner muss mit / beginnen, beispielsweise / oder /apps/OnlyMen.'
    }
    if ($RemotePath -match '[\r\n]') {
        throw 'Der Zielordner darf keine Zeilenumbrüche enthalten.'
    }
}

function Get-Settings {
    if (-not (Test-Path -LiteralPath $settingsPath)) {
        throw 'Noch nicht eingerichtet. Starte zuerst die Desktop-Verknüpfung „OnlyMen – Auto-Upload einrichten“. '
    }
    $settings = Get-Content -LiteralPath $settingsPath -Raw -Encoding utf8 | ConvertFrom-Json
    Test-RemotePath ([string]$settings.remotePath)
    return $settings
}

function Get-FileZillaConnection {
    param([string]$SiteName)

    $siteManagerPath = Join-Path $env:APPDATA 'FileZilla\sitemanager.xml'
    if (-not (Test-Path -LiteralPath $siteManagerPath)) {
        throw 'Die gespeicherte FileZilla-Verbindung wurde nicht gefunden.'
    }

    [xml]$siteManager = Get-Content -LiteralPath $siteManagerPath -Raw -Encoding utf8
    $servers = @($siteManager.SelectNodes('//Server'))
    $server = $servers | Where-Object { [string]$_.Name -eq $SiteName } | Select-Object -First 1
    if ($null -eq $server) {
        throw ('Die gespeicherte FileZilla-Verbindung „{0}“ wurde nicht gefunden.' -f $SiteName)
    }

    $passwordNode = $server.Pass
    if ($null -eq $passwordNode -or [string]::IsNullOrWhiteSpace([string]$passwordNode.InnerText)) {
        throw 'In FileZilla ist für diese Verbindung kein gespeichertes Passwort vorhanden.'
    }
    if ($passwordNode.GetAttribute('encoding') -ne 'base64') {
        throw 'Das gespeicherte FileZilla-Passwort kann nicht automatisch gelesen werden. Bitte nutze die base64-gespeicherte Anmeldung oder passe das Script bewusst an.'
    }

    try {
        $password = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$passwordNode.InnerText))
    } catch {
        throw 'Das gespeicherte FileZilla-Passwort konnte nicht gelesen werden.'
    }

    $port = if ([string]::IsNullOrWhiteSpace([string]$server.Port)) { '21' } else { [string]$server.Port }
    return [pscustomobject]@{
        Host = [string]$server.Host
        Port = $port
        User = [string]$server.User
        Password = $password
        Protocol = [string]$server.Protocol
    }
}

function ConvertTo-FtpUrl {
    param(
        [pscustomobject]$Connection,
        [string]$RemotePath,
        [string]$RelativePath
    )

    $segments = @()
    foreach ($segment in (($RemotePath.Trim('/') + '/' + $RelativePath.Replace('\', '/').Trim('/')).Split('/'))) {
        if (-not [string]::IsNullOrWhiteSpace($segment)) {
            $segments += [uri]::EscapeDataString($segment)
        }
    }
    $suffix = if ($segments.Count) { '/' + ($segments -join '/') } else { '/' }
    return 'ftp://{0}:{1}{2}' -f $Connection.Host, $Connection.Port, $suffix
}

function Get-RelativeProjectPath {
    param([string]$FullPath)
    $baseUri = [uri]($projectRoot.TrimEnd('\') + '\')
    $fileUri = [uri]$FullPath
    return [uri]::UnescapeDataString($baseUri.MakeRelativeUri($fileUri).ToString()).Replace('/', '\')
}

function New-FtpRequest {
    param(
        [string]$Url,
        [string]$Method,
        [pscustomobject]$Connection
    )

    $request = [Net.FtpWebRequest]::Create($Url)
    $request.Method = $Method
    $request.Credentials = New-Object Net.NetworkCredential($Connection.User, $Connection.Password)
    $request.UseBinary = $true
    $request.UsePassive = $true
    $request.KeepAlive = $false
    return $request
}

function Ensure-RemoteDirectories {
    param(
        [pscustomobject]$Connection,
        [string]$RemotePath,
        [string]$RelativePath
    )

    $relativeDirectory = Split-Path -Parent $RelativePath
    $combined = $RemotePath.Trim('/')
    if (-not [string]::IsNullOrWhiteSpace($relativeDirectory)) {
        $relativeDirectory = $relativeDirectory.Replace('\', '/').Trim('/')
        if ($combined) { $combined = $combined + '/' + $relativeDirectory } else { $combined = $relativeDirectory }
    }
    $segments = @($combined.Split('/', [StringSplitOptions]::RemoveEmptyEntries))
    $current = @()
    foreach ($segment in $segments) {
        $current += [uri]::EscapeDataString($segment)
        $directoryUrl = 'ftp://{0}:{1}/{2}' -f $Connection.Host, $Connection.Port, ($current -join '/')
        try {
            $request = New-FtpRequest -Url $directoryUrl -Method ([Net.WebRequestMethods+Ftp]::MakeDirectory) -Connection $Connection
            $response = $request.GetResponse()
            $response.Close()
        } catch [Net.WebException] {
            # 550 bedeutet in der Praxis meist: Der Ordner existiert bereits.
            if ($_.Exception.Response -and $_.Exception.Response.StatusCode -ne [Net.FtpStatusCode]::ActionNotTakenFileUnavailable) {
                throw
            }
        }
    }
}

function Test-UploadCandidate {
    param([string]$FullPath)
    if (-not (Test-Path -LiteralPath $FullPath -PathType Leaf)) { return $false }
    $relativePath = Get-RelativeProjectPath $FullPath
    if ($relativePath.StartsWith('..') -or $relativePath -match '(^|[\\/])\.') { return $false }
    $leaf = [IO.Path]::GetFileName($FullPath)
    if ($leaf -match '(^~\$|\.tmp$|\.swp$|\.bak$|~$)') { return $false }
    return $true
}

function Get-LocalFingerprint {
    param([IO.FileInfo]$File)
    return '{0}:{1}' -f $File.LastWriteTimeUtc.Ticks, $File.Length
}

function Get-ProjectFiles {
    return @(Get-ChildItem -LiteralPath $projectRoot -File -Recurse -Force | Where-Object { Test-UploadCandidate -FullPath ($_.FullName) })
}

function Send-FileToFtp {
    param(
        [string]$FullPath,
        [pscustomobject]$Connection,
        [pscustomobject]$Settings
    )

    if (-not (Test-UploadCandidate $FullPath)) { return }
    $relativePath = Get-RelativeProjectPath $FullPath
    $url = ConvertTo-FtpUrl -Connection $Connection -RemotePath ([string]$Settings.remotePath) -RelativePath $relativePath

    for ($attempt = 1; $attempt -le 4; $attempt++) {
        try {
            $file = Get-Item -LiteralPath $FullPath -ErrorAction Stop
            Ensure-RemoteDirectories -Connection $Connection -RemotePath ([string]$Settings.remotePath) -RelativePath $relativePath
            $request = New-FtpRequest -Url $url -Method ([Net.WebRequestMethods+Ftp]::UploadFile) -Connection $Connection
            $source = [IO.File]::Open($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
            try {
                $destination = $request.GetRequestStream()
                try { $source.CopyTo($destination) } finally { $destination.Dispose() }
            } finally {
                $source.Dispose()
            }
            $response = $request.GetResponse()
            $response.Close()
            Write-UploadLog ('Hochgeladen: {0}' -f $relativePath)
            return
        } catch {
            if ($attempt -eq 4) {
                Write-UploadLog ('FEHLER bei {0}: {1}' -f $relativePath, $_.Exception.Message)
                return
            }
            Start-Sleep -Milliseconds 450
        }
    }
}

function Ensure-StartupShortcut {
    $startupDirectory = [Environment]::GetFolderPath('Startup')
    $shortcutPath = Join-Path $startupDirectory 'OnlyMen Auto-Upload.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $shortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -Start' -f $PSCommandPath
    $shortcut.WorkingDirectory = $PSScriptRoot
    $shortcut.WindowStyle = 7
    $shortcut.Description = 'Startet den automatischen OnlyMen-Upload nach der Anmeldung.'
    $shortcut.Save()
}

if ($Configure) {
    New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null
    Write-Host ''
    Write-Host 'OnlyMen Auto-Upload einrichten'
    Write-Host 'Trage den Zielordner genau so ein, wie er rechts in FileZilla angezeigt wird.'
    Write-Host 'Beispiele: /  oder  /mein-app-ordner'
    $remotePath = Read-Host 'FTP-Zielordner'
    Test-RemotePath $remotePath
    [pscustomobject]@{
        siteName = 'Neuer Server'
        remotePath = if ($remotePath -eq '/') { '/' } else { $remotePath.TrimEnd('/') }
    } | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding utf8
    Ensure-StartupShortcut
    Write-Host 'Gespeichert. Der Uploader startet jetzt im Hintergrund und künftig automatisch nach der Windows-Anmeldung.'
    Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -Start' -f $PSCommandPath) -WindowStyle Hidden
    return
}

if (-not $Start) {
    Write-Host 'Aufruf: .\onlymen-auto-upload.ps1 -Configure'
    return
}

if (-not (Test-Path -LiteralPath $projectRoot -PathType Container)) {
    throw ('Projektordner nicht gefunden: {0}' -f $projectRoot)
}
New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null
$mutex = New-Object Threading.Mutex($false, $mutexName)
if (-not $mutex.WaitOne(0, $false)) { return }

$watcher = $null
$subscriptions = @()
try {
    $settings = Get-Settings
    $connection = Get-FileZillaConnection -SiteName ([string]$settings.siteName)
    if ([string]::IsNullOrWhiteSpace($connection.Host) -or [string]::IsNullOrWhiteSpace($connection.User)) {
        throw 'Die gespeicherte FileZilla-Verbindung enthält keinen Host oder Benutzernamen.'
    }
    if ($connection.Protocol -ne '0') {
        throw 'Diese Version des Uploaders ist für eine FTP-Verbindung eingerichtet. Die gespeicherte FileZilla-Verbindung verwendet ein anderes Protokoll.'
    }

    Write-UploadLog ('Überwachung gestartet: {0}' -f $projectRoot)
    $pending = @{}
    $fingerprints = @{}
    $initialFiles = @(Get-ProjectFiles)
    foreach ($file in $initialFiles) { $fingerprints[$file.FullName] = Get-LocalFingerprint $file }
    Write-UploadLog ('Dateiprüfung bereit: {0} Dateien' -f $initialFiles.Count)
    $lastScan = [DateTime]::UtcNow

    while ($true) {
        Start-Sleep -Milliseconds 500
        if (([DateTime]::UtcNow - $lastScan).TotalMilliseconds -ge 500) {
            $lastScan = [DateTime]::UtcNow
            $seen = @{}
            foreach ($file in Get-ProjectFiles) {
                $seen[$file.FullName] = $true
                $fingerprint = Get-LocalFingerprint $file
                if (-not $fingerprints.ContainsKey($file.FullName)) {
                    Write-UploadLog ('Neue Datei erkannt: {0}' -f (Get-RelativeProjectPath $file.FullName))
                    $pending[$file.FullName] = [DateTime]::UtcNow
                } elseif ($fingerprints[$file.FullName] -ne $fingerprint) {
                    Write-UploadLog ('Änderung erkannt: {0}' -f (Get-RelativeProjectPath $file.FullName))
                    $pending[$file.FullName] = [DateTime]::UtcNow
                }
                $fingerprints[$file.FullName] = $fingerprint
            }
            foreach ($path in @($fingerprints.Keys)) {
                if (-not $seen.ContainsKey($path)) { $fingerprints.Remove($path) }
            }
        }
        foreach ($path in @($pending.Keys)) {
            if (([DateTime]::UtcNow - $pending[$path]).TotalMilliseconds -ge 850) {
                $pending.Remove($path)
                Send-FileToFtp -FullPath $path -Connection $connection -Settings $settings
            }
        }
    }
} finally {
    if ($null -ne $subscriptions) { $subscriptions | Unregister-Event -ErrorAction SilentlyContinue }
    if ($null -ne $watcher) { $watcher.Dispose() }
    $mutex.ReleaseMutex() | Out-Null
    $mutex.Dispose()
}
