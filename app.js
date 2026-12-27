'use strict';
const $=id=>document.getElementById(id),native=window.Native,desktop=!!window.chrome?.webview;
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const send=(op,fields={})=>{const message=JSON.stringify({op,...fields});if(native)native.post(message);else if(desktop)chrome.webview.postMessage(message)};
const empty={items:[],current:'',color:'gold',design:'flight',apps:[],excluded:[],mode:'all'};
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
function navigate(to){tab=to;if(to==='support')$('support').scrollTop=0;$('shell').dataset.tab=to;document.querySelectorAll('main>section').forEach(x=>x.classList.toggle('visible',x.id===tab));document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x.dataset.do===to));window.scrollTo(0,0);if(to==='servers'&&window.innerWidth>=820)$('query').focus({preventScroll:true})}
function choice(a,i,t,s='',cls=''){return '<button class="choice '+cls+'" data-do="'+a+'"><span class="badge">'+icon(i)+'</span><span>'+esc(t)+'<small>'+esc(s)+'</small></span>'+icon('ChevronLeft',17)+'</button>'}
function button(a,t,cls=''){return '<button class="btn '+cls+'" data-do="'+a+'">'+esc(t)+'</button>'}
// Donation addresses are bundled with the client, never supplied by a profile.
const wallets=[
 ['تون کوین','TON','UQDvl3f5Z3uVLTogL_KP4qxn5vCxd7LHDDaXJN6WryRyxsvq',
  '<circle cx="20" cy="20" r="20" fill="#0098EA"/><path d="M10 11.5h20q2.2 0 1 2.2L20 32 9 13.7q-1.2-2.2 1-2.2Zm10 .5v19" stroke="#fff" stroke-width="2.6" fill="none" stroke-linejoin="round"/>'],
 ['BNB','BNB Smart Chain','0xC82b5994Dc26562d42E1Ace09efE65697F09D81f',
  '<circle cx="20" cy="20" r="20" fill="#F3BA2F"/><path fill="#16130d" d="M20 6 29 15 25.8 18.2 20 12.4 14.2 18.2 11 15ZM6 20l3.2-3.2 3.2 3.2-3.2 3.2Zm10.6 0 3.4-3.4 3.4 3.4-3.4 3.4Zm11 0 3.2-3.2L34 20l-3.2 3.2ZM20 34l-9-9 3.2-3.2 5.8 5.8 5.8-5.8L29 25Z"/>'],
 ['ترون','TRX','TJfAjD544u6xsgqcbw9T8KCSvPGKoJcRPD',
  '<circle cx="20" cy="20" r="20" fill="#E8223B"/><path d="m8 8 19 3 6 5-15 17ZM8 8l13.5 11L33 16m-11.5 3L18 33m3.5-14L27 11" fill="none" stroke="white" stroke-width="1.65" stroke-linejoin="round"/>'],
 ['بیت کوین','BTC','bc1qafz3e2uyqva53d7094mjmpfukm23rp9evvtwav',
  '<circle cx="20" cy="20" r="20" fill="#F7931A"/><g transform="rotate(14 20 20)" fill="#fff"><path fill-rule="evenodd" d="M11 11h11q7 0 7 4.6 0 3.2-3.1 4.1 4.3.8 4 4.5Q29.5 29 22 29H11v-3h3V14h-3Zm8 3v4.4h2.3q3.3 0 3.3-2.2T21.3 14Zm0 7.3v4.6h2.9q3.5 0 3.5-2.3t-3.5-2.3Z"/><path d="M16 7h2.5v5H16Zm5 0h2.5v5H21Zm-5 21h2.5v5H16Zm5 0h2.5v5H21Z"/></g>'],
 ['اتریوم','ETH','0xC82b5994Dc26562d42E1Ace09efE65697F09D81f',
  '<circle cx="20" cy="20" r="20" fill="#627EEA"/><path d="M20 4 11 20l9 5.3Z" fill="#fff"/><path d="M20 4l9 16-9 5.3Z" fill="#c5cff9"/><path d="m11 20 9-4.1 9 4.1-9 5.3Z" fill="#384ba3" opacity=".5"/><path d="m11 22 9 5.3V36Z" fill="#fff"/><path d="m29 22-9 5.3V36Z" fill="#c5cff9"/>'],
 ['سولانا','SOL','8qKZpr2QjjFGyWDbT1j26UkFDnBMTSnPk4yKm6gQYeX6',
  '<defs><linearGradient id="solColor" x1="0" y1="1" x2=".8" y2="0"><stop stop-color="#ad4dff"/><stop offset="1" stop-color="#28fabb"/></linearGradient></defs><circle cx="20" cy="20" r="19.5" fill="#090909" stroke="#343434"/><path d="M12 10h21l-5 5H7Zm-5 7.5h21l5 5H12ZM12 25h21l-5 5H7Z" fill="url(#solColor)"/>']
];
function walletRows(){
 $('wallets').innerHTML=wallets.map(([name,symbol,address,logo],idx)=>
  '<article class="wallet"><div class="walletBar"><svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">'+logo+'</svg>'+
  '<div class="coin"><strong>'+name+'</strong><small dir="ltr">'+symbol+'</small></div>'+
  '<button data-do="copyWallet" data-wallet="'+idx+'" aria-label="کپی آدرس '+name+'">'+icon('Copy',16)+'کپی آدرس</button></div>'+
  '<code dir="ltr">'+address+'</code></article>'
 ).join('');
}
const copyTimers=new Map();
function didCopy(idx){
 const b=$('wallets').querySelector('[data-wallet="'+idx+'"]');
 if(!b)return;
 clearTimeout(copyTimers.get(idx));
 b.classList.add('done');b.innerHTML=icon('Check',16)+'کپی شد';
 $('copied').textContent='آدرس '+wallets[idx][0]+' کپی شد';
 copyTimers.set(idx,setTimeout(()=>{
  b.classList.remove('done');b.innerHTML=icon('Copy',16)+'کپی آدرس';
 },2000))
}
async function copyWallet(idx){
 const address=wallets[idx][2];
 if(native||desktop){send('copyWallet',{idx,address});return}
 try{await navigator.clipboard.writeText(address);didCopy(idx)}
 catch{toast('کپی انجام نشد. آدرس را انتخاب و کپی کنید.')}
}
walletRows();
function theme(){
 document.documentElement.dataset.color=db.color;document.documentElement.dataset.design=db.design;
 let colors=[['gold','طلایی','#fff1b9','#b57419'],['platinum','پلاتین','#fff','#81858c'],['rose','رزگلد','#ffe5d9','#bc755c'],['bronze','برنزی','#ffd09b','#a75b29']];
 modal('ظاهر برنامه','<p>رنگ‌بندی</p><div class="colors">'+colors.map(([k,n,c,d])=>'<button data-do="color" data-id="'+k+'" class="'+(db.color===k?'active':'')+'"><i style="background:linear-gradient(145deg,'+c+','+d+')"></i>'+n+'</button>').join('')+'</div><p>طرح صفحهٔ اتصال</p><div class="choices">'+[['flight','بال‌باز'],['portrait','نیم‌رخ'],['minimal','مینیمال']].map(([k,n])=>'<button data-do="design" data-id="'+k+'" class="'+(db.design===k?'active':'')+'">'+n+'</button>').join('')+'</div>'+button('close','انجام شد'));
}
function settings(){
 $('opts').innerHTML=choice('theme','Palette','ظاهر برنامه','رنگ فلز و طرح شاهین')+(desktop?choice('register','Link2','باز کردن فایل با AmirWeb','ثبت فرمت‌های .am و .amb و لینک amir:// در ویندوز'):choice('apps','AppWindow','تونل برنامه‌ها',routingText()))+choice('import','FilePlus2','افزودن کانفیگ','فایل یا متن رمزگذاری‌شده')+choice('channel','Send','کانال تلگرام','@amir_webstudio')+choice('help','CircleHelp','راهنما و حریم خصوصی')+choice('clear','Trash2','حذف همهٔ کانفیگ‌ها','حذف از همین دستگاه','danger');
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
let modeDraft='all',choicesDraft={};
const modeNames={all:'همهٔ برنامه‌ها',include:'فقط برنامه‌های انتخابی',exclude:'همه به‌جز برنامه‌های انتخابی'};
const routingText=()=>db.mode==='all'?modeNames.all:
 (db.mode==='exclude'?'همه به‌جز ':'فقط ')+(db.mode==='exclude'?db.excluded:db.apps).length.toLocaleString('fa')+' برنامه';
function selectedCount(){
 $('pickedCount').textContent=draft.length.toLocaleString('fa')+' برنامه انتخاب شده';
}
function switchMode(mode){
 modeDraft=mode;
 const all=mode==='all';
 draft=all?[]:choicesDraft[mode];
 $('appChooser').hidden=all;
 $('routingHint').textContent=all?'همهٔ برنامه‌ها از VPN استفاده می‌کنند.':mode==='include'?
  'فقط برنامه‌هایی که تیک می‌زنید از VPN استفاده می‌کنند.':'برنامه‌هایی که تیک می‌زنید خارج از VPN می‌مانند.';
 $('routingAlert').hidden=all;
 if(!all){$('aq').value='';appList();$('apps').scrollTop=0;selectedCount()}
}
function showApps(data){
 apps=data;
 const installed=new Set(apps.map(x=>x.id));
 choicesDraft={include:db.apps.filter(id=>installed.has(id)),exclude:db.excluded.filter(id=>installed.has(id))};
 const modes=Object.entries(modeNames).map(([v,n])=>
  '<label class="mode"><input type="radio" name="routing" id="route-'+v+'" value="'+v+'" '+(db.mode===v?'checked':'')+'><span>'+n+'</span></label>').join('');
 modal('تونل برنامه‌ها','<div id="routeOptions">'+modes+'</div><p id="routingHint"></p>'+
 '<div id="appChooser"><div class="between"><strong>انتخاب برنامه‌ها</strong><small id="pickedCount"></small></div><input type="search" id="aq" placeholder="جست‌وجوی برنامه"><div id="apps"></div></div>'+
 '<small id="routingAlert">اگر مسدودسازی اتصال بدون VPN در اندروید روشن باشد، برنامه‌های خارج از تونل ممکن است اینترنت نداشته باشند.</small>'+
 '<div class="saveRouting">'+button('saveApps','ذخیره')+'<small>تغییرات از اتصال بعدی اعمال می‌شود.</small></div>');
 $('routeOptions').onchange=e=>switchMode(e.target.value);
 $('aq').oninput=appList;
 $('apps').onchange=e=>{
  const id=e.target.value;
  if(e.target.checked&&!draft.includes(id))draft.push(id);
  if(!e.target.checked&&draft.includes(id))draft.splice(draft.indexOf(id),1);
  selectedCount();
 };
 switchMode(db.mode);
}
function saveRouting(){
 if(modeDraft!=='all'&&!draft.length)return toast('حداقل یک برنامه را انتخاب کنید.');
 db.mode=modeDraft;db.apps=choicesDraft.include;db.excluded=choicesDraft.exclude;
 settings();save();close();
 toast(state==='down'?'تنظیمات تونل ذخیره شد.':'برای اعمال تغییرات، اتصال را قطع و دوباره وصل کنید.');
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
 const routeApps=db.mode==='include'?db.apps:db.mode==='exclude'?db.excluded:[];
 if(db.mode!=='all'&&!routeApps.length)return toast('فهرست برنامه‌ها را بررسی کنید.');
 state='wait';renderStatus();const {raw,type,id}=current();send('start',{raw,type,id,apps:routeApps,mode:db.mode});
}
document.addEventListener('click',e=>{
 if(e.target===$('cover'))return close();
 let b=e.target.closest('[data-do]');if(!b)return;
 let a=b.dataset.do,id=b.closest('[data-id]')?.dataset.id,x=db.items.find(d=>d.id===id);
 switch(a){
 case 'close':close();break;
 case 'copyWallet':copyWallet(Number(b.dataset.wallet));break;
 case 'home':case 'settings':case 'support':case 'servers':navigate(a);break;
 case 'power':power();break;
 case 'theme':theme();break;
 case 'color':case 'design':db[a]=id;theme();save();break;
 case 'apps':send('apps');break;
 case 'saveApps':saveRouting();break;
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
 case 'ready':secret=m.secret;if(m.data){
  const stored=JSON.parse(m.data);
  db={...empty,...stored};
  // Legacy split=true meant only the apps in db.apps could use the VPN.
  db.mode=['all','include','exclude'].includes(stored.mode)?stored.mode:stored.split?'include':'all';
  delete db.split;
 }
 if(!['gold','platinum','rose','bronze'].includes(db.color))db.color='gold';
 if(!['flight','portrait','minimal'].includes(db.design))db.design='flight';
 render();nextImport();break;
 case 'import':addImport(m.data);break;
 case 'walletCopied':didCopy(m.idx);break;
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