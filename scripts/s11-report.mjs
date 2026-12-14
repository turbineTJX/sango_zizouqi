// Build a local, searchable reference from the same runtime that creates units.
import {makeOfficer} from '../engine.mjs';
import {withOfficerLibrary,officerTemplate,PERSONALITY_NAMES} from '../officer-catalog.mjs';
import {OFFICER_STATS,OFFICER_FAMILIES} from '../officer-library-data.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {officerStratagems,STRATAGEMS,stratagemProfile,stratagemEffectText} from '../stratagems.mjs';
import {bondCaps} from '../bonds.mjs';
import {TACTICS_BOOK,specialTacticId} from '../tactics.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {nationalWorld} from '../national-scenarios.mjs';

export function scenarioReport(doc){
 const cities=new Map(nationalWorld(doc.sourceScenario).cities.map(c=>[c.id,c.name]));
 const forces=new Map(doc.forces.map(f=>[f.id,f.name]));
 const byId=new Map(doc.officers.map(o=>[o.id,o]));
 const types=Object.fromEntries(OFFICER_FAMILIES),details={};
 const rows=withOfficerLibrary(doc.officerLibrary,()=>doc.officerLibrary.officers.map(o=>{
  const u=makeOfficer(o.id,0,0,doc.level),p=byId.get(o.id);
  const status=forces.get(p.faction)??(p.debutDate?'待登场':'在野');
  const names=(keys,defs)=>keys.map(k=>defs[k].name).join('、')||'—';
  const bonds=Object.entries(bondCaps(u)).map(([id,n])=>BOND_DESIGNS[id].name+n).join('、');
  const design=officerTemplate(o.id),special=specialTacticId(u.id),orders=officerStratagems(u.id);
  if(special||orders.length)details[o.id]=[
   ...(special?[[TACTICS_BOOK[special].name,TACTICS_BOOK[special].description+'。冷却 '+TACTICS_BOOK[special].cooldown+' 回合。'+TACTICS_BOOK[special].powerDescription]]:[]),
   ...orders.map(key=>[STRATAGEMS[key].name,stratagemEffectText(stratagemProfile(key,u))])
  ];
  return [o.name,status,cities.get(p.cityId),...OFFICER_STATS.map(([k])=>u[k]),types[u.type],PERSONALITY_NAMES[u.personality],
   o.biography.match(/^原剧本特技　([^（\n]+)/)?.[1]||'—',special?TACTICS_BOOK[special].name:'—',names(orders,STRATAGEMS),
   names(u.tactics.filter(k=>k!==special),TACTICS_BOOK),names(officerTraits(u),TRAIT_DESIGNS),
   bonds||'—',design?.role||'通用配置',o.id];
 }));
 return {name:doc.name,rows,details};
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
button{font:inherit;color:#105851;background:none;border:none;cursor:pointer;text-decoration:underline;text-underline-offset:4px}
dialog{width:min(510px,80vw);border:1px solid #ad9a72;background:#fffdf5;padding:1.5rem;color:inherit}dialog::backdrop{background:#0f201eb0}
dialog h2{font:700 22px serif;margin:0}dialog h3{color:#9a442b;margin:1em 0 .3em}dialog p{margin:.2em 0}
@media(max-width:800px){body{margin:1em}label{display:block;margin:.35em 0}}
</style><body><h1>血色衣冠 · 武将与城池配置</h1>
<p>点专属战法或军略名可看效果。红字标出五维榜首。羁绊为成长上限，军略需任军团长或军师。原特技来自资料表，含推定项。</p>
<dialog id="detail"><form method="dialog"><button style="float:right">关闭</button></form><article></article></dialog>
<label>剧本 <select id="scen"></select></label><label>排序 <select id="sort"></select></label>
<label>筛选 <input type="search" id="query" placeholder="姓名、势力、城市或技能"></label><strong id="count"></strong>
<main><table><thead><tr id="head"></tr></thead><tbody></tbody></table></main>
<script>
const data=${JSON.stringify(reports).replaceAll('<','\\u003c')};
const titles=['姓名','势力／状态','驻地','统率','武力','智力','政治','魅力','兵种','性格','原特技','专属战法','军略','常用战法','特性','羁绊上限','设计取向'];
const get=id=>document.getElementById(id),scen=get('scen'),order=get('sort'),query=get('query');
data.forEach((d,i)=>scen.add(new Option(d.name,i)));
titles.forEach((t,i)=>{get('head').appendChild(document.createElement('th')).textContent=t;
 if(i>=1&&i<=7)order.add(new Option(t+(i>=3?'从高到低':''),i));});
order.value=3;
function inspect(row){
 const box=get('detail'),body=box.querySelector('article');
 body.replaceChildren();
 function add(tag,text){body.appendChild(document.createElement(tag)).textContent=text;}
 add('h2',row[0]+' · '+row[10]);add('p',row[16]);
 for(const [title,text] of data[scen.value].details[row.at(-1)]){add('h3',title);add('p',text);}
 box.showModal();
}
function render(){
 const rows=data[scen.value].rows,k=Number(order.value),words=query.value.trim().split(/\\s+/);
 const filtered=rows.filter(row=>words.every(w=>row.some(v=>String(v).includes(w))));
 filtered.sort((a,b)=>k<3?a[k].localeCompare(b[k],'zh'):b[k]-a[k]);
 const best=titles.map((_,i)=>i>=3&&i<=7?Math.max(...rows.map(r=>r[i])):null);
 const body=document.querySelector('tbody');body.replaceChildren();
 for(const row of filtered){
  const tr=body.insertRow();
  row.slice(0,titles.length).forEach((v,i)=>{
   const cell=tr.insertCell();
   if([11,12].includes(i)&&v!=='—'){
    const button=cell.appendChild(document.createElement('button'));button.textContent=v;button.onclick=()=>inspect(row);
   }else cell.textContent=v;
   if(v===best[i])cell.className='best';
  });
 }
 get('count').textContent=filtered.length+' / '+rows.length+' 人';
}
scen.onchange=order.onchange=query.oninput=render;render();
</script></body></html>`;
}
