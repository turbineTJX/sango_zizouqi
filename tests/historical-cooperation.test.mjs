import './helpers/library-bonds.mjs';
import './helpers/library-orders.mjs';
import './helpers/library-tactics.mjs';
import {deployUnmarkedStarters} from './helpers/unmarked-deployment.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {newGame,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {snapshotTactic} from '../tactic-outcomes.mjs';
import {unitTactics,setStatus,shieldAmount} from '../tactics.mjs';
import {OFFICER_DESIGNS as O} from '../data/design/officers.mjs';
import {BOND_ASSIGNMENTS as A} from '../data/design/bond-assignments.mjs';
import {HISTORICAL_COOPERATIONS,HISTORICAL_RELATIONSHIPS,COOPERATION_GAME_REFERENCES} from '../data/design/historical-cooperation.mjs';
import {relationshipInfo,relationshipKey,setRelationshipType} from '../relationships.mjs';
import {primeTactic} from './helpers/prime-tactic.mjs';
import {sideBonds} from '../bonds.mjs';

const id=n=>Object.values(O).find(u=>u.name===n).id;
function scene(names,side=0){
 const own=names.map(([name,type,troops=1000])=>({id:id(name),type,troops,level:10,retreatAt:null}));
 const foe=['文聘','臧霸','王朗'].map(name=>({id:id(name),type:'spear',troops:5000,level:10,retreatAt:null}));
 const s=createScenario('custom-battle',1001,0,null,{seed:1001,mapId:'plain-open',terrain:'land',ownTeam:side?foe:own,enemyTeam:side?own:foe,battleKind:'field',shieldPercent:0}),b=s.battle;
 deployUnmarkedStarters(b);assert.equal(lockDeployment(b),null);
 for(const u of b.sides.flatMap(s=>s.units)){u.intent=0;u.cooldown=999;u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));setStatus(b,u,'root',999);}
 const us=b.sides[side].units,es=b.sides[1-side].units,coords=[[4,2],[4,3],[3,3],[3,2],[3,4]];
 us.forEach((u,i)=>Object.assign(u,{x:coords[i][0],y:coords[i][1]}));es.forEach((u,i)=>Object.assign(u,{x:i<2?5+i:12,y:i<2?3:7}));
 for(const a of us)for(const c of us)if(a!==c){const key=relationshipKey(a.id,c.id);s.relationshipTypes[key]='sworn';s.relationshipScores[key]=100;}
 b.relationshipTypes=structuredClone(s.relationshipTypes);b.relationshipScores=structuredClone(s.relationshipScores);
 return {s,b,us,es,side};
}
function cast(x,u,tactic){primeTactic(u,tactic);stepBattle(x.b);while(u.tacticAim&&!x.b.result)stepBattle(x.b);return x.b.effects.filter(e=>e.combo);}
const dealt=(x,u)=>x.b.effects.filter(e=>e.from===u.id&&e.skill).reduce((n,e)=>n+e.damage,0);
function control(x){const y=structuredClone(x);y.us=y.b.sides[y.side].units;y.es=y.b.sides[1-y.side].units;y.b.comboWindows=[];return y;}
function resume(x){const y=validateSave(structuredClone(x.s));for(let i=0;i<10&&!x.b.result;i++){stepBattle(x.b);stepBattle(y.battle);}assert.deepEqual(x.s,y);}

test('研究覆盖四类历代机制与26组关系，史实、演义、同军和婚姻改编分别注明',()=>{
 assert.equal(HISTORICAL_COOPERATIONS.length,26);
 assert.ok(COOPERATION_GAME_REFERENCES.filter(g=>g.kind==='官方机制').length===4);
 for(const row of HISTORICAL_COOPERATIONS){assert.ok(row.names.length>=2&&row.sources.length&&row.evidence&&row.mechanics);assert.ok(row.names.every(n=>Object.values(O).some(u=>u.name===n)));assert.ok(row.sources.every(u=>u.startsWith('https://zh.wikisource.org/')));}
 assert.match(HISTORICAL_COOPERATIONS.find(r=>r.names.includes('周仓')).basis,/演义/);
 assert.match(HISTORICAL_COOPERATIONS.find(r=>r.names.includes('陈到')).evidence,/不是固定/);
 assert.match(HISTORICAL_COOPERATIONS.find(r=>r.names.includes('李典')).evidence,/素不睦/);
 assert.match(HISTORICAL_COOPERATIONS.find(r=>r.names.includes('甘宁')).evidence,/杀父之怨/);
});

test('四对历史合作补入对称关系基准，玩家修改仍优先，既有亲属与厌恶不覆盖',()=>{
 for(const p of HISTORICAL_RELATIONSHIPS){const a=relationshipInfo(...p.ids),b=relationshipInfo(...p.ids.toReversed());assert.deepEqual(a,b);assert.equal(a.type,p.type);assert.equal(a.score,p.type==='liked'?70:65);const s=newGame();assert.equal(setRelationshipType(s,...p.ids,'disliked',10),null);assert.equal(relationshipInfo(...p.ids,s.relationshipScores,s.relationshipTypes).score,10);validateSave(s);}
 assert.equal(relationshipInfo(id('孙策'),id('周瑜')).type,'sworn');
 assert.equal(relationshipInfo(id('吕布'),id('张飞')).sourceType,'disliked');
});


test('历史关系仍参与战略用人，同队出招不按关系抽取连携伤害',()=>{
 for(const side of [0,1])for(const [name,type,tactic] of [['许褚','spear','thrust'],['典韦','halberd','cleave'],['郭嘉','archer','undermine']]){
  const x=scene([['曹操','spear',5000],[name,type]],side),y=control(x);
  const key=relationshipKey(y.us[0].id,y.us[1].id);
  y.b.relationshipScores[key]=0;y.b.relationshipTypes[key]='disliked';
  for(const v of [x,y]){
   assert.deepEqual(cast(v,v.us[0],'unique-cao'),[]);
   v.es.forEach(u=>u.intent=100);
   assert.deepEqual(cast(v,v.us[1],tactic),[]);
   assert.equal(v.us[1].tacticCasts[tactic],1);
   assert.deepEqual(v.b.comboWindows,[]);
  }
  assert.deepEqual(x.es,y.es);assert.equal(x.b.seed,y.b.seed);resume(x);
 }
});
test('新增三名辅助的两羁绊上限合法，邓芝廖化实际普攻供主将接续',()=>{
 assert.deepEqual(A[id('周仓')],{bondFinisher:1,bondCrusher:2});assert.deepEqual(A[id('廖化')],{bondMuster:1,bondSong:2});assert.deepEqual(A[id('邓芝')],{bondSong:2,bondAntiHorse:1});
 for(const side of [0,1])for(const [core,support,type,supportType] of [['关羽','廖化','cavalry','spear'],['赵云','邓芝','cavalry','archer']]){
  const x=scene([[core,type,5000],[support,supportType]],side);Object.assign(x.us[1],{x:4,y:3});x.us[0].intent=97;x.us[1].cooldown=0;stepBattle(x.b);
  assert.equal(x.us[0].intent,100);assert.ok(x.b.effects.some(e=>e.label==='战歌'&&e.from===x.us[1].id&&e.to===x.us[0].id&&e.intentGained===3));assert.deepEqual(sideBonds(x.b,side).bondSong,{points:2,tier:1});resume(x);
 }
});

test('周仓真实普攻破甲供关羽利用，陈到护卫确实保护受损赵云',()=>{
 for(const side of [0,1]){
  const x=scene([['关羽','cavalry',5000],['周仓','halberd']],side);x.us[0].x=3;x.us[0].y=3;x.us[1].x=4;x.us[1].y=3;
  let happened=false;for(let i=0;i<18&&!happened;i++){x.us[1].cooldown=0;stepBattle(x.b);happened=x.es.some(e=>e.statuses.armorBreak?.until>x.b.tick);}
  assert.ok(happened);Object.assign(x.us[0],{x:5,y:2});const y=control(x);y.es.forEach(u=>delete u.statuses.armorBreak);cast(x,x.us[0],'unique-person-99');cast(y,y.us[0],'unique-person-99');assert.ok(dealt(x,x.us[0])>dealt(y,y.us[0]));resume(x);
  const z=scene([['赵云','cavalry',5000],['陈到','spear']],side);Object.assign(z.us[0],{x:4,y:2,hp:2000,battleDamage:3000});Object.assign(z.us[1],{x:4,y:3});stepBattle(z.b);assert.equal(shieldAmount(z.b,z.us[0]),500);assert.equal(z.us[0].hp,2000);resume(z);
 }
});
