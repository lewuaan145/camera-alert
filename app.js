"use strict";
const $=id=>document.getElementById(id);
let reg=null,active=null,issued=false;
let autoBusy=false;
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function note(text,error=false){$('notice').textContent=text;$('notice').hidden=false;$('notice').classList.toggle('bad',error);}
function b64(bytes){let str='';for(const b of bytes)str+=String.fromCharCode(b);return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function from64(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
function parse(code){const m=code.trim().match(/^CA1\.([A-Za-z0-9_-]{87})\.([A-Za-z0-9_-]{24})$/);if(!m)throw Error('Mã PC không đúng. Sao chép lại mã CA1 từ máy tính.');const k=from64(m[1]);if(k.length!==65||k[0]!==4)throw Error('Khóa PC không đúng.');return {public:m[1],nonce:m[2],key:k};}
function status(){
 const available=!!reg&&'PushManager' in window&&'Notification' in window;
 const allowed=available&&Notification.permission==='granted';
 $('dot').className='dot '+(active&&allowed?'good':available?'warn':'');
 $('status').textContent=active&&allowed?(getSaved('ca-connected')?'Đã kết nối PC':'Thông báo đã được bật'):active?'Chưa cấp quyền thông báo':available?'Chưa bật thông báo':'Chưa hỗ trợ Web Push';
 $('statusText').textContent=active&&allowed?'Đăng ký thông báo đang hoạt động. Kiểm tra bằng một cảnh báo thử từ PC.':active?'PC có thể đã lưu đăng ký; hãy kiểm tra quyền thông báo.':ios&&!standalone?'Cài vào màn hình chính, rồi mở app từ biểu tượng.':available?'Bấm Kết nối để nhận cảnh báo.':'Mở app bằng trình duyệt hỗ trợ Web Push qua HTTPS.';
 $('subscribe').disabled=!available||(ios&&!standalone);$('unsubscribe').disabled=!active;$('ios').hidden=!ios||standalone;renderAuto();
}
async function history(){try{const events=await getEvents();if(getSaved('ca-pending')&&events.some(e=>e.kind==='paired'&&e.pair_id===getSaved('ca-pending'))){save('ca-connected','1');forget('ca-pending');}const container=$('events');container.replaceChildren();if(!events.length){const p=document.createElement('p');p.className='empty';p.textContent='Chưa có thông báo.';container.append(p);}
for(const e of events){const row=document.createElement('div');row.className='event';const icon=document.createElement('div');icon.className='event-icon '+e.kind;icon.textContent=e.kind==='manual'||e.kind==='paired'?'✓':'!';const info=document.createElement('div'),b=document.createElement('b'),p=document.createElement('p'),t=document.createElement('time');b.textContent=e.title;p.textContent=e.body;t.textContent=new Date(e.received).toLocaleString('vi-VN');info.append(b,p,t);row.append(icon,info);container.append(row);}}catch{note('Không mở được lịch sử trên thiết bị.',true);}}
$('subscribe').onclick=async()=>{let parsed;try{parsed=parse($('code').value);}catch(e){note(e.message,true);return;}
 try{$('subscribe').disabled=true;if(!reg||!('Notification' in window))throw Error('App chưa hỗ trợ thông báo trên thiết bị này.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Chưa cấp quyền thông báo. Kiểm tra cài đặt trình duyệt/điện thoại.');
 active=await reg.pushManager.getSubscription();
 if(active){const old=active.options.applicationServerKey;if(!old||b64(new Uint8Array(old))!==parsed.public){if(!confirm('Đổi sang khóa PC khác? Đăng ký thông báo cũ sẽ bị tắt.'))return;await active.unsubscribe();active=null;}}
 if(!active)active=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:parsed.key});
 const data={public:parsed.public,nonce:parsed.nonce,name:$('name').value.trim()||'Điện thoại',subscription:active.toJSON()};const code='CAB1.'+b64(new TextEncoder().encode(JSON.stringify(data)));
 $('returnCode').value=code;const q=qrcode(0,'L');q.addData(code);q.make();$('qr').innerHTML=q.createSvgTag(4,12);$('returned').hidden=false;issued=true;note('Đã tạo mã. Nhập mã này trên PC, sau đó thử cảnh báo.');
 }catch(e){note(e.message||'Không đăng ký được thông báo.',true);}finally{status();}};
$('copyPC').onclick=async()=>{if(!$('code').value.trim()){note('Chưa có mã PC.',true);return;}try{await navigator.clipboard.writeText($('code').value);note('Đã sao chép mã PC.');}catch{$('code').select();note('Chọn Sao chép từ điện thoại.');}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('returnCode').value);note('Đã sao chép mã.');}catch{$('returnCode').select();note('Chọn Sao chép từ điện thoại.');}};
$('save').onclick=()=>{const url=URL.createObjectURL(new Blob([$('returnCode').value],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='Camera_Alert_Pair.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);};
$('done').onclick=()=>{$('returned').hidden=true;$('returnCode').value='';$('qr').replaceChildren();$('pair').hidden=true;note('Bấm Thử cảnh báo ngay trên PC để kiểm tra điện thoại.');};
$('showPair').onclick=()=>{$('pair').hidden=false;$('pair').open=true;$('code').focus();};
$('unsubscribe').onclick=async()=>{try{if(!confirm('Tắt đăng ký nhận cảnh báo từ PC?'))return;await active?.unsubscribe();active=null;issued=false;forget('ca-connected');forget('ca-pending');$('returned').hidden=true;$('returnCode').value='';$('qr').replaceChildren();$('pair').hidden=false;note('Đã tắt đăng ký trên thiết bị này. Xóa điện thoại khỏi danh sách PC nếu không dùng nữa.');}catch(e){note('Không tắt được đăng ký.',true);}finally{status();}};
$('clear').onclick=async()=>{if(confirm('Xóa lịch sử thông báo trên điện thoại này?')){await clearEvents();await history();}};
(async()=>{const code=new URLSearchParams(location.hash.slice(1)).get('pair');if(code){$('code').value=code;$('pair').hidden=false;$('pair').open=true;historyReplace();}await history();
 try{if(!isSecureContext||!('serviceWorker' in navigator))throw Error('Cần HTTPS và trình duyệt hỗ trợ Service Worker.');await navigator.serviceWorker.register('./sw.js',{scope:'./'});reg=await navigator.serviceWorker.ready;active=await reg.pushManager?.getSubscription();if(active&&!code)$('pair').hidden=true;navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='event')history().then(()=>status());});}catch(e){note('Chưa đăng ký được app. '+e.message,true);}finally{status();}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)history();});
})();
function historyReplace(){try{window.history.replaceState(null,'',location.pathname+location.search);}catch{}}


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
  if(c.version!==1||u.protocol!=='http:'||!privateIP(u.hostname)||u.port!=='8769'||u.pathname!=='/pair'||u.search||u.hash||u.username||u.password||! /^[A-Za-z0-9_-]{87}$/.test(c.public)||! /^[A-Za-z0-9_-]{350,500}$/.test(c.key))return null;
  return c;
 }catch{return null;}
}
const previousName=getSaved('ca-name');
const defaultName=(ios?'iPhone/iPad':/Android/i.test(navigator.userAgent)?'Android':'Thiết bị')+' '+Math.random().toString(16).slice(2,6).toUpperCase();
$('autoName').value=previousName||defaultName;save('ca-name',$('autoName').value);
$('autoName').onchange=()=>save('ca-name',$('autoName').value.trim()||defaultName);
function renderAuto(){
 const available=!!reg&&'PushManager' in window&&'Notification' in window;
 $('autoConnect').disabled=autoBusy||!available||(ios&&!standalone)||!lanConfig();
 $('autoConnect').textContent=autoBusy?'Đang kết nối…':active&&getSaved('ca-connected')?'Kết nối lại':'Kết nối';
 if(!lanConfig())$('autoText').textContent='App chưa có cấu hình Wi-Fi của PC. Hãy cập nhật lan-config.js trên GitHub.';
 else if(ios&&!standalone)$('autoText').textContent='Mở ứng dụng từ màn hình chính trước khi kết nối.';
 else if(active&&getSaved('ca-connected')&&Notification.permission==='granted')$('autoText').textContent='PC đã xác nhận kết nối. Không cần ghép lại khi đổi Wi-Fi hay dùng 4G/5G.';
 else $('autoText').textContent='Dùng cùng Wi-Fi với PC. Mở ghép nối trên PC, rồi bấm Kết nối.';
}
async function encryptedEnvelope(c,subscription,name){
 const te=new TextEncoder(), secret=crypto.getRandomValues(new Uint8Array(32)), iv=crypto.getRandomValues(new Uint8Array(12));
 const rsa=await crypto.subtle.importKey('spki',from64(c.key),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const aes=await crypto.subtle.importKey('raw',secret,{name:'AES-GCM'},false,['encrypt']);
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 const msg={v:1,public:c.public,id,issued:Date.now(),name,subscription};
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},rsa,secret);
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode('CameraAlert-LAN-v1')},aes,te.encode(JSON.stringify(msg)));
 const env={v:1,k:b64(new Uint8Array(wrapped)),iv:b64(iv),ct:b64(new Uint8Array(ct))};
 return {encoded:b64(te.encode(JSON.stringify(env))),id};
}
$('autoConnect').onclick=async()=>{
 if(autoBusy)return;
 autoBusy=true;status();$('lanSend').hidden=true;
 try{
  const c=lanConfig();if(!reg||!c)throw Error('App chưa có cấu hình mạng của PC.');
  // Ask directly on the user's tap, before any other asynchronous browser operation.
  const perm=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(perm!=='granted')throw Error('Bạn chưa cho phép thông báo. Kiểm tra Cài đặt thông báo.');
  const newKey=from64(c.public);
  if(newKey.length!==65||newKey[0]!==4)throw Error('Khóa PC không hợp lệ.');
  active=await reg.pushManager.getSubscription();
  if(active){
    const old=active.options.applicationServerKey;
    if(!old||b64(new Uint8Array(old))!==c.public){
      if(!confirm('Đổi PC nhận thông báo? Đăng ký cũ sẽ bị thay thế.'))return;
      await active.unsubscribe();active=null;forget('ca-connected');forget('ca-pending');
    }
  }
  if(!active)active=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:newKey});
  const name=$('autoName').value.trim()||defaultName;save('ca-name',name);
  const envelope=await encryptedEnvelope(c,active.toJSON(),name), encrypted=envelope.encoded;
  if(encrypted.length>16000)throw Error('Đăng ký quá lớn.');
  save('ca-pending',envelope.id);const url=c.url+'#'+encrypted;
  $('lanSend').href=url;$('lanSend').hidden=false;
  note('Đang gửi đăng ký đã mã hóa tới PC. Nếu trang PC chưa tự mở, bấm Gửi sang PC.');
  // Top-level navigation avoids a mixed-content cross-origin fetch from HTTPS.
  // If a browser declines asynchronous navigation, the visible link is the fallback.
  location.assign(url);
 }catch(e){note(e.message||'Chưa kết nối được. Kiểm tra Wi-Fi và cấu hình PC.',true);}
 finally{autoBusy=false;status();}
};
