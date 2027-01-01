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
import javax.crypto.spec.SecretKeySpec;
import org.json.*;

public final class Main extends Activity {
 static final String ORIGIN="https://tunnel.invalid/";
 static final ExecutorService store=Executors.newSingleThreadExecutor();
 static volatile Main active;
 static volatile JSONObject request, pingRequest;
 WebView web;
 volatile boolean ready=false,failed=false;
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
 AtomicFile vault(String name){return new AtomicFile(new File(getNoBackupFilesDir(),name));}
 // AndroidKeyStore only wraps a small per-write key. Bulk encryption runs in
 // the standard provider so large lists do not hit device keymaster limits.
 byte[] encrypt(String data)throws Exception{
  KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);
  SecretKey key=gen.generateKey();
  Cipher wrap=Cipher.getInstance("AES/GCM/NoPadding");wrap.init(Cipher.ENCRYPT_MODE,deviceKey());
  Cipher enc=Cipher.getInstance("AES/GCM/NoPadding");enc.init(Cipher.ENCRYPT_MODE,key);
  ByteArrayOutputStream o=new ByteArrayOutputStream();
  o.write(new byte[]{65,87,86,50});o.write(wrap.getIV());o.write(wrap.doFinal(key.getEncoded()));
  o.write(enc.getIV());o.write(enc.doFinal(data.getBytes(StandardCharsets.UTF_8)));return o.toByteArray();
 }
 String decode(byte[] b)throws Exception{
  SecretKey key=deviceKey();int offset=0;
  if(b.length>=92&&b[0]==65&&b[1]==87&&b[2]==86&&b[3]==50){
   Cipher wrap=Cipher.getInstance("AES/GCM/NoPadding");
   wrap.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,b,4,12));
   key=new SecretKeySpec(wrap.doFinal(b,16,48),"AES");offset=64;
  }
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,b,offset,12));
  String s=new String(c.doFinal(b,offset+12,b.length-offset-12),StandardCharsets.UTF_8);
  new JSONObject(s).getJSONArray("items");return s;
 }
 void commit(AtomicFile a,byte[] blob)throws Exception{
  FileOutputStream stream=a.startWrite();
  try{stream.write(blob);stream.getFD().sync();a.finishWrite(stream);}
  catch(Exception e){a.failWrite(stream);throw e;}
  if(!Arrays.equals(blob,a.readFully()))throw new IOException();
 }
 void save(String s,int seq){
  boolean ok=false;
  try{
   if(failed)throw new IOException();
   byte[] blob=encrypt(s);
   if(!decode(blob).equals(s))throw new IOException();
   commit(vault("vault"),blob);ok=true;
   try{commit(vault("vault.recovery"),blob);}catch(Exception e){notice("نسخهٔ بازیابی به‌روز نشد.");}
  }catch(Exception e){notice("ذخیرهٔ امن انجام نشد.");}
  emit(obj("op","saved","seq",seq,"ok",ok));
 }
 boolean exists(AtomicFile file){return file.getBaseFile().exists()||new File(file.getBaseFile()+".bak").exists();}
 void load(){
  String data="";boolean recovered=false;
  AtomicFile a=vault("vault"),b=vault("vault.recovery");
  if(exists(a)||exists(b)){
   try{data=decode(a.readFully());}
   catch(Exception e){try{byte[] copy=b.readFully();data=decode(copy);recovered=true;try{commit(a,copy);}catch(Exception ignored){}}catch(Exception ignored){failed=true;}}
  }
  final String value=data;final boolean restored=recovered;
  runOnUiThread(()->{
   if(isDestroyed()||active!=this)return;
   ready=true;boolean cat=getPackageManager().getComponentEnabledSetting(alias("Cheetah"))==PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
   emit(obj("op","ready","secret",ReaderKey.VALUE,"data",value,"damaged",failed,"launcher",cat?"cheetah":"falcon"));emit(Engine.last);
   if(failed)notice("حافظهٔ رمزگذاری‌شده باز نشد. ذخیره غیرفعال است.");
   else if(restored)notice("فهرست از نسخهٔ بازیابی همین دستگاه خوانده شد.");
   while(!queue.isEmpty())incoming(queue.poll());});
 }
 ComponentName alias(String n){return new ComponentName(this,getPackageName()+"."+n);}
 void launcher(boolean cat){
  PackageManager pm=getPackageManager();
  pm.setComponentEnabledSetting(alias(cat?"Cheetah":"Falcon"),PackageManager.COMPONENT_ENABLED_STATE_ENABLED,PackageManager.DONT_KILL_APP);
  pm.setComponentEnabledSetting(alias(cat?"Falcon":"Cheetah"),PackageManager.COMPONENT_ENABLED_STATE_DISABLED,PackageManager.DONT_KILL_APP);
  emit(obj("op","launcher","value",cat?"cheetah":"falcon"));
 }
 void bars(boolean day){
  getWindow().setStatusBarColor(day?0xfffaf8f3:0xff050505);
  getWindow().setNavigationBarColor(day?0xffffffff:0xff0b0b0b);
  getWindow().getDecorView().setSystemUiVisibility(day?android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR:0);
 }
 void apps(){
  Intent i=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);PackageManager pm=getPackageManager();
  List<ResolveInfo> list=pm.queryIntentActivities(i,0);Collections.sort(list,new ResolveInfo.DisplayNameComparator(pm));
  Set<String> ids=new HashSet<>();JSONArray ar=new JSONArray();
  for(ResolveInfo n:list){String id=n.activityInfo.packageName;if(ids.add(id)&&!id.equals(getPackageName()))ar.put(obj("id",id,"name",n.loadLabel(pm).toString()));}
  emit(obj("op","apps","items",ar));
 }
 void begin(){
  if(pending==null)return;
  try{
  Intent ask=VpnService.prepare(this);
  if(ask!=null){startActivityForResult(ask,2);return;}
  request=pending;pending=null;
  startForegroundService(new Intent(this,Engine.class).setAction("start"));
  }catch(Exception e){pending=request=null;emit(obj("op","status","state","down","error","شروع VPN ممکن نشد. برنامه را روی صفحه باز کنید و مجوز VPN را بررسی کنید."));}
 }
 protected void onActivityResult(int rc,int code,Intent d){
  super.onActivityResult(rc,code,d);
  if(rc==1&&code==RESULT_OK&&d!=null){
   if(d.getClipData()!=null){ClipData c=d.getClipData();for(int n=0;n<Math.min(1000,c.getItemCount());n++)if(c.getItemAt(n).getUri()!=null)file(c.getItemAt(n).getUri());}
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
     case "save":if(ready&&active==Main.this)store.execute(()->save(m.optString("data"),m.optInt("seq")));return;
     case "apps":store.execute(Main.this::apps);return;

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
      case "launcher":launcher("cheetah".equals(m.optString("value")));break;
      case "bars":bars(m.optBoolean("day"));break;
      case "github":startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel")));break;
      case "channel":{
       String channel=m.optString("url","");
       if(!channel.matches("https://t\\.me/(?:[a-zA-Z][a-zA-Z0-9_]{3,31}|(?:\\+|joinchat/)[a-zA-Z0-9_-]{8,128})"))
        channel="https://t.me/amir_webstudio";
       try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(channel)));}
       catch(ActivityNotFoundException e){notice("برای باز کردن لینک، تلگرام یا مرورگر نصب کنید.");}
       break;
      }
      case "pick":startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true),1);break;
      case "ping":
       pingRequest=m;
       try{startService(new Intent(Main.this,Engine.class).setAction("ping"));}
       catch(Exception e){pingRequest=null;emit(obj("op","pingDone","batch",m.optInt("batch"),"error","برای سنجش پینگ، برنامه را باز نگه دارید."));}
       break;
      case "cancelPing":pingRequest=null;startService(new Intent(Main.this,Engine.class).setAction("cancelPing"));break;
      case "start":pending=m;if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},3);else begin();break;
      case "stop":pending=request=null;startService(new Intent(Main.this,Engine.class).setAction("stop"));break;
      case "background":moveTaskToBack(true);break;
     }}catch(Exception e){emit(obj("op","status","state","down","error","اجرای درخواست ممکن نشد."));}
    });
   }catch(Exception ignored){notice("درخواست نامعتبر است.");}
  }
 }
}