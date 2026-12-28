import {detailLink} from './ui-detail-table.mjs';
import {leadRange} from './field-lead-view.mjs';
import {officerLead,supportsLeads} from './field-leads.mjs';
import {contributes,partnerIds} from './field-rules.mjs';
import {bondReference,bondGradeLabel,formationRows} from './bond-reference.mjs';
import {lineupGroup} from './s11-lineup-reference.mjs';
import {scenarioFormations,scenarioOfficers,OFFICER_BY_ID} from './officer-catalog.mjs';
import {armyFrontlineCapacity} from './army-trait-rules.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {personalBondStrength,nativeBondLevels,bondLevels,sideBondDetails,bondOnField,activeBonds,adjacentBondAlly,bondSwiftEffect} from './bonds.mjs';
import {hidden} from './battle-status-rules.mjs';
import {bondIcon,BOND_VISUALS} from './bond-icons.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(id,label)=>`<button class="unit-trait-name bond-grade-${BOND_DESIGNS[id].grade}" aria-label="${esc(label)}，${bondGradeLabel(BOND_DESIGNS[id])}，查看详情" data-action="ability-reference" data-kind="bond" data-id="${esc(id)}">${bondIcon(id)}${esc(label)}</button>`;
function formationButton(person,opening){
 if(!scenarioOfficers.length)return '';
 const rows=formationRows(person,opening);
 const groups=rows.length?[{name:'搭档',rows}]:[];
 const guide=lineupGroup(person,opening);
 if(guide)groups.push(guide);
 if(!groups.length)return '';
 const data={overview:true,title:person?'搭档与阵容':'首发配阵',groups};
 return ` <button class="text-button" data-formations data-action="text-details" data-details="${esc(JSON.stringify(data))}">${guide?'配阵':'搭档'} ${rows.length+(guide?.rows.length||0)}</button>`;
}
function leadButton(u,b){
 const d=scenarioOfficers.length&&(b?supportsLeads(b):u.id?.startsWith('s11-'))&&officerLead(u.id);
 if(!d)return '';
 const rows=[[d.name,'',leadRange(d)+'。'+d.description],['时机','','开战后点底栏“点将”查看目标。第 3 回合起每方共两次，间隔 15 回合，每人限一次，不耗军略。']];
 return ' '+detailLink('点将 · '+u.name,[{name:'领战',rows}],'领战 · '+d.name);
}
export function personalBondsMarkup(u,b=null,{compact=false}={}){
 const {base,levels,points,treasurePoints}=personalBondStrength(u),active=new Set(activeBonds(b,u).filter(d=>d.special!=='entryPower'||(u.bondEntry?.powerUntil||0)>(b?.tick||0)).map(d=>d.id));
 if((u.hp??Infinity)>(u.maxHp??0)*(BOND_DESIGNS.bondLastStand.hpThreshold))active.delete('bondLastStand');
 if(!adjacentBondAlly(b,u))active.delete('bondMuster');
 if(!bondSwiftEffect(b,u))active.delete('bondSwift');
 if(adjacentBondAlly(b,u))active.delete('bondSpread');
 return `<section class="personal-bonds">${compact?'':`<h4>羁绊 <small>合计 ${points} 点${treasurePoints?'（含宝物 +'+treasurePoints+'）':''}</small> <button class="text-button" data-action="bond-overview">一览</button>${formationButton(u.id)}${leadButton(u,b)}</h4>`}${Object.keys(levels).map(id=>`<span class="bond-personal ${(levels[id]||0)>0?'learned':''}">${link(id,`${BOND_DESIGNS[id].name}${levels[id]||0}${levels[id]>(base[id]||0)?'（'+(base[id]?base[id]+'＋':'')+'宝物'+(levels[id]-(base[id]||0))+'）':''}${active.has(id)?' · 生效':''}`)}</span>`).join('')}</section>`;
}
export function bondSummary(units,b=null,side=0){
 const eligible=b?(b.sides[side]?.units||[]).filter(u=>contributes(b,u)):units.filter(u=>(u.hp??u.troops)>0&&!u.isDecoy);
 const sums=b?sideBondDetails(b,side):sideBondDetails({sides:[{units:eligible.map(u=>({...u,status:'active',hp:u.hp??u.troops}))}]},0);
 if(b?.sides[side]?.bondReserve?.tier&&!sums.bondReserve)sums.bondReserve={points:0};
 if(b?.sides[side]?.bondPeach?.members.length&&!sums.bondPeach)sums.bondPeach={points:0};
 return Object.entries(sums).filter(([id,s])=>s.points>0||id==='bondReserve'&&b?.sides[side]?.bondReserve?.tier||id==='bondPeach'&&b?.sides[side]?.bondPeach?.members.length).map(([id,s])=>{const d=BOND_DESIGNS[id],tier=s.tier||0;return {id,...d,...(d.special==='lastStand'?{triggeredMembers:eligible.filter(u=>bondLevels(u)[id]>0&&u.hp<=u.maxHp*d.hpThreshold).map(u=>u.name)}:{}),...(id==='bondReserve'&&b?.sides[side]?.bondReserve?{lockedTier:b.sides[side].bondReserve.tier,remaining:Math.max(0,(d.slots[b.sides[side].bondReserve.tier-1]||0)-b.sides[side].bondReserve.awarded.length),nextReserve:side===0?b.sides[side].units.find(u=>u.status==='reserve'&&u.hp>0&&(u.arrivalTick||0)<=b.tick)?.name:null}:{}),...(id==='bondPeach'?{fallen:b?.sides[side]?.bondPeach?.defeated.length||0,triple:b?.sides[side]?.bondPeach?.triple||false}:{}),...(d.special==='routMomentum'?{progress:b?.sides[side]?.bondRout?.targets.length||0,burstLeft:Math.max(0,(b?.sides[side]?.bondRout?.burstAt??-10000)+d.burstDuration+1-(b?.tick||0))}:{}),points:s.points,holders:s.holders,treasurePoints:s.treasurePoints,partnerPoints:s.partnerPoints,missing:s.missing,tier,next:d.thresholds[tier]??null,members:bondContributors(eligible,b,side,id).map(u=>`${u.name} +${u.points}`)};}).sort((a,b)=>b.tier-a.tier||b.points-a.points||a.id.localeCompare(b.id));
}
export function openingBondUnits(units,army={}){
 return units.filter(u=>(u.hp??u.troops)>0&&!u.isDecoy&&!(u.arrivalTick>0)).map((u,i)=>({u,i})).sort((a,b)=>Number(!!b.u.first)-Number(!!a.u.first)||a.i-b.i).slice(0,armyFrontlineCapacity(army)).map(({u})=>u);
}
export function bondDetail(d,ownUnits=null){
 const data=bondReference(d.id);
 if(ownUnits&&d.partnerPoints&&scenarioFormations.length){
  const peers=partnerIds(ownUnits,d.id),names=new Set(ownUnits.map(u=>u.id));
  for(const f of scenarioFormations){
   if(f.bond!==d.id||!names.has(f.lead))continue;
   const joined=f.peers.filter(id=>peers.has(id));
   if(joined.length)data.groups[0].rows.unshift([f.title,'',OFFICER_BY_ID[f.lead].name+'同阵　'+joined.map(id=>OFFICER_BY_ID[id].name+' +1').join('、')+'\n'+f.hint]);
  }
 }
 data.groups[0].rows=data.groups[0].rows.map(row=>row[0]===`${d.thresholds[d.tier-1]} 点`?[row[0]+' · 当前','',row[2]]:row);
 return data;
}
export function bondsMarkup(units,{battle=null,side=0,title=battle?'在场羁绊':'首发羁绊',army={}}={}){
 const opening=battle?units:openingBondUnits(units,army),rows=bondSummary(opening,battle,side);
 const own=side===0&&scenarioFormations.length?(battle?battle.sides[side].units.filter(u=>contributes(battle,u)):opening):null;
 const options=own&&!battle?formationButton(null,new Set(own.map(u=>u.id))):'';
 return `<section class="bond-panel" aria-label="${esc(title)}"><h4>${esc(title)}${options}</h4><div class="bond-list">${rows.map(d=>{
  const progress=d.missing?'缺'+d.missing:`${d.points}/${d.next??d.thresholds.at(-1)}`;
  const effectiveTier=d.tier;
  const lit=effectiveTier>0,display={...d,tier:lit?effectiveTier:0};
  return `<button class="bond-row bond-chip bond-grade-${d.grade} ${lit?'bond-lit':''}" style="--bond-color:${BOND_VISUALS[d.id].color}" data-bond="${d.id}" data-bond-tier="${d.tier}" data-bond-name="${esc(d.name)}" data-bond-hover-key="${esc(title+':'+side+':'+d.id)}" data-bond-contributors="${esc(JSON.stringify(bondContributors(opening,battle,side,d.id)))}" data-action="ability-reference" data-kind="bond" data-id="${d.id}" data-details="${esc(JSON.stringify(bondDetail(display,own)))}" aria-label="${esc(d.name)}，${progress}点${d.next?'，下一档'+d.next+'点':'，最高档'}，悬停查看贡献部队，点击查看详情">${bondIcon(d.id)}<span class="bond-heading"><span>${esc(d.name)}</span><small class="bond-progress">${progress}${d.partnerPoints?'<span>同阵+'+d.partnerPoints+'</span>':''}${d.treasurePoints?'<span>宝物+'+d.treasurePoints+'</span>':''}${d.grade==='field'?'<span>'+d.holders+'人</span>':''}</small></span><span class="bond-points" aria-hidden="true">${progress}</span><span class="bond-tier" aria-hidden="true">${d.thresholds.map((_,i)=>i+1).map(n=>`<i${n<=(lit?effectiveTier:0)?' class="lit"':''}></i>`).join('')}</span></button>`;
 }).join('')||'<span class="muted">暂无羁绊</span>'}</div></section>`;
}
export function bondContributors(units,b,side,id){
 const eligible=b?(b.sides[side]?.units||[]).filter(u=>contributes(b,u)):units.filter(u=>(u.hp??u.troops)>0&&!u.isDecoy);
 const rows=[],seen=new Set(),partners=partnerIds(eligible,id);
 for(const u of eligible){
  const personal=bondLevels(u)[id]||0,partner=partners.has(u.id),points=personal+Number(partner);
  if(!points||seen.has(u.id))continue;
  seen.add(u.id);
  const treasurePoints=personal-(nativeBondLevels(u)[id]||0);
  const concealed=b&&side===1&&hidden(b,u);
  rows.push({id:concealed?null:u.id,name:concealed?'未侦察部队':u.name,points,...(treasurePoints&&!concealed?{treasurePoints}:{}),...(partner&&!concealed?{partner:true}:{})});
 }
 return rows;
}
export const battleBondsMarkup=(b,side=null)=>(side===null?[0,1]:[side]).map(side=>bondsMarkup([],{battle:b,side,title:side?'敌军羁绊':'我军羁绊'})).join('');
