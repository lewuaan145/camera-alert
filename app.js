"use strict";
const $=id=>document.getElementById(id);
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function b64(bytes){let str='';for(const b of bytes)str+=String.fromCharCode(b);return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function from64(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
function keyMatches(c,sub=active){
 if(!sub)return false;
 if(!c)return true; // Previous manual pairing can work without LAN configuration.
 const old=sub.options?.applicationServerKey;
 return !!old&&b64(new Uint8Array(old))===c.public;
}
function getSaved(k){try{return localStorage.getItem(k)}catch{return null}}
function save(k,v){try{localStorage.setItem(k,v)}catch{}}
function forget(k){try{localStorage.removeItem(k)}catch{}}
function privateIP(host){
 const p=host.split('.').map(Number);return /^\d{1,3}(\.\d{1,3}){3}$/.test(host)&&p.every(x=>x>=0&&x<=255)&&
 (p[0]===10||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168));
}
function lanConfig(){
 try{
  const c=window.CAMERA_LAN_CONFIG,u=new URL(c.url);
  const localName=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local\.?$/.test(u.hostname);
  if(![1,2].includes(c.version)||u.protocol!=='http:'||!(privateIP(u.hostname)||(c.version===2&&localName))||u.port!=='8769'||u.pathname!=='/pair'||u.search||u.hash||u.username||u.password||! /^[A-Za-z0-9_-]{87}$/.test(c.public)||! /^[A-Za-z0-9_-]{350,500}$/.test(c.key))return null;
  return c;
 }catch{return null;}
}
async function encryptedEnvelope(c,subscription,name,purpose='pair'){
 const te=new TextEncoder(), secret=crypto.getRandomValues(new Uint8Array(32)), iv=crypto.getRandomValues(new Uint8Array(12));
 const rsa=await crypto.subtle.importKey('spki',from64(c.key),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const aes=await crypto.subtle.importKey('raw',secret,{name:'AES-GCM'},false,['encrypt']);
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 const msg={v:1,purpose,public:c.public,id,issued:Date.now(),name,subscription};
 if(purpose==='live'){
   let viewer=getSaved('ca-viewer-v1');
   if(!viewer){
    viewer=b64(crypto.getRandomValues(new Uint8Array(32)));
    save('ca-viewer-v1',viewer);
    if(getSaved('ca-viewer-v1')!==viewer)throw Error('storage');
   }
   msg.viewer=viewer;
 }
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},rsa,secret);
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode('CameraAlert-LAN-v1')},aes,te.encode(JSON.stringify(msg)));
 const env={v:1,k:b64(new Uint8Array(wrapped)),iv:b64(iv),ct:b64(new Uint8Array(ct))};
 return {encoded:b64(te.encode(JSON.stringify(env))),id};
}
let reg=null,active=null,busy=false,version=0;
const action=$('action');
function draw(label,button,info='',disabled=false){
 $('live').hidden=!(label==='Đã kết nối' && lanConfig() && keyMatches(lanConfig()));
 $('state').textContent=label;
 action.textContent=button;
 action.disabled=busy||disabled;
 document.body.classList.toggle('on',button==='Ngắt kết nối');
 $('note').textContent=info;
}
function clearPair(){
 for(const name of ['ca-connected','ca-needs-pair','ca-pending','ca-sent'])forget(name);
}
function pending(){return getSaved('ca-pending')}
function registered(){
 return active && !pending() && !getSaved('ca-needs-pair') && Notification.permission==='granted';
}
async function sync(info=''){
 if(!reg)return;
 if(busy)return;
 const n=++version;
 try{
  const sub=await reg.pushManager.getSubscription();
  if(n!==version)return;
  active=sub;
  if(active&&pending()){
   const id=pending(), events=await getEvents().catch(()=>[]);
   if(n!==version)return;
   if(events.some(e=>e.kind==='paired'&&e.pair_id===id)){
    clearPair();save('ca-connected','1');
   }
  }
  if(!active)clearPair();
  if(registered()){
   draw('Đã kết nối','Ngắt kết nối',info||(!keyMatches(lanConfig())?'Cấu hình PC đã đổi. Ngắt kết nối trước khi đổi PC.':''));
  }else if(Notification.permission==='denied'){
   draw('Chưa kết nối','Kết nối','Hãy cho phép thông báo trong cài đặt điện thoại.',true);
  }else if(!lanConfig()){
   draw('Chưa kết nối','Kết nối','Thiếu cấu hình PC. Kiểm tra lan-config.js trên GitHub.',true);
  }else if(active&&pending()&&!info){
   const left=12000-(Date.now()-Number(getSaved('ca-sent')));
   if(left>0&&left<=12000){
    draw('Đang kết nối…','Ngắt kết nối','');
    setTimeout(()=>{if(version===n)void sync()},left+30);
   }else draw('Chưa có xác nhận','Kết nối','Kiểm tra PC và Wi-Fi rồi thử lại.');
  }else draw('Chưa kết nối','Kết nối',info);
 }catch{if(version===n)draw('Chưa kiểm tra được','Kết nối','Mở lại ứng dụng để kiểm tra đăng ký.',true)}
}
async function unsubscribe(){
 if(!active)return;
 await active.unsubscribe();
 if(await reg.pushManager.getSubscription())throw Error('Chưa ngắt được. Hãy thử lại.');
 active=null;clearPair();
}
function navigate(url){location.assign(url)}
action.onclick=async()=>{
 if(busy||action.disabled||!reg)return;
 const disconnect=action.textContent==='Ngắt kết nối';
 $('live').hidden=true;busy=true;++version;action.disabled=true;
 $('state').textContent=disconnect?'Đang ngắt…':'Đang kết nối…';
 $('note').textContent='';
 let error='';
 try{
  if(disconnect){await unsubscribe();return}
  const c=lanConfig();
  if(!c)throw Error('Không tìm thấy cấu hình PC.');
  const perm=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(perm!=='granted')throw Error('Cần cho phép thông báo để kết nối.');
  active=await reg.pushManager.getSubscription();
  if(active&&!keyMatches(c))await unsubscribe();
  save('ca-needs-pair','1');
  if(!getSaved('ca-needs-pair'))throw Error('Hãy cho phép lưu dữ liệu ứng dụng.');
  if(!active)active=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:from64(c.public)});
  const name=getSaved('ca-name')||((ios?'iPhone':/Android/i.test(navigator.userAgent)?'Android':'Thiết bị')+' '+Math.random().toString(16).slice(2,6).toUpperCase());
  save('ca-name',name);
  const env=await encryptedEnvelope(c,active.toJSON(),name);
  if(env.encoded.length>16000)throw Error('Đăng ký quá lớn.');
  forget('ca-connected');save('ca-pending',env.id);save('ca-sent',String(Date.now()));
  navigate(c.url+'#'+env.encoded);
 }catch(e){error=e.message||'Kiểm tra mạng và thử lại.'}
 finally{busy=false;await sync(error)}
};
async function init(){
 if(ios&&!standalone){draw('Chưa cài ứng dụng','Kết nối','Trong Safari, chọn Chia sẻ → Thêm vào Màn hình chính, rồi mở từ biểu tượng Camera Alert.',true);return}
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
  draw('Chưa hỗ trợ','Kết nối','Hãy mở bằng trình duyệt hỗ trợ thông báo.',true);return
 }
 try{
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='event')void sync()});
  await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  reg=await navigator.serviceWorker.ready;
  await sync();
 }catch{draw('Chưa kết nối','Kết nối','Kiểm tra Internet và mở lại ứng dụng.',true)}
}
window.addEventListener('pageshow',()=>void sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync()});
void init();
$('live').onclick=async()=>{
 if(busy||!registered())return;
 const c=lanConfig();
 if(!c||!keyMatches(c))return;
 busy=true;action.disabled=true;$('live').disabled=true;
 try{
  const env=await encryptedEnvelope(c,active.toJSON(),'Camera Alert','live');
  const url=new URL('/live',c.url);
  url.hash=env.encoded;
  navigate(url.href);
 }catch{$('note').textContent='Không mở được. Kiểm tra Wi-Fi và PC.'}
 finally{busy=false;action.disabled=false;$('live').disabled=false}
};
