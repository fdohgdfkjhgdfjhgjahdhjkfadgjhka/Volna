[Setup]
AppId=Volna.Desktop
AppName=Волна
AppVersion=2.2.2
AppVerName=Волна 2.2.2
VersionInfoVersion=2.2.2.0
VersionInfoDescription=Установка приложения Волна
AppPublisher=Волна
DefaultDirName={localappdata}\Programs\Volna
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
DisableProgramGroupPage=yes
DisableDirPage=no
WizardStyle=modern
SetupIconFile=dist\Volna-2.2.2\resources\app\Volna.ico
UninstallDisplayIcon={app}\resources\app\Volna.ico
Compression=lzma2/fast
SolidCompression=yes
OutputDir=dist
OutputBaseFilename=Volna-2.2.2-Setup-x64
CloseApplications=no
UsePreviousAppDir=no
SetupMutex=VolnaSetup20
[Languages]
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"
[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; Flags: unchecked
[Files]
Source: "dist\Volna-2.2.2\*"; Excludes: "*.log,*.tmp,*.pdb,*.dmp"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
[Icons]
Name: "{userprograms}\Волна"; Filename: "{app}\Volna.exe"; WorkingDir: "{app}"; IconFilename: "{app}\resources\app\Volna.ico"; AppUserModelID: "Volna.Desktop"
Name: "{userdesktop}\Волна"; Filename: "{app}\Volna.exe"; WorkingDir: "{app}"; IconFilename: "{app}\resources\app\Volna.ico"; Tasks: desktopicon; Check: CanMakeShortcut; AppUserModelID: "Volna.Desktop"
[Run]
Filename: "{app}\Volna.exe"; Description: "Запустить Волну"; Flags: nowait postinstall skipifsilent
[Code]
function CanMakeShortcut: Boolean;
begin
 Result := not FileExists(ExpandConstant('{userdesktop}\Волна.lnk'));
end;













