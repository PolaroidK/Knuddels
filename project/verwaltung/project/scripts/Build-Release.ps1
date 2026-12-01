[CmdletBinding()]
param([string]$FirebaseConfigPath, [switch]$PreviewPackage)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $repositoryRoot
try {
    if (!$FirebaseConfigPath -and !$PreviewPackage) { throw 'Für einen nutzbaren Installer FirebaseConfigPath angeben. Ein ausdrücklich getrenntes Prüfpaket entsteht mit -PreviewPackage.' }
    if ($FirebaseConfigPath -and $PreviewPackage) { throw 'Produktive Verbindung und Vorschaupaket dürfen nicht kombiniert werden.' }
    & (Join-Path $PSScriptRoot 'Test-Repository.ps1')
    $configDirectory = Join-Path $repositoryRoot '../../build/verwaltung/config'
    $clientPath = Join-Path $configDirectory 'firebase-client.json'
    if (!$FirebaseConfigPath -and (Test-Path -LiteralPath $clientPath)) {
        throw 'Ein vorheriger Client-Build liegt vor. Gib die externe Clientdatei ausdrücklich an oder verschiebe build/verwaltung/config im Repository-Stamm in den Papierkorb, um ohne Clientverbindung zu bauen.'
    }
    if ($FirebaseConfigPath) {
        $sourcePath = (Resolve-Path -LiteralPath $FirebaseConfigPath).Path
        if ($sourcePath -eq $clientPath) { throw 'Die Quelle muss außerhalb von build/verwaltung/config im Repository-Stamm liegen.' }
        $inputConfig = Get-Content -LiteralPath $sourcePath -Raw | ConvertFrom-Json
        if (!$inputConfig.ApiKey -or $inputConfig.ApiKey.StartsWith('DEIN') -or $inputConfig.ProjectId -cne 'radio-mischwerk' -or $inputConfig.DatabaseId -cne '(default)') { throw 'Die Clientdatei ist unvollständig oder gehört nicht zum freigegebenen Projekt.' }
        # Ausschließlich öffentliche Clientfelder übernehmen, niemals Konten oder Sitzungen.
        New-Item -ItemType Directory -Path $configDirectory -Force | Out-Null
        [ordered]@{ ApiKey = $inputConfig.ApiKey; ProjectId = $inputConfig.ProjectId; DatabaseId = $inputConfig.DatabaseId; StorageBucket = $inputConfig.StorageBucket } | ConvertTo-Json | Set-Content -LiteralPath $clientPath -Encoding utf8
    }
    $publishPath = Join-Path $repositoryRoot ('../../build/verwaltung/publish-' + [Guid]::NewGuid().ToString('N'))
    & dotnet publish project/MischWerk.Verwaltung/MischWerk.Verwaltung.csproj -c Release -r win-x64 --self-contained true --no-restore -p:DebugType=None -p:DebugSymbols=false -o $publishPath
    if ($LASTEXITCODE -ne 0) { throw 'Selbstständiger Windows-x64-Publish fehlgeschlagen.' }
    foreach ($file in @('MischWerk.Verwaltung.exe', 'MischWerk.Verwaltung.Core.dll', 'MischWerk-Verwaltung.ico', 'PresentationFramework.dll', 'LICENSE.txt', 'ThirdPartyNotices.txt', 'Lizenzen/DRITTKOMPONENTEN.md', 'Lizenzen/WPF-LICENSE.txt')) {
        if (!(Test-Path -LiteralPath (Join-Path $publishPath $file))) { throw "Paketdatei fehlt: $file" }
    }
    if (@(Get-ChildItem -LiteralPath $publishPath -Recurse -File | Where-Object { $_.Name -match '(?i)(session|\.pfx$|\.pem$|\.pdb$|Tests\.dll$|\.cs$|\.csproj$)' }).Count -gt 0) { throw 'Entwicklungs- oder Sitzungsdateien im Paket gefunden.' }
    $process = Start-Process -FilePath (Join-Path $publishPath 'MischWerk.Verwaltung.exe') -ArgumentList '--check-installation' -PassThru -WindowStyle Hidden
    if (!$process.WaitForExit(30000)) { $process.Kill(); throw 'Der Paketstart hat das Zeitlimit überschritten.' }
    if ($process.ExitCode -ne 0) { throw 'Der Paketstart mit echter WPF-Laufzeit ist fehlgeschlagen.' }
    $projectFile = [xml](Get-Content project/Directory.Build.props -Raw)
    $version = $projectFile.Project.PropertyGroup.Version
    $compiler = & (Join-Path $PSScriptRoot 'Prepare-InstallerCompiler.ps1')
    $outputPath = Join-Path $repositoryRoot ('../../build/verwaltung/setup-' + [Guid]::NewGuid().ToString('N'))
    $testOutputPath = Join-Path $outputPath 'test'
    New-Item -ItemType Directory -Path $testOutputPath -Force | Out-Null
    $definition = Join-Path $repositoryRoot 'project/installer/MischWerk-Verwaltung.iss'
    & $compiler '/Q' "/DAppVersion=$version" "/DPublishDir=$publishPath" "/DOutputPath=$outputPath" $definition
    if ($LASTEXITCODE -ne 0) { throw 'Installer-Kompilierung fehlgeschlagen.' }
    & $compiler '/Q' '/DTestBuild' "/DAppVersion=$version" "/DPublishDir=$publishPath" "/DOutputPath=$testOutputPath" $definition
    if ($LASTEXITCODE -ne 0) { throw 'Isolierter Prüfinstaller konnte nicht erzeugt werden.' }
    $filename = "MischWerk-Verwaltung-Setup-$version.exe"
    & (Join-Path $PSScriptRoot 'Test-Installer.ps1') -InstallerPath (Join-Path $testOutputPath $filename) -PublishDirectory $publishPath
    $releaseStaging = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '../../build/verwaltung/release'))
    # Die Paketstufe enthält danach ausschließlich den gerade geprüften Installer, keine alten oder fremden Setup-EXEs.
    if (Test-Path -LiteralPath $releaseStaging) { Get-ChildItem -LiteralPath $releaseStaging -Force | Remove-Item -Recurse -Force }
    New-Item -ItemType Directory -Path $releaseStaging -Force | Out-Null
    $installer = Join-Path $releaseStaging $filename
    $stagedInstaller = Join-Path $outputPath $filename
    if ([Diagnostics.FileVersionInfo]::GetVersionInfo($stagedInstaller).ProductVersion.Trim() -cne $version) { throw 'Produktversion und Installer stimmen nicht überein.' }
    Copy-Item -LiteralPath $stagedInstaller -Destination $installer -Force
    if ((Get-FileHash -LiteralPath $installer).Hash -cne (Get-FileHash -LiteralPath $stagedInstaller).Hash) { throw 'Die fertige Installerkopie weicht ab.' }
    $sourceFiles = @(Get-ChildItem project -Recurse -File) + @(Get-Item ../../README.md,../../AGENTS.md,../../agent-rules.json,UEBERBLICK.md,CHANGELOG.md,THIRD_PARTY_NOTICES.md,global.json,.gitignore,.gitattributes,../../.github/workflows/verwaltung-ci.yml,../../project/tools/Publish-WindowsInstaller.ps1)
    $sourceHashes = foreach ($file in ($sourceFiles | Sort-Object FullName)) { [ordered]@{ path=[IO.Path]::GetRelativePath($repositoryRoot,$file.FullName).Replace('\','/'); sha256=(Get-FileHash -LiteralPath $file.FullName).Hash } }
    [ordered]@{ ProductVersion=$version; InstallerSHA256=(Get-FileHash -LiteralPath $installer).Hash; PreviewPackage=[bool]$PreviewPackage; Sources=@($sourceHashes) } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $repositoryRoot '../../build/verwaltung/source-evidence.json') -Encoding utf8
    Write-Output "Geprüfter Windows-Installer: $installer"
}
finally { Pop-Location }
