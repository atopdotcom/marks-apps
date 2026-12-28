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
