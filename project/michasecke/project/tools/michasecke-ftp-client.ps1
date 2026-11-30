Set-StrictMode -Version Latest

function Assert-MichaseckeFtpRelativePath {
  param([string]$RelativePath, [switch]$AllowEmpty)
  if ($AllowEmpty -and [string]::IsNullOrEmpty($RelativePath)) { return }
  if ([string]::IsNullOrWhiteSpace($RelativePath) -or $RelativePath.StartsWith('/') -or
      $RelativePath.Contains('\') -or $RelativePath.Contains('//') -or $RelativePath -match '(^|/)\.\.?($|/)') {
    throw "Unsicherer relativer FTP-Pfad: $RelativePath"
  }
}

function Initialize-MichaseckeFtpClient {
  param(
    [System.Management.Automation.PSCredential]$Credential,
    [System.Uri]$ServerUri,
    [string]$RemotePath,
    [bool]$UseTls
  )
  $script:MichaseckeFtpState = [pscustomobject]@{
    Credential = $Credential
    Server = $ServerUri.GetLeftPart([System.UriPartial]::Authority).TrimEnd('/')
    RemotePath = $RemotePath.TrimEnd('/')
    UseTls = $UseTls
  }
}

function Get-MichaseckeFtpUri {
  param([string]$RelativePath = '')
  Assert-MichaseckeFtpRelativePath -RelativePath $RelativePath -AllowEmpty
  $segments = @($script:MichaseckeFtpState.RemotePath.Trim('/') -split '/')
  if ($RelativePath) { $segments += @($RelativePath.Trim('/') -split '/') }
  $encoded = @($segments | Where-Object { $_ } | ForEach-Object { [System.Uri]::EscapeDataString($_) })
  return [System.Uri]($script:MichaseckeFtpState.Server + '/' + ($encoded -join '/'))
}

function New-MichaseckeFtpRequest {
  param([string]$RelativePath, [string]$Method)
  $request = [System.Net.FtpWebRequest]::Create((Get-MichaseckeFtpUri -RelativePath $RelativePath))
  $request.Method = $Method
  $request.Credentials = $script:MichaseckeFtpState.Credential.GetNetworkCredential()
  $request.UseBinary = $true
  $request.UsePassive = $true
  $request.KeepAlive = $true
  $request.ConnectionGroupName = 'MichaseckeIncrementalDeploy'
  $request.EnableSsl = $script:MichaseckeFtpState.UseTls
  $request.Proxy = $null
  $request.Timeout = 60000
  $request.ReadWriteTimeout = 60000
  $request.ServicePoint.ConnectionLimit = 1
  return $request
}

function Invoke-MichaseckeFtpCommand {
  param([string]$RelativePath, [string]$Method)
  $request = New-MichaseckeFtpRequest -RelativePath $RelativePath -Method $Method
  $response = $request.GetResponse()
  try { return $response.StatusDescription } finally { $response.Close() }
}

function Get-MichaseckeFtpNames {
  param([string]$RelativePath = '')
  $request = New-MichaseckeFtpRequest -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::ListDirectory)
  $response = $request.GetResponse()
  try {
    $reader = New-Object System.IO.StreamReader($response.GetResponseStream())
    try { $content = $reader.ReadToEnd() } finally { $reader.Dispose() }
  } finally { $response.Close() }
  return @($content -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object {
    $_ -and $_ -ne '.' -and $_ -ne '..'
  } | ForEach-Object { ($_ -replace '\\', '/').TrimEnd('/').Split('/')[-1] })
}

function Get-MichaseckeFtpText {
  param([string]$RelativePath)
  $request = New-MichaseckeFtpRequest -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::DownloadFile)
  $response = $request.GetResponse()
  try {
    $reader = New-Object System.IO.StreamReader($response.GetResponseStream(), [System.Text.Encoding]::UTF8)
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
  } finally { $response.Close() }
}

function Confirm-MichaseckeFtpDirectory {
  param([string]$RelativePath)
  try {
    [void](Invoke-MichaseckeFtpCommand -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::MakeDirectory))
  } catch {
    $creationError = $_
    try { [void](Get-MichaseckeFtpNames -RelativePath $RelativePath) } catch { throw $creationError }
  }
}

function Remove-MichaseckeFtpFileIfPresent {
  param([string]$RelativePath)
  try {
    [void](Invoke-MichaseckeFtpCommand -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::DeleteFile))
    return $true
  } catch [System.Net.WebException] {
    $ftpResponse = $_.Exception.Response
    if ($ftpResponse -and [int]$ftpResponse.StatusCode -eq 550) {
      $ftpResponse.Close()
      return $false
    }
    throw
  }
}

function Remove-MichaseckeFtpEntry {
  param([string]$RelativePath)
  try {
    [void](Invoke-MichaseckeFtpCommand -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::DeleteFile))
    return
  } catch { $fileDeleteError = $_ }
  try { $children = @(Get-MichaseckeFtpNames -RelativePath $RelativePath) } catch { throw $fileDeleteError }
  foreach ($child in $children) {
    Remove-MichaseckeFtpEntry -RelativePath ($RelativePath.TrimEnd('/') + '/' + $child)
  }
  [void](Invoke-MichaseckeFtpCommand -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::RemoveDirectory))
}

function Send-MichaseckeFtpFile {
  param([string]$RelativePath, [string]$LocalPath)
  $file = Get-Item -LiteralPath $LocalPath
  $request = New-MichaseckeFtpRequest -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::UploadFile)
  $request.ContentLength = $file.Length
  $inputStream = [System.IO.File]::OpenRead($file.FullName)
  try {
    $requestStream = $request.GetRequestStream()
    try { $inputStream.CopyTo($requestStream) } finally { $requestStream.Dispose() }
  } finally { $inputStream.Dispose() }
  $response = $request.GetResponse()
  try { return $response.StatusDescription } finally { $response.Close() }
}

function Send-MichaseckeFtpText {
  param([string]$RelativePath, [string]$Content)
  $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($Content)
  $request = New-MichaseckeFtpRequest -RelativePath $RelativePath -Method ([System.Net.WebRequestMethods+Ftp]::UploadFile)
  $request.ContentLength = $bytes.Length
  $requestStream = $request.GetRequestStream()
  try { $requestStream.Write($bytes, 0, $bytes.Length) } finally { $requestStream.Dispose() }
  $response = $request.GetResponse()
  try { return $response.StatusDescription } finally { $response.Close() }
}
