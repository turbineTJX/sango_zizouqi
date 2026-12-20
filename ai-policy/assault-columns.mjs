import {CAMPAIGN} from '../campaign-state.mjs';
import {STRATEGIC_PLANNING_RULES as R} from '../data/design/strategic-planning-rules.mjs';
import {neighbors} from './defense-threats.mjs';

// Only the local column and one other direct approach participate. Leave
// isolated donors for real transfers. The ordinary assessment must still
// validate officers, readiness, roads, shared depots and occupation.
export function complementaryColumns(view,groups,staging,target,ready){
 // A near-complete civil assignment may finish in place while a substitute
 // marches. Do not accelerate or cancel that officer's work to fill a column.
 const adjacent=neighbors(view,target.id);
 const sources=groups.filter(g=>adjacent.includes(g.c.id)).map(g=>({...g,units:g.units.filter(u=>ready(g.c,u))}));
 const home=sources.find(g=>g.c===staging);
 if(!home)return [];
 const min=Math.ceil(R.tempo.columnUnits*2/3),max=CAMPAIGN.maxUnits;
 const prefix=(x,count)=>x.units.slice(0,count).map(u=>({x,u}));
 const result=[];
 for(const ally of sources.filter(g=>g!==home).slice(0,2)){
  for(let n=min;n<=Math.min(max,home.units.length);n++){
   for(let m=min;m<=Math.min(max,ally.units.length);m++){
    result.push([...prefix(home,n),...prefix(ally,m)]);
   }
  }
 }
 return result.sort((a,b)=>a.length-b.length);
}
