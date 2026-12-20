import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {FACTIONS} from '../national-scenarios.mjs';
import {TROOPS} from '../unit-stats.mjs';
import {BATTLE_MAPS} from '../data/design/battle-maps.mjs';
import {CAMPAIGN_TIME} from '../campaign-calendar.mjs';
import {hexCenter,HEX_GRID} from '../hex-grid.mjs';

// Export only the selected battle records. No campaign state, scripts from
// the input file, remote images or future decisions are embedded.
const [manifest,file]=process.argv.slice(2);
assert(manifest&&file&&/\.html$/i.test(file)&&resolve(manifest)!==resolve(file),
 '用法 node scripts/export-campaign-replay.mjs battles.json replay.html');
const list=JSON.parse(readFileSync(manifest,'utf8'));
assert(Array.isArray(list)&&list.length,'请列出至少一个存档和战斗编号');
const entries=list.map(({save:source,battleId:id,label,mode,description})=>{
 const save=resolve(dirname(manifest),source);
 assert(resolve(file)!==save&&id,'请使用独立的输出文件并指定战斗编号');
 const s=JSON.parse(readFileSync(save,'utf8'));
 const r=s.campaign.battles.find(b=>b.id===id);
 assert(r?.settled&&r.report?.stats.length===2&&r.replay?.version===2&&r.replay.frames.length,'请指定有完整回放的已结束战斗');
 const b=r.battle,frames=r.replay.frames;
 const table=b.mapData||BATTLE_MAPS[b.mapId];
 const center=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>{
  const p=hexCenter(x,y);return [Math.round(p.x*1450),Math.round(p.y*800),table?.tiles?.[y]?.[x]||'land'];
 }));
 const name=f=>FACTIONS[f]?.name||r.armies.find(a=>a.faction===f)?.name?.replace(/军$/,'')||f;
 const stats=r.report.stats.map(v=>{
  const {initial,remaining,wounded,killed,escaped,retainedWounded}=v;
  assert.equal(initial,remaining+wounded+killed+escaped);
  return {name:name(v.faction),initial,remaining,wounded,killed,escaped,retainedWounded};
 });
 const units=Object.fromEntries(Object.entries(r.templates).map(([key,u])=>[key,{name:u.name,type:TROOPS[u.type]?.name||u.type||'',faction:name(r.armies.find(a=>a.id===u.armyId)?.faction||stats[u.side].name)}]));
 const features=(b.buildings||[]).map(({id,name,x,y,maxHp,side})=>({id,name,x,y,maxHp,side}));
 const gate=b.siege?.gate;
 const data={title:r.name,kind:r.kind,start:r.startedDay,end:r.endedDay,side:r.attackSide,steps:CAMPAIGN_TIME.stepsPerDay,
  winner:r.report.winner,reason:r.report.reason,terrain:table?.name||'',features,gate:gate&&{max:gate.maxHp,x:gate.x,y:gate.y},
  center,stats,units,frames:frames.map((f,i)=>{
   assert.equal(i,f.tick);
   for(const u of f.units)assert(units[u[0]]&&['active','defeated','reserve','withdrawn'].includes(u[7]));
   return {...f,units:f.units.map(u=>u.slice(0,8))};
  })};
 assert.equal(frames.at(-1).tick,b.tick);
 return {data,label:label||r.name,mode:mode||'实测战报',description:description||'',total:stats.reduce((n,v)=>n+v.initial,0)};
});
const page=`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>三国战报</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;font:14px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;font-variant-numeric:tabular-nums;--paper:#ece9dd;--muted:#a1b2bc;--gold:#efd39a;--line:#31414b;--ink:#101a22}
body{margin:0;background:radial-gradient(ellipse at top,#1c313b,transparent 60%),#0a1118;color:var(--paper)}
main{max-width:1370px;margin:auto;padding:22px clamp(10px,2vw, 30px) 35px}
header,.line,.controls,.row,.flags,.status{display:flex;align-items:center;justify-content:space-between;gap:10px}
header{margin-bottom:17px}h1{font:700 clamp(24px,3vw,34px)/1.3 SimSun,serif;letter-spacing:.08em;margin:4px 0}small,.hint,.meta{color:var(--muted);font-size:12px}header .meta{letter-spacing:.15em;color:var(--gold)}header div:last-child{text-align:right}
button,select,summary{font:inherit;color:inherit;cursor:pointer;border-radius:7px;user-select:none}
button,select{border:1px solid #465763;background:#1b2d38;padding:7px 13px;min-height:37px;white-space:nowrap}button:hover,button:focus-visible,select:hover{border-color:var(--gold)}button:disabled{opacity:.45;cursor:default}button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.a{--team:#75d4df;--bg:#133c49;--border:#28677a}.b{--team:#f19d7d;--bg:#4a2925;--border:#8e4d3f}
.flags{margin-bottom:12px;display:grid;grid-template-columns:1fr 1fr;gap:12px}
.flag{padding:12px 17px;background:linear-gradient(105deg,var(--bg),#111d25);border:1px solid var(--border);border-radius:9px}
.flag strong{font-size:19px;color:var(--team)}.flag b{font:600 22px/1.35 system-ui}.flag small{color:#bfccd2}.meter{height:4px;overflow:hidden;border-radius:4px;background:#ffffff15;margin:8px 0}.meter i{display:block;height:100%;background:var(--team)}
.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,29%);gap:12px;align-items:start}
aside,.panel,details{background:var(--ink);border:1px solid var(--line);border-radius:10px;overflow:hidden;min-width:0}
.status{padding:12px 14px;color:#c2cdd1;font-size:13px}.status b,.gold,#clock{color:var(--gold)}
#board{display:block;width:100%;background:#0b151a}#board text{text-anchor:middle;pointer-events:none}
#scroll{overflow:auto;scrollbar-width:thin}.zoomed #board{min-width:840px}
#notice{padding:9px 14px;border-block:1px solid var(--line);color:#c9d6d6;min-height:40px}
.timeline{padding:10px 14px 13px}.controls{justify-content:flex-start;flex-wrap:wrap;gap:7px}.controls select{margin-left:auto}
#play{background:var(--gold);border-color:var(--gold);color:#182029;font-weight:700;min-width:76px}
#seek{width:100%;display:block;accent-color:var(--gold);cursor:pointer;margin:3px 0 8px;height:25px}
#zoom{min-height:28px;padding:2px 8px;font-size:12px}.readout{display:flex;justify-content:space-between;align-items:center;gap:4px}
.rosters{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--line)}
.roster{background:var(--ink);min-width:0;padding:9px 7px 12px}.roster strong{display:block;color:var(--team);text-align:center;margin-bottom:6px}
h3{font-size:12px;font-weight:400;letter-spacing:.04em;color:var(--muted);margin:9px 5px 3px;padding-top:6px;border-top:1px solid var(--line)}
.row{width:100%;background:transparent;min-height:0;border:1px solid transparent;text-align:left;padding:4px 5px;gap:3px;font-size:13px}.row span{overflow:hidden;text-overflow:ellipsis}.row b{font-weight:500;color:var(--team)}.row.picked{background:var(--bg);border-color:var(--team)}.out{opacity:.6}.rosterHead{padding:12px;border-bottom:1px solid var(--line);min-height:70px}
#inspect{color:#c3d3d9;font-size:12px;margin-top:3px}
details{margin-top:12px}summary{padding:13px 16px;color:var(--gold);background:#18262f}table{width:100%;border-collapse:collapse;text-align:center}td,th{padding:9px;white-space:nowrap;border-bottom:1px solid var(--line)}th{font-size:12px;font-weight:400;color:var(--muted)}td:first-child{color:var(--team);font-weight:700}
.hint{padding:10px 14px}.result{font-size:17px;font-weight:700;color:var(--gold)}.token{cursor:pointer}.token:hover rect:first-of-type{stroke:#fff;stroke-width:4}
@media(min-width:960px){.rosters{max-height:clamp(455px,44vw,622px);overflow:auto;scrollbar-width:thin}}
@media(max-width:959px){.layout{grid-template-columns:minmax(0,1fr)}main{padding:14px 10px}.roster{padding:10px}.row{font-size:14px;min-height:31px}.rosterHead{min-height:auto}.flag{padding:10px}.rosters{align-items:start;background:var(--ink)}}
@media(max-width:580px){.controls{gap:5px}.controls button,.controls select{font-size:12px;min-height:36px;padding:5px 7px}#play{min-width:57px}.flag{padding:8px}.flag b{font-size:17px}.flag strong{font-size:15px}.flags{gap:6px}.flag .line{gap:3px}.flag small,.hint,.status{font-size:11px}.status{padding:8px;gap:5px}.timeline{padding:9px}.noSmall{display:none}header{gap:4px;margin-bottom:10px}header small{font-size:11px}#notice{font-size:12px}.result{font-size:14px}}
nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:20px}nav a{display:flex;gap:5px;align-items:center;justify-content:space-between;background:#121f29;border:1px solid #374953;color:#c7d3de;border-radius:8px;text-decoration:none;padding:10px 16px;font-size:15px}nav span{font-size:13px;color:#a0b4c1}nav a[aria-current],nav a:hover{color:#ffe1a3;background:#37312a;border-color:#b1955e}nav a[aria-current] span{color:inherit}#sub{font-size:13px;color:#b8c7ce;margin:4px 0 0}header>div:last-child{flex-shrink:0}#dates{white-space:nowrap}@media(max-width:850px){nav a{padding:8px;flex-direction:column}}@media(max-width:560px){nav{grid-template-columns:repeat(2,1fr);gap:5px;margin-bottom:13px}nav a{font-size:13px;flex-direction:row}nav span{font-size:11px}header{display:block}header>div:last-child{display:flex;align-items:center;gap:12px;margin-top:8px}#sub{font-size:12px}}
</style>
<main><nav id="games" aria-label="切换战报"></nav>
<header><div><div class="meta">三国君临　／　实测战报</div><h1 id="title"></h1><div id="sub"></div></div><div><div class="result" id="verdict"></div><small id="dates"></small></div></header>
<section class="flags" id="teams"></section>
<div class="layout">
<section class="panel"><div class="status"><b id="clock"></b><span id="land"></span><span id="gate"></span><button id="zoom">放大棋盘</button></div>
<div id="scroll"><svg id="board" role="group" aria-label="实战六角棋盘" viewBox="0 0 1450 800"><g id="grid"></g><g id="houses"></g><g id="tokens"></g></svg></div>
<div id="notice"></div>
<div class="timeline"><div class="readout"><small id="frame"></small><small class="noSmall">空格播放或暂停　左右键逐帧</small><small id="phase"></small></div>
<input id="seek" aria-label="回放进度" type="range" value="0" min="0" step="1">
<div class="controls"><button id="play">▶ 播放</button><button id="prev">上一帧</button><button id="next">下一帧</button><button id="event">下一变化</button><button id="end">战果</button><select id="rate" aria-label="播放速度"><option value="0.5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></div></div>
</section>
<aside><div class="rosterHead"><b id="who">参战部队</b><div id="inspect">点选棋子或名册，可持续跟踪一支部队。</div></div>
<div class="rosters"><div class="roster a" id="side0"></div><div class="roster b" id="side1"></div></div></aside>
</div>
<details id="outcome"><summary id="result">查看战果与双方战损</summary><div style="overflow:auto"><table><thead><tr><th>势力</th><th>参战</th><th>余兵</th><th>战损</th><th>伤兵</th><th>阵亡</th><th>逃散</th><th>实际收回伤兵</th></tr></thead><tbody id="loss"></tbody></table></div>
<div class="hint">战损按参战兵力减去战后余兵计算。收回伤兵按战后归属单列，不重复计入余兵。</div></details>
<div class="hint">按存档逐帧还原。上方兵力仅计本帧在场及后备，后续援军在实际抵达时计入。数字为现役兵力，城门显示耐久。选择「下一变化」可跳至部队上阵、溃败或撤离的记录。</div>
</main>
<script id="data" type="application/json">`+JSON.stringify(entries).replaceAll('<','\\u003c')+`</script><script>(`+viewer.toString()+`)();</script></html>`;
writeFileSync(file,page);
console.log('已导出',entries.length,'场实战回放',file);

function viewer(){
 const $=id=>document.getElementById(id),entries=JSON.parse($('data').textContent),num=n=>Number(n).toLocaleString('zh-CN');
 const chosen=Math.max(0,Math.min(entries.length-1,(Number(location.hash.slice(1))|0)-1));
 const entry=entries[chosen],d=entry.data;
 if(entries.length>1){
  entries.forEach((row,i)=>{
   const link=document.createElement('a'),label=document.createElement('b'),count=document.createElement('span');
   label.textContent=row.label;count.textContent=num(row.total)+' 人';
   link.href='#'+(i+1);link.append(label,count);
   if(i===chosen)link.setAttribute('aria-current','page');
   $('games').append(link);
  });
  window.addEventListener('hashchange',()=>location.reload());
 }else $('games').remove();
 $('sub').textContent=entry.description;
 document.querySelector('.meta').textContent='三国 · 君临　／　'+entry.mode;
 const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const names=['active','reserve','withdrawn','defeated'],label=['在场','后备','撤离','溃败'];
 const sides=['a','b'],colors=['#8ee7f3','#ffb797'],fills=['#133e4d','#582e27'];
 const state=new Map(),timeline=[],marks=[];let hp=null,houses=[],notice='双方布阵',index=0,selected=null,timer=null;
 const last=d.frames.length-1;
 for(const f of d.frames){
  const list=[];
  for(const u of f.units){
   const prior=state.get(u[0]);
   if(f.tick>0&&prior?.[7]!==u[7]){
    const action={active:prior?'上阵':'入场',reserve:prior?'转入后备':'抵达候阵',withdrawn:'撤离',defeated:'溃败'}[u[7]];
    list.push(d.units[u[0]].name+action);
   }
   state.set(u[0],u);
  }
  if(f.gateHp!=null){if(hp>0&&!f.gateHp)list.push('城门攻破');hp=f.gateHp}
  if(f.buildings)houses=f.buildings;
  if(list.length){notice=list.join('　');marks.push(f.tick)}
  timeline.push({units:[...state.values()],hp,houses,notice,mark:marks.at(-1)??0});
 }
 const point=(x,y)=>d.center[y][x];
 const terrain={land:'#1e3135',forest:'#224539',marsh:'#2b4445',water:'#193e55',hill:'#454637',bridge:'#524438',rock:'#111b22'};
 $('grid').innerHTML=d.center.flat().map(([x,y,t])=>'<path d="M'+x+' '+(y-63)+'l49 31.5v63l-49 31.5 -49 -31.5v-63Z" fill="'+(terrain[t]||terrain.land)+'" stroke="#476065" stroke-opacity=".58"/>').join('');
 $('title').textContent=d.title;document.title=entry.label+' · 三国君临实战回放';
 $('land').textContent=d.terrain||'战场';
 $('dates').textContent='第 '+d.start+' 至 '+d.end+' 日';
 const verdict=(d.stats[d.winner]?.name??'双方')+(d.stats[d.winner]?'获胜':'收兵')+' · '+d.reason;
 $('result').textContent=verdict+'　查看战损';
 $('loss').innerHTML=d.stats.map((v,i)=>'<tr class="'+sides[i]+'"><td>'+esc(v.name)+'</td>'+[v.initial,v.remaining,v.initial-v.remaining,v.wounded,v.killed,v.escaped,v.retainedWounded].map(n=>'<td>'+(n==null?'—':num(n))+'</td>').join('')+'</tr>').join('');
 $('seek').max=last;
 const day=t=>Math.min(d.end,d.start+Math.floor(t/d.steps));
 function render(){
  const f=timeline[index],isEnd=index===last;
  $('seek').value=index;
  $('prev').disabled=index===0;$('next').disabled=$('event').disabled=isEnd;
  $('play').textContent=timer?'Ⅱ 暂停':isEnd?'↻ 重播':'▶ 播放';
  $('clock').textContent='第 '+day(index)+' 日';
  $('verdict').textContent=isEnd?verdict:(d.kind==='siege'?'攻城战':'野战');
  $('frame').textContent='第 '+(index+1)+' / '+(last+1)+' 帧';
  $('phase').textContent=isEnd?'战斗结束':timer?'播放中':'已暂停';
  $('notice').textContent=isEnd?verdict:'第 '+day(f.mark)+' 日　'+f.notice;
  $('teams').innerHTML=d.stats.map((v,i)=>{
   const rows=f.units.filter(u=>u[1]===i&&u[4]>0),active=rows.filter(u=>u[7]==='active'),reserve=rows.filter(u=>u[7]==='reserve');
   const sum=a=>a.reduce((n,u)=>n+u[4],0),total=sum(active)+sum(reserve);
   const role=d.kind==='siege'?(i===d.side?'攻方':'守方'):(i===0?'左军':'右军');
   return '<div class="flag '+sides[i]+'"><div class="line"><strong>'+esc(v.name)+' <small>'+role+'</small></strong><b>'+num(total)+'</b></div><div class="meter"><i style="width:'+Math.min(100,100*total/Math.max(1,v.initial))+'%"></i></div><div class="line"><small>在场 '+num(sum(active))+'</small><small>后备 '+num(sum(reserve))+'</small></div></div>';
  }).join('');
  const stock=new Map(f.houses);
  $('houses').innerHTML=d.features.map(b=>{
   if(!stock.get(b.id))return '';
   const [x,y]=point(b.x,b.y);
   return '<text x="'+x+'" y="'+(y+7)+'" fill="#91a7a7" font-size="18">'+esc(b.name)+'</text>';
  }).join('');
  if(d.gate&&f.hp!=null){
   const [x,y]=point(d.gate.x,d.gate.y);
   $('gate').textContent='城门 '+num(f.hp)+' / '+num(d.gate.max);
   $('houses').innerHTML+='<g transform="translate('+x+' '+y+')"><rect x="-42" y="-28" width="84" height="56" rx="4" fill="#504632" stroke="#e6c274" stroke-width="3"/><text y="8" fill="#ffe8b0" font-size="23">'+(f.hp?'城门':'已破')+'</text></g>';
  }
  const token=u=>{
   const [id,i,col,row,n,max]=u,[x,y]=point(col,row),v=d.units[id],picked=selected===id;
   return '<g data-id="'+esc(id)+'" class="token" transform="translate('+x+' '+y+')"><title>'+esc(v.name+' · '+v.type+' · '+num(n))+'</title><rect x="-46" y="-36" width="92" height="72" rx="11" fill="'+fills[i]+'" stroke="'+(picked?'#ffe499':colors[i])+'" stroke-width="'+(picked?6:2.5)+'"/><text y="-7" font-size="'+(v.name.length>3?18:24)+'" font-weight="700" fill="'+colors[i]+'">'+esc(v.name)+'</text><text y="18" font-size="22" font-weight="600" fill="#fff">'+num(n)+'</text><rect x="-37" y="24" width="74" height="5" rx="2" fill="#111d22"/><rect x="-37" y="24" width="'+74*n/max+'" height="5" rx="2" fill="'+colors[i]+'"/></g>';
  };
  $('tokens').innerHTML=f.units.filter(u=>u[7]==='active'&&u[4]>0).map(token).join('');
  for(const i of [0,1]){
   const side=f.units.filter(u=>u[1]===i);
   $('side'+i).innerHTML='<strong>'+esc(d.stats[i].name)+'</strong>'+names.map((key,k)=>{
    const group=side.filter(u=>u[7]===key);
    if(!group.length)return '';
    return '<h3>'+label[k]+'　'+group.length+' 队</h3>'+group.map(u=>'<button class="row '+(selected===u[0]?'picked ':'')+(k>1?'out':'')+'" data-id="'+esc(u[0])+'"><span>'+esc(d.units[u[0]].name)+'</span><b>'+num(u[4])+'</b></button>').join('');
   }).join('');
  }
  const u=f.units.find(u=>u[0]===selected),v=d.units[selected];
  $('who').textContent=u?v.name+'　'+v.type+' · '+v.faction:'参战部队';
  $('inspect').textContent=u?label[names.indexOf(u[7])]+'　'+num(u[4])+' / '+num(u[5])+' 兵　战意 '+Math.round(u[6]):'点选棋子或名册，可持续跟踪一支部队。';
 }
 function pause(){clearInterval(timer);timer=null}
 function jump(to){pause();index=Math.min(last,Math.max(0,to));render()}
 function start(){
  pause();if(index===last)index=0;
  timer=setInterval(()=>{index++;if(index===last)pause();render()},200/Number($('rate').value));render();
 }
 $('play').onclick=()=>timer?jump(index):start();
 $('prev').onclick=()=>jump(index-1);
 $('next').onclick=()=>jump(index+1);
 $('event').onclick=()=>jump(marks.find(x=>x>index)??last);
 $('end').onclick=()=>{jump(last);$('outcome').open=true;$('outcome').scrollIntoView({block:'nearest'})};
 $('rate').onchange=()=>{if(timer)start()};
 $('seek').oninput=e=>jump(Number(e.target.value));
 $('zoom').onclick=()=>{
  const box=$('scroll'),zoom=box.classList.toggle('zoomed');
  $('zoom').textContent=zoom?'适应屏幕':'放大棋盘';
  box.scrollLeft=(box.scrollWidth-box.clientWidth)/2;
 };
 document.addEventListener('click',e=>{
  const row=e.target.closest('[data-id]');if(!row)return;
  selected=selected===row.dataset.id?null:row.dataset.id;render();
 });
 document.addEventListener('keydown',e=>{
  if(e.target.matches('input,select,summary,nav a')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='ArrowRight')jump(index+1);
  else if(e.key==='ArrowLeft')jump(index-1);
  else if(e.code==='Space')$('play').click();else return;e.preventDefault();
 });
 render();
}
