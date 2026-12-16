// Player-facing formation editor. Its budget belongs to the army, never to
// a slot. Adding a detachment must not create a new allotment of soldiers.
import {sideCell} from './hex-grid.mjs';
import {DEPLOY_DEPTH,TROOPS,TRIAL_FIELDS,canEnterTrialCell,createTrialBattle,trialDeployment} from './formation-trial.mjs';

export const MUSTER_MIN = 1000;
export const MUSTER_LIMIT = 8;
export const MUSTER_BUDGET = 10000;
export const MUSTER_SCALE = 20;

export function trialMuster(opponent='tutorial',army='line',layout='standard',strength='even') {
  return trialDeployment(opponent,army,layout,strength).map(({allotment,troops,...unit})=>
    ({...unit,troops:troops*MUSTER_SCALE}));
}

const own = (roster,id) => roster.find(u=>u.side===0 && u.id===id);
const count = roster => roster.filter(u=>u.side===0).length;
const validType = type => typeof type==='string' && Object.hasOwn(TROOPS,type);
const validStrength = n => Number.isSafeInteger(n) && n>=MUSTER_MIN;
export const musterReserve = roster => roster.reduce((left,u)=>u.side===0?left-u.troops:left,MUSTER_BUDGET);

export function assignMusterTroops(roster,id,n) {
  const u=own(roster,id);
  if (!u || !validStrength(n) || n>u.troops+musterReserve(roster)) return false;
  u.troops=n;
  return true;
}

export function changeMusterType(roster,id,type) {
  const u=own(roster,id);
  if (!u || !validType(type)) return false;
  u.type=type;
  return true;
}

function freeSlot(roster,x,y,field) {
  if (!Object.hasOwn(TRIAL_FIELDS,field) || !Number.isInteger(x) || !Number.isInteger(y) || x>=DEPLOY_DEPTH ||
      !canEnterTrialCell(field,x,y) || roster.some(u=>u.x===x && u.y===y) || count(roster)>=MUSTER_LIMIT) return;
  let i=0;
  while (roster.some(u=>u.id==='0-'+i)) i++;
  return '0-'+i;
}

export function addMusterUnit(roster,type,x,y,field='open') {
  if (!validType(type) || musterReserve(roster)<MUSTER_MIN) return false;
  const id=freeSlot(roster,x,y,field);
  if (!id) return false;
  roster.push({id,side:0,type,x,y,troops:MUSTER_MIN});
  return id;
}

export function splitMusterUnit(roster,from,x,y,field='open') {
  const u=own(roster,from);
  if (!u || u.troops<2*MUSTER_MIN) return false;
  const id=freeSlot(roster,x,y,field);
  if (!id) return false;
  const troops=Math.floor(u.troops/2);
  u.troops-=troops;
  roster.push({id,side:0,type:u.type,x,y,troops});
  return id;
}

export function removeMusterUnit(roster,id) {
  const u=own(roster,id);
  if (!u || count(roster)<=1) return false;
  roster.splice(roster.indexOf(u),1);
  return true;
}

// Only starting strength is constrained. Casualties never disqualify a unit.
export function createMusterBattle(roster=trialMuster(),field='open',rotated=false) {
  const ids=new Set(), cells=new Set(), sizes=[0,0];
  let deployed=0;
  for (const u of roster) {
    if (![0,1].includes(u.side) || !validType(u.type) || !u.id || ids.has(u.id))
      throw new RangeError('部队编成无效');
    ids.add(u.id);
    if (!validStrength(u.troops)) throw new RangeError('每队出阵至少 '+MUSTER_MIN+' 人');
    const key=u.x+','+u.y;
    if (!Number.isInteger(u.x) || !Number.isInteger(u.y) || sideCell(u,u.side).x>=DEPLOY_DEPTH ||
        !canEnterTrialCell(field,u.x,u.y,rotated) || cells.has(key)) throw new RangeError('出阵位置无效');
    cells.add(key);
    sizes[u.side]++;
    if (u.side===Number(rotated)) deployed+=u.troops;
  }
  if (sizes.some(n=>n<1 || n>MUSTER_LIMIT)) throw new RangeError('每方可出阵 1 至 '+MUSTER_LIMIT+' 队');
  if (deployed>MUSTER_BUDGET) throw new RangeError('出阵兵力超过可用人数');
  return createTrialBattle(roster,field,rotated,MUSTER_SCALE);
}
