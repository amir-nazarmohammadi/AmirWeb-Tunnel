package studio.amirweb.tunnel;

import android.app.*;
import android.content.*;
import android.net.*;
import android.os.*;
import android.system.Os;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
import com.wireguard.android.backend.*;
import com.wireguard.config.Config;
import com.wireguard.config.Interface;
import com.wireguard.crypto.Key;

public final class Engine extends VpnService {
 static volatile JSONObject last=Main.obj("op","status","state","down");
 private final Handler main=new Handler(Looper.getMainLooper());
 private volatile Session running;
 private Notification note(String label){
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("tunnel","اتصال VPN",NotificationManager.IMPORTANCE_LOW));
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE);
  PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Engine.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
  return new Notification.Builder(this,"tunnel").setSmallIcon(R.drawable.status).setContentTitle("AmirWeb Tunnel").setContentText(label).setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"قطع اتصال",stop).build()).build();
 }
 public int onStartCommand(Intent intent,int flags,int startId){
  if(intent==null||!"start".equals(intent.getAction())){halt("");return START_NOT_STICKY;}
  if(running!=null)return START_NOT_STICKY;
  JSONObject m=Main.request;Main.request=null;
  if(m==null){halt("");return START_NOT_STICKY;}
  startForeground(21,note("در حال اتصال…"));
  Session s=running=new Session(m);s.update(false);
  new Thread(s,"tunnel").start();
  return START_NOT_STICKY;
 }
 public void onRevoke(){main.post(()->halt("مجوز VPN لغو شد."));}
 public void onDestroy(){if(running!=null)halt("");super.onDestroy();}
 void halt(String error){
  Session old=running;running=null;
  if(old!=null)old.stop();
  last=Main.obj("op","status","state","down","error",error);Main.push(last);
  stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
 }
 final class Session implements Runnable,Tunnel {
  final JSONObject req;
  volatile boolean closed=false;
  volatile long since=0,rx=0,tx=0,waiting=SystemClock.elapsedRealtime();
  volatile java.lang.Process process;
  volatile LocalSocket connection,bound;
  volatile LocalServerSocket server;
  GoBackend backend;
  final ArrayList<String> apps=new ArrayList<>();
  boolean exclude;
  final ArrayDeque<FileDescriptor> fds=new ArrayDeque<>();
  String address,addr6,user,pass;
  int prefix=32,prefix6=128,mtu=1500;
  final Set<String> dns=new LinkedHashSet<>();
  String sock;
  final Runnable timeout=new Runnable(){public void run(){
   if(closed||running!=Session.this)return;
   if(since==0&&SystemClock.elapsedRealtime()-waiting>60000){halt("زمان اتصال به پایان رسید. سرور یا اینترنت را بررسی کنید.");return;}
   main.postDelayed(this,2000);
  }};
  Session(JSONObject m){req=m;}
  public String getName(){return "AmirWeb";}
  public void onStateChange(Tunnel.State state){if(state==Tunnel.State.DOWN&&!closed)end("اتصال WireGuard قطع شد.");}
  void end(String text){main.post(()->{if(running==this)halt(text);});}
  synchronized void update(boolean up){
   if(closed||running!=this)return;
   boolean change=(since!=0)!=up;
   if(change){since=up?System.currentTimeMillis():0;if(!up)waiting=SystemClock.elapsedRealtime();
    getSystemService(NotificationManager.class).notify(21,note(up?"متصل است":"در حال اتصال…"));}
   last=Main.obj("op","status","state",up?"up":"wait","id",req.optString("id"),"since",since,"rx",rx,"tx",tx);
   Main.push(last);
  }
  synchronized void stop(){
   closed=true;main.removeCallbacks(timeout);
   try{if(connection!=null)connection.close();}catch(Exception ignored){}
   try{if(server!=null)server.close();}catch(Exception ignored){}
   try{if(bound!=null)bound.close();}catch(Exception ignored){}
   if(process!=null)process.destroy();
  }
  public void run(){
   main.postDelayed(timeout,2000);
   boolean wire="WireGuard".equals(req.optString("type"));
   try{
    JSONArray list=req.getJSONArray("apps");
    String mode=req.getString("mode");
    exclude="exclude".equals(mode);
    if(!"all".equals(mode)&&!"include".equals(mode)&&!exclude)throw new IllegalArgumentException();
    if("all".equals(mode)!=(list.length()==0))throw new IllegalArgumentException();
    for(int i=0;i<list.length();i++)apps.add(list.getString(i));
    if(wire)wireguard(req.getString("raw"));else openvpn(req.getString("raw"));
   }catch(Throwable problem){
    if(!closed)end(wire?"راه‌اندازی WireGuard ممکن نشد. کلیدها و برنامه‌های انتخابی را بررسی کنید.":"اتصال OpenVPN برقرار نشد. سرور، گواهی و تنظیمات را بررسی کنید.");
   }finally{
    if(backend!=null)try{backend.setState(this,Tunnel.State.DOWN,null);}catch(Throwable ignored){}
    if(process!=null)process.destroy();
    if(sock!=null)new File(sock).delete();
    while(!fds.isEmpty())try{Os.close(fds.remove());}catch(Exception ignored){}
    if(!closed)end("");
   }
  }
  void wireguard(String body)throws Exception{
   Config cfg=Config.parse(new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
   if(!apps.isEmpty()){
    Interface i=cfg.getInterface();
    Interface.Builder routing=new Interface.Builder().setKeyPair(i.getKeyPair()).addAddresses(i.getAddresses()).addDnsServers(i.getDnsServers()).addDnsSearchDomains(i.getDnsSearchDomains()).setListenPort(i.getListenPort().orElse(0)).setMtu(i.getMtu().orElse(0));
    if(exclude)routing.excludeApplications(apps);
    else routing.includeApplications(apps);
    Interface f=routing.build();
    cfg=new Config.Builder().setInterface(f).addPeers(cfg.getPeers()).build();
   }
   backend=new GoBackend(getApplicationContext());
   if(closed)return;
   backend.setState(this,Tunnel.State.UP,cfg);
   while(!closed){
    Thread.sleep(1000);
    Statistics stats=backend.getStatistics(this);
    rx=stats.totalRx();tx=stats.totalTx();long lastTime=0;
    for(Key k:stats.peers())lastTime=Math.max(lastTime,stats.peer(k).latestHandshakeEpochMillis());
    // Idle WireGuard peers can legitimately go quiet. Require a handshake to go online.
    update(lastTime>0 || since!=0);
   }
  }
  void openvpn(String raw)throws Exception{
   Matcher auth=Pattern.compile("(?s)<auth-user-pass>\\n([^\\n]+)\\n([^\\n]+)\\n</auth-user-pass>").matcher(raw);
   if(auth.find()){user=auth.group(1);pass=auth.group(2);raw=auth.replaceFirst("auth-user-pass");}
   sock=new File(getCacheDir(),"mgmt-"+Long.toHexString(System.nanoTime())).getPath();
   bound=new LocalSocket();bound.bind(new LocalSocketAddress(sock,LocalSocketAddress.Namespace.FILESYSTEM));
   server=new LocalServerSocket(bound.getFileDescriptor());
   String lib=getApplicationInfo().nativeLibraryDir;
   ProcessBuilder pb=new ProcessBuilder(lib+"/libovpnexec.so","--config","stdin").directory(getCacheDir()).redirectErrorStream(true);
   pb.environment().put("LD_LIBRARY_PATH",lib);
   if(closed)return;
   process=pb.start();
   final java.lang.Process child=process;
   new Thread(()->{
    try(InputStream out=child.getInputStream()){byte[] sink=new byte[4096];while(out.read(sink)!=-1){}child.waitFor();}catch(Exception ignored){}
    if(!closed)end("پردازش OpenVPN متوقف شد. کانفیگ یا اعتبار سرور را بررسی کنید.");
   },"openvpn-monitor").start();
   String config="management "+sock+" unix\nmanagement-client\nmanagement-query-passwords\nmanagement-hold\nmachine-readable-output\nscript-security 0\n"+raw;
   try(OutputStream in=child.getOutputStream()){in.write(config.getBytes(StandardCharsets.UTF_8));}
   if(closed)return;
   connection=server.accept();
   if(connection.getPeerCredentials().getUid()!=android.os.Process.myUid())throw new IOException();
   InputStream input=connection.getInputStream();StringBuilder line=new StringBuilder();byte[] buf=new byte[8192];
   while(!closed){
    int n=input.read(buf);if(n<0)break;
    FileDescriptor[] fd=connection.getAncillaryFileDescriptors();if(fd!=null)Collections.addAll(fds,fd);
    for(int i=0;i<n;i++){
     if(buf[i]=='\n'){String command=line.toString();line.setLength(0);handle(command);}
     else if(buf[i]!='\r')line.append((char)(buf[i]&255));
     if(line.length()>131072)throw new IOException();
    }
   }
  }
  void send(String s)throws IOException{connection.getOutputStream().write((s+"\n").getBytes(StandardCharsets.UTF_8));}
  String quote(String s){return "\""+s.replace("\\","\\\\").replace("\"","\\\"")+"\"";}
  void protectFD()throws Exception{
   FileDescriptor f=fds.removeFirst();
   try(ParcelFileDescriptor p=ParcelFileDescriptor.dup(f)){if(!protect(p.getFd()))throw new IOException();}finally{Os.close(f);}
  }
  void handle(String s)throws Exception{
   if(s.startsWith(">HOLD:")){
    String[] hold=s.split(":");if(hold.length>2&&hold[2].matches("\\d+"))Thread.sleep(Math.min(5000,Long.parseLong(hold[2])*1000));
    send("state on\nbytecount 1\nhold release");
   }else if(s.startsWith(">STATE:")){
    String[] f=s.split(",");if(f.length<2)return;
    if(f[1].equals("CONNECTED"))update(true);
    else if(f[1].equals("RECONNECTING")||f[1].equals("EXITING"))update(false);
   }else if(s.startsWith(">BYTECOUNT:")){
    String[] b=s.substring(11).split(",");rx=Long.parseLong(b[0]);tx=Long.parseLong(b[1]);if(since>0)update(true);
   }else if(s.startsWith("PROTECTFD:"))protectFD();
   else if(s.startsWith(">PASSWORD:Verification Failed"))end("سرور نام کاربری یا رمز داخل کانفیگ را نپذیرفت.");
   else if(s.startsWith(">PASSWORD:Need 'Auth'")&&user!=null)send("username 'Auth' "+quote(user)+"\npassword 'Auth' "+quote(pass));
   else if(s.startsWith(">NEED-OK:")){
    int p=s.indexOf('\''),q=s.indexOf('\'',p+1);String name=s.substring(p+1,q);
    String extra=s.substring(s.indexOf(':',q)+1).trim();String[] args=extra.split(" +");
    String ack="needok '"+name+"' ";
    switch(name){
     case "PROTECTFD":protectFD();break;
     case "DNSSERVER":case "DNS6SERVER":dns.add(args[0]);break;
     case "IFCONFIG":
      address=args[0];mtu=Integer.parseInt(args[2]);prefix=32;
      if(args[1].startsWith("255.")){prefix=0;for(byte b:java.net.InetAddress.getByName(args[1]).getAddress())prefix+=Integer.bitCount(b&255);}
      break;
     case "IFCONFIG6":String[] pair=args[0].split("/");addr6=pair[0];prefix6=Integer.parseInt(pair[1]);mtu=Integer.parseInt(args[1]);break;
     case "PERSIST_TUN_ACTION":send(ack+"OPEN_BEFORE_CLOSE");return;
     case "OPENTUN":
      if(!"tun".equals(extra))throw new IOException();
      Builder b=new Builder().setSession("AmirWeb Tunnel").setMtu(mtu);
      if(address!=null)b.addAddress(address,prefix).addRoute("0.0.0.0",0);
      if(addr6!=null)b.addAddress(addr6,prefix6).addRoute("::",0);
      if(dns.isEmpty())b.addDnsServer(address!=null?"1.1.1.1":"2606:4700:4700::1111");
      else for(String d:dns)b.addDnsServer(d);
      for(String id:apps){
       if(exclude)b.addDisallowedApplication(id);
       else b.addAllowedApplication(id);
      }
      if(Build.VERSION.SDK_INT>=29)b.setMetered(false);
      try(ParcelFileDescriptor tun=b.establish()){
       if(tun==null)throw new IOException();
       connection.setFileDescriptorsForSend(new FileDescriptor[]{tun.getFileDescriptor()});
       send(ack+"ok");connection.setFileDescriptorsForSend(null);
      }
      dns.clear();addr6=address=null;return;
     case "ROUTE":case "ROUTE6":case "DNSDOMAIN":break;
     default:send(ack+"cancel");return;
    }
    send(ack+"ok");
   }
  }
 }
}