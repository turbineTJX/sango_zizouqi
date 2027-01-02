import {validateCustomBattle} from './custom-battle-rules.mjs';
import {generateBattle} from './battle-generator.mjs';
import {TROOPS,deployUnit,reserveDeploymentUnit} from './engine.mjs';
import {unitTactics} from './tactics.mjs';
import {strategicTraits} from './strategic-traits.mjs';
import {withOfficerLibrary} from './officer-catalog.mjs';
import {sideBondDetails} from './bond-state.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';

// A regular field battle. The three brothers' on-field bonuses come from the
// shared officer and partner tables, including the retreat bonus from 血路.
export function peachBattleDraft(){
 const unit=(id,type,troops)=>({id,type,troops,level:5});
 return validateCustomBattle({
  seed:184,terrain:'land',battleKind:'field',shieldPercent:0,
  ownTeam:[
   unit('person-636','archer',3000),   // 刘备
   unit('person-99','cavalry',3000),   // 关羽
   unit('person-433','spear',3000)     // 张飞
  ],
  ownTeamRoles:{leader:'person-636',advisor:'person-99'},
  enemyTeam:[
   unit('person-463','spear',3500),    // 程远志
   unit('person-500','cavalry',3500),  // 邓茂
   unit('person-504','archer',3500)    // 裴元绍
  ],
  enemyTeamRoles:{leader:'person-463',advisor:'person-504'}
 });
}

const positions={archer:'后排远射',cavalry:'侧翼突进',spear:'前排拦截'};
const tacticHints={
 rally:'为两格内的一队友军补战意',
 pursuitCut:'优先打击相邻的受损敌军',
 warCry:'打击相邻敌军，削减战意'
};

function lessonOfficer(u){
 const {id,name,type}=u,troop=TROOPS[type];
 const tactic=unitTactics(u).find(t=>tacticHints[t.id]);
 const recruiter=strategicTraits(u,'secondAudience')[0];
 return {
  id,name,type,troopName:troop.name,
  troopHint:positions[type]+'，克制'+TROOPS[troop.beats].name,
  tactic:tactic.name,tacticHint:tacticHints[tactic.id],
  trait:recruiter?.name||'',traitHint:recruiter?'内政登用成功，基础进度翻倍':''
 };
}

export function createPeachDrill(){
 const state=withOfficerLibrary(undefined,()=>generateBattle(peachBattleDraft(),{name:'桃园初战'}));
 const b=state.battle,units=b.sides[0].units;
 // Moving Liu Bei to the bench changes the live queue. Keep the lesson cards
 // in their original order and return him to his own starting hex.
 const officers=units.map(lessonOfficer),liu=units[0],{x,y}=liu;
 function toggleLiu(){
  const error=liu.status==='reserve'?deployUnit(b,liu.id,x,y):reserveDeploymentUnit(b,liu.id);
  if(error)throw Error(error);
  return liu.status==='active';
 }
 function escapeBond(){
  const {points,tier}=sideBondDetails(b,0).bondEscape;
  const bond=BOND_DESIGNS.bondEscape;
  return {points,max:bond.thresholds.at(-1),active:liu.status==='active',effect:tier?bond.actions[tier-1]:'血路需2点激活，后备不计入羁绊。'};
 }
 function prepare(){
  if(liu.status==='reserve')toggleLiu();
  return state;
 }
 toggleLiu();
 return {state,officers,escapeBond,toggleLiu,prepare};
}
