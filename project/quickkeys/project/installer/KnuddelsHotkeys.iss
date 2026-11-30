; Installationspaket für Knuddels QuickKeys.
; Die Publish-EXE ist ausschließlich ein internes Paketierungsartefakt.
; Die weitergebbare Auslieferung ist diese Setup-EXE.
; Relative Pfade gelten ab diesem Skriptordner; temporäre Ausgaben liegen im
; Repository-Stamm unter build\quickkeys\ (vier Ebenen über diesem Ordner).

#define AppName "Knuddels QuickKeys"
#ifndef AppVersion
  #error Produktversion muss vom Build übergeben werden.
#endif
#define AppPublisher "Polaroid"
#define AppExeName "KnuddelsQuickKeys.exe"
#ifndef AppSourceExe
  #define AppSourceExe "..\..\..\..\build\quickkeys\installer-input-release\KnuddelsQuickKeys.exe"
#endif

[Setup]
AppId={{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://github.com/PolaroidK
AppSupportURL=https://github.com/PolaroidK/Knuddels/issues
AppUpdatesURL=https://github.com/PolaroidK/Knuddels/releases
VersionInfoVersion=1.0.0.0
VersionInfoProductName={#AppName}
VersionInfoDescription=Setup für {#AppName}
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputDir=..\..\..\..\build\quickkeys\package
OutputBaseFilename=KnuddelsQuickKeys-Setup
SetupIconFile=..\src\knuddels_hotkeys\assets\app-quickkeys-wpf.ico
WizardSmallImageFile=..\src\knuddels_hotkeys\assets\app-quickkeys-wpf.png
WizardImageFile=..\..\..\..\build\quickkeys\branding\setup-wizard.png
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
; Die Verknüpfung gehört bewusst dem angemeldeten Nutzer, nicht allen Nutzern.
; Das Setup wird erhöht ausgeführt, damit die Anmelde-Aufgabe eingerichtet wird.
UsedUserAreasWarning=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\app-quickkeys-wpf.ico
UninstallDisplayName={#AppName}
Uninstallable=yes
CreateUninstallRegKey=yes
; Das Setup aktualisiert diese Anwendung selbst. Beim Update darf keine
; Fehlermeldung erscheinen, nur weil die Tray-Instanz noch ihre EXE verwendet.
CloseApplications=force
; Beim Rebranding muss ein Update auch die zuvor ausgelieferte EXE beenden.
CloseApplicationsFilter={#AppExeName},KnuddelsHotkeys.exe
RestartApplications=no

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Files]
Source: "{#AppSourceExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\src\knuddels_hotkeys\assets\app-quickkeys-wpf.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\..\..\build\quickkeys\installer-input-release\dotnet-LICENSE.TXT"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\..\..\build\quickkeys\installer-input-release\dotnet-THIRD-PARTY-NOTICES.TXT"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\..\..\build\quickkeys\installer-input-release\windowsdesktop-LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
; Die Hilfsdatei wird nur für die erhöhte Aufgabenregistrierung entpackt und
; nach dem Setup wieder entfernt. Sie darf nie auf den Build-Ordner zeigen.
Source: "..\tools\install-admin-autostart.ps1"; DestDir: "{tmp}"; Flags: deleteafterinstall

[InstallDelete]
; Der frühere EXE-Name darf nach einem Update nicht als zweite
; Startmöglichkeit zurückbleiben. Das Ziel ist fest auf den alten
; Installationsbestand begrenzt.
Type: files; Name: "{app}\KnuddelsHotkeys.exe"
Type: filesandordirs; Name: "{app}\_internal"
; Version 1.3.0 legte den Link wegen des Admin-Setups auf dem öffentlichen
; Desktop ab. Beim Update darf keine zweite, geschützte Verknüpfung bleiben.
Type: files; Name: "{commondesktop}\{#AppName}.lnk"

[Icons]
; Der Eintrag gehört bewusst ins persönliche Startmenü. `{autoprograms}` kann
; bei einem erhöhten Setup auf einen anderen Programmbereich aufgelöst werden.
Name: "{userprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\app-quickkeys-wpf.ico"
; Eine direkt sichtbare Verknüpfung gehört zum Produkt. Sie zeigt auf die
; installierte EXE und darf vom Nutzer anschließend frei verschoben werden.
Name: "{userdesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\app-quickkeys-wpf.ico"

[Run]
Filename: "{app}\{#AppExeName}"; Description: "{#AppName} starten"; Flags: nowait postinstall skipifsilent

[Code]
procedure RegisterAutostartTask();
var
  ResultCode: Integer;
  Parameters: String;
begin
  Parameters := '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' +
    ExpandConstant('{tmp}\install-admin-autostart.ps1') + '" -ExecutablePath "' +
    ExpandConstant('{app}\{#AppExeName}') + '"';
  if not Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
      Parameters, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    RaiseException('Die Autostart-Aufgabe konnte nicht eingerichtet werden.');
  if ResultCode <> 0 then
    RaiseException('Die Autostart-Aufgabe konnte nicht eingerichtet werden (Fehler ' +
      IntToStr(ResultCode) + ').');
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    RegisterAutostartTask();
end;
