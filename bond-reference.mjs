import {daySpan} from './skill-time.mjs';
import {roundResult} from './number-rules.mjs';
import {lineupGroup,lineupDetails} from './s11-lineup-reference.mjs';
import {equipmentText} from './bond-equipment.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {BOND_ASSIGNMENTS,BOND_IDS} from './data/design/bond-assignments.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {FIELD_PARTNERS,RALLY_TEXT,TACTIC_BONDS} from './data/design/field-bonds.mjs';
import {OFFICER_BY_ID,officerTemplate,scenarioOfficers,scenarioFormations,bondCores} from './officer-catalog.mjs';
const supportsRally=id=>Object.values(TACTIC_BONDS).some(rule=>rule.bonds.includes(id));
const nameOf=id=>OFFICER_BY_ID[id].name;
const pairing=({lead,peers})=>nameOf(lead)+'在场时，'+peers.map(nameOf).join('、')+(peers.length===1?'同场加 1 点。':'同场各加 1 点。');
const partnerText=id=>scenarioOfficers.length
 ?scenarioFormations.filter(f=>f.bond===id).map(f=>f.title+'　'+pairing(f)).join('\n')
 :Object.entries(FIELD_PARTNERS[id]||{}).map(([lead,peers])=>nameOf(lead)+'在场时，'+peers.map(nameOf).join('、')+'同场各加 1 点。').join('\n');

// The main scenario supplies a goal, never a live location or a faction requirement.
function pursuitRows(){
 const rows=[];
 for(const f of scenarioFormations){
  if(!f.pursuit)continue;
  const {title,bond,lead,peers,guest,hint}=f,d=BOND_DESIGNS[bond];
  const home=lead===guest?peers[0]:lead;
  const roster=[lead,...peers].map(id=>({id,troops:1}));
  const {points,tier}=lineupDetails({roster})[bond];
  const line='寻'+nameOf(guest)+'　配'+nameOf(home)+'\n'+title+' · '+d.name+' '+points+' 点';
  const details=[
   '二人同场（无宝物）　'+d.name+' '+points+' 点　'+bondTierText(d,tier-1),
   hint,
   tier<d.actions.length?'下一档　'+d.thresholds[tier]+' 点　'+d.actions[tier]:'',
   bondCores[bond]?'满档需'+bondCores[bond]+'在场':'',
   pairing(f)+'后备入场才算。行踪和出仕意愿以本局为准。'
  ];
  rows.push(['本篇·'+f.pursuit.house,'',line,details.filter(Boolean).join('\n')]);
 }
 return rows;
}

// A zero-point companion can look up their role too. These are team points only.
export function formationRows(person=null,opening=null){
 const rows=[],active=[];
 for(const f of scenarioFormations){
  const {title,bond,lead,peers,hint}=f,d=BOND_DESIGNS[bond];
  if(person&&person!==lead&&!peers.includes(person))continue;
  const present=opening?peers.filter(id=>opening.has(id)):[];
  if(opening&&!opening.has(lead)&&!present.length)continue;
  const joined=opening?.has(lead)&&present.length>0;
  const status=!opening?'':joined?'同阵 +'+present.length:opening.has(lead)?'待搭档':'待'+nameOf(lead);
  let line=d.name+(status?' · '+status:'')+'　'+nameOf(lead)+' ＋ '+peers.map(nameOf).join('、');
  if(f.pursuit)line+='\n本篇·'+f.pursuit.house+'　寻'+nameOf(f.guest);
  const rule=pairing(f)+'同一人对同一羁绊只补一次，后备入场才算。';
  const base=[lead,...peers].filter(id=>officerTemplate(id).bonds[bond]).map(id=>nameOf(id)+' '+officerTemplate(id).bonds[bond]+' 点');
  const current=joined?'本阵加点　'+present.map(nameOf).join('、'):'';
  const tiers=d.thresholds.map((n,i)=>n+' 点　'+d.actions[i]);
  (joined?active:rows).push([title,'',line,[rule,current,'原生　'+base.join('、'),hint,bondCores[bond]?'满档需'+bondCores[bond]+'在场':'',
   '3 点替换 2 点效果，4 点起保留 3 点效果并采用当前档。',...tiers].filter(Boolean).join('\n')]);
 }
 return [...active,...rows];
}
export function bondHolders(id){
 if(scenarioOfficers.length)return scenarioOfficers.map(o=>({id:o.id,name:o.name,cap:officerTemplate(o.id)?.bonds[id]})).filter(h=>h.cap);
 const holders=Object.entries(BOND_ASSIGNMENTS).filter(([,a])=>a[id]).map(([person,a])=>({id:person,name:OFFICER_DESIGNS[person].name,cap:a[id]}));
 for(const [person,o] of Object.entries(REGIONAL_BY_ID))if(o.bonds[id])holders.push({id:person,name:o.name,cap:o.bonds[id]});
 return holders;
}
export const BOND_STAT_NAMES={attack:'攻击',defense:'防御',move:'移速',attackSpeed:'攻速',siege:'攻城威力',martialPower:'武技威力',strategyPower:'谋略威力',discipline:'军纪'};
export const bondGradeLabel=d=>d.group?d.group+'羁绊':d.grade==='advanced'?'高级羁绊':'低级羁绊';
export const bondRecipients=d=>d.group?d.actions[0]:d.onceDebuff?'首次满足条件时的所有在场敌军；之后补入者不受影响':d.special==='reserveEntry'?'锁定名额内后续首次补入的己方预备队，无需持有蓄锐':d.special==='escort'?'护卫持有者相邻的其他友军':d.special==='songAttack'?d.range+'格内其他在场且非避战友军，无需持有战歌':'本方实际在场且已获得该羁绊的部队';
const pct=n=>roundResult(n*100);
function bondEffectText(d,i){
 const top=i===d.thresholds.length-1;
 switch(d.special){
 case 'attackPower':case 'defenseArmor':case 'rapidAttack':return BOND_STAT_NAMES[d.stat]+' +'+pct(d.values[i])+'%'+(d.special==='rapidAttack'?'，缩短普攻间隔，不影响战法冷却与调息':'');
 case 'intentIncome':return '普攻与受击战意获取 +'+pct(d.incomeBonus[i])+'%，最终收入四舍五入；分击仅一份攻击收入，固定鼓舞与入场奖励沿用原值';
 case 'hitIntentDeny':return '有效普攻有'+pct(d.chance[i])+'%概率阻止该次受击战意'+(top?'，满档必定生效':'')+'；分击各目标独立判定，不削减已有战意，不阻止目标攻击或友军增益，战法、反击与持续伤害不触发';
 case 'scholarPower':return '谋略威力 +'+pct(d.values[i])+'%';
 case 'martialPower':return '武技威力 +'+pct(d.values[i])+'%，羁绊激活期间常驻';
 case 'crusherAttack':case 'disciplineAttack':case 'powerDownAttack':return '首次满足条件时，使当时所有在场敌军的'+(d.statusKey==='armorBreak'?'防御':d.statusKey==='disciplineDown'?'军纪':'武技威力与谋略威力')+'降低'+pct(d.values[i])+'%，持续'+daySpan(d.debuffSteps)+'；无需命中或概率判定，后续补入者不补发；可解除，羁绊升降档不重复施加';
 case 'steadyDiscipline':return '军纪 +'+pct(d.values[i])+'%，不提供异常免疫';
 case 'spreadGuard':return '没有相邻友军（不计疑兵）时，谋略直接伤害降低'+pct(d.values[i])+'%';
 case 'finishStrike':return '对兵力 ≤'+pct(d.hpThreshold)+'% 的敌军直接伤害 +'+pct(d.values[i])+'%'+(d.criticalChance[i]?'；对命中前已破甲且符合上述兵力条件的敌军，普攻'+(top?'必定暴击':'暴击率至少'+pct(d.criticalChance[i])+'%'):'');
 case 'counterHorse':return '对骑兵直接伤害 +'+pct(d.values[i])+'%';
 case 'siegeStrike':return '对城门伤害 +'+pct(d.values[i])+'%，野战不增伤';
 case 'nearAllySpeed':return '有相邻友军（不计疑兵）时，攻速 +'+pct(d.values[i])+'%';
 case 'isolatedStrike':return '对没有相邻友军（不计疑兵）的敌军直接伤害 +'+pct(d.values[i])+'%'+(top?'；有效普攻命中后自身穿阵'+daySpan(d.phaseSteps):'');
 case 'valorIntent':return '免伤及有害效果免疫须领先来源至少'+d.immunityGap+'战意；'+'对战意严格低于自身的敌军伤害 +'+pct(d.values[i])+'%；'+(top?'免疫所有低战意来源的伤害、有害状态与战法有害效果；治疗、护盾和增益正常生效':'有'+pct(d.immunityChance[i])+'%概率免疫低战意来源的伤害');
 case 'swiftBurst':return '首次可行动前触发，此后每'+daySpan(d.period)+'可再次突进：移动力 +'+pct(d.values[i])+'%，持续'+daySpan(d.burstSteps[i])+'；无视普通拦截，枪兵仍可拦截骑兵，优先攻击可达的后排敌军。无法抵达时改攻其他可选目标，遵守占位、地形与有效集火';
 case 'physicalGuard':return '受到的物理直接伤害降低'+pct(d.values[i])+'%，不减免谋略或持续伤害';
 case 'distantStrike':return '对至少'+d.minDistance+'格外敌军的直接伤害 +'+pct(d.values[i])+'%；目标混乱、封技或失阵时，再 +'+pct(d.controlBonus[i])+'%'+(top?'，物理直接伤害无视'+pct(d.defenseIgnore)+'%防御':'')+'；不增加射程';
 case 'escort':return '每'+daySpan(d.period)+'，为相邻兵力比例最低且 ≤'+pct(d.hpThreshold)+'% 的其他友军提供'+pct(d.shieldFraction[i])+'%最大兵力的护盾，持续'+daySpan(d.shieldSteps)+'，同名取较强者'+(top?'；受伤破盾且批次结束仍存活，获得'+daySpan(d.invincibleSteps)+'护卫免伤，每队每场一次':'');
 case 'songAttack':return '有效普攻为'+d.range+'格内一队其他在场且非避战友军增加'+d.intentGain[i]+'战意，每次攻击一次；优先补足尚有次数的最近战法门槛，无此门槛时选战意最低者'+(top?'；溢出每点转为1%最大兵力护盾，上限'+pct(d.overflowShieldCap)+'%，持续'+daySpan(d.shieldSteps):'');
 case 'doubtPulse':return '每'+daySpan(d.period)+'对普攻范围内的目标有'+pct(d.chance[i])+'%概率附加'+daySpan(d.statusSteps)+'失阵'+(top?'；额外对目标'+d.range+'格内另一敌军独立判定':'');
 case 'lureAttack':return '有效普攻有'+pct(d.chance[i])+'%概率嘲讽'+daySpan(d.statusSteps)+''+(top?'；成功后锁定目标周围'+d.spreadRadius+'格，短暂延迟后使最多'+d.spreadTargets+'队其他敌军迟滞'+daySpan(d.statusSteps)+'，移出可躲避':'');
 case 'fireAttack':return '有效普攻有'+pct(d.chance[i])+'%概率灼烧'+daySpan(d.statusSteps)+'，单层按谋略威力'+pct(d.burnRate)+'%及目标军纪计算，最多三层'+(top?'；每'+daySpan(d.period)+'把己方来源既有灼烧传给其'+d.range+'格内一名未灼烧敌军，保留原单层威力与来源':'');
 case 'chainAttack':return '有效普攻灼烧敌军时，至多每'+daySpan(d.period)+'连环'+d.targets[i]+'队，范围'+d.range+'格、持续'+daySpan(d.statusSteps)+'；后续直接兵力伤害的'+pct(d.fraction[i])+'%作为额外传导总额，其他成员平分，持续伤害和传导伤害不再传导';
 case 'beautyHit':return '有效普攻削减命中目标'+d.intentDrain[i]+'战意；'+'命中单位有'+pct(d.statusChance[i])+'%概率附加'+daySpan(d.statusSteps)+'随机异常（混乱、封技、失阵、迟滞、疲弱、破甲）'+(top?'；另锁定目标周围1格，短暂延迟后对最多两队其他敌军判定异常，走出可躲避，不额外削战意':'');
 case 'lastStand':return '现役兵力 ≤'+pct(d.hpThreshold)+'%：攻击、武技、谋略威力 +'+pct(d.values[i])+'%；直接伤害降低'+pct(d.protection[i])+'%，持续伤害不减免';
 case 'routMomentum':return '直接伤害 +'+pct(d.values[i])+'%，每击溃一队再 +'+pct(d.killBonus[i])+'%；击溃'+d.killGoal+'队后'+(top?'己方全军':'持有者')+'攻速 +'+pct(d.burstSpeed[i])+'%，持续'+daySpan(d.burstDuration);
 case 'reserveEntry':return '开战锁定后续'+d.slots[i]+'支预备队：入场获得'+d.intent[i]+'战意及'+daySpan(d.entrySteps[i])+'疾行、速攻与最大兵力'+pct(d.entryShield[i])+'%护盾'+(top?'；首个普通小战法额外一次使用额度':'');
 case 'swornLink':return '持有者军纪 +'+pct(d.values[i])+'%'+(i>=1?'；直接伤害降低'+pct(d.protection[i])+'%，在场成员平均分担伤害；成员溃败后其余成员获得'+d.lossIntent+'战意':'')+(top?'；三人曾同时在场，两人溃败后最后一人另获'+daySpan(d.invincibleSteps)+'无敌':'');
 case 'lowIntent':return '谋略威力 +'+pct(d.values[i])+'%'+(top?'；军纪 +'+pct(d.extraValue)+'%':'')+'；命中前目标战意低于'+d.intentThreshold+'且已有战斗异常时，谋略直接伤害 +'+pct(d.openingBonus[i])+'%；不赠送入场法球';
 default:throw new Error('Unknown bond handler: '+d.special);
 }
}
export function bondTierText(d,i){
 if(!d.actions)return bondEffectText(d,i)+(d.grade==='basic'?'；至少'+[1,3,6][i]+'名持有者同时在场，宝物不能替代人数':'');
 const coop=d.group==='协力';
 const retained=i<2?'':coop?'保留 3 点效果。':d.actions[1]+'。';
 const note=i!==0?'':d.cooperationNote|| (coop?'每人 1 点，同向取最高。':'单将达到2点即可激活。');
 return retained+d.actions[i]+'。'+note;
}
export function bondReference(id){
 const d=BOND_DESIGNS[id];if(!d||!BOND_IDS.includes(id))return null;
 const rows=d.thresholds.map((n,i)=>[n+' 点','',bondTierText(d,i)]);
 return {title:d.name+' · 羁绊说明',groups:[{name:d.name,rows}]};
}
export function bondOverview(){
 const ids=scenarioOfficers.length?BOND_IDS.filter(id=>BOND_DESIGNS[id].group!=='协力'||bondHolders(id).length):BOND_IDS;
 const groups=[...new Set(ids.map(id=>BOND_DESIGNS[id].group))].map(name=>({name,rows:ids.filter(id=>BOND_DESIGNS[id].group===name).map(id=>{
  const d=BOND_DESIGNS[id];
  const holders=bondHolders(id).sort((a,c)=>c.cap-a.cap);
  const list=[3,2,1].map(n=>[n,holders.filter(h=>h.cap===n).map(h=>h.name)]).filter(([,people])=>people.length).map(([n,people])=>n+' 点　'+people.join('、')).join('\n');
  const partners=partnerText(id);
  const notes=[scenarioOfficers.length&&bondCores[id]?'满档核心　'+bondCores[id]:'',partners?'同阵加点\n'+partners:'',supportsRally(id)?RALLY_TEXT:''];
  return [d.name,'',d.summary+'\n'+d.thresholds.join(' / ')+' 点',[...notes,...d.thresholds.map((n,i)=>n+' 点　'+bondTierText(d,i)),list?'\n持有武将\n'+list:''].filter(Boolean).join('\n')];
 })}));
 const guide=lineupGroup();
 if(guide)groups.push(guide);
 const pursuits=pursuitRows();
 if(pursuits.length)groups.push({name:'求贤',search:'查本篇势力、武将或羁绊',rows:pursuits});
 if(scenarioFormations.length)groups.push({name:'搭档',search:'查同阵名称、武将或羁绊',rows:formationRows()});
 return {overview:true,title:'羁绊一览',groups};
}
