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

function Get-AetMsiProperties {
    <# Liest ProductName, ProductVersion und Manufacturer aus der Property-Tabelle einer MSI (nur lesend). #>
    param([Parameter(Mandatory)][string]$LiteralPath)
    $installer=New-Object -ComObject WindowsInstaller.Installer
    $database=$null
    try {
        $database=$installer.GetType().InvokeMember('OpenDatabase','InvokeMethod',$null,$installer,@($LiteralPath,0))
        $result=@{}
        foreach($name in 'ProductName','ProductVersion','Manufacturer') {
            $view=$database.GetType().InvokeMember('OpenView','InvokeMethod',$null,$database,@("SELECT Value FROM Property WHERE Property='$name'"))
            [void]$view.GetType().InvokeMember('Execute','InvokeMethod',$null,$view,$null)
            $record=$view.GetType().InvokeMember('Fetch','InvokeMethod',$null,$view,$null)
            $result[$name]=if($record) { [string]$record.GetType().InvokeMember('StringData','GetProperty',$null,$record,@([int]1)) } else { '' }
            [void]$view.GetType().InvokeMember('Close','InvokeMethod',$null,$view,$null)
            if($record) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($record) }
            [void][Runtime.InteropServices.Marshal]::ReleaseComObject($view)
        }
        return $result
    } catch { throw "Keine lesbare MSI: $LiteralPath" }
    finally {
        if($database) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($database) }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($installer)
        # Erst nach der Freigabe aller COM-Objekte schließt Windows Installer die Datei; sonst bleibt sie für
        # das anschließende Verschieben oder Ersetzen gesperrt.
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
    }
}

function Assert-AetInstaller {
    param([string]$LiteralPath,[string]$Version)
    $file=Get-Item -LiteralPath $LiteralPath -Force
    if($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Ungültiger Installerpfad.' }
    $release=Get-AetRelease
    $properties=Get-AetMsiProperties -LiteralPath $file.FullName
    if($properties.ProductName -cne $release.Product -or $properties.Manufacturer -cne $release.Company -or ($Version -and $properties.ProductVersion -cne $Version)) { throw 'Installeridentität oder Produktversion weicht ab.' }
}

function Invoke-AetNativeTest {
    param([string]$Executable,[string]$ExtractionDirectory)
    $previous=$env:DOTNET_BUNDLE_EXTRACT_BASE_DIR
    $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=[IO.Path]::GetFullPath($ExtractionDirectory)
    try {
        $process=Start-Process -FilePath $Executable -ArgumentList '--native-selftest' -WindowStyle Hidden -Wait -PassThru
        if($process.ExitCode -ne 0) { throw 'Native Windows-/Icon-Prüfung fehlgeschlagen.' }
    } finally { $env:DOTNET_BUNDLE_EXTRACT_BASE_DIR=$previous }
}

Export-ModuleMember -Function Get-AetPaths,Get-AetRelease,Remove-AetPath,Assert-AetInstaller,Invoke-AetNativeTest
