#define AppVersion "1.1"
#ifndef PublishDir
  #error PublishDir muss auf den zuvor geprüften Publish-Ordner zeigen.
#endif

[Setup]
AppId={{9E87C1D6-EEB0-4CC5-BB93-56AC18A4B293}
AppName=MischWerk Musikredaktion
AppVersion={#AppVersion}
AppPublisher=Radio MischWerk
AppPublisherURL=https://github.com/PolaroidK
AppSupportURL=https://github.com/PolaroidK/Knuddels/issues
AppUpdatesURL=https://github.com/PolaroidK/Knuddels/releases
VersionInfoVersion=1.1.0.0
VersionInfoProductName=MischWerk Musikredaktion
VersionInfoDescription=Setup für MischWerk Musikredaktion
DefaultDirName={localappdata}\Programs\MischWerk Musikredaktion
DefaultGroupName=MischWerk Musikredaktion
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19045
WizardStyle=modern
SetupIconFile=..\MischWerk.Musikredaktion\Assets\MischWerk-Freigestellt.ico
UninstallDisplayIcon={app}\MischWerk.Musikredaktion.exe
UninstallDisplayName=MischWerk Musikredaktion
OutputDir=..\..\..\..\build\musikredaktion\installer
OutputBaseFilename=MischWerk-Musikredaktion-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
CloseApplicationsFilter=MischWerk.Musikredaktion.exe
RestartApplications=no

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "Desktopverknüpfung erstellen"; Flags: unchecked

[Files]
Source: "{#PublishDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.pdb"

[InstallDelete]
; Diese Datei gehört zum Programmpaket. Eine Vorschau ohne Client darf keine alte gebündelte Verbindung behalten.
Type: files; Name: "{app}\Einrichtung\firebase-client.json"

[UninstallDelete]
; Prozesssperre der mitgelieferten Runtime; keine Benutzerdaten.
Type: files; Name: "{app}\Ramp.lock"

[Icons]
Name: "{autoprograms}\MischWerk Musikredaktion"; Filename: "{app}\MischWerk.Musikredaktion.exe"; IconFilename: "{app}\MischWerk-Musikredaktion.ico"; Check: not WizardNoIcons
Name: "{autodesktop}\MischWerk Musikredaktion"; Filename: "{app}\MischWerk.Musikredaktion.exe"; IconFilename: "{app}\MischWerk-Musikredaktion.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\MischWerk.Musikredaktion.exe"; Description: "MischWerk Musikredaktion starten"; Flags: nowait postinstall skipifsilent

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  AutostartValue: String;
begin
  if CurUninstallStep = usUninstall then
  begin
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run',
      'MischWerk Musikredaktion', AutostartValue) then
    begin
      if CompareText(AutostartValue, '"' + ExpandConstant('{app}\MischWerk.Musikredaktion.exe') + '" --tray') = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'MischWerk Musikredaktion');
    end;
  end;
end;
