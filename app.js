"use strict";
const $=id=>document.getElementById(id);
let reg=null,active=null,issued=false;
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
 $('status').textContent=active&&allowed?'Thông báo đã được bật':available?'Chưa bật thông báo':'Chưa hỗ trợ Web Push';
 $('statusText').textContent=active&&allowed?'Đăng ký trình duyệt đang hoạt động. Hãy thử nhận tin từ PC.':ios&&!standalone?'Cài vào màn hình chính, rồi mở app từ biểu tượng.':available?'Ghép nối PC để nhận cảnh báo.':'Mở app bằng trình duyệt hỗ trợ Web Push qua HTTPS.';
 $('subscribe').disabled=!available||(ios&&!standalone);$('unsubscribe').disabled=!active;$('ios').hidden=!ios||standalone;
}
async function history(){try{const events=await getEvents();const container=$('events');container.replaceChildren();if(!events.length){const p=document.createElement('p');p.className='empty';p.textContent='Chưa có thông báo.';container.append(p);}
for(const e of events){const row=document.createElement('div');row.className='event';const icon=document.createElement('div');icon.className='event-icon '+e.kind;icon.textContent=e.kind==='manual'?'✓':'!';const info=document.createElement('div'),b=document.createElement('b'),p=document.createElement('p'),t=document.createElement('time');b.textContent=e.title;p.textContent=e.body;t.textContent=new Date(e.received).toLocaleString('vi-VN');info.append(b,p,t);row.append(icon,info);container.append(row);}}catch{note('Không mở được lịch sử trên thiết bị.',true);}}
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
$('showPair').onclick=()=>{$('pair').hidden=false;$('code').focus();};
$('unsubscribe').onclick=async()=>{try{if(!confirm('Tắt đăng ký nhận cảnh báo từ PC?'))return;await active?.unsubscribe();active=null;issued=false;$('returned').hidden=true;$('returnCode').value='';$('qr').replaceChildren();$('pair').hidden=false;note('Đã tắt đăng ký trên thiết bị này. Xóa điện thoại khỏi danh sách PC nếu không dùng nữa.');}catch(e){note('Không tắt được đăng ký.',true);}finally{status();}};
$('clear').onclick=async()=>{if(confirm('Xóa lịch sử thông báo trên điện thoại này?')){await clearEvents();await history();}};
(async()=>{const code=new URLSearchParams(location.hash.slice(1)).get('pair');if(code){$('code').value=code;historyReplace();}await history();
 try{if(!isSecureContext||!('serviceWorker' in navigator))throw Error('Cần HTTPS và trình duyệt hỗ trợ Service Worker.');await navigator.serviceWorker.register('./sw.js',{scope:'./'});reg=await navigator.serviceWorker.ready;active=await reg.pushManager?.getSubscription();if(active&&!code)$('pair').hidden=true;navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='event')history();});}catch(e){note('Chưa đăng ký được app. '+e.message,true);}finally{status();}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)history();});
})();
function historyReplace(){try{window.history.replaceState(null,'',location.pathname+location.search);}catch{}}
