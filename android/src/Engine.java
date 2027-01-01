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
 private static String size(long n){
  int i=0;double v=n;while(v>=1024&&i<4){i++;v/=1024;}
  return String.format(Locale.US,"%.1f %s",v,new String[]{"B","KB","MB","GB","TB"}[i]);
 }
 private Notification note(String label){
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("tunnel","اتصال VPN",NotificationManager.IMPORTANCE_LOW));
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE);
  PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Engine.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
  Session session=running;
  if(session!=null&&session.since!=0)label="دانلود ↓ ‎"+size(session.rx)+"    آپلود ↑ ‎"+size(session.tx);
  return new Notification.Builder(this,"tunnel").setSmallIcon(R.drawable.status).setContentTitle(session!=null&&session.since!=0?"AmirWeb Tunnel  •  متصل":"AmirWeb Tunnel").setContentText(label).setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"قطع اتصال",stop).build()).build();
 }

 static final String SERVER="اتصال برقرار نشد ممکن است سرورها در حال آپدیت باشند یا عوض شده باشند جهت دریافت کانفیگ جدید به کانال تلگرامی ما مراجعه کنید";
 static final String PERMISSION="اندروید مجوز VPN را نداد. مجوز برنامه و تنظیم «VPN همیشه روشن» را بررسی کنید.";
 static final String NETWORK="اتصال اینترنت در دسترس نیست. دادهٔ همراه یا وای‌فای را بررسی کنید.";
 static final String DNS="آدرس سرور پیدا نشد. اینترنت و DNS را بررسی کنید.";
 static final String INTERFACE="اندروید رابط تونل را ایجاد نکرد. مجوز VPN، اتصال قبلی و فهرست برنامه‌ها را بررسی کنید.";
 static final String NATIVE="اجرای موتور روی این دستگاه ممکن نشد. نسخهٔ یونیورسال را دوباره نصب کنید. ";
 static final String STORAGE="فضای موقت برنامه در دسترس نیست. فضای خالی دستگاه را بررسی کنید.";
 static final String CERT="گواهی تأیید نشد. تاریخ و ساعت گوشی و اعتبار گواهی سرور را بررسی کنید.";
 private final ExecutorService tunnels=Executors.newSingleThreadExecutor();
 private ExecutorService probes;
 private final ExecutorService tcpChecks=Executors.newFixedThreadPool(12);
 private String errorId="";
 @Override public void onCreate(){
  super.onCreate();
  ActivityManager am=getSystemService(ActivityManager.class);
  int limit=am.isLowRamDevice()||am.getMemoryClass()<192?3:Math.min(5,Math.max(3,Runtime.getRuntime().availableProcessors()));
  probes=Executors.newFixedThreadPool(limit);
 }
 private final ArrayDeque<JSONObject> order=new ArrayDeque<>();
 private JSONObject plan;
 private Batch batch;
 private boolean automatic,wasOnline;
 private int retries;
 private String lastError="";
 private final Runnable resume=()->nextServer();
 private boolean online(){
  ConnectivityManager cm=getSystemService(ConnectivityManager.class);
  for(Network n:cm.getAllNetworks()){
   NetworkCapabilities cap=cm.getNetworkCapabilities(n);
   if(cap!=null&&cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)&&cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN))return true;
  }
  return false;
 }
 public int onStartCommand(Intent intent,int flags,int startId){
  String action=intent==null?"":intent.getAction();
  if("cancelPing".equals(action)){if(batch!=null&&!batch.select)batch.cancel();if(plan==null)stopSelf();return START_NOT_STICKY;}
  if("ping".equals(action)){
   JSONObject request=Main.pingRequest;Main.pingRequest=null;
   if(request!=null&&batch==null)scan(request,false);
   else if(request!=null)Main.push(Main.obj("op","pingDone","batch",request.optInt("batch")));
   if(plan==null&&batch==null)stopSelf();
   return START_NOT_STICKY;
  }
  if(!"start".equals(action)){halt("");return START_NOT_STICKY;}
  JSONObject m=Main.request;Main.request=null;
  if(plan!=null)return START_NOT_STICKY;
  if(m==null){halt("");return START_NOT_STICKY;}
  if(batch!=null)batch.cancel();
  errorId="";plan=m;automatic=m.optBoolean("auto");wasOnline=false;retries=0;lastError="";
  startForeground(21,note(automatic?"در حال سنجش سرورها…":"در حال اتصال…"));
  if(automatic)scan(m,true);else launch(m);
  return START_NOT_STICKY;
 }
 void launch(JSONObject profile){
  if(plan==null)return;
  errorId=profile.optString("id");
  Session s=running=new Session(profile,false);
  s.update(false);
  tunnels.execute(s);
 }
 void scan(JSONObject request,boolean select){
  JSONArray items=request.optJSONArray("items");
  if(items==null||items.length()==0){
   if(select)halt("فهرست سرورها خالی است.");
   else Main.push(Main.obj("op","pingDone","batch",request.optInt("batch")));
   return;
  }
  if(select){last=Main.obj("op","status","state","wait","auto",true,"scanning",true,"left",items.length());Main.push(last);}
  batch=new Batch(request.optInt("batch"),select,items.length());
  boolean tcp=!select&&"tcp".equals(request.optString("kind"));
  // Identical profiles with different display names should not race a second
  // login on the same account. Fan out one measurement to their rows.
  Map<String,List<JSONObject>> unique=new LinkedHashMap<>();
  for(int i=0;i<items.length();i++){
   JSONObject profile=items.optJSONObject(i);
   String key=tcp?profile.optString("host")+"\n"+profile.optInt("port"):profile.optString("raw");
   List<JSONObject> group=unique.get(key);
   if(group==null){group=new ArrayList<>();unique.put(key,group);}
   group.add(profile);
  }
  for(List<JSONObject> group:unique.values())batch.submit(group,tcp);
 }
 final class Batch{
  final int token;
  final boolean select;
  final Set<Session> jobs=Collections.synchronizedSet(new HashSet<>());
  final TreeMap<Long,List<JSONObject>> results=new TreeMap<>();
  int remaining;
  String issue="";
  volatile boolean cancelled;
  Batch(int id,boolean auto,int count){token=id;select=auto;remaining=count;}
  final Map<Session,List<JSONObject>> aliases=new HashMap<>();
  void submit(List<JSONObject> group,boolean tcp){
   JSONObject profile=group.get(0);
   Session test=new Session(profile,true);
   aliases.put(test,group);
   jobs.add(test);
   (tcp?tcpChecks:probes).execute(()->{
    if(cancelled)return;
    try{
     Session live=running;
     if(tcp)test.delay=test.tcpPing();
     else if(live!=null&&live.req.optString("raw").equals(profile.optString("raw"))){
      test.delay=live.checkNow();
     }else test.run();
    }catch(Exception e){test.reason="سنجش مسیر این سرور ممکن نشد.";}
    finally{jobs.remove(test);main.post(()->complete(test));}
   });
  }
  void complete(Session test){
   if(cancelled||batch!=this)return;
   List<JSONObject> group=aliases.remove(test);
   if(group==null)group=Collections.singletonList(test.req);
   for(JSONObject item:group)
    Main.push(Main.obj("op","pong","id",item.optString("id"),"batch",token,"ms",test.delay));
   if(test.delay>0)results.computeIfAbsent(test.delay,k->new ArrayList<>()).add(test.req);
   else if(!test.reason.isEmpty()&&!test.reason.equals(SERVER)&&issue.isEmpty())issue=test.reason;
   remaining-=group.size();
   if(remaining>0){
    if(select){
     last=Main.obj("op","status","state","wait","auto",true,"scanning",true,"left",remaining);
     Main.push(last);
    }
    return;
   }
   batch=null;
   Main.push(Main.obj("op","pingDone","batch",token,"error",results.isEmpty()&&!select?(!online()?NETWORK:issue):""));
   if(select){
    for(List<JSONObject> list:results.values())order.addAll(list);
    if(order.isEmpty()){
     if(errorId.isEmpty())errorId=plan.optString("selected");
     halt(!online()?NETWORK:issue.isEmpty()?SERVER:issue);return;
    }
    nextServer();
   }else if(plan==null)stopSelf();
  }
  void cancel(){
   cancelled=true;
   synchronized(jobs){for(Session s:jobs)s.stop();}
   jobs.clear();batch=null;
   Main.push(Main.obj("op","pingDone","batch",token));
  }
 }
 void failed(Session s,String error){
  if(running!=s||s.closed)return;
  if(!automatic||PERMISSION.equals(error)||INTERFACE.equals(error)||STORAGE.equals(error)||s.fatal){halt(error);return;}
  if(s.since!=0||s.connectedOnce){wasOnline=true;retries=0;}
  lastError=error;
  running=null;s.stop();
  if(batch!=null)batch.cancel();
  last=Main.obj("op","status","state","wait","auto",true,"switching",true);
  Main.push(last);
  try{getSystemService(NotificationManager.class).notify(21,note("در حال بررسی سرور بعدی…"));}catch(SecurityException ignored){}
  main.postDelayed(resume,800);
 }
 void nextServer(){
  if(!automatic||plan==null||running!=null)return;
  if(VpnService.prepare(this)!=null){halt(PERMISSION);return;}
  if(!online()){
   if(!wasOnline){halt(NETWORK);return;}
   last=Main.obj("op","status","state","wait","auto",true,"offline",true);Main.push(last);
   main.postDelayed(resume,4000);return;
  }
  if(!order.isEmpty()){launch(order.removeFirst());return;}
  if(wasOnline&&retries++==0){scan(plan,true);return;}
  halt(lastError.isEmpty()?SERVER:lastError);
 }
 public void onRevoke(){main.post(()->halt("مجوز VPN لغو شد."));}
 public void onDestroy(){
  if(plan!=null||batch!=null)halt("");
  tunnels.shutdownNow();probes.shutdownNow();tcpChecks.shutdownNow();super.onDestroy();
 }
 void halt(String error){
  main.removeCallbacks(resume);
  if(batch!=null)batch.cancel();
  plan=null;automatic=false;order.clear();
  Session old=running;running=null;
  if(old!=null)old.stop();
  last=Main.obj("op","status","state","down","error",error,"serverError",SERVER.equals(error),"errorId",errorId);Main.push(last);
  stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
 }
 // The loader and its native directory must belong to this installed process,
 // even when an emulator also advertises translated ARM ABIs.
 private String verifiedLauncher;
 private ProcessBuilder openProcess(String lib,String executable,String... args)throws IOException{
  File work=getCacheDir();
  if(!work.isDirectory()||!work.canWrite())throw new IOException(STORAGE);
  List<String> command=new ArrayList<>();
  command.add(executable);Collections.addAll(command,args);
  ProcessBuilder pb=new ProcessBuilder(command).directory(work).redirectErrorStream(true);
  pb.environment().put("LD_LIBRARY_PATH",lib);
  // Some Android processes inherit no TMPDIR or an inaccessible /tmp.
  pb.environment().put("TMPDIR",work.getAbsolutePath());
  return pb;
 }
 private boolean isX86OpenVpn(String dir)throws IOException{
  // Read e_machine, not the list of ABIs the device can emulate.
  try(RandomAccessFile f=new RandomAccessFile(new File(dir,"libopenvpn.so"),"r")){
   f.seek(18);return f.readUnsignedByte()==3&&f.readUnsignedByte()==0;
  }
 }
 private synchronized String openLauncher(String lib)throws Exception{
  if(verifiedLauncher!=null)return verifiedLauncher;
  String normal=Build.VERSION.SDK_INT<28?"libovpncompat.so":"libovpnexec.so";
  for(String binary:new String[]{"libovpnstart.so",normal,Build.VERSION.SDK_INT<28?"libovpnexec.so":"libovpncompat.so"}){
   File file=new File(lib,binary);
   if(!file.canExecute())continue;
   ProcessBuilder pb=openProcess(lib,file.getPath(),"--version");
   java.lang.Process child=null;
   try{
    child=pb.start();
    if(child.waitFor(4,TimeUnit.SECONDS)){
     try(BufferedReader ver=new BufferedReader(new InputStreamReader(child.getInputStream(),StandardCharsets.UTF_8))){
      String line;while((line=ver.readLine())!=null)if(line.contains("OpenVPN 2.")){
       verifiedLauncher=file.getPath();return verifiedLauncher;
      }
     }
    }
   }catch(IOException ignored){}finally{if(child!=null)child.destroy();}
  }
  throw new IOException();
 }
 final class Session implements Runnable,Tunnel {
  final JSONObject req;
  volatile boolean closed=false;
  volatile long since=0,rx=0,tx=0,waiting=SystemClock.elapsedRealtime();
  long lastNotification=0;
  volatile String reason="";
  volatile java.lang.Process process;
  volatile LocalSocket connection,bound;
  volatile java.net.Socket tcpSocket;
  volatile LocalServerSocket server;
  GoBackend backend;
  final ArrayList<String> apps=new ArrayList<>();
  boolean exclude;
  final ArrayDeque<FileDescriptor> fds=new ArrayDeque<>();
  String address,addr6,user,pass;
  int prefix=32,prefix6=128,mtu=1500;
  final Set<String> dns=new LinkedHashSet<>();
  String sock;

  final boolean testing,auto,open,wire;
  final JSONObject routing;
  volatile boolean connectedOnce,fatal,healthBusy;
  volatile long delay=-1,lastCheck;
  volatile java.lang.Process helper;
  volatile ParcelFileDescriptor probeEnd;
  final Object reply=new Object();
  long replies;
  int misses;
  final Runnable timeout=new Runnable(){public void run(){
   if(closed)return;
   if(testing){if(!closed&&reason.isEmpty())reason=online()?SERVER:NETWORK;stop();return;}
   if(running!=Session.this)return;
   long now=SystemClock.elapsedRealtime();
   if(since==0&&now-waiting>(auto?26000:60000)){
    failed(Session.this,!online()?NETWORK:reason.isEmpty()?SERVER:reason);return;
   }
   if(since!=0&&!healthBusy&&now-lastCheck>30000){
    healthBusy=true;lastCheck=now;
    probes.execute(()->{
     long ms=checkNow();
     if(!closed&&running==Session.this){
      Main.push(Main.obj("op","pong","id",req.optString("id"),"ms",ms));
      if(ms>0)misses=0;
      else if(++misses>=2&&auto)end(online()?SERVER:NETWORK);
     }
     healthBusy=false;
    });
   }
   main.postDelayed(this,2000);
  }};
  Session(JSONObject m,boolean probe){
   req=m;testing=probe;auto=!probe&&automatic;routing=plan;
   open="OpenVPN".equals(m.optString("type"));wire="WireGuard".equals(m.optString("type"));
  }
  public String getName(){return "AmirWeb";}
  public void onStateChange(Tunnel.State state){if(state==Tunnel.State.DOWN&&!closed)end("اتصال WireGuard قطع شد.");}
  void end(String text){
   if(testing){if(reason.isEmpty())reason=text;stop();return;}
   main.post(()->failed(this,text));
  }
  synchronized void update(boolean up){
   if(closed||testing||running!=this)return;
   boolean change=(since!=0)!=up;
   if(change){
    since=up?System.currentTimeMillis():0;
    if(!up)waiting=SystemClock.elapsedRealtime();
    else{reason="";connectedOnce=true;lastCheck=open?SystemClock.elapsedRealtime()-30000:SystemClock.elapsedRealtime();}
   }
   if(change||up&&SystemClock.elapsedRealtime()-lastNotification>=2000){
    lastNotification=SystemClock.elapsedRealtime();
    try{getSystemService(NotificationManager.class).notify(21,note(up?"متصل است":"در حال اتصال…"));}catch(SecurityException ignored){}}
   last=Main.obj("op","status","state",up?"up":"wait","id",req.optString("id"),"since",since,"rx",rx,"tx",tx,"auto",auto);
   Main.push(last);
  }
  synchronized void stop(){
   closed=true;main.removeCallbacks(timeout);
   synchronized(reply){reply.notifyAll();}
   try{if(tcpSocket!=null)tcpSocket.close();}catch(IOException ignored){}
   try{if(probeEnd!=null)probeEnd.close();}catch(Exception ignored){}
   try{if(connection!=null)connection.shutdownInput();}catch(Exception ignored){}
   try{if(connection!=null)connection.close();}catch(Exception ignored){}
   try{if(bound!=null)Os.shutdown(bound.getFileDescriptor(),android.system.OsConstants.SHUT_RDWR);}catch(Exception ignored){}
   try{if(server!=null)server.close();}catch(Exception ignored){}
   try{if(bound!=null)bound.close();}catch(Exception ignored){}
   terminate(process);terminate(helper);
  }
  void terminate(java.lang.Process child){
   if(child==null)return;
   child.destroy();
   main.postDelayed(()->{if(child.isAlive())child.destroyForcibly();},1400);
  }
  long tcpPing(){
   String host=req.optString("host");
   int port=req.optInt("port");
   if(closed||host.isEmpty()||port<1||port>65535)return -1;
   try(java.net.Socket socket=new java.net.Socket()){
    tcpSocket=socket;
    java.net.InetSocketAddress target=new java.net.InetSocketAddress(host,port);
    if(closed||target.isUnresolved())return -1;
    if(running!=null&&!protect(socket))return -1;
    long start=SystemClock.elapsedRealtime();
    socket.connect(target,2400);
    return closed?-1:Math.max(1,SystemClock.elapsedRealtime()-start);
   }catch(IOException|IllegalArgumentException e){return -1;}
   finally{tcpSocket=null;}
  }
  long checkNow(){
   if(closed||since==0&&!wire)return -1;
   if(!open&&!wire){
    synchronized(reply){
     long version=replies;
     try{
      process.getOutputStream().write("ping\n".getBytes(StandardCharsets.US_ASCII));process.getOutputStream().flush();
      long end=SystemClock.elapsedRealtime()+12000;
      while(!closed&&version==replies){
       long left=end-SystemClock.elapsedRealtime();if(left<=0)return -1;
       reply.wait(left);
      }
      return closed?-1:delay;
     }catch(Exception e){return -1;}
    }
   }
   ConnectivityManager cm=getSystemService(ConnectivityManager.class);
   for(Network n:cm.getAllNetworks()){
    NetworkCapabilities caps=cm.getNetworkCapabilities(n);
    if(caps==null||!caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))continue;
    if(Build.VERSION.SDK_INT>=30&&caps.getOwnerUid()>=0&&caps.getOwnerUid()!=android.os.Process.myUid())continue;
    // Do not let an ordinary default-network request count as a VPN ping.
    LinkProperties links=cm.getLinkProperties(n);
    if(links==null)continue;
    for(String url:new String[]{"https://1.1.1.1/cdn-cgi/trace","https://8.8.8.8/","https://[2606:4700:4700::1111]/cdn-cgi/trace"}){
     if(closed)return -1;
     java.net.HttpURLConnection http=null;
     try{
      java.net.URL dest=new java.net.URL(url);
      java.net.InetAddress ip=java.net.InetAddress.getByName(dest.getHost());
      boolean routed=false;for(RouteInfo route:links.getRoutes())if(route.matches(ip)){routed=true;break;}
      if(!routed)continue;
      long t=SystemClock.elapsedRealtime();
      http=(java.net.HttpURLConnection)n.openConnection(dest,java.net.Proxy.NO_PROXY);
      http.setUseCaches(false);http.setInstanceFollowRedirects(false);http.setConnectTimeout(4000);http.setReadTimeout(4000);
      http.setRequestProperty("Connection","close");
      int code=http.getResponseCode();
      if(code>=200&&code<400)return Math.max(1,SystemClock.elapsedRealtime()-t);
     }catch(Exception ignored){}finally{if(http!=null)http.disconnect();}
    }
   }
   return -1;
  }
  String error(Throwable problem){
   if(STORAGE.equals(problem.getMessage()))return STORAGE;
   if(problem instanceof java.net.UnknownHostException)return online()?DNS:NETWORK;
   if(problem instanceof android.content.pm.PackageManager.NameNotFoundException){
    fatal=true;return "یکی از برنامه‌های انتخابی حذف شده است. فهرست تونل برنامه‌ها را دوباره ذخیره کنید.";}
   if(problem instanceof SecurityException)return PERMISSION;
   if(problem instanceof LinkageError)return NATIVE+Build.SUPPORTED_ABIS[0];
   if(problem instanceof BackendException)switch(((BackendException)problem).getReason()){
    case VPN_NOT_AUTHORIZED:return PERMISSION;
    case UNABLE_TO_START_VPN:case TUN_CREATION_ERROR:return INTERFACE;
    case DNS_RESOLUTION_FAILURE:return DNS;
    default:return "راه‌اندازی WireGuard ممکن نشد. کلیدها و آدرس رابط را بررسی کنید.";
   }
   if(!reason.isEmpty())return reason;
   if(problem instanceof InterruptedIOException)return online()?SERVER:NETWORK;
   if(wire)return "تنظیمات WireGuard خوانده نشد. کلیدها، آدرس و مسیرهای کانفیگ را بررسی کنید.";
   if(!online())return NETWORK;
   return open?"ارتباط با OpenVPN متوقف شد. نسخهٔ اندروید و تنظیمات کانفیگ را بررسی کنید.":"ارتباط داخلی با موتور تونل قطع شد. برنامه را دوباره باز کنید.";
  }
  public void run(){
   if(closed)return;
   waiting=SystemClock.elapsedRealtime();
   main.postDelayed(timeout,testing?(open?18000:14000):2000);
   try{
    if(!testing){
     JSONArray list=routing.getJSONArray("apps");
     String mode=routing.getString("mode");
     exclude="exclude".equals(mode);
     if(!"all".equals(mode)&&!"include".equals(mode)&&!exclude)throw new IllegalArgumentException();
     if("all".equals(mode)!=(list.length()==0))throw new IllegalArgumentException();
     for(int i=0;i<list.length();i++)apps.add(list.getString(i));
     if((wire||open)&&"include".equals(mode))apps.add(getPackageName());
    }
    String raw=req.getString("raw");
    if(wire&&!testing)wireguard(raw);
    else if(open)openvpn(raw);
    else multi(raw);
   }catch(Throwable problem){
    if(!closed){reason=error(problem);end(reason);}
   }finally{
    if(backend!=null)try{backend.setState(this,Tunnel.State.DOWN,null);}catch(Throwable ignored){}
    if(testing)stop();
    if(process!=null)process.destroy();
    if(sock!=null)new File(sock).delete();
    while(!fds.isEmpty())try{Os.close(fds.remove());}catch(Exception ignored){}
    if(!closed)end(reason.isEmpty()?"ارتباط با موتور تونل قطع شد.":reason);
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
   // A passive peer may never initiate a handshake until data is sent.
   // Route only the test request through this VPN network, never the default.
   probes.execute(()->{
    if(!closed&&since==0){
     long ms=checkNow();
     if(ms>0&&!closed&&running==this){
      lastCheck=SystemClock.elapsedRealtime();
      Main.push(Main.obj("op","pong","id",req.optString("id"),"ms",ms));
     }
    }
   });
   while(!closed){
    Thread.sleep(1000);
    Statistics stats=backend.getStatistics(this);
    rx=stats.totalRx();tx=stats.totalTx();long lastTime=0;
    for(Key k:stats.peers())lastTime=Math.max(lastTime,stats.peer(k).latestHandshakeEpochMillis());
    // Idle WireGuard peers can legitimately go quiet. Require a handshake to go online.
    update(lastTime>0 || since!=0);
   }
  }
  void listen()throws Exception{
   sock=new File(getCacheDir(),"aw-"+Long.toHexString(System.nanoTime())).getPath();
   bound=new LocalSocket();bound.bind(new LocalSocketAddress(sock,LocalSocketAddress.Namespace.FILESYSTEM));
   server=new LocalServerSocket(bound.getFileDescriptor());
  }
  void acceptLocal()throws Exception{
   connection=server.accept();
   if(connection.getPeerCredentials().getUid()!=android.os.Process.myUid())throw new IOException();
  }

  String abi(){
   String folder=new File(getApplicationInfo().nativeLibraryDir).getName();
   return folder+" · Android "+Build.VERSION.RELEASE;
  }
  java.lang.Process startCore(String mode,String raw,String ip,boolean extra)throws Exception{
   reason=NATIVE+abi();
   String lib=getApplicationInfo().nativeLibraryDir;
   ProcessBuilder pb=new ProcessBuilder(lib+"/libamircore.so",mode).directory(getCacheDir()).redirectErrorStream(true);
   pb.environment().put("TMPDIR",getCacheDir().getAbsolutePath());
   pb.environment().put("HOME",getCacheDir().getAbsolutePath());
   File roots=new File("/apex/com.android.conscrypt/cacerts");
   pb.environment().put("SSL_CERT_DIR",roots.isDirectory()?roots.getPath():"/system/etc/security/cacerts");
   pb.environment().put("GOMEMLIMIT",testing?"48MiB":"112MiB");
   pb.environment().put("GOMAXPROCS",testing?"2":"4");
   if(closed)throw new IOException();
   java.lang.Process child=pb.start();
   if(extra)helper=child;else process=child;
   reason="";
   if(closed){child.destroy();throw new IOException();}
   String data=android.util.Base64.encodeToString(raw.getBytes(StandardCharsets.UTF_8),android.util.Base64.NO_WRAP)+"\n"+ip+"\n";
   child.getOutputStream().write(data.getBytes(StandardCharsets.UTF_8));child.getOutputStream().flush();
   return child;
  }
  void readCore(java.lang.Process child){
   try(BufferedReader br=new BufferedReader(new InputStreamReader(child.getInputStream(),StandardCharsets.UTF_8))){
    String line;
    while(!closed&&(line=br.readLine())!=null){
     if(line.matches("up [0-9]+ [0-9]+")&&!testing){
      String[] values=line.split(" ");rx=Long.parseLong(values[1]);tx=Long.parseLong(values[2]);update(true);
     }else if(line.matches("pong -?[0-9]+")){
      synchronized(reply){delay=Long.parseLong(line.substring(5));replies++;reply.notifyAll();}
      if(!testing&&!closed&&running==this&&since==0)Main.push(Main.obj("op","pong","id",req.optString("id"),"ms",delay));
     }else if(line.equals("timeout"))reason=online()?SERVER:NETWORK;
     else if(line.equals("certificate"))reason=CERT;
     else if(line.equals("descriptor"))reason="رابط اندروید به موتور تونل تحویل نشد. یک بار اتصال را قطع و دوباره امتحان کنید.";
     else if(line.equals("storage"))reason=STORAGE;
     else if(line.equals("stack"))reason="موتور نتوانست پردازش بسته‌های تونل را شروع کند. "+abi();
     else if(line.equals("failed"))reason="موتور هنگام راه‌اندازی متوقف شد. "+abi();
     else if(line.equals("invalid"))reason="تنظیمات "+req.optString("type")+" با این نسخه سازگار نیست. مشخصات کانفیگ را بررسی کنید.";
     else if(line.contains("CANNOT LINK EXECUTABLE")||line.contains("cannot locate symbol"))reason=NATIVE+abi();
    }
   }catch(Exception ignored){}
   if(!closed&&reason.isEmpty()&&delay<=0&&since==0)
    reason="موتور تونل قبل از دریافت پاسخ متوقف شد. "+abi();
  }
  void sendFD(LocalSocket dest,FileDescriptor fd,byte[] bytes)throws IOException{
   dest.setFileDescriptorsForSend(new FileDescriptor[]{fd});
   try{dest.getOutputStream().write(bytes);dest.getOutputStream().flush();}
   finally{dest.setFileDescriptorsForSend(null);}
  }
  void testOpen()throws Exception{
   if(probeEnd==null||address==null&&addr6==null)throw new IOException();
   String local=address!=null?address+"/32":addr6+"/128";
   java.lang.Process child=startCore(sock,"openprobe",local,true);
   try(LocalSocket peer=server.accept()){
    if(peer.getPeerCredentials().getUid()!=android.os.Process.myUid())throw new IOException();
    sendFD(peer,probeEnd.getFileDescriptor(),new byte[]{1});
   }
   readCore(child);stop();
  }
  void multi(String raw)throws Exception{
   String ip=java.net.InetAddress.getByName(req.getString("host")).getHostAddress();
   if(testing){readCore(startCore("probe",raw,ip,false));return;}
   listen();
   final java.lang.Process child=startCore(sock,raw,ip,false);
   new Thread(()->{
    readCore(child);
    if(!closed)end(reason.isEmpty()?"موتور تونل متوقف شد. "+abi():reason);
   },"core-monitor").start();
   acceptLocal();
   reason=INTERFACE;
   Builder b=new Builder().setSession("AmirWeb Tunnel").setMtu(1400)
    .addAddress("198.18.0.1",30).addAddress("fdfe:dcba:9876::1",126)
    .addRoute("0.0.0.0",0).addRoute("::",0).addDnsServer("198.18.0.2");
   if(apps.isEmpty()||exclude)b.addDisallowedApplication(getPackageName());
   for(String id:apps)if(!id.equals(getPackageName())){
    if(exclude)b.addDisallowedApplication(id);else b.addAllowedApplication(id);
   }
   if(Build.VERSION.SDK_INT>=29)b.setMetered(false);
   if(closed)return;
   try(ParcelFileDescriptor tun=b.establish()){
    if(tun==null){reason=PERMISSION;throw new IOException();}
    if(closed)return;
    reason="تحویل رابط به موتور تونل انجام نشد.";
    sendFD(connection,tun.getFileDescriptor(),new byte[]{1});
    reason="";
   }
   child.waitFor();
   if(!closed)Thread.sleep(300);
  }
  // Match known failure classes only. Never persist raw OpenVPN output.
  void diagnose(String line){
   String l=line.toLowerCase(Locale.ROOT);
   if(l.contains("auth_failed")||l.contains("auth-failure"))reason=SERVER;
   else if(l.contains("cannot resolve")||l.contains("resolve: host not found"))reason="آدرس سرور پیدا نشد. اینترنت و DNS را بررسی کنید.";
   else if(l.contains("certificate has expired")||l.contains("not yet valid"))reason="اعتبار زمانی گواهی را با تاریخ و ساعت گوشی بررسی کنید.";
   else if(l.contains("verify error")||l.contains("certificate verify failed"))reason="گواهی سرور تأیید نشد. ساعت گوشی و گواهی کانفیگ را بررسی کنید.";
   else if(l.contains("cannot load")||l.contains("private key password"))reason="گواهی یا کلید داخل کانفیگ قابل خواندن نیست.";
   else if(l.contains("options error")||l.contains("unrecognized option")||l.contains("removed option:")){
    // A pushed option may only be a warning. Never attribute it to the user's file.
    if(l.contains("[push-options]")||l.contains("please correct these errors"))return;
    if(l.contains("--tmp-dir")||l.contains("temporary directory"))reason=STORAGE;
    else if(l.contains("--management"))reason="باز کردن کانال داخلی OpenVPN روی این دستگاه ممکن نشد. "+abi();
    else if(l.contains("cipher"))reason="روش رمزگذاری کانفیگ با نسخهٔ OpenVPN سازگار نیست.";
    else if(reason.isEmpty()){
     Matcher name=Pattern.compile("(?:--|\\[?stdin\\]?:[0-9]+: |option ')([a-z][a-z0-9-]{1,35})").matcher(l);
     reason=(name.find()?"گزینهٔ "+name.group(1)+" در تنظیمات OpenVPN پذیرفته نشد. ":"راه‌اندازی OpenVPN با این تنظیمات ممکن نشد. ")+abi();
    }
   }
   else if(l.contains("failed to negotiate cipher")||l.contains("cipher is not supported"))reason="روش رمزگذاری کانفیگ توسط سرور یا برنامه پشتیبانی نمی‌شود.";
   else if(l.contains("cannot link executable")||l.contains("cannot locate symbol"))reason="اجرای کتابخانهٔ OpenVPN روی این نسخهٔ اندروید ممکن نیست.";
   else if(l.contains("connection refused")||l.contains("network is unreachable"))reason=online()?SERVER:NETWORK;
   else if(l.contains("connection timed out")||l.contains("tls key negotiation failed")||l.contains("inactivity timeout"))reason=online()?SERVER:NETWORK;
   else if(l.contains("bad record mac")||l.contains("no suitable key share")||l.contains("no shared cipher"))reason="تنظیمات ارتباط امن OpenVPN با سرور سازگار نیست. "+abi();
   else if(reason.isEmpty()&&l.contains("tls error"))reason="برقراری ارتباط امن با سرور کامل نشد. شبکه یا تنظیمات TLS را بررسی کنید.";
  }
  void openvpn(String raw)throws Exception{
   raw=raw.replaceAll("(?m)^block-outside-dns[ \\t]*\\n","");
   Matcher auth=Pattern.compile("(?s)<auth-user-pass>\\n([^\\n]+)\\n([^\\n]+)\\n</auth-user-pass>").matcher(raw);
   if(auth.find()){user=auth.group(1);pass=auth.group(2);raw=auth.replaceFirst("auth-user-pass");}
   reason=STORAGE;
   if(!getCacheDir().isDirectory()||!getCacheDir().canWrite())throw new IOException(STORAGE);
   reason="ایجاد کانال داخلی OpenVPN ممکن نشد. فضای برنامه و دسترسی به حافظه را بررسی کنید.";
   listen();
   String lib=getApplicationInfo().nativeLibraryDir;
   reason="بارگذاری OpenVPN روی "+abi()+" انجام نشد. نصب نسخهٔ یونیورسال را بررسی کنید.";
   String launcher=openLauncher(lib);
   // ICS 0.7.69 on IA-32 needs an explicit interoperable list of ECDHE
   // groups. Keep the profile's version, certificate and cipher policy.
   if(isX86OpenVpn(lib)&&!Pattern.compile("(?im)^\\s*tls-groups\\s+").matcher(raw).find())
    raw+="\ntls-groups secp384r1:prime256v1:secp521r1:X25519:X448\n";
   reason="";
   ProcessBuilder pb=openProcess(lib,launcher,"--config","stdin");
   if(closed)return;
   try{process=pb.start();}catch(IOException e){reason=NATIVE+abi();throw e;}
   final java.lang.Process child=process;
   if(closed){child.destroy();return;}
   new Thread(()->{
    int code=-1;
    try(BufferedReader r=new BufferedReader(new InputStreamReader(child.getInputStream(),StandardCharsets.UTF_8))){
     String line;while((line=r.readLine())!=null)diagnose(line);
     code=child.waitFor();
    }catch(Exception ignored){}
    if(code==132||code==139||code==134)reason="اجرای OpenVPN روی "+abi()+" متوقف شد (کد "+code+").";
    if(!closed)end(reason.isEmpty()?code==137?"اندروید اجرای OpenVPN را متوقف کرد. حافظه و محدودیت باتری را بررسی کنید.":"اجرای OpenVPN متوقف شد (کد "+code+"). اتصال شبکه و مجوز VPN را بررسی کنید.":reason);
   },"openvpn-monitor").start();
   String config="tmp-dir .\nmanagement "+new File(sock).getName()+" unix\nmanagement-client\nmanagement-query-passwords\nmanagement-hold\nmachine-readable-output\nallow-recursive-routing\nscript-security 0\n"+raw;
   try(OutputStream in=child.getOutputStream()){in.write(config.getBytes(StandardCharsets.UTF_8));}
   if(closed)return;
   acceptLocal();
   send("version 3");
   InputStream input=connection.getInputStream();StringBuilder line=new StringBuilder();byte[] buf=new byte[8192];
   while(!closed){
    int n=input.read(buf);if(n<0){child.waitFor(1500,TimeUnit.MILLISECONDS);Thread.sleep(150);break;}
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
   try(ParcelFileDescriptor p=ParcelFileDescriptor.dup(f)){if(!testing&&!protect(p.getFd())){reason=PERMISSION;throw new IOException();}
    if(testing&&running!=null&&!protect(p.getFd()))throw new IOException();}finally{Os.close(f);}
  }
  void handle(String s)throws Exception{
   if(s.startsWith(">FATAL:")||s.startsWith(">LOG:")){diagnose(s);return;}
   if(s.startsWith(">HOLD:")){
    String[] hold=s.split(":");if(hold.length>2&&hold[2].matches("\\d+"))Thread.sleep(Math.min(5000,Long.parseLong(hold[2])*1000));
    send("state on\nlog on\nbytecount 1\nhold release");
   }else if(s.startsWith(">STATE:")){
    String[] f=s.split(",");if(f.length<2)return;
    if(f[1].equals("CONNECTED")){if(testing)testOpen();else update(true);}
    else if(f[1].equals("RECONNECTING")||f[1].equals("EXITING")){
     if(testing){end(!reason.isEmpty()?reason:online()?SERVER:NETWORK);return;}
     if(!reason.isEmpty()&&!reason.equals(SERVER)&&f.length>2&&f[2].equals("tls-error"))end(reason);
     else if(auto&&connectedOnce)end(online()?SERVER:NETWORK);
     else update(false);
    }
   }else if(s.startsWith(">BYTECOUNT:")){
    String[] b=s.substring(11).split(",");rx=Long.parseLong(b[0]);tx=Long.parseLong(b[1]);if(since>0)update(true);
   }else if(s.startsWith("PROTECTFD:")){if(!fds.isEmpty())protectFD();}
   else if(s.startsWith(">PASSWORD:Verification Failed"))end(SERVER);
   else if(s.startsWith(">PASSWORD:Need 'Auth'")&&user!=null)send("username 'Auth' "+quote(user)+"\npassword 'Auth' "+quote(pass));
   else if(s.startsWith(">NEED-OK:")){
    int p=s.indexOf('\''),q=s.indexOf('\'',p+1);String name=s.substring(p+1,q);
    String extra=s.substring(s.indexOf(':',q)+1).trim();String[] args=extra.split(" +");
    String ack="needok '"+name+"' ";
    switch(name){
     case "PROTECTFD":if(fds.isEmpty())throw new IOException();protectFD();break;
     case "DNSSERVER":case "DNS6SERVER":dns.add(args[0]);break;
     case "IFCONFIG":
      address=args[0];mtu=Integer.parseInt(args[2]);prefix=32;
      if(args[1].startsWith("255.")){prefix=0;for(byte b:java.net.InetAddress.getByName(args[1]).getAddress())prefix+=Integer.bitCount(b&255);}
      break;
     case "IFCONFIG6":String[] pair=args[0].split("/");addr6=pair[0];prefix6=Integer.parseInt(pair[1]);mtu=Integer.parseInt(args[1]);break;
     case "PERSIST_TUN_ACTION":send(ack+"OPEN_BEFORE_CLOSE");return;
     case "OPENTUN":
      reason="ایجاد رابط OpenVPN ممکن نشد. مجوز، DNS و فهرست برنامه‌ها را بررسی کنید.";
      if(!"tun".equals(extra))throw new IOException();
      if(testing){
       FileDescriptor engineSide=new FileDescriptor(),testSide=new FileDescriptor();
       Os.socketpair(android.system.OsConstants.AF_UNIX,android.system.OsConstants.SOCK_DGRAM,0,engineSide,testSide);
       try{
        probeEnd=ParcelFileDescriptor.dup(testSide);
        sendFD(connection,engineSide,(ack+"ok\n").getBytes(StandardCharsets.US_ASCII));
       }finally{Os.close(engineSide);Os.close(testSide);}
       reason="";return;
      }
      if(closed)return;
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
       if(tun==null){reason=PERMISSION;throw new IOException();}
       sendFD(connection,tun.getFileDescriptor(),(ack+"ok\n").getBytes(StandardCharsets.US_ASCII));
      }
      reason="";dns.clear();addr6=address=null;return;
     case "ROUTE":case "ROUTE6":case "DNSDOMAIN":break;
     default:send(ack+"cancel");return;
    }
    send(ack+"ok");
   }
  }
 }
}