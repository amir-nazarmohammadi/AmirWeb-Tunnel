'use strict';
const utf=new TextEncoder(),txt=new TextDecoder('utf-8',{fatal:true});
const b64=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
function join(...arrays){const result=new Uint8Array(arrays.reduce((n,x)=>n+x.length,0));let i=0;for(let x of arrays){result.set(x,i);i+=x.length}return result}
const ecParams={name:'ECDSA',namedCurve:'P-256'},sigParams={name:'ECDSA',hash:'SHA-256'};
async function contentKey(secret,password,salt){
 const base=await crypto.subtle.importKey('raw',un64(secret),'HKDF',false,['deriveKey']);
 let factor=new Uint8Array(0);
 if(password){
   const k=await crypto.subtle.importKey('raw',utf.encode(password.normalize('NFC')),'PBKDF2',false,['deriveBits']);
   factor=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},k,256));
 }
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:join(utf.encode('AmirWeb/Tunnel/package/1'),factor)},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const sharePattern=/^(vless|vmess|trojan|ss):\/\//i;
const families={OpenVPN:'open',WireGuard:'wire',AmneziaWG:'wire',VLESS:'v2',VMess:'v2',Trojan:'v2',Shadowsocks:'v2'};
function parseShare(raw){
 const scheme=raw.match(sharePattern)[1].toLowerCase();
 const type={vless:'VLESS',vmess:'VMess',ss:'Shadowsocks',trojan:'Trojan'}[scheme];
 const decode=v=>txt.decode(un64(v));
 try{
  let body=raw.slice(scheme.length+3),cut=body.indexOf('#'),label='';
  if(cut>=0){label=decodeURIComponent(body.slice(cut+1)).trim();body=body.slice(0,cut)}
  let host,port,network,security;
  if(scheme==='vmess'&&!body.includes('@')){
   const obj=JSON.parse(decode(body));
   if(!obj.id||!obj.add)throw Error();
   host=obj.add;port=+obj.port;network=obj.net;label=label||String(obj.ps||'');
   obj.ps=label||'VMess';
   body=b64(utf.encode(JSON.stringify(obj)));
  }else{
   if(scheme==='ss'&&!body.includes('@')){
    const parts=body.split('?'),plain=decode(parts[0]),at=plain.lastIndexOf('@');
    if(at<1)throw Error();
    body=b64(utf.encode(plain.slice(0,at)))+plain.slice(at)+(parts[1]?'?'+parts[1]:'');
   }
   const link=new URL(scheme+'://'+body);
   host=link.hostname;port=+link.port;
   if(!link.username||link.pathname&&link.pathname!=='/')throw Error();
   if(scheme==='ss'){
    const auth=link.password?decodeURIComponent(link.username)+':'+decodeURIComponent(link.password):decode(decodeURIComponent(link.username));
    if(!/^[\w.-]+:.+/.test(auth))throw Error();
    body=b64(utf.encode(auth))+'@'+link.host+link.pathname+link.search;
   }else{
    network=link.searchParams.get('type');security=link.searchParams.get('security');
    if(security==='reality'&&!link.searchParams.get('pbk'))throw Error();
    if(network==='raw'){link.searchParams.set('type','tcp');body=link.href.slice(scheme.length+3)}
    if(link.searchParams.get('allowInsecure')==='1')throw Error('tls');
   }
  }
  host=String(host).replace(/^\[|\]$/g,'');
  if(!/^[a-z0-9.::_-]+$/i.test(host)||!Number.isInteger(port)||port<1||port>65535)throw Error();
  if(network&&!/^(tcp|raw|ws|grpc|http|h2|httpupgrade|xhttp)$/i.test(network))throw Error('network');
  return {type,host,port,tcp:true,raw:scheme+'://'+body,label,notes:[]};
 }catch(e){throw Error(e.message==='network'?'نوع انتقال این لینک پشتیبانی نمی‌شود.':e.message==='tls'?'لینک نیاز به غیرفعال‌کردن تأیید گواهی دارد.':'لینک '+type+' نامعتبر یا ناقص است.')}
}
function wireProfile(text){
 const normal='PrivateKey Address ListenPort DNS MTU PublicKey Endpoint AllowedIPs PersistentKeepalive PresharedKey'.split(' ');
 const extra='Jc Jmin Jmax S1 S2 S3 S4 H1 H2 H3 H4 I1 I2 I3 I4 I5 J1 J2 J3 Itime HeaderProtectionKey RandomTrailers DisableCookies ContentPaddingAddition MaxHandshakeAttempts KeepaliveTimeout RejectAfterTime RekeyAfterTime RekeyTimeout'.split(' ');
 const fields=[...normal,...extra],lines=[],sets=[];let section,end,awg=false;
 for(let l of text.split('\n')){
  l=l.split('#')[0].trim();
  if(!l||l.startsWith(';'))continue;
  if(/^\[(interface|peer)\]$/i.test(l)){
   if((sets.length===0)!==/^\[interface\]$/i.test(l))throw Error('ساختار بخش‌های وایرگارد درست نیست.');
   lines.push(!sets.length?'[Interface]':'[Peer]');section=new Set;sets.push(section);continue
  }
  const pos=l.indexOf('='),key=fields.find(k=>k.toLowerCase()===l.slice(0,pos).trim().toLowerCase());
  let v=l.slice(pos+1).trim();
  if(v.toLowerCase()==='off'&&key==='PersistentKeepalive')v='0';
  if(!section||pos<1||!key||!v||/[\0-\x08\x0b-\x1f]/.test(v))throw Error('گزینهٔ ناشناخته یا غیرمجاز در وایرگارد.');
  if((sets.length>1)!==normal.slice(5).includes(key))throw Error('جای گزینهٔ '+key+' درست نیست.');
  if(key.endsWith('Key')&&key!=='HeaderProtectionKey'&&!/^[a-zA-Z0-9+/]{43}=$/.test(v))throw Error('کلید وایرگارد معتبر نیست.');
  if(key==='Endpoint'){
   const m=v.match(/^(\[[a-f\d:.]+\]|[\w.-]+):(\d+)$/i);
   if(!m||+m[2]>65535||!+m[2])throw Error('آدرس سرور WireGuard نامعتبر است.');
   end=end||m;
  }
  if(extra.includes(key))awg=true;
  if(/^([SH][1-4]|Jc|Jmin|Jmax)$/i.test(key)&&!/^\d+(-\d+)?$/.test(v))throw Error('مقدار '+key+' معتبر نیست.');
  section.add(key);lines.push(key+' = '+v)
 }
 if(!end||!sets[0].has('Address')||!sets[0].has('PrivateKey')||sets.slice(1).some(p=>!['PublicKey','Endpoint','AllowedIPs'].every(k=>p.has(k))))throw Error('آدرس، کلید یا مسیر WireGuard ناقص است.');
 return {type:awg?'AmneziaWG':'WireGuard',raw:lines.join('\n'),host:end[1].replace(/[\[\]]/g,''),port:+end[2],tcp:false,notes:[]};
}
function inspectConfig(raw){
 if(!raw||utf.encode(raw).length>262144||raw.includes('\0'))throw Error('محتوا خالی، خیلی بزرگ یا نامعتبر است.');
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(sharePattern.test(raw))return parseShare(raw);
 if(/^\s*\[Interface\]\s*(?:#.*)?$/im.test(raw))return wireProfile(raw);
 const notes=[],auth=[],pem={};
 raw=raw.replace(/^[ \t]*<(auth-user-pass|ca|cert|key|tls-auth|tls-crypt|tls-crypt-v2|extra-certs)>[ \t]*\n([\s\S]*?)^ *<\/\1>[ \t]*$/gim,(_,key,val)=>{
   key=key.toLowerCase();val=val.trim();
   if(key==='auth-user-pass')auth.push(val);else pem[key]=val;return '';
 });
 if(new Set(auth).size>1||auth.some(v=>v.split('\n').length!==2))throw Error('نام کاربری و رمزهای داخل فایل با هم سازگار نیستند.');
 if(auth.length>1)notes.push('مشخصات ورود تکراری یک‌بار ذخیره شد.');
 if(!pem.ca||!pem.ca.includes('BEGIN CERTIFICATE'))throw Error('گواهی CA باید داخل فایل باشد.');
 if(pem.cert&&!pem.key&&auth.length){delete pem.cert;notes.push('گواهی کاربر بدون کلید بود. ورود با نام کاربری انجام می‌شود.')}
 if(!!pem.cert!==!!pem.key||(!pem.key&&!auth.length))throw Error('کلید کاربر یا مشخصات ورود در فایل نیست.');
 if(pem.key&&/ENCRYPTED/.test(pem.key))throw Error('برای کلید خصوصی رمزدار پشتیبانی جداگانه لازم است.');
 const allowed=new Set(('client tls-client block-outside-dns dev proto remote remote-random remote-random-hostname port rport nobind resolv-retry cipher data-ciphers data-ciphers-fallback auth verb mute-replay-warnings remote-cert-tls persist-key persist-tun key-direction reneg-sec connect-retry-max connect-retry connect-timeout inactive ping ping-restart ping-exit mssfix tun-mtu sndbuf rcvbuf push-peer-info explicit-exit-notify compress comp-lzo route route-ipv6 redirect-gateway redirect-private dhcp-option auth-nocache tls-version-min tls-version-max tls-cipher tls-ciphersuites verify-x509-name peer-fingerprint float pull fast-io keepalive fragment tun-mtu-extra topology allow-compression replay-window tcp-nodelay setenv-safe server-poll-timeout auth-retry tls-timeout').split(' '));
 let lines=[],rem=null,proto='udp',port=1194,cipher='';
 for(let line of raw.split('\n')){
   line=line.trim();if(!line||/^[#;]/.test(line))continue;
   let [key,...v]=line.split(/[ \t]+/);key=key.toLowerCase().replace(/^--/,'');
   if(['script-security','route-method','route-delay','client-cert-not-required','setenv','auth-user-pass','verb','auth-nocache'].includes(key))continue;
   if(['register-dns','windows-driver','ip-win32','dhcp-renew','dhcp-release'].includes(key)){notes.push('گزینهٔ وابسته به ویندوز کنار گذاشته شد.');continue}
   if(key==='ncp-ciphers')key='data-ciphers';
   if(!allowed.has(key)||/[\\\0\r\n]/.test(line))throw Error('دستور پشتیبانی نمی‌شود: '+key.slice(0,32));
   if(key==='dev'&&/^tun[0-9]+$/.test(v[0]))v[0]='tun';
   if(key==='dev'&&v[0]!=='tun')throw Error('فقط دستگاه tun پشتیبانی می‌شود.');
   if(key==='remote'){
    v[0]=v[0]?.replace(/^["']|["']$/g,'');
    if(/^\[[a-f\d:]+\]$/i.test(v[0]))v[0]=v[0].slice(1,-1);
    if(v[1]?.startsWith('#')||v[1]?.startsWith(';'))v.splice(1);
    if(!rem)rem=v
   }
   if(key==='proto')proto=v[0];
   if(key==='port'||key==='rport')port=+v[0];
   if(key==='cipher')cipher=v[0];
   lines.push([key,...v].join(' '));
 }
 if(!rem||!rem[0]||!/^[a-z0-9.:\[\]_-]+$/i.test(rem[0])||!(+(rem[1]||port)>0&&+(rem[1]||port)<65536))throw Error('آدرس یا پورت OpenVPN ناقص است.');
 let tcp=/^tcp/i.test(rem[2]&&!/^[#;]/.test(rem[2])?rem[2]:proto);
 if(tcp)lines=lines.filter(x=>!x.startsWith('explicit-exit-notify'));
 if(!lines.some(x=>x.startsWith('dev ')))lines.push('dev tun');
 if(!lines.includes('client'))lines.push('client');
 if(!lines.includes('remote-cert-tls server'))lines.push('remote-cert-tls server');
 if(cipher&&/^AES-(128|192|256)-CBC$/i.test(cipher)&&!lines.some(x=>x.startsWith('data-ciphers-fallback ')))lines.push('data-ciphers-fallback '+cipher);
 if(cipher&&/^AES-(128|192|256)-CBC$/i.test(cipher)&&!lines.some(x=>x.startsWith('data-ciphers ')))lines.push('data-ciphers AES-256-GCM:AES-128-GCM:'+cipher);
 lines.push('verb 3','auth-nocache');
 if(auth.length)pem['auth-user-pass']=auth[0];
 for(const [key,val] of Object.entries(pem))lines.push('<'+key+'>\n'+val+'\n</'+key+'>');
 return {type:'OpenVPN',host:rem[0].replace(/[\[\]]/g,''),port:+(rem[1]||port),tcp,raw:lines.join('\n')+'\n',notes};
}
// Accept channel handles and t.me links only. Never pass an arbitrary URI
// from an imported package to the operating system.
function telegramChannel(value){
 const m=typeof value==='string'&&value.trim().match(/^(?:(?:https?:\/\/)?t\.me\/|@)?([a-z][a-z0-9_]{3,31}|\+[a-z0-9_-]{8,128}|joinchat\/[a-z0-9_-]{8,128})\/?$/i);
 return m?'https://t.me/'+m[1]:''
}
async function readEnvelope(source){
 const data=source.trim().replace(/^amir:\/\/v1\//i,'').replace(/\s/g,'');
 if(!/^[a-zA-Z0-9_-]+$/.test(data)||data.length>5000000)throw Error('فایل یا لینک AmirWeb معتبر نیست.');
 const bytes=un64(data),body=bytes.slice(0,-64);
 if(bytes.length<114||b64(bytes)!==data||txt.decode(bytes.slice(0,4))!=='AWT1'||bytes[4]>1)throw Error('ساختار بسته معتبر نیست.');
 const k=await crypto.subtle.importKey('jwk',publisher,ecParams,false,['verify']);
 if(!await crypto.subtle.verify(sigParams,k,bytes.slice(-64),body))throw Error('امضا تأیید نشد. فایل را از کانال اصلی بگیرید.');
 return {body,locked:!!body[4]};
}
async function unpack({body},password,secret){
 const key=await contentKey(secret,password,body.slice(5,21));
 let plain;
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(21,33),additionalData:body.slice(0,33)},key,body.slice(33))}
 catch{throw Error(body[4]?'رمز بسته درست نیست.':'کلید این نسخه با بسته سازگار نیست.')}
 const bytes=pako.ungzip(new Uint8Array(plain));
 if(bytes.length>3200000)throw Error('بسته بیش از حد بزرگ است.');
 const list=JSON.parse(txt.decode(bytes));
 if(!Array.isArray(list)||!list.length||list.length>1000)throw Error('تعداد کانفیگ‌ها مجاز نیست.');
 return Promise.all(list.map(async({name,message,config,channel})=>{
  if(typeof name!=='string'||!name||name.length>90||typeof message!=='string'||message.length>800)throw Error('مشخصات کانفیگ معتبر نیست.');
  const {raw,type,host,port,tcp}=inspectConfig(config);
  const id=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',utf.encode(name+'\n'+raw))));
  return {id,name,message,raw,type,host,port,tcp,channel:telegramChannel(channel)};
 }));
}