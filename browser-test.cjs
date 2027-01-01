// Local-only Chromium acceptance checks. No production URLs or credentials.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),cp=require('node:child_process');
const assert=require('node:assert/strict');
const root=process.env.MARKS_APPS_TEST_ROOT||path.resolve(__dirname,'..'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'marks-audit-'));
const shellRoot=path.resolve(process.env.MARKS_APPS_SOURCE_ROOT||path.join(root,'marks-apps'));
let baseline=null,cardNext=false,shellNext=false,cardCorrupt=false,cardProbeNext=false;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.gz':'application/gzip','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
 const cardTarget=cardProbeNext?'20261229-1600':'20261229-1500';
 const u=new URL(req.url,'http://localhost');
 const m=u.pathname.match(/^\/(marks-apps|balda|manuscript-cards)\/(.*)$/);
 if(!m)return res.writeHead(404).end();
 const base=m[1]==='marks-apps'?shellRoot:path.join(root,baseline===m[1]?
  'test-fixtures/baseline/'+(m[1]==='balda'?'balda/docs':'card-editor'):
  {'marks-apps':'marks-apps',balda:'balda/docs','manuscript-cards':'manuscript-cards'}[m[1]]);
 const file=path.resolve(base,m[2]||'index.html');
 if(!file.startsWith(base+path.sep))return res.writeHead(403).end();
 fs.readFile(file,(err,b)=>{if(err)return res.writeHead(404).end();
  if(cardNext&&m[1]==='manuscript-cards'&&m[2]==='release.js')b=Buffer.from(b.toString().replace('20261229-1421',cardTarget));
  if(cardNext&&m[1]==='manuscript-cards'&&m[2]==='sw.js')b=Buffer.concat([b,Buffer.from('\n// Test release '+cardTarget+'\n')]);
  if(cardCorrupt&&m[1]==='manuscript-cards'&&m[2]==='model.js')b=Buffer.concat([b,Buffer.from('\n// Incomplete deployment\n')]);
  if(cardNext&&m[1]==='manuscript-cards'&&m[2]==='bundle-hashes.json'){
   const manifest=JSON.parse(b),crypto=require('node:crypto');
   const release=fs.readFileSync(path.join(root,'manuscript-cards','release.js'),'utf8').replace('20261229-1421',cardTarget);
   manifest.version=cardTarget;manifest.files['./release.js']=crypto.createHash('sha256').update(release).digest('hex');b=Buffer.from(JSON.stringify(manifest));
  }
  if(shellNext&&m[1]==='marks-apps'){
   const crypto=require('node:crypto');
  if(m[2]==='release.js')b=Buffer.from(b.toString().replace('20261230-1656','20261230-1700'));
   if(m[2]==='sw.js')b=Buffer.concat([b,Buffer.from('\n// Test release\n')]);
   if(m[2]==='bundle.json'){
   const manifest=JSON.parse(b);manifest.version='20261230-1700';
   const release=fs.readFileSync(path.join(shellRoot,'release.js'),'utf8').replace('20261230-1656','20261230-1700');
    manifest.files['release.js']=crypto.createHash('sha256').update(release).digest('hex');b=Buffer.from(JSON.stringify(manifest));
   }
  }
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(b)});
});
function mockGitHub(w=globalThis){
 const window=w,location=w.location;
 if(!location.pathname.startsWith('/manuscript-cards/'))return;
 const original=window.fetch.bind(window),db={head:'1'.repeat(40),tree:'2'.repeat(40),files:{},blobs:{},writes:0,slow:0,failNext:false,requests:[]};
 const trees={[db.tree]:{}},commits={[db.head]:db.tree};let n=10;
 const sha=()=> (++n).toString(16).padStart(40,'0');
 const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
 db.changeCard=patch=>{
  const key=Object.keys(db.files).find(k=>k.includes('/cards/'));if(!key)throw Error('No synthetic card');
  const blob=db.blobs[db.files[key]],bytes=Uint8Array.from(atob(blob.content),c=>c.charCodeAt(0));
  const card=JSON.parse(new TextDecoder().decode(bytes));Object.assign(card,patch,{modified:new Date().toISOString()});
  const data=new TextEncoder().encode(JSON.stringify(card)),id=sha();
  db.blobs[id]={encoding:'base64',content:btoa(Array.from(data,x=>String.fromCharCode(x)).join(''))};
  const tree=sha(),head=sha();trees[tree]={...db.files,[key]:id};commits[head]=tree;
  db.head=head;db.tree=tree;db.files=trees[tree];
 };
 window.__mockGitHub=db;
 window.fetch=async(input,options={})=>{
  const u=new URL(typeof input==='string'?input:input.url,location.href);
  if(u.origin!=='https://api.github.com')return original(input,options);
  if(db.slow)await new Promise(r=>setTimeout(r,db.slow));
  if(db.failNext){db.failNext=false;return reply({},503)}
  const p=u.pathname.replace(/^\/repos\/test\/private/,'');const method=options.method||'GET',body=options.body?JSON.parse(options.body):null;
  db.requests.push(method+' '+u.pathname);
  if(p==='')return reply({private:true,visibility:'private',default_branch:'main'});
  if(p==='/git/ref/heads/main')return reply({object:{sha:db.head}});
  if(p.startsWith('/git/commits/')&&method==='GET')return reply({tree:{sha:commits[p.split('/').at(-1)]}});
  if(p.startsWith('/git/trees/')&&method==='GET')return reply({truncated:false,tree:Object.entries(trees[p.split('/').at(-1)]||{}).map(([path,sha])=>({path,sha,type:'blob'}))});
  if(p.startsWith('/git/blobs/')&&method==='GET')return reply(db.blobs[p.split('/').at(-1)]);
  if(p==='/git/blobs'&&method==='POST'){const id=sha();db.blobs[id]={encoding:'base64',content:body.content};return reply({sha:id})}
  if(p==='/git/trees'&&method==='POST'){const id=sha(),t={...trees[body.base_tree]};for(const e of body.tree){if(e.sha===null)delete t[e.path];else t[e.path]=e.sha}trees[id]=t;return reply({sha:id})}
  if(p==='/git/commits'&&method==='POST'){const id=sha();commits[id]=body.tree;return reply({sha:id})}
  if(p==='/git/refs/heads/main'&&method==='PATCH'){
   if(body.force!==false)return reply({},422);
   db.head=body.sha;db.tree=commits[db.head];db.files=trees[db.tree];db.writes++;return reply({object:{sha:db.head}});
  }
  return reply({},404);
 };
}
const delay=n=>new Promise(r=>setTimeout(r,n));
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const port=server.address().port,chrome=process.env.CHROMIUM_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
 const browser=cp.spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let browserErrors='';browser.stderr.on('data',b=>{browserErrors=(browserErrors+b).slice(-3000)});
 let ws;
 try{
  let dp;for(let i=0;i<150;i++){try{dp=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);break}catch{}await delay(100)}
  if(!dp)throw Error('Chromium startup failed, exit '+browser.exitCode+': '+browserErrors);
  const targets=await (await fetch('http://127.0.0.1:'+dp+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let seq=0;const pending=new Map(),exceptions=[];
  ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='ServiceWorker.workerErrorReported')console.error('Worker error',m.params.errorMessage)};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  async function wait(expr,label){
   let lastError;
   for(let i=0;i<200;i++){
    try{if(await ev(expr))return}catch(e){lastError=e.message}
    await delay(150);
   }
   const snapshot=await ev(`(async()=>{
    const worker=w=>w&&[w.scriptURL,w.state];
    const modules=['balda','cards'].map(id=>[id,typeof observed==='undefined'?null:observed.get(id)]);
    const workers=(await navigator.serviceWorker.getRegistrations()).map(r=>({
     scope:r.scope,active:worker(r.active),waiting:worker(r.waiting),installing:worker(r.installing)
    }));
    return {url:location.href,modules,workers};
   })()`).catch(e=>({error:e.message}));
   console.error('Timeout diagnostic',JSON.stringify({label,lastError,exceptions,snapshot}));
   throw Error('Timeout: '+label);
  }
  await send('Runtime.enable');await send('Page.enable');await send('ServiceWorker.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+mockGitHub.toString()+')()'});
  const origin='http://127.0.0.1:'+port;
  const activeVersion="(async()=>{const r=await navigator.serviceWorker.getRegistration();if(r?.active?.state!=='activated')return '';return await new Promise(ok=>{const c=new MessageChannel(),t=setTimeout(()=>{c.port1.close();ok('')},1000);c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();ok(e.data.version)};r.active.postMessage({type:'GET_RELEASE'},[c.port2])})})()";
  baseline='manuscript-cards';
  await send('Page.navigate',{url:origin+'/manuscript-cards/'});
  await wait("typeof MANUSCRIPT_VERSION!=='undefined'&&MANUSCRIPT_VERSION==='20261227-1949'&&!!document.getElementById('newFolder')",'legacy cards');
  await wait("(async()=>await ("+activeVersion+")==='20261227-1949')()",'active legacy editor');
  await ev("document.getElementById('newFolder').click();document.getElementById('folderName').value='Legacy';document.getElementById('folderForm').requestSubmit();document.getElementById('addCard').click();document.getElementById('cardText').value='Legacy writing';document.getElementById('cardText').dispatchEvent(new Event('input'));document.getElementById('saveCloseCard').click()");
  // Finish any legacy update job before switching the server's release.js.
  // Registering a fresh check here also exercises the unchanged legacy path.
  await ev(`(async()=>{
   const reg=await navigator.serviceWorker.getRegistration();
   const old=reg.active;
   await reg.update();
   if(reg.active!==old||reg.installing||reg.waiting)throw Error('Unstable legacy registration');
   window.editorUpgrade={reg,old};
   return true;
  })()`);
  baseline=null;
  await ev("editorUpgrade.reg.update().then(()=>true)");
  // Observe the registration passively. Repeated GET_RELEASE messages to
  // the outgoing worker can keep it busy while Chromium tries to retire it.
  await wait(`(()=>{
   const {reg,old}=editorUpgrade;
   return reg.active!==old&&reg.active?.state==='activated'&&old.state==='redundant';
  })()`,'automatic card worker upgrade');
  const editorVersion=await ev(activeVersion);
  assert.equal(editorVersion,'20261229-1421','replacement worker must identify the expected release');
  await send('Page.reload');
  await wait("typeof MANUSCRIPT_VERSION!=='undefined'&&MANUSCRIPT_VERSION==='20261229-1421'",'new card version');
  assert.equal(await ev("JSON.parse(localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Legacy').cards[0].text"),'Legacy writing');
  await ev("localStorage.removeItem('card-editor-v2');localStorage.removeItem('card-editor-sync-meta-v2')");
  console.log('PASS legacy Card Editor upgrade and data preservation');
  baseline='balda';
  // A background editor update during Balda migration must never see the old editor.
  const editorRelease=await fetch(origin+'/manuscript-cards/release.js');
  assert.ok(editorRelease.ok);
  assert.match(await editorRelease.text(),/20261229-1421/);
  await send('Page.navigate',{url:origin+'/balda/'});
  await wait("typeof loaded!=='undefined'&&loaded&&typeof BALDA_OFFLINE!=='undefined'&&BALDA_OFFLINE.version==='20261227-1949'",'legacy Balda');
  await wait("navigator.serviceWorker.getRegistration().then(r=>r?.active?.state==='activated')",'active legacy Balda');
  await ev("(async()=>{store.added.push('синтетика');await save();return true})()");
  baseline=null;
  await ev("navigator.serviceWorker.register('./sw.js?v=20261230-1604',{updateViaCache:'none'}).then(()=>true)");
  await wait("(async()=>{const r=await navigator.serviceWorker.getRegistration();return r?.active?.scriptURL.includes('20261230-1604')&&r.active.state==='activated'})()",'automatic Balda worker upgrade');
  await send('Page.reload');
  await wait("typeof loaded!=='undefined'&&loaded&&typeof BALDA_OFFLINE!=='undefined'&&BALDA_OFFLINE.version==='20261230-1604'",'new Balda version');
  assert.equal(await ev("JSON.parse(localStorage.getItem('balda-events-v2')).added.includes('синтетика')"),true);
  console.log('PASS legacy Balda upgrade and data preservation');
  await wait("(async()=>await ("+activeVersion+")==='20261230-1604')()",'Balda worker responds before shell startup');
  await send('Page.navigate',{url:origin+'/marks-apps/'});
  await wait("!!document.querySelector('#navigation button')",'shell startup');
  await wait("observed.get('balda')?.phase==='current'&&observed.get('cards')?.phase==='current'",'unopened module checks');
  assert.equal(await ev("document.querySelectorAll('#frames iframe').length"),0);
  const repeated=await ev("(async()=>{await checkModules();const count=historyEntries.length;await checkModules();return {before:count,after:historyEntries.length,details:C.versionDetails(observed.get('balda'))}})()");
  assert.equal(repeated.after,repeated.before,'Unchanged checks must not add activity entries');
  assert.equal(repeated.details.local,repeated.details.available);
  assert.equal(repeated.details.comparison,'Версии совпадают.');
  const activity=await ev("(()=>{const saved=observed.get('cards'),balda=observed.get('balda'),phase=shellPhase;shellPhase='current';observed.set('balda',{...balda,phase:'current'});observed.set('cards',{...saved,phase:'downloading',checked:new Date().toISOString()});paint();const spinning=document.getElementById('indicator').classList.contains('activity-spinner')&&getComputedStyle(document.getElementById('indicator')).animationName==='activity-spin'&&!!document.querySelector('#statuses .activity-spinner');observed.set('cards',{...saved,phase:'current'});paint();const stopped=!document.getElementById('indicator').classList.contains('activity-spinner');observed.set('cards',saved);observed.set('balda',balda);shellPhase=phase;paint();return {spinning,stopped}})()");
  assert.deepEqual(activity,{spinning:true,stopped:true});
  console.log('PASS visible activity spinner starts and stops with update phases');
  console.log('PASS startup checks both unopened modules without opening editors');

  await ev("document.querySelectorAll('#navigation button')[1].click()");
  const f="document.querySelector('iframe[title=\"Project Editor\"]').contentWindow";
  await wait("!!"+f+".marksModule",'editor module');
  await ev("("+mockGitHub.toString()+")("+f+")");
  await ev(f+".document.getElementById('newFolder').click()");
  await ev(f+".document.getElementById('folderName').value='Synthetic';"+f+".document.getElementById('folderForm').requestSubmit()");
  await ev(f+".document.getElementById('addCard').click()");
  await ev("(()=>{const w="+f+",t=w.document.getElementById('cardText');t.value='Synthetic text';t.dispatchEvent(new w.Event('input'))})()");
  assert.equal(await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0].text"),'Synthetic text');
  await ev(f+".document.getElementById('saveCloseCard').click()");
  // The last edit queues a 1200 ms auto-sync even while disconnected.
  // Queue behind it on the editor's own timer queue before attaching a provider.
  await ev("new Promise(done=>"+f+".setTimeout(()=>done(true),1200))");
  await ev(f+".document.getElementById('settingsOpen').click();"+f+".document.getElementById('repoInput').value='test/private';"+f+".document.getElementById('tokenInput').value='synthetic-only';"+f+".document.getElementById('connectSync').click()");
  try{await wait(f+".__mockGitHub.writes>0",'private synthetic sync')}
  catch(e){console.error('Synthetic sync diagnostics',await ev("JSON.stringify({details:"+f+".document.getElementById('syncDetails').textContent,status:"+f+".document.getElementById('saveStatus').textContent,requests:"+f+".__mockGitHub?.requests})"));throw e}
  await wait("!"+f+".document.getElementById('syncNow').disabled",'sync completion');
  const syncSnapshot=()=>ev("JSON.stringify([ "+f+".localStorage.getItem('card-editor-v2'),"+f+".localStorage.getItem('card-editor-sync-meta-v2'),"+f+".__mockGitHub.writes])");
  const before=await syncSnapshot();
  await delay(300);
  assert.equal(await syncSnapshot(),before,'Sync metadata changed before backup');
  await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:profile});
  await ev(f+".document.getElementById('backupButton').click()");
  await delay(300);
  const after=await syncSnapshot();
  assert.equal(after,before,'Backup must not change data or write to GitHub');
  const backup=()=>fs.readdirSync(profile).find(name=>/^card-editor-backup-.*[.]json$/.test(name));
  for(let n=0;n<100&&!backup();n++)await delay(50);
  assert.ok(backup(),'Backup file was not downloaded');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profile,backup()),'utf8')),JSON.parse(JSON.parse(before)[0]),'Backup must contain the saved cards');
  await ev(f+".document.getElementById('settingsDialog').close()");
  await ev(f+".document.querySelector('#cardGrid .card').click();"+f+".__mockGitHub.slow=120");
  const writes=await ev(f+".__mockGitHub.writes");
  const requestCount=await ev(f+".__mockGitHub.requests.length");
  const edit=text=>"(()=>{const w="+f+",t=w.document.getElementById('cardText');t.value="+JSON.stringify(text)+";t.dispatchEvent(new w.Event('input'))})()";
  await ev(edit('First slow edit'));
  await wait(f+".__mockGitHub.requests.slice("+requestCount+").some(x=>x.startsWith('POST ')&&x.endsWith('/git/blobs'))",'slow write started');
  await ev(edit('Edit during sync'));
  await wait(f+".__mockGitHub.writes>="+(writes+2),'edits during sync acknowledged separately');
  assert.equal(await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0].text"),'Edit during sync');
  await ev(f+".__mockGitHub.slow=0;"+f+".document.getElementById('saveCloseCard').click()");
  await wait("!"+f+".document.getElementById('syncNow').disabled",'slow sync finished');
  await ev(f+".__mockGitHub.failNext=true;"+f+".document.getElementById('syncNow').click()");
  await wait(f+".document.getElementById('saveStatus').textContent==='Sync failed'",'failed request');
  await ev(f+".document.getElementById('syncNow').click()");
  await wait(f+".document.getElementById('saveStatus').textContent==='Synced'",'retry completed');
  console.log('PASS slow sync, edits during sync, failure and retry');
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await ev(f+".document.querySelector('#cardGrid .card').click()");
  await ev(edit('Offline writing'));
  await ev(f+".document.getElementById('saveCloseCard').click()");
  assert.equal(await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0].text"),'Offline writing');
  await wait(f+".document.getElementById('saveStatus').textContent.includes('Pending sync')",'offline pending');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await wait(f+".document.getElementById('saveStatus').textContent==='Synced'",'reconnect sync');
  console.log('PASS offline edit and reconnect');
  for(const choice of ['remote','local']){
   await ev(f+".document.querySelector('#cardGrid .card').click()");
   await ev(f+".__mockGitHub.changeCard({text:'Remote "+choice+"',title:'Remote title'})");
   await ev(edit('Local '+choice));
   await ev(f+".document.getElementById('saveCloseCard').click()");
   await wait(f+".document.getElementById('saveStatus').textContent==='Sync conflict'",'field conflict');
   await ev(f+".document.getElementById('"+(choice==='remote'?'acceptRemote':'keepLocal')+"').click()");
   await wait("!!"+f+".document.querySelector('dialog[open] form select')",'conflict chooser');
   await ev("(()=>{const d="+f+".document.querySelector('dialog[open] form'),s=d.querySelector('select');s.value='"+choice+"';d.requestSubmit()})()");
   await wait(f+".document.getElementById('saveStatus').textContent==='Synced'",'conflict resolved');
   const actual=await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0]");
   assert.equal(actual.text,(choice==='remote'?'Remote ':'Local ')+choice);
   assert.equal(actual.title,'Remote title');
  }
  // Restore the synthetic text used by the subsequent update test.
  await ev(f+".document.querySelector('#cardGrid .card').click()");
  await ev(edit('Edit during sync'));
  await ev(f+".document.getElementById('saveCloseCard').click()");
  await wait(f+".document.getElementById('saveStatus').textContent==='Synced'",'final synthetic sync');
  console.log('PASS conflict choices preserve independent fields');
  await ev(f+".document.querySelector('#cardGrid .card').click()");
  cardNext=true;
  cardCorrupt=true;
  await ev("(async()=>{const w="+f+",r=await w.navigator.serviceWorker.getRegistration();w.__failedInstall=false;r.addEventListener('updatefound',()=>{const s=r.installing;s.addEventListener('statechange',()=>{if(s.state==='redundant')w.__failedInstall=true})},{once:true});await r.update();return true})()");
  await wait(f+".__failedInstall===true",'reject mismatched release');
  assert.equal(await ev(f+".MANUSCRIPT_VERSION"),'20261229-1421');
  cardCorrupt=false;
  await ev(f+".navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)");
  await wait("(async()=>!!(await "+f+".navigator.serviceWorker.getRegistration()).waiting)()",'waiting editor update');
  assert.equal(await ev(f+".MANUSCRIPT_VERSION"),'20261229-1421','Update must wait for active editing');
  await ev(f+".document.getElementById('saveCloseCard').click()");
  await wait(f+".MANUSCRIPT_VERSION==='20261229-1500'",'automatic safe editor update');
  assert.equal(await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0].text"),'Edit during sync');
  console.log('PASS mismatched release rejected; automatic update waits for editing and preserves writing');
  await ev("document.querySelector('#activity').click()");
  await wait("document.querySelector('#statuses').textContent.includes('Project Editor')",'activity status');
  console.log('PASS shell navigation, local editing, synthetic private sync, backup purity, activity');
  await ev("document.querySelectorAll('#navigation button')[1].click()");
  // release.js runs before the editor acquires its writer lock. A hidden
  // grid reports an unresolved repeat() expression, not used pixel tracks.
  const renderedGrid="(()=>{const d="+f+".document,g=d.getElementById('cardGrid');return !!g?.offsetWidth&&!!g.querySelector('.card')?.offsetWidth})()";
  await wait(renderedGrid,'updated editor rendered saved cards');
  for(const width of [390,768,1024,390]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:width===768?1024:800,deviceScaleFactor:1,mobile:false});
   await wait("innerWidth==="+width+" && "+f+".matchMedia('(orientation:portrait)').matches==="+(width!==1024),'editor resize '+width);
   await ev("new Promise(r=>"+f+".requestAnimationFrame(()=>"+f+".requestAnimationFrame(()=>r(true))))");
   assert.equal(await ev(renderedGrid),true,'Grid hidden after resize');
   const layout=await ev("(()=>{const w="+f+",d=w.document;return {width:d.documentElement.clientWidth,scroll:d.documentElement.scrollWidth,tracks:w.getComputedStyle(d.getElementById('cardGrid')).gridTemplateColumns,sticky:w.getComputedStyle(d.querySelector('.topbar')).position}})()");
   assert.match(layout.tracks,/^([0-9.]+px ?)+$/,'Grid must expose resolved tracks');
   layout.columns=layout.tracks.trim().split(/ +/).length;
   console.log('Measured layout',width,layout);
   assert.ok(layout.scroll<=layout.width+1,'Horizontal overflow at '+width);
   assert.ok(layout.columns>=2,'Cramped card grid at '+width);
   if(width===1024)assert.ok(layout.columns>=3,'Landscape should show at least three cards');
   if(width===768||width===390)assert.equal(layout.columns,2,'Portrait card count');
   assert.equal(layout.sticky,'sticky');
   console.log('Layout',width,layout);
  }
  console.log('PASS responsive widths 390, 768, 1024');
  await ev("document.querySelectorAll('#navigation button')[0].click()");
  await wait("!!document.querySelector('iframe[title=\"Balda\"]').contentWindow.marksModule",'Balda module');
  await wait("document.querySelector('iframe[title=\"Balda\"]').contentWindow.marksModule.status().state==='normal'",'Balda storage');
  console.log('PASS Balda module startup and status');
  await ev("document.querySelectorAll('#navigation button')[1].click()");
  await ev(f+".document.querySelector('#cardGrid .card').click()");
  shellNext=true;
  await ev("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)");
  await wait("(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)()",'waiting shell update');
  assert.equal(await ev("MARKS_APPS_VERSION"),'20261230-1656');
  await ev(f+".document.getElementById('saveCloseCard').click()");
  await wait("typeof MARKS_APPS_VERSION!=='undefined'&&MARKS_APPS_VERSION==='20261230-1700'",'safe shell update');
  await ev("window.confirm=()=>true;document.getElementById('settings').click()");
  await wait("!document.getElementById('shellRollback').hidden",'shell rollback available');
  await ev("document.getElementById('shellRollback').click()");
  await wait("typeof MARKS_APPS_VERSION!=='undefined'&&MARKS_APPS_VERSION==='20261230-1656'",'shell rollback');
  console.log('PASS shell update waits for editing and software rollback');
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await send('Page.reload');
  await wait("!!document.querySelector('#navigation button')",'offline shell reload');
  await ev("document.querySelectorAll('#navigation button')[1].click()");
  await wait("!!document.querySelector('iframe[title=\"Project Editor\"]')?.contentWindow.marksModule",'offline editor');
  assert.equal(await ev("JSON.parse("+f+".localStorage.getItem('card-editor-v2')).folders.find(f=>f.name==='Synthetic').cards[0].text"),'Edit during sync');
  console.log('PASS offline shell and editor reload');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  cardProbeNext=true;shellNext=false;
  await send('Page.navigate',{url:origin+'/marks-apps/'});
  await wait("typeof observed!=='undefined'&&observed.get('cards')?.phase==='current'&&observed.get('cards')?.version==='20261229-1600'",'unopened card update activation');
  assert.equal(await ev("document.querySelectorAll('#frames iframe').length"),0);
  console.log('PASS unopened module safely activates verified update without opening editor');
  assert.deepEqual(exceptions,[],'Uncaught page exceptions');
 }finally{ws?.close();browser.kill();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
