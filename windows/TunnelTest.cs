using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

// Do not accept an HTTPS reply from the normal Internet route as a VPN measurement.
internal static class TunnelTest {
 const string Host="www.gstatic.com";
 [DllImport("iphlpapi.dll")] static extern int GetBestInterface(uint address,out uint index);
 internal static IPAddress Endpoint(){
  var request=Dns.GetHostAddressesAsync(Host);
  if(!request.Wait(4000))throw new IOException();
  foreach(var address in request.Result){
   if(address.AddressFamily!=AddressFamily.InterNetwork)continue;
   var b=address.GetAddressBytes();
   if(b[0]==0||b[0]==10||b[0]==127||b[0]>=224||b[0]==169&&b[1]==254||
      b[0]==192&&b[1]==168||b[0]==172&&b[1]>=16&&b[1]<=31||b[0]==100&&b[1]>=64&&b[1]<128)continue;
   return address;
  }
  throw new IOException();
 }
 internal static uint Route(IPAddress address){
  uint index;
  return GetBestInterface(BitConverter.ToUInt32(address.GetAddressBytes(),0),out index)==0?index:0;
 }
 static bool Matches(NetworkInterface adapter,string type){
  if(type=="OpenVPN"){
   string desc=adapter.Description.ToLowerInvariant();
   return desc.Contains("tap-windows")||desc.Contains("openvpn")||desc.Contains("ovpn-dco");
  }
  return type=="WireGuard"?adapter.Name.StartsWith("AWT",StringComparison.Ordinal):adapter.Name=="AmirWeb";
 }
 internal static long Measure(string type,IPAddress endpoint,uint previous,CancellationToken cancel){
  try{
   var address=endpoint??Endpoint();
   uint index=Route(address);
   if(index==0||index==previous)return -1;
   foreach(var adapter in NetworkInterface.GetAllNetworkInterfaces()){
    if(adapter.OperationalStatus!=OperationalStatus.Up||!Matches(adapter,type)||!adapter.Supports(NetworkInterfaceComponent.IPv4))continue;
    var info=adapter.GetIPProperties();
    if(info.GetIPv4Properties().Index!=index)continue;
    foreach(var u in info.UnicastAddresses){
     if(u.Address.AddressFamily!=AddressFamily.InterNetwork||IPAddress.IsLoopback(u.Address))continue;
     using(var tcp=new TcpClient(new IPEndPoint(u.Address,0)))
     using(cancel.Register(()=>tcp.Close()))
     using(var timer=new System.Threading.Timer(o=>tcp.Close(),null,5500,Timeout.Infinite)){
      tcp.Client.SetSocketOption(SocketOptionLevel.IP,(SocketOptionName)31,IPAddress.HostToNetworkOrder((int)index)); // IP_UNICAST_IF
      var sw=Stopwatch.StartNew();
      tcp.Connect(address,443);
      using(var ssl=new SslStream(tcp.GetStream(),false)){
       ssl.AuthenticateAsClient(Host);
       byte[] request=Encoding.ASCII.GetBytes("GET /generate_204 HTTP/1.1\r\nHost: "+Host+"\r\nConnection: close\r\n\r\n");
       ssl.Write(request);
       byte[] first=new byte[13];int read=0;
       while(read<first.Length){int n=ssl.Read(first,read,first.Length-read);if(n==0)return -1;read+=n;}
       string status=Encoding.ASCII.GetString(first);
       if(status.StartsWith("HTTP/1.")&&status.Substring(9,3)=="204"&&Route(address)==index&&!cancel.IsCancellationRequested)
        return Math.Max(1,sw.ElapsedMilliseconds);
      }
     }
    }
   }
  }catch{}
  return -1;
 }
}
