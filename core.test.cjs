const test=require('node:test'),assert=require('node:assert/strict'),C=require('./core.js');
test('valid module status is limited to the contract',()=>{
 const s={protocol:1,id:'cards',version:'20261228-1136',state:'pending',update:'current',safe:true,settings:true,secret:'discard'};
 assert.equal(C.validate(s,'cards').secret,undefined);
 assert.equal(C.validate(s,'balda'),null);
 assert.equal(C.validate({...s,update:'invented'},'cards'),null);
 assert.equal(C.validate({...s,version:'bad'},'cards'),null);
});
test('module registry has unique identifiers',()=>{
 assert.equal(new Set(C.modules.map(m=>m.id)).size,C.modules.length);
});

test('optional update details are bounded and unknown versions stay unknown',()=>{
 const base={protocol:1,id:'cards',version:'20261228-1136',state:'normal',update:'checking',phase:'downloading',targetVersion:'20261229-1421'};
 const result=C.validate(base,'cards');
 assert.equal(result.phase,'downloading');assert.equal(result.targetVersion,base.targetVersion);
 assert.equal(C.validate({...base,phase:'bad',targetVersion:'bad'},'cards').phase,'unknown');
 assert.equal(C.validate({...base,phase:'bad',targetVersion:'bad'},'cards').targetVersion,null);
 assert.equal(C.validate({...base,version:null,state:'unknown'},'cards').version,null);
 assert.equal(C.validate({...base,version:null},'cards'),null);
});

test('activity indicator follows actual update phases',()=>{
 for(const p of ['checking','downloading','verifying','installing'])assert.equal(C.isUpdatingPhase(p),true);
 for(const p of ['waiting','current','offline','failed','unknown'])assert.equal(C.isUpdatingPhase(p),false);
});
