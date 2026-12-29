(function(root){
 'use strict';
 const protocol=1;
 const modules=[
  {id:'balda',name:'Balda',path:'../balda/'},
  {id:'cards',name:'Project Editor',path:'../manuscript-cards/'}
 ];
 const isUpdatingPhase=phase=>['checking','downloading','verifying','installing'].includes(phase);
 function validate(s,id){
  if(!s||s.protocol!==protocol||s.id!==id||!/^\d{8}-\d{4}$/.test(s.version)&&!(s.version===null&&s.state==='unknown'))return null;
  if(!['normal','pending','error','unknown','busy','conflict'].includes(s.state)||
     !['current','pending','checking','failed','unknown'].includes(s.update))return null;
  const phase=['checking','downloading','verifying','waiting','installing','current','offline','failed','unknown'].includes(s.phase)?s.phase:'unknown';
  const targetVersion=typeof s.targetVersion==='string'&&/^\d{8}-\d{4}$/.test(s.targetVersion)?s.targetVersion:null;
  return {protocol,id,version:s.version,state:s.state,update:s.update,phase,targetVersion,
   lastSync:typeof s.lastSync==='string'&&Number.isFinite(Date.parse(s.lastSync))?s.lastSync:null,
   sync:['failed','conflict','syncing','disconnected','pending','synced'].includes(s.sync)?s.sync:null,
   safe:s.safe===true,settings:s.settings===true};
 }
 const api={protocol,modules,validate,isUpdatingPhase};
 if(typeof module!=='undefined')module.exports=api;else root.MarksCore=api;
})(globalThis);
