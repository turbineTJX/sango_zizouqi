// Paired field battles. Hold each roster, budget, deployment and seed fixed
// when repeating this audit across revisions. Keep defeats and non-triggers.
import assert from 'node:assert/strict';
import {momentGame} from './officer-moments-lab.mjs';
import {deployUnit,lockDeployment,stepBattle,validateSave,settleBattle} from '../engine.mjs';

const validation=process.argv.includes('--validation');
const spacing=process.argv.includes('--spacing');
const dev=[8913,11721],other=[617113,937181];
const seeds=spacing?[...dev,...other]:validation?other:dev;
// Keep the same six officers against the same Shu army. Positions follow
// 吕布 张辽 高顺 陈宫 貂蝉 臧霸, mirrored horizontally on the right.
const positions={together:[],spread:['40','47','21','34','35','32'],isolated:['40','41','47','35','37','36']};
const keys=spacing?['melee']:['fire','control','melee','charge'];
for(const key of keys)for(const seed of seeds)
 for(const side of [0,1])for(const concentrate of [false,true])
 for(const variant of spacing?Object.keys(positions):[undefined]){
  const opposition=validation&&!spacing?(key==='melee'?'fire':'melee'):key;
  const s=momentGame(key,{seed,side,concentrate,opposition}),b=s.battle;
  if(spacing)for(const [i,cell] of positions[variant].entries()){
   const [x,y]=Array.from(cell,Number);
   assert.equal(deployUnit(b,b.sides[side].units[i].id,side?13-x:x,y,side),null);
  }
  const sums=b.sides.map(a=>a.units.reduce((sum,u)=>sum+u.initial,0));
  assert.equal(sums[0],sums[1]);
  assert.equal(lockDeployment(b),null);
  while(!b.result)stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
  validateSave(JSON.parse(JSON.stringify(s)));
  settleBattle(s);
  const stats=s.report.stats.map(t=>({loss:t.initial-t.remaining,wounded:t.wounded,killed:t.killed}));
  const moments=(b.moments||[]).filter(m=>m.moment==='officer').map(m=>[m.side===side?'own':'enemy',m.tick,m.text]);
  console.log(JSON.stringify({key,opposition,variant,seed,side,concentrate,tick:b.tick,budget:sums[0],
   win:b.result.winner===side,own:stats[side],enemy:stats[1-side],moments}));
 }
