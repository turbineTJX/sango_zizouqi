import {HEX_GRID, hexCenter, hexDistance} from './hex-grid.mjs';
import {advanceTrial, canEnterTrialCell, deployTrialUnit, DEPLOY_DEPTH, isGuardPost, trialGround, trialMoveSpeed, trialMarchFactor, TRIAL_MARCH_BASE, TRIAL_MARCH_DELAY, TRIAL_ARMIES, TRIAL_FIELDS, TRIAL_OPPONENTS, TRIAL_LAYOUTS, TRIAL_STRENGTHS, TROOPS, ATTACK_MS, VOLLEY_MS, SKILL_MS, SIMULATION_MS} from './formation-trial.mjs';
import {MUSTER_MIN,MUSTER_LIMIT,MUSTER_BUDGET,MUSTER_SCALE,trialMuster,createMusterBattle,
  assignMusterTroops,changeMusterType,splitMusterUnit,removeMusterUnit,addMusterUnit,musterReserve} from './trial-muster.mjs';
import {trialScreen,trialAttackRange,trialWingPost,trialAttackFactor} from './formation-trial.mjs';
import {TERRAIN_NAMES} from './data/design/battle-terrain.mjs';
import {battleEnvironmentArtwork, ENVIRONMENT_WIDTH, ENVIRONMENT_HEIGHT} from './battle-environment-art.mjs';

const doctrine = {
  halberd:'沿部署时的横排推进，优先接本路敌军。本路无路可达才向邻路找。贴身有两队以上敌军时，横扫身边各队。',
  spear:'与弓兵相邻、同深度或更靠后时随弓护卫，其余位置向近敌推进。守枪空闲时可拦一骑，以拒马刺击，并使这队骑兵下一次普攻落空。',
  cavalry:'最外两路的骑兵沿翼侧推进，越过敌前列后内切射手。遇敌封路就地接战，山壁或河水封翼时改走可达通路。中路骑兵迎向近敌。相隔两格且直线畅通时可突击，途中遇守枪会被截停。',
  archer:`前方两格内有己方近战部队掩护，可射三格。目标身边还有敌军时瞄准齐射，${VOLLEY_MS/1000} 秒后射击原位置和邻格。失去掩护只能普射两格，被贴身只能打身边的敌军，两种情况都会打断瞄准。`,
};
const roleName = {front:'前列接敌', wing:'翼侧迂回', archer:'跟进射击', guard:'随弓护卫'};
const questions = {
  tutorial:'枪留在弓旁，弓兵能多射几轮？',
  bows:'敌军没有骑兵，枪兵还要留在后方吗？',
  riders:'一队枪能接连截住两队骑兵吗？',
  column:'少一队，能不能先在一处以多打少？',
  pikes:'敌军铺开两翼，中路能挡住几轮齐射？',
};
const nextOpponent = {tutorial:'bows',bows:'riders',riders:'tutorial'};
const unitById = (b,id) => b.units.find(v => v.id === id);
const seconds = ms => Number((ms/1000).toFixed(2))+' 秒';

// Use the same identifiers across both frames, even when the riders split up.
function emblem(b,u,full = false) {
  const label = TROOPS[u.type].label + (full ? '兵' : '');
  const peers = b.units.filter(v => v.side === u.side && v.type === u.type);
  if (peers.length === 1) return label;
  return label + '甲乙丙丁戊己庚辛'[peers.indexOf(u)];
}
const name = (b,u,full) => (u.side ? '赤' : '青') + emblem(b,u,full);

function observations(b) {
  const incoming = b.events.filter(e => e.amount && unitById(b,e.target)?.type === 'archer' &&
    unitById(b,e.target).side === 0 && unitById(b,e.actor).type === 'cavalry');
  const ownIds = type => new Set(b.units.filter(u => !u.side && u.type === type).map(u => u.id));
  const line = ownIds('halberd'), bows = ownIds('archer'), spears = ownIds('spear');
  const shots = new Set(b.events.filter(e => e.amount > 0 && bows.has(e.actor)).map(e => e.actor+'-'+e.timeMs));
  const firstTime = predicate => {
    const event = b.events.find(e => e.amount > 0 && predicate(e));
    return event ? seconds(event.timeMs) : '—';
  };
  return [
    ['守枪截骑', b.events.filter(e => e.kind === 'intercept' && unitById(b,e.actor).side === 0).length+' 次'],
    ['青弓受骑击', incoming.length+' 次'],
    ['青骑击中敌弓', b.events.filter(e => e.amount && unitById(b,e.actor).type === 'cavalry' &&
      unitById(b,e.actor).side === 0 && unitById(b,e.target)?.type === 'archer').length+' 次'],
    ['青戟首次交锋', firstTime(e => line.has(e.actor) || line.has(e.target))],
    ['青弓首次命中', firstTime(e => bows.has(e.actor))],
    ['青弓命中轮数', shots.size+' 轮'],
    ['青枪首次命中', firstTime(e => spears.has(e.actor))],
    ['青军夹击', b.events.filter(e=>e.flankBy && !unitById(b,e.actor).side).length+' 次'],
  ];
}

function eventText(b,e) {
  const u = unitById(b,e.actor), v = unitById(b,e.target);
  const actor = name(b,u), target = v && name(b,v);
  if (e.flankBy) return name(b,unitById(b,e.flankBy))+'牵制'+target+'，'+actor+'夹击，杀伤'+e.amount+'人';
  switch (e.kind) {
    case 'intercept': return actor+'截住'+target;
    case 'brace': return actor+'使出拒马';
    case 'sweep': return actor+'横扫身边敌军';
    case 'charge': return actor+'向'+target+'突击';
    case 'miss': return actor+'受拒马影响，普攻落空';
    case 'aim': return actor+'瞄准'+target+'所在格，准备齐射';
    case 'interrupt': return actor+(e.reason==='contact'?'被贴身':'失去掩护')+'，齐射中断';
    case 'release': return actor+'向先前标记的区域齐射';
    case 'rout': return actor+'退场';
    case 'hit':
      if (u.type === 'cavalry' && v.type === 'archer') return actor+'贴身击中'+target;
      if (u.type === 'archer') return actor+'射中'+target;
      return '';
    default: return '';
  }
}

function keyEvents(b) {
  const seen = new Set(), events = [], damage = new Map();
  for (const e of b.events) {
    // Count all allocated losses, including secondary hits omitted from the menu.
    if (e.amount > 0) {
      if (!damage.has(e.target)) damage.set(e.target,new Map());
      const sources = damage.get(e.target);
      const total = (sources.get(e.actor)?.total || 0) + e.amount;
      sources.set(e.actor,{id:e.actor,total,last:e.timeMs});
    }
    if (e.kind === 'rout') {
      const sources = [...damage.get(e.actor).values()].sort((a,c)=>c.total-a.total);
      events.push({...e,text:eventText(b,e),sources});
    } else if (e.flankBy || e.kind === 'intercept' || e.kind==='interrupt') {
      events.push({...e,text:eventText(b,e)});
    } else if (e.amount > 0) {
      const u = unitById(b,e.actor), v = unitById(b,e.target);
      // Keep first contact per pair for cavalry, including a change of target.
      const key = u.type === 'cavalry' ? u.id+'-'+v.id : u.id;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({...e,text:name(b,u)+'击中'+name(b,v)});
    }
  }
  return events;
}

// A replay can be earlier than the recorded battle. Discover the first loss
// from the visible prefix before looking up the corresponding replay buttons.
function routReport(b,moments,event) {
  const first = b.events.find(e=>e.kind === 'rout');
  if (!first || (event && event.kind !== 'rout')) return '';
  const time = event?.timeMs ?? first.timeMs;
  const group = moments.filter(e=>e.kind === 'rout' && e.timeMs === time);
  const shown = event || group[0];
  const title = first.timeMs === time ? (group.length > 1 ? '首批退场' : '首队退场') : '退场';
  const choices = group.map(e=>`<button type="button" data-trial="moment" data-index="${moments.indexOf(e)}" data-rout="${e.actor}" aria-pressed="${shown === e}">回看${name(b,unitById(b,e.actor))}</button>`);
  const losses = shown.sources.map(s=>`<span data-source="${s.id}">${name(b,unitById(b,s.id))} <b>${s.total}</b> 人</span>`);
  return `<div class="trial-rout" data-trial-rout><div>${title}　${seconds(time)}${choices.join('')}</div><div>累计杀伤${losses.join('')}</div></div>`;
}

// View-only history. Record simulation time, independent of browser frame rate.
// The engine's event log is append-only. Keep an end index instead of copying it.
function remember(frames,b) {
  frames.set(b.timeMs,{...b,units:b.units.map(u=>({...u})),events:undefined,eventCount:b.events.length});
}
function atTime(record,time) {
  const frame = record.frames.get(time);
  return {...frame,events:record.battle.events.slice(0,frame.eventCount)};
}

function cellsMarkup() {
  let html = '';
  for (let y=0; y<HEX_GRID.rows; y++) for (let x=0; x<HEX_GRID.cols; x++) {
    const p = hexCenter(x,y);
    html += `<button type="button" class="trial-cell" data-x="${x}" data-y="${y}" style="--cx:${100*p.x}%;--cy:${100*p.y}%"></button>`;
  }
  return html;
}

export function createFormationTrialView(blocked = () => false, battlefieldArt = () => ({})) {
  let roster, battle, selected, phase, previous, timer, host, nodes, opponent, army, field, deployments;
  let clockAt, current, review, layout, strength, showStrength, placing;
  const syncClock = () => { clockAt = Math.floor(performance.now()); };
  const newBattle = () => createMusterBattle(roster,field);
  const stop = () => { clearInterval(timer); timer = null; };
  function reset() {
    stop();
    opponent = 'tutorial';
    layout = 'standard';
    strength = 'even';
    showStrength = false;
    army = 'line';
    field = 'open';
    deployments = new Map();
    roster = trialMuster(opponent,army);
    previous = null;
    prepare();
  }
  function prepare() {
    current = review = placing = null;
    if (nodes) nodes.record = null;
    battle = newBattle();
    selected = riderDrill() ? '0-4' : (drillSpear() ?? roster.find(v=>!v.side)).id;
    phase = 'setup';
  }
  reset();

  function drillSpear() {
    const guards=roster.filter(v=>!v.side && v.type==='spear');
    return guards.find(v=>v.id==='0-3') ?? guards[0];
  }
  const riderPosts = [
    {label:'下翼绕后',x:3,y:6},
    {label:'弓前接应',x:2,y:2},
    {label:'中路强攻',x:3,y:5},
  ];
  function riderDrill() {
    return field === 'open' && opponent === 'riders' && army === 'line' &&
      roster.some(v => v.id === '0-2' && v.x === 1 && v.y === 2);
  }
  function choices(options) {
    return Object.entries(options).map(([key,v]) => `<option value="${key}">${v.label}</option>`).join('');
  }
  function selector(id,label,options) {
    return `<label>${label} <select data-trial-${id} aria-label="${label}">${choices(options)}</select></label>`;
  }
  function markup() {
    return `<main class="formation-trial"><header class="trial-heading"><div><h1>四兵种布阵试玩</h1><div class="trial-matchup">${selector('field','地形',TRIAL_FIELDS)}${selector('army','青军阵容',TRIAL_ARMIES)}${selector('opponent','赤军阵容',TRIAL_OPPONENTS)}
        <div class="trial-red-plan">${selector('layout','赤军布阵',TRIAL_LAYOUTS[opponent])}${selector('strength','赤军配兵',TRIAL_STRENGTHS)}</div>
      </div></div><button type="button" class="button secondary" data-action="lobby">返回首页</button></header>
      <div class="trial-layout"><section aria-label="布阵棋盘"><div class="trial-legend"><span><i class="trial-own"></i>青军 <span data-trial-own></span></span><span><i class="trial-foe"></i>赤军 <span data-trial-foe></span></span><button type="button" data-trial="numbers">看兵力</button><b data-trial-status></b></div>
      <div class="trial-board" aria-label="六角棋盘"><svg class="trial-land" aria-hidden="true" viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}"></svg>${cellsMarkup()}</div>
      <div class="trial-controls"><button class="button primary" data-trial="play"></button><button class="button secondary" data-trial="step">推进 0.5 秒</button><button class="button secondary" data-trial="retry">同局重试</button><button class="button secondary" data-trial="default">恢复初阵</button><button class="button secondary" data-trial="next"></button></div>
      <div class="trial-posts"><span data-trial-question></span><div>
      <button data-trial="guard">枪兵护弓</button><button data-trial="advance">枪兵前置</button></div>
      <div data-trial-riders>青骑${riderPosts.map(({label},i)=>`<button data-trial="rider" data-post="${i}">${label}</button>`).join('')}</div></div>
      <div class="trial-review" data-trial-review hidden>
        <select data-trial-moment aria-label="回看交锋"></select>
        <button class="button secondary" data-trial="compare"></button>
        <button class="button secondary" data-trial="return">返回战况</button>
        <input type="range" min="0" step="${SIMULATION_MS}" data-trial-time aria-label="回看时刻">
      </div>
      </section><aside><section><header class="trial-unit" data-trial-unit><h2 data-trial-name></h2><span data-trial-activity></span></header>
      <dl class="trial-stats" data-trial-stats><div><dt>兵力</dt><dd data-trial-troops></dd></div><div><dt>地形</dt><dd data-trial-terrain></dd></div><div><dt>移速</dt><dd data-trial-speed></dd></div><div><dt>射程</dt><dd data-trial-range></dd></div></dl>
      <form class="trial-allocation" data-trial-allocation>
        <div class="trial-capacity"><b data-trial-size></b><span data-trial-reserve></span></div>
        ${selector('kind','本队兵种',TROOPS)}
        <label>本队出战人数 <input name="count" type="number" inputmode="numeric" min="${MUSTER_MIN}" step="1" required></label><button class="button secondary" type="submit">确认配兵</button>
        <output data-trial-march></output>
        <div class="trial-edit"><button type="button" data-trial="split">平分本队</button><button type="button" data-trial="add">新编一队</button><button type="button" data-trial="remove">撤下</button></div>
        <small data-trial-hint role="status"></small>
      </form></section>
      <section><h2>接战观察</h2><div data-trial-change></div><div data-trial-observations></div><ol class="trial-log" data-trial-log></ol></section></aside></div>
      <details class="trial-rules"><summary>行动规则</summary><p data-trial-ground></p><p>两军同时行动。移速决定走一格所需时间，每队按自己的攻击间隔出手。普攻间隔 ${ATTACK_MS/1000} 秒，战法开场可用，冷却 ${SKILL_MS/1000} 秒。同时命中的攻击一并扣兵。争同一空格时，移动进度较多者进入，同进度优先让直行部队通过。普通受击时保持目标。</p>
      <p><b>首发</b>　先看赤军阵容和兵力。青军共有 ${MUSTER_BUDGET} 人，可派 1 至 ${MUSTER_LIMIT} 队，每队至少 ${MUSTER_MIN} 人。选中己方部队可改兵种、调人数，点空格可换位。平分本队后点空格分出一半兵力。撤下的兵回到待分，可补入另一队，也可在空格新编同兵种部队后换兵种。待分兵力不参战。</p>
      <p><b>赤军</b>　切换布阵只换站位。均分时每队 ${TRIAL_STRENGTHS.even.perUnit*MUSTER_SCALE} 人，集中时从其余各队抽 ${30*MUSTER_SCALE} 人分给两支主力。增兵时每队 ${TRIAL_STRENGTHS.reinforced.perUnit*MUSTER_SCALE} 人。点“看兵力”可逐队核对。</p>
      <p><b>配兵</b>　以 ${TRIAL_MARCH_BASE*MUSTER_SCALE} 人为满额。人数不足时，普攻和战法按出阵人数折算，平分一支满额队，两队各打出一半威力。超过满额只增加耐久，每多 ${TRIAL_MARCH_BASE*MUSTER_SCALE} 人，走一格的用时增加 ${TRIAL_MARCH_DELAY*100}%。战中减员不提速，每次对每个目标的杀伤不超过出手时的余兵。</p>
      <p><b>夹击</b>　两队近战互相接战时，另一队近战从另一面贴身攻击同一目标，且与友军不相邻，侧袭队的普攻和突击威力提高一半。</p>
      ${Object.entries(doctrine).map(([type,rule]) => `<p><b>${TROOPS[type].label}兵</b>　${rule}</p>`).join('')}</details></main>`;
  }

  // The trial owns its cells, clock and targets. Only pass visible positions
  // and identities to the same renderer as a campaign battle.
  function drawModels() {
    nodes.frame = 0;
    const {board,models,pieces} = nodes;
    if (!models || models.failed || board.clientHeight > board.clientWidth) return;
    const points = new Map();
    let moving = false;
    for (const [id,piece] of pieces) {
      // Follow the existing CSS motion, including reduced motion and retries.
      points.set(id,{x:piece.offsetLeft/board.clientWidth,y:piece.offsetTop/board.clientHeight+.017});
      if (piece.getAnimations().length) moving = true;
    }
    models.draw(battle.timeMs/1000,{clock:battle.timeMs,actions:[],position:u=>points.get(u.id)});
    for (const [id,piece] of pieces) piece.classList.toggle('has-model',models.hasUnit(id));
    if (moving) requestDraw();
  }
  function requestDraw() {
    if (nodes && !nodes.frame) nodes.frame = requestAnimationFrame(drawModels);
  }
  function updateModels() {
    if (!nodes.models || nodes.models.failed) return;
    const units = battle.units.filter(u=>u.hp>0).map(({id,type,x,y,side,target})=>{
      const enemy=unitById(battle,target);
      return {id,type,x,y,side,target:enemy?.hp>0?hexCenter(enemy.x,enemy.y):null};
    });
    const key = JSON.stringify(units);
    if (nodes.modelKey===key) return;
    nodes.modelKey=key;
    nodes.models.update({units});
    requestDraw();
  }
  async function mountModels(view) {
    try {
      const {ModelLayer} = await import('./art-models.mjs');
      if (nodes !== view) return;
      view.models = new ModelLayer(view.board,{models:{}});
      view.models.onChange = requestDraw;
      updateModels();
    } catch {
      view.board.dataset.modelStatus='fallback';
    }
  }

  function showMoment(timeMs,old = false,event = null) {
    const record = old ? previous : current;
    if (!record?.frames.has(timeMs)) return;
    const index = event ? nodes.moments.indexOf(event) : -1;
    review = {old,event,index};
    battle = atTime(record,timeMs);
    if (event) selected = event.actor;
    paint();
  }
  function compareMoment() {
    const original = review;
    showMoment(battle.timeMs,!review?.old);
    if (original?.index >= 0) review.back = original.index;
    else if (original?.back >= 0) jumpTo(original.back);
  }
  function closeReview() {
    if (!review) return;
    review = null;
    battle = current.battle;
  }
  function paintReview() {
    const enabled = phase === 'paused' || phase === 'finished';
    nodes.review.hidden = !enabled;
    if (!enabled) return;
    const record = review?.old ? previous : current;
    const other = review?.old ? current : previous;
    if (nodes.record !== record || nodes.eventCount !== record.battle.events.length) {
      nodes.record = record;
      nodes.eventCount = record.battle.events.length;
      nodes.moments = keyEvents(record.battle);
      nodes.moment.innerHTML = '<option value="">回看交锋</option><option value="start">开战布阵</option>'+
        nodes.moments.map((e,i)=>`<option value="${i}">${seconds(e.timeMs)}　${e.text}</option>`).join('');
    }
    nodes.moment.value = review?.event ? String(review.index) : review && !battle.timeMs ? 'start' : '';
    nodes.compare.hidden = !other;
    nodes.compare.disabled = !other?.frames.has(battle.timeMs);
    nodes.compare.textContent = review?.old ? '本次同刻' : '上次同刻';
    nodes.return.hidden = !review;
    nodes.time.max = record.battle.timeMs;
    nodes.time.value = battle.timeMs;
    nodes.time.setAttribute('aria-valuetext',seconds(battle.timeMs));
  }
  function previewMarch() {
    const input = nodes.allocation.elements.count;
    const unit = unitById(battle,selected);
    const troops = input.validity.valid ? input.valueAsNumber : unit.troops;
    const extra = Number(((trialMarchFactor(troops/MUSTER_SCALE)-1)*100).toFixed(2));
    const speed = Number(trialMoveSpeed(battle,{...unit,troops}).toFixed(3));
    nodes.march.textContent = troops !== unit.troops ? '调兵后移速 '+speed+' 格/秒' : '';
    if (troops<TRIAL_MARCH_BASE*MUSTER_SCALE)
      nodes.march.textContent += (nodes.march.textContent?'，':'')+'出阵威力 '+Math.round(trialAttackFactor(troops,MUSTER_SCALE)*100)+'%';
    if (extra) nodes.march.textContent += (nodes.march.textContent ? '，' : '')+'每格用时增加 '+extra+'%';
  }
  function paintObservations() {
    const stamp = review ? battle.timeMs : previous?.battle.timeMs;
    const other = review && previous && previous.frames.has(stamp) && current.frames.has(stamp);
    const now = review?.old && other ? atTime(current,stamp) : battle;
    const old = review ? (other ? atTime(previous,stamp) : null) : previous?.battle;
    const values = observations(now);
    const comparison = old && observations(old);
    const title = review?.old && !other ? '上次' : '本次';
    const report = phase === 'finished' || phase === 'paused' ? routReport(battle,nodes.moments,review?.event) : '';
    nodes.observations.innerHTML = report+'<table><thead><tr><th>行动</th><th>'+title+'</th>'+(comparison ? '<th>上次</th>' : '')+'</tr></thead><tbody>'+
      values.map(([label,value],i) => `<tr><th>${label}</th><td>${value}</td>${comparison ? '<td>'+comparison[i][1]+'</td>' : ''}</tr>`).join('')+'</tbody></table>'+
      (comparison ? `<small>${review ? '同刻对照' : '上次观察至'} ${seconds(stamp)}</small>` : '');
    nodes.observations.dataset.active = review?.old ? 'old' : 'now';
    let change = '';
    if (previous) {
      const moved = [], staffed = [];
      const oldCount=previous.battle.units.filter(u=>!u.side).length;
      const count=roster.filter(u=>!u.side).length;
      let changed=count!==oldCount;
      for (const u of roster.filter(v=>!v.side)) {
        const oldUnit = unitById(previous.battle,u.id);
        if (!oldUnit || oldUnit.type!==u.type) { changed=true; continue; }
        if (oldUnit.home.x !== u.x || oldUnit.home.y !== u.y) moved.push(u);
        if (oldUnit.troops !== u.troops) staffed.push(u);
      }
      if (changed) change=count===oldCount?'青军改编':'青军从 '+oldCount+' 队改为 '+count+' 队';
      else if (moved.length === 1) {
        const u = moved[0], start = unitById(previous.battle,u.id).home;
        const from = start.y !== u.y ? '第'+(start.y+1)+'路' : '第'+(start.x+1)+'列';
        const to = start.y !== u.y ? '第'+(u.y+1)+'路' : '第'+(u.x+1)+'列';
        change = name(battle,unitById(battle,u.id))+'从'+from+'换到'+to;
      } else if (moved.length) change = moved.length+' 队换位';
      if (staffed.length) change += (change ? '，' : '')+staffed.length+' 队调兵';
    }
    const changes = [change];
    if (previous && previous.layout !== layout) {
      const options = TRIAL_LAYOUTS[opponent];
      changes.push('赤军从'+options[previous.layout].label+'改为'+options[layout].label);
    }
    if (previous && previous.strength !== strength) {
      changes.push('赤军配兵从'+TRIAL_STRENGTHS[previous.strength].label+'改为'+TRIAL_STRENGTHS[strength].label);
    }
    nodes.change.textContent = changes.filter(Boolean).join('，');
    if (phase === 'finished' && !review) {
      const featured = nodes.moments.filter(e=>{
        const u = unitById(battle,e.actor);
        if (e.flankBy || e.kind === 'intercept' || e.kind==='interrupt') return true;
        if (e.kind === 'rout') return u.side ? u.type !== 'archer' : u.type === 'archer';
        return !u.side && (u.type === 'cavalry' || (u.type === 'spear' && e.kind !== 'brace'));
      });
      nodes.log.innerHTML = featured.map(e=>`<li><button data-trial="moment" data-index="${nodes.moments.indexOf(e)}"><span>${seconds(e.timeMs)}</span>${e.text}</button></li>`).join('');
      return;
    }
    const logs = [], seen = new Set();
    if (review?.event) logs.push(`<li><span>${seconds(battle.timeMs)}</span>${review.event.text}</li>`);
    for (let i=battle.events.length-1; i>=0 && logs.length<4; i--) {
      const e = battle.events[i], msg = eventText(battle,e);
      const key = e.timeMs+'-'+msg;
      if (review?.event && review.event.timeMs === e.timeMs && review.event.text === msg) continue;
      if (msg && !seen.has(key)) { logs.push(`<li><span>${seconds(e.timeMs)}</span>${msg}</li>`); seen.add(key); }
    }
    nodes.log.innerHTML = logs.join('');
  }

  function paintNumbers() {
    nodes.numbers.textContent = showStrength ? '看兵种' : '看兵力';
    nodes.numbers.setAttribute('aria-pressed',String(showStrength));
    nodes.board.classList.toggle('trial-counts',showStrength);
    for (const [id,piece] of nodes.pieces) {
      const u = unitById(battle,id);
      const tag = showStrength ? String(u.hp) : emblem(battle,u);
      piece.firstChild.data = tag;
      piece.classList.toggle('pair',tag.length>1);
      piece.classList.toggle('edge',!u.x || u.x === HEX_GRID.cols-1 || !u.y);
    }
  }
  function paint() {
    const setup = phase === 'setup';
    const unit = unitById(battle,selected) ?? battle.units.find(u=>!u.side && u.hp) ?? battle.units[0];
    selected=unit.id;
    if (nodes.fieldArt!==field) {
      const tiles=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>trialGround(field,x,y)));
      nodes.board.querySelector('.trial-land').innerHTML=battleEnvironmentArtwork({tiles,roads:[]},{prefix:'trial',art:battlefieldArt()});
      nodes.fieldArt=field;
    }
    for (const [side,node] of [[0,nodes.own],[1,nodes.foe]]) {
      node.textContent = battle.units.filter(v => v.side === side).reduce((n,v) => n+v.hp,0)+' 人';
    }
    const red = review?.old ? previous : {layout,strength,army};
    if ((army==='custom' || deployments.has('custom') || red.army==='custom') && !nodes.army.querySelector('[value=custom]')) {
      nodes.army.add(new Option('自定','custom'));
    }
    if (nodes.layout.dataset.forOpponent !== opponent) {
      nodes.layout.innerHTML = choices(TRIAL_LAYOUTS[opponent]);
      nodes.layout.dataset.forOpponent = opponent;
    }
    for (const [control,id] of [[nodes.opponent,opponent],[nodes.army,red.army],[nodes.field,field],
        [nodes.layout,red.layout],[nodes.strength,red.strength]]) {
      control.value = id;
      control.disabled = !setup;
    }
    nodes.ground.textContent = TRIAL_FIELDS[field].hint;
    const units = new Map(battle.units.filter(u => u.hp > 0).map(u => [u.y*HEX_GRID.cols+u.x,u]));
    const aims = battle.units.filter(u => u.hp > 0 && u.volley);
    const event = review?.event;
    const focus = new Set();
    if (event) {
      focus.add(event.actor);
      if (event.target) focus.add(event.target);
      if (event.flankBy) focus.add(event.flankBy);
      // Earlier attackers may now be elsewhere, or have already left the field.
      for (const source of event.sources || []) if (source.last === event.timeMs) focus.add(source.id);
    }
    const departed = battle.units.filter(v=>!v.hp && focus.has(v.id));
    const bows = setup && !unit.side && unit.type === 'spear' ? battle.units.filter(v=>!v.side && v.type==='archer') : [];
    const screen=trialScreen(battle,unit),range=trialAttackRange(battle,unit);
    nodes.board.classList.toggle('playing',phase === 'playing');
    for (const [id,piece] of nodes.pieces) {
      if (!unitById(battle,id)?.hp) { piece.remove(); nodes.pieces.delete(id); }
    }
    for (const btn of nodes.cells) {
      const x = Number(btn.dataset.x), y = Number(btn.dataset.y), u = units.get(y*HEX_GRID.cols+x);
      const ground = trialGround(field,x,y);
      btn.dataset.ground = ground;
      const ownCell = setup && x < DEPLOY_DEPTH && canEnterTrialCell(field,x,y);
      let post = '';
      if (ownCell && !u && !unit.side) {
        if (bows.some(bow => isGuardPost({x,y},bow,0))) post = '护';
        if (unit.type === 'cavalry') {
          if (trialWingPost({y})) post = '翼';
        }
        if (unit.type==='archer' && trialScreen(battle,{...unit,x,y})) post='掩';
      }
      btn.classList.toggle('deployable',ownCell);
      btn.classList.toggle('post',Boolean(post));
      const lost = !u && departed.find(v=>v.x===x && v.y===y);
      btn.classList.toggle('contact',Boolean(lost || (u && focus.has(u.id))));
      btn.classList.toggle('departed',Boolean(lost));
      btn.classList.toggle('marked',aims.some(v => hexDistance(v.volley,{x,y}) <= 1));
      btn.classList.toggle('selected',Boolean(u && u.id === selected));
      btn.classList.toggle('partner',Boolean(u && (screen===u || (unit.role === 'guard' && unit.partner === u.id && unit.hp > 0))));
      btn.disabled = !(u || (ownCell && unit.side === 0));
      btn.setAttribute('aria-label',`${x+1}列${y+1}路 ${TERRAIN_NAMES[ground]} ${u ? name(battle,u,true)+' '+roleName[u.role]+' '+u.hp+'人' : post === '护' ? roleName.guard : post === '翼' ? roleName.wing : post==='掩'?'前排掩护':'空格'}`);
      if (u) {
        btn.dataset.unit = u.id;
        btn.textContent = '';
        let piece = nodes.pieces.get(u.id);
        if (!piece) {
          piece = document.createElement('span');
          piece.className = 'trial-piece '+(u.side ? 'foe' : 'own');
          piece.setAttribute('aria-hidden','true');
          piece.append(document.createTextNode(''),document.createElement('i'));
          nodes.board.append(piece);
          nodes.pieces.set(u.id,piece);
        }
        piece.classList.toggle('in-contact',focus.has(u.id));
        piece.classList.toggle('pinning',event?.flankBy === u.id);
        piece.style.setProperty('--cx',btn.style.getPropertyValue('--cx'));
        piece.style.setProperty('--cy',btn.style.getPropertyValue('--cy'));
        piece.lastChild.style.width = u.hp/u.troops*100+'%';
      } else if (lost) {
        delete btn.dataset.unit;
        btn.textContent = '退';
        btn.setAttribute('aria-label',`${x+1}列${y+1}路 ${name(battle,lost,true)}退场`);
      } else { delete btn.dataset.unit; btn.textContent = post || (ground === 'land' ? '' : TERRAIN_NAMES[ground][0]); }
    }
    paintNumbers();
    updateModels();
    nodes.status.textContent = setup ? (placing?'请选择空格':'布阵中') : review ? (review.old ? '上次回看 ' : '本次回看 ')+seconds(battle.timeMs) : seconds(battle.timeMs)+' · '+
      (phase === 'finished' ? (battle.result === 'draw' ? '平局' : battle.result === 0 ? '青军胜' : '赤军胜') :
        phase === 'paused' ? '暂停' : '交战中');
    const target = unitById(battle,unit.target);
    let activity = roleName[unit.role];
    if (!unit.hp) activity = '已退场';
    else if (unit.volley) activity = '准备齐射';
    else if (unit.type==='archer') activity=range===1?'被贴身':screen?name(battle,screen)+'掩护':'无掩护';
    else if (target?.hp > 0) activity = (unit.intercepted === target.id && unit.role === 'guard' ? '拦住' : '接战')+name(battle,target);
    else if (unit.role === 'wing' && unit.breached) activity = '向内切入';
    else if (unit.wingClosed) activity = '转向通路';
    nodes.name.textContent = name(battle,unit,true);
    nodes.activity.textContent = activity;
    const stats = TROOPS[unit.type];
    const ground = trialGround(field,unit.x,unit.y);
    nodes.troops.textContent = unit.hp+'/'+unit.troops;
    nodes.terrain.textContent = TERRAIN_NAMES[ground];
    nodes.speed.textContent = Number(trialMoveSpeed(battle,unit).toFixed(3))+' 格/秒';
    nodes.range.textContent = range+' 格';
    const form = nodes.allocation;
    form.hidden = !setup || unit.side !== 0;
    if (!form.hidden) {
      const reserve = musterReserve(roster);
      const count = roster.filter(v=>!v.side).length;
      nodes.size.textContent = '首发 '+count+' / '+MUSTER_LIMIT+' 队';
      nodes.kind.value = unit.type;
      nodes.split.disabled=count>=MUSTER_LIMIT || unit.troops<2*MUSTER_MIN;
      nodes.add.disabled=count>=MUSTER_LIMIT || reserve<MUSTER_MIN;
      nodes.remove.disabled=count<=1;
      for(const action of ['add','split']) nodes[action].setAttribute('aria-pressed',String(placing===action));
      const limit=count>=MUSTER_LIMIT?'已满 '+MUSTER_LIMIT+' 队':'每队至少 '+MUSTER_MIN+' 人';
      nodes.hint.textContent=placing ? '点空格部署 '+(placing==='split'?Math.floor(unit.troops/2):MUSTER_MIN)+' 名'+stats.label+'兵，再点按钮取消' :
        limit+(count<MUSTER_LIMIT && unit.troops<2*MUSTER_MIN?' · 满 '+(MUSTER_MIN*2)+' 人可平分':'');
      form.elements.count.max = String(unit.troops+reserve);
      form.elements.count.value = String(unit.troops);
      nodes.reserve.textContent = `待分 ${reserve} 人`;
      previewMarch();
    }
    nodes.play.textContent = setup ? '开始交战' : phase === 'playing' ? '暂停' : phase === 'finished' ? '交战结束' : '继续';
    nodes.play.hidden = Boolean(review) || phase === 'finished';
    nodes.step.hidden = setup || nodes.play.hidden;
    nodes.play.disabled = phase === 'finished' || Boolean(review) || Boolean(placing);
    nodes.step.disabled = phase !== 'paused' || Boolean(review);
    nodes.retry.hidden = setup;
    nodes.default.hidden = !setup;
    nodes.posts.hidden = !setup;
    nodes.next.hidden = phase !== 'finished' || Boolean(review) || !nextOpponent[opponent];
    if (!nodes.next.hidden) nodes.next.textContent = '改战'+TRIAL_OPPONENTS[nextOpponent[opponent]].label;
    if (setup) {
      const leavingBow = opponent === 'riders' && layout === 'standard' &&
        !battle.units.some(v=>!v.side && v.role === 'guard');
      nodes.question.textContent = army==='custom'?'':leavingBow ? '枪兵在前列，调回弓旁能拦住几骑？' :
        TRIAL_LAYOUTS[opponent][layout].question ?? questions[opponent];
      nodes.riders.hidden = !riderDrill();
      if (!nodes.riders.hidden) {
        for (const choice of nodes.riders.querySelectorAll('button')) {
          const {x,y} = riderPosts[choice.dataset.post];
          const occupant = units.get(y*HEX_GRID.cols+x);
          choice.disabled = Boolean(occupant && occupant.id !== '0-4');
          choice.setAttribute('aria-pressed',String(occupant?.id === '0-4'));
        }
      }
      const spear = drillSpear();
      const drill=Boolean(spear && roster.some(v=>!v.side && v.type==='archer'));
      nodes.advance.parentElement.hidden=!drill;
      nodes.advance.disabled = !drill || !spearPost(false) || (spear.x === DEPLOY_DEPTH-1 && unitById(battle,spear.id).role === 'front');
      nodes.guard.disabled = !drill || !spearPost(true) || unitById(battle,spear.id).role === 'guard';
      nodes.default.textContent=army==='custom'?'恢复五队':'恢复初阵';
    }
    paintReview();
    paintObservations();
  }

  function spearPost(guard) {
    const bows = roster.filter(v => !v.side && v.type === 'archer');
    const bow = bows.find(v=>v.id==='0-2') ?? bows[0];
    if (!bow) return;
    const options = nodes.cells.map(btn => ({x:Number(btn.dataset.x),y:Number(btn.dataset.y)}))
      .filter(p => p.x < DEPLOY_DEPTH && canEnterTrialCell(field,p.x,p.y) && !roster.some(v => v.x === p.x && v.y === p.y));
    if (!guard) return options.filter(p => p.x === DEPLOY_DEPTH-1 && !bows.some(v => isGuardPost(p,v,0)))
      .sort((a,b) => Math.abs(a.y-bow.y)-Math.abs(b.y-bow.y))[0];
    return options.filter(p => isGuardPost(p,bow,0)).sort((a,b) => b.x-a.x || a.y-b.y)[0];
  }

  function advance(elapsedMs) {
    if (document.hidden || blocked()) return;
    while (elapsedMs>0 && battle.result===null) {
      const elapsed = Math.min(elapsedMs,SIMULATION_MS);
      const time = battle.timeMs;
      advanceTrial(battle,elapsed);
      if (time !== battle.timeMs) remember(current.frames,battle);
      elapsedMs -= elapsed;
    }
    if (battle.result !== null) { stop(); phase = 'finished'; }
    paint();
  }
  function playFrame() {
    const previousTime = clockAt;
    syncClock();
    advance(clockAt-previousTime);
  }
  function rememberArmy() {
    deployments.set(army,roster.filter(u=>!u.side).map(u=>({...u})));
  }
  function changeArmy(id) {
    rememberArmy();
    const own=deployments.get(id)?.map(u=>({...u})) ?? trialMuster(opponent,id).filter(v=>!v.side);
    if (id!=='custom' && army!=='custom') {
      const before=roster.filter(v=>!v.side);
      own.forEach((u,i)=>{u.troops=before[i].troops;});
    }
    army=id;
    roster=[...own,...roster.filter(u=>u.side)];
  }
  function editTeam(edit) {
    if (army!=='custom') rememberArmy();
    const result=edit();
    if (!result) return;
    army='custom';
    placing=null;
    if (typeof result==='string') selected=result;
    battle=newBattle();
  }
  function click(event) {
    const btn = event.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.classList.contains('trial-cell')) {
      const x=Number(btn.dataset.x),y=Number(btn.dataset.y);
      if (btn.dataset.unit) { selected = btn.dataset.unit; placing=null; }
      else if (phase === 'setup') {
        if (placing==='split') editTeam(()=>splitMusterUnit(roster,selected,x,y,field));
        else if (placing==='add') editTeam(()=>addMusterUnit(roster,unitById(battle,selected).type,x,y,field));
        else if (deployTrialUnit(roster,selected,x,y,field)) battle=newBattle();
      }
    } else switch (btn.dataset.trial) {
      case 'split':
      case 'add':
        if (phase!=='setup' || unitById(battle,selected).side) return;
        placing=placing===btn.dataset.trial?null:btn.dataset.trial;
        break;
      case 'remove':
        if (phase!=='setup') return;
        editTeam(()=>removeMusterUnit(roster,selected));
        break;
      case 'play':
        if (placing) return;
        if (phase === 'playing') {
          playFrame();
          stop();
          if (battle.result === null) phase = 'paused';
        } else if (phase === 'setup' || phase === 'paused') {
          if (phase === 'setup') {
            current = {battle,frames:new Map(),layout,strength,army};
            remember(current.frames,battle);
          }
          phase = 'playing'; syncClock(); timer = setInterval(playFrame,100);
        }
        break;
      case 'step': if (phase === 'paused') advance(500); return;
      case 'numbers':
        showStrength = !showStrength;
        return paintNumbers();
      case 'retry':
        stop();
        previous = current;
        prepare();
        break;
      case 'next':
        if (phase !== 'finished' || !nextOpponent[opponent]) return;
        switchOpponent(nextOpponent[opponent]);
        break;
      case 'rider': {
        if (phase !== 'setup' || !riderDrill()) return;
        placing=null;
        const {x,y} = riderPosts[btn.dataset.post];
        if (deployTrialUnit(roster,'0-4',x,y,field)) { selected = '0-4'; battle = newBattle(); }
        break;
      }
      case 'moment': return jumpTo(btn.dataset.index);
      case 'compare': return compareMoment();
      case 'return': closeReview(); break;
      case 'default':
        if (phase!=='setup') return;
        if (army==='custom') { changeArmy('line'); prepare(); break; }
        for (const post of trialMuster(opponent,army)) {
          if (!post.side) Object.assign(roster.find(v => v.id === post.id),{x:post.x,y:post.y});
        }
        prepare();
        break;
      case 'advance':
      case 'guard': {
        if (phase !== 'setup') return;
        placing=null;
        const post = spearPost(btn.dataset.trial === 'guard');
        if (!post) return;
        const spear = drillSpear();
        if (deployTrialUnit(roster,spear.id,post.x,post.y,field)) { selected = spear.id; battle = newBattle(); }
        break;
      }
      default: return;
    }
    paint();
  }
  function submitAllocation(event) {
    event.preventDefault();
    if (phase !== 'setup' || unitById(battle,selected)?.side !== 0 ||
        !assignMusterTroops(roster,selected,nodes.allocation.elements.count.valueAsNumber)) return;
    placing=null;
    battle = newBattle();
    paint();
  }
  function jumpTo(index) {
    if (index === 'start') return showMoment(0,review?.old);
    if (index === '') { closeReview(); paint(); return; }
    const e = nodes.moments[index];
    showMoment(e.timeMs,review?.old,e);
  }
  function seek() { showMoment(nodes.time.valueAsNumber,review?.old); }
  function switchOpponent(id) {
    if (opponent !== id) {
      opponent = id;
      layout = 'standard';
      previous = null;
    }
    const red = trialMuster(opponent,'line',layout,strength).filter(v => v.side);
    roster = [...roster.filter(v => !v.side), ...red];
    prepare();
  }
  function changeScenario(event) {
    const control = event.target, id = control.value;
    if (control === nodes.moment) return jumpTo(id);
    if (phase !== 'setup') return;
    if (control===nodes.kind) {
      if (unitById(battle,selected).side) return;
      editTeam(()=>changeMusterType(roster,selected,id));
      return paint();
    } else if (control === nodes.opponent && Object.hasOwn(TRIAL_OPPONENTS,id)) {
      switchOpponent(id);
      return paint();
    } else if (control === nodes.layout && Object.hasOwn(TRIAL_LAYOUTS[opponent],id)) {
      layout = id;
      switchOpponent(opponent);
      return paint();
    } else if (control === nodes.strength && Object.hasOwn(TRIAL_STRENGTHS,id)) {
      strength = id;
      switchOpponent(opponent);
      return paint();
    } else if (control === nodes.army && (Object.hasOwn(TRIAL_ARMIES,id) || (id==='custom' && deployments.has(id)))) {
      changeArmy(id);
    } else if (control === nodes.field && Object.hasOwn(TRIAL_FIELDS,id)) {
      field = id;
    } else return;
    previous = null;
    prepare();
    paint();
  }
  function unmount() {
    stop();
    if (phase === 'playing') phase = 'paused';
    host?.removeEventListener('click',click);
    host?.removeEventListener('change',changeScenario);
    document.removeEventListener('visibilitychange',syncClock);
    nodes?.allocation.removeEventListener('submit',submitAllocation);
    nodes?.allocation.removeEventListener('input',previewMarch);
    nodes?.time.removeEventListener('input',seek);
    if (nodes?.frame) cancelAnimationFrame(nodes.frame);
    nodes?.models?.destroy();
    host = null;
    nodes = null;
  }
  function mount(root) {
    host = root.querySelector('.formation-trial');
    nodes = {cells:[...host.querySelectorAll('.trial-cell')],posts:host.querySelector('.trial-posts'),opponent:host.querySelector('[data-trial-opponent]')};
    nodes.board = host.querySelector('.trial-board');
    nodes.layout = host.querySelector('[data-trial-layout]');
    nodes.strength = host.querySelector('[data-trial-strength]');
    nodes.numbers = host.querySelector('[data-trial="numbers"]');
    nodes.pieces = new Map();
    for (const id of ['status','name','activity','troops','terrain','speed','range','observations','log','allocation','reserve','own','foe','army','field','ground','riders','review','moment','time','change','question','march']) nodes[id] = host.querySelector('[data-trial-'+id+']');
    for (const id of ['kind','size','hint']) nodes[id]=host.querySelector('[data-trial-'+id+']');
    for (const id of ['play','step','retry','default','advance','guard','next','compare','return','add','split','remove']) nodes[id] = host.querySelector('[data-trial="'+id+'"]');
    host.addEventListener('click',click);
    host.addEventListener('change',changeScenario);
    document.addEventListener('visibilitychange',syncClock);
    nodes.allocation.addEventListener('submit',submitAllocation);
    nodes.allocation.addEventListener('input',previewMarch);
    nodes.time.addEventListener('input',seek);
    paint();
    mountModels(nodes);
  }
  return {markup,mount,unmount,reset};
}
