#requires -Version 7.0
Set-StrictMode -Version Latest

function Get-QuickKeysPaths {
    <# Bereichswurzel project/quickkeys, Repository-Stamm und build/quickkeys/ – aufgelöst relativ zu diesem Modul, nie zum Aufrufverzeichnis. #>
    $area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $repository=[IO.Path]::GetFullPath((Join-Path $area '../..'))
    [pscustomobject]@{
        AreaRoot=$area
        RepositoryRoot=$repository
        BuildRoot=(Join-Path $repository 'build/quickkeys')
    }
}

function Move-QuickKeysToRecycleBin {
    param([Parameter(Mandatory)][string]$LiteralPath,[Parameter(Mandatory)][string]$AllowedRoot)
    $path=[IO.Path]::GetFullPath($LiteralPath)
    $boundary=[IO.Path]::GetFullPath($AllowedRoot).TrimEnd('\','/')
    if (-not $path.StartsWith($boundary+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Bereinigungsziel außerhalb des bestätigten Bereichs.' }
    if (-not (Test-Path -LiteralPath $path)) { return }
    for($item=$path;$item.Length -ge $boundary.Length;$item=Split-Path -Parent $item) {
        if((Test-Path -LiteralPath $item) -and ((Get-Item -LiteralPath $item -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Verknüpfungen sind keine Bereinigungsziele.' }
        if($item -eq $boundary) { break }
    }
    if($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted') {
        # Ausschließlich eigene Arbeitsdateien des wegwerfbaren GitHub-Runners.
        Remove-Item -LiteralPath $path -Recurse -Force
    } else {
        if(-not $IsWindows) { throw 'Für gewöhnliche lokale Dateien ist der Windows-Papierkorb erforderlich.' }
        Add-Type -AssemblyName Microsoft.VisualBasic
        # Ein gerade beendeter Kindprozess (etwa der Selbsttest der entpackten EXE) kann Handles noch kurz halten;
        # deshalb wenige Wiederholungen, bevor der Fehler durchgereicht wird.
        for($attempt=1;;$attempt++) {
            try {
                if(Test-Path -LiteralPath $path -PathType Container) {
                    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($path,'OnlyErrorDialogs','SendToRecycleBin')
                } else {
                    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($path,'OnlyErrorDialogs','SendToRecycleBin')
                }
                break
            } catch {
                if($attempt -ge 5) { throw }
                Start-Sleep -Seconds 2
            }
        }
    }
}

function Assert-QuickKeysInstaller {
    param([string]$LiteralPath,[string]$Version)
    $file=Get-Item -LiteralPath $LiteralPath -Force
    if($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Ungültiger Installerpfad.' }
    $metadataPath=$file.FullName
    # Die Win32-Versionsressourcen benötigen bei langen Pfaden den erweiterten Präfix.
    if($IsWindows -and -not $metadataPath.StartsWith('\\?\')) {
        $metadataPath=if($metadataPath.StartsWith('\\')) { '\\?\UNC\'+$metadataPath.Substring(2) } else { '\\?\'+$metadataPath }
    }
    $info=[Diagnostics.FileVersionInfo]::GetVersionInfo($metadataPath)
    if(([string]$info.ProductName).Trim() -ne 'Knuddels QuickKeys' -or ($Version -and ([string]$info.ProductVersion).Trim() -ne $Version)) { throw 'Installeridentität oder Produktversion weicht ab.' }
}

function Publish-QuickKeysInstaller {
    param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$OutputDirectory,[Parameter(Mandatory)][string]$Version)
    Assert-QuickKeysInstaller -LiteralPath $Source -Version $Version
    $output=[IO.Path]::GetFullPath($OutputDirectory)
    if($output.TrimEnd('\','/') -eq [IO.Path]::GetPathRoot($output).TrimEnd('\','/')) { throw 'Keine Auslieferung in einen Laufwerksstamm.' }
    for($item=$output;$item;$item=Split-Path -Parent $item) {
        if((Test-Path -LiteralPath $item) -and ((Get-Item -LiteralPath $item -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Keine Auslieferung über Verknüpfungen.' }
        if($item -eq [IO.Path]::GetPathRoot($item)) { break }
    }
    New-Item -ItemType Directory -Path $output -Force | Out-Null
    $old=@(Get-ChildItem -LiteralPath $output -Filter 'KnuddelsQuickKeys-Setup.exe' -Force)
    foreach($file in $old) { Assert-QuickKeysInstaller -LiteralPath $file.FullName }
    $stage=Join-Path $output ('.quickkeys-ready-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        $name="KnuddelsQuickKeys-Setup.exe"
        $candidate=Join-Path $stage $name
        $target=Join-Path $output $name
        Copy-Item -LiteralPath $Source -Destination $candidate
        $hash=(Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
        if((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash -ne $hash) { throw 'Bereitstellungskopie ist verändert; bisherige Auslieferung bleibt erhalten.' }
        Assert-QuickKeysInstaller -LiteralPath $candidate -Version $Version
        if(Test-Path -LiteralPath $target) {
            [IO.File]::Replace($candidate,$target,(Join-Path $stage 'previous.exe'))
        } else { [IO.File]::Move($candidate,$target) }
        if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hash) { throw 'Bereitgestellte Auslieferung ist verändert.' }
        foreach($file in $old) { if($file.FullName -ne $target) { Move-QuickKeysToRecycleBin -LiteralPath $file.FullName -AllowedRoot $output } }
        Write-Host "Geprüfte Auslieferung: $target"
        Write-Host "SHA-256: $hash"
        return $target
    } finally { Move-QuickKeysToRecycleBin -LiteralPath $stage -AllowedRoot $output }
}

Export-ModuleMember -Function Get-QuickKeysPaths,Move-QuickKeysToRecycleBin,Assert-QuickKeysInstaller,Publish-QuickKeysInstaller
