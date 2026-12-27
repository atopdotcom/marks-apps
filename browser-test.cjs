const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=__dirname, release=path.join(root,'release.js'), original=fs.readFileSync(release,'utf8');
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const file=path.join(root,name);if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  const type=({'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'})[path.extname(file)]||'text/plain';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(fs.readFileSync(file));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try {
  browser=await chromium.launch({args:['--no-sandbox']});
  const ctx=await browser.newContext({viewport:{width:375,height:812}});
  await ctx.route('https://atopdotcom.github.io/**',r=>r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:r.request().url().includes('/balda/')?'<meta name="balda-version" content="20261226-2226">':"globalThis.MANUSCRIPT_VERSION = '20261222-1542';"}));
  const page=await ctx.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.getElementById('pub-balda').textContent==='20261226-2226');
  await page.waitForFunction(()=>document.getElementById('pub-cards').textContent==='20261222-1542');
  assert.equal(await page.locator('#run-cards').textContent(),'Not observed');
  assert.equal(await page.locator('#status-cards').textContent(),'Local version unknown');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.getByRole('button',{name:'Check for updates'}).click();
  await page.waitForFunction(()=>document.getElementById('self-offline').textContent==='20261227-1415');
  await ctx.setOffline(true);await page.reload();await page.waitForSelector('#open-cards');
  assert.match(await page.locator('#self-version').textContent(),/20261227-1415/);
  await ctx.setOffline(false);
  fs.writeFileSync(release,original.replace('20261227-1415','20261227-1416'));
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
  await page.getByRole('button',{name:'Check for updates'}).click();
  await page.waitForFunction(()=>!document.getElementById('self-update').hidden,{},{timeout:15000});
  assert.match(await page.locator('#self-version').textContent(),/20261227-1415/);
  page.once('dialog',d=>d.accept());
  await page.locator('#self-update').click();
  await page.waitForFunction(()=>document.getElementById('self-version').textContent.includes('20261227-1416'),{},{timeout:15000});
  await page.waitForFunction(()=>!document.getElementById('rollback').hidden);
  page.once('dialog',d=>d.accept());
  await page.locator('#rollback').click();
  await page.waitForFunction(()=>document.getElementById('self-version').textContent.includes('20261227-1415'));
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile layout, live markers (fixtures), unknown local state, offline reload, approval-gated self update, rollback');
 }finally{fs.writeFileSync(release,original);await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
