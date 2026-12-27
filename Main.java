package studio.amirweb.tunnel;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.*;
import android.os.*;
import android.security.keystore.*;
import android.util.AtomicFile;
import android.webkit.*;
import java.util.*;
import java.util.concurrent.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

public final class Main extends Activity {
 static final String ORIGIN="https://tunnel.invalid/";
 static final ExecutorService store=Executors.newSingleThreadExecutor(), probes=Executors.newFixedThreadPool(5);
 static volatile Main active;
 static volatile JSONObject request;
 WebView web;
 boolean ready=false,failed=false;
 final Queue<Intent> queue=new ArrayDeque<>();
 JSONObject pending;
 static JSONObject obj(Object... fields){
  try{JSONObject out=new JSONObject();for(int i=0;i<fields.length;i+=2)out.put((String)fields[i],fields[i+1]);return out;}catch(Exception e){throw new IllegalArgumentException(e);}
 }
 static void push(JSONObject msg){Main a=active;if(a!=null)a.emit(msg);}
 void emit(JSONObject value){
  runOnUiThread(()->{if(ready&&web!=null&&!isDestroyed())web.evaluateJavascript("window.receive("+value.toString()+")",null);});
 }
 void notice(String t){emit(obj("op","notice","text",t));}
 protected void onCreate(Bundle b){
  super.onCreate(b);active=this;
  web=new WebView(this);web.setBackgroundColor(0xff050505);setContentView(web);
  WebSettings w=web.getSettings();w.setJavaScriptEnabled(true);w.setAllowContentAccess(false);w.setAllowFileAccess(false);
  w.setDomStorageEnabled(false);w.setCacheMode(WebSettings.LOAD_NO_CACHE);w.setSaveFormData(false);
  web.addJavascriptInterface(new Bridge(),"Native");
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    String u=r.getUrl().toString();
    if(u.startsWith(ORIGIN)){
     String n=u.substring(ORIGIN.length());
     if(n.matches("[a-z0-9._-]+")&&!n.contains("..")){
      String mime=n.endsWith(".js")?"application/javascript":n.endsWith(".css")?"text/css":n.endsWith(".svg")?"image/svg+xml":n.endsWith(".webp")?"image/webp":n.endsWith(".woff2")?"font/woff2":"text/html";
      try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(n));}catch(Exception ignored){}
     }
    }
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  if(b==null)queue.add(getIntent());
  web.loadUrl(ORIGIN+"index.html");
 }
 protected void onNewIntent(Intent i){super.onNewIntent(i);if(ready)incoming(i);else queue.add(i);}
 protected void onDestroy(){ready=false;if(active==this)active=null;web.removeJavascriptInterface("Native");web.destroy();web=null;super.onDestroy();}
 public void onBackPressed(){if(ready)web.evaluateJavascript("window.back()",null);else super.onBackPressed();}
 void incoming(Intent i){
  if(i==null)return;
  String action=i.getAction();
  if(Intent.ACTION_VIEW.equals(action)){
   Uri u=i.getData();if(u==null)return;
   if("amir".equals(u.getScheme()))receive(u.toString());else file(u);
  }else if(Intent.ACTION_SEND.equals(action)){
   try{Uri u=i.getParcelableExtra(Intent.EXTRA_STREAM);if(u!=null)file(u);else receive(i.getStringExtra(Intent.EXTRA_TEXT));}
   catch(Exception e){notice("محتوای اشتراک‌گذاری نامعتبر است.");}
  }
 }
 void receive(String s){if(s!=null&&s.length()<=5000000)emit(obj("op","import","data",s));else notice("اندازه یا نوع بسته معتبر نیست.");}
 void file(Uri uri){
  if(!"content".equals(uri.getScheme())){notice("فایل را از انتخابگر وارد کنید.");return;}
  store.execute(()->{
   try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] buf=new byte[16384];int n;while((n=in.read(buf))!=-1){if(n+out.size()>5000000)throw new IOException();out.write(buf,0,n);}
    receive(out.toString("UTF-8"));
   }catch(Exception e){notice("خواندن فایل ممکن نشد. آن را ذخیره و با + وارد کنید.");}
  });
 }
 SecretKey deviceKey()throws Exception{
  String name="vault-v1";KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);
  if(k.containsAlias(name))return (SecretKey)k.getKey(name,null);
  KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(name,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
  return gen.generateKey();
 }
 AtomicFile vault(){return new AtomicFile(new File(getNoBackupFilesDir(),"vault"));}
 void save(String s){
  AtomicFile a=vault();FileOutputStream stream=null;
  try{
   if(failed)throw new IOException();
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,deviceKey());
   byte[] out=c.doFinal(s.getBytes(StandardCharsets.UTF_8));stream=a.startWrite();stream.write(c.getIV());stream.write(out);a.finishWrite(stream);
  }catch(Exception e){if(stream!=null)a.failWrite(stream);notice("ذخیرهٔ امن انجام نشد.");}
 }
 void load(){
  String data="";
  try{AtomicFile a=vault();if(a.getBaseFile().exists()){
   byte[] blob=a.readFully();Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,deviceKey(),new GCMParameterSpec(128,blob,0,12));
   data=new String(c.doFinal(blob,12,blob.length-12),StandardCharsets.UTF_8);
  }}catch(Exception e){failed=true;}
  final String value=data;
  runOnUiThread(()->{ready=true;emit(obj("op","ready","secret",ReaderKey.VALUE,"data",value));emit(Engine.last);
   if(failed)notice("حافظهٔ رمزگذاری‌شده باز نشد. ذخیره غیرفعال است.");
   while(!queue.isEmpty())incoming(queue.poll());});
 }
 void apps(){
  Intent i=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);PackageManager pm=getPackageManager();
  List<ResolveInfo> list=pm.queryIntentActivities(i,0);Collections.sort(list,new ResolveInfo.DisplayNameComparator(pm));
  Set<String> ids=new HashSet<>();JSONArray ar=new JSONArray();
  for(ResolveInfo n:list){String id=n.activityInfo.packageName;if(ids.add(id)&&!id.equals(getPackageName()))ar.put(obj("id",id,"name",n.loadLabel(pm).toString()));}
  emit(obj("op","apps","items",ar));
 }
 void probe(JSONObject r){
  long ms=-1;
  try{InetAddress host=InetAddress.getByName(r.getString("host"));long t=SystemClock.elapsedRealtime();
   if(r.getBoolean("tcp")){try(Socket s=new Socket()){s.connect(new InetSocketAddress(host,r.getInt("port")),2400);}}
   else if(!host.isReachable(2400))throw new IOException();
   ms=Math.max(1,SystemClock.elapsedRealtime()-t);
  }catch(Exception ignored){}
  emit(obj("op","pong","id",r.optString("id"),"ms",ms));
 }
 void begin(){
  if(pending==null)return;
  Intent ask=VpnService.prepare(this);
  if(ask!=null){startActivityForResult(ask,2);return;}
  request=pending;pending=null;
  startForegroundService(new Intent(this,Engine.class).setAction("start"));
 }
 protected void onActivityResult(int rc,int code,Intent d){
  super.onActivityResult(rc,code,d);
  if(rc==1&&code==RESULT_OK&&d!=null){
   if(d.getClipData()!=null){ClipData c=d.getClipData();for(int n=0;n<Math.min(100,c.getItemCount());n++)if(c.getItemAt(n).getUri()!=null)file(c.getItemAt(n).getUri());}
   else if(d.getData()!=null)file(d.getData());
  }else if(rc==2){if(code==RESULT_OK)begin();else{pending=null;emit(obj("op","status","state","down","error","مجوز VPN صادر نشد."));}}
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] results){super.onRequestPermissionsResult(code,p,results);if(code==3)begin();}
 public final class Bridge{
  @JavascriptInterface public void post(String message){
   try{
    JSONObject m=new JSONObject(message);String op=m.getString("op");
    switch(op){
     case "ready":store.execute(Main.this::load);return;
     case "save":store.execute(()->save(m.optString("data")));return;
     case "apps":store.execute(Main.this::apps);return;
     case "ping":JSONArray ar=m.getJSONArray("items");for(int i=0;i<ar.length();i++){JSONObject p=ar.getJSONObject(i);probes.execute(()->probe(p));}return;
    }
    runOnUiThread(()->{
     try{switch(op){
      case "copyWallet":
       try{
        String address=m.getString("address");
        if(!address.matches("[0-9A-Za-z_-]{32,64}"))throw new IllegalArgumentException();
        getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("AmirWeb Tunnel",address));
        emit(obj("op","walletCopied","idx",m.getInt("idx")));
       }catch(Exception e){notice("کپی انجام نشد. آدرس را انتخاب و کپی کنید.");}
       break;
      case "channel":startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://t.me/amir_webstudio")));break;
      case "pick":startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true),1);break;
      case "start":pending=m;if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},3);else begin();break;
      case "stop":pending=request=null;startService(new Intent(Main.this,Engine.class).setAction("stop"));break;
      case "background":moveTaskToBack(true);break;
     }}catch(Exception e){emit(obj("op","status","state","down","error","اجرای درخواست ممکن نشد."));}
    });
   }catch(Exception ignored){notice("درخواست نامعتبر است.");}
  }
 }
}