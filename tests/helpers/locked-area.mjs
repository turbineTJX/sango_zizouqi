import assert from 'node:assert/strict';
import {generateBattle} from '../../battle-generator.mjs';
import {defaultCustomBattle} from '../../custom-battle.mjs';
import {lockDeployment,stepBattle,validateSave} from '../../engine.mjs';
import {unitTactics} from '../../tactics.mjs';
import {OFFICER_CATALOG} from '../../officer-catalog.mjs';

const id=name=>OFFICER_CATALOG.find(u=>u.name===name).id;
const entries=team=>team.map(([name,type])=>({id:id(name),type,troops:3000,level:10}));

// Use the playable loadout and a real cast. Displace its target after the
// lock to exercise empty-area resolution when the imported battle resumes.
export function lockedAreaMiss(name,type,skillId){
 const ownTeam=entries([[name,type],['赵云','cavalry'],['魏延','spear'],['严颜','halberd'],['邓芝','archer'],['诸葛瑾','archer'],['法正','archer'],['陈到','baier']]);
 const enemyTeam=entries([['袁绍','spear'],['颜良','cavalry'],['文丑','halberd'],['张郃','cavalry'],['沮授','archer'],['田丰','archer']]);
 const state=generateBattle({...defaultCustomBattle(),seed:812321,terrain:'land',mapId:'plain-open',battleKind:'field',events:[],ownTroopBudget:24000,ownTeam,enemyTeam});
 validateSave(structuredClone(state));
 const pending=structuredClone(state),b=pending.battle;
 assert.equal(lockDeployment(b),null);
 b.sides[0].units.filter(u=>u.status==='active').forEach((u,i)=>Object.assign(u,{x:i?1:4,y:i?i-1:3}));
 // Keep the other troops far enough away not to enter the area before impact.
 b.sides[1].units.forEach((u,i)=>Object.assign(u,{x:i?13:8,y:i?i-1:3}));
 for(const u of b.sides.flatMap(s=>s.units)){
  u.cooldown=999;u.intent=0;
  u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));
 }
 const shooter=b.sides[0].units.find(u=>u.id===id(name)),skill=unitTactics(shooter).find(t=>t.id===skillId);
 assert.ok(skill,name+' must know '+skillId);
 shooter.intent=Math.max(skill.threshold,skill.intentCost);
 shooter.skillReady[skillId]=0;
 stepBattle(b,{aiSides:[]});
 assert.ok(shooter.tacticAim);
 assert.equal(shooter.tacticAim.skillId,skillId);
 const {cells,targetId}=shooter.tacticAim;
 const target=b.sides[1].units.find(u=>u.id===targetId);
 const inside=u=>cells.some(p=>u.x===p.x&&u.y===p.y);
 assert.ok(inside(target));
 Object.assign(target,{x:8,y:6});
 assert.ok(!b.sides[1].units.some(inside));
 validateSave(structuredClone(pending));
 return {state,pending,shooter,skill};
}
