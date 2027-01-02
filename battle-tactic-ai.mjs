import {hexDistance} from './hex-grid.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {isRear} from './unit-stats.mjs';
import {isTargetable} from './engagement.mjs';
import {statusOn,STATUS_DEFINITIONS} from './battle-status-rules.mjs';
import {createTacticAim,tacticAimTargets,lockLead,pursuitOpening} from './tactic-aim.mjs';
import {bondBlocksEffect} from './bond-state.mjs';

const rating=(score,reason)=>({score,reason});
const adjacent=(a,t)=>hexDistance(a,t)===1;
const active=t=>t.status==='active'&&t.hp>0;
const health=t=>t.hp/t.maxHp;
const highIntent=t=>t.intent>=30;
const group=(count,reason)=>count>=2?rating(76+6*(count-2),reason):rating(35,'打击单队');

// A favourable setup can move an advanced cast ahead of a cheaper attack.
// The area is still locked and the effects are checked again on impact.
const thresholds={warCry:28,wildfire:24,silencePlan:30};
export const preparedThreshold=s=>s.upgrade&&!s.signature?thresholds[s.id]:undefined;
function preparedArea(b,u,s,target,hits){
 if(!preparedThreshold(s)||hits.length<2)return;
 const real=hits.filter(t=>!t.isDecoy&&!statusOn(b,t,'invincible')&&!statusOn(b,t,'magicImmune')&&!bondBlocksEffect(b,t,u));
 if(real.length<2||!real.includes(target))return;
 if(s.id==='warCry')return rating(86,'扇面聚敌，提前怒喝');
 if(s.id==='wildfire'&&statusOn(b,target,'burn')&&real.some(t=>t!==target&&statusOn(b,t,'burn')))
  return rating(94,'两队着火，趁势燎原');
 if(s.id==='silencePlan'&&real.some(t=>lockLead(b,u,t)>=10))
  return rating(92,'前排牵制，抢先锁谋');
}

// Evaluate the same locked cells, target cap and visibility used at impact.
// A legal aim still needs its anchor in the footprint, including behind terrain.
export function areaRating(b,u,s,target,range){
 const aim=createTacticAim(b,u,s,target,range);
 if(!aim.cells.some(p=>p.x===target.x&&p.y===target.y))return null;
 const hits=tacticAimTargets(b,u,aim,s),n=hits.length;
 if(!n)return null;
 const prepared=preparedArea(b,u,s,target,hits);
 if(prepared)return {...prepared,prepared:true};
 const advancing=()=>hits.some(t=>statusOn(b,t,'rapidAdvance'));
 const charged=()=>hits.some(highIntent);
 switch(s.id){
  case 'warCry':case 'disorder':
   return charged()?rating(n>=2?85:60,'压低敌军战意'):group(n,'扰乱密集敌军');
  case 'cleave':return n>=2?rating(78+6*(n-2),'横扫多队'):rating(48,'近身横扫');
  case 'breakout':return n>=2?rating(86,'突破包围'):rating(40,'突进脱身');
  case 'cutRoute':return advancing()?rating(n>=2?84:68,'截击突进敌军'):group(n,'封锁密集敌军');
  case 'bombard':
   if(target.type==='gate'||target.type==='building')return rating(n>=2?93:87,n>=2?'同时轰击工事与守军':'轰击工事');
   return group(n,'轰击密集敌军');
  case 'scatter':case 'broadside':return group(n,'覆盖多队敌军');
  case 'wildfire':
   // A full day of recovery can close the window for a second fire volley.
   if(s.upgrade&&u.tacticRestored?.wildfire)return rating(91,'重整后再施燎原');
   if(s.upgrade&&n>=2&&!statusOn(b,target,'burn'))return rating(89,'点燃多队，为传火蓄势');
   return statusOn(b,target,'burn')?rating(n>=2?86:s.upgrade?73:68,'借已有火势追击'):group(n,'点燃密集敌军');
  case 'silencePlan':return hits.some(t=>highIntent(t)&&!statusOn(b,t,'seal')&&!statusOn(b,t,'magicImmune'))
   ?rating(n>=2?90:80,'封锁高战意敌军'):group(n,'压制多队敌军');
  default:return group(n,'覆盖多队敌军');
 }
}

// Scores compare current opportunities, without guessing future movement.
export function tacticRating(b,u,s,t,{shieldAmount,intentSupportNeed}){
 const on=key=>statusOn(b,t,key);
 const rear=isRear(t),low=health(t)<=.35;
 const alongside=()=>b.sides[u.side].units.some(a=>a!==u&&active(a)&&!a.withdrawing&&!a.disengage&&!statusOn(b,a,'stasis')&&adjacent(a,t));
 const threats=()=>b.sides[1-u.side].units.filter(e=>active(e)&&isTargetable(b,e)&&adjacent(e,t)).length;
 switch(s.id){
  case 'phalanx':return low||threats()>=2?rating(88,'前排危急，列阵减伤'):rating(54,'贴敌稳住阵线');
  case 'raiseShield':case 'regroupRanks':case 'rampart':case 'assist':{
   const pressure=threats(),protectedAlready=shieldAmount(b,t)>=t.maxHp*.06;
   if(pressure&&low&&!protectedAlready)return rating(pressure>=2?100:96,t===u?'危急自保':'救护接战残军');
   if(protectedAlready)return rating(24,'补充护盾');
   if(pressure>=2)return rating(81,'保护被围部队');
   return rating(pressure?51:32,pressure?'保护接战部队':'保护受损部队');
  }
  case 'rally':case 'advanceOrder':{
   const gap=intentSupportNeed(t);
   if(gap<=(s.id==='advanceOrder'?8:24))return rating(71,'补足友军战意门槛');
   return Number.isFinite(gap)?rating(48,'补充友军战意'):rating(20,'为友军储备战意');
  }
  case 'spearThrust':return low?rating(83,'追击残军'):rating(50,'近身突刺');
  case 'splitArmor':return low?rating(83,'追击残军'):on('armorBreak')?rating(46,'近身打击'):rating(59,'破甲开路');
  case 'discern':return Object.keys(t.statuses||{}).some(k=>STATUS_DEFINITIONS[k]?.tone==='buff'&&on(k))
   ?rating(67,'打击有增益的敌军'):rating(39,'谋略打击');
  case 'encircle':return alongside()?rating(67,'配合友军夹击'):rating(41,'谋略打击');
  case 'rush':return rear?rating(82,'有通路突击后排'):rating(50,'有通路冲击敌军');
  case 'pursuitCut':return s.upgrade&&pursuitOpening(b,u,t)?rating(93,'乘隙重击'):low?rating(92,'追斩残军'):health(t)<.7?rating(65,'追斩受损敌军'):rating(49,'近身追斩');
  case 'raid':return rear&&highIntent(t)?rating(79,'扰乱高战意后排'):rating(rear?61:40,rear?'袭扰后排':'削减敌军战意');
  case 'snipe':return low?rating(84,'狙击残军'):rear?rating(65,'狙击后排'):rating(50,'集中射击');
  case 'horseShot':return combatFamily(t)==='cavalry'?rating(78,'阻击骑兵'):rating(47,'集中射击');
  case 'ram':return t.type==='gate'?rating(91,'撞击城门'):t.type==='building'?rating(85,'冲撞设施'):rating(43,'撞击近敌');
  case 'siegeVolley':return ['gate','building'].includes(t.type)?rating(85,'集中射击工事'):low?rating(84,'攒射残军'):rating(58,'连续射击');
  case 'navalRam':return rating(66,'水路畅通，可以撞舰');
  default:return rating(45,'符合施放条件');
 }
}

export function betterTactic(best,next){
 if(!best)return next;
 if(!!best.approach!==!!next.approach)return best.approach?next:best;
 if(next.score!==best.score)return next.score>best.score?next:best;
 if(next.skill.threshold!==best.skill.threshold)return next.skill.threshold>best.skill.threshold?next:best;
 return next.skill.id<best.skill.id?next:best;
}
