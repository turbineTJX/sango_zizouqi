import {actionStyle} from './officer-strategy.mjs';
import {hasStrategicTrait} from './strategic-traits.mjs';

// Methods decide between feasible jobs. They never increase an officer's stats
// or override a city's priorities, spending limits or existing commitments.
const policies={
 1:{name:'节用',description:'偏重节支与救灾',prefers:(d,p)=>!p.cost||['rescue','discount','reassure','heal'].includes(d.kind)},
 2:{name:'兴建',description:'偏重建设与长期经营',prefers:d=>['build','effect','research','repair'].includes(d.kind)},
 3:{name:'备战',description:'偏重征训与储备',prefers:d=>['prepare','recruit','grain','heal'].includes(d.kind)||['build_granary','build_drill','build_walls','build_barracks'].includes(d.id)},
 4:{name:'速办',description:'偏重现钱与应急事务',prefers:d=>['cash','trade','disaffect'].includes(d.kind)||['urgent','rush','mobilize'].includes(d.id)}
};
export const administrationStyle=u=>policies[actionStyle(u)];

// Preview and execution use the same weights. Only execution takes a draw.
// Every ten points double the relative weight. Subtract the largest score
// before exponentiating so even a very strong specialist has a finite weight.
export function domesticWorkChoices(options,actions,actor,governor,hasSpecialty){
 if(!options.length)return [];
 const personal=administrationStyle(actor),policy=administrationStyle(governor);
 const urgent=options.filter(p=>p.urgent);
 const choices=(urgent.length?urgent:options).map(p=>{
  const d=actions[p.key];
  const value=p.score+(hasSpecialty(d,p)?14:0)+(personal?.prefers(d,p)?5:0)+(policy?.prefers(d,p)?9:0);
  return {pick:p,value};
 }).sort((a,b)=>b.value-a.value);
 let total=0;
 for(const choice of choices){
  choice.weight=2**((choice.value-choices[0].value)/10);
  total+=choice.weight;
 }
 return choices.map(({pick,weight})=>({pick,probability:weight/total}));
}
export function chooseDomesticWork(choices,draw){
 for(const {pick,probability} of choices){
  if(draw<probability)return pick;
  draw-=probability;
 }
 return choices.at(-1)?.pick??null;
}

// Only compare candidates that have passed contact, visibility and slot checks.
// A new acquaintance may never displace an existing project.
export function chooseTalentContact(candidates,relation){
 const first=candidates[0];
 if(!first)return;
 let best=first,score=-Infinity;
 for(const p of candidates){
  if(!!p.progress!==!!first.progress||p.score<first.score-12)break;
  const value=p.score+Math.max(-12,Math.min(12,(relation(p.id)-50)*.4));
  if(value>score){best=p;score=value;}
 }
 return best;
}

export function scoutMethod(u){
 if(hasStrategicTrait(u,'surveyRoad'))return 'both';
 if(hasStrategicTrait(u,'seekPeers'))return 'site';
 return u.intellect>=Math.max(u.leadership||0,u.force||0)?'site':'road';
}
export const scoutMethodName=u=>({site:'驻点留探',road:'沿路设哨',both:'沿途踏勘'})[scoutMethod(u)];
export const specialistSight=(u,siteId)=>['both',siteId?'site':'road'].includes(scoutMethod(u));
