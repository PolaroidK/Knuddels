; Windows installer for MyChannel Deploy. Values are supplied by build_exe.py.

#ifndef MyAppSource
  #error MyAppSource must point to the compiled MyChannel Deploy.exe
#endif

#ifndef MyAppOutput
  #define MyAppOutput "."
#endif

#ifndef MyAppIcon
  #error MyAppIcon must point to the MyChannel Deploy icon
#endif

#ifndef MyAppWizardImage
  #error MyAppWizardImage must point to the MyChannel Deploy wizard image
#endif

#ifndef MyAppVersion
  #error MyAppVersion must match the project version
#endif

#define MyAppName "MyChannel Deploy"
#define MyAppPublisher "BerlinAlexK93"
#define MyAppExeName "MyChannel Deploy.exe"

[Setup]
AppId={{D7B23B42-0C98-47CD-8A2A-DAC3072F53A1}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
SetupIconFile={#MyAppIcon}
WizardSmallImageFile={#MyAppWizardImage}
UninstallDisplayIcon={app}\{#MyAppExeName}
OutputDir={#MyAppOutput}
OutputBaseFilename=MyChannel Deploy Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
UsedUserAreasWarning=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Files]
Source: "{#MyAppSource}"; DestDir: "{app}"; Flags: ignoreversion

[InstallDelete]
; Clean up only the known former portable release, never user settings or profiles.
Type: files; Name: "{userdesktop}\Knuddels-Kram\MyChannel Deploy.exe"

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"

[Registry]
; Start in the notification area after the installing user's Windows sign-in.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "MyChannel Deploy"; ValueData: """{app}\{#MyAppExeName}"" --background"; Flags: uninsdeletevalue

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent
