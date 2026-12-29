// Render an observer report without fetching external maps, fonts or game data.
// Coordinates come from the same campaign save as the comparison.
import assert from 'node:assert/strict';

// Clip a modest neighbourhood to the perpendicular bisectors of nearby sites.
// The ink around each marker is for grouping, not a claimed historical border.
function neighbourhood(center,points){
 const {x,y}=center;
 let path=Array.from({length:24},(_,i)=>[x+63*Math.cos(i*Math.PI/12),y+63*Math.sin(i*Math.PI/12)]);
 for(const point of points){
  const dx=point.x-x,dy=point.y-y,d2=dx*dx+dy*dy;
  if(!d2||d2>126*126)continue;
  const distance=p=>(p[0]-x)*dx+(p[1]-y)*dy-d2/2;
  const clipped=[];
  for(let i=0;i<path.length;i++){
   const a=path[i],b=path[(i+1)%path.length],u=distance(a),v=distance(b);
   if(u<=0)clipped.push(a);
   if((u<=0)!==(v<=0))clipped.push(a.map((t,j)=>t+(b[j]-t)*u/(u-v)));
  }
  path=clipped;
 }
 return path.map(p=>p.map(Math.round).join(',')).join(' ');
}

function atlas(cities,sites){
 const byId=new Map(cities.map(c=>[c.id,c]));
 const points=sites.map(({id,name})=>{
  const c=byId.get(id);
  assert.ok(c&&Number.isFinite(c.x)&&Number.isFinite(c.y),'城府坐标缺失或无效');
  return {id,name,x:c.x,y:c.y,province:c.province||''};
 });
 const xmin=Math.min(...points.map(p=>p.x)),ymin=Math.min(...points.map(p=>p.y));
 for(const p of points){p.x=Math.round(p.x-xmin)+75;p.y=Math.round(p.y-ymin)+75;}
 const width=Math.max(...points.map(p=>p.x))+75,height=Math.max(...points.map(p=>p.y))+75;
 const boxes=points.map(p=>[p.x-11,p.y-11,p.x+11,p.y+11]);
 const important=new Set('洛阳 长安 南皮 邺 陈留 许昌 濮阳 平原 蓟 宛 寿春 小沛 下邳 建业 吴 会稽 柴桑 江夏 新野 襄阳 江陵 长沙 成都 汉中'.split(' '));
 points.sort((a,b)=>Number(important.has(b.name))-Number(important.has(a.name)));
 for(const p of points){
  const w=p.name.length*10+3;
  p.area=neighbourhood(p,points);
  p.landmark=['长安','南皮','邺','洛阳','陈留','下邳','寿春','建业','武威','会稽','襄阳','长沙','成都','汉中','襄平','敦煌','龙编'].includes(p.name);
  for(const [dx,dy] of [[w+15,0],[-w-15,0],[0,-25],[0,25],[w+12,17],[-w-12,17],[w+12,-17],[-w-12,-17],[18,-28],[-18,-28],[18,28],[-18,28],[0,-35]]){
   const x=p.x+dx,y=p.y+dy;
   if(boxes.some(([l,t,r,b])=>l<x+w&&r>x-w&&b>y-11&&t<y+11))continue;
   boxes.push([x-w,y-11,x+w,y+11]);p.label=[x,y];break;
  }
  delete p.name;
 }
 return {points,width,height};
}

export function historicalArcView(comparison,report,cities){
 for(const key of ['start','seed','sourceHash','elapsed'])assert.equal(comparison[key],report[key],'观战报告与对照不一致');
 assert.equal(comparison.startDay??1,report.startDay??1,'观战开局日期与对照不一致');
 assert.ok(comparison.years.length,'没有可用节点');
 const map=atlas(cities,comparison.years[0].sites);
 const years=comparison.years.map(y=>{
  const snap=report.snapshots.find(s=>s.elapsed===y.elapsed);
  assert.ok(snap&&report.saves.some(s=>s.elapsed===y.elapsed&&s.sha256===y.sha256),'节点与存档不符');
  return {...y,tracked:Object.keys(snap.people)};
 });
 const {start,seed,elapsed,battles,sourceHash}=comparison;
 // A JSON script element still ends at a literal closing script tag.
 const data=JSON.stringify({map,start,startDay:report.startDay??1,seed,elapsed,years,battles,sourceHash,changes:report.changes,history:comparison.events})
  .replace(/[<>&\u2028\u2029]/g,ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));
 return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>编年观战 · 群雄版图与人才去向</title>
<style>
:root{--ink:#173b38;--jade:#245f55;--quiet:#50635e;--paper:#f2eee2;--card:#fffdf6;--line:#d8d6c6;--red:#a73d25;--serif:'Songti SC','STSong','SimSun',serif}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.6 system-ui,'Microsoft YaHei',sans-serif;font-variant-numeric:tabular-nums}
header{background:linear-gradient(110deg,#102f30,#195048);color:#fffaf0;border-bottom:3px solid #b19a62}
main,.cover,footer{width:min(1320px,94%);margin:auto}
.cover,.bar,.tools,.mark,.stat,.badges{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.cover,.bar{justify-content:space-between}.cover{padding:24px 0}.mark{gap:16px;flex-wrap:nowrap}
.seal{display:grid;place-items:center;width:54px;height:54px;flex:none;background:var(--red);outline:1px solid #fff6d9;outline-offset:-5px;font:bold 18px/1.08 var(--serif);letter-spacing:1px}
h1,h2,h3,p{margin:0}h1,h2,h3{font-family:var(--serif)}h1{font-size:clamp(22px,3vw,32px);letter-spacing:.04em}h2{font-size:22px}h3{font-size:18px}
.cover p,.cover small{color:#d9e3d9;font-size:14px}.cover small{border:1px solid #658579;padding:6px 14px;border-radius:3px}
button,select,input{font:inherit;color:inherit;border:1px solid #b9c3b5;background:var(--card);border-radius:4px;padding:6px 12px;max-width:100%;min-height:38px}
button,select,summary{cursor:pointer}button:hover:not(:disabled),tr:has(button:hover){background:#e4ede3}
button[aria-pressed=true],button[aria-pressed=true]:hover:not(:disabled){color:white;background:var(--jade);border-color:var(--jade)}
button:disabled{cursor:default;color:#746e62;background:#e7e3d9;border-color:transparent}button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #c57236;outline-offset:2px}
#years{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:20px 0 12px}
#years button{padding:10px 2px;line-height:1.4}#years b{font:700 24px Georgia,serif;margin-right:8px}#years span{font-size:14px}
#caption{margin:0 0 14px;font-size:14px;color:var(--quiet)}
#stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}
.stat,.panel{background:var(--card);border:1px solid var(--line);border-radius:7px;min-width:0}
.stat{display:block;padding:12px 18px;border-top:3px solid #79968b}.stat:nth-child(2){border-top-color:#b97041}
.stat strong{font:700 30px Georgia,serif;margin-right:8px}.stat small,.muted,footer,.hint{font-size:13px;color:var(--quiet)}
.stat small{display:block}.stat b{font-size:14px;font-weight:600}
.columns{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(360px,1fr);gap:16px;align-items:start;margin-bottom:16px}
.lower{grid-template-columns:minmax(0,1.45fr) minmax(350px,1fr)}.panel{padding:18px}.bar{margin-bottom:12px}
.tools{gap:5px}.tools button,.tools select{font-size:14px;padding:5px 10px}
#viewport{position:relative;overflow:auto;max-height:820px;border:1px solid var(--line);border-radius:5px;background:radial-gradient(ellipse at 50% 49%,#fffdf6,#f3f0df);overscroll-behavior:contain}
svg{display:block;width:100%;font:bold 19px var(--serif)}
svg text{paint-order:stroke;stroke:#fffbec;stroke-width:5px;stroke-linejoin:round;fill:#173e37;pointer-events:bounding-box;user-select:none}
svg g[role=button]{cursor:pointer;outline:none}svg g[role=button]:focus .pin,svg g[role=button]:hover .pin{stroke:#162f2d;stroke-width:5}
#viewport.large svg{min-width:1050px}
@media(max-width:610px){#viewport:not(.large) text:not(.landmark){display:none}#viewport:not(.large) text.landmark{font-size:27px}}
#tooltip{position:fixed;z-index:5;padding:8px 12px;max-width:95vw;background:#153a36;color:#fffdfa;pointer-events:none;box-shadow:0 3px 14px #0002;border-radius:4px;font-size:14px}
#legend{display:flex;flex-wrap:wrap;gap:3px 12px;margin:10px 0;font-size:13px}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block;margin-right:5px;background:var(--color);vertical-align:1px}
#town{padding:12px 14px;background:#eeefe3;border-left:3px solid var(--jade);margin-top:10px}
#town p{font-size:14px}#town .bar{margin-bottom:5px}#town select{max-width:52%}
#citylog{font-size:13px;max-height:130px;overflow:auto}
.tablebox{overflow:auto;max-height:500px;scrollbar-width:thin;margin:10px 0}
table{width:100%;border-collapse:separate;border-spacing:0;font-size:14px;text-align:left}
th,td{padding:8px 6px;border-bottom:1px solid #e6e4d7;vertical-align:middle}
th{background:#eeeee3;font-weight:600;position:sticky;top:0;z-index:1;white-space:nowrap}
td:first-child{font-weight:600}tbody tr:nth-child(even){background:#faf8ef}
#houses td:not(:first-child),#houses th:not(:first-child){text-align:right}
#houses button{padding:1px 2px;border:none;background:transparent;min-height:28px;text-align:left}
#houses tr.current{background:#d9e7db;box-shadow:inset 3px 0 var(--jade)}#houses tr.current button{color:#12302a}
#focus{padding-top:10px;border-top:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}
#focus p{margin-top:7px}.link{border:none;background:none;padding:2px 5px;min-height:30px;text-decoration:underline;text-underline-offset:3px}
.bad{color:var(--red)}.good{color:var(--jade)}.badges{margin-top:12px;gap:8px}
.badges span{padding:5px 9px;background:#efeddf;font-size:14px;border-radius:3px}
#query{width:145px}#people td{overflow-wrap:anywhere}#people tbody tr.hide{display:none}
#events{margin:12px 0 0;padding:0;list-style:none;max-height:500px;overflow:auto}
#events li{padding:11px 2px;border-top:1px solid var(--line);font-size:14px}
#events b{font-family:var(--serif);font-size:17px;margin-right:10px}
footer{padding:2px 0 34px;overflow-wrap:anywhere}footer details{padding:10px 4px}footer p{margin-top:6px}
@media(max-width:990px){.columns,.lower{grid-template-columns:minmax(0,1fr)}#years span{display:block}#years b{margin:0}.stat{padding:12px}.stat b{display:block}.stat strong{font-size:26px}}
@media(max-width:610px){.cover{padding:16px 0}.cover small{font-size:12px;padding:3px 8px}.cover p{font-size:12px}.seal{width:44px;height:44px;font-size:15px}.mark{gap:9px}h1{font-size:19px}h2{font-size:19px}
#years{gap:4px;margin-top:12px}#years b{font-size:20px}#years span{font-size:12px}
#stats{grid-template-columns:1fr 1fr;gap:7px}.stat{padding:8px 10px}.stat small,.hint,.muted{font-size:12px}
.panel{padding:11px}#viewport{max-height:65vh}.tools button,.tools select{padding:4px 7px;font-size:13px}
th,td{padding:8px 3px;font-size:12px}#query{width:100%;font-size:16px}#town{padding:9px}#town p{font-size:13px}
#houses td,#houses th{font-size:12px}#houses .dot{width:8px;height:8px;margin-right:3px}}
</style></head><body>
<header><div class="cover"><div class="mark"><span class="seal" aria-hidden="true">编年<br>观战</span>
<div><h1>群雄版图与人才去向</h1><p>同一局全 AI 推演，与各年剧本开局对照</p></div></div><small id="meta"></small></div></header>
<main>
<nav id="years" aria-label="编年节点"></nav><p id="caption" aria-live="polite"></p>
<details class="panel" style="margin-bottom:16px" id="history"><summary>全程重要事件 · 按实际记录核对</summary></details>
<div id="stats"></div>
<p id="transfers" class="hint"></p>
<div class="columns">
<section class="panel"><div class="bar"><h2>城府归属</h2><div class="tools" id="modes">
<button data-mode="observed">实局</button><button data-mode="expected">剧本</button><button data-mode="diff">差异</button><button id="zoom">放大</button>
</div></div>
<div id="viewport"><svg id="atlas" role="group" aria-label="城府归属示意图，按城府查询"></svg></div>
<div id="legend"></div><div class="hint" id="mapnote"></div>
<div id="town"><div class="bar"><h3 id="citytitle"></h3><select id="towns" aria-label="查找城府"></select></div>
<p id="ownership"></p><div id="citylog"></div></div>
</section>
<section class="panel"><div class="bar"><h2>主家对照</h2><button id="reset">全部主家</button></div>
<p class="hint">城府与在仕人数按实局 / 剧本排列。选中主家可联动地图和人才表。</p>
<div class="tablebox"><table id="houses"><thead><tr><th>主家</th><th>城府</th><th>在仕</th><th>同家城府</th></tr></thead><tbody></tbody></table></div>
<div id="focus"></div></section>
</div>
<div class="columns lower">
<section class="panel">
<div class="bar"><h2>人才去向</h2><div class="tools">
<select id="group" aria-label="人物范围"><option value="key">重点人物</option><option value="all">全部在仕目标</option><option value="change">应转仕</option><option value="new">新入仕</option></select>
<select id="matching" aria-label="人物归属"><option value="all">全部归属</option><option value="diff">主家不同</option><option value="match">主家相同</option></select>
<input id="query" type="search" placeholder="查姓名或主君" aria-label="查姓名或主君"></div></div>
<p class="muted" id="personnote"></p>
<div class="tablebox"><table id="people"><thead><tr><th>武将</th><th>实局去向</th><th>剧本主君</th><th>对照</th></tr></thead><tbody></tbody></table></div>
<p class="hint">仅统计目标剧本中的在仕人物。新入仕和应转仕按相邻两个剧本判断。</p>
</section>
<section class="panel"><div class="bar"><h2>实际交战</h2><select id="range" aria-label="交战时段"><option value="period">本段</option><option value="all">全程</option></select></div>
<p class="hint" id="battleperiod"></p><div id="counts" class="badges"></div><ol id="events"></ol>
<p class="hint">仅记录曹操与袁绍、孙家三位主君或刘备实际接敌的战斗。宣战、计划和空城接收均不计入。</p></section>
</div>
</main>
<footer><details><summary>统计口径与存档校验</summary>
<p>编年节点取同一局在该年元旦的存档。目标是游戏剧本。曹氏、袁绍家、刘备家、孙氏、益州刘氏、辽东公孙氏和马氏按家族合并，其他势力按君主本人核对。中立城计入城府总数。</p>
<p>应易主与应保留取相邻两期剧本的主家变化。同家比例按目标逐城逐人核对，数量相等也可能所辖不同。每年按 360 天、每月按 30 天计算。</p>
<p id="hash"></p></details></footer>
<div id="tooltip" role="tooltip" hidden></div>
<script type="application/json" id="data">${data}</script>
<script>(${render.toString()})();</script></body></html>`;
}

// Everything below runs in the offline browser. User-controlled data only
// enters the page through text nodes or a fixed list of numeric SVG attributes.
function render(){
 const {document,window}=globalThis;
 const $=id=>document.getElementById(id);
 const {map,start,startDay,seed,elapsed,years,battles,changes,sourceHash,history}=JSON.parse($('data').textContent);
 const offset=startDay-1;
 const node=(tag,text,cls)=>{
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  if(cls)e.className=cls;
  return e;
 };
 const svg=(tag,attrs,text)=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))e.setAttribute(key,value);
  if(text)e.textContent=text;
  return e;
 };
 const button=(title,run,cls)=>{
  const e=node('button',title,cls);
  e.onclick=run;
  return e;
 };
 const pushed=(e,b)=>e.setAttribute('aria-pressed',String(b));
 const scenarios={184:'黄巾蜂起',190:'群雄讨董',194:'群雄割据',197:'宛城之危',200:'官渡风云',208:'赤壁风云',
  211:'潼关风雷',215:'湘水争衡',219:'汉中争雄',222:'夷陵交锋',225:'南征平叛',228:'祁山北伐',234:'五丈原',249:'高平陵',263:'魏军伐蜀'};
 if(years[0].scenario==='liucheng-207')scenarios[start]='柳城风急';
 if(years[0].scenario==='changban-208')scenarios[start]='长坂余波';
 const palette=new Map(Object.entries({'曹氏':'#285894','袁绍家':'#af6513','孙氏':'#bd432c','刘备家':'#217447',
  '刘表':'#7b4f96','董卓':'#513d3e','袁术':'#9a4569','益州刘氏':'#117577','马氏':'#8d7537','中立':'#8d948a'}));
 const others=['#52778e','#747b29','#9a5471','#4c7162','#854c30','#415689','#4c8e8c','#70689e','#984b46','#596b32','#935671','#5d696f','#715238','#6d797e'];
 const allNames=new Set(years.flatMap(y=>y.factions.map(f=>f.name)));
 let k=0;for(const name of allNames)if(!palette.has(name))palette.set(name,others[k++%others.length]);
 const color=name=>palette.get(name)||'#657469';
 function mark(name){
  const label=node('span',name),dot=node('i',null,'dot');
  dot.style.setProperty('--color',color(name));label.prepend(dot);return label;
 }
 const preferred=[...palette.keys()];
 const priority=f=>preferred.indexOf(f.name);
 const ratio=t=>t.total?t.hit+' / '+t.total:'—';
 const date=n=>[start+Math.floor(n/360)+'年',1+Math.floor(n%360/30)+'月',1+n%30+'日'].join('');
 let year=years.at(-1),previous=0,mode='observed',house='',selected='',deltas=[];
 const relevant=r=>!house||r.expectedHouse===house||r.observedHouse===house;
 const result=r=>r.lord===r.actual?'同主':r.match?'同家':'异家';
 const label=r=>r.name+'　实局 '+r.observed+' · 剧本 '+r.expected+'　'+result(r);
 const frame=$('viewport'),plot=$('atlas'),tip=$('tooltip');
 plot.setAttribute('viewBox','0 0 '+map.width+' '+map.height);
 const records=new Map(),areas=svg('g',{}),pins=svg('g',{});
 plot.append(areas,pins);
 const hide=()=>{tip.hidden=true;};
 function show(r,x,y){
  tip.textContent=label(r);tip.hidden=false;
  tip.style.left=Math.max(5,Math.min(window.innerWidth-tip.offsetWidth-6,x+10))+'px';
  tip.style.top=(y<tip.offsetHeight+14?y+18:y-tip.offsetHeight-10)+'px';
 }
 for(const p of map.points){
  const area=svg('polygon',{points:p.area,stroke:'none'});
  const g=svg('g',{tabindex:0,role:'button'});
  const highlight=svg('circle',{cx:p.x,cy:p.y,r:14,fill:'none',stroke:'#183b35','stroke-width':3});
  const pin=svg('circle',{cx:p.x,cy:p.y,r:8,stroke:'#fffcf4','stroke-width':2,class:'pin'});
  const title=svg('text',{x:p.label?.[0]||0,y:p.label?.[1]||0,class:p.landmark?'landmark':'','text-anchor':'middle','dominant-baseline':'central'});
  const hit=svg('circle',{cx:p.x,cy:p.y,r:14,fill:'transparent'});
  const rec={g,pin,title,area,highlight,p};records.set(p.id,rec);
  areas.append(area);g.append(highlight,pin,title,hit);pins.append(g);
  g.onfocus=()=>{const b=pin.getBoundingClientRect();show(rec.site,b.left,b.top);};
  g.onblur=hide;g.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(p.id);}
   if(e.key==='Escape')hide();
  };
  for(const elem of [g,area]){
   elem.onpointermove=e=>{if(e.pointerType!=='touch')show(rec.site,e.clientX,e.clientY);};
   elem.onpointerleave=hide;
   elem.onclick=e=>{choose(p.id);if(e.pointerType==='touch')show(rec.site,e.clientX,e.clientY);};
  }
 }
 frame.onscroll=hide;window.addEventListener('scroll',hide,{passive:true});
 function choose(id,recenter=false){
  selected=id;hide();
  for(const [key,v] of records){
   v.highlight.setAttribute('opacity',key===id?'1':'0');
   v.g.setAttribute('opacity',key===id||relevant(v.site)?'1':'.3');
   pushed(v.g,key===id);
  }
  const {p,site:r}=records.get(id);
  $('towns').value=id;
  $('citytitle').textContent=[p.province,r.name].filter(Boolean).join(' · ');
  $('ownership').textContent='实局 '+r.observed+'　剧本 '+r.expected+'　'+result(r);
  const log=deltas.filter(d=>d.city===r.name);
  $('citylog').replaceChildren();
  if(!log.length)$('citylog').textContent=previous===year.elapsed?'开局快照':'本段无易主记录';
  for(const d of log)$('citylog').append(node('p',date(d.day-1)+'　'+d.previous+' → '+d.owner));
  if(recenter){
   frame.scrollLeft=p.x/map.width*plot.clientWidth-frame.clientWidth/2;
   frame.scrollTop=p.y/map.height*plot.clientHeight-frame.clientHeight/2;
  }
 }
 function chart(recenter=false){
  const diff=mode==='diff';
  for(const b of $('modes').querySelectorAll('[data-mode]'))pushed(b,b.dataset.mode===mode);
  for(const v of records.values()){
   const {site:r,area,pin,g}=v;
   const tint=diff?(r.match?'#5d8b7c':'#b34827'):color(mode==='observed'?r.observedHouse:r.expectedHouse);
   const loud=relevant(r);
   g.setAttribute('aria-label',label(r));
   area.setAttribute('fill',tint);
   area.setAttribute('opacity',!loud?'.035':diff&&r.match?'.06':'.20');
   pin.setAttribute('fill',tint);
   pin.setAttribute('r',diff&&!r.match?'9':'7');
  }
  const legend=$('legend');legend.replaceChildren();
  if(diff){
   for(const [title,tint] of [['主家不同','#b34827'],['同一家','#5d8b7c']]){
    const l=mark(title);l.firstChild.style.setProperty('--color',tint);legend.append(l);
   }
  }else{
   const houses=new Set(year.sites.map(r=>mode==='observed'?r.observedHouse:r.expectedHouse));
   for(const h of preferred)if(houses.has(h))legend.append(mark(h));
  }
  $('mapnote').textContent='按游戏城府坐标绘制，色块仅示意归属。悬停或点选城府查看双方主君。';
  choose(selected,recenter);
 }
 function focus(){
  const panel=$('focus');panel.replaceChildren();
  const cityLinks=(heading,rows)=>{
   const line=node('p');line.append(node('b',heading+'　'));
   if(!rows.length)line.append('无');
   for(const r of rows)line.append(button(r.name,()=>{
    choose(r.id,true);frame.scrollIntoView({block:'nearest'});
   },'link'));
   panel.append(line);
  };
  if(house){
   const f=year.factions.find(f=>f.name===house);
   panel.append(node('h3',house),node('p','同家城府 '+ratio(f.sites)+'　同家在仕 '+ratio(f.officers)));
   cityLinks('实局所辖',year.sites.filter(r=>r.observedHouse===house));
   cityLinks('剧本有而实局未得',year.sites.filter(r=>r.expectedHouse===house&&!r.match));
   panel.append(node('p','重点人物去向差异　'+(f.misplaced.join('、')||'无')));
  }else{
   panel.append(node('h3',year.elapsed?'版图变动':'本局起点'));
   if(year.elapsed){
    panel.append(node('p','本段实际易主 '+deltas.length+' 次，涉及 '+new Set(deltas.map(d=>d.city)).size+' 处。'));
    cityLinks('按剧本应易主且已归入目标主家',year.sites.filter(r=>r.group==='change'&&r.match));
   }else panel.append(node('p','开局仅核对输入。选择后续年份可查看各地易主经过。'));
   panel.append(node('p','点选表中的主家，可查实有城府、未得城府与重点人物去向。','muted'));
  }
 }
 function houses(){
  const body=$('houses').tBodies[0];body.replaceChildren();
  for(const f of [...year.factions].sort((a,b)=>priority(a)-priority(b))){
   const tr=node('tr'),cell=node('td'),b=button('',()=>filterHouse(house===f.name?'':f.name));
   b.append(mark(f.name));cell.append(b);
   tr.append(cell,node('td',f.cities+' / '+f.sites.total),node('td',f.serving+' / '+f.officers.total),node('td',ratio(f.sites)));
   body.append(tr);
  }
 }
 function filterHouse(next){
  house=next;
  const first=year.sites.find(r=>relevant(r)&&!r.match)||year.sites.find(relevant);
  if(first&&house)selected=first.id;
  for(const tr of $('houses').tBodies[0].rows){
   const current=tr.cells[0].textContent===house;
   tr.classList.toggle('current',current);pushed(tr.querySelector('button'),current);
  }
  pushed($('reset'),!house);chart(true);focus();people();
 }
 function people(){
  const group=$('group').value,match=$('matching').value,query=$('query').value.trim();
  const rows=year.officers.filter(r=>relevant(r)&&
   (group==='all'||group==='key'&&year.tracked.includes(r.name)||r.group===group)&&
   (match==='all'||(match==='match')===r.match)&&[r.name,r.expected,r.observed].some(n=>n.includes(query)))
   .sort((a,b)=>Number(a.match)-Number(b.match));
  $('personnote').textContent=(house?house+' · 含流入和流出':'全部主家')+'　'+rows.length+' 人，其中 '+rows.filter(r=>!r.match).length+' 人主家不同';
  const body=$('people').tBodies[0];body.replaceChildren();
  for(const r of rows){
   const tr=node('tr');
   tr.append(node('td',r.name),node('td',r.observed),node('td',r.expected),node('td',!r.actual?'未在仕':result(r),r.match?'good':'bad'));
   body.append(tr);
  }
  if(!rows.length){
   const tr=node('tr'),td=node('td','没有符合条件的人物','muted');td.colSpan=4;tr.append(td);body.append(tr);
  }
 }
 function fights(){
  const full=$('range').value==='all',begin=offset+(full?0:previous),end=offset+(full?elapsed:year.elapsed);
  const rows=battles.filter(b=>b.day>begin&&b.day<=end);
  $('battleperiod').textContent=end===begin?'开局尚未推进。':date(begin)+' 至 '+date(end-1)+' 新开战斗，战果截至该时段末。';
  $('counts').replaceChildren(...Object.keys(year.clashes).map(k=>node('span',k+' '+rows.filter(b=>b.pair===k).length+' 场')));
  const events=$('events');events.replaceChildren();
  for(const b of rows){
   const state=!b.end||b.end>end?'交战中':b.winner==null?'无胜方':b.winner+'胜';
   const item=node('li');
   item.append(node('b',b.name||b.pair),node('span',date(b.day-1),'muted'),
    node('p',b.lords.join(' 对 ')+ '　'+b.attacker+'进攻 · '+state));
   events.append(item);
  }
  if(!rows.length)events.append(node('li','该时段没有这三组对手的交战记录。','muted'));
 }
 function switchYear(next){
  year=next;previous=years[years.indexOf(next)-1]?.elapsed||0;
  deltas=changes.filter(d=>d.day>previous+offset&&d.day<=year.elapsed+offset);
  for(const b of $('years').children)pushed(b,Number(b.dataset.year)===year.year);
  $('caption').textContent=date(year.elapsed+offset)+' · '+(year.elapsed?'连续推进 '+year.elapsed+' 天，以下按同家统计。':'开局仅核对输入。')+
   (years.at(-1).elapsed<elapsed?' 最新整期之后的交战可切到“全程”查看。':'');
  const {cities:c,personnel:p}=year;
  const stats=$('stats');stats.replaceChildren();
  for(const [title,data,note] of [
   ['城府同家',c.family,'同主 '+ratio(c.strict)],['应易主命中',c.changed,'应保留命中 '+ratio(c.retained)],
   ['在仕同家',p.family,'同主 '+ratio(p.strict)],['应转仕命中',p.changed,'新入仕命中 '+ratio(p.added)]]){
   const card=node('div',null,'stat');
   card.append(node('strong',ratio(data)),node('b',title),node('small',note));stats.append(card);
  }
   const t=year.transfers;
   $('transfers').hidden=!t;
   $('transfers').textContent=t?t.from+' 至 '+year.year+' 年，按剧本应在主家之间转手的 '+t.land.total+' 处城府中，有 '+t.land.both+' 处前后归属都吻合。应转仕的 '+t.people.total+' 人中，有 '+t.people.both+' 人前后归属都吻合。这里排除中立城和新仕。':'';
  $('towns').replaceChildren();
  for(const r of year.sites){
   const item=records.get(r.id);
   item.site=r;item.title.textContent=item.p.label?r.name:'';
   const option=node('option',r.name);option.value=r.id;$('towns').append(option);
  }
  if(!selected)selected=(year.sites.find(r=>r.name==='陈留')||year.sites[0]).id;
  houses();filterHouse(year.factions.some(f=>f.name===house)?house:'');fights();
  $('hash').textContent='源码 SHA-256 '+sourceHash+'　'+year.year+' 年存档 SHA-256 '+year.sha256;
 }
 for(const e of history||[]){
  const p=node('p');
  p.append(node('b',e.name+'（'+e.status+'）',e.status==='发生'?'good':'muted'),document.createTextNode('　'+e.detail));
  $('history').append(p);
 }
 for(const [y,name] of Object.entries(scenarios)){
  if(Number(y)<start||Number(y)>Math.max(208,years.at(-1).year))continue;
  const target=years.find(t=>t.year===Number(y));
  const b=button('',()=>switchYear(target));
  b.dataset.year=y;b.disabled=!target;b.append(node('b',y),node('span',target?name:'无快照'));
  $('years').append(b);
 }
 for(const b of $('modes').querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;chart();};
 $('zoom').onclick=()=>{
  const large=frame.classList.toggle('large');$('zoom').textContent=large?'复原':'放大';
  choose(selected,true);
 };
 $('towns').onchange=e=>choose(e.target.value,true);
 $('reset').onclick=()=>filterHouse('');
 $('group').onchange=$('matching').onchange=$('query').oninput=people;
 $('range').onchange=fights;
 $('meta').textContent='种子 '+seed+'　'+date(offset)+' 起 · 已推进 '+elapsed+' 天';
 switchYear(year);
}
