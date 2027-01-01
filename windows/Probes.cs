using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using Row=System.Collections.Generic.Dictionary<string,object>;

namespace AmirWeb {
 sealed partial class Client {
  readonly SemaphoreSlim tcpSlots=new SemaphoreSlim(12);
  readonly SemaphoreSlim proxySlots=new SemaphoreSlim(Math.Min(5,Math.Max(3,Environment.ProcessorCount)));
  // Windows OpenVPN owns a TAP adapter while probing. Never race another probe for it.
  readonly SemaphoreSlim openSlot=new SemaphoreSlim(1);
  sealed class Results {
   public string error="";
   public SortedDictionary<long,List<Row>> ranked=new SortedDictionary<long,List<Row>>();
   public int left;
  }
  static async Task<long> TcpTime(string host,int port,CancellationToken cancel){
   if(port<1||port>65535||String.IsNullOrEmpty(host))return -1;
   using(var tcp=new TcpClient(host.Contains(":")?AddressFamily.InterNetworkV6:AddressFamily.InterNetwork))
   using(cancel.Register(()=>tcp.Close())){
    var clock=Stopwatch.StartNew();
    Task dial=tcp.ConnectAsync(host,port);
    if(await Task.WhenAny(dial,Task.Delay(2400,cancel))!=dial)return -1;
    await dial;
    return Math.Max(1,clock.ElapsedMilliseconds);
   }
  }
  sealed class Sample {
   public long ms=-1;
   public string error="";
   public void Read(string line){
    if(line==null)return;
    if(line.StartsWith("pong "))ms=long.Parse(line.Substring(5));
    else if(line!="wait"&&!line.StartsWith("up ")&&error=="")error=Describe(line);
   }
  }
  static void ProbeCore(string raw,Sample sample,CancellationToken cancel){
   string exe=Path.Combine(System.Windows.Forms.Application.StartupPath,"AmirWeb.Core.exe");
   var info=new ProcessStartInfo(exe,"probe"){
    WorkingDirectory=Environment.SystemDirectory,UseShellExecute=false,CreateNoWindow=true,
    RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
   };
   using(var child=Process.Start(info))
   using(cancel.Register(()=>{try{child.Kill();}catch{}})){
    child.BeginErrorReadLine();
    var output=child.StandardOutput.ReadToEndAsync();
    byte[] data=utf.GetBytes(Convert.ToBase64String(utf.GetBytes(raw))+"\n\n");
    child.StandardInput.BaseStream.Write(data,0,data.Length);child.StandardInput.Close();
    if(!child.WaitForExit(14000)){child.Kill();return;}
    foreach(string line in output.Result.Split(new[]{'\n','\r'},StringSplitOptions.RemoveEmptyEntries))
     sample.Read(line);
   }
  }
  async Task SampleGroup(Row[] rows,Results results,Broker broker,int batch,bool auto,bool tcp,CancellationToken token){
   Row row=rows[0];var sample=new Sample();
   string type=tcp?"":(string)row["type"],raw=tcp?"":(string)row["raw"];
   var slots=tcp?tcpSlots:type=="OpenVPN"?openSlot:proxySlots;
   await slots.WaitAsync(token);
   try{
    token.ThrowIfCancellationRequested();
    var live=active;
    if(tcp)sample.ms=await TcpTime((string)row["host"],Convert.ToInt32(row["port"]),token);
    else if(live!=null&&live.raw==raw)sample.ms=await live.Check(token);
    else if(type=="OpenVPN"){
     if(!Installed(type))sample.error=LocalError;
     else if(results.error==Denied)sample.error=Denied;
     else using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(token)){
      timeout.CancelAfter(28000);
      await Task.Run(()=>broker.Run("OpenProbe",raw,sample.Read,timeout.Token));
     }
    }else await Task.Run(()=>ProbeCore(raw,sample,token));
   }catch(OperationCanceledException){}
    catch(SocketException){}
    catch(Exception ex){if(!tcp)sample.error=ExceptionText(ex);}
   finally{slots.Release();}
   if(token.IsCancellationRequested)return;
   foreach(Row item in rows)Post(new{op="pong",id=item["id"],batch,ms=sample.ms});
   if(sample.ms>0){
    List<Row> bucket;
    if(!results.ranked.TryGetValue(sample.ms,out bucket))results.ranked[sample.ms]=bucket=new List<Row>();
    bucket.Add(row);
   }else if(sample.error==Denied||results.error==""&&sample.error!=Server)results.error=sample.error;
   results.left-=rows.Length;
   if(auto&&results.left>0)Post(new{op="status",state="wait",auto,scanning=true,left=results.left});
  }
  // Await continuations resume on the form thread, including all updates to the ranking.
  async Task<Results> Scan(Row request,Broker broker,bool auto,CancellationToken token){
   int batch=Convert.ToInt32(request["batch"]);
   bool tcp=!auto&&request.ContainsKey("kind")&&(string)request["kind"]=="tcp";
   var items=((System.Collections.IEnumerable)request["items"]).Cast<Row>().ToArray();
   var results=new Results{left=items.Length};
   if(auto)Post(new{op="status",state="wait",auto,scanning=true,left=items.Length});
   var groups=items.GroupBy(x=>tcp?(string)x["host"]+"\n"+x["port"]:(string)x["raw"]);
   await Task.WhenAll(groups.Select(g=>SampleGroup(g.ToArray(),results,broker,batch,auto,tcp,token)));
   token.ThrowIfCancellationRequested();
   if(results.ranked.Count==0&&!NetworkInterface.GetIsNetworkAvailable())results.error=Offline;
   Post(new{op="pingDone",batch,error=auto?"":results.error});
   return results;
  }
  async void StartBatch(Row request){
   CancelPing();var batch=manual=new CancellationTokenSource();
   try{using(var broker=new Broker())await Scan(request,broker,false,batch.Token);}
   catch(OperationCanceledException){}
   catch{Post(new{op="pingDone",batch=request["batch"],error=LocalError});}
   finally{if(manual==batch)manual=null;batch.Dispose();}
  }
 }
}
