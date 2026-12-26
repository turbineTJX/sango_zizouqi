// Reproducible formations, using the same officers, drafts, placement and
// commands available in standalone battles. No forced casts or combat edits.
import assert from 'node:assert/strict';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {deployUnit,issueCommand} from '../engine.mjs';
import {xiapiCompany,XIAPI_IDS} from './xiapi-player-lab.mjs';

const teams={
 melee:[
  ['吕布 张辽 高顺 陈宫 貂蝉 臧霸','tigerCavalry tigerCavalry baier crossbow crossbow crossbow','41 40 43 33 32 31'],
  ['关羽 张飞 刘备 赵云 黄忠 诸葛亮','tigerCavalry baier spear tigerCavalry longbow crossbow','41 42 43 44 32 33'],
 ],
 fire:[
  ['周瑜 陆逊 程普 黄盖 韩当 徐盛','crossbow archer baier baier spear spear','33 32 43 42 44 45'],
  ['曹洪 于禁 李典 曹彰 徐晃 韩浩','halberd halberd halberd halberd archer crossbow','43 42 44 41 45 46'],
 ],
 control:[
  ['陈宫 高顺 张辽 宋宪 侯成 臧霸','crossbow baier tigerCavalry spear crossbow crossbow','33 43 41 44 34 32'],
  ['曹洪 于禁 李典 曹彰 徐晃 韩浩','spear spear spear spear archer crossbow','43 42 44 41 45 46'],
 ],
 support:[
  ['陈宫 高顺 吕布 张辽 貂蝉 大乔','crossbow baier tigerCavalry tigerCavalry crossbow crossbow','41 43 32 40 33 31'],
  ['关羽 张飞 刘备 赵云 黄忠 诸葛亮','tigerCavalry baier spear tigerCavalry longbow crossbow','41 42 43 44 32 33'],
 ],
 charge:[
  ['张辽 李典 乐进 于禁 蔡琰 小乔','tigerCavalry spear spear spear crossbow crossbow','40 43 44 45 46 33'],
  ['潘璋 丁奉 蒋钦 朱然 凌统 陈武','longbow archer archer spear spear spear','40 41 42 44 45 46'],
 ],
};
export function momentGame(key,{seed,side=0,concentrate=key==='charge',opposition,leadTroops,sixth='zang',south=false,scheme=false}={}){
 if(key==='fury'){
  const s=xiapiCompany(seed,{sixth});
  if(south)for(const [k,x,y] of [['lu',4,6],['liao',4,7],['gao',4,4],['chen',3,4],['diao',3,5],[sixth,3,6]])
   assert.equal(deployUnit(s.battle,XIAPI_IDS[k],x,y),null);
  return s;
 }
 const {draft,positions}=momentField(key,{seed,side,concentrate,opposition,leadTroops,scheme});
 const state=generateBattle(draft);
 for(const [facing,team] of [draft.ownTeam,draft.enemyTeam].entries()){
  for(const [i,u] of team.entries()){
   const [x,y]=Array.from(positions[facing][i],Number);
   assert.equal(deployUnit(state.battle,u.id,facing?13-x:x,y,facing),null);
  }
 }
 return state;
}

// Separate the army drafts from the two hand-placed lines used in the
// position-only experiment. A player vs CPU game only places the human line.
export function momentField(key,{seed=8913,side=0,concentrate=key==='charge',opposition,leadTroops,scheme=false}={}){
 const own=key==='fire'&&scheme?
  ['周瑜 陆逊 陈宫 黄盖 庞统 法正','crossbow archer baier baier crossbow crossbow','42 32 43 33 34 35']:teams[key][0];
 const matchup=[own,teams[opposition??key][1]];
 const total=key==='charge'?18000:30000;
 // Transfer 1,000 at a time from the back of the roster. Both sides
 // keep the same total, including the all-in 8,000 v 3,000 charge.
 const transfer=leadTroops===undefined?(concentrate?2:0):(leadTroops-total/6)/1000;
 assert.ok(Number.isInteger(transfer)&&transfer>=0&&transfer<=5);
 const squads=matchup.map(([names,types],j)=>names.split(' ').map((name,i)=>({
  id:OFFICER_CATALOG.find(o=>o.name===name).id,type:types.split(' ')[i],level:8,first:true,retreatAt:null,
  troops:total/6+(j===1?0:i===0?1000*transfer:i>=6-transfer?-1000:0),
 })));
 return {draft:{seed,terrain:'land',mapId:'plain-open',battleKind:'field',limit:480,ownTeam:squads[side],enemyTeam:squads[1-side]},
  positions:[side,1-side].map(i=>matchup[i][2].split(' '))};
}

// Coordinates in the engine are zero-based.
export const xiapiOrders=[[33,'disrupt',6,5],[57,'swift',3,3],[81,'disrupt',8,4],[108,'swift',3,3]];
export const caoXingOrders=[[26,'disrupt',7,5],[51,'swift',3,3],[76,'disrupt',9,2],[101,'swift',4,3],[126,'disrupt',6,2],[153,'swift',4,4]];
export function playXiapiOrder(b,orders=xiapiOrders){
 const order=orders.find(([tick])=>tick===b.tick);
 if(!order)return false;
 const [,key,x,y]=order;
 assert.equal(issueCommand(b,key,{x,y,rotation:0}),null);
 return true;
}
