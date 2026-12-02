#requires -Version 7.0
Set-StrictMode -Version Latest

# Bereichswurzel project/kcode-studio (zwei Ebenen über tools/) und Repository-Stamm (zwei weitere Ebenen).
$script:AreaRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$script:RepositoryRoot=[IO.Path]::GetFullPath((Join-Path $script:AreaRoot '../..'))

function Get-KCodeAreaRoot { return $script:AreaRoot }
function Get-KCodeRepositoryRoot { return $script:RepositoryRoot }

function Get-KCodeBuildRoot {
    <# Temporäre Ausgaben des Bereichs liegen ausschließlich unter build/kcode-studio/ im Repository-Stamm. #>
    return [IO.Path]::GetFullPath((Join-Path $script:RepositoryRoot 'build/kcode-studio'))
}

function Remove-KCodePath {
    <# Löscht eine eigene Datei oder einen eigenen Ordner direkt; ein Papierkorb ist nicht erforderlich.
       Das aufgelöste Ziel muss unterhalb von AllowedRoot liegen, Verknüpfungen werden nicht verfolgt. #>
    param([Parameter(Mandatory)][string]$LiteralPath,[Parameter(Mandatory)][string]$AllowedRoot)
    $path=[IO.Path]::GetFullPath($LiteralPath)
    $boundary=[IO.Path]::GetFullPath($AllowedRoot).TrimEnd('\','/')
    if (-not $path.StartsWith($boundary+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Bereinigungsziel außerhalb des bestätigten Bereichs.' }
    if (-not (Test-Path -LiteralPath $path)) { return }
    for($item=$path;$item.Length -ge $boundary.Length;$item=Split-Path -Parent $item) {
        if((Test-Path -LiteralPath $item) -and ((Get-Item -LiteralPath $item -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Verknüpfungen sind keine Bereinigungsziele.' }
        if($item -eq $boundary) { break }
    }
    # Ein gerade beendeter Kindprozess (etwa der Selbsttest der entpackten EXE) kann Handles noch kurz halten;
    # deshalb wenige Wiederholungen, bevor der Fehler durchgereicht wird.
    for($attempt=1;;$attempt++) {
        try {
            Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Stop
            break
        } catch {
            if($attempt -ge 5) { throw }
            Start-Sleep -Seconds 2
        }
    }
}

function Assert-KCodeInstaller {
    param([string]$LiteralPath,[string]$Version)
    $file=Get-Item -LiteralPath $LiteralPath -Force
    if($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Ungültiger Installerpfad.' }
    $metadataPath=$file.FullName
    # Die Win32-Versionsressourcen benötigen bei langen Pfaden den erweiterten Präfix.
    if($IsWindows -and -not $metadataPath.StartsWith('\\?\')) {
        $metadataPath=if($metadataPath.StartsWith('\\')) { '\\?\UNC\'+$metadataPath.Substring(2) } else { '\\?\'+$metadataPath }
    }
    $info=[Diagnostics.FileVersionInfo]::GetVersionInfo($metadataPath)
    if(([string]$info.ProductName).Trim() -ne 'KCode Studio' -or ($Version -and ([string]$info.ProductVersion).Trim() -ne $Version)) { throw 'Installeridentität oder Produktversion weicht ab.' }
}

function Publish-KCodeInstaller {
    param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$OutputDirectory,[Parameter(Mandatory)][string]$Version)
    Assert-KCodeInstaller -LiteralPath $Source -Version $Version
    $output=[IO.Path]::GetFullPath($OutputDirectory)
    if($output.TrimEnd('\','/') -eq [IO.Path]::GetPathRoot($output).TrimEnd('\','/')) { throw 'Keine Auslieferung in einen Laufwerksstamm.' }
    for($item=$output;$item;$item=Split-Path -Parent $item) {
        if((Test-Path -LiteralPath $item) -and ((Get-Item -LiteralPath $item -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Keine Auslieferung über Verknüpfungen.' }
        if($item -eq [IO.Path]::GetPathRoot($item)) { break }
    }
    New-Item -ItemType Directory -Path $output -Force | Out-Null
    $old=@(Get-ChildItem -LiteralPath $output -Filter 'KCode-Studio-Setup.exe' -Force)
    foreach($file in $old) { Assert-KCodeInstaller -LiteralPath $file.FullName }
    $stage=Join-Path $output ('.kcode-ready-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        $name="KCode-Studio-Setup.exe"
        $candidate=Join-Path $stage $name
        $target=Join-Path $output $name
        Copy-Item -LiteralPath $Source -Destination $candidate
        $hash=(Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
        if((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash -ne $hash) { throw 'Bereitstellungskopie ist verändert; bisherige Auslieferung bleibt erhalten.' }
        Assert-KCodeInstaller -LiteralPath $candidate -Version $Version
        if(Test-Path -LiteralPath $target) {
            [IO.File]::Replace($candidate,$target,(Join-Path $stage 'previous.exe'))
        } else { [IO.File]::Move($candidate,$target) }
        if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hash) { throw 'Bereitgestellte Auslieferung ist verändert.' }
        foreach($file in $old) { if($file.FullName -ne $target) { Remove-KCodePath -LiteralPath $file.FullName -AllowedRoot $output } }
        Write-Host "Geprüfte Auslieferung: $target"
        Write-Host "SHA-256: $hash"
        return $target
    } finally { Remove-KCodePath -LiteralPath $stage -AllowedRoot $output }
}

Export-ModuleMember -Function Get-KCodeAreaRoot,Get-KCodeRepositoryRoot,Get-KCodeBuildRoot,Remove-KCodePath,Assert-KCodeInstaller,Publish-KCodeInstaller
