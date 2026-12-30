import {scenarioSiege} from './scenario-deployment.mjs';
import {equippedTreasureIds,removeTreasureEquipment,validTreasureLoadout} from './treasure-equipment.mjs';
// Record resolved presentation facts. Playback never simulates an alternative battle.
const states=new WeakMap();
// Keep resolved events in engine order. Store slower-changing visual state
// separately so a hit does not duplicate a roster, loadout or status history.
const appearance=['type','equipment','initial','skill','sex','personality','bondEquipment','bondEntry','isDecoy'];
const pose=['formType','tacticAim','action','withdrawing','battleDamage','battleDeserted','healed','supplyPenalty','bondOpeningFormations'];
const army=['retreat','commanders','focus','focusUntil','inspireUntil','blockadeUntil','assaultUntil','fortifyUntil','disruptUntil','stratagemEffects','stratagemEvents','bondDebuffCasts'];
const orders=['commandSerial','lastCommand','stratagemZones'];
const pick=(source,keys)=>Object.fromEntries(keys.filter(k=>source?.[k]!==undefined).map(k=>[k,source[k]]));
function presentation(b){
 const parts=new Map();
 parts.set('orders',{...pick(b,orders),enemyCommand:pick(b.enemyCommand,orders)});
 for(const [i,team] of b.sides.entries()){
  parts.set('army'+i,pick(team,army));
  for(const u of team.units){
   parts.set('a'+u.id,pick(u,appearance));
   parts.set('p'+u.id,pick(u,pose));
   parts.set('s'+u.id,u.statuses||{});
   parts.set('f'+u.id,pick(u.field,['ambush','turnedUntil','poisonLoss','order']));
  }
 }
 return parts;
}
function restorePresentation(b,parts){
 const apply=(to,key,fields)=>{
  if(!parts.has(key))return;
  const values=parts.get(key);
  for(const field of fields)to[field]=structuredClone(values[field]);
 };
 apply(b,'orders',[...orders,'enemyCommand']);
 for(const [i,team] of b.sides.entries()){
  apply(team,'army'+i,army);
  for(const u of team.units){
   apply(u,'a'+u.id,appearance);
   apply(u,'p'+u.id,pose);
   if(parts.has('f'+u.id))u.field=structuredClone(parts.get('f'+u.id));
   if(parts.has('s'+u.id))u.statuses=structuredClone(parts.get('s'+u.id));
  }
 }
}
const row=u=>[u.id,u.side,u.x,u.y,u.hp,u.maxHp,u.intent,u.status,equippedTreasureIds(u).join(',')];
const equal=(a,b)=>a?.length===b?.length&&a.every((v,i)=>v===b[i]);
function stateAt(recording,index){
 const rows=new Map(),parts=new Map();let gateHp=null,buildings=[];
 for(const frame of recording.frames.slice(0,index+1)){
  for(const [key,value] of frame.visual||[])parts.set(key,value);
  for(const value of frame.units)rows.set(value[0],value);
  if(frame.gateHp!==undefined)gateHp=frame.gateHp;
  if(frame.buildings)buildings=frame.buildings;
 }
 return {rows,gateHp,buildings,parts};
}
export function recordCampaignFrame(r){
 if(!r.replay)return;
 for(const side of r.battle.sides)for(const u of side.units)r.templates[u.id]??=structuredClone(u);
 recordResolvedFrame(r.replay,r.battle,r.battle.buildings??[]);
}
// Standalone battles already keep their roster in the report. Only frame deltas
// are needed in the save. A pre-existing mid-battle save has no opening frame.
export function recordScenarioFrame(state){
 const scenario=state.testScenario,b=state.battle;
 if(!scenario||!b?.deploymentLocked||(!scenario.replay&&b.tick!==0))return;
 scenario.replay??={version:2,frames:[]};
 recordResolvedFrame(scenario.replay,b,b.buildings??[]);
}
function recordResolvedFrame(recording,b,buildings){
 const last=recording.frames.at(-1);
 let cached=states.get(recording);
 if(!cached||cached.last!==last){cached={last,current:stateAt(recording,recording.frames.length-1),before:stateAt(recording,recording.frames.length-2)};}
 const same=last?.tick===b.tick,base=same?cached.before:cached.current;
 const current={rows:new Map(),gateHp:b.siege?.gate?.hp??null,buildings:buildings.map(x=>[x.id,x.hp])};
 const units=[];
 for(const side of b.sides)for(const u of side.units){
  const value=row(u);current.rows.set(u.id,value);if(!equal(base.rows.get(u.id),value))units.push(value);
 }
 const frame={tick:b.tick,units};
 if(b.effects?.length)frame.effects=structuredClone(b.effects);
 current.parts=new Map(base.parts);
 for(const [key,value] of presentation(b)){
  if(JSON.stringify(base.parts.get(key))===JSON.stringify(value))continue;
  const snapshot=structuredClone(value);
  current.parts.set(key,snapshot);
  (frame.visual??=[]).push([key,snapshot]);
 }
 if(!b.tick)frame.scene=structuredClone({id:b.id,gate:b.siege?.gate,buildings:b.buildings});
 if(current.gateHp!==base.gateHp)frame.gateHp=current.gateHp;
 if(JSON.stringify(current.buildings)!==JSON.stringify(base.buildings))frame.buildings=current.buildings;
 if(same)recording.frames[recording.frames.length-1]=frame;else recording.frames.push(frame);
 states.set(recording,{last:frame,current,before:base});
}
export function scenarioReplayRecord(s){
 const scenario=s.testScenario,replay=scenario?.replay;
 if(!replay)return null;
 const report=s.report,draft=scenario.customBattle;
 const sides=s.battle?.sides??report.stats.map((st,i)=>({faction:st.faction,units:report.participation[i]}));
 const scene=replay.frames[0]?.scene;
 const roster=new Map([...(draft?.ownTeam||[]),...(draft?.enemyTeam||[]),...(draft?.reinforcements||[]).flatMap(w=>w.team)].map(u=>[u.id,u]));
 const templates=Object.fromEntries(sides.flatMap((team,side)=>team.units.map(u=>{
  const original=roster.get(u.id)??u;
  return [u.id,{id:u.id,name:u.name,side,type:original.type,equipment:original.equipment,initial:original.troops}];
 })));
 const battle=s.battle??{id:scene?.id??report.id,buildings:scene?.buildings,tick:report.tick,maxTicks:draft.limit,terrain:draft.terrain,mapId:draft.mapId,mapData:draft.mapData,
  sides:sides.map(team=>({faction:team.faction,commanders:[],units:[]})),result:{winner:report.winner,reason:report.reason},
  siege:scene?.gate?{gate:scene.gate}:report.gate?scenarioSiege(draft):null};
 return {standalone:true,startedDay:1,battle,replay,templates,settled:!!report,report};
}
// A recorded loadout supersedes the template, including confiscated custom designs.
export function restoreRecordedUnit(template,changes){
 const unit=structuredClone(template);
 if(changes.treasureIds)for(const id of equippedTreasureIds(unit)){
  if(!changes.treasureIds.includes(id))removeTreasureEquipment(unit,id);
 }
 return Object.assign(unit,changes);
}
export function readRecordedBattle(r,index,base){
 const frame=r.replay?.frames[index];if(!frame||!base)return null;
 const current=stateAt(r.replay,index),b=structuredClone(base);
 b.tick=frame.tick;b.effects=structuredClone(frame.effects||[]);b.logs=[];b.result=null;
 b.sides.forEach((side,i)=>{side.units=[...current.rows.values()].filter(v=>v[1]===i).map(v=>restoreRecordedUnit(r.templates[v[0]],{id:v[0],side:v[1],x:v[2],y:v[3],hp:v[4],maxHp:v[5],intent:v[6],status:v[7],treasureIds:v[8]?v[8].split(','):[],treasureId:undefined}));});
 restorePresentation(b,current.parts);
 if(b.siege?.gate&&current.gateHp!==null)b.siege.gate.hp=current.gateHp;
 for(const [id,hp]of current.buildings){const building=b.buildings?.find(x=>x.id===id);if(building)building.hp=hp;}
 return b;
}
export function validateCampaignRecording(r,fail){
 if(r.replay===undefined)return;
 const recording=r.replay,integer=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max;
 fail(recording?.version===2&&Array.isArray(recording.frames)&&recording.frames.length>0&&recording.frames.length<=r.battle.maxTicks+1,'战场回放记录无效');
 for(const [index,frame]of recording.frames.entries()){
  fail(frame.tick===index&&frame.tick<=r.battle.tick&&Array.isArray(frame.units)&&frame.units.length<=Object.keys(r.templates).length,'战场回放时间无效');
  fail(frame.effects===undefined||Array.isArray(frame.effects)&&frame.effects.every(e=>e&&typeof e==='object'&&!Array.isArray(e)),'战场回放事件无效');
  fail(frame.visual===undefined||Array.isArray(frame.visual)&&frame.visual.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&row[1]&&typeof row[1]==='object'),'战场回放演出无效');
  const ids=new Set();
  for(const v of frame.units){
   fail(Array.isArray(v)&&v.length===9&&Object.hasOwn(r.templates,v[0])&&!ids.has(v[0])&&v[1]===r.templates[v[0]].side&&Number.isInteger(v[2])&&v[2]>=-1&&v[2]<14&&Number.isInteger(v[3])&&v[3]>=-1&&v[3]<8&&integer(v[4],v[5])&&integer(v[5],1e9)&&v[5]>0&&integer(v[6],100)&&['active','reserve','defeated','withdrawn'].includes(v[7])&&typeof v[8]==='string'&&validTreasureLoadout({treasureIds:v[8]?v[8].split(','):[]}),'战场回放部队无效');
   ids.add(v[0]);
  }
  fail(frame.gateHp===undefined||frame.gateHp===null||integer(frame.gateHp,1e9),'战场回放城防无效');
  fail(frame.buildings===undefined||Array.isArray(frame.buildings)&&frame.buildings.length<100&&frame.buildings.every(v=>Array.isArray(v)&&v.length===2&&r.battle.buildings?.some(b=>b.id===v[0])&&integer(v[1],1e9)),'战场回放设施无效');
 }
 fail(recording.frames.at(-1).tick===r.battle.tick,'战场回放记录不完整');
}
