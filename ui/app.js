'use strict';
const $=id=>document.getElementById(id),native=window.Native,desktop=!!window.chrome?.webview;
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const send=(op,fields={})=>{const message=JSON.stringify({op,...fields});if(native)native.post(message);else if(desktop)chrome.webview.postMessage(message)};
const empty={items:[],current:'',color:'gold',design:'flight',animal:'falcon',light:'night',launcher:'falcon',apps:[],excluded:[],mode:'all'};
let db={...empty},tab='home',state='down',secret='',active='',since=0,toastTimer,locked=null,imports=[],apps=[],draft=[],fav=false,sort=false,ping=new Map(),pending=new Set(),busy=false;
const current=()=>db.items.find(x=>x.id===db.current);
let group='all',loaded=false,serial=0,writes=new Map(),paintTimer;
let automatic=false,phase='',batch=0,pingMode='real';
if(native||desktop){
 $('automatic').hidden=false;
 $('clearServers').hidden=false;
}
function save(next=db){
 if(!loaded){toast('ذخیره‌سازی در دسترس نیست. برنامه را دوباره باز کنید.');return Promise.resolve(false)}
 const seq=++serial;
 return new Promise(resolve=>{
  const timer=setTimeout(()=>writes.get(seq)?.(false),30000);
  writes.set(seq,ok=>{clearTimeout(timer);writes.delete(seq);if(!ok)toast('ذخیرهٔ امن انجام نشد. فضای خالی دستگاه را بررسی کنید.');resolve(ok)});
  send('save',{data:JSON.stringify(next),seq});
 });
}
function applyStyle(){
 Object.assign(document.documentElement.dataset,{color:db.color,design:db.design,animal:db.animal,light:db.light});
 for(const el of document.querySelectorAll('.brand img,.about img'))el.src=db.animal==='cheetah'?'portrait.webp':'mark.svg';
 if(native)send('bars',{day:db.light==='day'});
}
function segments(action,options){
 return '<div class="choices '+action+'">'+options.map(([k,n,im])=>'<button data-do="'+action+'" data-id="'+k+'" aria-pressed="'+(db[action]===k)+'" class="'+(db[action]===k?'active':'')+'">'+(im?'<img alt="" src="'+im+'">':action==='light'?icon(k==='day'?'Sun':'Moon',18):'')+n+'</button>').join('')+'</div>';
}
const animals=[['falcon','شاهین','mark.svg'],['cheetah','یوز ایرانی','portrait.webp']];
function changeIcon(){
 modal('آیکون برنامه',segments('launcher',animals)+'<p>'+(desktop?'آیکون پنجره، نوار اعلان و میان‌برهای نصب‌شده برای این حساب تغییر می‌کند.':'ممکن است به‌روزرسانی صفحهٔ اصلی کمی زمان ببرد یا برنامه بسته شود.')+'</p>'+button('close','انجام شد'))
}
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
 applyStyle();
 let colors=[['gold','طلایی','#fff1b9','#b57419'],['platinum','پلاتین','#fff','#81858c'],['rose','رزگلد','#ffe5d9','#bc755c'],['bronze','برنزی','#ffd09b','#a75b29']];
 const pos=$('sheet').scrollTop;
 modal('ظاهر برنامه',segments('light',[['night','شب'],['day','روز']])+'<p>نشان برنامه</p>'+segments('animal',animals)+'<p>طرح صفحهٔ اتصال</p>'+segments('design',[['flight',db.animal==='cheetah'?'یوز کامل':'بال‌باز'],['portrait','نیم‌رخ'],['minimal','مینیمال']])+'<p>رنگ‌بندی</p><div class="colors">'+colors.map(([k,n,c,d])=>'<button data-do="color" data-id="'+k+'" class="'+(db.color===k?'active':'')+'"><i style="background:linear-gradient(145deg,'+c+','+d+')"></i>'+n+'</button>').join('')+'</div>'+button('close','انجام شد'));
 $('sheet').scrollTop=pos;
}
function settings(){
 $('opts').innerHTML=choice('theme','Palette','ظاهر برنامه','روز و شب، شاهین و یوز ایرانی')+choice('changeIcon','LayoutGrid','آیکون برنامه',db.launcher==='cheetah'?'یوز ایرانی':'شاهین')+(desktop?choice('register','Link2','باز کردن فایل با AmirWeb','ثبت فرمت‌های .am و .amb و لینک amir:// در ویندوز'):choice('apps','AppWindow','تونل برنامه‌ها',routingText()))+choice('import','FilePlus2','افزودن کانفیگ','فایل یا متن رمزگذاری‌شده')+choice('channel','Send','کانال تلگرام','@amir_webstudio')+choice('github','Link2','گیت‌هاب پروژه','AmirWeb-Tunnel')+choice('help','CircleHelp','راهنما و حریم خصوصی')+choice('clear','Trash2','حذف همهٔ کانفیگ‌ها','حذف از همین دستگاه','danger');
}
function card(x){
 let flag=x.name.match(/[\u{1F1E6}-\u{1F1FF}]{2}/u);
 return '<span class="badge '+(flag?'flag':'')+'">'+(flag?esc(flag[0]):icon(x.type==='OpenVPN'?'Globe2':'Zap'))+'</span><div class="copy"><strong dir="auto">'+esc(x.name)+'</strong><small dir="ltr">'+esc(x.type)+' &nbsp;·&nbsp; '+(x.tcp?'TCP':'UDP')+'</small></div>';
}
const latency=id=>pending.has(id)?'…':ping.has(id)?(ping.get(id)>0?ping.get(id)+' ms':'-1'):'—';
function measured(id){return pending.has(id)?'':ping.get(id)>0?' success':ping.get(id)===-1?' failed':''}
function renderList(){
 const q=$('query').value.trim().toLowerCase();
 const counts={all:db.items.length,open:0,wire:0,v2:0};
 for(const x of db.items)counts[families[x.type]]++;
 $('protocols').innerHTML=[['all','همه'],['open','OpenVPN'],['wire','وایرگارد'],['v2','ویتوری']].map(([key,title])=>'<button data-do="group" data-id="'+key+'" class="'+(group===key?'active':'')+'" aria-pressed="'+(group===key)+'">'+title+'<small>'+counts[key].toLocaleString('fa')+'</small></button>').join('');
 let items=db.items.filter(x=>(group==='all'||group===families[x.type])&&(!fav||x.fav)&&(x.name+' '+x.type).toLowerCase().includes(q));
 if(sort)items.sort((a,b)=>(ping.get(a.id)>0?ping.get(a.id):999999)-(ping.get(b.id)>0?ping.get(b.id):999999));
 $('count').textContent=db.items.length.toLocaleString('fa');
 $('list').innerHTML=items.map(x=>'<div class="entry tile '+(x.id===db.current?'on':'')+'" data-id="'+esc(x.id)+'"><button class="lead" data-do="select">'+card(x)+'</button><span class="lat'+measured(x.id)+'">'+latency(x.id)+'</span><button class="star '+(x.fav?'on':'')+'" data-do="star" title="نشان کردن">'+icon('Star')+'</button><button data-do="delete" title="حذف">'+icon('Trash2')+'</button></div>').join('')||'<div class="empty">'+icon(db.items.length?'Search':'RadioTower',36)+'<h3>'+(db.items.length?'موردی پیدا نشد':'هنوز سروری ندارید')+'</h3><p>'+(db.items.length?'عبارت جست‌وجو یا فیلترها را تغییر دهید.':'فایل یا لینک کانال را وارد کنید.')+'</p>'+(db.items.length?button('reset','پاک کردن فیلترها'):button('import','افزودن اولین کانفیگ'))+'</div>';
 $('list').nextElementSibling.hidden=!items.length;
 const cancel=pending.size>0&&!(automatic&&state==='wait');
 $('pinger').disabled=!db.items.length||(!cancel&&!!pending.size)||state==='wait';
 $('pinger').innerHTML=icon(cancel?'X':'Activity',18)+(cancel?'لغو پینگ ('+pending.size.toLocaleString('fa')+')':'پینگ سرورها');
 $('automatic').setAttribute('aria-checked',String(automatic));
 $('clearServers').disabled=!db.items.length;
 $('automatic').disabled=!db.items.length||(!automatic&&state!=='down');
 $('autoHint').textContent=automatic?(phase||'فعال است • برای قطع، دوباره بزنید'):'کمترین پینگ و تعویض سرور در صورت قطعی';
 $('lat').textContent=latency(db.current);$('lat').classList.toggle('failed',measured(db.current)===' failed');
 $('lat').classList.toggle('success',measured(db.current)===' success');
 document.querySelector('[data-do=sort]').classList.toggle('active',sort);
}
function formatBytes(n){if(n==null)return '—';let i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)));return (n/1024**i).toFixed(i?1:0)+' '+['B','KB','MB','GB','TB'][i]}
function tick(){let sec=since&&state==='up'?Math.max(0,Math.floor((Date.now()-since)/1000)):0;$('clock').textContent=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>(''+n).padStart(2,'0')).join(':')}
function renderStatus(){
 $('shell').dataset.state=state;
 $('stateLabel').textContent=state==='up'?'اتصال برقرار است':state==='wait'?(phase||'در حال اتصال…'):'اتصال قطع است';
 $('actionHint').textContent=state==='up'?'قطع اتصال':state==='wait'?'لغو اتصال':current()?'اتصال':'افزودن کانفیگ';
 $('power').querySelector('i').innerHTML=icon(state==='wait'?'X':state==='down'&&!current()?'Plus':'Power');
 $('current').innerHTML=(current()?card(current()):'<span class="badge">'+icon('Send')+'</span><span class="copy"><strong>دریافت کانفیگ از کانال</strong><small dir="ltr">@amir_webstudio</small></span>')+icon('ChevronLeft',19);
 $('current').dataset.do=current()?'servers':'channel';tick();
}
function render(){applyStyle();settings();renderList();renderStatus()}
function status(m){
 let was=state,previous=active,oldPhase=phase,oldAuto=automatic;state=m.state;
 {
  automatic=!!m.auto&&state!=='down';
  phase=m.scanning?('سنجش سرورها'+(m.left?' • '+m.left.toLocaleString('fa')+' باقی‌مانده':'…')):m.switching?'انتخاب سرور بعدی…':m.offline?'در انتظار اینترنت…':'';
  if(state==='down'&&oldAuto)pending.clear();
 }
 active=m.id||'';since=m.since||0;
 if(active&&db.items.some(x=>x.id===active))db.current=active;
 $('rx').textContent=formatBytes(state==='up'?m.rx:null);$('tx').textContent=formatBytes(state==='up'?m.tx:null);
 if(was!==state||previous!==active||oldPhase!==phase||oldAuto!==automatic){renderStatus();if(!m.scanning||oldAuto!==automatic||!pending.size)renderList();if(state==='up'&&was!==state)toast(current()?.message||'اتصال برقرار شد',true);else $('toast').hidden=true}
 if(m.error){
  if($('cover').hidden){
   modal('اتصال برقرار نشد','<p>'+esc(m.error)+'</p>'+(m.serverError?button('channel','دریافت کانفیگ از تلگرام'):'')+button('close','بستن'));
   if(m.serverError){
    const server=db.items.find(x=>x.id===(m.errorId||previous))||current();
    $('inside').querySelector('[data-do=channel]').dataset.channel=telegramChannel(server?.channel);
   }
  }
  else toast(m.error)
 }
}
function addImport(data){
 if(typeof data!=='string')return;
 let links=data.trim().split(/\s+(?=amir:\/\/v1\/)/i);
 imports.push(...links.slice(0,100));nextImport()
}
async function nextImport(){
 if(!imports.length||busy||locked||!secret||!loaded)return;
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
  const next={...db,items,current:state==='down'?fresh[0].id:db.current};
  if(!await save(next))throw Error('ذخیره انجام نشد. فضای دستگاه را بررسی و دوباره وارد کنید.');
  db=next;
  resetFilters();render();navigate(fresh.length>1?'servers':'home');
  toast(count?count.toLocaleString('fa')+' کانفیگ اضافه شد':'کانفیگ‌های موجود به‌روز شدند');
  locked=null;$('cover').hidden=true;$('inside').replaceChildren();
 }catch(e){toast(e.message);if(!input)locked=null;else{input.disabled=false;input.select()}}
 finally{busy=false;nextImport()}
}
function resetFilters(){group='all';fav=false;sort=ping.size>0;$('query').value='';for(let k of ['fav','sort'])document.querySelector('[data-do='+k+']').classList.remove('active');renderList()}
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
function profile(x){
 const {raw,type,host,port,tcp}=inspectConfig(x.raw);
 return {id:x.id,raw,type,host,port,tcp}
}
function profiles(){
 const items=[];
 for(const x of db.items){
  try{items.push(profile(x))}catch{ping.set(x.id,-1)}
 }
 return items
}
function startBatch(items,kind='real'){
 ++batch;sort=true;pingMode=kind;ping.clear();pending=new Set(items.map(x=>x.id));renderList();
 return {items,batch}
}
function cancelPing(){
 ++batch;pending.clear();send('cancelPing');renderList()
}
function runPing(kind){
 if(pending.size){if(!(automatic&&state==='wait'))cancelPing();return}
 if(!kind){
  modal('پینگ سرورها',choice('pingReal','Activity','پینگ واقعی','زمان پاسخ HTTPS از داخل هر کانفیگ'+(desktop?' • برای OpenVPN با مجوز مدیر و مسیر موقت مقصد تست':''))+
   choice('pingTcp','Zap','پینگ TCP','تست سریع پورت TCP سرور')+
   '<p>پینگ TCP اتصال VPN را تأیید نمی‌کند. سرورهای فقط UDP ممکن است با وجود سالم بودن ‎−۱ بگیرند.</p>'+button('close','انصراف'));
  return
 }
 close();
 const items=kind==='tcp'?db.items.map(({id,host,port})=>({id,host,port})):profiles();
 if(!items.length)return toast('هیچ کانفیگ قابل آزمایشی پیدا نشد.');
 send('ping',{...startBatch(items,kind),kind});
}
async function remove(id){
 if(state!=='down'&&(automatic||!id||db.current===id))return toast('اول اتصال را قطع کنید.');
 const items=id?db.items.filter(x=>x.id!==id):[];
 const next={...db,items,current:items.some(x=>x.id===db.current)?db.current:items[0]?.id||''};
 busy=true;const ok=await save(next);busy=false;
 if(ok){
  if(pending.size)cancelPing();
  if(id)ping.delete(id);else{ping.clear();pending.clear();sort=false}
  db=next;render();close();toast('حذف شد')
 }
}
function power(auto=false){
 if(state!=='down'){send('stop');return}
 if(!current())return importing();
 const routeApps=db.mode==='include'?db.apps:db.mode==='exclude'?db.excluded:[];
 if(db.mode!=='all'&&!routeApps.length)return toast('فهرست برنامه‌ها را بررسی کنید.');
 let payload;
 if(pending.size)cancelPing();
 if(pingMode==='tcp'){pingMode='real';ping.clear()}
 if(auto){
  const items=profiles();
  if(!items.length)return toast('هیچ کانفیگ قابل آزمایشی پیدا نشد.');
  automatic=true;phase='در حال سنجش سرورها…';
  payload={auto:true,selected:db.current,...startBatch(items)};
 }else{
  try{payload=profile(current())}catch(e){return toast(e.message)}
 }
 state='wait';renderStatus();renderList();
 send('start',{...payload,apps:routeApps,mode:db.mode});

}
document.addEventListener('click',e=>{
 if(e.target===$('cover'))return close();
 let b=e.target.closest('[data-do]');if(!b)return;
 if(!secret||busy)return;
 let a=b.dataset.do,id=b.closest('[data-id]')?.dataset.id,x=db.items.find(d=>d.id===id);
 switch(a){
 case 'close':close();break;
 case 'copyWallet':copyWallet(Number(b.dataset.wallet));break;
 case 'home':case 'settings':case 'support':case 'servers':navigate(a);break;
 case 'power':power();break;
 case 'automatic':if(automatic||state==='down'){power(true);if(automatic&&state==='wait')navigate('home')}break;
 case 'theme':theme();break;
 case 'group':group=id;renderList();break;
 case 'changeIcon':changeIcon();break;
 case 'launcher':if(db.launcher!==id)send('launcher',{value:id});break;
 case 'animal':case 'light':case 'color':case 'design':db[a]=id;theme();save();break;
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
 case 'pingReal':runPing('real');break;
 case 'pingTcp':runPing('tcp');break;
 case 'delete':case 'clear':
 if(!db.items.length)return toast('فهرست خالی است.');
 if(state!=='down'&&(!id||automatic||id===db.current))return toast('اول اتصال را قطع کنید.');
 modal('تأیید حذف','<p>'+esc(x?x.name+' حذف شود؟':'همهٔ کانفیگ‌ها از این دستگاه حذف شوند؟')+'</p>'+button('','حذف','danger')+button('close','انصراف'));$('inside').querySelector('.danger').onclick=()=>remove(id);break;
 case 'channel':send(a,{url:telegramChannel(b.dataset.channel)});break;
 case 'github':case 'register':send(a);break;
 case 'help':modal('راهنما و حریم خصوصی','<p>فایل .am یا .amb را از تلگرام با AmirWeb باز کنید. اگر در فهرست نبود، فایل را ذخیره و با دکمهٔ + وارد کنید. برای متن، لینک کامل amir:// را بچسبانید.</p><p>رمز هنگام ورود بسته پرسیده می‌شود. کانفیگ‌ها در حافظهٔ رمزگذاری‌شدهٔ همین دستگاه می‌مانند. برنامه به سرور انتخابی شما متصل می‌شود. '+('پینگ واقعی، زمان پاسخ HTTPS از مسیر هر کانفیگ به Cloudflare یا Google است. هنگام اتصال هم هر ۳۰ ثانیه مسیر بررسی می‌شود. اتصال خودکار از همهٔ سرورها استفاده می‌کند و با قطع دستی خاموش می‌شود.')+'</p><p>عدد <bdi dir="ltr">-1</bdi> یعنی پاسخ پینگ نرسید و به‌تنهایی خرابی سرور را اثبات نمی‌کند.</p>'+(desktop?'<p>تست واقعی OpenVPN در ویندوز به مجوز مدیر و یک رابط آزاد نیاز دارد. تست‌ها به‌ترتیب انجام می‌شوند و برای مقصد HTTPS مسیر موقت می‌سازند.</p><p>برای اتصال به نصب رسمی OpenVPN Community یا WireGuard و تأیید مدیر ویندوز نیاز دارید. در ویندوز مسیرها را کانفیگ تعیین می‌کند.</p>':'<p>هنگام اولین اتصال، مجوز VPN اندروید را تأیید کنید. برای نمایش بنر برنامه را باز نگه دارید.</p>')+button('close','متوجه شدم'));break;
 }
});
function receive(m){
 if(typeof m==='string')m=JSON.parse(m);
 switch(m.op){
 case 'saved':writes.get(m.seq)?.(m.ok);break;
 case 'launcher':db.launcher=m.value;settings();changeIcon();save();break;
 case 'ready':secret=m.secret;loaded=!m.damaged;if(m.data){
  let stored;try{stored=JSON.parse(m.data);if(stored.items&&!Array.isArray(stored.items))throw Error()}catch{loaded=false;toast('خواندن فهرست ممکن نشد. ذخیره غیرفعال است.');return}
  db={...empty,...stored};
  // Legacy split=true meant only the apps in db.apps could use the VPN.
  db.mode=['all','include','exclude'].includes(stored.mode)?stored.mode:stored.split?'include':'all';
  delete db.split;
  for(const x of db.items)if(x.type==='WireGuard'&&/^\s*(Jc|S1|H1|I1)\s*=/im.test(x.raw))x.type='AmneziaWG';
 }
 if(!['gold','platinum','rose','bronze'].includes(db.color))db.color='gold';
 if(!['flight','portrait','minimal'].includes(db.design))db.design='flight';
 if(m.launcher)db.launcher=m.launcher;render();nextImport();break;
 case 'import':addImport(m.data);break;
 case 'walletCopied':didCopy(m.idx);break;
 case 'notice':toast(m.text);break;
 case 'status':status(m);break;
 case 'apps':showApps(m.items);break;
 case 'pingDone':
 if(m.batch===batch){pending.clear();renderList();if(m.error)toast(m.error)}
 break;
 case 'pong':
 if(m.batch!=null&&m.batch!==batch)break;
 if(m.batch==null&&pingMode==='tcp')break;
 ping.set(m.id,m.ms>0?m.ms:-1);if(m.batch!=null)pending.delete(m.id);
 if(!pending.size){clearTimeout(paintTimer);paintTimer=null;renderList()}
 else if(!paintTimer)paintTimer=setTimeout(()=>{paintTimer=null;renderList()},250);
 break;
 }
}
window.receive=receive;
if(desktop)chrome.webview.addEventListener('message',e=>receive(e.data));
$('query').oninput=renderList;
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon));
setInterval(tick,1000);navigate('home');render();send('ready');