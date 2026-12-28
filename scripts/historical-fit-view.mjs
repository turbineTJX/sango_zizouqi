// This offline report only presents supplied scores. The scorer owns all rounding
// and aggregation, including the distinction between a missing sample and zero.
const text=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const percent=value=>Number.isFinite(value)?value.toFixed(1)+'%':'未测';
const modes=[['step','步进'],['full','完整']];
const eventStates=new Map([['发生','occurred'],['开局已有','opening'],['未观测','unseen']]);

function evidence(run,index,start){
 // Each origin covers its own observed campaign, independent of the score tab.
 const groups=run.origins?.filter(o=>o.events?.length).sort((a,b)=>a.start-b.start);
 if(!groups?.length)return '';
 const list=groups.map(({start:from,through,elapsed,events},i)=>{
  const follow=from===run.rows.at(-1)?.year;
  const range=follow?text(from)+' 年开局，另观测 '+text(elapsed)+' 天，不计分':
   through==null?text(from)+' 年开局':text(from)+'—'+text(through)+' 年';
  const counts=[...eventStates].map(([state,tone])=>
   `<span class="${tone}">${state} ${events.filter(e=>e.status===state).length}</span>`).join('');
  const entries=events.map(e=>`<li><span class="${eventStates.get(e.status)??'unseen'}">${text(e.status)}</span>
   <b>${text(e.name)}</b><p>${text(e.detail)}</p></li>`).join('');
  return `<details class="origin"${i===0?' open':''}>
   <summary><strong>${from===start?'全程对局':follow?'独立观战':'分段重开'} · ${range}</strong><span class="counts">${counts}</span></summary>
   <ul>${entries}</ul></details>`;
 }).join('');
 return `<section class="events">
  <div class="heading"><h2>重要事件</h2><a href="#metrics-${index}">查看符合率 ↓</a></div>
  <p class="hint">以各局留档为准。下方年份只切换版图。</p>
  ${list}</section><h2 id="metrics-${index}">主城版图符合率</h2>`;
}

function total(run,mode,label,start,through){
 const value=run[mode],measured=run.rows.filter(row=>row[mode]!=null).length;
 const note=mode==='step'?'每段从前一剧本重开，取各段平均。':`从 ${text(start)} 年连续推演，取 ${text(through)} 年终点分。`;
 return `<section class="metric ${mode}">
  <div><h2>${label}符合率</h2><p>${note}</p><small>已测 ${measured} / ${run.rows.length} ${mode==='step'?'段':'个节点'}</small></div>
  <strong>${percent(value)}</strong></section>`;
}

function bar(mode,label,value){
 const fill=Number.isFinite(value)?`<i style="width:${value}%"></i>`:'';
 return `<span class="bar ${mode}"><span>${label}</span><span class="track">${fill}</span><b>${percent(value)}</b></span>`;
}

function house(name,step,full){
 const pair={step,full};
 const rows=modes.map(([mode,label])=>{
  const g=pair[mode];
  const cells=g?`<td>${text(g.held)}</td><td>${text(g.hit)}</td><td>${percent(g.land)}</td><td>${percent(g.scale)}</td><td><b>${percent(g.score)}</b></td>`
   :'<td colspan="5" class="empty">未测</td>';
  return `<tr class="${mode}"><th scope="row">${label}</th>${cells}</tr>`;
 }).join('');
 const missing=modes.flatMap(([mode,label])=>{
  const g=pair[mode];
  if(!g)return [];
  return [`<p class="${mode}"><b>${label}</b> ${g.missing.length?'未占 '+g.missing.map(text).join('、'):'目标主城全部占有'}</p>`];
 }).join('');
 return `<article>
  <h4>${text(name)}<small>目标 ${text((step??full).target)} 座主城</small></h4>
  <table><thead><tr><th scope="col">推演</th><th scope="col">实有</th><th scope="col">命中</th><th scope="col">地盘</th><th scope="col">规模</th><th scope="col">得分</th></tr></thead>
  <tbody>${rows}</tbody></table><div class="missing">${missing}</div>
 </article>`;
}

function breakdown(row,start,id,active){
 // Pair by historical house, even when the two rankings are in different orders.
 const groups=score=>new Map(score?.groups.map(g=>[g.name,g]));
 const step=groups(row.step),full=groups(row.full);
 const names=new Set([...step.keys(),...full.keys()]);
 const year=text(row.year);
 const paths=modes.map(([mode,label])=>`<p class="${mode}"><b>${label}</b> ${text(mode==='step'?row.from:start)} → ${year} <strong>${percent(row[mode]?.value)}</strong></p>`).join('');
 return `<section class="detail" id="${id}" ${active?'':'hidden'}>
  <h3>${year} 年 · 势力分项</h3>
  <div class="paths">${paths}</div>
  <div class="houses">${[...names].map(name=>house(name,step.get(name),full.get(name))).join('')||
   '<p class="empty">未测，尚缺对照数据。</p>'}</div></section>`;
}

function sample(run,index,start,through,year){
 const {rows}=run;
 const current=rows.find(r=>r.year===year)??rows[0];
 const panel=i=>'sample-'+index+'-year-'+i;
 const buttons=rows.map((row,i)=>`<button type="button" aria-controls="${panel(i)}" aria-pressed="${row===current}">
  <span class="year">${text(row.year)}<small>年</small></span>
  <span>${modes.map(([mode,label])=>bar(mode,label,row[mode]?.value)).join('')}</span></button>`).join('');
 return `<section class="sample" id="sample-${index}" ${index?'hidden':''}>
  ${evidence(run,index,start)}
  <div class="summary">${modes.map(([mode,label])=>total(run,mode,label,start,through)).join('')}</div>
  <div class="comparison"><div class="periods"><h3>各年符合率</h3>
   <div class="years" role="group" aria-label="选择目标年份">${buttons}</div>
   <p class="hint">首段共用同一盘。步进缺任一段，总分为未测。</p>
  </div>
  <div class="details" aria-live="polite">${rows.map((r,i)=>breakdown(r,start,panel(i),r===current)).join('')}</div></div>
 </section>`;
}

function seeds(runs){
 if(runs.length<2)return '';
 return `<div class="seeds" role="group" aria-label="选择随机种子">${runs.map((run,i)=>
  `<button type="button" aria-controls="sample-${i}" aria-pressed="${i===0}"><b>种子 ${text(run.seed)}</b>
   <span class="step">步进 ${percent(run.step)}</span><span class="full">完整 ${percent(run.full)}</span></button>`
 ).join('')}</div>`;
}

export function historicalFitView({start,through,runs}){
 const year=runs[0]?.rows.findLast(r=>r.step||r.full)?.year;
 const hasEvents=runs.some(r=>r.origins?.some(o=>o.events?.length));
 const title=hasEvents?'编年观战 · 事件与版图':'主城版图符合率';
 return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title} · ${text(start)}—${text(through)} 年</title>
<style>
:root{--ink:#163b38;--muted:#50615b;--line:#d5d6c8;--paper:#fffdf6;--serif:"Songti SC","STSong","SimSun",serif}
*{box-sizing:border-box}
body{margin:0;background:#f3f0e6;color:var(--ink);font:15px/1.55 system-ui,"Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
.step{--tone:#126555}.full{--tone:#a04325}
main,.cover{width:min(1240px,94%);margin:auto}
header{background:linear-gradient(105deg,#10312f,#205548);color:#fffcf0;border-bottom:3px solid #bd9c5a}
.cover,.seeds button,.metric,h4,.paths p{display:flex;align-items:center;justify-content:space-between;gap:10px}
.cover{padding:22px 0;justify-content:flex-start;gap:16px}.cover p{color:#d8e5d8;font-size:14px}
.seal{flex:none;text-align:center;font:bold 18px/1.1 var(--serif);background:#a93e29;padding:8px;letter-spacing:1px;outline:1px solid #fff6d9;outline-offset:-4px}
.seed{margin-left:auto;color:#f7e8ba;overflow-wrap:anywhere}
h1,h2,h3,h4,p{margin:0}h1,h2,h3,h4{font-family:var(--serif)}
h1{font-size:clamp(23px,3vw,32px);letter-spacing:.06em}h2,h3{font-size:21px}h4{font-size:19px;overflow-wrap:anywhere}
small,.hint,.missing,details{font:normal 14px/1.55 system-ui,"Microsoft YaHei",sans-serif;color:var(--muted)}
button,summary{cursor:pointer}button,.metric,article{border:1px solid var(--line);border-radius:7px;background:var(--paper)}
button{font:inherit;color:inherit;padding:12px 16px;min-width:0}
button:hover{border-color:#7e9d8d}button[aria-pressed=true]{background:#e4eee4;border-color:#296958;box-shadow:inset 4px 0 #296958}
button:focus-visible,summary:focus-visible{outline:3px solid #bf7322;outline-offset:2px}
.seeds,.years,.houses,.comparison,.summary,.paths{display:grid;gap:12px}
.seeds{grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));margin-top:18px}
.seeds button{font-size:14px;overflow-wrap:anywhere}.seeds span{color:var(--tone)}
.summary,.paths{grid-template-columns:repeat(2,minmax(0,1fr))}
.summary{margin:18px 0 24px}.metric{border-top:3px solid var(--tone);padding:16px 22px}
.metric p{margin:2px 0;color:var(--muted)}.metric strong{font-size:clamp(28px,3vw,42px);white-space:nowrap}
.metric strong,.bar,.paths b,.paths strong,tbody b,tbody th,.missing b{color:var(--tone)}
.comparison{grid-template-columns:27% minmax(0,1fr);gap:24px;align-items:start}
.periods{position:sticky;top:12px}.years,.paths{margin:10px 0 12px}
.years button{display:grid;align-items:center;grid-template-columns:72px minmax(0,1fr);gap:8px;padding:14px}
.year{font:bold 25px Georgia,serif}.year small{margin-left:3px}
.bar{display:grid;align-items:center;grid-template-columns:2em minmax(0,1fr) 4em;gap:7px;font-size:14px;text-align:right}
.bar+.bar{margin-top:3px}.track,.track i{display:block;height:7px;border-radius:4px;background:#d9dfd4}.track i{background:var(--tone)}
.paths p{border-left:3px solid var(--tone);padding:8px 14px;background:var(--paper)}.paths strong{margin-left:auto}
.houses{grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr))}
article{padding:12px 16px}.missing{overflow-wrap:anywhere;border-top:1px solid var(--line);padding-top:8px}
.missing p+p{margin-top:3px}.missing b{margin-right:4px}
table{width:100%;border-collapse:collapse;margin:8px 0;font-size:14px;text-align:right}
td,th{padding:4px 2px;white-space:nowrap}th:first-child{text-align:left}thead{color:var(--muted);background:#f0f0e6}thead th{font-weight:500}
.empty{color:var(--muted);text-align:center}p.empty{padding:32px 0;grid-column:1/-1}
details{margin:22px 0 36px;padding:14px 0;border-top:1px solid #bbc4b4}
summary{font-weight:600;color:var(--ink)}details p{margin-top:7px}
.events{margin:20px 0 26px}.heading,.counts{display:flex;align-items:center;gap:8px}
.heading{justify-content:space-between}.heading a{font-size:14px;color:#126555;text-underline-offset:4px}
.origin{padding:0;margin:9px 0 0;background:var(--paper);border:1px solid var(--line);border-radius:7px;overflow-wrap:anywhere}
.origin summary{display:grid;grid-template-columns:10px 1fr auto;align-items:center;gap:12px;padding:11px 16px}
.origin summary::-webkit-details-marker{display:none}
.origin summary::before{content:"";border:solid #32665b;border-width:0 2px 2px 0;width:7px;height:7px;transform:rotate(-45deg)}
.origin[open] summary::before{transform:rotate(45deg)}
.origin[open] summary,.origin summary:hover{background:#e7eee4;border-radius:6px}
.origin strong{font-size:16px}.origin ul{margin:0;padding:0 16px;list-style:none}
.origin li{display:grid;align-items:baseline;grid-template-columns:70px 11em minmax(0,1fr);gap:14px;padding:9px 0}
.origin li+li{border-top:1px solid #e5e4da}.origin b{color:var(--ink);font-size:15px}.origin p{margin:0;color:#304c44}
.counts span,.origin li span{font-size:13px;font-weight:600;text-align:center;padding:2px 9px;border-radius:4px}
.occurred{background:#d9edde;color:#105741}.opening{background:#f6e9c9;color:#794317}.unseen{background:#e9eaeb;color:#515a60}
.events+h2{scroll-margin-top:12px}
@media(max-width:1110px){
 .comparison{grid-template-columns:minmax(0,1fr);gap:16px}.periods{position:static}
 .years{grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr));gap:8px}
 .years button{padding:9px;grid-template-columns:55px minmax(0,1fr)}.year{font-size:21px}.bar{gap:4px;font-size:13px}
 .metric{padding:12px 14px}.metric p{font-size:14px}
}
@media(max-width:740px){
 .events{margin:14px 0 20px}.events .hint{margin:4px 0 10px}
 .origin summary{grid-template-columns:10px 1fr;gap:6px 9px;padding:10px 12px}.origin strong{font-size:15px}
 .counts{grid-column:2;gap:5px;flex-wrap:wrap}.counts span{padding:2px 6px}
 .origin ul{padding:0 12px}.origin li{grid-template-columns:70px 1fr;gap:5px 10px}.origin p{grid-column:1/-1}
 .cover{padding:14px 0;gap:10px}.seal{font-size:15px}.cover p,.seed{font-size:12px}
 h1{font-size:20px}h2,h3,h4{font-size:18px}
 .summary,.paths,.years{gap:7px}.summary{margin:12px 0 16px}
 .metric{display:grid;grid-template-rows:auto auto 1fr auto;align-items:start;gap:2px;padding:10px;justify-content:stretch}
 .metric div{display:contents}.metric strong{grid-row:2;font-size:28px;line-height:1.3}
 .metric p,.metric small,.hint,.paths p,.missing{font-size:13px}
 .years{grid-template-columns:repeat(2,minmax(0,1fr));margin:6px 0}
 .years button{grid-template-columns:minmax(0,1fr);gap:4px}.bar+.bar{margin-top:1px}
 .paths p{padding:6px 9px;flex-wrap:wrap;gap:2px 6px}.paths strong{font-size:15px}
 .seeds button{padding:9px 12px}.seeds{gap:6px;margin-top:12px}
 article{padding:10px}.houses{gap:9px}
}
@media(max-width:420px){
 .seed{max-width:5em;text-align:right;flex-shrink:0}h1{font-size:18px}h1 span{display:none}.cover p{font-size:11px}
 .paths strong{flex-basis:100%}.paths p{justify-content:flex-start}
 table,.seeds button{font-size:13px}td,th{padding:4px 1px}.year{font-size:19px}
}
</style></head>
<body><header><div class="cover"><div class="seal">三国<br>君临</div>
<div><h1>${hasEvents?'编年观战<span> · 事件与版图</span>':title}</h1><p>${text(start)}—${text(through)} 年 · 纯 AI 对战</p></div>
<div class="seed">${runs.length===1?'种子 '+text(runs[0].seed):runs.length+' 组种子'}</div></div></header>
<main>${seeds(runs)}${runs.map((run,i)=>sample(run,i,start,through,year)).join('')||'<p class="empty">未测，尚缺对照数据。</p>'}
<details><summary>计分方法 · 只计主城，府、中立目标与武将均不计分</summary>
<p>按目标剧本选取拥有至少 4 座主城的势力。曹氏、袁绍家、孙氏、刘备家、袁术和董卓只要仍有主城就计入。同家传承合并。</p>
<p>地盘 = 命中的目标主城数 ÷ 目标主城数。规模 = 实有和目标主城数中的较小值 ÷ 较大值。</p>
<p>每家得分 = 60% × 地盘 + 40% × 规模。每年按各家目标主城数的平方根加权平均。分数计算后四舍五入至一位小数。</p>
<p>各随机种子分别计分。符合率衡量版图与剧本的接近程度，不能用来推算历史战役重现的概率。</p>
</details></main>
<script>
function connect(selector){
 const groups=Array.from(document.querySelectorAll(selector),group=>group.querySelectorAll('button'));
 for(const buttons of groups)buttons.forEach((button,index)=>button.addEventListener('click',()=>{
  for(const group of groups)group.forEach((choice,i)=>{
   choice.setAttribute('aria-pressed',i===index);
   document.getElementById(choice.getAttribute('aria-controls')).hidden=i!==index;
  });
 }));
}
connect('.seeds');
connect('.years');
</script></body></html>`;
}
