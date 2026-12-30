import {actionStyle} from './officer-strategy.mjs';
import {FACTION_STRATEGIES} from './ai-policy/faction-methods.mjs';
import {DIPLOMACY_GOALS} from './data/design/diplomacy-rules.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {mapNode} from './map-node-data.mjs';
import {playerFaction} from './player-faction.mjs';
import {factionLord} from './faction-lord.mjs';
import {cityPersonnel,residentOfficer} from './city-personnel.mjs';
import {scoutTargets} from './scouting-state.mjs';

export const policyFields={approach:'用兵方针',goal:'战略目标',domestic:'内政补缺',people:'人事调配',envoy:'外交目标',partner:'重点势力',scout:'侦察方向'};
export const objectiveName=(s,g)=>{
 const name=g.targetCity&&mapNode(s,g.targetCity)?.name;
 return {capture:'进取'+name,defend:'保卫'+name,peace:'向'+FACTIONS[g.targetFaction]?.name+'求和',develop:'发展生产',recover:(name||'')+'休养整补'}[g.kind];
};
export const goalKey=g=>[g.kind,g.targetCity||g.targetFaction||''].join('/');
export function councilTerms(s){
 const c=s.campaign,policy=c.diplomacy.policies[playerFaction(s)];
 return {approach:'balanced',goal:'auto',domestic:'current',people:'auto',scout:'auto',...c.council?.terms,
  envoy:c.council?.terms.envoy==='none'?'none':policy.goal,partner:policy.target||'auto'};
}
export function validCouncilRecord(s){
 const c=s.campaign,m=c.council;if(m===undefined)return true;
 const t=m?.terms;
 if(!c.scenarioId||c.allAI||!t||!Number.isSafeInteger(m.day)||m.day<1||m.day>c.day||Object.keys(t).length!==Object.keys(policyFields).length)return false;
 const inSet=(v,opts)=>typeof v==='string'&&opts.includes(v);
 const cities=s.cities.map(c=>c.id),factions=Object.keys(c.diplomacy.policies);
 return inSet(t.approach,Object.keys(FACTION_STRATEGIES))&&inSet(t.domestic,['current','none',...Object.keys(DIRECTIONS)])&&
  inSet(t.envoy,['none',...Object.keys(DIPLOMACY_GOALS)])&&inSet(t.partner,['auto',...factions])&&
  inSet(t.people,['none','local','auto',...cities])&&inSet(t.scout,['none','auto',...cities])&&
  inSet(t.goal,['auto','develop/','recover/',...cities.flatMap(id=>['capture/'+id,'defend/'+id,'recover/'+id]),...factions.map(id=>'peace/'+id)]);
}

// Freeze the audience before drafting departures. Never use the capital as
// a substitute for the ruler's physical position.
export function councilSeat(s){
 const f=playerFaction(s),id=factionLord(s,f),lord=residentOfficer(s,id);
 if(lord?.faction===f&&!lord.unit.scouting){
  const city=s.cities.find(c=>c.id===lord.location&&c.owner===f);
  if(city)return {id,place:city.name,officers:cityPersonnel(s,city.id).filter(o=>o.faction===f&&o.unit.id!==id&&!o.unit.scouting).map(o=>o.unit)};
 }
 const army=s.armies.find(a=>!a.disbanded&&a.faction===f&&a.units.some(u=>u.id===id&&!u.mission&&!u.scouting));
 if(army)return {id,place:army.name+' · 行营',officers:army.units.filter(u=>u.id!==id&&!u.mission&&!u.scouting)};
 return {id,place:'君主在外',officers:[]};
}
export function policyChoices(s,fronts){
 const f=playerFaction(s),own=s.cities.filter(c=>c.owner===f),reachable=new Set();
 for(const c of own)for(const n of scoutTargets(s,c.id))if(n.units&&n.owner!==f)reachable.add(n.id);
 return {
  approach:Object.fromEntries(Object.entries(FACTION_STRATEGIES).map(([k,v])=>[k,v.name])),
  goal:{auto:'随方针推荐',...Object.fromEntries(fronts.map(g=>[goalKey(g),objectiveName(s,g)]))},
  domestic:{current:'沿用优先级',...Object.fromEntries(Object.entries(DIRECTIONS).map(([k,v])=>[k,v+'优先'])),none:'不补缺'},
  people:{auto:'全境调配',local:'仅补太守',none:'不调配',...Object.fromEntries(own.map(c=>[c.id,'充实'+c.name]))},
  envoy:{...DIPLOMACY_GOALS,none:'不增派使臣'},
  partner:{auto:'不指定',...Object.fromEntries([...new Set(s.cities.map(c=>c.owner))].filter(k=>k!==f&&k!=='neutral'&&FACTIONS[k]).map(k=>[k,FACTIONS[k].name]))},
  scout:{auto:'随军情安排',none:'不增派斥候',...Object.fromEntries([...reachable].map(id=>[id,'查探'+mapNode(s,id).name]))}
 };
}

// Each objection changes exactly one of the same controls the ruler sees.
// Personality selects a different priority, not a guaranteed improvement.
export function councilObjections(s,seat,choices,terms,goal){
 const seed=(s.seed+Math.imul(s.campaign.day,7919))>>>0;
 const rank=u=>[...u.id].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,seed);
 const officers=seat.officers.map(u=>({u,n:rank(u)})).filter(o=>o.n%4!==0).sort((a,b)=>a.n-b.n||a.u.id.localeCompare(b.u.id));
 const issues=[],used=new Set();
 for(const {u,n} of officers){
  const martial=u.leadership+u.force>=u.politics+u.intellect,prudent=actionStyle(u)<=2;
  const fronts=Object.keys(choices.goal).filter(k=>k!=='auto'&&k!==goalKey(goal));
  const other=fronts.find(k=>prudent?!k.startsWith('capture/'):k.startsWith('capture/'))||fronts[0];
  const goalReason={develop:'先扩田兴市，来日出兵才有余力。',recover:'请先补足城中所缺，安顿伤兵。',capture:'宜趁机进取，久守恐使敌军坐大。',defend:'眼下敌军压境，守住城池要紧。',peace:'多线用兵难以持久，宜先议和。'}[other?.split('/')[0]];
  const plans=[
   ['goal',other,goalReason],
   ['approach',prudent?'guard':martial?'rush':'link',prudent?'留兵守境，方能应变。':martial?'用兵贵速，迟则生变。':'宜先贯通各地，便于接济。'],
   ['domestic',martial?'military':u.politics>=u.intellect?'agriculture':'technology',martial?'兵须平时整备，临敌难以成军。':u.politics>=u.intellect?'仓廪充实，方可久战。':'研制虽缓，日后必有裨益。'],
   ['people',terms.people==='auto'?'local':'auto',terms.people==='auto'?'调动过多，恐误各地事务。':'何不调有余之人，补各城之缺？'],
   ['scout',goal.kind==='capture'&&choices.scout[goal.targetCity]?goal.targetCity:'auto','军情易变，请先探明道路与守军。'],
   ['envoy','friendship','先遣使修好，日后更易商议。']
  ];
  const first=n%plans.length;
  const picked=[...plans.slice(first),...plans.slice(0,first)].find(([key,value])=>value&&Object.hasOwn(choices[key],value)&&!used.has(key)&&terms[key]!==value);
  if(!picked)continue;
  const [key,value,reason]=picked;
  issues.push({officerId:u.id,key,value,reason});used.add(key);
  if(issues.length===3)break;
 }
 return issues;
}
