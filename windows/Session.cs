using System;
using System.Threading;
using System.Threading.Tasks;
using System.Net.NetworkInformation;
using System.Linq;
using Row=System.Collections.Generic.Dictionary<string,object>;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AmirWeb {
 sealed partial class Client {
  [DllImport("kernel32.dll")]static extern bool GetNamedPipeClientProcessId(IntPtr handle,out uint pid);

  // The user explicitly opts in through Settings. Leave existing default handlers intact.
  bool Register(){
   if(MessageBox.Show("ثبت فرمت‌های .am و .amb و لینک amir:// برای این حساب ویندوز انجام شود؟","AmirWeb Tunnel",MessageBoxButtons.YesNo)!=DialogResult.Yes)return false;
   string cmd="\""+Application.ExecutablePath+"\" \"%1\"";
   using(var classes=Registry.CurrentUser.CreateSubKey(@"Software\Classes")){
    using(var protocol=classes.CreateSubKey("amir")){
     using(var previous=protocol.OpenSubKey(@"shell\open\command")){
      if(previous!=null&&!String.Equals((string)previous.GetValue(""),cmd,StringComparison.OrdinalIgnoreCase))throw new IOException();
     }
     protocol.SetValue("","URL:AmirWeb Tunnel");protocol.SetValue("URL Protocol","");
     protocol.CreateSubKey(@"shell\open\command").SetValue("",cmd);
    }
    foreach(string ext in new[]{".am",".amb"}){
     string type="AmirWeb.Tunnel"+ext;
     using(var k=classes.CreateSubKey(ext)){
      k.CreateSubKey("OpenWithProgids").SetValue(type,"");if(k.GetValue("")==null)k.SetValue("",type);
     }
     classes.CreateSubKey(type).SetValue("","AmirWeb Tunnel");
     classes.CreateSubKey(type+@"\shell\open\command").SetValue("",cmd);
     classes.CreateSubKey(type+@"\DefaultIcon").SetValue("",Application.ExecutablePath+",0");
    }
   }
   return true;
  }
  // One authenticated helper per connection plan. A scan and its subsequent
  // failovers share the same elevation, never send a profile on a command line.
  sealed class Broker:IDisposable {
   NamedPipeServerStream pipe;
   Process helper;
   StreamWriter writer;
   StreamReader reader;
   bool attempted;
   readonly object gate=new object();
   void Open(){
    if(writer!=null)return;
    if(attempted)throw new UnauthorizedAccessException();
    attempted=true;
    string name="AWT-"+Guid.NewGuid().ToString("N");
    pipe=new NamedPipeServerStream(name,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous);
    string exe=Path.Combine(Application.StartupPath,"AmirWeb.Connection.exe");
    helper=Process.Start(new ProcessStartInfo(exe,name){UseShellExecute=true,WorkingDirectory=Environment.SystemDirectory});
    var wait=pipe.BeginWaitForConnection(null,null);
    if(!wait.AsyncWaitHandle.WaitOne(18000))throw new IOException();
    pipe.EndWaitForConnection(wait);
    uint pid;
    if(!GetNamedPipeClientProcessId(pipe.SafePipeHandle.DangerousGetHandle(),out pid)||pid!=helper.Id)throw new UnauthorizedAccessException();
    reader=new StreamReader(pipe,utf);
    writer=new StreamWriter(pipe,utf){AutoFlush=true};
   }
   public void Signal(string value){lock(gate)try{if(writer!=null)writer.WriteLine(value);}catch{}}
   public void Run(string type,string raw,Action<string> receive,CancellationToken cancel){
    cancel.ThrowIfCancellationRequested();
    Open();
    cancel.ThrowIfCancellationRequested();
    lock(gate)writer.WriteLine(type+" "+Convert.ToBase64String(utf.GetBytes(raw)));
    using(cancel.Register(()=>Signal("stop"))){
     string line;
     while((line=reader.ReadLine())!=null){
      if(line=="done")return;
      receive(line);
     }
     throw new IOException();
    }
   }
   public void Dispose(){
    lock(gate){writer=null;if(pipe!=null)pipe.Dispose();if(helper!=null)helper.Dispose();}
   }
  }
  CancellationTokenSource plan,manual;
  volatile Live active;
  int established;
  const string Server="اتصال برقرار نشد ممکن است سرورها در حال آپدیت باشند یا عوض شده باشند جهت دریافت کانفیگ جدید به کانال تلگرامی ما مراجعه کنید";
  const string Offline="اتصال اینترنت در دسترس نیست. شبکه را بررسی کنید.";
  const string Denied="اجازهٔ مدیر ویندوز برای اجرای موتور VPN تأیید نشد.";
  const string LocalError="ارتباط با موتور VPN برقرار نشد. نصب نسخهٔ کامل ویندوز را بررسی کنید.";
  static string Describe(string code){
   switch(code){
    case "auth":case "timeout":return Server;
    case "invalid":return "تنظیمات کانفیگ با موتور این نسخه سازگار نیست.";
    case "tun":case "stack":case "descriptor":return "رابط شبکه ساخته نشد. درایور، دسترسی مدیر و اتصال قبلی را بررسی کنید.";
    case "cert":case "certificate":return "گواهی سرور تأیید نشد. ساعت ویندوز و اعتبار گواهی را بررسی کنید.";
    case "dns":return "نام سرور در این شبکه پیدا نشد. DNS را بررسی کنید.";
    case "permission":return Denied;
    case "storage":return "فضای موقت برنامه در دسترس نیست. فضای خالی ویندوز را بررسی کنید.";
    default:return LocalError;
   }
  }
  static string ExceptionText(Exception ex){
   var win=ex as System.ComponentModel.Win32Exception;
   return ex is UnauthorizedAccessException||win!=null&&win.NativeErrorCode==1223?Denied:LocalError;
  }
  static bool Installed(string type){
   string programs=Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
   if(type=="OpenVPN")return File.Exists(Path.Combine(programs,@"OpenVPN\bin\openvpn.exe"));
   if(type=="WireGuard")return File.Exists(Path.Combine(programs,@"WireGuard\wireguard.exe"))&&File.Exists(Path.Combine(programs,@"WireGuard\wg.exe"));
   return File.Exists(Path.Combine(Application.StartupPath,"AmirWeb.Core.exe"));
  }
  sealed class Live {
   public string id,type,raw;
   public Broker broker;
   public volatile bool up;
   public volatile string issue="";
   public long since;
   Task<long> checking;
   TaskCompletionSource<long> pong;
   public void Answer(long ms){lock(this){if(pong!=null)pong.TrySetResult(ms);}}
   public Task<long> Check(CancellationToken token){
    lock(this){
     if(!up)return Task.FromResult(-1L);
     if(checking==null||checking.IsCompleted)checking=Measure(token);
     return checking;
    }
   }
   async Task<long> Measure(CancellationToken token){
    if(type=="OpenVPN"||type=="WireGuard")
     return await Task.Run(()=>TunnelTest.Measure(type,null,0,token));
    var result=new TaskCompletionSource<long>(TaskCreationOptions.RunContinuationsAsynchronously);
    pong=result;broker.Signal("ping");
    return await Task.WhenAny(result.Task,Task.Delay(12000,token))==result.Task?result.Task.Result:-1;
   }
  }
  void CancelPing(){if(manual!=null)manual.Cancel();}
  void Stop(){CancelPing();if(plan!=null)plan.Cancel();}
  async Task<string> Attempt(Row row,Broker broker,bool auto,CancellationToken token){
   string type=(string)row["type"],id=(string)row["id"];
   if(!Installed(type))return "موتور "+type+" پیدا نشد. نصب نسخهٔ کامل ویندوز را بررسی کنید.";
   var session=new Live{type=type,id=id,raw=(string)row["raw"],broker=broker};
   Post(new{op="status",id,state="wait",auto});
   active=session;
   using(var stop=CancellationTokenSource.CreateLinkedTokenSource(token)){
    var clock=Stopwatch.StartNew();
    long next=0;
    int misses=0;
    bool once=false;
    try{
     var run=Task.Run(()=>broker.Run(type,session.raw,line=>{
      if(stop.IsCancellationRequested)return;
      if(line.StartsWith("up ")){
       string[] pair=line.Split(' ');
       long rx=long.Parse(pair[1]),tx=long.Parse(pair[2]);
       if(!session.up){
        session.since=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();session.issue="";
        session.up=true;once=true;Interlocked.Increment(ref established);
       }
       Post(new{op="status",id,state="up",since=session.since,rx,tx,auto});UpdateTray(true,rx,tx);
      }else if(line.StartsWith("pong "))session.Answer(long.Parse(line.Substring(5)));
      else if(line=="wait"){
       session.up=false;clock.Restart();UpdateTray(false,0,0);
       Post(new{op="status",id,state="wait",auto});
       if(auto&&once)stop.Cancel();
      }else if(line!="failed"||session.issue=="")session.issue=Describe(line);
     },stop.Token));
     while(!run.IsCompleted&&!stop.IsCancellationRequested){
      if(await Task.WhenAny(run,Task.Delay(500,stop.Token))==run)break;
      if(!session.up){
       if(clock.ElapsedMilliseconds>(auto?30000:75000)){if(session.issue=="")session.issue=Server;stop.Cancel();}
      }else if(clock.ElapsedMilliseconds>=next){
       long ms=await session.Check(stop.Token);
       if(run.IsCompleted||!session.up||stop.IsCancellationRequested)continue;
       Post(new{op="pong",id,ms});next=clock.ElapsedMilliseconds+30000;
       if(ms>0)misses=0;
       else if(++misses>=2&&auto){session.issue=Server;stop.Cancel();}
      }
     }
     await run;
    }catch(OperationCanceledException){}catch(Exception ex){return ExceptionText(ex);}
    finally{active=null;UpdateTray(false,0,0);}
    return session.issue!=""?session.issue:once?Server:LocalError;
   }
  }
  async void Connect(Row request){
   if(plan!=null)return;
   CancelPing();
   var source=plan=new CancellationTokenSource();var token=source.Token;
   bool auto=request.ContainsKey("auto")&&(bool)request["auto"];
   string error=Server,id=(string)request[auto?"selected":"id"];
   try{
    using(var broker=new Broker()){
     if(!auto)error=await Attempt(request,broker,false,token);
     else{
      bool retry=false;
      while(!token.IsCancellationRequested){
       while(retry&&!NetworkInterface.GetIsNetworkAvailable()){
        Post(new{op="status",state="wait",auto,offline=true});await Task.Delay(3000,token);
       }
       int before=Volatile.Read(ref established);
       var scan=await Scan(request,broker,true,token);
       token.ThrowIfCancellationRequested();
       if(scan.error==Denied){error=Denied;break;}
       if(scan.ranked.Count==0){error=scan.error==""?Server:scan.error;break;}
       foreach(Row row in scan.ranked.Values.SelectMany(x=>x)){
        token.ThrowIfCancellationRequested();
        id=(string)row["id"];
        error=await Attempt(row,broker,true,token);
        token.ThrowIfCancellationRequested();
        if(error==Denied)return;
        Post(new{op="status",state="wait",auto,switching=true});
        await Task.Delay(1200,token);
        if(!NetworkInterface.GetIsNetworkAvailable())break;
       }
       // Avoid a permanent rescan loop when probes work but every tunnel fails to start.
       if(before==Volatile.Read(ref established)&&NetworkInterface.GetIsNetworkAvailable())break;
       retry=true;await Task.Delay(3000,token);
      }
     }
    }
   }catch(OperationCanceledException){}catch(Exception ex){error=ExceptionText(ex);}
   finally{
    if(token.IsCancellationRequested)error="";
    else if(error==Server&&!NetworkInterface.GetIsNetworkAvailable())error=Offline;
    plan=null;source.Dispose();
    Post(new{op="status",state="down",error,errorId=id,serverError=error==Server});
   }
  }
 }
}
