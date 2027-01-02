import {DAY,orderDuration,dayCount,refreshDays} from './skill-time.mjs';
import {orderSummary} from './officer-commands.mjs';
import {percentText} from './number-rules.mjs';
import {OFFICER_BY_ID,officerTemplate} from './officer-catalog.mjs';
import {STRATAGEMS} from './active-stratagems.mjs';
import {OFFICER_ASSIGNMENTS} from './data/design/assignments.mjs';
import {STRATAGEM_ATTRIBUTE_RULES} from './data/design/stratagem-attributes.mjs';
import {commandProtectionDuration} from './command-protection.mjs';
import {combinationProfile,combinationText} from './stratagem-combinations.mjs';
export {STRATAGEMS,STRATAGEM_POOL} from './active-stratagems.mjs';
export const stratagemEligible=id=>Object.hasOwn(OFFICER_BY_ID,id)&&officerStratagems(id).length>0;
export const stratagemLimit=id=>!stratagemEligible(id)?0:officerStratagems(id).length;
export const OFFICER_STRATAGEMS=Object.freeze(Object.fromEntries(Object.entries(OFFICER_ASSIGNMENTS).map(([id,a])=>[id,Object.freeze([...a.stratagems])])));
export const officerStratagems=id=>OFFICER_ASSIGNMENTS[id]?.stratagems??officerTemplate(id)?.stratagems??[];
export const commanderStratagems=c=>c&&['leader','advisor'].includes(c.role)&&stratagemEligible(c.id)?officerStratagems(c.id):[];
export const availableBattleCommanders = (side,tick=0) => side.retreat ? [] : (side.commanders||[]).filter(c=>side.units.some(u=>u.id===c.id && u.hp>0 && !u.withdrawing && (u.arrivalTick||0)<=tick && u.arrivalConfirmed!==false && ['active','reserve'].includes(u.status)));
export function battleStratagemProfile(b,key,side=0){
 const providers=availableBattleCommanders(b.sides[side],b.tick).filter(c=>STRATAGEMS[key]?.scope.anchor!=='provider'||b.sides[side].units.some(u=>u.id===c.id&&u.status==='active'&&!(u.statuses?.stasis?.until>b.tick)));
 return selectStratagemSource(providers,key);
}
export const STRATAGEM_RULE_TEXT='军团长和军师各自最多提供一项军略。部队抵达且有兵力、未撤离时可用。两人军略相同，取效果较强者。军略蓄满后可下令，奇兵突入每场限一次。';

const baseStrength={shield:.25,heal:.2,cleanse:1,firestorm:1};
export const outerShieldStrength=p=>p.strength*(STRATAGEMS[p.key].outerStrength/STRATAGEMS[p.key].baseStrength);
export function stratagemProfile(key,holder,bondBonus=0){
 const s=STRATAGEMS[key];if(!s||!holder)return null;
 const u={...OFFICER_BY_ID[holder.id],...holder},effect=s.effect||key;
 const weights=s.weights,r=STRATAGEM_ATTRIBUTE_RULES;
 const score=Object.entries(weights).reduce((n,[k,w])=>n+(u[k]??0)*w,0),power=Math.round(Math.max(r.min,Math.min(r.max,2**((score-r.reference)/r.doublingPoints)))*10000)/10000;
 const bondStrength=0;
 const strength=(s.baseStrength??baseStrength[effect]??1)*(s.scaling==='strength'?power:1);
 const combination=s.combination?combinationProfile(s,power):null;
 const duration=combination?Math.max(...[...combination.benefits,...combination.penalties].map(e=>e.steps)):['invincible','stun','magicImmunity','holdFirm','fireSignal'].includes(effect)&&s.duration?DAY:Math.min(s.cooldown-DAY,orderDuration(s.duration,s.scaling==='duration'?power:1));
 return {key,count:s.baseCount??0,bondStrength,id:u.id,name:u.name,role:holder.role||'leader',leadership:u.leadership,intellect:u.intellect,power,score,weights,strength:effect==='forceReserve'?Math.round(strength):strength,duration,resolve:effect==='cleanse'?orderDuration(s.resolve,power):0,cooldown:s.cooldown,...(effect==='heal'?{woundedRecovery:Math.min(1,s.woundedRecovery*power)}:{}),...(combination?{combination}:{})};
}
export function selectStratagemSource(commanders,key,bondBonus=0){
 return (commanders||[]).filter(c=>commanderStratagems(c).includes(key)).map(c=>stratagemProfile(key,c,bondBonus)).sort((a,b)=>b.power-a.power||Number(a.role!=='leader')-Number(b.role!=='leader')||a.id.localeCompare(b.id))[0]||null;
}
export function stratagemScopeText(s){
 const r=s.scope;
 if(r?.anchor==='provider')return `施放者本队周围${r.radius}格 · 其他友军`;
 if(r?.shape==='unit')return '单支友军';
 if(r?.shape==='circle')return `圆形半径${r.radius}格`;
 if(r?.shape==='rectangle')return `矩形${r.width}×${r.height}格，可旋转`;
 return r?.shape==='battlefield'?'全战场 · 不分敌我':r?.shape==='reserve'?'已抵达后备部队':'全军效果';
}
export function stratagemEffectSummary(p){
 if(!p)return '无可用提供者';
 if(p.combination)return combinationText(p);
 // Keep amounts in the detailed effect and targeting preview. These adjectives
 // compare this commander's strength to the same order at its base power.
 const amount=p.power<.75?'少量':p.power>=1.25?'大量':'';
 if(p.key==='sowDiscord')return '削减至多两队战意，战意差越大削减越多';
 if(p.key==='holdFirm')return '大幅减伤 '+dayCount(p.duration)+' 天，被多队近战贴住或解控时更强。仅解控时获得坚定';
 if(p.key==='shareIntent')return '将富余战意分给至多两队';
 if(orderSummary(p))return orderSummary(p);
 const s=STRATAGEMS[p.key],effect=s.effect||p.key,percent=percentText;
 const text={shield:'中心和相邻友军获'+amount+'护盾，外圈盾量较少',heal:'救回'+amount+'伤兵，救治成功可扑火',cleanse:'驱散异常 · 坚定 '+dayCount(p.resolve)+' 天',forceReserve:'额外上阵 '+p.count+' 队，入场战意 +'+p.strength,tacticRefresh:'恢复战法次数 · 冷却 −'+refreshDays(p.strength)+'天',catastrophe:s.strikes+' 道雷火 · 敌我皆伤',blockade:'封锁敌军补位',firestorm:'灼烧敌军，对舰船火势更强',invincible:'无敌',ambush:'伏兵',stun:'眩晕',rapidAdvance:'突进，中心和相邻可续战法突进',magicImmunity:'魔免',eightFormation:'异常阵地'}[effect];
 const duration=s.disciplineDuration?dayCount(commandProtectionDuration(0,p.power))+'～'+dayCount(commandProtectionDuration(Infinity,p.power)):dayCount(p.duration);
 return text+(duration?' · '+duration+' 天':'');
}
export function stratagemEffectText(p){
 if(p?.combination)return p.name+'（统'+p.leadership+'／智'+p.intellect+'） · '+stratagemScopeText(STRATAGEMS[p.key])+' · '+combinationText(p)+' · 冷却 '+dayCount(p.cooldown)+' 天';
 if(!p)return '无符合任职条件的提供者';const s=STRATAGEMS[p.key],e=s.effect||p.key,percent=percentText;
 const cooldown=' · 冷却 '+dayCount(p.cooldown)+' 天';
 if(orderSummary(p))return p.name+' · '+stratagemScopeText(s)+' · '+orderSummary(p)+cooldown;
 const detail=({shield:'中心和相邻友军获兵力上限 '+percent(p.strength)+' 的护盾，外圈 '+percent(outerShieldStrength(p)),heal:'救回本场可救伤兵的'+percent(p.woundedRecovery)+'，每队最多恢复兵力上限的'+percent(p.strength)+'，实际救回伤兵的部队解除灼烧，火场仍在',cleanse:'驱散全部战斗异常（保留缺粮），获得坚定 '+dayCount(p.resolve)+' 天',forceReserve:'额外上阵 '+p.count+' 队，入场战意 +'+p.strength+'，溃败或离场后不补名额',tacticRefresh:'刷新已抵达存活部队全部主动战法次数（含专属），独立冷却缩短 '+refreshDays(p.strength)+' 天，保留调息',catastrophe:'敌我皆受影响；全战场随机 '+s.strikes+' 道雷火，半径 '+s.strikeRadius+' 格；每次伤害 '+percent(p.strength*(s.randomDamage?.min||0))+'～'+percent(p.strength*(s.randomDamage?.max||0))+' 初始兵力',blockade:'阻止敌方预备队正常补位，可用奇兵突入突破',firestorm:'施加灼烧，总火势 '+percent(p.strength)+'，按全部合法在场敌军分摊',invincible:'军阵无敌，仍可行动',ambush:'伏兵，接敌首击使目标混乱',stun:'眩晕，停止行动并打断战法',rapidAdvance:'突进，移动力+1、无视普通拦截。中心和相邻部队的战法突进可续至军略时长，不累加',magicImmunity:'魔免，驱散战斗异常，仅承受物理普攻',eightFormation:'奇阵每场一次，按目标军纪判定异常（10%～60%），异常持续 1 天'})[e];
 const duration=s.disciplineDuration?' · 按受益者军纪持续 '+dayCount(commandProtectionDuration(0,p.power))+'～'+dayCount(commandProtectionDuration(Infinity,p.power))+' 天':p.duration?' · '+dayCount(p.duration)+' 天':'';
 return p.name+'（统'+p.leadership+'／智'+p.intellect+'） · '+stratagemScopeText(s)+' · '+detail+duration+(s.shipFireBonus?' · 对舰船火势 +'+percent(s.shipFireBonus):'')+cooldown+(s.maxUses?' · 每场'+s.maxUses+'次':'');
}
