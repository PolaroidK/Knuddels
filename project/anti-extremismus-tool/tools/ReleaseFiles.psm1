#requires -Version 7.0
Set-StrictMode -Version Latest

function Get-AetPaths {
    <# Bereichswurzel project/anti-extremismus-tool, Repository-Stamm und build/anti-extremismus-tool/ –
       aufgelöst relativ zu diesem Modul (project/anti-extremismus-tool/tools/), nie zum Aufrufverzeichnis. #>
    $area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
    $repository=[IO.Path]::GetFullPath((Join-Path $area '../..'))
    [pscustomobject]@{
        AreaRoot=$area
        RepositoryRoot=$repository
        BuildRoot=[IO.Path]::GetFullPath((Join-Path $repository 'build/anti-extremismus-tool'))
    }
}

function Remove-AetPath {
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

function Get-AetRelease {
    <# Versionsstelle und Produktdaten aus Directory.Build.props: Version, Product, Company und der Asset-Name
       <ReleaseAsset> mit eingesetzter Version (Baustein windows-release). #>
    [xml]$properties=Get-Content -LiteralPath (Join-Path (Get-AetPaths).AreaRoot 'Directory.Build.props') -Raw
    function Get-Value([string]$Name) {
        $nodes=@($properties.SelectNodes("/Project/PropertyGroup/$Name"))
        if($nodes.Count -ne 1 -or -not $nodes[0].InnerText.Trim()) { throw "Directory.Build.props braucht genau eine Eigenschaft <$Name>." }
        $nodes[0].InnerText.Trim()
    }
    $version=Get-Value 'Version'
    [pscustomobject]@{
        Version=$version
        Product=Get-Value 'Product'
        Company=Get-Value 'Company'
        AssetTemplate=Get-Value 'ReleaseAsset'
        Asset=(Get-Value 'ReleaseAsset').Replace('$(Version)',$version)
    }
}

Export-ModuleMember -Function Get-AetPaths,Get-AetRelease,Remove-AetPath
