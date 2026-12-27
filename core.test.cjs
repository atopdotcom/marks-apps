const test=require('node:test'),assert=require('node:assert/strict'),C=require('./core.js');
test('Balda metadata',()=>{assert.equal(C.parse('balda','<meta name="balda-version" content="20261226-2226">'),'20261226-2226');assert.equal(C.parse('balda','<html>'),null)});
test('Cards marker',()=>assert.equal(C.parse('cards',"globalThis.MANUSCRIPT_VERSION = '20261222-1542';"),'20261222-1542'));
test('Launcher marker',()=>assert.equal(C.parse('launcher',"globalThis.MARKS_APPS_VERSION = '20261227-1415';"),'20261227-1415'));
test('version states',()=>{assert.equal(C.status(null,'20261227-1415'),'Local version unknown');assert.equal(C.status('20261227-1415',null),'Not verified');assert.equal(C.status('20261226-1415','20261227-1415'),'Update available');assert.equal(C.status('20261227-1415','20261227-1415'),'Up to date');assert.equal(C.status('20261228-1415','20261227-1415'),'Local version newer')});
test('Balda offline worker',()=>assert.equal(C.baldaWorker('https://atopdotcom.github.io/balda/sw.js?v=20261226-2226'),'20261226-2226'));
