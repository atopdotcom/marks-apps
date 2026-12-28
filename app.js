'use strict';
const C=MarksCore,$=id=>document.getElementById(id),frames=new Map(),observed=new Map(),pending=new Map();
let page='home',sequence=0,workerRegistration=null,activateRequested=false,shellInfo=null,shellFailure=false;
const color={normal:'green',pending:'amber',busy:'amber',error:'red',conflict:'red',unknown:'gray'};
function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
function addEventRow(entry){
 const list=$('events');list.prepend(element('li',new Date(entry.time).toLocaleString()+' · '+entry.device+' · '+entry.id+' · '+entry.message));
 while(list.children.length>100)list.lastChild.remove();
}
let historyEntries=[];
try{
 const saved=JSON.parse(sessionStorage.getItem('marks-activity-v1')||'[]');
 if(Array.isArray(saved))historyEntries=saved.filter(e=>e&&typeof e.time==='string'&&typeof e.id==='string'&&typeof e.message==='string'&&typeof e.device==='string').slice(-100);
}catch{}
historyEntries.forEach(addEventRow);
function log(id,message){
 const entry={time:new Date().toISOString(),device:navigator.userAgentData?.platform||navigator.platform||'This device',id,message};
 historyEntries.push(entry);historyEntries=historyEntries.slice(-100);addEventRow(entry);
 try{sessionStorage.setItem('marks-activity-v1',JSON.stringify(historyEntries))}catch{}
}
function show(id){
 page=id;
 for(const name of ['home','settingsPanel','activityPanel'])$(name).hidden=name!==id;
 for(const [key,frame] of frames)frame.hidden=key!==id;
 for(const b of $('navigation').children){
  if(b.dataset.id===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 if(C.modules.some(m=>m.id===id)){
  if(!frames.has(id)){
   const mod=C.modules.find(m=>m.id===id),f=document.createElement('iframe');
   f.title=mod.name;f.src=new URL(mod.path,location.href).href;frames.set(id,f);
   f.addEventListener('load',()=>void refresh(id));$('frames').append(f);
  }
  frames.get(id).hidden=false;void refresh(id);
 }
 if(id==='activityPanel')void refreshAll();
}
function request(id,type){
 return new Promise(resolve=>{
  const frame=frames.get(id);if(!frame?.contentWindow)return resolve(null);
  const n=++sequence,t=setTimeout(()=>{pending.delete(n);resolve(null)},5000);
  pending.set(n,{id,resolve,t});
  frame.contentWindow.postMessage({protocol:1,type,request:n},location.origin);
 });
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.data?.protocol!==1||e.data.type!=='RESPONSE')return;
 const p=pending.get(e.data.request);
 if(!p||e.source!==frames.get(p.id)?.contentWindow)return;
 clearTimeout(p.t);pending.delete(e.data.request);p.resolve(e.data.result);
});
async function refresh(id){
 const result=await request(id,'STATUS'),s=C.validate(result,id),old=observed.get(id);
 observed.set(id,s?{...s,checked:new Date().toISOString()}:null);
 if(s&&(!old||old.state!==s.state||old.update!==s.update))log(id,s.state+' · updates '+s.update);
 paint();
}
async function refreshAll(){await Promise.all([...frames.keys()].map(refresh))}
function paint(){
 $('statuses').replaceChildren();
 let worst='green';
 const rank={green:0,gray:1,amber:2,red:3};
 const shell=element('div','');shell.className='status-card';
 shell.append(element('h2','Mark’s Apps'),element('p','Running version '+(globalThis.MARKS_APPS_VERSION||'unknown')));
 const shellState=shellFailure?'Update check failed':workerRegistration?.waiting?'Update pending':shellInfo?'Offline bundle '+shellInfo.selected:'Offline status unknown';
 shell.append(element('p',shellState));$('statuses').append(shell);
 if(shellFailure)worst='red';else if(workerRegistration?.waiting)worst='amber';
 for(const m of C.modules){
  const s=observed.get(m.id),c=s&&Date.now()-Date.parse(s.checked)<15000?
   s.update==='failed'?'red':s.update==='pending'||s.update==='checking'?'amber':color[s.state]:'gray';
  if(rank[c]>rank[worst])worst=c;
  const box=element('div','');box.className='status-card';
  box.append(element('h2',m.name),element('p',s?'Version '+s.version+' · '+s.state+' · updates '+s.update:'Status unknown'));
  box.append(element('p',s?'Last checked '+new Date(s.checked).toLocaleString():'Open the module to check.'));
  if(s?.sync)box.append(element('p','Sync: '+s.sync));
  if(s?.lastSync)box.append(element('p','Last successful sync '+new Date(s.lastSync).toLocaleString()));
  const open=element('button','Open '+m.name);open.onclick=()=>show(m.id);box.append(open);$('statuses').append(box);
 }
 $('indicator').className=worst;$('indicator').setAttribute('aria-label','Overall status '+worst);
}
async function refreshShell(){
 if(!workerRegistration?.active)return;
 shellInfo=await workerInfo(workerRegistration.active,'STATUS');
 const rollback=$('shellRollback');
 if(rollback)rollback.hidden=!shellInfo?.versions?.some(v=>v<shellInfo.selected);
 paint();
}
const rollback=element('button','Restore previous shell');rollback.id='shellRollback';rollback.hidden=true;
rollback.onclick=async()=>{
 await refreshAll();
 if([...frames.keys()].some(id=>!observed.get(id)?.safe)){log('Shell','Finish editing or syncing before restoring.');return}
 if(!confirm('Restore the previous application shell? User data will be retained.'))return;
 const result=await workerInfo(workerRegistration?.active,'ROLLBACK');
 if(result?.ok)location.reload();else{shellFailure=true;log('Shell','Previous bundle unavailable.');paint()}
};
$('settingsActions').append(rollback);
for(const m of C.modules){
 const b=element('button',m.name);b.dataset.id=m.id;b.onclick=()=>show(m.id);$('navigation').append(b);
 if(m.id==='balda'){
  const settings=element('button','Balda game options');
  settings.onclick=()=>show(m.id);$('settingsActions').append(settings);
 }
 if(m.id==='cards'){
  const settings=element('button','Project Editor settings');
  settings.onclick=async()=>{show(m.id);const f=frames.get(m.id);
   if(f.dataset.ready==='yes')await request(m.id,'SETTINGS');
   else f.addEventListener('load',()=>void request(m.id,'SETTINGS'),{once:true});
  };$('settingsActions').append(settings);
 }
}
$('settings').onclick=()=>show('settingsPanel');$('activity').onclick=()=>show('activityPanel');
$('check').onclick=async()=>{
 try{await workerRegistration?.update()}catch{log('Shell','Update check failed')}
 await Promise.all([...frames.keys()].map(id=>request(id,'CHECK_UPDATES')));await refreshAll();await maybeActivate();
};
window.addEventListener('message',e=>{for(const [id,f] of frames)if(e.origin===location.origin&&e.source===f.contentWindow)f.dataset.ready='yes'});
function measureHeader(){document.documentElement.style.setProperty('--header-height',document.querySelector('.shell-header').offsetHeight+'px')}
if('ResizeObserver'in window)new ResizeObserver(measureHeader).observe(document.querySelector('.shell-header'));
else window.addEventListener('resize',measureHeader);
measureHeader();
setInterval(()=>{if(!document.hidden){void refreshAll();void refreshShell();paint();void maybeActivate()}},4000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refreshAll();void maybeActivate()}});
async function workerInfo(worker,type){
 return new Promise(resolve=>{if(!worker)return resolve(null);
  const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();resolve(null)},2500);
  ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};
  try{worker.postMessage({type},[ch.port2])}catch{clearTimeout(timer);resolve(null)}
 });
}
async function maybeActivate(){
 const w=workerRegistration?.waiting;
 if(!w||activateRequested||document.hidden)return;
 await refreshAll();
 if([...frames.keys()].some(id=>!observed.get(id)?.safe))return;
 const info=await workerInfo(w,'STATUS');
 if(!info||activateRequested||workerRegistration.waiting!==w)return;
 activateRequested=true;
 const result=await workerInfo(w,'ACTIVATE');
 if(!result?.ok)activateRequested=false;
}
if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(activateRequested)location.reload()});
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  workerRegistration=reg;
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{
   if(w.state==='installed'){shellFailure=false;void maybeActivate()}
   if(w.state==='redundant'){shellFailure=true;log('Shell','Update download failed.');paint()}
  })});
  void maybeActivate();void refreshShell();
  setInterval(()=>{if(!document.hidden&&navigator.onLine)reg.update().then(()=>{shellFailure=false;void maybeActivate()}).catch(()=>{shellFailure=true;paint()})},60000);
 }).catch(()=>{shellFailure=true;log('Shell','Offline installation unavailable');paint()});
}
show('home');paint();
