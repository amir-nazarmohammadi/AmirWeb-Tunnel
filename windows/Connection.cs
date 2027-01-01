using System;
using System.IO;
using System.Collections.Concurrent;
using System.Net;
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
 static readonly AutoResetEvent Check=new AutoResetEvent(false);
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
    var commands=new BlockingCollection<string>(1);
    var watcher=new Thread(()=>{
     try{
      string line;
      while((line=r.ReadLine())!=null){
       if(line=="stop"){Cancel.Set();continue;}
       if(line=="ping"){Check.Set();continue;}
       if(line.Length>360000)break;
       Cancel.Reset();Check.Reset();
       if(!commands.TryAdd(line))break;
      }
     }catch{}finally{Cancel.Set();commands.CompleteAdding();}
    });
    watcher.IsBackground=true;watcher.Start();
    foreach(string command in commands.GetConsumingEnumerable()){
     try{
      int split=command.IndexOf(' ');if(split<0)return;
      string protocol=command.Substring(0,split),raw=Utf.GetString(Convert.FromBase64String(command.Substring(split+1)));
      if(raw.Length>262144||raw.Contains("\0")||raw.Contains("\r"))throw new InvalidDataException();
      if(Cancel.WaitOne(0))continue;
      if(protocol=="WireGuard")WireGuard(raw);
      else if(protocol=="OpenVPN"||protocol=="OpenProbe")OpenVpn(raw,protocol=="OpenProbe");
      else if(protocol=="AmneziaWG"||protocol=="VLESS"||protocol=="VMess"||protocol=="Shadowsocks"||protocol=="Trojan")Multi(raw);
      else throw new InvalidDataException();
     }catch(InvalidDataException){Report("invalid");}
      catch(UnauthorizedAccessException){Report("permission");}
      catch{Report("failed");}
     finally{Report("done");}
    }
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
  var allow=new HashSet<string>(("client tls-client block-outside-dns dev proto remote remote-random remote-random-hostname port rport nobind resolv-retry cipher data-ciphers data-ciphers-fallback auth verb mute-replay-warnings remote-cert-tls persist-key persist-tun key-direction reneg-sec connect-retry-max connect-retry connect-timeout inactive ping ping-restart ping-exit mssfix tun-mtu sndbuf rcvbuf push-peer-info explicit-exit-notify compress comp-lzo route route-ipv6 redirect-gateway redirect-private dhcp-option auth-nocache tls-version-min tls-version-max tls-cipher tls-ciphersuites verify-x509-name peer-fingerprint float pull fast-io keepalive fragment tun-mtu-extra topology allow-compression replay-window tcp-nodelay setenv-safe server-poll-timeout auth-retry tls-timeout").Split(' '));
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
 static void Multi(string raw){
  string path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"AmirWeb.Core.exe");
  using(var p=new Process()){
   p.StartInfo=Command(path,"");
   DataReceivedEventHandler log=(s,e)=>{
    string l=e.Data??"";
    if(Regex.IsMatch(l,@"^(up [0-9]+ [0-9]+|pong -?[0-9]+|invalid|tun|timeout|failed|certificate|stack|storage|descriptor)$"))Report(l);
   };
   p.OutputDataReceived+=log;p.Start();
   try{
    p.BeginOutputReadLine();p.BeginErrorReadLine();
    var w=new StreamWriter(p.StandardInput.BaseStream,Utf){AutoFlush=true};
    w.WriteLine(Convert.ToBase64String(Utf.GetBytes(raw)));w.WriteLine();
    while(!Cancel.WaitOne(250)&&!p.HasExited){if(Check.WaitOne(0))w.WriteLine("ping");}
    if(!p.HasExited)w.WriteLine("stop");
   }finally{if(!p.WaitForExit(5500))p.Kill();p.WaitForExit();}
  }
 }
 static string PrivateFolder(string name){
  string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),name);
  var acl=new DirectorySecurity();acl.SetAccessRuleProtection(true,false);
  foreach(var sid in new[]{WellKnownSidType.BuiltinAdministratorsSid,WellKnownSidType.LocalSystemSid})
   acl.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(sid,null),FileSystemRights.FullControl,InheritanceFlags.ObjectInherit|InheritanceFlags.ContainerInherit,PropagationFlags.None,AccessControlType.Allow));
  Directory.CreateDirectory(folder,acl);return folder;
 }
 static long[] Traffic(string text){
  long rx=-1,tx=-1,read=-1,write=-1;
  foreach(string entry in text.Split('\n')){
   var cells=entry.Trim().Split(',');long n;
   if(cells.Length!=2||!long.TryParse(cells[1],out n)||n<0)continue;
   switch(cells[0]){
    case "TCP/UDP read bytes":rx=n;break;
    case "TCP/UDP write bytes":tx=n;break;
    case "TUN/TAP read bytes":read=n;break;
    case "TUN/TAP write bytes":write=n;break;
    case "DCO read bytes":rx=Math.Max(rx,n);break;
    case "DCO write bytes":tx=Math.Max(tx,n);break;
   }
  }
  if(rx<=0&&write>0)rx=write;if(tx<=0&&read>0)tx=read;
  return rx<0||tx<0?null:new long[]{rx,tx};
 }
 static string ProbeProfile(string raw,IPAddress target){
  // Use only a temporary route for one HTTPS destination. Ignore DNS and
  // default routes from both the local profile and the server.
  var lines=new StringBuilder();bool block=false;
  foreach(string line in raw.Split('\n')){
   if(!block&&Regex.IsMatch(line.Trim(),@"^(?:redirect-gateway|redirect-private|route|route-ipv6|block-outside-dns|dhcp-option|connect-retry-max|connect-timeout|persist-tun)(?:\s|$)"))continue;
   if(line.StartsWith("<"))block=!line.StartsWith("</");
   lines.Append(line).Append('\n');
  }
  return lines.Append("route-nopull\npull-filter ignore \"dns \"\nconnect-retry-max 1\nconnect-timeout 6\nroute ").Append(target).Append(" 255.255.255.255 vpn_gateway\n").ToString();
 }
 static void OpenVpn(string raw,bool test){
  CheckOpen(raw);
  IPAddress endpoint=null;uint previous=0;
  if(test){
   try{endpoint=TunnelTest.Endpoint();}catch{Report("dns");return;}
   previous=TunnelTest.Route(endpoint);raw=ProbeProfile(raw,endpoint);
  }
  string signal="AmirWebExit"+Guid.NewGuid().ToString("N");
  string folder=PrivateFolder(signal),stats=Path.Combine(folder,"stats.txt");
  try{
  using(var stop=new EventWaitHandle(false,EventResetMode.ManualReset,signal))
  using(var p=new Process()){
   p.StartInfo=Command(Path.Combine(Programs,@"OpenVPN\bin\openvpn.exe"),"--service "+signal+" 0 --script-security 1 --status \""+stats+"\" 1 --config stdin");
   p.StartInfo.WorkingDirectory=folder;
   p.StartInfo.EnvironmentVariables["TEMP"]=folder;
   p.StartInfo.EnvironmentVariables["TMP"]=folder;
   long waiting=DateTime.UtcNow.Ticks;
   DataReceivedEventHandler log=(s,e)=>{
    string l=e.Data??"";
    if(l.Contains("Initialization Sequence Completed")){Interlocked.Exchange(ref waiting,0);if(!test)Report("up 0 0");}
    if(l.Contains("VERIFY ERROR")||l.Contains("certificate verify failed"))Report("cert");
    if(l.Contains("Options error:")&&!l.Contains("[PUSH-OPTIONS]")&&!l.Contains("Please correct these errors")){
     Report(l.Contains("--tmp-dir")?"storage":"invalid");
    }
    if(l.Contains("All tap-windows6 adapters")||l.Contains("There are no TAP-Windows")||l.Contains("Cannot open TUN/TAP")||l.Contains("All ovpn-dco adapters"))Report("tun");
    if(l.Contains("Cannot resolve host"))Report("dns");
    if(l.Contains("Connection refused")||l.Contains("Connection timed out")||l.Contains("TLS key negotiation failed"))Report("timeout");
    if(l.Contains("AUTH_FAILED")){Report("auth");Cancel.Set();}
    if(l.Contains("Restart pause")||l.Contains("process restarting")){if(Interlocked.Read(ref waiting)==0)Interlocked.Exchange(ref waiting,DateTime.UtcNow.Ticks);Report("wait");}
   };
   p.OutputDataReceived+=log;p.ErrorDataReceived+=log;
   p.Start();
   try{
    p.BeginOutputReadLine();p.BeginErrorReadLine();
    byte[] data=Utf.GetBytes(raw+"\n");p.StandardInput.BaseStream.Write(data,0,data.Length);p.StandardInput.Close();
    long lastReport=0;
    while(!Cancel.WaitOne(250)&&!p.HasExited){
     long t=Interlocked.Read(ref waiting);
     if(test&&t==0){
      long measured=TunnelTest.Measure("OpenVPN",endpoint,previous,CancellationToken.None);
      Report("pong "+measured);break;
     }
     if(!test&&t==0&&DateTime.UtcNow.Ticks-lastReport>=TimeSpan.TicksPerSecond){
      lastReport=DateTime.UtcNow.Ticks;
      try{
       using(var file=new FileStream(stats,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
       using(var reader=new StreamReader(file)){
        var pair=Traffic(reader.ReadToEnd());if(pair!=null)Report("up "+pair[0]+" "+pair[1]);
       }
      }catch(IOException){}
     }
     if(t!=0&&DateTime.UtcNow.Ticks-t>TimeSpan.FromSeconds(test?18:60).Ticks){Report("timeout");break;}
    }
   }finally{
    stop.Set();
    if(!p.WaitForExit(6000))p.Kill();
    p.WaitForExit();
   }
  }
  }finally{File.Delete(stats);Directory.Delete(folder);}
 }
 static void WireGuard(string raw){
  foreach(string entry in raw.Split('\n')){
   string line=entry.Trim();
   if(line.Length!=0&&!line.StartsWith("#")&&!Regex.IsMatch(line,@"(?i)^(?:\[(?:Interface|Peer)\]$|(?:PrivateKey|Address|DNS|ListenPort|MTU|PublicKey|Endpoint|PresharedKey|AllowedIPs|PersistentKeepalive)\s*=)"))throw new InvalidDataException();
  }
  string name="AWT"+Guid.NewGuid().ToString("N").Substring(0,10);
  string folder=PrivateFolder(name);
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
