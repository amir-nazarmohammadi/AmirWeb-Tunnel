using System;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AmirWeb {
 sealed partial class Client {
  volatile bool stopping;
  volatile StreamWriter control;
  volatile string sessionId;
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
  void Stop(){stopping=true;try{if(control!=null)control.WriteLine("stop");}catch{}}
  void Session(string type,string raw){
   string error="اتصال برقرار نشد. دسترسی مدیر و نصب موتور VPN را بررسی کنید.";
   try{
    string bin=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),type=="WireGuard"?@"WireGuard\wireguard.exe":@"OpenVPN\bin\openvpn.exe");
    if(!File.Exists(bin)){error="ابتدا نسخهٔ رسمی "+(type=="WireGuard"?"WireGuard":"OpenVPN Community")+" را برای ویندوز نصب کنید.";return;}
    string name="AWT-"+Guid.NewGuid().ToString("N");
    string helperPath=Path.Combine(Application.StartupPath,"AmirWeb.Connection.exe");
    using(var pipe=new NamedPipeServerStream(name,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous))
    using(var helper=Process.Start(new ProcessStartInfo(helperPath,name){UseShellExecute=true,WorkingDirectory=Environment.SystemDirectory})){
     var wait=pipe.BeginWaitForConnection(null,null);
     if(!wait.AsyncWaitHandle.WaitOne(18000))return;
     pipe.EndWaitForConnection(wait);
     uint pid;if(!GetNamedPipeClientProcessId(pipe.SafePipeHandle.DangerousGetHandle(),out pid)||pid!=helper.Id||stopping)return;
     var reader=new StreamReader(pipe,utf);var w=new StreamWriter(pipe,utf){AutoFlush=true};
     w.WriteLine(type);w.WriteLine(Convert.ToBase64String(utf.GetBytes(raw)));control=w;
     if(stopping)Stop();
     long since=0;string line;
     while((line=reader.ReadLine())!=null){
      if(line.StartsWith("up ")){
       if(since==0)since=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
       string[] pair=line.Split(' ');
       Post(new{op="status",id=sessionId,state="up",since,rx=pair[1]=="-"?(long?)null:long.Parse(pair[1]),tx=pair[2]=="-"?(long?)null:long.Parse(pair[2])});
      }else if(line=="wait"){since=0;Post(new{op="status",id=sessionId,state="wait"});}
      else if(line=="auth")error="سرور اطلاعات ورود را نپذیرفت.";
      else if(line=="timeout")error="سرور پاسخی نداد. کانفیگ را بررسی کنید.";
      else if(line=="failed")error="اتصال VPN برقرار نشد. تنظیمات یا وضعیت سرور را بررسی کنید.";
     }
    }
   }catch{}finally{control=null;sessionId=null;Post(new{op="status",state="down",error=stopping?"":error});}
  }
 }
}
