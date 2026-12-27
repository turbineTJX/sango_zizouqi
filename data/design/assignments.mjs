import {BRANCHES,FORM_BRANCH,MOVES} from './battle-branches.mjs';
import {OFFICER_DESIGNS} from './officers.mjs';
import {TACTIC_DESIGNS} from './tactics.mjs';
import {STRATAGEM_DESIGNS} from './stratagems.mjs';

// The playable roster is opt-in. An effect definition alone never grants an ability.
// Each person has at most one entry per column. Empty columns are intentional.
const traitHolders={
  'hero-cao':['cao'],                                // 曹操
  fieldMedicine:['person-705'],                      // 华佗
  architect:['person-642','person-509','person-666','person-638','person-304','person-604','person-502','person-212','person-167'],
  zhugeCoordination:['person-290'],                   // 诸葛亮
  armyFarm:['person-107','person-501','person-456','person-659'],
  provision:['person-255','person-568','person-634','person-576','person-660'],
  headhunter:['person-709','person-294','person-707','person-449','person-191','person-411','person-144','person-35','person-55','person-558'],
  recruiter:['person-636','person-368','person-277','person-234','person-637','person-283','person-529','person-54','person-259','person-598'],
  trailblazer:['person-338','person-475','person-610','person-159','person-125','person-513','person-119','person-390','person-609','person-399','person-646','person-662'],
  mediator:['person-123','person-114','person-487','person-3','person-305','person-405','person-668','person-421','person-454','person-493','person-401'],
  merchantReach:['person-296','person-367','person-420','person-520','person-649','person-565','person-60'],
  recruitFill:['jin','person-170','person-342','person-252','person-547','person-77'],
  patrolReadiness:['person-69','person-251','person-467','person-68','person-424','person-247'],
  forcedMarch:['yuanxia','person-482'],
  lightMarch:['liao','person-204','person-416'],      // 张辽、胡车儿、张绣
  receiveGrain:['person-533'],
  relayCargo:['person-13','person-263'],
  cycleCargo:['person-195'],
};
export const TRAIT_IDS=Object.keys(traitHolders);
export const TRAIT_GROUPS=[
 {name:'侦察与用人',ids:['trailblazer','headhunter','recruiter','merchantReach','mediator']},
 {name:'治城',ids:['architect','zhugeCoordination','armyFarm','provision','recruitFill','patrolReadiness','fieldMedicine']},
 {name:'统军与转运',ids:['hero-cao','forcedMarch','lightMarch','receiveGrain','relayCargo','cycleCargo']},
];
export const STRATAGEM_IDS=['fortify','heal','disrupt','zhou-redcliffs','swift','reinforce','fireSignal','sowDiscord','holdFirm','shareIntent'];
export const OFFICER_ASSIGNMENTS=Object.fromEntries(Object.keys(OFFICER_DESIGNS).map(id=>
  [id,{traits:[],stratagems:[],specialTactic:null}]));
for(const [trait,ids] of Object.entries(traitHolders))for(const id of ids)OFFICER_ASSIGNMENTS[id].traits.push(trait);
for(const key of STRATAGEM_IDS)for(const id of STRATAGEM_DESIGNS[key].roster)OFFICER_ASSIGNMENTS[id].stratagems.push(key);

const actions=Object.fromEntries(Object.entries(FORM_BRANCH).map(([type,index])=>[type,BRANCHES[index]]));
// The first naval move comes with the hull, even if the personal branch omits it.
export const SHIP_TACTICS=Object.freeze({
 ship:actions.ship[0],louShip:actions.louShip[0],fightingShip:actions.fightingShip[0],mengchong:actions.mengchong[0],
});
const shipMoves=new Set(Object.values(SHIP_TACTICS));
export const isShipTactic=id=>shipMoves.has(id);
export const SHARED_NAVAL_TACTICS=Object.freeze(['wildfire','rally','silencePlan','discern','disorder','raid']);
const pool=predicate=>Object.fromEntries(Object.entries(actions).map(([type,ids])=>[type,ids.filter(id=>predicate(TACTIC_DESIGNS[id]))]));
export const TROOP_TACTIC_REPERTOIRES=Object.fromEntries(Object.entries(actions).map(([type,ids])=>[type,{
  small:ids.filter(id=>TACTIC_DESIGNS[id].learningTier==='low'),
  large:ids.filter(id=>TACTIC_DESIGNS[id].learningTier==='high'),
}]));
// Alternate fixed lists are used by isolated effect-library fixtures.
export const FIXED_ACTIONS=Object.fromEntries(Object.keys(actions).map(type=>[type,{}]));
export const TROOP_TACTIC_POOLS=pool(t=>t.category==='force');
export const INTELLECT_TACTIC_POOLS=pool(t=>t.category==='intellect');
export const SUPPORT_TACTIC_POOLS=pool(t=>t.category==='politics');
export const TACTIC_IDS=Object.keys(MOVES);
// The overview describes what to expect. Expand a row for the exact values and upgrades.
export const TACTIC_HINTS={
 phalanx:'贴敌列阵8回合，大幅减伤。期间不能移动，也不会被击退。',
 spearThrust:'突刺相邻一队，造成大量伤害。',
 warCry:'震慑前方相邻至多三队，造成少量伤害并削减少量战意。',
 regroupRanks:'为自身和2格内现役比例最低的一队受损友军各添少量护盾。',
 advanceOrder:'为2格内一队近战友军补充少量战意，使其突进3回合。',
 discern:'攻击3格内一队，造成谋略伤害，优先攻击有增益的敌军。',
 cleave:'横扫前方相邻至多三队，按敌军实际损兵救治自身伤兵并获得护盾。',
 raiseShield:'贴敌或已有兵损时，为自身添上护盾。',
 splitArmor:'重击相邻一队，造成大量伤害并破甲。',
 rampart:'为2格内一队接敌友军添上护盾。无人可护时可护自身。',
 disorder:'袭扰3格内至多两队，造成少量谋略伤害并削减战意。',
 encircle:'攻击3格内一队，造成谋略伤害，优先攻击与友军接战的敌人。',
 rush:'沿空路突进至多3格，重创一队。优先冲击后排，对后排伤害更高。',
 pursuitCut:'追斩相邻一队，造成大量伤害，优先攻击已有兵损的敌人。',
 breakout:'横击前方相邻至多三队，命中后自身突进3回合。',
 assist:'为3格内正在接战、现役比例最低的一队友军添上少量护盾。',
 raid:'攻击3格内一队，造成谋略伤害并削减少量战意，优先攻击远程部队。',
 cutRoute:'伏击3格内至多两队，造成谋略伤害。',
 scatter:'向目标周围2格内至多三队放箭，各受少量伤害，不能超出射程。',
 snipe:'狙击射程内一队，造成大量伤害，优先攻击后排。',
 horseShot:'伏射射程内一队，造成大量伤害，优先攻击骑兵。',
 wildfire:'火攻4格内至多两队，造成谋略伤害并引发灼烧。',
 rally:'为2格内战意至少缺15点的一队友军补充战意。',
 silencePlan:'攻击4格内至多两队，造成少量谋略伤害，尝试封技2回合。',
 ram:'撞击2格内的城门或设施，也能撞击相邻敌军。',
 bombard:'向2至5格内投石，可命中城门、设施或敌军，至多三个目标。',
 siegeVolley:'用井栏连续射击2次，目标为2至5格内的敌军、城门或设施。',
 broadside:'齐射至多两支相邻敌军，目标须在射程内。',
 navalRam:'沿连续水面突进至多2格，冲击一队敌舰。桥面和岸地会截断航路。',
};

export const TRAIT_HINTS={
 'hero-cao':'曹操任军团长，本军团能多上一队。',
 fieldMedicine:'华佗无需医馆就能救治伤兵，治疗量翻倍。',
 architect:'本人经办或在城任太守，图志能帮建设，工匠能帮研究。',
 zhugeCoordination:'诸葛亮研究时可请一名空闲同僚帮忙，研究进度翻倍。',
 armyFarm:'让驻军留下屯田，粮食成果最多翻倍。',
 provision:'购粮工期减半，购足一批还能备齐军粮。',
 headhunter:'入城侦察、寻访或本城访贤可荐两人，合得来的人更愿入仕。',
 recruiter:'登用在野人才成功时，一次会面推进两次基础进度。',
 trailblazer:'沿途视野取最长，抵达兼得商路和图志，不访贤。',
 mediator:'交好、交涉谈得快，履约可兼得荐书和工匠。',
 merchantReach:'招来商旅也能引荐使臣，出使谈经贸更快。',
 recruitFill:'征募所得预备兵翻倍，失败仍能招到六成。',
 patrolReadiness:'巡备多备五成守城护盾，有效期延至60天。',
 forcedMarch:'军团长可花士气急行，速度提高65%。',
 lightMarch:'军团长可在己城少带四分之一粮，速度提高50%。',
 receiveGrain:'军团长可在途中接收同处友军运输队的粮食。',
 relayCargo:'运粮途中可安排一次停靠，检查后继续送达。',
 cycleCargo:'空身运粮时可往返同一路线，最多送五批。',
};
export const STRATAGEM_HINTS={
 fireSignal:'令圈内友军普攻点火，射程内已有火势时延长。',sowDiscord:'削减至多两队战意，相邻敌军战意差越大削减越多。',
 holdFirm:'为圈内友军减伤，解除控制后获得更强保护。',shareIntent:'留足自身战法门槛，把富余战意分给至多两队。',
 fortify:'为一片友军加盾，适合在接敌前施放。',
 heal:'救回一片友军本场的伤兵，已经溃败的队伍无法返回。',
 disrupt:'眩晕一片敌军，打断正在蓄势的战法。',
 'zhou-redcliffs':'点燃一片敌军。先用火计或眩晕，火势更强。',
 swift:'一片友军获得突进，加速行进并无视普通拦截。',
 reinforce:'每场多上一队已到达的后备，统智越高，入场战意越多。',
};
