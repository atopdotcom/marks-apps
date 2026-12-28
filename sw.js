'use strict';
importScripts('./release.js');
const V=MARKS_APPS_VERSION,scope=self.registration.scope;
const prefix='marks-shell:'+scope+':',control=prefix+'control',bundle=prefix+'bundle:';
const url=p=>new URL(p,scope).href, pointer=url('__selected');
async function selected(){
 const r=await (await caches.open(control)).match(pointer);
 const v=r?await r.text():V;
 return await caches.has(bundle+v)?v:V;
}
async function select(v){
 if(!/^\d{8}-\d{4}$/.test(v)||!await caches.has(bundle+v))return false;
 await (await caches.open(control)).put(pointer,new Response(v));return true;
}
async function versions(){
 return (await caches.keys()).filter(k=>k.startsWith(bundle)).map(k=>k.slice(bundle.length)).sort().reverse();
}
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await fetch(url('bundle.json'),{cache:'no-store'});
 if(!r.ok)throw Error('Missing bundle manifest');
 const manifest=await r.json();
 if(manifest.version!==V||!manifest.files||!Object.keys(manifest.files).length)throw Error('Invalid bundle');
 const cache=await caches.open(bundle+V);
 try{
  for(const [file,hash] of Object.entries(manifest.files)){
   if(!/^[a-z0-9.-]+$/.test(file)||!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid asset');
   const response=await fetch(url(file),{cache:'no-store'});
   if(!response.ok||hex(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer()))!==hash)throw Error('Asset mismatch');
   await cache.put(url(file),response);
  }
 }catch(err){await caches.delete(bundle+V);throw err}
 // Wait for the shell to confirm that all open modules are safe to reload.
 // The old launcher has no embedded editors. Allow its first migration.
 if((await caches.keys()).some(k=>k.startsWith('marks-apps-bundle-')))await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await select(V);
 const all=await versions();
 for(const v of all.slice(6))if(v!==V)await caches.delete(bundle+v);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||!u.href.startsWith(scope))return;
 const rel=u.pathname.slice(new URL(scope).pathname.length);
 if(u.search||!['','index.html','style.css','release.js','core.js','app.js','manifest.webmanifest','icon.png','icon-192.png','icon.svg'].includes(rel))return;
 e.respondWith((async()=>{
  const c=await caches.open(bundle+await selected());
  return await c.match(url(rel||'index.html'))||fetch(e.request);
 })());
});
self.addEventListener('message',e=>{
 const reply=x=>e.ports[0]?.postMessage(x);
 e.waitUntil((async()=>{
  if(e.data?.type==='STATUS')reply({version:V,selected:await selected(),versions:await versions()});
  if(e.data?.type==='ACTIVATE'){const ok=await select(V);reply({ok});if(ok)await self.skipWaiting()}
  if(e.data?.type==='ROLLBACK'){
   const current=await selected(),old=(await versions()).find(v=>v<current);
   reply({ok:!!old&&await select(old)});
  }
 })());
});
