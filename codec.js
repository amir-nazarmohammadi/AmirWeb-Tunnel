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
function inspectConfig(raw){
 if(!raw||utf.encode(raw).length>262144||raw.includes('\0'))throw Error('محتوا خالی، خیلی بزرگ یا نامعتبر است.');
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(/^\s*\[Interface\]\s*$/im.test(raw)){
   if(!/^\s*PrivateKey\s*=\s*[A-Za-z0-9+/]{43}=/im.test(raw)||!/^\s*PublicKey\s*=\s*[A-Za-z0-9+/]{43}=/im.test(raw)||!/^\s*\[Peer\]/im.test(raw)||!/^\s*AllowedIPs\s*=/im.test(raw)||!/^\s*Address\s*=/im.test(raw))throw Error('آدرس، کلید یا مسیر WireGuard ناقص است.');
   if(/^\s*(?:PreUp|PostUp|PreDown|PostDown|IncludedApplications|ExcludedApplications)\s*=/im.test(raw))throw Error('اجرای دستور یا تغییر فهرست برنامه‌ها در فایل مجاز نیست.');
   const end=raw.match(/^\s*Endpoint\s*=\s*(\[[\da-f:]+\]|[\w.-]+):(\d+)/im);
   if(!end||+end[2]>65535||!+end[2])throw Error('آدرس سرور WireGuard نامعتبر است.');
   return {type:'WireGuard',raw,host:end[1].replace(/[\[\]]/g,''),port:+end[2],tcp:false,notes:[]};
 }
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
 const allowed=new Set(('client tls-client dev proto remote remote-random remote-random-hostname port rport nobind resolv-retry cipher data-ciphers data-ciphers-fallback auth verb mute-replay-warnings remote-cert-tls persist-key persist-tun key-direction reneg-sec connect-retry-max connect-retry connect-timeout inactive ping ping-restart ping-exit mssfix tun-mtu sndbuf rcvbuf push-peer-info explicit-exit-notify compress comp-lzo route route-ipv6 redirect-gateway redirect-private dhcp-option auth-nocache tls-version-min tls-version-max tls-cipher tls-ciphersuites verify-x509-name peer-fingerprint float pull fast-io keepalive fragment tun-mtu-extra topology allow-compression replay-window tcp-nodelay setenv-safe server-poll-timeout auth-retry tls-timeout').split(' '));
 let lines=[],rem=null,proto='udp',port=1194,cipher='';
 for(let line of raw.split('\n')){
   line=line.trim();if(!line||/^[#;]/.test(line))continue;
   let [key,...v]=line.split(/[ \t]+/);key=key.toLowerCase().replace(/^--/,'');
   if(['script-security','route-method','route-delay','client-cert-not-required','setenv','auth-user-pass','verb','auth-nocache'].includes(key))continue;
   if(key==='ncp-ciphers')key='data-ciphers';
   if(!allowed.has(key)||/[\\\0\r\n]/.test(line))throw Error('دستور پشتیبانی نمی‌شود: '+key.slice(0,32));
   if(key==='dev'&&v[0]!=='tun')throw Error('فقط دستگاه tun پشتیبانی می‌شود.');
   if(key==='remote'&&!rem)rem=v;
   if(key==='proto')proto=v[0];
   if(key==='port'||key==='rport')port=+v[0];
   if(key==='cipher')cipher=v[0];
   lines.push([key,...v].join(' '));
 }
 if(!rem||!rem[0]||!/^[a-z0-9.:\[\]_-]+$/i.test(rem[0])||!(+(rem[1]||port)>0&&+(rem[1]||port)<65536))throw Error('آدرس یا پورت OpenVPN ناقص است.');
 let tcp=/^tcp/i.test(rem[2]||proto);
 if(tcp)lines=lines.filter(x=>!x.startsWith('explicit-exit-notify'));
 if(!lines.some(x=>x.startsWith('dev ')))lines.push('dev tun');
 if(!lines.includes('client'))lines.push('client');
 if(!lines.includes('remote-cert-tls server'))lines.push('remote-cert-tls server');
 if(cipher&&/^AES-(128|192|256)-CBC$/i.test(cipher)&&!lines.some(x=>x.startsWith('data-ciphers ')))lines.push('data-ciphers AES-256-GCM:AES-128-GCM:'+cipher,'data-ciphers-fallback '+cipher);
 lines.push('verb 3','auth-nocache');
 if(auth.length)pem['auth-user-pass']=auth[0];
 for(const [key,val] of Object.entries(pem))lines.push('<'+key+'>\n'+val+'\n</'+key+'>');
 return {type:'OpenVPN',host:rem[0].replace(/[\[\]]/g,''),port:+(rem[1]||port),tcp,raw:lines.join('\n')+'\n',notes};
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
 if(!Array.isArray(list)||!list.length||list.length>100)throw Error('تعداد کانفیگ‌ها مجاز نیست.');
 return Promise.all(list.map(async({name,message,config})=>{
  if(!name||name.length>90||typeof message!=='string'||message.length>800)throw Error('مشخصات کانفیگ معتبر نیست.');
  const {raw,type,host,port,tcp}=inspectConfig(config);
  const id=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',utf.encode(name+'\n'+raw))));
  return {id,name,message,raw,type,host,port,tcp};
 }));
}