using System;
using System.IO;
using System.IO.Pipes;
using System.Diagnostics;
using System.Security.Principal;
using System.Security.AccessControl;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Runtime.InteropServices;
using System.Collections.Generic;

internal static class Connection {
 static readonly Encoding Utf=new UTF8Encoding(false,true);
 static readonly ManualResetEvent Cancel=new ManualResetEvent(false);
 static readonly string Programs=Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
 static readonly string Wg=Path.Combine(Programs,@"WireGuard\wg.exe"),Wire=Path.Combine(Programs,@"WireGuard\wireguard.exe");
 static StreamWriter status;
 [DllImport("kernel32.dll")]static extern bool GetNamedPipeServerProcessId(IntPtr handle,out uint pid);

 static void Main(string[] args){
  if(args.Length!=1||!Regex.IsMatch(args[0],"^AWT-[a-f0-9]{32}$"))return;
  try{
   using(var pipe=new NamedPipeClientStream(".",args[0],PipeDirection.InOut,PipeOptions.None,TokenImpersonationLevel.Identification)){
    pipe.Connect(12000);
    uint pid;if(!GetNamedPipeServerProcessId(pipe.SafePipeHandle.DangerousGetHandle(),out pid))return;
    using(var client=Process.GetProcessById((int)pid)){
     string expected=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"AmirWeb Tunnel.exe");
     if(!String.Equals(client.MainModule.FileName,expected,StringComparison.OrdinalIgnoreCase))return;
    }
    var r=new StreamReader(pipe,Utf);status=new StreamWriter(pipe,Utf){AutoFlush=true};
    string protocol=r.ReadLine(),raw=Utf.GetString(Convert.FromBase64String(r.ReadLine()));
    if(raw.Length>262144||raw.Contains("\0")||raw.Contains("\r"))return;
    var watcher=new Thread(()=>{try{r.ReadLine();}catch{}finally{Cancel.Set();}});
    watcher.IsBackground=true;watcher.Start();
    if(protocol=="WireGuard")WireGuard(raw);
    else if(protocol=="OpenVPN")OpenVpn(raw);
   }
  }catch{Report("failed");}
 }
 static void Report(string value){lock(Cancel)try{status.WriteLine(value);}catch{Cancel.Set();}}
 static ProcessStartInfo Command(string path,string args){
  return new ProcessStartInfo(path,args){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Environment.SystemDirectory,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
 }
 static string Run(string path,string args){
  using(var p=Process.Start(Command(path,args))){
   p.StandardInput.Close();p.BeginErrorReadLine();
   var output=p.StandardOutput.ReadToEndAsync();
   if(!p.WaitForExit(15000)){p.Kill();throw new IOException();}
   if(p.ExitCode!=0)throw new IOException();
   return output.Result.Trim();
  }
 }
 static void CheckOpen(string raw){
  var allow=new HashSet<string>(("client tls-client dev proto remote remote-random remote-random-hostname port rport nobind resolv-retry cipher data-ciphers data-ciphers-fallback auth verb mute-replay-warnings remote-cert-tls persist-key persist-tun key-direction reneg-sec connect-retry-max connect-retry connect-timeout inactive ping ping-restart ping-exit mssfix tun-mtu sndbuf rcvbuf push-peer-info explicit-exit-notify compress comp-lzo route route-ipv6 redirect-gateway redirect-private dhcp-option auth-nocache tls-version-min tls-version-max tls-cipher tls-ciphersuites verify-x509-name peer-fingerprint float pull fast-io keepalive fragment tun-mtu-extra topology allow-compression replay-window tcp-nodelay setenv-safe server-poll-timeout auth-retry tls-timeout").Split(' '));
  string tag=null;
  foreach(string entry in raw.Split('\n')){
   string line=entry.Trim();
   if(line=="")continue;
   if(tag!=null){
    if(line=="</"+tag+">")tag=null;
    else if(line.StartsWith("<")||line.Contains("\u001a"))throw new InvalidDataException();
    continue;
   }
   if(Regex.IsMatch(line,@"^<(ca|cert|key|tls-auth|tls-crypt|tls-crypt-v2|extra-certs|auth-user-pass)>$")){
    tag=line.Trim('<','>');continue;
   }
   if(!allow.Contains(line.Split(' ')[0])||line.Contains("\\")||line.Contains("\u001a"))throw new InvalidDataException();
  }
  if(tag!=null||!raw.Contains("<ca>")||!raw.Contains("remote-cert-tls server"))throw new InvalidDataException();
 }
 static void OpenVpn(string raw){
  CheckOpen(raw);
  string signal="AmirWebExit"+Guid.NewGuid().ToString("N");
  using(var stop=new EventWaitHandle(false,EventResetMode.ManualReset,signal))
  using(var p=new Process()){
   p.StartInfo=Command(Path.Combine(Programs,@"OpenVPN\bin\openvpn.exe"),"--service "+signal+" 0 --script-security 1 --config stdin");
   long waiting=DateTime.UtcNow.Ticks;
   DataReceivedEventHandler log=(s,e)=>{
    string l=e.Data??"";
    if(l.EndsWith("Initialization Sequence Completed",StringComparison.Ordinal)){Interlocked.Exchange(ref waiting,0);Report("up - -");}
    if(l.Contains("AUTH_FAILED")){Report("auth");Cancel.Set();}
    if(l.Contains("Restart pause")||l.Contains("process restarting")){if(Interlocked.Read(ref waiting)==0)Interlocked.Exchange(ref waiting,DateTime.UtcNow.Ticks);Report("wait");}
   };
   p.OutputDataReceived+=log;p.ErrorDataReceived+=log;
   p.Start();
   try{
    p.BeginOutputReadLine();p.BeginErrorReadLine();
    byte[] data=Utf.GetBytes(raw+"\n");p.StandardInput.BaseStream.Write(data,0,data.Length);p.StandardInput.Close();
    while(!Cancel.WaitOne(300)&&!p.HasExited){
     long t=Interlocked.Read(ref waiting);
     if(t!=0&&DateTime.UtcNow.Ticks-t>TimeSpan.FromSeconds(75).Ticks){Report("timeout");break;}
    }
   }finally{
    stop.Set();
    if(!p.WaitForExit(6000))p.Kill();
   }
  }
 }
 static void WireGuard(string raw){
  foreach(string entry in raw.Split('\n')){
   string line=entry.Trim();
   if(line.Length!=0&&!line.StartsWith("#")&&!Regex.IsMatch(line,@"(?i)^(?:\[(?:Interface|Peer)\]$|(?:PrivateKey|Address|DNS|ListenPort|MTU|PublicKey|Endpoint|PresharedKey|AllowedIPs|PersistentKeepalive)\s*=)"))throw new InvalidDataException();
  }
  string name="AWT"+Guid.NewGuid().ToString("N").Substring(0,10);
  string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),name);
  var acl=new DirectorySecurity();acl.SetAccessRuleProtection(true,false);
  foreach(var sid in new[]{WellKnownSidType.BuiltinAdministratorsSid,WellKnownSidType.LocalSystemSid})
   acl.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(sid,null),FileSystemRights.FullControl,InheritanceFlags.ObjectInherit|InheritanceFlags.ContainerInherit,PropagationFlags.None,AccessControlType.Allow));
  Directory.CreateDirectory(folder,acl);
  string path=Path.Combine(folder,name+".conf");bool installed=false;
  try{
   File.WriteAllText(path,raw+"\n",Utf);
   Run(Wire,"/installtunnelservice \""+path+"\"");installed=true;
   long start=DateTimeOffset.UtcNow.ToUnixTimeSeconds();bool online=false;
   while(!Cancel.WaitOne(1100)){
    long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds(),stamp=0,rx=0,tx=0;
    try{
     foreach(string line in Run(Wg,"show "+name+" latest-handshakes").Split('\n')){
      string[] col=line.Trim().Split('\t');if(col.Length==2)stamp=Math.Max(stamp,long.Parse(col[1]));
     }
     foreach(string line in Run(Wg,"show "+name+" transfer").Split('\n')){
      string[] col=line.Trim().Split('\t');if(col.Length==3){rx+=long.Parse(col[1]);tx+=long.Parse(col[2]);}
     }
    }catch{if(now-start>12)throw;continue;}
    if(stamp>0){online=true;Report("up "+rx+" "+tx);}
    else if(online){online=false;start=now;Report("wait");}
    else if(now-start>70){Report("timeout");break;}
   }
  }finally{
   try{if(installed)Run(Wire,"/uninstalltunnelservice "+name);}
   finally{File.Delete(path);Directory.Delete(folder);}
  }
 }
}
