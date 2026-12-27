'use strict';
importScripts('./release.js');
const V=MARKS_APPS_VERSION, PREFIX='marks-apps-bundle-', NAME=PREFIX+V, CONTROL='marks-apps-control', scope=self.registration.scope;
const files=['index.html','style.css','release.js','core.js','app.js','manifest.webmanifest','icon.svg','icon.png','icon-192.png'];
const url=p=>new URL(p,scope).href;
const pointer=url('__selected');
async function selected(){const c=await caches.open(CONTROL);const r=await c.match(pointer);const v=r?await r.text():V;return (await caches.has(PREFIX+v))?v:V}
async function setSelected(v){if(!(await caches.has(PREFIX+v)))return false;const c=await caches.open(CONTROL);await c.put(pointer,new Response(v));return true}
async function prior(v){return (await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k.slice(PREFIX.length)<v).map(k=>k.slice(PREFIX.length)).sort().at(-1)||null}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(NAME);
 try{
  const results=await Promise.all(files.map(async f=>{const r=await fetch(new Request(url(f),{cache:'reload'}));if(!r.ok)throw Error(f);return [f,r]}));
  const release=await results.find(([f])=>f==='release.js')[1].clone().text();
  if(!release.includes("'"+V+"'"))throw Error('Release mismatch');
  await Promise.all(results.map(([f,r])=>cache.put(url(f),r)));
 }catch(e){await caches.delete(NAME);throw e}
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const old=await selected();
 // A naturally activated worker keeps the previously selected bundle until approval.
 await setSelected(old);
 // Retain five previously cached bundles and the current build; never touch other apps' caches.
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)).sort().reverse();
 for(const key of keys.slice(6))if(key!==PREFIX+old)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 const modelURL=new URL('../manuscript-cards/model.js',scope).href;
 if(u.href===modelURL){e.respondWith(fetch(e.request).catch(async()=>{const keys=(await caches.keys()).filter(k=>k.startsWith('manuscript-cards-release-')).sort().reverse();for(const k of keys){const r=await (await caches.open(k)).match(modelURL);if(r)return r}return Response.error()}));return}
 if(!u.href.startsWith(scope))return;
 if(u.searchParams.has('launcher-check')){e.respondWith(fetch(e.request));return}
 const rel=u.pathname.slice(new URL(scope).pathname.length);
 const f=e.request.mode==='navigate'&&(rel===''||rel==='index.html')?'index.html':rel;
 if(!files.includes(f))return;
 e.respondWith((async()=>{const cache=await caches.open(PREFIX+await selected());return await cache.match(url(f))||fetch(e.request)})());
});
self.addEventListener('message',e=>{
 const reply=data=>e.ports[0]?.postMessage(data);
 e.waitUntil((async()=>{
  const type=e.data?.type;
  if(type==='STATUS'){const s=await selected();reply({build:V,selected:s,previous:await prior(s)})}
  if(type==='ACTIVATE'){const ok=await setSelected(V);reply({ok});if(ok)await self.skipWaiting()}
  if(type==='USE_CURRENT')reply({ok:await setSelected(V)});
  if(type==='ROLLBACK'){const p=await prior(await selected());reply({ok:!!p&&await setSelected(p)})}
 })());
});

