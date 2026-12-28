(function(root){
 'use strict';
 const protocol=1;
 const modules=[
  {id:'balda',name:'Balda',path:'../balda/'},
  {id:'cards',name:'Project Editor',path:'../manuscript-cards/'}
 ];
 function validate(s,id){
  if(!s||s.protocol!==protocol||s.id!==id||!/^\d{8}-\d{4}$/.test(s.version))return null;
  if(!['normal','pending','error','unknown','busy','conflict'].includes(s.state)||
     !['current','pending','checking','failed','unknown'].includes(s.update))return null;
  return {protocol,id,version:s.version,state:s.state,update:s.update,
   lastSync:typeof s.lastSync==='string'&&Number.isFinite(Date.parse(s.lastSync))?s.lastSync:null,
   sync:['failed','conflict','syncing','disconnected','pending','synced'].includes(s.sync)?s.sync:null,
   safe:s.safe===true,settings:s.settings===true};
 }
 const api={protocol,modules,validate};
 if(typeof module!=='undefined')module.exports=api;else root.MarksCore=api;
})(globalThis);
