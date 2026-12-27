'use strict';
const $=id=>document.getElementById(id),native=window.Native,desktop=!!window.chrome?.webview;
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const send=(op,fields={})=>{const message=JSON.stringify({op,...fields});if(native)native.post(message);else if(desktop)chrome.webview.postMessage(message)};
const empty={items:[],current:'',color:'gold',design:'flight',apps:[],split:false};
let db={...empty},tab='home',state='down',secret='',active='',since=0,toastTimer,locked=null,imports=[],apps=[],draft=[],fav=false,sort=false,ping=new Map(),pending=new Set(),busy=false;
const current=()=>db.items.find(x=>x.id===db.current);
const save=()=>send('save',{data:JSON.stringify(db)});
function toast(t,banner=false){clearTimeout(toastTimer);let box=$('toast');box.className=banner?'banner':'';box.innerHTML=(banner?icon('BadgeCheck',25):'')+esc(t).replace(/@[A-Za-z0-9_]{3,}/g,v=>'<bdi dir="ltr">'+v+'</bdi>');box.hidden=false;toastTimer=setTimeout(()=>box.hidden=true,banner?8500:4100)}
$('toast').onclick=()=>$('toast').hidden=true;
function modal(title,body){$('title').textContent=title;$('inside').innerHTML=body;$('cover').hidden=false;$('sheet').scrollTop=0}
function close(){if(busy)return;$('cover').hidden=true;$('inside').replaceChildren();locked=null;nextImport()}
function back(){if(!$('cover').hidden)close();else if(tab!=='home')navigate('home');else send('background')}
window.back=back;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(!$('cover').hidden||tab!=='home'))back();if(e.key==='Enter'&&e.target.id==='password')unlock()});
function navigate(to){tab=to;$('shell').dataset.tab=to;document.querySelectorAll('main>section').forEach(x=>x.classList.toggle('visible',x.id===tab));document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x.dataset.do===to));window.scrollTo(0,0);if(to==='servers'&&window.innerWidth>=820)$('query').focus({preventScroll:true})}
function choice(a,i,t,s='',cls=''){return '<button class="choice '+cls+'" data-do="'+a+'"><span class="badge">'+icon(i)+'</span><span>'+esc(t)+'<small>'+esc(s)+'</small></span>'+icon('ChevronLeft',17)+'</button>'}
function button(a,t,cls=''){return '<button class="btn '+cls+'" data-do="'+a+'">'+esc(t)+'</button>'}
function theme(){
 document.documentElement.dataset.color=db.color;document.documentElement.dataset.design=db.design;
 let colors=[['gold','طلایی','#fff1b9','#b57419'],['platinum','پلاتین','#fff','#81858c'],['rose','رزگلد','#ffe5d9','#bc755c'],['bronze','برنزی','#ffd09b','#a75b29']];
 modal('ظاهر برنامه','<p>رنگ‌بندی</p><div class="colors">'+colors.map(([k,n,c,d])=>'<button data-do="color" data-id="'+k+'" class="'+(db.color===k?'active':'')+'"><i style="background:linear-gradient(145deg,'+c+','+d+')"></i>'+n+'</button>').join('')+'</div><p>طرح صفحهٔ اتصال</p><div class="choices">'+[['flight','بال‌باز'],['portrait','نیم‌رخ'],['minimal','مینیمال']].map(([k,n])=>'<button data-do="design" data-id="'+k+'" class="'+(db.design===k?'active':'')+'">'+n+'</button>').join('')+'</div>'+button('close','انجام شد'));
}
function settings(){
 $('opts').innerHTML=choice('theme','Palette','ظاهر برنامه','رنگ فلز و طرح شاهین')+(desktop?choice('register','Link2','باز کردن فایل با AmirWeb','ثبت فرمت‌های .am و .amb و لینک amir:// در ویندوز'):choice('apps','AppWindow','انتخاب برنامه‌ها',db.split?'فقط '+db.apps.length.toLocaleString('fa')+' برنامه':'همهٔ برنامه‌ها'))+choice('import','FilePlus2','افزودن کانفیگ','فایل یا متن رمزگذاری‌شده')+choice('channel','Send','کانال تلگرام','@amir_webstudio')+choice('help','CircleHelp','راهنما و حریم خصوصی')+choice('clear','Trash2','حذف همهٔ کانفیگ‌ها','حذف از همین دستگاه','danger');
}
function card(x){
 let flag=x.name.match(/[\u{1F1E6}-\u{1F1FF}]{2}/u);
 return '<span class="badge '+(flag?'flag':'')+'">'+(flag?esc(flag[0]):icon(x.type==='OpenVPN'?'Globe2':'Zap'))+'</span><div class="copy"><strong dir="auto">'+esc(x.name)+'</strong><small dir="ltr">'+esc(x.type)+' &nbsp;·&nbsp; '+(x.tcp?'TCP':'UDP')+'</small></div>';
}
const latency=id=>pending.has(id)?'…':ping.has(id)?(ping.get(id)>0?ping.get(id)+' ms':'N/A'):'—';
function renderList(){
 const q=$('query').value.trim().toLowerCase();
 let items=db.items.filter(x=>(!fav||x.fav)&&(x.name+' '+x.type).toLowerCase().includes(q));
 if(sort)items.sort((a,b)=>(ping.get(a.id)>0?ping.get(a.id):999999)-(ping.get(b.id)>0?ping.get(b.id):999999));
 $('count').textContent=db.items.length.toLocaleString('fa');
 $('list').innerHTML=items.map(x=>'<div class="entry tile '+(x.id===db.current?'on':'')+'" data-id="'+esc(x.id)+'"><button class="lead" data-do="select">'+card(x)+'</button><span class="lat">'+latency(x.id)+'</span><button class="star '+(x.fav?'on':'')+'" data-do="star" title="نشان کردن">'+icon('Star')+'</button><button data-do="delete" title="حذف">'+icon('Trash2')+'</button></div>').join('')||'<div class="empty">'+icon(db.items.length?'Search':'RadioTower',36)+'<h3>'+(db.items.length?'موردی پیدا نشد':'هنوز سروری ندارید')+'</h3><p>'+(db.items.length?'عبارت جست‌وجو یا فیلترها را تغییر دهید.':'فایل یا لینک کانال را وارد کنید.')+'</p>'+(db.items.length?button('reset','پاک کردن فیلترها'):button('import','افزودن اولین کانفیگ'))+'</div>';
 $('list').nextElementSibling.hidden=!items.length;
 $('pinger').disabled=!db.items.length||!!pending.size;
 $('lat').textContent=latency(db.current);
}
function formatBytes(n){if(n==null)return '—';let i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)));return (n/1024**i).toFixed(i?1:0)+' '+['B','KB','MB','GB','TB'][i]}
function tick(){let sec=since&&state==='up'?Math.max(0,Math.floor((Date.now()-since)/1000)):0;$('clock').textContent=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>(''+n).padStart(2,'0')).join(':')}
function renderStatus(){
 $('shell').dataset.state=state;
 $('stateLabel').textContent=state==='up'?'اتصال برقرار است':state==='wait'?'در حال اتصال…':'اتصال قطع است';
 $('actionHint').textContent=state==='up'?'قطع اتصال':state==='wait'?'لغو اتصال':current()?'اتصال':'افزودن کانفیگ';
 $('power').querySelector('i').innerHTML=icon(state==='wait'?'X':state==='down'&&!current()?'Plus':'Power');
 $('current').innerHTML=(current()?card(current()):'<span class="badge">'+icon('Send')+'</span><span class="copy"><strong>دریافت کانفیگ از کانال</strong><small dir="ltr">@amir_webstudio</small></span>')+icon('ChevronLeft',19);
 $('current').dataset.do=current()?'servers':'channel';tick();
}
function render(){document.documentElement.dataset.color=db.color;document.documentElement.dataset.design=db.design;settings();renderList();renderStatus()}
function status(m){
 let was=state;state=m.state;active=m.id||'';since=m.since||0;
 if(active&&db.items.some(x=>x.id===active))db.current=active;
 $('rx').textContent=formatBytes(state==='up'?m.rx:null);$('tx').textContent=formatBytes(state==='up'?m.tx:null);
 if(was!==state){renderStatus();renderList();if(state==='up')toast(current()?.message||'اتصال برقرار شد',true);else $('toast').hidden=true}
 if(m.error)toast(m.error)
}
function addImport(data){
 if(typeof data!=='string')return;
 let links=data.trim().split(/\s+(?=amir:\/\/v1\/)/i);
 imports.push(...links.slice(0,100));nextImport()
}
async function nextImport(){
 if(!imports.length||busy||locked||!secret)return;
 busy=true;
 try{
  locked=await readEnvelope(imports.shift());
  if(locked.locked){
   modal('بستهٔ رمزدار','<p>رمزی را که از منتشرکننده گرفته‌اید وارد کنید.</p><input type="password" maxlength="200" id="password" autocomplete="off" dir="auto" placeholder="رمز بسته">'+button('unlock','باز کردن بسته'));
   $('password').focus();return;
  }
 }catch(e){locked=null;toast(e.message)}finally{busy=false}
 if(locked)await unlock();else nextImport();
}
async function unlock(){
 if(busy||!locked)return;busy=true;
 let input=$('password'),password=locked.locked?input?.value:'';
 if(input)input.disabled=true;
 try{
  const fresh=await unpack(locked,password,secret);
  let count=0;let merged=new Map(db.items.map(x=>[x.id,x]));
  for(let x of fresh){let old=merged.get(x.id);if(!old)count++;merged.set(x.id,{...x,fav:!!old?.fav})}
  const items=Array.from(merged.values());
  if(utf.encode(JSON.stringify(items)).length>8000000)throw Error('فضای فهرست پر شده است. کانفیگ‌های قدیمی را حذف کنید.');
  db.items=items;if(state==='down')db.current=fresh[0].id;save();
  resetFilters();render();navigate(fresh.length>1?'servers':'home');
  toast(count?count.toLocaleString('fa')+' کانفیگ اضافه شد':'کانفیگ‌های موجود به‌روز شدند');
  locked=null;$('cover').hidden=true;$('inside').replaceChildren();
 }catch(e){toast(e.message);if(!input)locked=null;else{input.disabled=false;input.select()}}
 finally{busy=false;nextImport()}
}
function resetFilters(){fav=false;sort=false;$('query').value='';for(let k of ['fav','sort'])document.querySelector('[data-do='+k+']').classList.remove('active');renderList()}
function appList(){
 let q=$('aq').value.trim().toLowerCase();
 $('apps').innerHTML=apps.filter(x=>(x.name+x.id).toLowerCase().includes(q)).map(x=>'<label class="app"><input type="checkbox" value="'+esc(x.id)+'" '+(draft.includes(x.id)?'checked':'')+'><span>'+esc(x.name)+'<small>'+esc(x.id)+'</small></span></label>').join('')||'<p>برنامه‌ای پیدا نشد.</p>';
}
function showApps(data){
 apps=data;draft=db.apps.filter(id=>apps.some(x=>x.id===id));
 modal('انتخاب برنامه‌ها','<label class="app"><input type="checkbox" id="split" '+(db.split?'checked':'')+'>فقط برنامه‌های انتخابی از تونل استفاده کنند</label><p>تغییرات از اتصال بعدی اعمال می‌شود.</p><div id="appChooser"><input type="search" id="aq" placeholder="جست‌وجوی برنامه"><div id="apps"></div></div>'+button('saveApps','ذخیره'));
 $('split').onchange=()=>$('appChooser').hidden=!$('split').checked;$('split').onchange();$('aq').oninput=appList;
 $('apps').onchange=e=>draft=e.target.checked?[...draft,e.target.value]:draft.filter(id=>id!==e.target.value);appList()
}
function importing(){
 modal('افزودن کانفیگ',choice('pick','FolderOpen','انتخاب فایل','فایل تکی .am یا بستهٔ .amb')+'<p>یا متن رمزگذاری‌شده را اینجا بچسبانید.</p><textarea id="link" dir="ltr" spellcheck="false" rows="4" placeholder="amir://v1/…"></textarea>'+button('paste','وارد کردن متن'))
}
function runPing(){
 if(pending.size)return;
 for(let x of db.items)pending.add(x.id);renderList();
 send('ping',{items:db.items.map(({id,host,port,tcp})=>({id,host,port,tcp}))});
 toast('برای TCP زمان برقراری ارتباط و برای UDP پاسخ ICMP سنجیده می‌شود.');
}
function remove(id){
 if(state!=='down'&&(!id||db.current===id))return toast('اول اتصال را قطع کنید.');
 db.items=id?db.items.filter(x=>x.id!==id):[];
 if(!current())db.current=db.items[0]?.id||'';save();render();close();toast('حذف شد')
}
function power(){
 if(state!=='down'){send('stop');return}
 if(!current())return importing();
 if(db.split&&!db.apps.length)return toast('فهرست برنامه‌ها را بررسی کنید.');
 state='wait';renderStatus();const {raw,type,id}=current();send('start',{raw,type,id,apps:db.split?db.apps:[]});
}
document.addEventListener('click',e=>{
 if(e.target===$('cover'))return close();
 let b=e.target.closest('[data-do]');if(!b)return;
 let a=b.dataset.do,id=b.closest('[data-id]')?.dataset.id,x=db.items.find(d=>d.id===id);
 switch(a){
 case 'close':close();break;
 case 'home':case 'settings':case 'servers':navigate(a);break;
 case 'power':power();break;
 case 'theme':theme();break;
 case 'color':case 'design':db[a]=id;theme();save();break;
 case 'apps':send('apps');break;
 case 'saveApps':if($('split').checked&&!draft.length)return toast('حداقل یک برنامه را انتخاب کنید.');db.split=$('split').checked;db.apps=draft;settings();save();close();break;
 case 'import':importing();break;
 case 'pick':close();send('pick');break;
 case 'paste':{let v=$('link').value.trim();if(!v.startsWith('amir://'))return toast('متن باید با amir:// شروع شود.');close();addImport(v);break}
 case 'unlock':unlock();break;
 case 'select':if(state!=='down'&&id!==db.current)return toast('برای تغییر سرور ابتدا اتصال را قطع کنید.');db.current=id;save();render();navigate('home');break;
 case 'star':x.fav=!x.fav;save();renderList();break;
 case 'fav':fav=!fav;b.classList.toggle('active',fav);renderList();break;
 case 'sort':sort=!sort;b.classList.toggle('active',sort);renderList();break;
 case 'reset':resetFilters();break;
 case 'ping':runPing();break;
 case 'delete':case 'clear':
 if(!db.items.length)return toast('فهرست خالی است.');
 modal('تأیید حذف','<p>'+esc(x?x.name+' حذف شود؟':'همهٔ کانفیگ‌ها از این دستگاه حذف شوند؟')+'</p>'+button('','حذف','danger')+button('close','انصراف'));$('inside').querySelector('.danger').onclick=()=>remove(id);break;
 case 'channel':case 'register':send(a);break;
 case 'help':modal('راهنما و حریم خصوصی','<p>فایل .am یا .amb را از تلگرام با AmirWeb باز کنید. اگر در فهرست نبود، فایل را ذخیره و با دکمهٔ + وارد کنید. برای متن، لینک کامل amir:// را بچسبانید.</p><p>رمز هنگام ورود بسته پرسیده می‌شود. کانفیگ‌ها در حافظهٔ رمزگذاری‌شدهٔ همین دستگاه می‌مانند. برنامه به سرور انتخابی شما متصل می‌شود. هنگام تست پینگ، آدرس سرورها مستقیماً بررسی می‌شود.</p><p>علامت N/A یعنی پاسخ پینگ نرسید و به‌تنهایی خرابی سرور را اثبات نمی‌کند.</p>'+(desktop?'<p>برای اتصال به نصب رسمی OpenVPN Community یا WireGuard و تأیید مدیر ویندوز نیاز دارید. در ویندوز مسیرها را کانفیگ تعیین می‌کند.</p>':'<p>هنگام اولین اتصال، مجوز VPN اندروید را تأیید کنید. برای نمایش بنر برنامه را باز نگه دارید.</p>')+button('close','متوجه شدم'));break;
 }
});
function receive(m){
 if(typeof m==='string')m=JSON.parse(m);
 switch(m.op){
 case 'ready':secret=m.secret;if(m.data)db={...empty,...JSON.parse(m.data)};
 if(!['gold','platinum','rose','bronze'].includes(db.color))db.color='gold';
 if(!['flight','portrait','minimal'].includes(db.design))db.design='flight';
 render();nextImport();break;
 case 'import':addImport(m.data);break;
 case 'notice':toast(m.text);break;
 case 'status':status(m);break;
 case 'apps':showApps(m.items);break;
 case 'pong':ping.set(m.id,m.ms);pending.delete(m.id);renderList();break;
 }
}
window.receive=receive;
if(desktop)chrome.webview.addEventListener('message',e=>receive(e.data));
$('query').oninput=renderList;
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon));
setInterval(tick,1000);navigate('home');render();send('ready');