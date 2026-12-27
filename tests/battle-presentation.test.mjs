import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleBattleActions,placeBattleCaptions,observedUnitAction,battleActionKind,tacticHighlights} from '../battle-presentation.mjs';

const hit=(from,to,extra={})=>({from,to,label:'普攻',damage:100,skill:false,fromX:3,fromY:2,x:4,y:2,...extra});
test('the headline uses a single observed recipient and counts neither failed effects nor repeated totals',()=>{
 const outcome=[{id:'a',damage:200,changes:['混乱未成功（成功率 60%）']},
  {id:'b',absorbed:75,changes:['眩晕免疫（成功率 40%）']},
  {id:'c',damage:50,changes:['混乱（2回合）：无法行动']}];
 const events=[hit('x','a',{outcome}),hit('x','a'),hit('x','b',{damage:0}),hit('x','c'),hit('x','d',{concealedTarget:true})];
 assert.deepEqual(tacticHighlights(events).map(r=>[r.id,r.amount,r.detail]),[
  ['c','损兵 50','混乱'],['a','损兵 200',''],['b','吸收 75','']]);
});
test('action choreography preserves recorded order and separates a skill from preceding attacks and following responses',()=>{
 const events=[hit('a','b'),hit('c','b'),hit('hero','b',{skill:true,label:'名将战法'}),hit('b','a')],before=JSON.stringify(events);
 const actions=scheduleBattleActions(events,{speed:4,isMajor:es=>es[0].skill});
 assert.deepEqual(actions.map(a=>a.events[0].from),['a','c','hero','b']);
 assert.ok(actions[1].start>actions[0].start);
 assert.ok(actions[2].start>=Math.max(actions[0].end,actions[1].end));
 assert.ok(actions[3].start>=actions[2].end);
 assert.ok(actions.every(a=>a.duration>0));assert.ok(actions[2].duration>=1400);
 assert.equal(JSON.stringify(events),before);
});
test('a multi-target skill and actual link share one window while a retaliation stays separate',()=>{
 const events=[hit('hero','a',{skill:true,label:'横扫'}),hit('hero','b',{skill:true,label:'横扫'}),hit('hero','a',{skill:true,label:'二连携',damage:0,combo:{level:2}}),hit('a','hero',{label:'反击',ongoing:true})];
 const actions=scheduleBattleActions(events,{isMajor:es=>es.some(e=>e.combo)});
 assert.equal(actions.length,2);assert.equal(actions[0].events.length,3);assert.equal(actions[1].events[0].label,'反击');
 assert.ok(actions[1].start>=actions[0].end);
});
test('dense identity flags stay local even when avoiding every overlap is impossible',()=>{
 const entries=Array.from({length:12},(_,i)=>({id:'unit-'+i,x:240+(i%4)*46,y:90+Math.floor(i/4)*42,width:76,height:38}));
 const placed=placeBattleCaptions(entries,700,360);
 for(const p of placed.values())assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=700&&p.y+p.height<=360);
 for(const e of entries){const p=placed.get(e.id);assert.ok(Math.hypot(p.x+p.width/2-e.x,p.y+p.height/2-e.y)<700/14.5,'name remains within one hex of its own soldier');}
 assert.deepEqual(placeBattleCaptions(entries,700,360),placed);
});

test('compact bars sit just above the model top and stay within the map at its edge',()=>{
 const entries=[{id:'a',x:120,y:140,headY:80,width:41,height:14},{id:'b',x:310,y:230,headY:158,width:36,height:12}];
 const placed=placeBattleCaptions(entries,700,360);
 for(const e of entries){const p=placed.get(e.id);assert.equal(p.y+e.height,e.headY-2);assert.equal(p.x+e.width/2,e.x);}
 const edge=placeBattleCaptions([{id:'edge',x:18,y:8,headY:-12,width:36,height:12}],700,360).get('edge');
 assert.ok(edge.x>=2&&edge.y>=2&&edge.x+36<=698&&edge.y+12<=358);
});

test('mobile flags remain associated with actual soldier centers after resizing and crowding',()=>{
 const entries=Array.from({length:12},(_,i)=>({id:'mobile-'+i,x:70+i%4*32,y:60+Math.floor(i/4)*28,width:54,height:28}));
 const stale=new Map(entries.map(e=>[e.id,{x:e.x+90,y:e.y+120}]));
 const placed=placeBattleCaptions(entries,474,236,stale);
 for(const e of entries){const p=placed.get(e.id);assert.ok(Math.hypot(p.x+p.width/2-e.x,p.y+p.height/2-e.y)<33,'cannot drift two or three mobile rows');}
});
test('leftmost portraits clear the bond dock on a short landscape field',()=>{
 const entries=[{id:'left',x:40,y:82,headY:55,width:85,height:40,portraitWidth:40}];
 const p=placeBattleCaptions(entries,667,293,new Map(),{top:38,left:52}).get('left');
 assert.equal(p.x,52);
 assert.equal(p.y,38);
});
test('compact portrait and both gauges stay separate in the crowded Guandu starting ranks',()=>{
 const entries=[[196,121],[119,121],[81,121],[157,121],[196,55],[234,121],[177,88]].map(([x,y],i)=>({
  id:'rank-'+i,x:x-43,y,headY:y-16,width:40,height:52,portraitWidth:40
 }));
 const place=list=>placeBattleCaptions(list,555,276,new Map(),{top:65,left:9});
 const result=place(entries);
 assert.deepEqual(result,place([...entries].reverse()));
 for(const [id,p]of result){
  assert.ok(p.x>=9&&p.y>=65&&p.x+p.width<=555&&p.y+p.height<=276);
  for(const [other,q]of result)if(id!==other)assert.ok(Math.abs(p.x-q.x)>=40||Math.abs(p.y-q.y)>=52);
 }
});
test('large portraits keep their full face below the header and inside the viewport',()=>{
 const entries=[{id:'upper',x:120,y:55,headY:12,width:77,height:40},{id:'edge',x:680,y:310,headY:285,width:77,height:40}];
 const placed=placeBattleCaptions(entries,700,344,new Map(),{top:42});
 for(const p of placed.values())assert.ok(p.y>=42&&p.y+p.height<=342&&p.x>=2&&p.x+p.width<=698);
 assert.deepEqual(placed,placeBattleCaptions(entries,700,344,placed,{top:42}));
});
test('hovered intentions use observable events and movement, and never name a hidden enemy',()=>{
 const own={id:'a',side:0,status:'active',name:'我将',action:'接近敌将'},foe={id:'b',side:1,status:'active',name:'敌将',statuses:{}};
 const b={tick:3,sides:[{units:[own]},{units:[foe]}],effects:[]},before=JSON.stringify(b);
 assert.equal(observedUnitAction(b,own).targetId,'b');assert.equal(JSON.stringify(b),before);
 b.effects=[hit('a','b')];assert.equal(observedUnitAction(b,own).text,'攻击');
 foe.statuses.stealth={until:10};assert.equal(observedUnitAction(b,own).targetId,undefined);assert.equal(observedUnitAction(b,own).targetName,undefined);
});
test('support, shielding and successful or resisted control keep their real visual roles',()=>{
 assert.equal(battleActionKind(hit('a','b',{healing:100,damage:0})),'heal');
 assert.equal(battleActionKind(hit('a','a',{text:'护盾 +200',damage:0})),'shield');
 assert.equal(battleActionKind(hit('a','b',{resolution:{effect:'confuse',success:false}})),'control');
});

test('a full routine exchange fits one beat and preserves impact order at every speed',()=>{
 const events=Array.from({length:12},(_,i)=>hit('u'+i,'target',{skill:i%3===0,label:i%3===0?'小战法':'普攻'})),before=JSON.stringify(events);
 for(const speed of [.5,1,2,4]){
  const actions=scheduleBattleActions(events,{speed});
  assert.ok(Math.max(...actions.map(a=>a.end))<=700/speed,'routine casts must not serialize a full frontline');
  for(let i=1;i<actions.length;i++){
   assert.ok(actions[i].start<actions[i-1].end);
   assert.ok(actions[i].start+actions[i].duration*.52>actions[i-1].start+actions[i-1].duration*.52);
  }
  assert.equal(actions[0].duration*speed,480);
 }
 assert.equal(JSON.stringify(events),before);
});
test('crowded flags at board edges stay near their soldiers instead of occupying distant empty gaps',()=>{
 const entries=Array.from({length:12},(_,i)=>({id:'u'+i,x:600-i%3*28,y:285-Math.floor(i/3)*19,width:76,height:43}));
 const placed=placeBattleCaptions(entries,640,320);
 for(const e of entries){const p=placed.get(e.id),anchor={x:Math.min(640-e.width-2,Math.max(2,e.x-e.width/2)),y:Math.min(320-e.height-2,Math.max(2,e.y))};
  assert.ok(Math.hypot(p.x-anchor.x,p.y-anchor.y)<=90,'a caption cannot become the identity of a distant soldier');
  assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=640&&p.y+p.height<=320);
 }
 assert.deepEqual(placeBattleCaptions([...entries].reverse(),640,320),placed);
});
