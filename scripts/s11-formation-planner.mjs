import {activateOfficerLibrary,officerTemplate,scenarioFormations} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {sideBondDetails} from '../bond-state.mjs';
import {BOND_DESIGNS as bonds} from '../data/design/bonds.mjs';
import {bondTierText} from '../bond-reference.mjs';
import {lineupGuide,lineupForm,lineupOrders} from '../s11-lineup-reference.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';

const $=id=>document.getElementById(id),{people,rosters,openings}=JSON.parse($('rosters').textContent);
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let catalog,mode='plans',selected=[];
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
  const {name,id}=people[i],affiliation=factions.get(faction)??(state==='free'?'在野':'待登场');
  const wait=state==='serving'&&!troops;
  return [id,{name,id,faction,wait,where:[affiliation,city,wait?'待配兵':''].filter(Boolean).join(' · ')}];
 }));
 $('force').replaceChildren(option(['','全部势力']),...forces.map(option));
 const previous=$('group').value||'family';
 const groups=lineupGuide().filter(({p})=>p.id===p.key);
 $('group').replaceChildren(...groups.map(({p})=>option([p.id,p.reference.name+' → '+p.name])));
 $('group').value=previous;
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
 const {p,top,from,changes,different}=current(),ref=p.reference;
 $('origin').textContent=ref.name+' · '+ref.title;
 $('title').textContent=p.name+' · '+p.title;
 $('top').textContent=top?'满档　'+top:'首发无满档羁绊';
 $('tip').textContent=p.tip;
 $('changes').textContent=changes?'相比主阵　'+changes:'';
 $('delta').textContent=from?'换阵影响　'+from:'';
 $('difference').textContent=different?'与三国原阵相比　'+different:'';
 $('form').textContent=lineupForm(p)+'　军团长 '+p.roster[p.roles[0]].name+'　军师 '+p.roster[p.roles[1]].name;
 $('orders').textContent='用令顺序　'+lineupOrders(p);
 $('seats').innerHTML=p.roster.map((u,i)=>{
  const pos=i<6?(u.x+1)+'列'+(u.y+1)+'行':'后备 '+(i-5);
  const original=ref.roster[i],n=original.troops;
  const cells=[pos,original.name,u.name,TROOP_DESIGNS[u.type].name,n===u.troops?n:n+' → '+u.troops];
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
 const match=text=>words.every(w=>text.includes(w)),allowed=id=>!$('force').value||actor(id).faction===$('force').value;
 const format=id=>name(id)+' '+actor(id).where;
 for(const key of ['plans','actors'])$(key).setAttribute('aria-pressed',String(key===mode));
 if(mode==='plans'){
  for(const {title,bond,lead,peers,hint} of scenarioFormations){
   const ids=[lead,...peers.filter(allowed)];
   if(!allowed(lead)||ids.length<2||!match([title,bonds[bond].name,...ids.map(format)].join(' ')))continue;
   const ready=selected.includes(lead)&&ids.slice(1).some(id=>selected.includes(id));
   rows.push(`<article><div class="spread"><b>${esc(title)}<em>${bonds[bond].name}${ready?' · 已同阵':''}</em></b><button data-use="${ids.join(',')}">换用此组</button></div>
    <p class="note">${esc(name(lead))}在场，${esc(ids.slice(1).map(name).join('、'))}${ids.length>2?'各':''}加 1 点。</p>
    <p>${esc(hint)}</p><div class="members">${ids.map(member).join('')}</div></article>`);
  }
 }else{
  for(const {id,where} of catalog.values()){
   if(!allowed(id)||!match(format(id)+' '+caps(id)))continue;
   rows.push(`<article class="spread"><div><b>${esc(name(id))}</b>　<small>${esc(where)}</small><p>${caps(id)||'无原生羁绊'}</p></div>${member(id)}</article>`);
  }
 }
 $('count').textContent=rows.length+(mode==='plans'?' 组 · 点名字单独加入，换组会替换已选武将':' 人 · 开局归属');
 list.innerHTML=rows.join('')||'<p>没有符合条件的人选。可切换到全部势力或清除搜索。</p>';
 list.scrollTop=reset?0:pos;
}
function score(){
 // Give each selected officer one active unit. Use the same tiers and core check as the game.
 const units=selected.map(id=>({id,hp:3000,side:0,status:'active',bondGrowth:{levels:native(id)}}));
 const details=Object.entries(sideBondDetails({sides:[{units}]},0)).sort((a,b)=>b[1].tier-a[1].tier||b[1].points-a[1].points);
 const plans=scenarioFormations.filter(f=>selected.includes(f.lead)&&f.peers.some(id=>selected.includes(id)));
 $('matched').innerHTML=plans.map(f=>{
  const peers=f.peers.filter(id=>selected.includes(id));
  return `<p><b>${esc(f.title)}</b>　${bonds[f.bond].name} +${peers.length}　<small>${esc(name(f.lead))} ＋ ${esc(peers.map(name).join('、'))}</small></p>`;
 }).join('');
 $('stats').textContent=plans.length+' 组同阵 · '+details.filter(([,d])=>d.tier).length+' 项生效';
 $('results').innerHTML=details.map(([id,{tier,points,missing,partnerPoints=0}])=>{
  const d=bonds[id],full=tier===d.thresholds.length;
  const next=missing?'缺核心 '+missing:full?'满档':'下一档差 '+(d.thresholds[tier]-points)+' 点';
  const base=selected.filter(k=>native(k)[id]).map(k=>name(k)+' '+native(k)[id]).join('、');
  const meter=d.thresholds.map((n,i)=>'<i class="'+(i<tier?full?'full':'on':'')+'"></i>').join('');
  const changes=tier?bondTierText(d,tier-1):'尚未激活';
  return `<details data-bond="${id}" ${tier?'open':''}><summary><b>${d.name} · ${points} 点</b><span class="score">${esc(next)}</span></summary>
    <div class="meter">${meter}</div><small>${esc(base)}${partnerPoints?'　同阵 +'+partnerPoints:''}</small>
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
$('reset').onclick=()=>{selected=[];render(false);};
$('query').oninput=$('force').onchange=()=>choices();
for(const key of ['plans','actors'])$(key).onclick=()=>{mode=key;choices();};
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
