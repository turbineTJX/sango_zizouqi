// Scenario library for the formation study only. No orders or bonuses are
// stored on the player roster. Coordinates are in the deploying side's frame.
import {hexDistance,sideCell} from '../hex-grid.mjs';
import {trialMuster,splitMusterUnit,musterReserve} from '../trial-muster.mjs';

// Permanent slots: two halberds, bow, spear, cavalry. Slots 5–7 split
// the first halberd, bow and cavalry, preserving total strength per type.
export const formations = {
  line: {name:'横阵', cells:[[3,2],[3,4],[1,3],[3,6],[2,3], [3,0],[2,2],[3,5]]},
  point:{name:'锋矢', cells:[[2,3],[2,4],[1,3],[2,2],[3,3], [3,4],[1,4],[2,5]]},
  ring: {name:'方圆', cells:[[3,2],[3,5],[2,4],[1,3],[1,4], [3,4],[2,5],[1,5]]},
};
export const weights={even:[2000,2000,2000,2000,2000],heavy:[2400,1600,2400,1600,2000]};
export const postNames=['','殿后','中军','前锋'];

export function musterPosts({opponent,layout,strength,formation,budget,count,swap=false}) {
  const roster=trialMuster(opponent,'line',layout,strength);
  const cells=formations[formation].cells.slice(0,count);
  if(swap) [cells[0],cells[4]]=[cells[4],cells[0]];
  const place=(u,i)=>{
    const [x,y]=cells[i];
    Object.assign(u,{x,y,post:x});
  };
  weights[budget].forEach((troops,i)=>{roster[i].troops=troops;place(roster[i],i);});
  for(const [i,slot] of [0,2,4].slice(0,count-5).entries()) {
    const id=splitMusterUnit(roster,'0-'+slot,...cells[i+5]);
    if(!id) throw new Error('无法按同一份配兵分队');
    place(roster.find(u=>u.id===id),i+5);
  }
  if(musterReserve(roster)!==0) throw new Error('配兵没有守恒');
  return roster;
}

// A wing post can send a vanguard rider around a flank. Only a rearguard
// spear may start on escort duty. Both still need the usual physical position.
export function preparePosts(b) {
  for(const u of b.units) {
    if(!u.post) continue;
    if((u.role==='wing' && u.post!==3) || (u.role==='guard' && u.post!==1)) {
      u.role='front';
      u.partner=null;
    }
  }
}

// Evaluated against the same pre-movement snapshot as existing combat.
// No clock, named partner, enemy type priority, future event or stat bonus.
export function postPriorities(b,u,foes) {
  if(!u.post || u.post===3) return;
  const allies=b.units.filter(v=>v.side===u.side && v.hp>0);
  const ahead=allies.filter(v=>v.post>u.post && v.type!=='archer');
  const depth=v=>sideCell(v,u.side).x;
  if(u.post===2) {
    const melee=allies.filter(v=>v.id!==u.id && v.type!=='archer');
    const preferred=foes.filter(enemy=>melee.some(v=>hexDistance(v,enemy)===1));
    return {preferred,limit:ahead.length?Math.max(...ahead.map(depth)):null};
  }
  const bows=allies.filter(v=>v.type==='archer');
  const preferred=foes.filter(enemy=>bows.some(v=>hexDistance(v,enemy)<=2));
  // Once the line collapses the remaining guards can close the battle.
  return {preferred,limit:ahead.length?Math.max(...ahead.map(depth))-1:null};
}
