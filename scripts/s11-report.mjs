// Build a local, searchable reference from the same runtime that creates units.
import {makeOfficer} from '../engine.mjs';
import {withOfficerLibrary,officerTemplate,PERSONALITY_NAMES} from '../officer-catalog.mjs';
import {OFFICER_STATS,OFFICER_FAMILIES} from '../officer-library-data.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {officerStratagems,STRATAGEMS} from '../stratagems.mjs';
import {bondCaps} from '../bonds.mjs';
import {TACTICS_BOOK} from '../tactics.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {nationalWorld} from '../national-scenarios.mjs';

export function scenarioReport(doc){
 const cities=new Map(nationalWorld(doc.sourceScenario).cities.map(c=>[c.id,c.name]));
 const forces=new Map(doc.forces.map(f=>[f.id,f.name]));
 const byId=new Map(doc.officers.map(o=>[o.id,o]));
 const types=Object.fromEntries(OFFICER_FAMILIES);
 const rows=withOfficerLibrary(doc.officerLibrary,()=>doc.officerLibrary.officers.map(o=>{
  const u=makeOfficer(o.id,0,0,doc.level),p=byId.get(o.id);
  const status=forces.get(p.faction)??(p.debutDate?'待登场':'在野');
  const names=(keys,defs)=>keys.map(k=>defs[k].name).join('、')||'—';
  const bonds=Object.entries(bondCaps(u)).map(([id,n])=>BOND_DESIGNS[id].name+n).join('、');
  return [o.name,status,cities.get(p.cityId),...OFFICER_STATS.map(([k])=>u[k]),types[u.type],PERSONALITY_NAMES[u.personality],
   names(u.tactics,TACTICS_BOOK),names(officerStratagems(u.id),STRATAGEMS),names(officerTraits(u),TRAIT_DESIGNS),
   bonds||'—',officerTemplate(o.id)?.role||'通用配置'];
 }));
 return {name:doc.name,rows};
}
export function reportPage(reports){
 // Escape all HTML parser delimiters in data. Table cells and options use textContent only.
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>血色衣冠 · 武将与城池配置</title>
<style>
body{margin:2em;background:#f5f3ec;color:#202e2a;font:15px/1.6 "Microsoft Yahei",sans-serif}
h1{font:700 28px serif;margin:0 0 10px}p,small{color:#4b615a}label{margin-right:1em}
input,select{font:inherit;padding:.35em;border:1px solid #a1b2ac;border-radius:4px;background:white}
main{margin-top:1em;max-height:70vh;overflow:auto;border:1px solid #d5dbd5}table{border-spacing:0;width:100%;background:white}
td,th{text-align:left;padding:.55em;white-space:nowrap;border-bottom:1px solid #e4e7e4}
thead th{position:sticky;top:0;background:#23554f;color:white;z-index:2}
td:first-child{position:sticky;left:0;background:#f7f3e8;font-weight:bold}
th:first-child{left:0;z-index:3}
tbody tr:hover td{background:#e1f0e6}td:nth-child(n+4):nth-child(-n+8){text-align:center;font-variant-numeric:tabular-nums}
.best{color:#a6371f;font-weight:bold}strong{color:#23554f}
@media(max-width:800px){body{margin:1em}label{display:block;margin:.35em 0}}
</style><body><h1>血色衣冠 · 武将与城池配置</h1>
<p>显示本作开局配置。五维最高 100，红字标出各项榜首。羁绊列为成长上限，军略需任军团长或军师。原始数值请查导出总表。</p>
<label>剧本 <select id="scen"></select></label><label>排序 <select id="sort"></select></label>
<label>筛选 <input type="search" id="query" placeholder="姓名、势力、城市或技能"></label><strong id="count"></strong>
<main><table><thead><tr id="head"></tr></thead><tbody></tbody></table></main>
<script>
const data=${JSON.stringify(reports).replaceAll('<','\\u003c')};
const titles=['姓名','势力／状态','驻地','统率','武力','智力','政治','魅力','兵种','性格','战法','军略','特性','羁绊上限','设计取向'];
const get=id=>document.getElementById(id),scen=get('scen'),order=get('sort'),query=get('query');
data.forEach((d,i)=>scen.add(new Option(d.name,i)));
titles.forEach((t,i)=>{get('head').appendChild(document.createElement('th')).textContent=t;
 if(i>=1&&i<=7)order.add(new Option(t+(i>=3?'从高到低':''),i));});
order.value=3;
function render(){
 const rows=data[scen.value].rows,k=Number(order.value),words=query.value.trim().split(/\\s+/);
 const filtered=rows.filter(row=>words.every(w=>row.some(v=>String(v).includes(w))));
 filtered.sort((a,b)=>k<3?a[k].localeCompare(b[k],'zh'):b[k]-a[k]);
 const best=titles.map((_,i)=>i>=3&&i<=7?Math.max(...rows.map(r=>r[i])):null);
 const body=document.querySelector('tbody');body.replaceChildren();
 for(const row of filtered){
  const tr=body.insertRow();
  row.forEach((v,i)=>{const cell=tr.insertCell();cell.textContent=v;if(v===best[i])cell.className='best';});
 }
 get('count').textContent=filtered.length+' / '+rows.length+' 人';
}
scen.onchange=order.onchange=query.oninput=render;render();
</script></body></html>`;
}
