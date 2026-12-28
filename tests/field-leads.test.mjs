import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {s11Lineups} from '../data/design/s11-lineups.mjs';
import {LEAD_TYPES,LEAD_OFFICERS} from '../data/design/field-leads.mjs';
import {prepareLineup,plans} from '../scripts/player-lineups.mjs';
import {playOrder} from '../scripts/audit-player-lineups.mjs';
import {issueLead,leadOptions,leadWindow,officerLead,stepBattle,lockDeployment,validateSave} from '../engine.mjs';
import {supportsLeads,automaticLead,leadEffectText} from '../field-leads.mjs';
import {shieldAmount} from '../battle-status-effects.mjs';
import {isHighlightedAbility} from '../ability-cues.mjs';
import {leadPicker} from '../field-lead-view.mjs';
import {personalBondsMarkup} from '../bond-display.mjs';

const scenarios=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
const library=s=>nationalScenario(s.id).customDocument.officerLibrary;
const lib=library(scenarios[0]),examples=s11Lineups(lib.officers);
function fixture(key,tick,run){
 const p=examples.find(x=>x.key===key);
 const officers=lib.officers.filter(o=>p.roster.some(u=>u.id===o.id)).map(o=>({...o,relations:emptyRelations()}));
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const state=prepareLineup(p,88103).player,b=state.battle;
  if(tick!==null)assert.equal(lockDeployment(b),null);
  for(let i=0;i<tick;i++){stepBattle(b);playOrder(b,p);}
  run(b,state);
 });
}
const available=(b,side=0)=>leadOptions(b,side).filter(p=>!p.reason);
const find=(b,name)=>leadOptions(b).find(p=>p.actor.name===name);

test('all six SP11 editions reward the same 125 officers, with 4–6 possible leaders in every opening',()=>{
 const ids=Object.values(LEAD_OFFICERS).flat().map(([id])=>id);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of ids.filter(key=>!/^\d/.test(key)))assert.ok(OFFICER_BY_ID[id],id);
 assert.equal(scenarios.length,6);
 for(const scenario of scenarios){
  const l=library(scenario);
  withOfficerLibrary(l,()=>{
   const leaders=l.officers.filter(o=>officerLead(o.id));
   assert.equal(leaders.length,125,scenario.name);
   assert.equal(leaders.filter(o=>!officerTemplate(o.id).counterpart).length,90);
   const entries=s11Lineups(l.officers);
   assert.equal(entries.length,64);
   for(const p of entries)assert.ok(p.roster.slice(0,6).filter(o=>officerLead(o.id)).length>=4,p.name);
  });
 }
 const other=structuredClone(lib);
 other.officers.find(o=>o.id==='s11-653').name='另一个人';
 withOfficerLibrary(other,()=>assert.equal(officerLead('s11-653'),undefined));
 assert.equal(officerLead('s11-653'),undefined);
});

test('loading a scenario library does not add orders to an ordinary Three Kingdoms match',()=>{
 const b=prepareLineup(plans[0],88103).player.battle;
 assert.equal(lockDeployment(b),null);
 withOfficerLibrary(lib,()=>{
  assert.equal(supportsLeads(b),false);
  assert.deepEqual(leadOptions(b),[]);
  const prior=structuredClone(b);
  assert.ok(issueLead(b,b.sides[0].units[0].id));
  assert.deepEqual(b,prior);
  for(let i=0;i<12;i++)stepBattle(b,{aiSides:[0,1]});
  for(const army of b.sides)assert.equal(army.field.leads,undefined);
 });
});

test('preview and rejection spend nothing, both armies follow the same clock, and one officer cannot take both orders',()=>fixture('tao',null,(b,state)=>{
 const key='s11-653';
 assert.match(personalBondsMarkup(b.sides[0].units.find(u=>u.id===key),b),/领战 · 撼山难/);
 assert.match(issueLead(b,key),/军议/);
 assert.equal(lockDeployment(b),null);
 const step=x=>stepBattle(x,{aiSides:[]});
 for(let i=0;i<3;i++){
  assert.equal(leadWindow(b).wait,3-i);
  assert.ok(issueLead(b,key));
  assert.equal(automaticLead(b,1),undefined);
  step(b);
 }
 const before=structuredClone(b),p=find(b,'岳飞');
 const choice=leadPicker(b,key,()=>'<i></i>');
 assert.ok(choice.body.includes('撼山难'));
 assert.ok(choice.footer.includes('命岳飞领战'));
 assert.ok(issueLead(b,key,1));assert.ok(issueLead(b,'fake'));
 assert.deepEqual(b,before);
 const enemy=available(b,1)[0];
 assert.ok(enemy);
 assert.equal(issueLead(b,enemy.actor.id,1),null);
 assert.equal(leadWindow(b).left,2);
 assert.equal(issueLead(b,key),null);
 assert.equal(leadWindow(b).wait,15);
 const second=leadOptions(b).find(o=>o.actor.id!==key).actor.id;
 assert.match(issueLead(b,second),/再等/);
 assert.match(issueLead(b,key),/已领战/);
 assert.ok(p.effects.length);
 const copy=validateSave(structuredClone(state)).battle;
 for(let i=0;i<15;i++){step(b);step(copy);}
 assert.deepEqual(copy,b);
 assert.equal(leadWindow(b).wait,0);
 assert.ok(issueLead(b,key));
 assert.equal(issueLead(b,available(b)[0].actor.id),null);
 assert.equal(leadWindow(b).left,0);
 assert.deepEqual(available(b),[]);
 validateSave(structuredClone(state));
 for(const corrupt of [r=>r[1].tick--,r=>r[1].id=key,r=>r[0].tick=2,r=>r.push(r[1]),r=>r[0].targets=[enemy.actor.id],r=>r[0].targets.fill(key)]){
  const bad=structuredClone(state);corrupt(bad.battle.sides[0].field.leads);
  assert.throws(()=>validateSave(bad));
 }
}));

test('same position offers a solo attack, four shields, three smaller shields with intent and two distinct interrupts',()=>fixture('tao',5,(b,state)=>{
 const yang=find(b,'杨再兴'),yue=find(b,'岳飞'),liu=find(b,'刘錡');
 assert.equal(yang.effects.length,1);
 assert.equal(yang.effects[0].shield,960);
 assert.deepEqual(yue.effects.map(e=>e.shield),[1600,1200,800,800]);
 assert.equal(liu.effects.length,3);
 assert.ok(liu.effects.every(e=>e.intent===16));
 assert.equal(find(b,'孙膑').effects.length,2);
 assert.equal(find(b,'张良').effects.length,1);
 const actual=b.effects.length;
 assert.equal(issueLead(b,yue.actor.id),null);
 assert.equal(b.effects.length-actual,4);
 for(const event of b.effects.slice(actual)){
  assert.equal(event.lead,true);assert.ok(isHighlightedAbility(event));assert.equal(event.label,'撼山难');
 }
 const target=yue.effects[0].t;
 assert.ok(shieldAmount(b,target)>=1600);
 validateSave(structuredClone(state));
 for(const corrupt of [b=>delete b.sides[0].field.leads,b=>b.effects.at(-1).label='背水一战',b=>b.sides[0].units.find(u=>u.id===target.id).statuses.shield.layers.at(-1).amount++]){
  const bad=structuredClone(state);corrupt(bad.battle);
  assert.throws(()=>validateSave(bad));
 }
}));

test('an out-of-date selection rechecks both officer and enemies, with no cost or hidden targeting',()=>fixture('tao',5,b=>{
 const actor=find(b,'孙膑').actor;
 for(const u of b.sides[1].units)if(u.status==='active')u.statuses.stealth={until:b.tick+8};
 assert.equal(find(b,'孙膑').effects.length,0);
 const digest=structuredClone(b);
 assert.ok(issueLead(b,actor.id));
 assert.deepEqual(b,digest);
 actor.withdrawing=true;
 assert.match(find(b,'孙膑').reason,/撤离/);
 actor.withdrawing=false;
 actor.field.turnedUntil=b.tick+3;
 assert.ok(issueLead(b,actor.id));
 assert.equal(leadWindow(b).left,2);
}));

test('catching a live windup interrupts it immediately and once, even on the save frame',()=>fixture('tao',12,(b,state)=>{
 const plan=find(b,'孙膑'),impact=plan.effects.find(e=>e.interrupt);
 assert.ok(impact?.t.tacticAim);
 assert.equal(issueLead(b,plan.actor.id),null);
 assert.equal(impact.t.tacticAim,null);
 const misses=x=>x.effects.filter(e=>e.from===impact.t.id&&e.missed&&e.text==='蓄势中断');
 assert.equal(misses(b).length,1);
 const copy=validateSave(structuredClone(state)).battle;
 stepBattle(copy);
 assert.equal(misses(copy).length,0);
}));

test('Bai Qi needs a pair of allies to pin a target, Huo Qubing covers separated riders only',()=>{
 fixture('family',10,b=>{
  const lead=find(b,'白起');
  assert.equal(lead.gain,0);
  assert.ok(lead.effects.some(e=>e.drain>0));
  assert.ok(find(b,'王贲').effects.every(e=>!e.drain));
  for(const u of b.sides[0].units)if(u!==lead.actor)u.withdrawing=true;
  assert.ok(find(b,'白起').effects.every(e=>!e.drain));
 });
 fixture('caoRide',8,b=>{
  const lead=find(b,'霍去病');
  assert.ok(lead.effects.some(e=>e.solo&&e.shield));
  assert.ok(find(b,'灌婴').effects.every(e=>!e.shield));
  const ally=b.sides[0].units.find(u=>u.name==='灌婴');
  ally.x=lead.actor.x-1;ally.y=lead.actor.y;
  assert.ok(find(b,'霍去病').effects.every(e=>!e.shield));
 });
});

test('all ten order types apply their preview to real armies and survive a save and continuation',()=>{
 const kinds=new Set();
 for(const [key,tick] of [['tao',5],['lu',9],['family',10],['fire',7],['halberds',13],['caoRide',8],['sima-veteran',14]])fixture(key,tick,(b,state)=>{
  for(const c of available(b)){
   const next=structuredClone(state),a=next.battle;
   const {d,effects,actor,gain}=find(a,c.actor.name);
   const intent=actor.intent;
   const before=effects.map(({t})=>({hp:t.hp,shield:shieldAmount(a,t),intent:t.intent}));
   assert.equal(issueLead(a,actor.id),null);
   assert.deepEqual(a.sides[0].field.leads[0].targets,effects.map(e=>e.t.id));
   kinds.add(d.kind);
   if(gain)assert.equal(actor.intent,intent+gain);
   for(const [i,e] of effects.entries()){
    const {t}=e;
    assert.ok(leadEffectText(e));
    if(e.intent)assert.equal(t.intent,before[i].intent+e.intent);
    if(e.reset)assert.equal(t.cooldown,0);
    if(e.heal)assert.equal(t.hp,before[i].hp+e.heal);
    if(e.shield)assert.equal(shieldAmount(a,t),before[i].shield+e.shield);
    if(e.drain)assert.equal(t.intent,before[i].intent-e.drain);
    if(e.fire)assert.equal(t.statuses.burn.amount,e.fireTotal);
    if(e.strip!==undefined)assert.ok(t.statuses.armorBreak.until>a.tick);
    if(e.steps){assert.equal(t.statuses.stun.until,a.tick+e.steps+1);assert.ok(!t.tacticAim);}
   }
   const copy=validateSave(structuredClone(next)).battle;
   stepBattle(a);stepBattle(copy);assert.deepEqual(a,copy);
  }
 });
 assert.deepEqual(kinds,new Set(Object.keys(LEAD_TYPES)));
});
