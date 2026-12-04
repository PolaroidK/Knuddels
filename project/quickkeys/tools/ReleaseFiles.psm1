#requires -Version 7.0
Set-StrictMode -Version Latest

function Get-QuickKeysPaths {
    <# Bereichswurzel project/quickkeys, Repository-Stamm und build/quickkeys/ – aufgelöst relativ zu diesem Modul, nie zum Aufrufverzeichnis. #>
    $area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
    $repository=[IO.Path]::GetFullPath((Join-Path $area '../..'))
    [pscustomobject]@{
        AreaRoot=$area
        RepositoryRoot=$repository
        BuildRoot=(Join-Path $repository 'build/quickkeys')
    }
}

function Remove-QuickKeysPath {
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

function Get-QuickKeysRelease {
    <# Versionsstelle und Auslieferungsname aus Directory.Build.props der Bereichswurzel (Baustein windows-release). #>
    [xml]$props=Get-Content -LiteralPath (Join-Path (Get-QuickKeysPaths).AreaRoot 'Directory.Build.props') -Raw
    $values=@{}
    foreach($name in 'Version','Product','ReleaseAsset') {
        $nodes=@($props.SelectNodes("/Project/PropertyGroup/$name"))
        if($nodes.Count -ne 1 -or -not $nodes[0].InnerText.Trim()) { throw "Directory.Build.props braucht genau eine Eigenschaft <$name>." }
        $values[$name]=$nodes[0].InnerText.Trim()
    }
    [pscustomobject]@{
        Version=$values.Version
        Product=$values.Product
        Asset=$values.ReleaseAsset.Replace('$(Version)',$values.Version)
    }
}

function Get-QuickKeysMsiProperty {
    <# Liest Eigenschaften aus der Property-Tabelle einer MSI, ohne sie zu installieren; gibt die Datei danach sofort frei. #>
    param([Parameter(Mandatory)][string]$LiteralPath,[Parameter(Mandatory)][string[]]$Name)
    $installer=New-Object -ComObject WindowsInstaller.Installer
    $database=$installer.OpenDatabase($LiteralPath,0)
    $result=@{}
    try {
        foreach($property in $Name) {
            $view=$database.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='$property'")
            try {
                [void]$view.Execute()
                $record=$view.Fetch()
                $result[$property]=if($record) { $record.StringData(1) } else { $null }
                if($record) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($record) }
            } finally {
                [void]$view.Close()
                [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view)
            }
        }
    } finally {
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($database)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($installer)
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
    }
    return $result
}

function Assert-QuickKeysInstaller {
    <# Prüft die MSI-Identität: Produktname, Hersteller Solvex, UpgradeCode und, falls angegeben, die Paketversion. #>
    param([string]$LiteralPath,[string]$Version)
    $file=Get-Item -LiteralPath $LiteralPath -Force
    if($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $file.Extension -ne '.msi') { throw 'Ungültiger Installerpfad.' }
    try {
        $info=Get-QuickKeysMsiProperty -LiteralPath $file.FullName -Name 'ProductName','Manufacturer','UpgradeCode','ProductVersion'
    } catch { throw 'Installeridentität oder Produktversion weicht ab.' }
    if($info.ProductName -cne 'Knuddels QuickKeys' -or $info.Manufacturer -cne 'Solvex' -or
       $info.UpgradeCode -ne '{867EA90E-30C1-437F-B220-6E05752DAF5A}' -or ($Version -and $info.ProductVersion -cne $Version)) {
        throw 'Installeridentität oder Produktversion weicht ab.'
    }
}

Export-ModuleMember -Function Get-QuickKeysPaths,Get-QuickKeysRelease,Get-QuickKeysMsiProperty,Remove-QuickKeysPath,Assert-QuickKeysInstaller