/* Small shared IndexedDB helper usable in both the window and service worker. */
const DB='camera-alert-events-v1';
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('events',{keyPath:'id'});};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function transaction(mode,fn){const db=await openDB();return new Promise((res,rej)=>{const t=db.transaction('events',mode),s=t.objectStore('events');let result;try{result=fn(s);}catch(e){db.close();rej(e);return;}t.oncomplete=()=>{db.close();res(result?.result);};t.onerror=t.onabort=()=>{db.close();rej(t.error);};});}
async function getEvents(){return (await transaction('readonly',s=>s.getAll())).sort((a,b)=>b.received-a.received);}
async function storeEvent(e){const db=await openDB();return new Promise((res,rej)=>{const t=db.transaction('events','readwrite'),s=t.objectStore('events');let duplicate=false;const r=s.get(e.id);r.onsuccess=()=>{duplicate=!!r.result;if(duplicate)return;s.put(e);const a=s.getAll();a.onsuccess=()=>{const old=a.result.sort((a,b)=>b.received-a.received).slice(100);for(const x of old)s.delete(x.id);};};t.oncomplete=()=>{db.close();res(!duplicate);};t.onerror=t.onabort=()=>{db.close();rej(t.error);};});}
async function clearEvents(){await transaction('readwrite',s=>s.clear());}
