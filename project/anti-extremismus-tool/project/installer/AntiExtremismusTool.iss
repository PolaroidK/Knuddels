#ifndef AppVersion
 #error AppVersion muss vom Build übergeben werden.
#endif
; Temporäre Ausgaben liegen im Repository-Stamm unter build\anti-extremismus-tool\ (relativ zu diesem Skript:
; project\anti-extremismus-tool\project\installer\). build.ps1 übergibt BuildRoot und PublishDir ausdrücklich.
#ifndef BuildRoot
 #define BuildRoot "..\..\..\..\build\anti-extremismus-tool"
#endif
#ifndef PublishDir
 #define PublishDir BuildRoot + "\installer-input"
#endif
[Setup]
AppId={{B143052B-D171-46F8-9CBA-32ED47DD786E}
AppName=AntiExtremismusTool (AET)
AppVersion={#AppVersion}
AppPublisher=BerlinAlexK93
AppPublisherURL=https://github.com/PolaroidK
AppSupportURL=https://github.com/PolaroidK/Knuddels/issues
AppUpdatesURL=https://github.com/PolaroidK/Knuddels/releases
DefaultDirName={autopf}\AntiExtremismusTool
DefaultGroupName=AntiExtremismusTool
UsePreviousAppDir=no
DisableProgramGroupPage=yes
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.22000
WizardStyle=modern
SetupIconFile=..\assets\aet.ico
UninstallDisplayIcon={app}\AntiExtremismusTool.exe
UninstallDisplayName=AntiExtremismusTool (AET)
OutputDir={#BuildRoot}\package
OutputBaseFilename=AntiExtremismusTool-Setup-{#AppVersion}
VersionInfoVersion=1.0.0.0
VersionInfoProductName=AntiExtremismusTool
VersionInfoDescription=AntiExtremismusTool Setup
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
CloseApplicationsFilter=AntiExtremismusTool.exe,AntiExtremisTool.exe,Knuddels-Aussage.exe
RestartApplications=no
[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
[Tasks]
Name: "desktopicon"; Description: "Desktop-Verknüpfung erstellen"; Flags: unchecked
Name: "autostart"; Description: "Bei der Windows-Anmeldung im Infobereich starten"; Flags: checkedonce; Check: NotTest
[Files]
Source: "{#PublishDir}\AntiExtremismusTool.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\licenses\dotnet-LICENSE.txt"; DestDir: "{app}\Lizenzen"; Flags: ignoreversion
Source: "..\licenses\dotnet-ThirdPartyNotices.txt"; DestDir: "{app}\Lizenzen"; Flags: ignoreversion
[Icons]
Name: "{autoprograms}\AntiExtremismusTool"; Filename: "{app}\AntiExtremismusTool.exe"
Name: "{autodesktop}\AntiExtremismusTool"; Filename: "{app}\AntiExtremismusTool.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\AntiExtremismusTool.exe"; Description: "AntiExtremismusTool starten"; Flags: nowait postinstall skipifsilent
[UninstallRun]
Filename: "{sys}\schtasks.exe"; Parameters: "/Delete /TN ""AntiExtremismusTool (AET)"" /F"; Flags: runhidden waituntilterminated; RunOnceId: "DeleteAetAutostart"; Check: NotTest
[Code]
function NotTest: Boolean;
begin
  Result := ExpandConstant('{param:AETTEST|0}') <> '1';
end;
procedure CurStepChanged(CurStep: TSetupStep);
var Service, Folder, Definition, Trigger, Action: Variant; User: String;
begin
  if (CurStep = ssPostInstall) and NotTest then begin
    Service := CreateOleObject('Schedule.Service');
    Service.Connect();
    Folder := Service.GetFolder('\');
    if WizardIsTaskSelected('autostart') then begin
      User := GetEnv('USERDOMAIN') + '\' + GetUserNameString();
      Definition := Service.NewTask(0);
      Definition.RegistrationInfo.Author := 'BerlinAlexK93';
      Definition.RegistrationInfo.Description := 'AntiExtremismusTool bei der eigenen Windows-Anmeldung im Infobereich starten.';
      Definition.Principal.UserId := User;
      Definition.Principal.LogonType := 3;
      Definition.Principal.RunLevel := 1;
      Definition.Settings.ExecutionTimeLimit := 'PT0S';
      Definition.Settings.DisallowStartIfOnBatteries := False;
      Definition.Settings.StopIfGoingOnBatteries := False;
      Definition.Settings.MultipleInstances := 2;
      Trigger := Definition.Triggers.Create(9);
      Trigger.UserId := User;
      Action := Definition.Actions.Create(0);
      Action.Path := ExpandConstant('{app}\AntiExtremismusTool.exe');
      Action.Arguments := '--hidden';
      Action.WorkingDirectory := ExpandConstant('{app}');
      try
        Folder.RegisterTaskDefinition('AntiExtremismusTool (AET)', Definition, 6, User, '', 3);
      except
        RaiseException('Der Windows-Autostart konnte nicht eingerichtet werden. Die Anwendung ist installiert und kann über das Startmenü geöffnet werden.');
      end;
    end else begin
      try Folder.DeleteTask('AntiExtremismusTool (AET)', 0); except end;
    end;
    try Folder.DeleteTask('Knuddels-Aussage (KAT)', 0); except end;
    try Folder.DeleteTask('AntiExtremisTool (AET)', 0); except end;
  end;
end;
