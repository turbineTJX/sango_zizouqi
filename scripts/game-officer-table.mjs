import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {OFFICER_MASTER_COLUMNS,OFFICER_MASTER_RECORDS,OFFICER_TRAIT_SLOTS} from './officer-master-data.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {makeOfficer,unitAttributes,officerStratagems,STRATAGEMS,TROOPS,FACTIONS} from '../engine.mjs';
import {skillRoute,PASSIVES,intentIncome,commonRouteKey,SKILL_ROUTES,CIVIC_ROUTES} from '../passives.mjs';
import {availableTactics,unitTactics,recommendedTacticIds,validLoadout,TACTIC_ROLES,TACTICS_BOOK} from '../tactics.mjs';
import {isWeaponTactic} from '../troop-equipment.mjs';
import {troopCapacity} from '../troop-capacity.mjs';
import {TROOP_CAPACITY_RULES as capacity} from '../data/design/progression.mjs';
import {RULES_VERSION,COMBAT} from '../combat-rules.mjs';
import {HISTORICAL_BATTLES} from '../data/design/historical-battles.mjs';
import {customSideEntries} from '../custom-battle.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {stratagemProfile,stratagemEffectText} from '../stratagems.mjs';

// Export the implemented game model, not a speculative replacement for source data.
const omit=new Set(['campaign','available','spearLv','halberdLv','crossbowLv','rideLv','machineLv','waterLv','features']);
const retained=OFFICER_MASTER_COLUMNS.filter(c=>!omit.has(c.key)&&!c.key.startsWith('source-'));
const notes={
 status:'特色特性=固定名将路线；治政人才特性=按人物身份配置的混合路线；共享特性=按来源人物能力和默认兵种确定。外交预留以技能状态列为准。',
 role:'名将取正式战术定位，其他武将取通用特性配置名称。不是玩家必须选择的配装。',
 charm:'本游戏名录保留的魅力值，参与人才方向内政和推荐，不参与战斗威力公式。',
 stratagem:'仅明确人物名单内的军团长或军师提供，取消统一智力门槛；无配置者写“无个人军略”，不推测未实现技能。',
 special:'默认兵种实际生效的进阶名，未进阶时使用个人分支的基础战法。',
 personality:'武将库人物采用来源 Scenario.personSet 的性格覆盖值。未作为战斗AI性格参数。',
 righteousness:'武将库人物采用来源 Scenario.personSet 的义理覆盖值。未执行原库的背叛概率，也不是当前忠诚。',
 personalityCode:'性格原始编号；1胆小、2冷静、3刚胆、4莽撞。0表示未设置。',
 righteousnessCode:'义理原始编号；1容易背叛、2无情义、3普通、4情理坚定、5不会背叛。0表示未设置。',
 sourceId:'来源人物编号；与来源类别共同确定人物，不按姓名连接。',
 compatibility:'来源人物相性资料，不能当作当前两将关系分值。',
 birth:'人物资料年份；空值为来源未载，不代表0年。',death:'人物资料年份；空值为来源未载。',
 bio:'人物资料文本，供名录阅读，不自动产生技能。',
 trait:'makeOfficer 返回的角色说明，不是额外可叠加被动。',
};
export const GAME_COLUMNS=retained.map(c=>({key:c.key,label:c.label,group:c.group,description:notes[c.key]||(
 c.key.startsWith('base-')?'默认兵种、1级、3000现役、无军团/地形/战斗状态加成的面板快照。':
 c.key.startsWith('passiveEffect')?'固定特性的当前效果；开局可用，须满足说明中的条件。':
 c.key.startsWith('passive')?'按实际 skillRoute 读取，非从原始 FeatureList 推测。':
 c.key.startsWith('initial-')?'makeOfficer 的新建默认值；不代表任一进行中的存档。':
 c.key.startsWith('equipped')?'新建武将按固定配置自动携带，实际施放按现场评分。':
 c.key.startsWith('recommended')?'所有等级可用的固定战法，按身份及形态确定，不随种子或升级变化。':
 c.group==='关系'?'初始人物关系，姓名带游戏ID区分同名人物；运行存档中可有另外设置。':
 c.group==='战法'?'当前战法定义；数值为基础值，实际结算还受威力、抗性、连携、状态与地形影响。':
 '按当前游戏人物数据读取。')}));
const add=(key,label,group,description)=>GAME_COLUMNS.push({key,label,group,description});
add('rules','规则版本','口径','生成时的运行规则版本。');
add('routeKey','特性配置编号','成长','固定名将记录其武将ID，普通人物记录通用路线键。换兵种不重置已确定的特性配置。');
for(let i=0;i<OFFICER_TRAIT_SLOTS;i++)add(`passiveId${i}`,`特性${i+1}编号`,'成长','与效果列逐项对应的正式被动ID。');
for(let i=0;i<OFFICER_TRAIT_SLOTS;i++){
 add(`passiveDomain${i}`,`特性${i+1}领域`,'成长','战斗、指挥、内政、行旅、侦察、外交或人事；按实际任职或事务生效。');
 add(`passiveAvailability${i}`,`特性${i+1}实现状态`,'成长','已实现或预留未开放；外交未开放特性不分配。');
}
for(const level of [1,10]){
 add(`capacity${level}`,`${level}级带兵上限`,'部队',`floor((${capacity.base} + 统率×${capacity.perLeadership} + (等级−1)×${capacity.perLevel})/100)×100。伤兵也占名额。`);
 add(`intentAttack${level}`,`${level}级普攻战意`,'部队','一次普攻的基础战意收入；抑气可削弱收入。伤害战法不给施法者攻击战意。');
 add(`intentHit${level}`,`${level}级受击战意`,'部队','存活且实际受直接伤害时的基础收入，较低且不随人数复制同次多段奖励；护盾完全吸收、反击与持续伤害不提供受击战意。');
}
for(const [key,label] of [['attack','攻击'],['defense','防御'],['martialPower','武技威力'],['strategyPower','谋略威力'],['discipline','军纪'],['move','移速'],['range','射程'],['attackSpeed','每秒普攻次数'],['siege','攻城属性']])
 add('level10-'+key,`10级${label}`,'部队','默认兵种、3000兵、无战场/军团/地形状态，包含静态及满兵条件被动；邻接、孤立、预备入场等须在战场结算。');
add('attackInterval','普攻间隔（步）','部队',`1级兵种间隔，1步=${COMBAT.stepMs}毫秒；攻速受固定特性影响。`);
add('minRange','普攻最小射程','部队','当前兵种的普攻盲区限制，0表示无额外最小距离限制。');
add('beats','克制兵种','部队','TROOPS.beats 的本游戏兵种关系；无表示没有指定基础克制对象。');
add('availableIds','可选战法编号','战法','默认兵种六格；实际携带以固定配置为准，换兵种不重抽。');
add('weaponTactic','默认兵器战法','战法','默认携带的兵器提供一招，按实际装备重新判断，次数与兵种战法分开。');
add('availableNames','可选战法','战法','与可选战法编号顺序一致。');
add('specialId','专属战法编号','战法','默认分支进阶对应的基础战法编号，无进阶时为空。');
add('specialPower','专属威力与概率','战法','游戏统一威力成长、控制命中与暴击规则；不是固定伤害结果。');
add('specialTerrain','专属地形影响','战法','当前战法的地形规则说明。');
for(let i=0;i<4;i++)for(const [part,label] of [['id','编号'],['category','类别'],['threshold','战意门槛'],['cooldown','冷却（步）'],['description','基础效果'],['powerDescription','威力与概率'],['terrainDescription','地形影响']])
 add(`equipped${i}-${part}`,`默认槽${i+1}${label}`,'战法','对应默认战法的当前运行定义；效果随实际兵力、威力、抗性和地形变化。');
add('stratagemIds','个人军略编号','军略','与主将/军师解锁军略列对应。未配置为空。');
add('stratagemEffects','个人军略效果','军略','按本人当前统率与智力折算的实际军略效果，不把专属自动战法等同于军略。');
add('campaignPlacement','默认战役开局位置','战役','按 newCampaign 初始化结果读取在编或待命、势力和城池；未出现不等于已招募。');
add('historicalPlacement','历史战役出场','战役','按现有历史战役配置逐一列出阵营与兵种覆盖；不据史实推测归属。');

const campaign=newCampaign(521200);
const factionName=id=>FACTIONS[id]?.name||id;
const cityName=id=>campaign.cities.find(c=>c.id===id)?.name||id;
const placements=new Map();
for(const army of campaign.armies)for(const u of army.units)placements.set(u.id,`${factionName(army.faction)}／${army.name}／${cityName(army.location)}／在编`);
for(const item of campaign.campaign.idle)placements.set(item.unit.id,`${factionName(item.faction)}／${cityName(item.location)}／待命`);
const tidy=v=>typeof v==='number'?Number(v.toFixed(6)):v;
export const GAME_RECORDS=OFFICER_MASTER_RECORDS.map(base=>{
 const u=makeOfficer(base.id),high={...u,level:10},stats=unitAttributes(u),highStats=unitAttributes(high),route=skillRoute(u),special=unitTactics(u).find(t=>t.upgrade);
 const r=Object.fromEntries(retained.map(c=>[c.key,base[c.key]]));
 r.stratagem=officerStratagems(u.id).map(k=>STRATAGEMS[k].name).join('、')||'无个人军略';
 r.special=special?.name||'默认分支无进阶';
 r.rules=RULES_VERSION;r.routeKey=SKILL_ROUTES[u.id]||CIVIC_ROUTES[u.id]?u.id:commonRouteKey(u);
 for(let i=0;i<OFFICER_TRAIT_SLOTS;i++){r[`passiveId${i}`]='';r[`passiveDomain${i}`]='';r[`passiveAvailability${i}`]='无';}
 route.forEach((key,i)=>{r[`passiveId${i}`]=key;r[`passiveDomain${i}`]={battle:'战斗',domestic:'内政',movement:'行旅',command:'指挥',diplomacy:'外交',personnel:'人事',scouting:'侦察'}[PASSIVES[key].domain];r[`passiveAvailability${i}`]=PASSIVES[key].available===false?'预留未开放':'已实现';});
 for(const level of [1,10]){const unit={...u,level},intent=intentIncome(unit);r[`capacity${level}`]=troopCapacity(unit);r[`intentAttack${level}`]=intent.attack;r[`intentHit${level}`]=intent.hit;}
 for(const key of ['attack','defense','martialPower','strategyPower','discipline','move','range','attackSpeed','siege'])r['level10-'+key]=highStats[key];
 r.attackInterval=stats.attackInterval;r.minRange=stats.minRange;r.beats=TROOPS[TROOPS[u.type].beats]?.name||'无';
 const available=availableTactics(u);r.availableIds=available.map(s=>s.id).join('、');r.availableNames=available.map(s=>s.name).join('、');
 r.specialId=special?.id||'';r.specialPower=special?.powerDescription||'不适用';r.specialTerrain=special?.terrainDescription||'不适用';
 for(let i=0;i<4;i++)for(const part of ['id','category','threshold','cooldown','description','powerDescription','terrainDescription'])r[`equipped${i}-${part}`]='未学会';
 const skills=unitTactics(u),land=skills.filter(s=>!isWeaponTactic(s.id));
 r.weaponTactic=skills.find(s=>isWeaponTactic(s.id))?.name||'无';
 land.forEach((s,i)=>{for(const part of ['id','category','threshold','cooldown','description','powerDescription','terrainDescription'])r[`equipped${i}-${part}`]=part==='category'?(s.powerSource==='combined'?'合成':s.category==='force'?'武技':s.category==='politics'?'营务':'谋略'):(s[part]??'无额外地形规则');});
 for(const role of TACTIC_ROLES[u.type])r[`role-${role.id}`]=`${role.name}：${role.ids.map(k=>TACTICS_BOOK[k].name).join(' → ')}；${role.position}；代价：${role.cost}`;
 const stratagems=officerStratagems(u.id);r.stratagemIds=stratagems.join('、');r.stratagemEffects=stratagems.map(k=>`${STRATAGEMS[k].name}：${stratagemEffectText(stratagemProfile(k,u))}`).join('；')||'无个人军略';
 r.campaignPlacement=placements.get(u.id)||'未编入默认战役';
 r.historicalPlacement=HISTORICAL_BATTLES.flatMap(s=>[0,1].flatMap(side=>customSideEntries(s.draft,side).filter(t=>t.id===u.id).map(t=>`${s.name}／${side?s.enemyName:s.ownName}／${TROOPS[t.type].name}`))).join('；')||'未配置历史战役出场';
 assert.ok(route.length<=OFFICER_TRAIT_SLOTS,u.id);assert.ok(route.every(k=>PASSIVES[k]),u.id);
 assert.ok(validLoadout(u,land.map(s=>s.id))&&validLoadout(u,recommendedTacticIds(u)),u.id);
 assert.ok(GAME_COLUMNS.every(c=>r[c.key]!==undefined),u.id+' missing fields: '+GAME_COLUMNS.filter(c=>r[c.key]===undefined).map(c=>c.key).join(','));
 return Object.fromEntries(Object.entries(r).map(([k,v])=>[k,tidy(v)]));
});

const csvCell=v=>`"${String(v??'').replaceAll('"','""')}"`;
export function exportGameOfficerTable(){
 assert.equal(GAME_RECORDS.length,OFFICER_CATALOG.length);
 assert.equal(new Set(GAME_RECORDS.map(r=>r.id)).size,OFFICER_CATALOG.length);
 assert.equal(new Set(GAME_COLUMNS.map(c=>c.label)).size,GAME_COLUMNS.length);
 const dir=new URL('../docs/',import.meta.url);mkdirSync(dir,{recursive:true});
 const rows=[GAME_COLUMNS.map(c=>c.label),...GAME_RECORDS.map(r=>GAME_COLUMNS.map(c=>r[c.key]))];
 writeFileSync(new URL('武将总表-本游戏.csv',dir),'\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n','utf8');
 const common=GAME_RECORDS.filter(r=>!r.specialId).length;
 const doc=[`# 武将总表说明（本游戏规则 ${RULES_VERSION}）`,'',
 `[打开完整 CSV](武将总表-本游戏.csv)｜${GAME_RECORDS.length} 人，${GAME_COLUMNS.length} 列。由当前运行模块生成，非旧版 Excel 转存。`,'',
 `全部 ${GAME_RECORDS.length} 人各有至多四种在场羁绊和一项独立特性。${GAME_RECORDS.length-common} 人默认兵种有进阶战法，${common} 人默认兵种使用基础招式。换兵种按个人分支重查。`,'',
 '- 表中默认属性以新建1级、3000现役为基准；另列10级同兵力静态面板、1级与10级带兵上限，便于比较。带兵上限不等于开局现役。',
 '- 兵力影响攻击、武技、谋略和攻城面板，不能把3000兵的数值当作满编队伍数值。无军团、地形、战斗状态修正；条件被动仍需按说明在战场判定。',
 '- 默认兵种与默认阵位取 makeOfficer；战役临时兵种覆盖单列。当前兵种在编制界面选择，普通模式受所在据点科技约束，战法自动携带。',
 '- 新建默认与固定配置的战法分别列出。门槛和冷却是战法基础数据，实际效果需看附带的威力/概率/地形规则。',
 '- 仅指定统帅、谋士与宗教领袖名单内的武将，在任命为军团长或军师时提供本人军略；每个陆军或舰船分支六格，个人掌握一至四招。兵器和舰船各自带一招，独立计次与冷却。本队已学的水陆通用谋略可带上船，同招共用次数和冷却。',
 '- 默认战役位置取当前战略开局；历史战役出场取实际预设。没有将原始资料的势力/城池编号当作游戏归属。',
 '- 人物姓名、字、四维、魅力、性格、义理、相性、年份、关系和生平保留本游戏名录字段；魅力、性格、义理和年份不因此获得额外战斗机制。关系列是初始资料，不是当前玩家存档修改后的关系。',
 '- 人物字段已按来源项目的“公共库加载后再读剧本”顺序核对。832条公共库记录采用 Scenario.personSet 人物资料，误导入的3条自建记录已删除，导入时排除自建库；剧本势力、官职、忠诚和当前状态不作为本游戏开局。正式属性和分配见 [武将一览表](design-tables/武将一览表.md)。',
 '- 原库官职编号、旧等级/忠诚、FeatureList、素材编号等没有直接对应当前战斗配置的技术字段不混入主表。五维、适性和简介由本游戏独立维护，人物导入不读取旧列传或写入这些能力。',
 '- CSV 使用 UTF-8 BOM、逗号分隔、双引号转义，保留中文。空数值只表示未记载/不适用；有真实0值的字段保持0。浮点值保留至多6位小数。',
 '', '重新生成：`npm run docs:officers`；`npm run docs:famous` 同时更新 CSV、字段说明和两份技能设计文档。','',
 '## 字段字典','', '| 字段 | 分类 | 本游戏口径 |','| --- | --- | --- |',
 ...GAME_COLUMNS.map(c=>`| ${c.label} | ${c.group} | ${c.description} |`),''];
 writeFileSync(new URL('武将总表-字段说明.md',dir),doc.join('\n'));
 console.log(`Exported game officer CSV: ${GAME_RECORDS.length} officers, ${GAME_COLUMNS.length} fields, rules ${RULES_VERSION}.`);
 return {rows,columns:GAME_COLUMNS,records:GAME_RECORDS};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))exportGameOfficerTable();

