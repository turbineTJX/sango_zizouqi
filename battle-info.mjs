import {timeLeft} from './skill-time.mjs';
import {battleSupplyPenalty,unitAttributes} from './unit-stats.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {roundResult} from './number-rules.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {isDeploying,isReinforcementCouncil,attackRange,battleReadyTactic,battleStratagems} from './engine.mjs';
import {pinningSpear,isTargetable,canStrikeFrom} from './engagement.mjs';
import {pursuit} from './field-actions.mjs';
import {hexDistance} from './hex-grid.mjs';
import {battleHealth} from './battle-health-view.mjs';
import {hasStatus,unitTactics,openingTacticTarget,openingThreshold,personalTactic} from './tactics.mjs';
import {tacticRecovery,tacticUsesLeft,tacticUseLimit,tacticReadyAt} from './tactic-tempo.mjs';
import {TERRAIN_NAMES,unitTerrain} from './battlefield.mjs';
import {hidden} from './battle-status-rules.mjs';
import {battleArrivalLabel} from './reinforcement-arrival.mjs';
import {ROUT_INTENT_LABEL} from './battle-log.mjs';
import {frontlineCapacity} from './army-trait-rules.mjs';
import {breakoutOpening,fireSpreads,lockLead,lockPower,rushBonus,tacticAimTargets} from './tactic-aim.mjs';
import {rallyStatus} from './field-tactics.mjs';
import {contributes,baseBonus} from './field-rules.mjs';

const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>roundResult(v||0);
import {retreatLabel} from './battle-retreat.mjs';
const stateNames={active:'在场',reserve:'预备队',defeated:'已溃败',withdrawn:'已撤离'};
const fieldNames={'战场位置':'位置','当前行动':'行动','本场伤兵':'伤兵','当前战意':'战意','当前可用情况':'施放条件','按当前局面可施放的目标':'目标','最近作用对象':'作用目标'};
export const battleFieldValue=value=>Array.isArray(value)?listDetail('作用目标',['目标'],value.map(name=>[name]),'个'):esc(value);
const fields=rows=>`<dl class="battle-info-fields">${rows.flatMap(([label,value])=>label==='阵营 / 状态'?[['阵营',String(value).split(' · ')[0]],['状态',String(value).split(' · ').slice(1).join(' · ')]]:[[fieldNames[label]||label,value]]).map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${battleFieldValue(value)}</dd></div>`).join('')}</dl>`;
function activeTacticLabel(u){
 const aim=u.tacticAim||u.movementAim;
 return aim?personalTactic(u,aim.skillId).name+' · '+(u.tacticAim?'蓄势':'推进'):'';
}
// Only current friendly opportunities. The command itself rechecks after
// resolving its effects, including a possible change to the active lineup.
export function commandRallyPreview(b){
 if(!b.deploymentLocked||b.result||b.sides[0].retreat)return [];
 const skills=[];
 for(const u of b.sides[0].units){
  const skill=rallyStatus(b,u)?.skill;
  if(skill)skills.push(u.name+'的'+skill.name);
 }
 return skills;
}
function pursuitHint(b,u){
 if(hasStatus(b,u,'disarm')||u.field?.disarmUntil>b.tick)return;
 const {range,minRange}=unitAttributes(u,b);
 const names=[];
 for(const t of b.sides[1-u.side].units){
  const key=pursuit(b,u,t);
  if(!key||!isTargetable(b,t,u)||!canStrikeFrom(b,u,t))continue;
  const d=hexDistance(u,t);
  if(d>range||d<minRange)continue;
  names.push(t.name);
  if(key==='bondRelief')return '普攻'+t.name+'时可消耗 40 战意，追加 200% 威力一击';
 }
 if(names.length)return '普攻'+names.join('、')+'时可追加 150% 威力一箭，前排须保持牵制';
}
function formationHint(b,u){
 const aim=u.tacticAim||u.movementAim;
 if(!aim){
  const piercer=unitTactics(u).find(t=>t.upgrade&&['spearThrust','splitArmor'].includes(t.id)&&tacticUsesLeft(u,t)>0);
  if(!piercer)return;
  const enemy=b.sides[1-u.side].units.find(t=>contributes(b,t)&&!hidden(b,t)&&hexDistance(u,t)===1&&hasStatus(b,t,'shield'));
  if(!enemy)return;
  return enemy.name+'有盾，'+(hasStatus(b,u,'rapidAdvance')?'突进中，'+piercer.name+'的削盾上限已翻倍':'让本队在突进时打出'+piercer.name+'，削盾上限翻倍');
 }
 const s=personalTactic(u,aim.skillId);
 if(!s.upgrade||s.signature)return;
 if(u.movementAim)return s.id==='rush'?'已冲 '+aim.index+' 格，当前增伤 '+rushBonus(aim.index)+'%，按实际推进结算':null;
 const targets=tacticAimTargets(b,u,aim,s).filter(t=>!t.isDecoy&&!hidden(b,t));
 if(!targets.length)return;
 if(s.id==='wildfire'){
  const main=targets.find(t=>t.id===aim.targetId);
  if(!main)return;
  if(fireSpreads(b,u,aim,main))return main.name+'已着火，燎原可烧遍锁区。再命中一支已燃敌军可打出 300% 威力';
  if(!hasStatus(b,main,'burn'))return '命中前点燃'+main.name+'，可烧遍锁区';
 }
 if(s.id==='breakout'){
  const blocker=pinningSpear(b,u,{braced:true});
  if(blocker)return blocker.name+'的方阵正强拦本队，暂时无法追击或加速';
  const exposed=targets.find(t=>breakoutOpening(b,t));
  if(exposed)return exposed.name+'已有破绽，'+(hasStatus(b,u,'rapidAdvance')?'保持突进，打伤后减伤并重置普攻':'横冲前获得突进，打伤后减伤并重置普攻');
  return '先封技、破甲、眩晕或混乱敌军，配合突进抢出普攻';
 }
 if(s.id==='silencePlan'){
  if(targets.length<2)return '需同时命中两队，前排贴住目标才能延长封技';
  const pinned=targets.map(t=>[t,lockLead(b,u,t)]).filter(([,lead])=>lead!==null);
  return pinned.map(([t,lead])=>t.name+'被贴住，'+(lead>=10?'我方战意高 '+lead+'，威力 '+lockPower(lead)+'%，可尝试混乱':'再拉开 '+(10-lead)+' 战意可尝试混乱')).join('。')||'近战贴住敌人可延长封技，战意占优还能尝试混乱';
 }
}
// Advice uses the visible loadout and current telegraph. No prediction of
// target selection, command timing or future control rolls.
function counterHint(b,u){
 if(u.isDecoy||hidden(b,u))return;
 const skill=unitTactics(u).find(s=>s.upgrade);
 if(!skill)return;
 if(skill.id==='pursuitCut')return '用列阵枪兵强拦骑将，别让他夹击破甲、眩晕或混乱的主力';
 if(skill.id==='phalanx')return '从两面接敌，或贴住后排，别让枪兵只守一路给正后方的弓弩补盾';
 if(skill.id==='warCry')return '别让两队并排贴进扇面。分路进攻，或在怒喝命中前打断他';
 if(skill.id==='discern')return '有盾、减伤、突进或方阵时容易被破计重创。跟敌军拉开距离，再给主力加盾';
 if(skill.id==='breakout'){
  const guard=pinningSpear(b,u,{braced:true});
  if(guard)return guard.name+'的方阵正强拦此骑，压住无双追击和攻速。横冲仍会造成伤害';
  if(pinningSpear(b,u))return '枪兵已强拦此骑，猛将连击和反扫受阻。列阵还能压住无双追击和攻速';
  return '让枪兵正面接敌并列阵，压住无双追击和攻速。远射部队留在枪阵后方';
 }
 if(skill.id==='rush'){
  const guard=pinningSpear(b,u);
  if(guard)return guard.name+'已拦住骑兵，可用戟兵的摧坚夹击';
  return '把枪兵放在骑兵和射手之间。拦住冲锋后，用摧坚或射马追击';
 }
 if(skill.id==='wildfire'){
  const aim=u.tacticAim;
  const main=aim?.skillId===skill.id&&tacticAimTargets(b,u,aim,skill).find(t=>t.id===aim.targetId&&!t.isDecoy);
  if(main&&fireSpreads(b,u,aim,main)){
   const rescue=battleHealth(main).wounded>0&&battleStratagems(b,0).includes('heal');
   return main.name+'已着火，燎原可能烧遍锁区。'+(rescue?'命中前用抚军安众救回伤兵可扑火':'可尝试打断蓄势，阻止传火');
  }
  return '分开接敌，派骑兵绕向弓弩。燎原命中前扑灭主目标身上的火，可阻止传火';
 }
 if(skill.id==='silencePlan')return skill.signature?'主力倒戈后分散护卫，避免连环计续时又打掉两队战意':'分开前排，避免两队同时被贴住。战意落后越多，锁谋造成的混乱越久';
 if(skill.id==='splitArmor')return '摧坚在突进时削盾更强。别让己方骑兵被枪兵拦住，给敌军夹击的机会';
 if(skill.id==='spearThrust')return '贯甲在突进时削盾更强，等敌军突进结束再补盾，或先控住枪兵';
}
function tacticActionBlocks(b,u){
 const reasons=[];
 if(isReinforcementCouncil(b))reasons.push('援军军议中');
 if(b.sides[u.side].retreat)reasons.push('全军撤退中');
 else if(u.withdrawing)reasons.push('部队撤离中');
 for(const [key,label]of [['stasis','避战'],['stun','眩晕'],['confuse','混乱'],['seal','封技'],['stealth','伏兵']]){
  if(hasStatus(b,u,key))reasons.push(label+'中');
 }
 if(u.disengage)reasons.push('脱战准备');

 return reasons;
}
function currentIntentThreshold(b,u,s){
 const early=u.hp>0&&u.status==='active'&&openingTacticTarget(b,u,s,attackRange(b,u));
 const threshold=early?openingThreshold(s):s.threshold;
 return Math.max(s.intentCost,threshold+3*baseBonus(b,1-u.side,'bondDebate'));
}
export function battleTacticConditions(b,u,s){
 const reasons=[];
 if(b.result)reasons.push('战斗已结束');
 else if(isDeploying(b))reasons.push('战前布阵，尚未开战');
 if(u.status!=='active'||u.hp<=0)reasons.push((stateNames[u.status]||'不在场')+'，不能施放');
 if(s.passive)return [hasStatus(b,u,'stealth')?'伏兵中，首击破隐':u.entryStatusesApplied?'入场效果已使用':'首次入场时触发'];
 if(!b.result&&u.status==='active'&&u.hp>0){
  const casting=activeTacticLabel(u);
  reasons.push(...tacticActionBlocks(b,u));
  if(casting)return [...reasons,casting];
 }
 if(tacticUsesLeft(u,s)<=0)reasons.push('本场次数已用尽');
 const threshold=currentIntentThreshold(b,u,s);
 if((u.intent||0)<threshold)reasons.push('战意不足，还差 '+num(threshold-(u.intent||0)));
 const cd=Math.max(0,tacticReadyAt(u,s)-b.tick),recovery=Math.max(0,(u.tacticRecoveryUntil||0)-b.tick);
 if(cd)reasons.push('冷却还剩'+timeLeft(cd));
 if(recovery)reasons.push('调息还剩'+timeLeft(recovery));
 if(s.attackOrb&&hasStatus(b,u,'attackOrb'))reasons.push('当前强化普攻剩余 '+u.statuses.attackOrb.charges+' 次');
 return reasons;
}
export function battleUnitSummary(b,u){
 if(u.side===1&&!isDeploying(b)&&hidden(b,u))return [['阵营','敌军'],['状态','伏兵'],['战场位置','尚未识破'],['当前行动','无法观测']];
 const side=b.sides[u.side],reserve=u.status==='reserve',health=battleHealth(u);
 const location=u.status==='active'?`第 ${u.x+1} 列 / 第 ${u.y+1} 行（${TERRAIN_NAMES[unitTerrain(b,u)]}）`:reserve?'场外预备区':u.status==='withdrawn'?'已离开战场':'已退出战斗';
 let action=b.result?'战斗已结束':isDeploying(b)?'等待确认布阵':u.status!=='active'?(stateNames[u.status]||'不在场'):side.retreat?'执行全军撤退':hasStatus(b,u,'confuse')?'混乱，阵位失序':u.action||'等待行动';
 const rows=[['阵营',u.side===0?'我军':'敌军'],['状态',stateNames[u.status]||u.status],['战场位置',location],['当前行动',action],['当前兵 / 可恢复上限 / 原上限',`${num(health.current)} / ${num(health.recoverable)} / ${num(health.maximum)}`],['本场伤兵',num(health.wounded)],['当前战意',num(u.intent)]];
 if(side.field?.shield>0)rows.push(['虎卫共用盾',String(side.field.shield)]);
 if(u.field?.heroine)rows.push(['巾帼','普通战法进阶']);
 for(const [key,label] of [['turnedUntil','倒戈'],['disarmUntil','枪将缴械'],['standUntil','死士免死'],['poisonUntil','禁止救治']]){
  if(u.field?.[key]>b.tick)rows.push([label,'剩余 '+timeLeft(u.field[key]-b.tick)]);
 }
 if(u.field?.duel?.until>b.tick){
  const foe=b.sides[1-u.side].units.find(t=>t.id===u.field.duel.id&&t.hp>0&&t.status==='active'&&!t.withdrawing);
  if(foe)rows.push(['单挑',foe.name+'　剩余 '+timeLeft(u.field.duel.until-b.tick)]);
 }
 if((u.bondEntry?.zocUntil||0)>b.tick)rows.push(['骑将入场突破',`无视拦截（生效中）`]);
 if((u.bondEntry?.powerUntil||0)>b.tick)rows.push(['先登入场',`武技威力 +${Math.round(u.bondEntry.power*100)}%（生效中）`]);
 const reserveReward=side.bondReserve?.awarded.find(a=>a.id===u.id);if(reserveReward){const d=BOND_DESIGNS.bondReserve,tier=side.bondReserve.tier-1;rows.push(['蓄锐入场',`已领取${d.intent[tier]}战意、${timeLeft(d.entrySteps[tier])}疾行与速攻及${Math.round(d.entryShield[tier]*100)}%护盾`+(reserveReward.skill?'；普通小战法额外一次额度':'')]);}
 const penalty=battleSupplyPenalty(u,b);if(penalty)rows.push(['军团缺粮','攻击与三项威力 −'+Math.round(penalty*100)+'%']);
 rows.push(['撤离',retreatLabel(u.retreatAt)]);
 if(u.withdrawing&&u.status==='active')rows.push(['撤离状态','前往己方出口，途中仍可受击；离场后本场不再入场']);
 if(u.side===1&&!b.result&&contributes(b,u)){
  const advice=counterHint(b,u);
  if(advice)rows.push(['应对建议',advice]);
 }
 if(reserve&&!b.result){
  const active=side.units.filter(v=>v.status==='active'&&v.hp>0).length;
  rows.push(['入场条件',side.retreat?'撤退中，不再入场':u.arrivalConfirmed===false||(u.arrivalTick||0)>b.tick?'援军尚未抵达（'+battleArrivalLabel(b,u)+'）':side.blockadeUntil>b.tick?'援路受阻':isDeploying(b)?'战前预备队':active>=frontlineCapacity(b,u.side)?`在场 ${active} 队，暂无出场名额；待撤离或溃败产生空缺`:'等待出场名额和可用位置']);
 }
 if(u.status==='active'&&!b.result&&!isDeploying(b)){
  const skills=unitTactics(u).filter(s=>!s.passive),remaining=skills.filter(s=>tacticUsesLeft(u,s)>0);
  let tactic=tacticActionBlocks(b,u)[0]||activeTacticLabel(u);
  if(!tactic){
   const ready=battleReadyTactic(b,u);
   if(ready)tactic=(ready.approach?'接近支援对象 · ':'待施放：')+ready.skill.name+(ready.approach?'':'（'+ready.reason+'）');
   else if(!skills.length)tactic='无主动战法';
   else if(!remaining.length)tactic='次数已用尽，继续普攻';
   else if(u.tacticRecoveryUntil>b.tick)tactic='调息还剩'+timeLeft(u.tacticRecoveryUntil-b.tick);
   else{
    const conditions=remaining.map(s=>battleTacticConditions(b,u,s));
    tactic=conditions.some(r=>!r.length)?'等待目标':conditions.every(r=>r.some(reason=>reason.startsWith('冷却还剩')))?'冷却中':'等待战意或冷却';
   }
  }
  rows.push(['攻击',u.cooldown>0?'准备中':'就绪'],['战法',tactic]);
  if(u.side===0&&contributes(b,u)&&!u.disengage){
   const hint=formationHint(b,u),recover=rallyStatus(b,u);
   if(hint)rows.push(['战法配合',hint]);
   const follow=pursuitHint(b,u);
   if(follow)rows.push(['普攻配合',follow]);
   if(recover)rows.push(['军略重整',recover.missing||'保持羁绊满档，施放军略可恢复'+recover.skill.name+'一次并清除冷却']);
  }
 }
 const impacts=(b.effects||[]).filter(e=>e.from===u.id&&e.phase==='impact'&&!e.missed&&e.label!==ROUT_INTENT_LABEL);
 const units=b.sides.flatMap(s=>s.units),names=[];
 for(const id of new Set(impacts.map(e=>e.to))){
  if(!id)continue;
  const target=units.find(x=>x.id===id);
  if(target?.side===1&&hidden(b,target))continue;
  const name=target?.name||b.buildings?.find(a=>a.id===id)?.name||(id===b.siege?.gate.id?'城门':id);
  if(name)names.push(name);
 }
 if(names.length)rows.push(['最近作用对象',names.length===1?names[0]:names]);
 return rows;
}
export function battleUnitSummaryMarkup(b,u){return `<section class="battle-info-current" data-battle-info="current"><h3>战况</h3>${fields(battleUnitSummary(b,u))}</section>`;}

export function battleTacticAvailability(b,u,s){
 const reasons=battleTacticConditions(b,u,s),equipped=unitTactics(u).some(t=>t.id===s.id);
 if(!equipped)reasons.unshift('本场未携带');
 let state=reasons.join('；'),target='—';
 if(equipped&&!reasons.length&&!s.passive){
  const ready=battleReadyTactic(b,u);
  if(ready?.skill.id===s.id){
   state=ready.approach?'接近支援对象':'等待施放（'+ready.reason+'）';target=ready.target.name;
  }else if(ready?.approach)state='接近支援对象 · '+ready.skill.name;
  else state=ready?'当前选择「'+ready.skill.name+'」（'+ready.reason+'）':'暂无目标';
 }
 return {state:state||'持续光环',target};
}
export function battleTacticDetailMarkup(b,u,s){
 const {state,target}=battleTacticAvailability(b,u,s);
 const rows=[['当前可用情况',state],['按当前局面可施放的目标',target]];
 if(!s.passive)rows.push(['剩余次数',`${tacticUsesLeft(u,s)} / ${tacticUseLimit(u,s)}`],['战意 / 门槛 / 消耗',`${num(u.intent)} / ${currentIntentThreshold(b,u,s)} / ${s.intentCost}`],['冷却',tacticReadyAt(u,s)>b.tick?timeLeft(tacticReadyAt(u,s)-b.tick):'就绪'],['调息',(u.tacticRecoveryUntil||0)>b.tick?timeLeft(u.tacticRecoveryUntil-b.tick):'就绪'],['施放后',tacticRecovery(s)?'调息1天':'免调息，本招仍需冷却']);
 return `<section class="battle-info-current" data-battle-info="tactic"><h3>战法</h3>${fields(rows)}</section>`;
}
