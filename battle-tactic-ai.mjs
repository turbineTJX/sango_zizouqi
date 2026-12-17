import {hexDistance} from './hex-grid.mjs';
import {combatFamily} from './troop-equipment.mjs';
import {isRear} from './unit-stats.mjs';
import {isTargetable} from './engagement.mjs';
import {statusOn,STATUS_DEFINITIONS} from './battle-status-rules.mjs';
import {createTacticAim,tacticAimTargets} from './tactic-aim.mjs';

// Equipment adds an action, never a seventh slot or a restorable use.
export const ASSEMBLY=Object.freeze({
 id:'assembleSiege',name:'组装',effect:'assemble',visual:'banner',threshold:0,intentCost:0,
 description:'携带攻城兵器时额外获得。陆上选中敌方城门或设施并到达有效位置后，和已掌握的战法一起判断。冲车、重型冲车须相邻，井栏1至4格，投石车2至5格。被拦截、嘲讽或承担留守任务时不组装。救护接战残军等紧急行动可以先发动。组装占用本次行动，无需战意，调息4回合。按原兵种一次普攻间隔向上取整准备，换形态保留同格次数与冷却。'
});

const rating=(score,reason)=>({score,reason});
const adjacent=(a,t)=>hexDistance(a,t)===1;
const active=t=>t.status==='active'&&t.hp>0;
const health=t=>t.hp/t.maxHp;
const highIntent=t=>t.intent>=30;
const group=(count,reason)=>count>=2?rating(76+6*(count-2),reason):rating(35,'打击单队');

// Evaluate the same locked cells, target cap and visibility used at impact.
// A legal aim still needs its anchor in the footprint, including behind terrain.
export function areaRating(b,u,s,target,range){
 const aim=createTacticAim(b,u,s,target,range);
 if(!aim.cells.some(p=>p.x===target.x&&p.y===target.y))return null;
 const hits=tacticAimTargets(b,u,aim,s),n=hits.length;
 if(!n)return null;
 const advancing=()=>hits.some(t=>statusOn(b,t,'rapidAdvance'));
 const charged=()=>hits.some(highIntent);
 switch(s.id){
  case 'warCry':case 'disorder':
   return charged()?rating(n>=2?85:60,'压低敌军战意'):group(n,'扰乱密集敌军');
  case 'cleave':return n>=2?rating(78+6*(n-2),'横扫多队'):rating(48,'近身横扫');
  case 'breakout':return n>=2?rating(86,'突破包围'):rating(40,'突进脱身');
  case 'cutRoute':return advancing()?rating(n>=2?84:68,'截击突进敌军'):group(n,'封锁密集敌军');
  case 'scatter':case 'bombard':case 'broadside':return group(n,'覆盖多队敌军');
  case 'wildfire':return statusOn(b,target,'burn')?rating(n>=2?86:68,'借已有火势追击'):group(n,'点燃密集敌军');
  case 'silencePlan':return hits.some(t=>highIntent(t)&&!statusOn(b,t,'seal')&&!statusOn(b,t,'magicImmune'))
   ?rating(n>=2?90:80,'封锁高战意敌军'):group(n,'压制多队敌军');
  default:return group(n,'覆盖多队敌军');
 }
}

// Scores compare opportunities this turn. Neither officer, side, upgrade,
// roster position nor a prediction of future actions enters the decision.
export function tacticRating(b,u,s,t,{shieldAmount,intentSupportNeed}){
 const on=key=>statusOn(b,t,key);
 const rear=isRear(t),low=health(t)<=.35;
 const alongside=()=>b.sides[u.side].units.some(a=>a!==u&&active(a)&&!a.withdrawing&&!a.disengage&&!statusOn(b,a,'stasis')&&adjacent(a,t));
 const threats=()=>b.sides[1-u.side].units.filter(e=>active(e)&&isTargetable(b,e)&&adjacent(e,t)).length;
 switch(s.id){
  case 'assembleSiege':return rating(74,t.type==='gate'?'已到攻门位置':'已到攻打设施的位置');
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
  case 'pursuitCut':return low?rating(92,'追斩残军'):health(t)<.7?rating(65,'追斩受损敌军'):rating(49,'近身追斩');
  case 'raid':return rear&&highIntent(t)?rating(79,'扰乱高战意后排'):rating(rear?61:40,rear?'袭扰后排':'削减敌军战意');
  case 'snipe':return low?rating(84,'狙击残军'):rear?rating(65,'狙击后排'):rating(50,'集中射击');
  case 'horseShot':return combatFamily(t)==='cavalry'?rating(78,'阻击骑兵'):rating(47,'集中射击');
  case 'ram':return t.type==='gate'?rating(91,'撞击城门'):rating(43,'撞击近敌');
  case 'siegeVolley':return low?rating(84,'攒射残军'):rating(58,'连续射击');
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
