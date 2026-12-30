(function(root){
 'use strict';
 const protocol=1;
 const modules=[
  {id:'balda',name:'Balda',path:'../balda/'},
  {id:'cards',name:'Project Editor',path:'../manuscript-cards/'}
 ];
 const isUpdatingPhase=phase=>['checking','downloading','verifying','installing'].includes(phase);
 const phases={checking:'Проверка обновлений',downloading:'Загрузка',verifying:'Проверка файлов',waiting:'Ожидание безопасного момента',installing:'Установка',current:'Обновлений нет',offline:'Нет подключения',failed:'Ошибка проверки или обновления',unknown:'Статус не определён'};
 const phaseLabel=phase=>phases[phase]||phases.unknown;
 function versionDetails(s){
  if(!s)return {localLabel:'Версия в браузере',local:'Не определена',available:'Не определена',comparison:'Лаунчер ещё не получил статус приложения.'};
  const localLabel=s.probe?'Установлена в этом браузере':'Запущена в этой вкладке';
  const available=s.targetVersion||(s.update==='current'&&s.phase==='current'?s.version:null);
  let comparison;
  if(!s.version){
   const reasons={unsupported:'Браузер не поддерживает Service Worker.',unregistered:'В этом браузере ещё нет регистрации автономной версии.',inactive:'Автономная версия зарегистрирована, но ещё не активна.',noReply:'Активная версия не сообщила свой номер.'};
   comparison='Локальную версию сравнить нельзя. '+(reasons[s.versionReason]||'Приложение не сообщило номер версии.');
  }else if(!available)comparison='Сравнение невозможно, пока неизвестна версия на сервере.';
  else if(s.version===available)comparison='Версии совпадают.';
  else if(s.version<available)comparison='Версия на сервере новее локальной.';
  else comparison='Локальная версия новее версии на сервере.';
  const availableLabel=['offline','failed'].includes(s.phase)?'Последняя известная версия на сервере':'Версия на сервере';
  return {localLabel,local:s.version||'Не определена',availableLabel,available:available||'Не определена',comparison};
 }
 function resultKey(s){
  if(!s||isUpdatingPhase(s.phase)||s.update==='checking')return null;
  return JSON.stringify([!!s.probe,s.version||null,s.targetVersion||null,s.phase,s.update,s.state,s.sync||null,s.versionReason||null]);
 }
 function resultMessage(s){
  const d=versionDetails(s),sync={failed:'Ошибка синхронизации',conflict:'Конфликт синхронизации',syncing:'Синхронизация',disconnected:'Синхронизация не подключена',pending:'Ожидает синхронизации',synced:'Синхронизировано'};
  const state={error:'Ошибка приложения',conflict:'Конфликт приложения',busy:'Приложение занято',pending:'Есть ожидающие изменения'};
  return [phaseLabel(s.phase),d.localLabel+': '+d.local,d.availableLabel+': '+d.available,d.comparison,
   !s.probe&&state[s.state],s.sync&&sync[s.sync]].filter(Boolean).join(' · ');
 }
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
 const api={protocol,modules,validate,isUpdatingPhase,phaseLabel,versionDetails,resultKey,resultMessage};
 if(typeof module!=='undefined')module.exports=api;else root.MarksCore=api;
})(globalThis);
