; Windows-Installer für KCode Studio. Paketierungsquellen und Ausgabe liegen unter build/kcode-studio/ im
; Repository-Stamm; build.ps1 übergibt den aufgelösten Ordner als BuildRoot.
#ifndef MyAppVersion
  #error Produktversion muss vom Build übergeben werden.
#endif
#ifndef BuildRoot
  #error Build-Ordner build/kcode-studio muss vom Build übergeben werden.
#endif

[Setup]
AppId={{F11345C7-B0C6-431A-8D20-0DECD0594C78}
AppName=KCode Studio
AppVersion={#MyAppVersion}
AppPublisher=KCode Studio
AppPublisherURL=https://github.com/PolaroidK
AppSupportURL=https://github.com/PolaroidK/Knuddels/issues
AppUpdatesURL=https://github.com/PolaroidK/Knuddels/releases
VersionInfoVersion=1.0.0.0
VersionInfoProductName=KCode Studio
VersionInfoDescription=Setup für KCode Studio
DefaultDirName={autopf}\KCode Studio
DefaultGroupName=KCode Studio
AllowNoIcons=yes
OutputDir={#BuildRoot}\package
OutputBaseFilename=KCode-Studio-Setup
SetupIconFile=assets\kcode-studio.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\KCode-Studio.exe
UninstallDisplayName=KCode Studio

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "Desktopverknüpfung erstellen"; GroupDescription: "Zusätzliche Verknüpfungen:"

[Files]
Source: "{#BuildRoot}\installer-input-release\KCode-Studio.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BuildRoot}\installer-input-release\README.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BuildRoot}\installer-input-release\LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BuildRoot}\installer-input-release\dotnet-LICENSE.TXT"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BuildRoot}\installer-input-release\dotnet-THIRD-PARTY-NOTICES.TXT"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BuildRoot}\installer-input-release\windowsdesktop-LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\KCode Studio"; Filename: "{app}\KCode-Studio.exe"; Check: not IsIsolatedTest
Name: "{autodesktop}\KCode Studio"; Filename: "{app}\KCode-Studio.exe"; Tasks: desktopicon; Check: not IsIsolatedTest

[Run]
Filename: "{app}\KCode-Studio.exe"; Description: "KCode Studio starten"; Flags: nowait postinstall skipifsilent; Check: not IsIsolatedTest

[Code]
function IsIsolatedTest: Boolean;
begin
  Result := ExpandConstant('{param:KCODETEST|0}') = '1';
end;

function InitializeSetup: Boolean;
begin
  Result := IsAdminInstallMode or IsIsolatedTest;
  if IsIsolatedTest then begin
    Result := (not IsAdminInstallMode) and
      (not RegKeyExists(HKCU64, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1')) and
      (not RegKeyExists(HKLM64, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1'));
  end;
end;
