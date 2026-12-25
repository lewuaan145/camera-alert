importScripts('./db.js');
const CACHE='camera-alert-v35-one-button-1';
const ASSETS=['./','./index.html','./style.css?v=35','./app.js?v=35','./db.js','./lan-config.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('camera-alert-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin||!event.request.url.startsWith(self.registration.scope))return;event.respondWith(fetch(event.request).catch(async()=>await caches.match(event.request)|| (event.request.mode==='navigate'?await caches.match('./'):Response.error())));});
self.addEventListener('push',event=>event.waitUntil((async()=>{let x={};try{x=event.data?.json()||{}}catch{}
 const entry={id:typeof x.id==='string'&&/^[a-f0-9]{24}$/.test(x.id)?x.id:crypto.randomUUID(),title:x.kind==='manual'?'Camera Alert · Thử thông báo':x.kind==='paired'?'Camera Alert · Đã kết nối':'Camera Alert · Có người',body:typeof x.body==='string'?x.body.slice(0,180):'Có cảnh báo mới từ máy tính.',kind:x.kind==='manual'?'manual':x.kind==='paired'?'paired':'detected',pair_id:typeof x.pair_id==='string'&&/^[a-f0-9]{32}$/.test(x.pair_id)?x.pair_id:null,time:typeof x.time==='string'?x.time:null,received:Date.now()};
 let fresh=true;try{fresh=await storeEvent(entry)}catch{}
 if(fresh){try{await self.registration.showNotification(entry.title,{body:entry.body,icon:'./icon-192.png',badge:'./icon-192.png',tag:entry.id,data:{id:entry.id},timestamp:entry.received});}catch{/* Permission may have been revoked; still update open history. */}}
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients)c.postMessage({type:'event',pair:entry.pair_id});
})()));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients)if(c.url.startsWith(self.registration.scope)){await c.focus();return;}await self.clients.openWindow(self.registration.scope);})());});
