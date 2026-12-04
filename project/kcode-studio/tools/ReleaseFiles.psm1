#requires -Version 7.0
Set-StrictMode -Version Latest

# Bereichswurzel project/kcode-studio (eine Ebene über tools/) und Repository-Stamm (zwei weitere Ebenen).
$script:AreaRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$script:RepositoryRoot=[IO.Path]::GetFullPath((Join-Path $script:AreaRoot '../..'))
# UpgradeCode des WiX-Installers (installer/Package.wxs); er kennzeichnet eigene MSI-Dateien.
$script:UpgradeCode='{F07EDAD1-FC94-47D1-B037-9E3AE85AFDA8}'

function Get-KCodeAreaRoot { return $script:AreaRoot }
function Get-KCodeRepositoryRoot { return $script:RepositoryRoot }

function Get-KCodeBuildRoot {
    <# Temporäre Ausgaben des Bereichs liegen ausschließlich unter build/kcode-studio/ im Repository-Stamm. #>
    return [IO.Path]::GetFullPath((Join-Path $script:RepositoryRoot 'build/kcode-studio'))
}

function Get-KCodeProductData {
    <# Versionsstelle und Produktdaten aus Directory.Build.props (Baustein windows-release). #>
    [xml]$props=Get-Content -LiteralPath (Join-Path $script:AreaRoot 'Directory.Build.props') -Raw
    $values=@{}
    foreach($name in 'Version','Company','Product','ReleaseAsset') {
        $nodes=@($props.SelectNodes("/Project/PropertyGroup/$name"))
        if($nodes.Count -ne 1 -or -not $nodes[0].InnerText.Trim()) { throw "Directory.Build.props braucht genau eine Eigenschaft <$name>." }
        $values[$name]=$nodes[0].InnerText.Trim()
    }
    if($values.Version -notmatch '^\d+\.\d+$') { throw 'Produktversion im Format <Major>.<Minor> erwartet.' }
    return [pscustomobject]@{
        Version=$values.Version
        Company=$values.Company
        Product=$values.Product
        ReleaseAsset=$values.ReleaseAsset.Replace('$(Version)',$values.Version)
    }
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

function Get-KCodeMsiProperties {
    <# Liest ProductName, Manufacturer, ProductVersion und UpgradeCode schreibgeschützt aus der Property-Tabelle einer MSI.
       Eine Datei, die keine MSI-Datenbank ist, liefert $null. #>
    param([Parameter(Mandatory)][string]$LiteralPath)
    # Relative Pfade gelten gegenüber dem PowerShell-Ort, nicht gegenüber dem Arbeitsverzeichnis des Prozesses.
    $path=(Get-Item -LiteralPath $LiteralPath -Force).FullName
    $installer=New-Object -ComObject WindowsInstaller.Installer
    $database=$null
    try {
        try { $database=$installer.OpenDatabase($path,0) } catch { return $null }
        if(-not $database) { return $null }
        $result=@{}
        foreach($name in 'ProductName','Manufacturer','ProductVersion','UpgradeCode') {
            $view=$database.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='$name'")
            try {
                [void]$view.Execute()
                $record=$view.Fetch()
                $result[$name]=if($record) { [string]$record.StringData(1) } else { '' }
                if($record) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($record) }
            } finally { [void]$view.Close(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($view) }
        }
        return [pscustomobject]$result
    } finally {
        if($database) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($database) }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($installer)
        # Die MSI-Datenbank bleibt bis zur Freigabe des COM-Objekts gesperrt; Ersetzen und Löschen folgen direkt.
        [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    }
}

function Assert-KCodeInstaller {
    <# Eigene MSI: UpgradeCode, Produktname „KCode Studio“, Hersteller Solvex und auf Wunsch die Produktversion. #>
    param([string]$LiteralPath,[string]$Version)
    $file=Get-Item -LiteralPath $LiteralPath -Force
    if($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Ungültiger Installerpfad.' }
    $info=Get-KCodeMsiProperties -LiteralPath $file.FullName
    if(-not $info -or $info.UpgradeCode -ne $script:UpgradeCode -or $info.ProductName -cne 'KCode Studio' -or $info.Manufacturer -cne 'Solvex') { throw 'Installeridentität weicht ab.' }
    if($Version -and $info.ProductVersion -notmatch ('^'+[regex]::Escape($Version)+'(\.0)*$')) { throw 'Produktversion des Installers weicht ab.' }
}

Export-ModuleMember -Function Get-KCodeAreaRoot,Get-KCodeRepositoryRoot,Get-KCodeBuildRoot,Get-KCodeProductData,Remove-KCodePath,Get-KCodeMsiProperties,Assert-KCodeInstaller
