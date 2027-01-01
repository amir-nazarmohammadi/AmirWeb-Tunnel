using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Reflection;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

[assembly: AssemblyVersion("1.3.2.0")]
[assembly: AssemblyFileVersion("1.3.2.0")]
namespace AmirWeb {
 sealed partial class Client : Form {
  readonly NotifyIcon tray=new NotifyIcon();
  static string Quantity(long value){
   double v=value;int i=0;while(v>=1024&&i<4){i++;v/=1024;}
   return v.ToString("0.#")+" "+new[]{"B","KB","MB","GB","TB"}[i];
  }
  void UpdateTray(bool connected,long rx,long tx){
   if(IsDisposed||Disposing)return;
   if(InvokeRequired){try{BeginInvoke((Action)(()=>UpdateTray(connected,rx,tx)));}catch{}return;}
   tray.Text="AmirWeb Tunnel\n↓ "+Quantity(rx)+"   ↑ "+Quantity(tx);
   tray.Visible=connected;
  }
  void SetIcon(bool cat,bool links){
   string path=cat?Path.Combine(Application.StartupPath,"Cheetah.ico"):Application.ExecutablePath;
   Icon=cat?new Icon(path):Icon.ExtractAssociatedIcon(path);tray.Icon=Icon;
   if(!links)return;
   try{
    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
    foreach(var folder in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}){
     string link=Path.Combine(Environment.GetFolderPath(folder),"AmirWeb Tunnel.lnk");
     if(!File.Exists(link))continue;
     dynamic shortcut=shell.CreateShortcut(link);
     if(!String.Equals((string)shortcut.TargetPath,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))continue;
     shortcut.IconLocation=path+",0";shortcut.Save();
    }
   }catch{Notice("آیکون پنجره تغییر کرد. میان‌برهای ویندوز به‌روز نشدند.");}
  }
  readonly WebView2 web=new WebView2();
  static readonly string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AmirWebTunnel");
  static readonly string vault=Path.Combine(root,"vault.bin");
  const string origin="https://tunnel.invalid/";
  static string serverName="AmirWeb-"+System.Security.Principal.WindowsIdentity.GetCurrent().User.Value;
  static readonly UTF8Encoding utf=new UTF8Encoding(false);
  readonly Queue<string> waiting=new Queue<string>();
  bool ready=false,damaged=false;
  static JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=32000000};}
  static string Read(Stream s){using(var r=new StreamReader(s,utf))return r.ReadToEnd();}
  [DllImport("user32.dll")]static extern bool SetProcessDPIAware();
  [STAThread]static void Main(string[] args){
   SetProcessDPIAware();
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   bool first;
   using(var guard=new Mutex(true,@"Local\"+serverName,out first)){
    if(!first){try{using(var pipe=new NamedPipeClientStream(".",serverName,PipeDirection.Out)){
     pipe.Connect(2500);using(var w=new StreamWriter(pipe,utf)){w.WriteLine(args.Length==1?args[0]:"");}
    }}catch{}return;}
    Directory.CreateDirectory(root);
    Application.Run(new Client(args));GC.KeepAlive(guard);
   }
  }
  Client(string[] args){
   Text="AmirWeb Tunnel";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
   BackColor=Color.FromArgb(5,5,5);StartPosition=FormStartPosition.CenterScreen;
   ClientSize=new Size(1110,790);MinimumSize=new Size(375,580);
   Size=new Size(Math.Min(Width,Screen.PrimaryScreen.WorkingArea.Width),Math.Min(Height,Screen.PrimaryScreen.WorkingArea.Height));
   web.Dock=DockStyle.Fill;web.DefaultBackgroundColor=BackColor;Controls.Add(web);
   if(args.Length==1)waiting.Enqueue(args[0]);
   Shown+=async (sender,ev)=>{
    new Thread(Listen){IsBackground=true}.Start();
    try{
     var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(root,"WebView"));
     await web.EnsureCoreWebView2Async(env);
     var core=web.CoreWebView2;
     core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;
     core.Settings.AreBrowserAcceleratorKeysEnabled=false;core.Settings.AreHostObjectsAllowed=false;
     core.Settings.IsStatusBarEnabled=false;core.Settings.IsPasswordAutosaveEnabled=false;
     core.Settings.IsGeneralAutofillEnabled=false;
     core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
     core.WebResourceRequested+=(s,e)=>{
      string uri=e.Request.Uri;
      Stream body=null;string mime="text/plain";
      if(uri.StartsWith(origin,StringComparison.Ordinal)){
       string n=uri.Substring(origin.Length);
       if(System.Text.RegularExpressions.Regex.IsMatch(n,@"^[a-z0-9._-]+$")){
        body=Assembly.GetExecutingAssembly().GetManifestResourceStream("ui."+n);
        mime=n.EndsWith(".js")?"application/javascript":n.EndsWith(".css")?"text/css":n.EndsWith(".svg")?"image/svg+xml":n.EndsWith(".webp")?"image/webp":n.EndsWith(".woff2")?"font/woff2":"text/html";
       }
      }
      e.Response=env.CreateWebResourceResponse(body??new MemoryStream(),body==null?404:200,body==null?"Missing":"OK","Content-Type: "+mime+"\r\nCache-Control: no-store");
     };
     core.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=origin+"index.html";};
     core.NewWindowRequested+=(s,e)=>e.Handled=true;
     core.WebMessageReceived+=(s,e)=>{if(e.Source==origin+"index.html")try{Command(Json().Deserialize<Dictionary<string,object>>(e.TryGetWebMessageAsString()));}catch{Notice("اجرای درخواست ممکن نشد.");}};
     core.Navigate(origin+"index.html");
    }catch{MessageBox.Show("Microsoft Edge WebView2 Runtime is required.","AmirWeb Tunnel");Close();}
   };
   tray.DoubleClick+=(s,e)=>{Show();WindowState=FormWindowState.Normal;Activate();};
   var menu=new ContextMenuStrip();menu.Items.Add("قطع اتصال",null,(s,e)=>Stop());tray.ContextMenuStrip=menu;
   FormClosing+=(s,e)=>{Stop();tray.Visible=false;tray.Dispose();};
  }
  void Listen(){
   while(!IsDisposed)try{
    using(var pipe=new NamedPipeServerStream(serverName,PipeDirection.In,1)){
     pipe.WaitForConnection();using(var reader=new StreamReader(pipe,utf)){
      string value=reader.ReadLine();BeginInvoke((Action)(()=>{WindowState=FormWindowState.Normal;Activate();if(!String.IsNullOrEmpty(value))Accept(value);}));
     }
    }
   }catch{return;}
  }
  void Accept(string value){
   if(!ready){waiting.Enqueue(value);return;}
   try{
    if(value.StartsWith("amir://v1/",StringComparison.OrdinalIgnoreCase)){Post(new{op="import",data=value.TrimEnd('/')});return;}
    if(!Path.IsPathRooted(value)||value.StartsWith(@"\\")||!System.Text.RegularExpressions.Regex.IsMatch(value,@"(?i)\.amb?$")||new FileInfo(value).Length>5000000)throw new IOException();
    Post(new{op="import",data=File.ReadAllText(value,utf)});
   }catch{Notice("فقط فایل محلی .am یا .amb قابل ورود است.");}
  }
  void Post(object message){
   if(IsDisposed||Disposing)return;
   if(InvokeRequired){try{BeginInvoke((Action)(()=>Post(message)));}catch{}return;}
   if(web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(Json().Serialize(message));
  }
  void Notice(string text){Post(new{op="notice",text});}
  string ReadVault(string path){
   var s=utf.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser));
   if(!Json().Deserialize<Dictionary<string,object>>(s).ContainsKey("items"))throw new InvalidDataException();
   return s;
  }
  void LoadVault(){
   string data="";bool restored=false;
   if(File.Exists(vault)||File.Exists(vault+".recovery")){
    try{data=ReadVault(vault);}
    catch{try{data=ReadVault(vault+".recovery");restored=true;}catch{damaged=true;}}
   }
   bool cat=false;
   if(data!=""){object icon;if(Json().Deserialize<Dictionary<string,object>>(data).TryGetValue("launcher",out icon))cat=(string)icon=="cheetah";}
   SetIcon(cat,false);
   string secret=Read(Assembly.GetExecutingAssembly().GetManifestResourceStream("release.reader"));
   Post(new{op="ready",data,secret,damaged});ready=true;
   if(restored){
    try{SaveVault(data);}catch{}
    Notice("فهرست از نسخهٔ بازیابی خوانده شد.");
   }
   if(damaged)Notice("حافظهٔ رمزگذاری‌شده باز نشد. ذخیره غیرفعال است.");
   while(waiting.Count>0)Accept(waiting.Dequeue());
  }
  void SaveVault(string data){
   if(damaged||!ready)throw new IOException();
   string tmp=vault+".new";
   var blob=ProtectedData.Protect(utf.GetBytes(data),null,DataProtectionScope.CurrentUser);
   using(var f=new FileStream(tmp,FileMode.Create,FileAccess.Write,FileShare.None)){f.Write(blob,0,blob.Length);f.Flush(true);}
   if(ReadVault(tmp)!=data)throw new IOException();
   if(File.Exists(vault))File.Replace(tmp,vault,null);else File.Move(tmp,vault);
   try{
    string copy=vault+".recovery";
    File.Copy(vault,tmp,true);
    if(File.Exists(copy))File.Replace(tmp,copy,null);else File.Move(tmp,copy);
   }catch{Notice("نسخهٔ بازیابی به‌روز نشد.");}
  }
  void Command(Dictionary<string,object> m){
   switch((string)m["op"]){
    case "ready":LoadVault();break;
    case "save":
     bool ok=false;try{SaveVault((string)m["data"]);ok=true;}catch{}
     Post(new{op="saved",seq=m["seq"],ok});break;
    case "launcher":SetIcon((string)m["value"]=="cheetah",true);Post(new{op="launcher",value=m["value"]});break;
    case "github":Process.Start("https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel");break;
    case "copyWallet":
     try{
      string address=(string)m["address"];
      if(!System.Text.RegularExpressions.Regex.IsMatch(address,@"^[0-9A-Za-z_-]{32,64}\z"))throw new ArgumentException();
      Clipboard.SetText(address);
      Post(new{op="walletCopied",idx=(int)m["idx"]});
     }catch(Exception){Notice("کپی انجام نشد. آدرس را انتخاب و کپی کنید.");}
     break;
    case "channel":
     object link;string url=m.TryGetValue("url",out link)?link as string:null;
     if(!System.Text.RegularExpressions.Regex.IsMatch(url??"",@"\Ahttps://t\.me/(?:[A-Za-z][A-Za-z0-9_]{3,31}|(?:\+|joinchat/)[A-Za-z0-9_-]{8,128})\z"))
      url="https://t.me/amir_webstudio";
     Process.Start(url);break;
    case "pick":using(var d=new OpenFileDialog{Filter="AmirWeb Tunnel|*.am;*.amb",Multiselect=true})if(d.ShowDialog()==DialogResult.OK)foreach(string path in d.FileNames)Accept(path);break;
    case "register":if(Register())Notice("فرمت‌ها ثبت شدند. برنامه را از همین پوشه اجرا کنید.");break;
    case "ping":StartBatch(m);break;
    case "cancelPing":CancelPing();break;
    case "start":Connect(m);break;
    case "stop":Stop();break;
   }
  }
 }
}
