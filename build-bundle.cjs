// Run after changing release.js and before publishing a reviewed shell release.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=f=>fs.readFileSync(path.join(__dirname,f));
const version=read('release.js').toString().match(/MARKS_APPS_VERSION\s*=\s*['"]([0-9]{8}-[0-9]{4})['"]/)?.[1];
if(!version)throw Error('Invalid shell version');
const files={};
for(const f of ['index.html','style.css','release.js','core.js','app.js','manifest.webmanifest','icon.png','icon-192.png','icon.svg'])
 files[f]=crypto.createHash('sha256').update(read(f)).digest('hex');
fs.writeFileSync(path.join(__dirname,'bundle.json'),JSON.stringify({version,files},null,2)+'\n');
