import {HEX_GRID,hexCellStyle} from '../hex-grid.mjs';
import {DEPLOY_DEPTH,SIMULATION_MS,TRIAL_LAYOUTS,TROOPS,trialGround} from '../formation-trial.mjs';
import {cellLabel,cellPost,createPostBattle,formations,musterPosts,postLabel,postNames,postStats,stepPostBattle} from './trial-formation-posts.mjs';

const byId=id=>document.getElementById(id);
const field='forest-belt', reserveIds=['0-7','0-6'];
const troop=u=>TROOPS[u.type].label;
const position=u=>`${u.y+1}路${u.x+1}列`;
const seconds=time=>`${(time/1000).toFixed(2)} 秒`;
const resultText=['青军胜','赤军胜'];
const entryMarks=['①','②','③'];
const notice='点选一队，再点空格移位或点友军互换。换阵保留站位。';
let formation='line',roster,selected,battle,previous;

function initialRoster() {
  const team=musterPosts({opponent:'tutorial',layout:byId('layout').value,strength:'even',budget:'even',count:8});
  return team.map(u=>reserveIds.includes(u.id)?{id:u.id,side:u.side,type:u.type,troops:u.troops}:u);
}

function drawBoard() {
  const headers=['','一列','二列','三列','四列  →'];
  let html=headers.map(name=>`<span>${name}</span>`).join('');
  for(let y=0;y<HEX_GRID.rows;y++) {
    html+=`<span>${y+1}</span>`;
    for(let x=0;x<DEPLOY_DEPTH;x++) {
      const point={x,y}, {post,attack,intent}=cellPost(formation,point);
      const [role,effect]=cellLabel(formation,point).split('，');
      const sign=Math.sign(attack||intent);
      const entry=formations[formation].entries.findIndex(([cx,cy])=>cx===x&&cy===y);
      const u=battle.units.find(unit=>unit.x===x&&unit.y===y);
      const piece=u?`<strong>${troop(u)} ${u.troops}</strong>`:'';
      const marker=entry<0?'':`<em data-entry="${entry+1}">入口${entryMarks[entry]}</em>`;
      html+=`<button class="cell" data-x="${x}" data-y="${y}" data-post="${post}" data-sign="${sign}"
        ${u?`data-unit="${u.id}"`:''} aria-pressed="${!!u&&u.id===selected}"
        aria-label="${position(point)}，${u?troop(u)+'兵'+u.troops+'人':'空位'}，${role}，${effect}${entry<0?'':'，后备入口'+(entry+1)}">
        <span class="cell-label"><b>${role}</b>，<span>${effect}</span></span>
        ${piece||marker?`<span class="cell-base">${piece}${marker}</span>`:''}
      </button>`;
    }
  }
  byId('board').innerHTML=html;
}

function drawMap() {
  const alive=battle.units.filter(u=>u.hp>0);
  byId('armies').innerHTML=alive.map(u=>{
    const name=`${u.side?'赤':'青'}军${troop(u)}兵 ${u.hp}人，战意${u.intent}`;
    return `<div class="piece side-${u.side}${u.id===selected?' selected':''}" data-id="${u.id}"
      style="${hexCellStyle(u.x,u.y)}--hp:${100*u.hp/u.troops}%" title="${name}" aria-label="${name}">
      <b>${troop(u)}</b><small>${u.hp}</small></div>`;
  }).join('');
  byId('forces').innerHTML=['青军','赤军'].map((name,side)=>{
    const group=alive.filter(u=>u.side===side);
    const total=group.reduce((sum,u)=>sum+u.hp,0);
    return `<span class="side-${side}">${name} ${group.length}队 · ${total}人</span>`;
  }).join('');
}

function prepare(message=notice) {
  battle=createPostBattle({roster,formation,field,reserveIds,mode:'full'});
  for(const button of byId('formations').children) button.setAttribute('aria-pressed',button.dataset.formation===formation);
  const unit=battle.units.find(u=>u.id===selected);
  byId('instruction').textContent=unit?`已选${troop(unit)}兵 ${unit.troops} 人 · ${cellLabel(formation,unit)}。点空格移位，点友军互换。`:message;
  byId('queue').innerHTML=battle.reserve.map(u=>`<strong>${troop(u)} ${u.troops}</strong>`).join('<span>→</span>');
  byId('prior').textContent=previous?'上一局 · '+previous.summary:'';
  drawBoard();
  drawMap();
}

function choose(cell) {
  const {x,y,unit}=cell.dataset;
  if(!selected || unit===selected) {
    selected=unit===selected?null:unit;
    prepare(unit?notice:'请先点选一支青军部队。');
  } else {
    const actor=roster.find(u=>u.id===selected);
    const other=roster.find(u=>u.id===unit);
    if(other) Object.assign(other,{x:actor.x,y:actor.y});
    Object.assign(actor,{x:Number(x),y:Number(y)});
    selected=null;
    prepare(`${troop(actor)}兵移至${position(actor)} · ${cellLabel(formation,actor)}${other?'。'+troop(other)+'兵 · '+cellLabel(formation,other):''}`);
  }
  byId('board').querySelector(`[data-x="${x}"][data-y="${y}"]`).focus({preventScroll:true});
}

function describeReserve(id) {
  const unit=roster.find(u=>u.id===id);
  const entry=battle.events.find(e=>e.kind==='entry'&&e.actor===id);
  const name=`${troop(unit)}兵 ${unit.troops}`;
  if(!entry) return `<p>${name} · ${battle.result===null?'待命':'未入场'}</p>`;
  return `<p><b>${name}</b> · ${seconds(entry.timeMs)}<br>${position(entry)} · ${postLabel(entry)}</p>`;
}

function describeAction(event) {
  const u=battle.units.find(v=>v.id===event.actor);
  const action=event.kind==='rout'?'溃退':event.kind==='intercept'?'拦住敌骑':event.flankBy?'夹击':'使出'+TROOPS[u.type].skill;
  return `<div><time>${seconds(event.timeMs)}</time> ${u.side?'赤':'青'}军${troop(u)}兵${action}</div>`;
}

function describeChoice(event,units) {
  const actor=units.get(event.actor), {kind,ally,target}=event.decision;
  const friend=ally?troop(units.get(ally))+'兵':'友军';
  const enemy=target?'赤'+troop(units.get(target)):'敌军';
  const verb={move:'迎向',hit:'攻击',impact:'突击',sweep:'横扫',brace:'拒马迎击',aim:'瞄准'}[event.kind];
  const advance=event.kind==='move';
  const actions={
    lane:verb+'本路'+enemy,
    near:verb+'近处'+enemy,
    join:advance?'赶去支援'+friend:'支援'+friend,
    relieve:advance?'赶去帮'+friend+'解围':'支援被围的'+friend,
    guardBow:ally===actor.id? (advance?'迎向逼近的'+enemy:'自保') : (advance?'赶去护弓':'护弓'),
    guardRear:'回援后方'+friend,
  };
  if(!actions[kind]||!verb) return '';
  const strike=advance||kind==='lane'||kind==='near'?'':'，'+verb+enemy;
  return `<div data-decision="${kind}"><time>${seconds(event.timeMs)}</time> <b data-post="${actor.post}">${postNames[actor.post]}${troop(actor)}</b> ${actions[kind]}${strike}</div>`;
}

// Read committed actions only. Consecutive steps toward the same threat
// are a single choice, but aiming or striking is a new, distinct event.
function drawChoices() {
  const units=new Map(battle.units.map(u=>[u.id,u]));
  const latestByActor=new Map(), latestByPost=new Map();
  for(const event of battle.events) {
    if(!event.decision) continue;
    const actor=units.get(event.actor);
    if(actor.side!==battle.player) continue;
    const last=latestByActor.get(actor.id);
    const {kind,target,ally}=event.decision;
    if(event.kind==='move' && last?.kind==='move' && last.decision.kind===kind &&
       last.decision.target===target && last.decision.ally===ally) continue;
    latestByActor.set(actor.id,event);
    latestByPost.set(actor.post,event);
  }
  const rows=[...latestByPost.values()].sort((a,b)=>a.timeMs-b.timeMs).map(e=>describeChoice(e,units)).join('');
  byId('choices').innerHTML=rows;
  byId('decisions').hidden=!rows;
}

function updateBattle() {
  drawMap();
  byId('clock').textContent=seconds(battle.timeMs);
  byId('entries').innerHTML=reserveIds.map(describeReserve).join('');
  drawChoices();
  const actions=battle.events.filter(e=>['rout','intercept','impact','brace','release','sweep'].includes(e.kind)||e.flankBy)
    .filter((e,i,events)=>!i || e.timeMs!==events[i-1].timeMs || e.actor!==events[i-1].actor || e.kind!==events[i-1].kind);
  byId('events').innerHTML=actions.slice(-5).map(describeAction).join('')||
    (battle.events.some(e=>e.amount>0)?'双方已接战':'双方接近中');
  if(battle.result===null) return;
  const result=resultText[battle.result]??'平局';
  byId('outcome').textContent=result;
  byId('start').textContent='回到布阵';
  const remaining=side=>battle.units.filter(u=>u.side===side).reduce((n,u)=>n+u.hp,0);
  const key=JSON.stringify(roster);
  byId('comparison').textContent=previous?`${key===previous.key?'同站位上一局':'上一局'} · ${previous.summary}`:'';
  previous={key,summary:`${formations[formation].name} · ${result} · 青${remaining(0)} / 赤${remaining(1)} 人在场`};
}

function setCombat(active) {
  byId('app').classList.toggle('combat',active);
  for(const id of ['preparation','posts','formations','reset','opponent']) byId(id).hidden=active;
  for(const id of ['record','running']) byId(id).hidden=!active;
  byId('start').textContent=active?'直达战报':'开战';
  byId('comparison').textContent=byId('outcome').textContent='';
  selected=null;
  if(!active) return prepare();
  byId('current').textContent=formations[formation].name;
  updateBattle();
  const current=battle;
  const start=performance.now();
  function frame(now) {
    if(battle!==current||battle.result!==null) return;
    const elapsed=(now-start)*3;
    if(elapsed>=battle.timeMs+SIMULATION_MS) {
      while(battle.timeMs+SIMULATION_MS<=elapsed&&battle.result===null) stepPostBattle(battle);
      updateBattle();
    }
    if(battle.result===null) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

byId('formations').innerHTML=Object.entries(formations).map(([key,{name}])=>
  `<button data-formation="${key}">${name}</button>`).join('');
byId('layout').innerHTML=Object.entries(TRIAL_LAYOUTS.tutorial).map(([key,{label}])=>
  `<option value="${key}">${label}</option>`).join('');
for(let y=0;y<HEX_GRID.rows;y++) for(let x=0;x<HEX_GRID.cols;x++) {
  byId('terrain').insertAdjacentHTML('beforeend',`<i style="${hexCellStyle(x,y)}" class="${trialGround(field,x,y)}"></i>`);
}

byId('start').onclick=()=>{
  if(byId('record').hidden) return setCombat(true);
  if(battle.result!==null) return setCombat(false);
  while(battle.result===null) stepPostBattle(battle);
  updateBattle();
};
byId('board').onclick=e=>{
  const cell=e.target.closest('.cell');
  if(cell) choose(cell);
};
byId('formations').onclick=e=>{
  if(!e.target.dataset.formation) return;
  formation=e.target.dataset.formation;
  prepare();
};
byId('reset').onclick=()=>{
  selected=null;
  roster=initialRoster();
  prepare();
};
byId('layout').onchange=()=>{
  const opponent=initialRoster().filter(u=>u.side===1);
  roster=roster.map(u=>u.side===1?opponent.find(v=>v.id===u.id):u);
  prepare();
};
byId('role-list').append(byId('roles').querySelector('dl').cloneNode(true));
byId('stats').textContent=`攻击以 100 为基准，只影响普攻。基础战意 ${postStats.initial}，普攻打出伤害或受伤后存活，每次增加 ${postStats.gain}。战意达到 ${postStats.threshold}，满足战法条件且冷却结束后自动施放。`;
byId('rules').onclick=()=>document.querySelector('dialog').showModal();
roster=initialRoster();
prepare();
