'use strict';
const C=LauncherCore, $=id=>document.getElementById(id);
const version=C.valid(globalThis.MARKS_APPS_VERSION);
const state=new Map(), opened=new Map();
let busy=false, registration=null, installEvent=null, lastSelf=null;
const ownScope=new URL('./',location.href);
const own={id:'launcher',url:ownScope.href,source:'release.js'};
function workerMessage(worker,type,timeout=2500){
 return new Promise(resolve=>{
  if(!worker)return resolve(null);
  const ch=new MessageChannel(); const timer=setTimeout(()=>{ch.port1.close();resolve(null)},timeout);
  ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};
  try{worker.postMessage({type},[ch.port2])}catch{clearTimeout(timer);ch.port1.close();resolve(null)}
 });
}
async function published(app){
 try{
  const url=new URL(app.source,app.url);url.searchParams.set('launcher-check',Date.now());
  const ctl=new AbortController(); const timer=setTimeout(()=>ctl.abort(),8000); let r; try{r=await fetch(url,{cache:'no-store',signal:ctl.signal})}finally{clearTimeout(timer)}
  if(!r.ok) return null;return C.parse(app.id,await r.text());
 }catch{return null}
}
async function offline(app){
 try{
  if(!('serviceWorker' in navigator)||new URL(app.url).origin!==location.origin)return null;
  const r=await navigator.serviceWorker.getRegistration(app.url);
  if(!r||r.scope!==app.url||!r.active)return null;
  return app.id==='balda'?C.baldaWorker(r.active.scriptURL):C.valid((await workerMessage(r.active,'GET_RELEASE'))?.version);
 }catch{return null}
}
function running(app){
 try{
  const w=opened.get(app.id);if(!w||w.closed||!w.location.href.startsWith(app.url))return null;
  return app.id==='balda'?C.valid(w.document.querySelector('meta[name="balda-version"]')?.content):C.valid(w.MANUSCRIPT_VERSION);
 }catch{return null}
}
function setPill(el,value){
 el.textContent=value;el.className='pill '+(value==='Up to date'?'good':value==='Update available'?'warn':'neutral');
}
function reminderStatus(){
 try{const data=JSON.parse(localStorage.getItem('card-editor-v2')||'null');if(!data||data.version!==2||!globalThis.CardModel)return 'Reminders: not observed';const count=CardModel.active(data).length;return count?count+' due reminder'+(count===1?'':'s'):'No due reminders'}catch{return 'Reminders: not observed'}
}
function renderApp(app){
 const s=state.get(app.id)||{}, actual=running(app);
 if(app.id==='cards')$('reminder-status').textContent=reminderStatus();
 $('run-'+app.id).textContent=actual||'Not observed';
 $('off-'+app.id).textContent=s.offline||'Not observed';
 $('pub-'+app.id).textContent=s.latest||'Not verified';
 let label=C.status(actual,s.latest);
 if(!actual&&s.offline&&s.latest)label=s.offline<s.latest?'Update available':s.offline===s.latest?'Offline build current':'Offline build newer';
 setPill($('status-'+app.id),label);
 $('open-'+app.id).textContent=label==='Update available'?'Open to update':'Open app';
 $('note-'+app.id).textContent=(actual?'Running version observed. ':s.offline?'Comparing offline build only. ':'Local version not observable. ')+app.note;
}
function build(){
 for(const app of C.apps){
  const card=document.createElement('article');card.className='app';
  card.innerHTML='<div class="app-top"><div class="glyph" aria-hidden="true">'+(app.id==='balda'?'Б':'▤')+'</div><h2>'+app.name+'</h2><span id="status-'+app.id+'" class="pill neutral">Checking…</span></div><div class="versions"><div><span>Running version</span><strong id="run-'+app.id+'">Not observed</strong></div><div><span>Offline version</span><strong id="off-'+app.id+'">Not observed</strong></div><div><span>Published version</span><strong id="pub-'+app.id+'">Not verified</strong></div></div><div class="actions"><button id="open-'+app.id+'">Open app</button></div><p class="note" id="note-'+app.id+'"></p>';
  if(app.id==='cards'){const badge=document.createElement('p');badge.id='reminder-status';badge.className='note';badge.setAttribute('role','status');badge.textContent='Reminders: not observed';card.append(badge)}
  $('apps').append(card);
  $('open-'+app.id).addEventListener('click',()=>{
   const s=state.get(app.id)||{}, local=running(app)||s.offline;
   if(app.id==='balda'&&(!local||!s.latest||local!==s.latest)&&!confirm('Balda may automatically activate its published update when opened. Continue?'))return;
   if(app.id==='cards'&&local&&s.latest&&local<s.latest&&!confirm('Open Card Editor to review and apply the update inside the app?'))return;
   const w=window.open(app.url,'marks-'+app.id);
   if(w)opened.set(app.id,w);else $('note-'+app.id).textContent='Your browser blocked the app window. Allow pop-ups for this site.';
  });
 }
}
async function selfCheck(){
 const latest=await published(own);
 let info=null,waiting=null;
 if(registration){
  try{await registration.update()}catch{}
  info=await workerMessage(registration.active,'STATUS');
  waiting=await workerMessage(registration.waiting,'STATUS');
 }
 const selected=C.valid(info?.selected);
 lastSelf={latest,info,waiting};
 $('self-version').textContent='Running version '+(version||'unknown');
 $('self-published').textContent=latest||'Not verified';
 $('self-offline').textContent=selected||'Not observed';
 setPill($('self-status'),C.status(version,latest));
 const ready=latest&&latest!==version&&(waiting?.build===latest||info?.build===latest);
 $('self-update').hidden=!(ready||(!registration&&latest&&latest!==version));
 $('rollback').hidden=!(info?.previous);
 $('self-note').textContent=registration?(ready?'Update ready. Your approval is required.':latest&&latest!==version?'Waiting for the new offline bundle.':'Launcher updates are independent of app data and versions.'):'Offline installation not available yet. Browser refresh may load a new version.';
}
async function check(){
 if(busy)return;busy=true;$('check').disabled=true;
 $('connection').textContent='Checking published versions…';
 try{
  await Promise.all([...C.apps.map(async app=>{const [latest,local]=await Promise.all([published(app),offline(app)]);state.set(app.id,{latest,offline:local});renderApp(app)}),selfCheck()]);
  $('connection').textContent=navigator.onLine?'Network available':'Offline';
  $('last').textContent='Checked '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
 }finally{busy=false;$('check').disabled=false}
}
let requested=false;
$('self-update').onclick=async()=>{
 if(!confirm('Apply the published Launcher update?'))return;
 if(!registration){location.reload();return}
 const latest=lastSelf?.latest,w=registration.waiting;
 if(w&&(await workerMessage(w,'STATUS'))?.build===latest){
  requested=true;await workerMessage(w,'ACTIVATE');setTimeout(()=>{if(requested){requested=false;$('self-note').textContent='Update not confirmed. Check again.'}},10000);
 }else if((await workerMessage(registration.active,'STATUS'))?.build===latest){
  if((await workerMessage(registration.active,'USE_CURRENT'))?.ok)location.reload();
 }else await check();
};
$('rollback').onclick=async()=>{
 if(confirm('Restore the previous cached Launcher version? Other applications are not changed.')){
  const result=await workerMessage(registration?.active,'ROLLBACK');
  if(result?.ok)location.reload();else $('self-note').textContent='Previous build is not available.';
 }
};
$('check').onclick=check;
window.addEventListener('focus',check);window.addEventListener('online',check);window.addEventListener('offline',check);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
setInterval(()=>{if(!document.hidden)check()},60000);setInterval(()=>C.apps.forEach(renderApp),1500);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});
$('install').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('install').hidden=true}};
async function init(){
 build();
 if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(requested){requested=false;location.reload()}else check()});
  try{registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});registration.addEventListener('updatefound',()=>{const w=registration.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')setTimeout(check,500)})})}catch{}
 }
 await check();
}
init();

