#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
# Pfade relativ zur eigenen Skriptlage: project/emulator/project/Emulator/launcher → Bereichswurzel → Repository-Stamm.
$emulator=Split-Path -Parent $PSScriptRoot
$repository=[IO.Path]::GetFullPath((Join-Path $emulator '../../../..'))
$buildRoot=[IO.Path]::GetFullPath((Join-Path $repository 'build/emulator'))
$target=[IO.Path]::GetFullPath((Join-Path $buildRoot ('installation-test-'+[guid]::NewGuid().ToString('N'))))
if(-not $target.StartsWith($buildRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Ungültiger Testpfad.'}
$package=Get-Content -LiteralPath (Join-Path $emulator 'package.json') -Raw | ConvertFrom-Json
$version=$package.displayVersion
function Find-Installation {
    foreach($location in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*')){
        Get-ItemProperty -Path $location -ErrorAction SilentlyContinue | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -match 'Knuddels.*Emulator|K-UserAppEmulator' }
    }
}
if(@(Find-Installation).Count){throw 'Eine vorhandene Emulator-Installation wird nicht überschrieben.'}
if(@(Get-Process -Name K-UserAppEmulator -ErrorAction SilentlyContinue).Count){throw 'Ein laufender Emulator wird nicht für den Installationstest beendet.'}
$shortcutPaths=@((Join-Path ([Environment]::GetFolderPath('Desktop')) 'K-UserAppEmulator.lnk'),(Join-Path ([Environment]::GetFolderPath('Programs')) 'K-UserAppEmulator.lnk'))
if(@($shortcutPaths | Where-Object { Test-Path -LiteralPath $_ }).Count){throw 'Eine vorhandene Verknüpfung wird nicht überschrieben.'}
$setup=Join-Path $buildRoot "desktop-package/K-UserAppEmulator-Setup-$version.exe"
if(-not (Test-Path -LiteralPath $setup)){throw "Zuerst npm run build ausführen: $setup fehlt."}
$installer=Start-Process -FilePath $setup -ArgumentList @('/S',('/D='+$target)) -WindowStyle Hidden -PassThru -Wait
if($installer.ExitCode -ne 0){throw "Installation fehlgeschlagen: $($installer.ExitCode)"}
$exe=Join-Path $target 'K-UserAppEmulator.exe'
$uninstaller=Join-Path $target 'Uninstall K-UserAppEmulator.exe'
$entryPath=$null
try {
    if(-not (Test-Path -LiteralPath $exe)){throw 'Installierte EXE fehlt.'}
    $metadata=[Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    if($metadata.ProductName -ne 'K-UserAppEmulator' -or $metadata.ProductVersion -ne $version){throw 'Installierte Produktmetadaten stimmen nicht.'}
    $entries=@(Find-Installation)
    if($entries.Count -ne 1 -or $entries[0].DisplayName -ne 'K-UserAppEmulator' -or $entries[0].DisplayVersion -ne $version -or $entries[0].PSChildName -ne $package.build.nsis.guid){throw 'Windows-Deinstallationseintrag stimmt nicht.'}
    $entryPath=$entries[0].PSPath
    foreach($shortcut in $shortcutPaths){
        if(-not (Test-Path -LiteralPath $shortcut)){throw 'Programmverknüpfung fehlt.'}
        $link=(New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
        if($link.TargetPath -ne $exe -or -not $link.IconLocation.Contains('assets\emulator-icon.ico')){throw 'Verknüpfungsziel oder Icon stimmt nicht.'}
    }
    if(-not (Test-Path -LiteralPath (Join-Path $target 'LICENSE.electron.txt')) -or -not (Test-Path -LiteralPath (Join-Path $target 'LICENSES.chromium.html'))){throw 'Laufzeitlizenzen fehlen.'}
    $previousExecutable=$env:EMULATOR_TEST_EXECUTABLE
    try {
        $env:EMULATOR_TEST_EXECUTABLE=$exe
        & node (Join-Path $emulator 'test/desktop-integration.test.js')
        if($LASTEXITCODE -ne 0){throw 'Die installierte Anwendung besteht den nativen Funktionstest nicht.'}
    } finally { $env:EMULATOR_TEST_EXECUTABLE=$previousExecutable }
} finally {
    if(Test-Path -LiteralPath $uninstaller){
        $removed=Start-Process -FilePath $uninstaller -ArgumentList @('/S') -WindowStyle Hidden -PassThru -Wait
        if($removed.ExitCode -ne 0){throw "Deinstallation fehlgeschlagen: $($removed.ExitCode)"}
    }
}
for($attempt=0;$attempt -lt 50 -and (Test-Path -LiteralPath $exe);$attempt++){Start-Sleep -Milliseconds 200}
if((Test-Path -LiteralPath $exe) -or ($entryPath -and (Test-Path -LiteralPath $entryPath)) -or @($shortcutPaths | Where-Object { Test-Path -LiteralPath $_ }).Count){throw 'Die Testinstallation wurde nicht vollständig entfernt.'}
if(Test-Path -LiteralPath $target){
    if($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted'){ Remove-Item -LiteralPath $target -Recurse -Force }
    else {
        Add-Type -AssemblyName Microsoft.VisualBasic
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($target,'OnlyErrorDialogs','SendToRecycleBin')
    }
}
Write-Host 'Installation, Metadaten, Verknüpfungen, Icon, Lizenzen, native Funktionen und Deinstallation bestanden.'
