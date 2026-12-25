// Reproducible formations, using the same officers, drafts, placement and
// commands available in standalone battles. No forced casts or combat edits.
import assert from 'node:assert/strict';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {deployUnit,issueCommand} from '../engine.mjs';
import {xiapiCompany} from './xiapi-player-lab.mjs';

const teams={
 fire:[
  ['周瑜 陆逊 程普 黄盖 韩当 徐盛','crossbow archer baier baier spear spear','33 32 43 42 44 45'],
  ['曹洪 于禁 李典 曹彰 徐晃 韩浩','halberd halberd halberd halberd archer crossbow','43 42 44 41 45 46'],
 ],
 control:[
  ['陈宫 高顺 张辽 宋宪 侯成 臧霸','crossbow baier tigerCavalry spear crossbow crossbow','33 43 41 44 34 32'],
  ['曹洪 于禁 李典 曹彰 徐晃 韩浩','spear spear spear spear archer crossbow','43 42 44 41 45 46'],
 ],
 charge:[
  ['张辽 李典 乐进 于禁 蔡琰 小乔','tigerCavalry spear spear spear crossbow crossbow','40 43 44 45 46 33'],
  ['潘璋 丁奉 蒋钦 朱然 凌统 陈武','longbow archer archer spear spear spear','40 41 42 44 45 46'],
 ],
};
export function momentGame(key,{seed=8913,side=0,concentrate=key==='charge'}={}){
 if(key==='fury')return xiapiCompany(undefined,{sixth:'zang'});
 const total=key==='charge'?18000:30000;
 const squads=teams[key].map(([names,types],j)=>names.split(' ').map((name,i)=>({
  id:OFFICER_CATALOG.find(o=>o.name===name).id,type:types.split(' ')[i],level:8,first:true,retreatAt:null,
  troops:total/6+(j===0&&concentrate?[2000,0,0,0,-1000,-1000][i]:0),
 })));
 const state=generateBattle({seed,terrain:'land',mapId:'plain-open',battleKind:'field',limit:480,ownTeam:squads[side],enemyTeam:squads[1-side]});
 for(const [j,units] of squads.entries()){
  const positions=teams[key][j][2].split(' '),facing=j===0?side:1-side;
  for(const [i,u] of units.entries()){
   const [x,y]=Array.from(positions[i],Number);
   assert.equal(deployUnit(state.battle,u.id,facing?13-x:x,y,facing),null);
  }
 }
 return state;
}

// Coordinates in the engine are zero-based. No command is issued in the
// three custom examples. The enemy uses its regular command AI throughout.
export const xiapiOrders=[[33,'disrupt',6,5],[57,'swift',3,3],[81,'disrupt',6,5],[105,'swift',3,3],[129,'disrupt',4,3]];
export function playXiapiOrder(b){
 const order=xiapiOrders.find(([tick])=>tick===b.tick);
 if(!order)return false;
 const [,key,x,y]=order;
 assert.equal(issueCommand(b,key,{x,y,rotation:0}),null);
 return true;
}
