#requires -Version 7.0
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$areaRoot=Split-Path -Parent $projectRoot
$metadata=Get-Content (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json
$project=Join-Path $projectRoot 'audio-engine/Mischwerk.AudioEngine.csproj'
dotnet restore $project --runtime win-x64 -p:SelfContained=true
if ($LASTEXITCODE -ne 0) { throw 'Audio-Laufzeitpakete konnten nicht wiederhergestellt werden.' }
dotnet publish $project -c Release -r win-x64 --self-contained true --no-restore -p:PublishSingleFile=true `
    -p:DebugType=None -p:DebugSymbols=false "-p:Version=$($metadata.shortVersion)" `
    "-p:AssemblyVersion=$($metadata.shortVersionWindows)" "-p:FileVersion=$($metadata.shortVersionWindows)" `
    --output (Join-Path $areaRoot '../../build/live-studio/audio-engine')
if ($LASTEXITCODE -ne 0) { throw 'Audiokomponente konnte nicht gebaut werden.' }
