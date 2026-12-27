#ifndef Payload
  #error Define Payload as the absolute directory containing the Windows client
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
ArchitecturesAllowed=x64compatible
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
OutputBaseFilename=AmirWeb-Tunnel-{#Build}-Windows-x64-Setup
#endif
UninstallDisplayName={#Product}
UninstallDisplayIcon={app}\{#Client}
VersionInfoVersion={#Build}.0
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
SolidCompression=yes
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
WizardSelectTasks=نصب AmirWeb Tunnel
SelectTasksDesc=ویندوز ۶۴ بیتی   •   نسخهٔ {#Build}
SelectTasksLabel2=برنامه برای حساب کاربری شما نصب و به منوی شروع اضافه می‌شود. کانفیگ‌های فعلی حفظ می‌شوند.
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
FinishedLabel=برنامه را از منوی شروع اجرا کنید. اگر ابزاری لازم باشد، می‌توانید صفحهٔ رسمی دانلود آن را باز کنید.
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
Filename: "{app}\{#Client}"; Description: "اجرای AmirWeb Tunnel"; Flags: nowait postinstall skipifsilent; Check: ReadyToLaunch
Filename: "https://dotnet.microsoft.com/download/dotnet-framework/net48"; Description: "دریافت ‎.NET Framework 4.8 از مایکروسافت"; Flags: shellexec nowait postinstall unchecked skipifsilent; Check: MissingFramework
Filename: "https://developer.microsoft.com/microsoft-edge/webview2/"; Description: "دریافت WebView2 از مایکروسافت"; Flags: shellexec nowait postinstall unchecked skipifsilent; Check: MissingWebView
Filename: "https://openvpn.net/community-downloads/"; Description: "دریافت OpenVPN Community برای کانفیگ‌های OpenVPN"; Flags: shellexec nowait postinstall unchecked skipifsilent; Check: MissingOpenVPN
Filename: "https://www.wireguard.com/install/"; Description: "دریافت WireGuard برای کانفیگ‌های WireGuard"; Flags: shellexec nowait postinstall unchecked skipifsilent; Check: MissingWireGuard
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
    Result := 'پیدا نشد'
  else
    Result := 'نصب شده';
end;

procedure InitializeWizard;
begin
  WizardForm.TasksList.Height := ScaleY(30);
  InfoLine(42, 'وضعیت ابزارهای اتصال', True);
  InfoLine(68, 'نمایش رابط برنامه    •    WebView2    —    ' + StateText(MissingWebView), False);
  InfoLine(94, 'اتصال با OpenVPN    —    ' + StateText(MissingOpenVPN), False);
  InfoLine(120, 'اتصال با WireGuard    —    ' + StateText(MissingWireGuard), False);
  if MissingFramework then
    InfoLine(146, 'برای اجرا به ‎.NET Framework 4.8 نیاز دارید.', False);
  InfoLine(174, 'برای اتصال فقط موتور مربوط به کانفیگ خود را لازم دارید. پس از نصب می‌توانید صفحهٔ دانلود ابزارهای موردنیاز را باز کنید.', False);
  WizardForm.WizardBitmapImage2.Height := WizardForm.WizardBitmapImage2.Width;
  WizardForm.WizardBitmapImage2.Top := (WizardForm.FinishedPage.Height - WizardForm.WizardBitmapImage2.Height) div 2;
end;
