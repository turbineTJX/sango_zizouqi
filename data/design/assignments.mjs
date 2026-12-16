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
const signatures={
  liao:'terror',
  'person-99':'unique-person-99',
  'person-433':'unique-person-433',
  'person-186':'unique-person-186',
  'person-290':'unique-person-290',
  'person-661':'unique-person-661',
};
export const TRAIT_IDS=Object.keys(traitHolders);
export const TRAIT_GROUPS=[
 {name:'侦察与用人',ids:['trailblazer','headhunter','recruiter','merchantReach','mediator']},
 {name:'治城',ids:['architect','zhugeCoordination','armyFarm','provision','recruitFill','patrolReadiness','fieldMedicine']},
 {name:'统军与转运',ids:['hero-cao','forcedMarch','lightMarch','receiveGrain','relayCargo','cycleCargo']},
];
export const STRATAGEM_IDS=['fortify','heal','disrupt','zhou-redcliffs','swift','reinforce'];
export const OFFICER_ASSIGNMENTS=Object.fromEntries(Object.keys(OFFICER_DESIGNS).map(id=>
  [id,{traits:[],stratagems:[],specialTactic:signatures[id]??null}]));
for(const [trait,ids] of Object.entries(traitHolders))for(const id of ids)OFFICER_ASSIGNMENTS[id].traits.push(trait);
for(const key of STRATAGEM_IDS)for(const id of STRATAGEM_DESIGNS[key].roster)OFFICER_ASSIGNMENTS[id].stratagems.push(key);

// One automatic action per form. Only conventional bow units change role with
// the officer's strongest base stat. Upgrades do not add more action slots.
const actions={
  spear:['phalanx'],qingzhou:['phalanx'],baier:['phalanx'],
  halberd:['cleave'],rattan:['cleave'],greatHalberd:['cleave'],
  cavalry:['rush'],tigerCavalry:['rush'],whiteHorse:['scatter'],
  archer:['scatter','wildfire','rally'],crossbow:['scatter'],longbow:['scatter','wildfire','rally'],
  ram:['ram'],heavyRam:['ram'],siege:['bombard'],tower:['siegeVolley'],
  ship:['broadside'],mengchong:['navalRam'],louShip:['broadside'],fightingShip:['broadside'],
};
const pool=predicate=>Object.fromEntries(Object.entries(actions).map(([type,ids])=>[type,ids.filter(id=>predicate(TACTIC_DESIGNS[id]))]));
export const TROOP_TACTIC_REPERTOIRES=Object.fromEntries(Object.entries(actions).map(([type,ids])=>[type,{
  small:ids.filter(id=>TACTIC_DESIGNS[id].learningTier==='low'),
  large:ids.filter(id=>TACTIC_DESIGNS[id].learningTier==='high'),
}]));
// Resolve the three possible primary stats once for the whole roster. The
// learning record always owns its lists, including after a form change.
export const FIXED_ACTIONS=Object.fromEntries(Object.entries(actions).map(([type,ids])=>
  [type,Object.fromEntries(['force','intellect','politics'].map(category=>{
    const key=ids.length===1?ids[0]:ids.find(id=>TACTIC_DESIGNS[id].category===category);
    return [category,TACTIC_DESIGNS[key].learningTier==='low'?{low:[key],high:[]}:{low:[],high:[key]}];
  }))]));
export const TROOP_TACTIC_POOLS=pool(t=>t.category==='force');
export const INTELLECT_TACTIC_POOLS=pool(t=>t.category==='intellect');
export const SUPPORT_TACTIC_POOLS=pool(t=>t.category==='politics');
export const TACTIC_IDS=[...new Set(Object.values(actions).flat()),...Object.values(signatures)];

// The first line answers what this action changes. Exact costs and timing
// still come from the individual action descriptions and the combat ledger.
export const TACTIC_HINTS={
  phalanx:'枪兵站稳接敌，减轻直接伤害，列阵时不能移动。',
  cleave:'戟兵扫过身前三格。敌军并排时，一次最多打三队。',
  rush:'骑兵沿空路冲向后排，优先追击弓弩。枪兵可以截住它。',
  scatter:'武力见长的弓兵向密集处放箭，最多打三队。分散站位能避开一部分箭雨。',
  wildfire:'智力见长的弓兵放火，最多烧到相邻两队，随后普攻也能点火。',
  rally:'政治见长的弓兵为两格内一队友军补战意，优先同排前方。',
  ram:'冲车和重型冲车优先撞击城门。',
  bombard:'投石车轰击后排，波及目标旁边的敌军。',
  siegeVolley:'井栏向同一目标连续射击两次，优先后排。',
  broadside:'战船向相邻的敌军齐射，最多打两队。',
  navalRam:'艨冲沿空闲水路冲撞敌船，途中可以被打断。',
  terror:'张辽从侧翼突袭弓弩可以提前出手。集中兵力冲击小队，杀伤更高。',
  'unique-person-99':'关羽重击面前一队。对方已受破甲等异常影响或兵力不足四成时伤害更高。',
  'unique-person-433':'张飞迎击多队时能提早怒喝。敌军仍聚在面前，伤害和自身减伤都会提高。',
  'unique-person-186':'黄忠优先射击后排，擅长击溃残兵。',
  'unique-person-290':'诸葛亮锁定一片区域，压低战意并封技。移出范围可躲开。',
  'unique-person-661':'吕布重击面前最多三队，推迟其下一次普攻。已有破甲时伤害更高。',
};

export const TRAIT_HINTS={
 'hero-cao':'曹操任军团长，本军团能多上一队。',
 fieldMedicine:'华佗无需医馆就能救治伤兵，治疗量翻倍。',
 architect:'本人经办或在城任太守，图志能帮建设，工匠能帮研究。',
 zhugeCoordination:'诸葛亮研究时可请一名空闲同僚帮忙，研究进度翻倍。',
 armyFarm:'让驻军留下屯田，粮食成果最多翻倍。',
 provision:'购粮工期减半，购足一批还能备齐军粮。',
 headhunter:'入城侦察、寻访或本城访贤可荐两人，合得来的人更愿入仕。',
 recruiter:'登用或劝说成功，一次会面能办两次的事。',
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
 fortify:'为一片友军加盾，适合在接敌前施放。',
 heal:'救回一片友军本场的伤兵，已经溃败的队伍无法返回。',
 disrupt:'眩晕一片敌军，打断正在蓄势的战法。',
 'zhou-redcliffs':'点燃一片敌军。先用火计或眩晕，火势更强。',
 swift:'一片友军获得突进，加速行进并无视普通拦截。',
 reinforce:'让已到达的后备额外上场，每场一次。',
};
