#ifndef Payload
  #error Define Payload as the absolute directory containing the Windows client
#endif
#ifndef Prereqs
  #error Define Prereqs as the directory with the four verified vendor installers
#endif
#define Product "AmirWeb Tunnel"
#define Client "AmirWeb Tunnel.exe"
#define Build "1.2.0"

[Setup]
AppName={#Product}
AppVersion={#Build}
AppPublisher=AmirWeb Studio
AppPublisherURL=https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel
AppUpdatesURL=https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/latest
SetupArchitecture=x64
ArchitecturesAllowed=x64os
MinVersion=10.0
PrivilegesRequired=lowest
#ifdef TestRoot
AppId=AmirWebTunnel.PackageTest
DefaultDirName={#TestRoot}
CreateUninstallRegKey=no
UsePreviousAppDir=no
OutputBaseFilename=PackageTest
#else
AppId=studio.amirweb.tunnel.windows
DefaultDirName={localappdata}\Programs\AmirWeb Tunnel
OutputBaseFilename=AmirWeb-Tunnel-{#Build}-Windows-x64-Full
#endif
UninstallDisplayName={#Product}
UninstallDisplayIcon={app}\{#Client}
VersionInfoVersion={#Build}.1
VersionInfoCompany=AmirWeb Studio
VersionInfoDescription=AmirWeb Tunnel Setup
VersionInfoProductName={#Product}
SetupIconFile=AmirWeb.ico
WizardStyle=modern dark windows11
WizardSmallImageFile=..\android\res\mipmap-xxxhdpi\ic.png
WizardImageFile=..\android\res\mipmap-xxxhdpi\ic.png
WizardImageStretch=yes
WizardImageBackColor=$000000
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=yes
DisableFinishedPage=no
ShowLanguageDialog=no
OutputDir=.
Compression=lzma2
SolidCompression=no
CloseApplications=yes
CloseApplicationsFilter=AmirWeb Tunnel.exe,AmirWeb.Connection.exe
RestartApplications=no
ChangesAssociations=no
AllowCancelDuringInstall=yes

[LangOptions]
LanguageName=فارسی
LanguageID=$0429
LanguageCodePage=1256
RightToLeft=yes
DialogFontName=Tahoma
DialogFontSize=10

[Messages]
SetupAppTitle=نصب برنامه
SetupWindowTitle=نصب %1
UninstallAppTitle=حذف برنامه
UninstallAppFullTitle=حذف %1
ButtonBack=قبلی
ButtonNext=نصب
ButtonInstall=نصب
ButtonOK=تأیید
ButtonCancel=انصراف
ButtonYes=بله
ButtonNo=خیر
ButtonFinish=پایان
ExitSetupTitle=خروج از نصب
ExitSetupMessage=نصب هنوز تمام نشده است. می‌خواهید خارج شوید؟
WizardSelectTasks=نصب کامل AmirWeb Tunnel
SelectTasksDesc=ویندوز ۶۴ بیتی   •   نسخهٔ {#Build}
SelectTasksLabel2=با انتخاب «نصب»، برنامه و درایورهای لازم نصب می‌شوند. اگر ویندوز اجازهٔ مدیر خواست، نام ناشر را بررسی کنید. کانفیگ‌های فعلی حفظ می‌شوند.
WizardReady=آمادهٔ نصب
ReadyLabel2b=برای ادامه، «نصب» را بزنید.
WizardPreparing=آماده‌سازی نصب
PreparingDesc=در حال بررسی فایل‌های برنامه
WizardInstalling=نصب برنامه
InstallingLabel=تا پایان نصب صبر کنید.
StatusCreateDirs=ساخت پوشهٔ برنامه
StatusExtractFiles=کپی فایل‌های برنامه
StatusCreateIcons=ساخت میان‌برها
StatusCreateRegistryEntries=ثبت اطلاعات نصب
StatusSavingUninstall=ذخیرهٔ اطلاعات حذف برنامه
StatusRunProgram=پایان نصب
StatusRollback=بازگردانی تغییرات
FinishedHeadingLabel=نصب [name] تمام شد
FinishedLabel=برنامه و موتورهای اتصال آماده‌اند. کانفیگ را در AmirWeb Tunnel وارد کنید و روی اتصال بزنید.
FinishedLabelNoIcons=نصب برنامه با موفقیت انجام شد.
ClickFinish=برای خروج، «پایان» را بزنید.
ConfirmUninstall=برنامهٔ %1 حذف شود؟ کانفیگ‌ها و تنظیمات شخصی شما حفظ می‌شوند.
WizardUninstalling=حذف برنامه
StatusUninstalling=در حال حذف %1
UninstallStatusLabel=تا پایان حذف %1 صبر کنید.
UninstalledAll=برنامهٔ %1 حذف شد. کانفیگ‌های شخصی شما حفظ شدند.

[Tasks]
Name: "desktopicon"; Description: "ساخت میان‌بر روی دسکتاپ"

[Files]
Source: "{#Prereqs}\OpenVPN-2.7.10-I001-amd64.msi"; Flags: dontcopy nocompression
Source: "{#Prereqs}\wireguard-amd64-1.1.1.msi"; Flags: dontcopy nocompression
Source: "{#Prereqs}\MicrosoftEdgeWebview2Setup.exe"; Flags: dontcopy nocompression
Source: "{#Prereqs}\ndp48-web.exe"; Flags: dontcopy nocompression
Source: "Components.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\{#Client}"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\AmirWeb.Connection.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\Microsoft.Web.WebView2.Core.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\Microsoft.Web.WebView2.WinForms.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\WebView2-License.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\WebView2-Notice.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\licenses\apache.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\licenses\go.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\licenses\ics-openvpn.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\licenses\Lucide.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\licenses\pako.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Payload}\licenses\Vazirmatn.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion

#ifndef TestRoot
[Icons]
Name: "{userprograms}\{#Product}"; Filename: "{app}\{#Client}"; WorkingDir: "{app}"
Name: "{userdesktop}\{#Product}"; Filename: "{app}\{#Client}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#Client}"; Description: "اجرای AmirWeb Tunnel"; Flags: nowait postinstall skipifsilent; Check: CanRunClient
#endif

[Code]
function MissingFramework: Boolean;
var
  Version: Cardinal;
begin
  Result := not RegQueryDWordValue(HKLM32, 'SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full', 'Release', Version) or (Version < 528040);
end;

function MissingWebView: Boolean;
var
  V: String;
  Key: String;
begin
  Key := 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  Result := not (RegQueryStringValue(HKLM32, Key, 'pv', V) and (V <> '') and (V <> '0.0.0.0'));
  if Result then
    Result := not (RegQueryStringValue(HKCU, Key, 'pv', V) and (V <> '') and (V <> '0.0.0.0'));
end;

function ReadyToLaunch: Boolean;
begin
  Result := not MissingWebView and not MissingFramework;
end;

function MissingOpenVPN: Boolean;
begin
  Result := not FileExists(ExpandConstant('{commonpf64}\OpenVPN\bin\openvpn.exe'));
end;

function MissingWireGuard: Boolean;
begin
  Result := not FileExists(ExpandConstant('{commonpf64}\WireGuard\wireguard.exe')) or
            not FileExists(ExpandConstant('{commonpf64}\WireGuard\wg.exe'));
end;


const
  OpenPackage = 'OpenVPN-2.7.10-I001-amd64.msi';
  WirePackage = 'wireguard-amd64-1.1.1.msi';
  WebPackage = 'MicrosoftEdgeWebview2Setup.exe';
  NetPackage = 'ndp48-web.exe';

var
  Stage: TOutputProgressWizardPage;
  RestartAfterSetup: Boolean;

function OpenVPNFeatures(BuildNumber: Cardinal): String;
begin
  { The OpenVPN process runs under the existing elevated connection helper.
    Keep the CLI and network drivers, without installing another tray UI. }
  Result := 'OpenVPN,Drivers,Drivers.TAPWindows6';
  if BuildNumber >= 19041 then
    Result := Result + ',Drivers.OvpnDco';
end;

function ErrorFor(const Product: String; ExitCode: Integer): String;
begin
  if (ExitCode = 1223) or (ExitCode = 1602) then
    Result := 'نصب ' + Product + ' لغو شد. برای ادامه، درخواست ویندوز را تأیید کنید.'
  else if ExitCode = 1618 then
    Result := 'نصب دیگری در ویندوز در حال اجراست. پس از پایان آن دوباره تلاش کنید.'
  else if ExitCode = 1638 then
    Result := 'نسخهٔ دیگری از ' + Product + ' روی سیستم وجود دارد. مسیر نصب و سلامت آن را بررسی کنید.'
  else
    Result := 'نصب ' + Product + ' کامل نشد. کد خطا ' + IntToStr(ExitCode) + '.';
end;

function PreparePackage(const FileName, Expected: String): String;
begin
  Result := ExpandConstant('{tmp}\') + FileName;
  if not FileExists(Result) then ExtractTemporaryFile(FileName);
  if CompareText(GetSHA256OfFile(Result), Expected) <> 0 then
    RaiseException('اعتبار فایل پیش‌نیاز تأیید نشد. نصب‌کننده را دوباره از صفحهٔ انتشار دریافت کنید.');
end;

function RunPackage(const Product, FileName, Expected, Parameters: String;
  DriverPackage, NeedsAdmin: Boolean; Step: Integer): String;
var
  Exe, Args, Path: String;
  Code: Integer;
  Started: Boolean;
begin
  Result := '';
  Stage.SetText('آماده‌سازی ' + Product, 'لطفاً تا پایان نصب صبر کنید.');
  Stage.SetProgress(Step, 5);
  Path := PreparePackage(FileName, Expected);
  Exe := Path;
  Args := Parameters;
  if DriverPackage then
  begin
    Exe := ExpandConstant('{sys}\msiexec.exe');
    Args := '/i "' + Path + '" /passive /norestart ' + Parameters;
  end;
  Log('Preparing component ' + Product);
  Code := -1;
#ifdef TestRoot
  { The disposable package test verifies every embedded file. It cannot
    install any driver, request elevation, or launch any vendor program. }
  Log('QA verified ' + FileName);
  Started := True;
  Code := 0;
#else
  if NeedsAdmin then
    Started := ShellExec('runas', Exe, Args, ExpandConstant('{sys}'), SW_SHOWNORMAL, ewWaitUntilTerminated, Code)
  else
    Started := Exec(Exe, Args, ExpandConstant('{sys}'), SW_SHOWNORMAL, ewWaitUntilTerminated, Code);
#endif
  Log(Format('%s returned %d', [Product, Code]));
  if not Started then Result := ErrorFor(Product, Code)
  else if (Code = 3010) or (Code = 1641) then RestartAfterSetup := True
  else if Code <> 0 then Result := ErrorFor(Product, Code);
end;

function InstallRequired: String;
var
  OSVersion: TWindowsVersion;
  WantOpen, WantWire, WantWeb, WantNet: Boolean;
begin
  Result := '';
  GetWindowsVersionEx(OSVersion);
#ifdef TestRoot
  WantOpen := True;
  WantWire := True;
  WantNet := True;
  WantWeb := True;
#else
  WantOpen := MissingOpenVPN;
  WantWire := MissingWireGuard;
  WantNet := MissingFramework;
  WantWeb := MissingWebView;
#endif
  if WantNet then
  begin
    Result := RunPackage('.NET Framework 4.8', NetPackage,
      '0BBA3094588C4BFEC301939985222A20B340BF03431563DEC8B2B4478B06FFFA',
      '/passive /norestart /showrmui /ChainingPackage AmirWebTunnel', False, True, 1);
    if Result <> '' then Exit;
  end;
  if WantWeb then
  begin
    Result := RunPackage('WebView2', WebPackage,
      '63E5BF691A7EF836950A28AB98DCA63A0572BDADABE15A69588E61CF7F1812A1',
      '/install', False, False, 2);
    if Result <> '' then Exit;
  end;
  if WantOpen then
  begin
    Result := RunPackage('OpenVPN', OpenPackage,
      '77B20C83628280422CA04D8979FF61E5871592283231B258EEC63AFD1E8F3BC3',
      'ADDLOCAL=' + OpenVPNFeatures(OSVersion.Build), True, True, 3);
    if Result <> '' then Exit;
  end;
  if WantWire then
  begin
    Result := RunPackage('WireGuard', WirePackage,
      '7BFED60AD61B785C914B38B61555A975488E1D3EC472DBFB2FCDF498FCA75242',
      'DO_NOT_LAUNCH=1', True, True, 4);
    if Result <> '' then Exit;
  end;
  Stage.SetProgress(5, 5);
#ifndef TestRoot
  if MissingOpenVPN then
    Result := 'فایل اجرایی OpenVPN در مسیر استاندارد نصب پیدا نشد. نصب یا مسیر قبلی آن را بررسی کنید.'
  else if MissingWireGuard then
    Result := 'نصب WireGuard کامل نشد. مسیر نصب قبلی را بررسی کنید.'
  else if not RestartAfterSetup and not ReadyToLaunch then
    Result := 'راه‌اندازی پیش‌نیازهای مایکروسافت کامل نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.';
#endif
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Stage.Show;
  try
    try
      Result := InstallRequired;
    except
      Result := GetExceptionMessage;
    end;
  finally
    Stage.Hide;
  end;
end;

function CanRunClient: Boolean;
begin
  Result := ReadyToLaunch and not RestartAfterSetup;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = wpFinished) and RestartAfterSetup then
    WizardForm.FinishedLabel.Caption := 'نصب تمام شد. برای تکمیل راه‌اندازی، ویندوز را پیش از اتصال مجدد راه‌اندازی کنید.';
end;


procedure InfoLine(Offset: Integer; Contents: String; Emphasis: Boolean);
var
  LabelText: TNewStaticText;
begin
  LabelText := TNewStaticText.Create(WizardForm);
  LabelText.Parent := WizardForm.SelectTasksPage;
  LabelText.AutoSize := False;
  LabelText.WordWrap := True;
  LabelText.Left := WizardForm.TasksList.Left;
  LabelText.Width := WizardForm.TasksList.Width;
  LabelText.Top := WizardForm.TasksList.Top + ScaleY(Offset);
  LabelText.Height := ScaleY(40);
  if Emphasis then
  begin
    LabelText.Font.Style := [fsBold];
    LabelText.Font.Color := $0078C7EB;
  end;
  LabelText.Caption := Contents;
end;

function StateText(Absent: Boolean): String;
begin
  if Absent then
    Result := 'همراه برنامه نصب می‌شود'
  else
    Result := 'نصب شده است';
end;

procedure InitializeWizard;
begin
  Stage := CreateOutputProgressPage('نصب پیش‌نیازها', 'آماده‌سازی ابزارهای اتصال');
  WizardForm.TasksList.Height := ScaleY(30);
  InfoLine(42, 'پیش‌نیازها', True);
  InfoLine(68, 'موتور OpenVPN    —    ' + StateText(MissingOpenVPN), False);
  InfoLine(94, 'موتور WireGuard    —    ' + StateText(MissingWireGuard), False);
  InfoLine(120, 'رابط WebView2    —    ' + StateText(MissingWebView), False);
  InfoLine(146, 'چارچوب ‎.NET 4.8    —    ' + StateText(MissingFramework), False);
  if MissingFramework or MissingWebView then
    InfoLine(178, 'برای دریافت پیش‌نیازهای مایکروسافت به اینترنت نیاز دارید. هر دو موتور VPN در این بسته قرار دارند.', False)
  else
    InfoLine(178, 'هر دو موتور VPN در این بسته قرار دارند. پس از نصب، اتصال را از داخل خود برنامه شروع کنید.', False);
  WizardForm.WizardBitmapImage2.Height := WizardForm.WizardBitmapImage2.Width;
  WizardForm.WizardBitmapImage2.Top := (WizardForm.FinishedPage.Height - WizardForm.WizardBitmapImage2.Height) div 2;
end;
