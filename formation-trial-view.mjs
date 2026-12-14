import {HEX_GRID, hexCenter, hexDistance} from './hex-grid.mjs';
import {advanceTrial, assignTrialTroops, canEnterTrialCell, createTrialBattle, deployTrialUnit, DEPLOY_DEPTH, isGuardPost, trialDeployment, trialGround, trialMoveSpeed, TRIAL_ARMIES, TRIAL_FIELDS, TRIAL_OPPONENTS, TROOPS, ATTACK_MS, VOLLEY_MS, SKILL_MS, unassignedTrialTroops} from './formation-trial.mjs';
import {TERRAIN_NAMES} from './data/design/battle-terrain.mjs';
import {battleEnvironmentArtwork, ENVIRONMENT_WIDTH, ENVIRONMENT_HEIGHT} from './battle-environment-art.mjs';

const doctrine = {
  halberd:'沿部署时的横排推进，优先接本路敌军。本路无路可达才向邻路找。贴身有两队以上敌军时，横扫身边各队。',
  spear:'与弓兵相邻、同深度或更靠后时随弓护卫，其余位置向近敌推进。守枪空闲时可拦一骑，以拒马刺击，并使这队骑兵下一次普攻落空。',
  cavalry:'最外两路的骑兵沿翼侧推进，越过敌前列后内切射手。遇敌封路就地接战，山壁或河水封翼时改走可达通路。中路骑兵迎向近敌。相隔两格且直线畅通时可突击，途中遇守枪会被截停。',
  archer:`跟进前排，三格内有敌便停下，先射近敌，目标仍在射程内就继续射。主目标旁还有敌军时瞄准齐射，${VOLLEY_MS/1000} 秒后射击原位置和邻格。被贴身时仍可开弓。`,
};
const roleName = {front:'前列接敌', wing:'翼侧迂回', archer:'跟进射击', guard:'随弓护卫'};
const name = u => (u.side ? '赤' : '青') + TROOPS[u.type].label;
const unitById = (b,id) => b.units.find(v => v.id === id);
const seconds = ms => Number((ms/1000).toFixed(2))+' 秒';

function observations(b) {
  const incoming = b.events.filter(e => e.amount && unitById(b,e.target)?.type === 'archer' &&
    unitById(b,e.target).side === 0 && unitById(b,e.actor).type === 'cavalry');
  const ownIds = type => new Set(b.units.filter(u => !u.side && u.type === type).map(u => u.id));
  const line = ownIds('halberd'), bows = ownIds('archer');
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
  ];
}

function eventText(b,e) {
  const u = unitById(b,e.actor), v = unitById(b,e.target);
  switch (e.kind) {
    case 'intercept': return name(u)+'截住'+name(v);
    case 'brace': return name(u)+'使出拒马';
    case 'sweep': return name(u)+'横扫身边敌军';
    case 'charge': return name(u)+'向'+name(v)+'突击';
    case 'miss': return name(u)+'受拒马影响，普攻落空';
    case 'aim': return name(u)+'瞄准'+name(v)+'所在格，准备齐射';
    case 'release': return name(u)+'向先前标记的区域齐射';
    case 'rout': return name(u)+'退场';
    case 'hit':
      if (u.type === 'cavalry' && v.type === 'archer') return name(u)+'贴身击中'+name(v);
      if (u.type === 'archer') return name(u)+'射中'+name(v);
      return '';
    default: return '';
  }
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
  let clockAt;
  const syncClock = () => { clockAt = Math.floor(performance.now()); };
  const newBattle = () => createTrialBattle(roster,field);
  const stop = () => { clearInterval(timer); timer = null; };
  function reset() {
    stop();
    opponent = 'tutorial';
    army = 'line';
    field = 'open';
    deployments = new Map();
    roster = trialDeployment(opponent,army);
    previous = null;
    prepare();
  }
  function prepare() {
    battle = newBattle();
    selected = drillSpear().id;
    phase = 'setup';
  }
  reset();

  // Slot 3 is the tutorial guard in each roster. The second spear is freely deployable.
  function drillSpear() { return roster.find(v => v.id === '0-3'); }
  function selector(id,label,options) {
    return `<label>${label} <select data-trial-${id} aria-label="${label}">${Object.entries(options).map(([key,v]) => `<option value="${key}">${v.label}</option>`).join('')}</select></label>`;
  }
  function markup() {
    return `<main class="formation-trial"><header class="trial-heading"><div><h1>四兵种布阵试玩</h1><div class="trial-matchup">${selector('field','地形',TRIAL_FIELDS)}${selector('army','青军阵容',TRIAL_ARMIES)}${selector('opponent','赤军阵容',TRIAL_OPPONENTS)}</div></div><button type="button" class="button secondary" data-action="lobby">返回首页</button></header>
      <div class="trial-layout"><section aria-label="布阵棋盘"><div class="trial-legend"><span><i class="trial-own"></i>青军 <span data-trial-own></span></span><span><i class="trial-foe"></i>赤军 <span data-trial-foe></span></span><b data-trial-status></b></div>
      <div class="trial-board" aria-label="六角棋盘"><svg class="trial-land" aria-hidden="true" viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}"></svg>${cellsMarkup()}</div>
      <div class="trial-controls"><button class="button primary" data-trial="play"></button><button class="button secondary" data-trial="step">推进 0.5 秒</button><button class="button secondary" data-trial="retry">同局重试</button><button class="button secondary" data-trial="default">恢复初阵</button></div>
      <div class="trial-posts"><button data-trial="guard">枪兵护弓</button><button data-trial="advance">枪兵前置</button></div>
      </section><aside><section><header class="trial-unit" data-trial-unit><h2 data-trial-name></h2><span data-trial-activity></span></header>
      <dl class="trial-stats" data-trial-stats><div><dt>兵力</dt><dd data-trial-troops></dd></div><div><dt>地形</dt><dd data-trial-terrain></dd></div><div><dt>移速</dt><dd data-trial-speed></dd></div><div><dt>射程</dt><dd data-trial-range></dd></div></dl>
      <form class="trial-allocation" data-trial-allocation><label>本队出战人数 <input name="count" type="number" inputmode="numeric" min="1" step="1" required></label><button class="button secondary" type="submit">确认配兵</button><small data-trial-reserve></small></form></section>
      <section><h2>接战观察</h2><div data-trial-observations></div><ol class="trial-log" data-trial-log></ol></section></aside></div>
      <details class="trial-rules"><summary>行动规则</summary><p data-trial-ground></p><p>两军同时行动。移速决定走一格所需时间，每队按自己的攻击间隔出手。普攻间隔 ${ATTACK_MS/1000} 秒，战法开场可用，冷却 ${SKILL_MS/1000} 秒。同时命中的攻击一并扣兵。争同一空格时，移动进度较多者进入，同进度优先让直行部队通过。普通受击时保持目标。</p>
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

  function paint() {
    const setup = phase === 'setup', unit = unitById(battle,selected);
    if (nodes.fieldArt!==field) {
      const tiles=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>trialGround(field,x,y)));
      nodes.board.querySelector('.trial-land').innerHTML=battleEnvironmentArtwork({tiles,roads:[]},{prefix:'trial',art:battlefieldArt()});
      nodes.fieldArt=field;
    }
    for (const [side,node] of [[0,nodes.own],[1,nodes.foe]]) {
      node.textContent = battle.units.filter(v => v.side === side).reduce((n,v) => n+v.hp,0)+' 人';
    }
    for (const [control,id] of [[nodes.opponent,opponent],[nodes.army,army],[nodes.field,field]]) {
      control.value = id;
      control.disabled = !setup;
    }
    nodes.ground.textContent = TRIAL_FIELDS[field].hint;
    const units = new Map(battle.units.filter(u => u.hp > 0).map(u => [u.y*HEX_GRID.cols+u.x,u]));
    const aims = battle.units.filter(u => u.hp > 0 && u.volley);
    nodes.board.classList.toggle('playing',phase === 'playing');
    for (const [id,piece] of nodes.pieces) {
      if (!unitById(battle,id)?.hp) { piece.remove(); nodes.pieces.delete(id); }
    }
    for (const btn of nodes.cells) {
      const x = Number(btn.dataset.x), y = Number(btn.dataset.y), u = units.get(y*HEX_GRID.cols+x);
      const ground = trialGround(field,x,y);
      btn.dataset.ground = ground;
      const ownCell = setup && x < DEPLOY_DEPTH && canEnterTrialCell(field,x,y);
      btn.classList.toggle('deployable',ownCell);
      btn.classList.toggle('marked',aims.some(v => hexDistance(v.volley,{x,y}) <= 1));
      btn.classList.toggle('selected',Boolean(u && u.id === selected));
      btn.classList.toggle('partner',Boolean(u && unit.role === 'guard' && unit.partner === u.id && unit.hp > 0));
      btn.disabled = !(u || (ownCell && unit.side === 0));
      btn.setAttribute('aria-label',`${x+1}列${y+1}路 ${TERRAIN_NAMES[ground]} ${u ? name(u)+'兵 '+roleName[u.role] : '空格'}`);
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
        piece.firstChild.data = TROOPS[u.type].label;
        piece.style.setProperty('--cx',btn.style.getPropertyValue('--cx'));
        piece.style.setProperty('--cy',btn.style.getPropertyValue('--cy'));
        piece.lastChild.style.width = u.hp/u.troops*100+'%';
      } else { delete btn.dataset.unit; btn.textContent = ground === 'land' ? '' : TERRAIN_NAMES[ground][0]; }
    }
    updateModels();
    nodes.status.textContent = setup ? '布阵中' : seconds(battle.timeMs)+' · '+
      (phase === 'finished' ? (battle.result === 'draw' ? '平局' : battle.result === 0 ? '青军胜' : '赤军胜') :
        phase === 'paused' ? '暂停' : '交战中');
    const target = unitById(battle,unit.target);
    let activity = roleName[unit.role];
    if (!unit.hp) activity = '已退场';
    else if (unit.volley) activity = '准备齐射';
    else if (target?.hp > 0) activity = (unit.intercepted === target.id && unit.role === 'guard' ? '拦住' : '接战')+name(target);
    else if (unit.role === 'wing' && unit.breached) activity = '向内切入';
    else if (unit.wingClosed) activity = '转向通路';
    nodes.name.textContent = name(unit)+'兵';
    nodes.activity.textContent = activity;
    const stats = TROOPS[unit.type];
    const ground = trialGround(field,unit.x,unit.y);
    nodes.troops.textContent = unit.hp+'/'+unit.troops;
    nodes.terrain.textContent = TERRAIN_NAMES[ground];
    nodes.speed.textContent = Number(trialMoveSpeed(battle,unit).toFixed(3))+' 格/秒';
    nodes.range.textContent = stats.range+' 格';
    const form = nodes.allocation;
    form.hidden = !setup || unit.side !== 0;
    if (!form.hidden) {
      const reserve = unassignedTrialTroops(roster,0);
      form.elements.count.max = String(unit.troops+reserve);
      form.elements.count.value = String(unit.troops);
      nodes.reserve.textContent = `待分 ${reserve} 人`;
    }
    nodes.play.textContent = setup ? '开始交战' : phase === 'playing' ? '暂停' : phase === 'finished' ? '交战结束' : '继续';
    nodes.play.disabled = phase === 'finished';
    nodes.step.disabled = phase !== 'paused';
    nodes.retry.hidden = setup;
    nodes.default.hidden = !setup;
    nodes.posts.hidden = !setup;
    if (setup) {
      const spear = drillSpear();
      nodes.advance.disabled = !spearPost(false) || (spear.x === DEPLOY_DEPTH-1 && unitById(battle,spear.id).role === 'front');
      nodes.guard.disabled = !spearPost(true) || unitById(battle,spear.id).role === 'guard';
    }
    const values = observations(battle);
    nodes.observations.innerHTML = `<table><thead><tr><th>行动</th><th>本次</th>${previous ? '<th>上次</th>' : ''}</tr></thead><tbody>`+
      values.map(([label,value],i) => `<tr><th>${label}</th><td>${value}</td>${previous ? '<td>'+previous.values[i][1]+'</td>' : ''}</tr>`).join('')+'</tbody></table>'+
      (previous ? `<small>上次观察至 ${seconds(previous.timeMs)}</small>` : '');
    const logs = [], seen = new Set();
    for (let i=battle.events.length-1; i>=0 && logs.length<4; i--) {
      const e = battle.events[i], msg = eventText(battle,e);
      const key = e.timeMs+'-'+msg;
      if (msg && !seen.has(key)) { logs.push(`<li><span>${seconds(e.timeMs)}</span>${msg}</li>`); seen.add(key); }
    }
    nodes.log.innerHTML = logs.join('');
  }

  function spearPost(guard) {
    const bow = roster.find(v => v.id === '0-2');
    const bows = roster.filter(v => !v.side && v.type === 'archer');
    const options = nodes.cells.map(btn => ({x:Number(btn.dataset.x),y:Number(btn.dataset.y)}))
      .filter(p => p.x < DEPLOY_DEPTH && canEnterTrialCell(field,p.x,p.y) && !roster.some(v => v.x === p.x && v.y === p.y));
    if (!guard) return options.filter(p => p.x === DEPLOY_DEPTH-1 && !bows.some(v => isGuardPost(p,v,0)))
      .sort((a,b) => Math.abs(a.y-bow.y)-Math.abs(b.y-bow.y))[0];
    return options.filter(p => isGuardPost(p,bow,0)).sort((a,b) => b.x-a.x || a.y-b.y)[0];
  }

  function advance(elapsedMs) {
    if (document.hidden || blocked()) return;
    advanceTrial(battle,elapsedMs);
    if (battle.result !== null) { stop(); phase = 'finished'; }
    paint();
  }
  function playFrame() {
    const previousTime = clockAt;
    syncClock();
    advance(clockAt-previousTime);
  }
  function click(event) {
    const btn = event.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.classList.contains('trial-cell')) {
      if (btn.dataset.unit) selected = btn.dataset.unit;
      else if (phase === 'setup' && deployTrialUnit(roster,selected,Number(btn.dataset.x),Number(btn.dataset.y),field)) battle = newBattle();
    } else switch (btn.dataset.trial) {
      case 'play':
        if (phase === 'playing') {
          playFrame();
          stop();
          if (battle.result === null) phase = 'paused';
        } else if (phase === 'setup' || phase === 'paused') {
          phase = 'playing'; syncClock(); timer = setInterval(playFrame,100);
        }
        break;
      case 'step': if (phase === 'paused') advance(500); return;
      case 'retry':
        stop();
        previous = {values:observations(battle),timeMs:battle.timeMs};
        prepare();
        break;
      case 'default':
        for (const post of trialDeployment(opponent,army)) {
          Object.assign(roster.find(v => v.id === post.id),{x:post.x,y:post.y});
        }
        prepare();
        break;
      case 'advance':
      case 'guard': {
        if (phase !== 'setup') return;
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
        !assignTrialTroops(roster,selected,nodes.allocation.elements.count.valueAsNumber)) return;
    battle = newBattle();
    paint();
  }
  function changeScenario(event) {
    const control = event.target, id = control.value;
    if (phase !== 'setup') return;
    if (control === nodes.opponent && Object.hasOwn(TRIAL_OPPONENTS,id)) {
      opponent = id;
      roster = [...roster.filter(v => !v.side), ...trialDeployment(opponent,army).filter(v => v.side)];
    } else if (control === nodes.army && Object.hasOwn(TRIAL_ARMIES,id)) {
      const old = roster.filter(v => !v.side);
      deployments.set(army,old.map(({x,y}) => ({x,y})));
      army = id;
      const own = trialDeployment(opponent,army).filter(v => !v.side);
      own.forEach((v,i) => Object.assign(v,deployments.get(army)?.[i],{troops:old[i].troops}));
      roster = [...own,...roster.filter(v => v.side)];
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
    if (nodes?.frame) cancelAnimationFrame(nodes.frame);
    nodes?.models?.destroy();
    host = null;
    nodes = null;
  }
  function mount(root) {
    host = root.querySelector('.formation-trial');
    nodes = {cells:[...host.querySelectorAll('.trial-cell')],posts:host.querySelector('.trial-posts'),opponent:host.querySelector('[data-trial-opponent]')};
    nodes.board = host.querySelector('.trial-board');
    nodes.pieces = new Map();
    for (const id of ['status','name','activity','troops','terrain','speed','range','observations','log','allocation','reserve','own','foe','army','field','ground']) nodes[id] = host.querySelector('[data-trial-'+id+']');
    for (const id of ['play','step','retry','default','advance','guard']) nodes[id] = host.querySelector('[data-trial="'+id+'"]');
    host.addEventListener('click',click);
    host.addEventListener('change',changeScenario);
    document.addEventListener('visibilitychange',syncClock);
    nodes.allocation.addEventListener('submit',submitAllocation);
    paint();
    mountModels(nodes);
  }
  return {markup,mount,unmount,reset};
}
