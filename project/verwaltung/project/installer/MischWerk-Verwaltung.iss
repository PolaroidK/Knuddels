#ifndef AppVersion
  #error AppVersion fehlt.
#endif
#ifndef PublishDir
  #error PublishDir fehlt.
#endif
#ifndef OutputPath
  #error OutputPath fehlt.
#endif
#ifdef TestBuild
  #define ProductName "MischWerk Verwaltung Prüfinstallation"
  #define ProductId "MischWerk.Verwaltung.Installationstest"
#else
  #define ProductName "MischWerk Verwaltung"
  #define ProductId "{{6F4EA9CC-1261-494E-A768-96AA4B4503CC}"
#endif

[Setup]
AppId={#ProductId}
AppName={#ProductName}
AppVersion={#AppVersion}
AppPublisher=Radio MischWerk
VersionInfoVersion={#AppVersion}.0.0
VersionInfoProductName={#ProductName}
VersionInfoDescription=Setup für {#ProductName}
DefaultDirName={localappdata}\Programs\{#ProductName}
DefaultGroupName={#ProductName}
DisableProgramGroupPage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19045
WizardStyle=modern
SetupIconFile=..\MischWerk.Verwaltung\Assets\verwaltung.ico
UninstallDisplayIcon={app}\MischWerk-Verwaltung.ico
UninstallDisplayName={#ProductName}
OutputDir={#OutputPath}
OutputBaseFilename=MischWerk-Verwaltung-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
CloseApplicationsFilter=MischWerk.Verwaltung.exe
RestartApplications=no

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "Desktopverknüpfung erstellen"; Flags: unchecked

[Files]
Source: "{#PublishDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; Nur die mitgelieferte Verbindung ersetzen; persönliche Konfiguration bleibt erhalten.
Type: files; Name: "{app}\Einrichtung\firebase-client.json"

[Icons]
Name: "{group}\{#ProductName}"; Filename: "{app}\MischWerk.Verwaltung.exe"; IconFilename: "{app}\MischWerk-Verwaltung.ico"; Check: not WizardNoIcons
Name: "{autodesktop}\{#ProductName}"; Filename: "{app}\MischWerk.Verwaltung.exe"; IconFilename: "{app}\MischWerk-Verwaltung.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\MischWerk.Verwaltung.exe"; Description: "MischWerk Verwaltung starten"; Flags: nowait postinstall skipifsilent
