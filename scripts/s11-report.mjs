import {APTITUDE_LABELS} from '../data/design/troops.mjs';
// Build the reference from the same six aptitudes and fixed kits as unit formation.
import {lineupRole} from '../s11-lineup-reference.mjs';
import {s11Identity} from '../data/design/s11-abilities.mjs';
import {makeOfficer} from '../engine.mjs';
import {withOfficerLibrary,officerTemplate,officerUpgradeId,scenarioFormations,OFFICER_BY_ID,PERSONALITY_NAMES,RIGHTEOUSNESS_NAMES} from '../officer-catalog.mjs';
import {OFFICER_STATS,officerYear} from '../officer-library-data.mjs';
import {ALL_APTITUDES,aptitudeGrade} from '../aptitude-display.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
import {troopTypes,equipmentTypes} from '../troop-equipment.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {officerStratagems,STRATAGEMS,stratagemProfile,stratagemEffectText} from '../stratagems.mjs';
import {bondCaps} from '../bonds.mjs';
import {personalTactic,unitTactics} from '../unit-tactics.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {nationalWorld} from '../national-scenarios.mjs';

const families=ALL_APTITUDES.map(([key,name])=>({key,name}));
const troops=families.flatMap(({key})=>[...troopTypes(),...equipmentTypes(key)].filter(id=>TROOP_DESIGNS[id].family===key)
 .map(id=>({id,family:key,name:TROOP_DESIGNS[id].name})));
const rawLabels=['枪','戟','弩','骑','器','水'];
const names=(keys,defs)=>keys.map(k=>defs[k].name).join('、')||'—';

export function scenarioReport(doc,source){
 const cities=new Map(nationalWorld(doc.sourceScenario).cities.map(c=>[c.id,c.name]));
 const forces=new Map(doc.forces.map(f=>[f.id,f.name]));
 const byId=new Map(doc.officers.map(o=>[o.id,o]));
 const original=new Map(source?.武将.map(o=>[o.编号,o]));
 const rows=withOfficerLibrary(doc.officerLibrary,()=>doc.officerLibrary.officers.map(o=>{
  const p=byId.get(o.id),u=makeOfficer(o.id,0,0,doc.level,undefined,p.type||o.type);
  const status=forces.get(p.faction)??(p.debutDate?'待登场':'在野');
  const raw=original.get(Number(o.id.slice(4)));
  const design=officerTemplate(o.id),advance=officerUpgradeId(u.id),orders=officerStratagems(u.id);
  const upgraded=advance&&personalTactic(u,advance),traits=officerTraits(u);
  const bonds=Object.entries(bondCaps(u)).map(([id,n])=>BOND_DESIGNS[id].name+n).join('、');
  const partners=scenarioFormations.flatMap(({title,bond,lead,peers,hint})=>{
   const related=lead===o.id?peers:peers.includes(o.id)?[lead]:[];
   if(!related.length)return [];
   const text=related.map(id=>OFFICER_BY_ID[id].name+'（'+BOND_DESIGNS[bond].name+' +1）').join('、');
   return [title+'　'+text+'。'+hint];
  });
  // A ship brings its own move and shares learned plans with the initial land troop.
  // An engine contributes only its attached attack, in addition to the land branch.
  const upgradeForms=[];
  const kits=Object.fromEntries(troops.map(({id,name})=>{
   const slot=TROOP_DESIGNS[id].equipmentSlot;
   const form=slot?{...u,formType:id,equipment:{...u.equipment,[slot]:id}}:{...u,type:id};
   const skills=unitTactics(form);
   if(skills.some(t=>t.upgrade))upgradeForms.push(name);
   return [id,skills.map(t=>t.name).join('、')];
  }));
  const job=lineupRole(o.id);
  const routes=job?[...job.routes].map(([troop,plans])=>troop+'　'+plans.join('、')):[];
  return {key:s11Identity(o),scenario:doc.name,name:o.name,status,city:cities.get(p.cityId)||'—',
   deed:job?.history||'—',advice:job?.note||'',starts:job?.total??0,local:job?.native??0,extra:job?.extra??0,routes,...Object.fromEntries(OFFICER_STATS.map(([k])=>[k,u[k]])),
   ...Object.fromEntries(families.map(({key})=>[key,aptitudeGrade(troopAptitude(u,key))])),
   courtesy:o.courtesy,sex:o.sex===1?'女':o.sex===0?'男':'未载',compatibility:o.compatibility,righteousness:RIGHTEOUSNESS_NAMES[o.righteousness],
   birth:officerYear(o,'birthYear'),death:officerYear(o,'deathYear'),biography:o.biography,
   rawYears:raw?.姓名===o.name?[raw.出生年,raw.死亡年]:null,defaultType:o.type,
   personality:PERSONALITY_NAMES[u.personality],sourceSkill:o.biography.match(/^原剧本特技　([^（\n]+)/)?.[1]||'—',
   raw:raw?.姓名===o.name?rawLabels.map(k=>raw[k]):null,
   upgrade:upgraded?upgraded.upgrade+' · '+upgraded.name:'—',orders:names(orders,STRATAGEMS),traits:names(traits,TRAIT_DESIGNS),partners,
   bonds:bonds||'—',role:design?.role||'通用配置',posting:design?.posting||'—',initial:u.type,formed:p.state==='serving'&&p.troops>0,kits,
   details:[
    ...traits.map(id=>[TRAIT_DESIGNS[id].name,TRAIT_DESIGNS[id].description]),
    ...(upgraded?[[upgraded.upgrade+' · '+upgraded.baseName+' → '+upgraded.name,
     '适用兵种或装备　'+upgradeForms.join('、')+'。'+upgraded.description]]:[]),
    ...orders.map(key=>[STRATAGEMS[key].name,stratagemEffectText(stratagemProfile(key,u))])
   ]};
 }));
 return {name:doc.name,rows};
}

// This function runs in the self-contained report. No networking, storage or game writes.
function mountReport({ranks,reports,stats,families,troops,rawLabels}){
 const get=id=>document.getElementById(id);
 const scen=get('scen'),order=get('sort'),query=get('query'),preview=get('preview'),minimum=get('minimum');
 const byId=new Map(troops.map(t=>[t.id,t]));
 const familyKeys=families.map(f=>f.key);
 const columns=[['name','姓名'],['role','首选职责'],['posting','用人建议'],['deed','事迹简记'],['traits','特性'],['orders','军略'],
  ['bonds','原生羁绊'],['starts','本篇首发'],['preview','预览兵种'],['kit','战法'],['upgrade','个人进阶'],['personality','性格'],
  ...families.map(f=>[f.key,f.name]),['status','势力／状态'],['city','驻地'],...stats,['sourceSkill','原特技']];
 const add=(parent,tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;
  parent.append(el);return el;
 };
 const grade=(cell,value,label)=>{
  const badge=add(cell,'span',value,'grade '+value);
  badge.setAttribute('aria-label',label+'适性 '+value);
 };
 // 同槽异名分行。本篇优先，其他开局独有者保留首次收录该人的剧本来源。
 if(reports.length>1){
  const unique=new Map();
  for(const report of reports)for(const row of report.rows)if(!unique.has(row.key))unique.set(row.key,row);
  reports.unshift({name:'六剧本合览 · '+unique.size+' 人',rows:[...unique.values()]});
 }
 const names=new Set(reports.flatMap(d=>d.rows.map(r=>r.name)));
 reports.forEach((d,i)=>scen.add(new Option(d.name,i)));
 for(const f of families){
  const group=add(preview,'optgroup');group.label=f.name;
  for(const t of troops.filter(t=>t.family===f.key))group.append(new Option(t.name,t.id));
 }
 const sortable=new Set(['role','posting','starts','status','city',...stats.map(([k])=>k),...familyKeys]);
 const heads=new Map();
 for(const [k,label] of columns){
  const th=add(get('head'),'th');heads.set(k,th);th.scope='col';
  if(!sortable.has(k)){th.textContent=label;continue;}
  const isFamily=familyKeys.includes(k);
  order.add(new Option(label+(isFamily?'适性':''),k));
  const b=add(th,'button',label);
  b.title='按'+label+(isFamily?'适性':'')+'排序';
  b.onclick=()=>{order.value=k;render();};
 }
 order.value='leadership';
 const chosen=row=>byId.get(preview.value||row.initial);
 function inspect(row){
  const box=get('detail'),body=box.querySelector('article');
  body.replaceChildren();
  add(body,'h2',row.name);
  add(body,'p',[row.scenario,row.status,row.city].join('　'));
  add(body,'h3',row.role+' · '+row.posting+'　'+row.deed);
  add(body,'p',row.advice);
  add(body,'h4',row.starts?'本篇首发 '+row.starts+' 套　同势力 '+row.local+' · 需招募 '+row.extra:'本篇暂无推荐首发');
  for(const line of row.routes)add(body,'p',line);
  add(body,'p','性格 '+row.personality+'　特性 '+row.traits+'　军略 '+row.orders);
  add(body,'p','原生羁绊　'+row.bonds);
  for(const line of row.partners)add(body,'p',line);
  for(const [title,text] of row.details){add(body,'h4',title);add(body,'p',text);}
  const facts=add(body,'dl',undefined,'facts');
  for(const [key,value] of [['字',row.courtesy||'未载'],['性别',row.sex],['性格',row.personality],['义理',row.righteousness],
    ['相性',row.compatibility],['常用兵种',byId.get(row.defaultType).name],['出生年',row.birth],['死亡年',row.death]]){
   const item=add(facts,'div');add(item,'dt',key);add(item,'dd',value);
  }
  const bio=add(body,'details');add(bio,'summary','人物生平与年代依据');
  if(row.rawYears?.every(Number.isInteger))add(bio,'p','原剧本虚拟生卒年为 '+row.rawYears.join(' 至 ')+' 年。');
  add(bio,'p',row.biography);
  add(body,'h3','六项适性与战法');
  const table=add(body,'table'),header=table.createTHead().insertRow();
  for(const title of ['类别','适性','兵种或装备','可用战法'])add(header,'th',title);
  const lines=table.createTBody();
  for(const t of troops){
   const tr=lines.insertRow(),family=families.find(f=>f.key===t.family);
   if(t.id===chosen(row).id)tr.className='selected';
   tr.insertCell().textContent=family.name;
   grade(tr.insertCell(),row[t.family],family.name);
   tr.insertCell().textContent=t.name;
   tr.insertCell().textContent=row.kits[t.id];
  }
  add(body,'p',(row.formed?'开局带领':'编制默认')+byId.get(row.initial).name+'，可在城内编制时更换。进阶兵种沿用所属兵科适性，能否编制取决于当地技术。');
  if(row.raw){
   add(body,'h3','原剧本适性');
   const fields=add(body,'dl');
   rawLabels.forEach((key,i)=>{
    const pair=add(fields,'div');
    add(pair,'dt',({器:'兵器',水:'水军'})[key]||key);
    add(pair,'dd',row.raw[i]);
   });
   add(body,'p','弓兵对应弩，兵器对应器，舰船对应水军。初、熟合为生疏，精为熟练，极为精通，绝及以上为卓绝。');
  }
  add(body,'p','兵器栏只列额外招式。舰船栏按本人的默认陆军分支合并水陆通用谋略。');
  box.showModal();box.scrollTop=0;
 }
 const cache=new WeakMap();
 function matches(row,words){
  if(!words.length)return true;
  if(!cache.has(row)){
   const apt=families.flatMap(({name,key})=>[name,...({siege:['器'],ship:['水','水军','船'],archer:['弩']}[key]||[name[0]])].map(k=>k+row[key]));
   // A name mentioned in another person's biography should not match a roster search.
   const {biography,initial,defaultType,key,...fields}=row;
   cache.set(row,[...Object.values(fields).filter(v=>typeof v==='string'),...apt,...Object.values(row.kits)].join(' ').toLowerCase());
  }
  return words.every(w=>names.has(w)?row.name===w:cache.get(row).includes(w));
 }
 function render(){
  const rows=reports[scen.value].rows,k=order.value,words=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const selected=byId.get(preview.value);
  const keys=selected?[selected.family]:familyKeys;
  get('threshold').textContent=selected?'所选适性':'任一适性';
  const filtered=rows.filter(r=>keys.some(id=>ranks.indexOf(r[id])>=ranks.indexOf(minimum.value))&&matches(r,words));
  const textSort=k==='status'||k==='city'||k==='role'||k==='posting';
  const value=r=>familyKeys.includes(k)?ranks.indexOf(r[k]):r[k];
  filtered.sort((a,b)=>textSort?a[k].localeCompare(b[k],'zh'):value(b)-value(a));
  const best=Object.fromEntries(stats.map(([key])=>[key,Math.max(...rows.map(r=>r[key]))]));
  for(const [key,th] of heads){
   if(key===k)th.setAttribute('aria-sort',textSort?'ascending':'descending');else th.removeAttribute('aria-sort');
   th.classList.toggle('current',selected?.family===key);
  }
  heads.get('preview').textContent=selected?'兵种或装备':'默认兵种';
  heads.get('kit').textContent=selected?selected.name+'战法':'默认战法';
  const body=document.querySelector('main tbody');body.replaceChildren();
  for(const row of filtered){
   const tr=body.insertRow(),type=chosen(row);
   for(const [key,label] of columns){
    const cell=tr.insertCell();
    if(familyKeys.includes(key)){
     grade(cell,row[key],label);
     if(type.family===key&&selected)cell.className='current';
    }else if(['name','role','upgrade','orders','traits'].includes(key)&&row[key]!=='—'){
     add(cell,'button',row[key]).onclick=()=>inspect(row);
    }else if(key==='preview')cell.textContent=type.name;
    else if(key==='kit')cell.textContent=row.kits[type.id];
    else{
     cell.textContent=row[key];
     if(row[key]===best[key])cell.className='best';
    }
   }
  }
  get('count').textContent=filtered.length+' / '+rows.length+' 人';
  get('list').scrollTop=0;
 }
 preview.onchange=()=>{if(preview.value)order.value=byId.get(preview.value).family;render();};
 scen.onchange=order.onchange=minimum.onchange=query.oninput=render;render();
}

export function reportPage(reports){
 const data=JSON.stringify({ranks:APTITUDE_LABELS,reports,stats:OFFICER_STATS,families,troops,rawLabels}).replaceAll('<','\\u003c');
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>血色衣冠 · 全员事迹与用人</title>
<style>
*{box-sizing:border-box}body{margin:clamp(12px,2vw,36px);background:#f6f4ec;color:#202e2a;font:15px/1.55 "Microsoft Yahei",sans-serif}
h1,h2{font:700 27px serif;margin:0;color:#173e35}p{color:#415d54;margin:.5em 0 1em}
.controls{display:flex;align-items:center;gap:10px 18px;flex-wrap:wrap}
label{display:flex;gap:7px;align-items:center}input,select{min-width:0;font:inherit;padding:.38em .45em;border:1px solid #adbdb3;border-radius:5px;background:white;color:inherit}
input{width:215px}strong{color:#20564a;font-variant-numeric:tabular-nums}
main{margin-top:1em;max-height:70vh;overflow:auto;border:1px solid #d0d8d2;border-radius:7px}
table{border-spacing:0;width:100%;background:white;font-variant-numeric:tabular-nums}
td,th{text-align:left;padding:.53em .62em;white-space:nowrap;border-bottom:1px solid #e3e7e2}
th{background:#205148;color:white;font-weight:500}main th{position:sticky;top:0;z-index:2}
main td:first-child{position:sticky;left:0;background:#f8f4e9;font-weight:bold;z-index:1}main th:first-child{left:0;z-index:3}
main tr>:nth-child(n+13):nth-child(-n+18),main tr>:nth-child(n+21):nth-child(-n+25){text-align:center}
main tr>:nth-child(5),main tr>:nth-child(9),main tr>:nth-child(13),main tr>:nth-child(19){border-left:1px solid #afc3b9}
main tbody tr:hover td,td.current,tr.selected td{background:#e7f2eb}
th[aria-sort]{color:#ffdd9a}th.current{background:#163b34}
.grade{display:inline-grid;place-items:center;border-radius:4px;min-width:1.8em;font:700 15px/1.6 system-ui}
.卓绝{background:#ffedc8;color:#904109}.精通{background:#dbeee3;color:#135341}.熟练{background:#e5ecf6;color:#37547e}.生疏{background:#eff0ee;color:#636860}
.best{color:#a6371f;font-weight:bold}
button{font:inherit;color:#145846;background:none;border:none;padding:0;cursor:pointer;text-underline-offset:4px}
th button{color:inherit}button:hover,button:focus-visible{text-decoration:underline}
dialog{width:min(635px,96vw);max-height:88vh;border:1px solid #ad9a72;background:#fffdf5;padding:0;color:inherit;border-radius:9px}
dialog::backdrop{background:#10211faf}dialog form{position:sticky;top:0;text-align:right;background:#fffdf5;padding:.55em 1.3em 0}
article{padding:0 1.3em 1em}dialog h3{color:#804321;font-size:17px;margin:1em 0 .45em}dialog h4{margin:1em 0 .1em}
dialog td,dialog th{padding:.33em .5em}dialog tr>:last-child{white-space:normal}
dl{display:grid;grid-template-columns:repeat(6,1fr);text-align:center;background:#f2ede1;padding:.45em}
dd{margin:0;font-weight:bold;color:#804321}
.facts{grid-template-columns:repeat(4,1fr);gap:8px}summary{cursor:pointer;color:#145846}details p{white-space:pre-line;overflow-wrap:anywhere}
@media(max-width:740px){h1{font-size:23px}.controls{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
label{display:grid;gap:2px;font-size:14px}label:first-child{grid-column:1/-1}input,select{width:100%}
main tr>:nth-child(4){white-space:normal;min-width:9em}main{max-height:62vh}.facts{grid-template-columns:repeat(2,1fr)}main tr>:nth-child(-n+7){padding:.48em .27em}article{padding:0 .65em 1em}dialog td,dialog th{padding:.3em;font-size:14px}}
</style><body><h1>血色衣冠 · 全员事迹与用人</h1>
<p>点姓名或职责查看列传、带兵建议与首发阵容。空格可组合筛选，如“守城 巡备”。合览优先采用本篇，切换剧本可查实际归属和驻地。</p>
<dialog id="detail" aria-label="武将适性与战法"><form method="dialog"><button>关闭</button></form><article></article></dialog>
<div class="controls">
<label>剧本<select id="scen"></select></label>
<label>战法预览<select id="preview"><option value="">各人默认兵种</option></select></label>
<label><span id="threshold">任一适性</span><select id="minimum"><option value="">不限</option><option value="卓绝">仅 卓绝</option><option value="精通">精通 及以上</option><option value="熟练">熟练 及以上</option></select></label>
<label>排序<select id="sort"></select></label>
<label>筛选<input type="search" id="query" placeholder="姓名、职责、事迹、战法或骑卓绝"></label><strong id="count" aria-live="polite"></strong>
</div>
<main id="list"><table aria-label="武将与兵种适性"><thead><tr id="head"></tr></thead><tbody></tbody></table></main>
<p>红字标出五维榜首。个人进阶只在掌握对应招式时生效。羁绊按在场点数结算，军略需任军团长或军师。原特技含推定项，仅供对照。</p>
<script>const data=${data};
(${mountReport.toString()})(data);
</script></body></html>`;
}
