import {APTITUDE_LABELS} from '../data/design/troops.mjs';
import {activateOfficerLibrary,officerTemplate,scenarioFormations} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {sideBondDetails} from '../bond-state.mjs';
import {BOND_DESIGNS as bonds} from '../data/design/bonds.mjs';
import {bondTierText} from '../bond-reference.mjs';
import {lineupGuide,lineupForm,lineupOrders,lineupRole,lineupTroop} from '../s11-lineup-reference.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';

import {S11_OWNERS,s11TreasureCatalog} from '../data/design/s11-treasures.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {STRATAGEM_DESIGNS} from '../data/design/stratagems.mjs';
const treasures=s11TreasureCatalog();
const ownerItems=Object.groupBy(Object.keys(S11_OWNERS),id=>S11_OWNERS[id]);
const $=id=>document.getElementById(id),{people,rosters,openings}=JSON.parse($('rosters').textContent);
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let catalog,mode='plans',selected=[];
const modes=['pursuits','plans','actors'];
const actor=id=>catalog.get(id);
const native=id=>officerTemplate(id).bonds;
const caps=id=>Object.entries(native(id)).map(([key,n])=>bonds[key].name+n).join(' · ');
const name=id=>actor(id).name;
const example=['韩信','曹参','周亚夫','灌婴','张良','樊哙'];
const option=([id,label])=>new Option(label,id);

function load(){
 const {rows,forces}=rosters[$('scenario').selectedIndex],factions=new Map(forces);
 activateOfficerLibrary({...emptyOfficerLibrary(),officers:rows.map(([i])=>people[i])});
 catalog=new Map(rows.map(([i,faction,city,state,troops])=>{
  const {name,id}=people[i],affiliation=state==='future'?'待登场':factions.get(faction)??'在野';
  const wait=state==='serving'&&!troops;
  const gear=state==='future'?[]:ownerItems[Number(id.slice(4))+name]||[];
  return [id,{name,id,faction,city,state,gear,wait,grades:people[i].aptitudes,where:[affiliation,city,wait?'待配兵':''].filter(Boolean).join(' · ')}];
 }));
 $('force').replaceChildren(option(['','全部势力']),...forces.map(option));
 const houses=new Set(scenarioFormations.filter(f=>f.pursuit).map(f=>f.pursuit.house));
 $('house').replaceChildren(option(['','本篇各势力']),...[...houses].map(h=>option([h,h])));
 const previous=$('general').options.length?$('general').value:'s11-132';
 const generals=[...catalog.keys()].map(id=>({id,...lineupRole(id)})).filter(o=>o.total||o.special)
  .sort((a,b)=>Number(!!b.special)-Number(!!a.special)||b.total-a.total||name(a.id).localeCompare(name(b.id),'zh'));
 $('general').replaceChildren(option(['','全部首发']),...generals.filter(o=>o.total).map(o=>option([o.id,name(o.id)+' · '+o.total+' 套'])));
 $('general').value=previous;
 $('heroes').innerHTML=generals.filter(o=>o.special).map(o=>'<tr><td><button data-general="'+o.id+'">'+esc(name(o.id))+'</button></td><td>'+o.native+'</td><td>'+o.extra+'</td><td>'+esc(o.special.name)+'</td><td>'+esc(o.note)+'</td></tr>').join('');
 groups();
}
function groups(){
 const id=$('general').value,previous=$('group').value;
 const rows=lineupGuide().filter(({p})=>p.id===p.key&&(!id||p.roster.slice(0,6).some(u=>u.id===id)));
 $('group').replaceChildren(...rows.map(({p})=>option([p.id,p.force+' · '+p.name+(p.recruits.length?'（招募）':'')])));
 if(rows.some(({p})=>p.id===previous))$('group').value=previous;
 $('officer-note').innerHTML='';
 if(id){
  const role=lineupRole(id),profile=officerTemplate(id),person=actor(id);
  const titles=[...profile.traits.map(k=>TRAIT_DESIGNS[k].name),...profile.stratagems.map(k=>STRATAGEM_DESIGNS[k].name)];
  const gear=person.gear.map(k=>treasures[k].name);
  const info=[person.where,...titles,gear.length?'开局携带 '+gear.join('、'):''].filter(Boolean).join(' · ');
  $('officer-note').innerHTML='<div><b>'+esc(name(id)+'　'+role.summary)+'</b><p>'+esc(role.job+'　'+profile.deed+'。'+role.note)+'</p><small>'+esc(info)+'</small></div><div><b>'+esc(role.special?.name||'首发分工')+'</b><small>'+esc(role.special?.description||role.text)+'</small></div>';
 }
 variants();
}
const current=()=>lineupGuide().find(({p})=>p.key===$('variant').value);
const starters=()=>current().p.roster.slice(0,6).map(u=>u.id);
function variants(){
 const previous=$('variant').value,rows=lineupGuide().filter(({p})=>p.id===$('group').value);
 $('variant').replaceChildren(...rows.map(({p})=>option([p.key,(p.id===p.key?'主阵':'变式')+' · '+p.title])));
 if(rows.some(({p})=>p.key===previous))$('variant').value=previous;
 pickVariant();
}
function pickVariant(){
 const {p,top,from,changes,access,alternatives}=current();
 $('origin').textContent=access;
 $('title').textContent=p.key===p.id?p.name:p.name+' · '+p.title;
 $('top').textContent=top?'无宝物首发满档　'+top:'无宝物首发尚无满档羁绊';
 $('tip').textContent=p.tip;
 $('changes').textContent=changes?'相比主阵　'+changes:'';
 $('delta').textContent=from?'换阵影响　'+from:'';
 const id=$('general').value,index=p.roster.findIndex(u=>u.id===id);
 $('difference').textContent=id?name(id)+(index<0?'未参与此变式':(index<6?'首发':'后备')+' · '+lineupTroop(p.roster[index])):'';
 $('alternatives').textContent=alternatives?'改任可换用　'+alternatives:'';
 $('form').textContent=lineupForm(p)+'　军团长 '+p.roster[p.roles[0]].name+'　军师 '+p.roster[p.roles[1]].name;
 $('orders').textContent='用令顺序　'+lineupOrders(p);
 $('seats').innerHTML=p.roster.map((u,i)=>{
  const pos=i<6?(u.x+1)+'列'+(u.y+1)+'行':'后备 '+(i-5);
  const grades=actor(u.id).grades;
  const rank=APTITUDE_LABELS[grades[TROOP_DESIGNS[u.type].family]]+(u.ship?'／'+APTITUDE_LABELS[grades.ship]:'');
  const cells=[pos,u.name,lineupTroop(u),rank,u.troops];
  return '<tr>'+cells.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>';
 }).join('');
 $('download').hidden=$('downloadHint').hidden=!openings[p.key];
 selected=starters();
 $('force').value='';$('query').value='';mode='plans';
 render();
}
function demo(){
 selected=example.map(n=>[...catalog.values()].find(o=>o.name===n)?.id).filter(Boolean);
 $('force').value='';$('query').value='';mode='plans';
 render();
}
function member(id){
 const on=selected.includes(id);
 return `<button data-add="${id}" title="${esc(actor(id).where)}" ${on?'disabled':''}>${on?'✓ ':'＋ '}${esc(name(id))}${actor(id).wait?' · 待配兵':''}</button>`;
}
function choices(reset=true){
 const list=$('choices'),pos=list.scrollTop,rows=[],words=$('query').value.trim().split(/\s+/);
 const seeking=mode==='pursuits';
 $('force').hidden=seeking;$('house').hidden=!seeking;
 const match=text=>words.every(w=>text.includes(w)),allowed=id=>seeking||!$('force').value||actor(id).faction===$('force').value;
 const format=id=>{
  const p=officerTemplate(id);
  return [name(id),actor(id).where,p.role,p.posting,p.deed,...p.traits.map(k=>TRAIT_DESIGNS[k].name),...p.stratagems.map(k=>STRATAGEM_DESIGNS[k].name)].join(' ');
 };
 for(const key of modes)$(key).setAttribute('aria-pressed',String(key===mode));
 if(mode!=='actors'){
  for(const {title,bond,lead,peers,hint,pursuit,guest} of scenarioFormations){
   if(seeking&&(!pursuit||($('house').value&&pursuit.house!==$('house').value)))continue;
   const ids=[lead,...peers.filter(allowed)];
   const label=pursuit?'本篇·'+pursuit.house+' 求贤 · '+name(guest)+'　'+title:title;
   if(!allowed(lead)||ids.length<2||!match([label,bonds[bond].name,...ids.map(format)].join(' ')))continue;
   const ready=selected.includes(lead)&&ids.slice(1).some(id=>selected.includes(id));
   rows.push(`<article><div class="spread"><b>${esc(label)}<em>${bonds[bond].name}${ready?' · 已同阵':''}</em></b><button data-use="${ids.join(',')}">换用此组</button></div>
    <p class="note">${esc(name(lead))}在场，${esc(ids.slice(1).map(name).join('、'))}${ids.length>2?'各':''}加 1 点。</p>
    <p>${esc(hint)}</p><div class="members">${ids.map(member).join('')}</div></article>`);
  }
 }else{
  for(const {id,where} of catalog.values()){
   if(!allowed(id)||!match(format(id)+' '+caps(id)))continue;
   const p=officerTemplate(id);
   const kit=[...p.traits.map(k=>TRAIT_DESIGNS[k].name),...p.stratagems.map(k=>STRATAGEM_DESIGNS[k].name),caps(id)].filter(Boolean);
   rows.push(`<article><div class="spread"><b>${esc(name(id))} · ${esc(p.role+' · '+p.posting)}</b>${member(id)}</div>
    <small>${esc(where)}</small><p>${esc(p.deed)}。${esc(p.advice)}</p>
    <small>${esc(kit.join(' · ')||'无原生羁绊')}</small></article>`);
  }
 }
 $('count').textContent=rows.length+(mode==='actors'?' 人 · 开局归属':' 组 · 点名字单独加入，换组会替换已选武将');
 list.innerHTML=rows.join('')||'<p>没有符合条件的人选。可切换到全部势力或清除搜索。</p>';
 list.scrollTop=reset?0:pos;
}
function score(){
 // Give each selected officer one active unit. Use the same tiers and core check as the game.
 const equipped=$('gear').getAttribute('aria-pressed')==='true';
 const people=selected.map(actor),serving=people.filter(o=>o.state==='serving');
 const count=key=>new Set(serving.map(o=>o[key])).size;
 const access=count('faction')>1?'跨势力招揽':count('city')>1?'需从 '+count('city')+' 城集结':serving.length?'本城在仕 '+serving.length+' 人':'';
 const list=(label,test)=>{
  const names=people.filter(test).map(o=>o.name);
  return names.length?label+' '+names.join('、'):'';
 };
 $('readiness').textContent=[access,list('待配兵',o=>o.wait),list('在野待招',o=>o.state==='free'),list('待登场',o=>o.state==='future')].filter(Boolean).join('　·　');
 const units=people.map(({id,gear})=>({id,hp:3000,side:0,status:'active',bondGrowth:{levels:native(id)},
  treasureIds:equipped?gear:[],treasureDesigns:treasures}));
 const details=Object.entries(sideBondDetails({sides:[{units}]},0)).sort((a,b)=>b[1].tier-a[1].tier||b[1].points-a[1].points);
 const plans=scenarioFormations.filter(f=>selected.includes(f.lead)&&f.peers.some(id=>selected.includes(id)));
 $('matched').innerHTML=plans.map(f=>{
  const peers=f.peers.filter(id=>selected.includes(id));
  return `<p><b>${esc(f.title)}</b>　${bonds[f.bond].name} +${peers.length}　<small>${esc(name(f.lead))} ＋ ${esc(peers.map(name).join('、'))}</small></p>`;
 }).join('');
 $('stats').textContent=plans.length+' 组同阵 · '+details.filter(([,d])=>d.tier).length+' 项生效';
 $('results').innerHTML=details.map(([id,{tier,points,missing,partnerPoints=0,treasurePoints=0}])=>{
  const d=bonds[id],full=tier===d.thresholds.length;
  const next=missing?'缺核心 '+missing:full?'满档':'下一档差 '+(d.thresholds[tier]-points)+' 点';
  const sources=selected.filter(k=>native(k)[id]).map(k=>name(k)+' '+native(k)[id]);
  if(partnerPoints)sources.push('同阵 +'+partnerPoints);
  for(const u of units)for(const key of u.treasureIds){
   const item=treasures[key];
   if(treasurePoints&&item.bondId===id)sources.push(name(u.id)+'的'+item.name+' +'+item.bonus);
  }
  const meter=d.thresholds.map((n,i)=>'<i class="'+(i<tier?full?'full':'on':'')+'"></i>').join('');
  const changes=tier?bondTierText(d,tier-1):'尚未激活';
  return `<details data-bond="${id}" ${tier?'open':''}><summary><b>${d.name} · ${points} 点</b><span class="score">${esc(next)}</span></summary>
    <div class="meter">${meter}</div><small>${esc(sources.join('、'))}</small>
    <p>${esc(changes)}</p>${full?'':'<p class="note">下一档　'+esc(d.actions[tier])+'</p>'}</details>`;
 }).join('')||'<p>选一组阵容，或从武将中逐个加入。</p>';
}
function render(reset=true){
 $('notice').textContent='';
 const changed=selected.join(',')!==starters().join(',');
 $('custom').textContent=changed?'下方已手动换将，试战仍按上表布阵':'';
 $('restore').hidden=!changed;
 $('team').textContent='已选武将　'+selected.length+' / 6';
 $('slots').innerHTML=Array.from({length:6},(_,i)=>{
  const id=selected[i];
  return id?`<button class="slot" data-remove="${id}" aria-label="移除${esc(name(id))}"><b>${esc(name(id))} ×</b><small>${esc(actor(id).where)}</small><small>${caps(id)||'无原生点'}</small></button>`:'<div class="slot empty">空位</div>';
 }).join('');
 choices(reset);score();
}
$('scenario').replaceChildren(...rosters.map((d,i)=>option([i,d.name])));
$('scenario').onchange=load;
$('general').onchange=groups;
$('heroes').onclick=e=>{
 const id=e.target.closest('button')?.dataset.general;
 if(!id)return;
 $('kit-index').open=false;
 if(lineupRole(id).total){
  $('general').value=id;groups();$('guide').scrollIntoView();
 }else{
  const route=scenarioFormations.find(f=>f.guest===id);
  selected=route?[route.lead,...route.peers]:[id];
  mode=route?'pursuits':'plans';$('house').value='';$('force').value='';$('query').value=name(id);render();$('team').scrollIntoView();
 }
};
$('group').onchange=variants;
$('variant').onchange=$('restore').onclick=pickVariant;
$('download').onclick=()=>{
 const {file,raw}=openings[current().p.key],a=document.createElement('a');
 a.download=file;
 a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('demo').onclick=demo;
$('gear').onclick=()=>{
 $('gear').setAttribute('aria-pressed',String($('gear').getAttribute('aria-pressed')!=='true'));
 score();
};
$('reset').onclick=()=>{selected=[];render(false);};
$('query').oninput=$('force').onchange=$('house').onchange=()=>choices();
for(const key of modes)$(key).onclick=()=>{mode=key;choices();};
$('slots').onclick=e=>{
 const id=e.target.closest('button')?.dataset.remove;
 if(id){selected=selected.filter(k=>k!==id);render(false);}
};
$('choices').onclick=e=>{
 const {add,use}=e.target.closest('button')?.dataset??{};
 if(use)selected=use.split(',');
 else if(add&&!selected.includes(add)){
  if(selected.length===6){$('notice').textContent='请先移除一人';return;}
  selected.push(add);
 }else return;
 render(false);
};
load();
