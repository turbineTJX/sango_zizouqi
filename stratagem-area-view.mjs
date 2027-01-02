import {DAY} from './skill-time.mjs';
import {timeLeft} from './skill-time.mjs';
import {HEX_GRID} from './hex-grid.mjs';
import {STRATAGEMS as STRATAGEM_DESIGNS} from './active-stratagems.mjs';
import {AREA_HEIGHT,areaPosition,stratagemAreaTargets,stratagemHasEffect,stratagemScopeText,firestormAmount,providerStratagemPoint,fortifyShield} from './stratagem-area.mjs';
import {abilityButton} from './ability-reference.mjs';
import {availableBattleCommanders,selectStratagemSource,stratagemEffectText,battleStratagemProfile} from './stratagems.mjs';
import {statusOn} from './battle-status-rules.mjs';
const esc=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const areaActionIcon=action=>`<svg class="stratagem-area-action-icon" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${action==='rotate'?'<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/><path d="M9 9h6v6H9z"/>':'<circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><path d="m9 12 2 2 4-4"/>'}</svg>`;

// Presentation only: area casts capture candidates before statuses change;
// reinforcement, refresh and weather use the command's actual result record.
export function stratagemTargetIds(b,key,point=null,{cast=false,fallback=[],side=0}={}){
 const s=STRATAGEM_DESIGNS[key];if(!s)return [];
 if(cast){
  if(s.zone)return []; // Placing the zone affects the ground. Later pulses report their own hits.
  const event=b.sides[side].stratagemEvents.findLast(e=>e.key===key&&e.castTick===b.tick);
  if(s.effect==='forceReserve')return event?.units||[];
  if(s.effect==='tacticRefresh')return (event?.units||[]).filter(u=>Object.keys(u.restored).length||Object.keys(u.readyAfter).some(k=>u.readyAfter[k]<u.readyBefore[k])).map(u=>u.id);
  if(s.effect==='catastrophe')return [...new Set((event?.strikes||[]).flatMap(s=>s.hits.filter(h=>h.damage>0||h.absorbed>0).map(h=>h.id)))];
  return fallback;
 }
 if(['circle','rectangle','unit'].includes(s.scope.shape))return stratagemAreaTargets(b,s,point,side).filter(u=>stratagemHasEffect(b,s,u,null,point)).map(u=>u.id);
 if(s.scope.shape==='battlefield')return [];
 return b.sides[s.side===1?1-side:side].units.filter(u=>u.status===(s.scope.shape==='reserve'?'reserve':'active')&&u.hp>0&&!statusOn(b,u,'stasis')&&stratagemHasEffect(b,s,u)).map(u=>u.id);
}

export function areaPreview(b,s,draft){
 if(s.scope.anchor==='provider')draft={...draft,point:providerStratagemPoint(b,s,draft.side??0)};
 const p=draft.point,r=s.scope,c=p&&areaPosition(p);
 const side=draft.side??0;
 const key=Object.keys(STRATAGEM_DESIGNS).find(key=>STRATAGEM_DESIGNS[key].name===s.name),source=battleStratagemProfile(b,key,side);
 const targets=stratagemAreaTargets(b,s,p,side).filter(u=>stratagemHasEffect(b,s,u,source,p));
 const effect=source?abilityButton('stratagem',key,'详情',stratagemEffectText(source)+(s.effect==='firestorm'?'；火势是全军谋略输出系数，不是敌军兵力百分比。圈外目标不承受本次灼烧，也不把其份额转给圈内目标。':'')):'';
 const shape=!c?'':r.shape==='unit'?`<circle cx="${c.x}" cy="${c.y}" r="0.48"/>`:r.shape==='circle'?`<circle cx="${c.x}" cy="${c.y}" r="${r.radius}"/>`:`<rect x="${c.x-(p.rotation===90?r.height:r.width)/2}" y="${c.y-(p.rotation===90?r.width:r.height)/2}" width="${p.rotation===90?r.height:r.width}" height="${p.rotation===90?r.width:r.height}"/>`;
 const shields=key==='fortify'&&source?targets.map(u=>fortifyShield(b,u,source,p)):[];
 const innerNames=targets.filter((u,i)=>shields[i]?.close).map(u=>esc(u.name));
 const continuing=s.effect==='rapidAdvance'?targets.filter(u=>statusOn(b,u,'rapidAdvance')):[];
 const advanceText=continuing.length?' · 续至 '+timeLeft(source.duration)+' '+continuing.map(u=>esc(u.name)).join('、'):'';
 const shieldText=shields.length?' · 护盾合计 '+shields.reduce((n,h)=>n+h.amount,0)+' · 双环 '+(innerNames.join('、')||'无'):'';
 const rings=targets.map((u,i)=>{
  const q=areaPosition(u);
  const inner=shields[i]?.close||continuing.includes(u)?`<circle class="area-hit area-inner" cx="${q.x}" cy="${q.y}" r="0.42"/>`:'';
  return `<g class="area-target">${inner}<circle class="area-hit" cx="${q.x}" cy="${q.y}" r="0.32"/><path class="area-target-pointer" d="M${q.x-.12} ${q.y-.6} L${q.x} ${q.y-.43} L${q.x+.12} ${q.y-.6} Z"/></g>`;
 }).join('');
 const fire=source&&s.effect==='firestorm'&&targets.length?targets.map(u=>firestormAmount(b,s,source,side,u)):[];
 const fireText=(fire.length?' · 每队每日基础灼伤 '+(Math.min(...fire)*DAY)+((Math.max(...fire)*DAY)!==(Math.min(...fire)*DAY)?'～'+(Math.max(...fire)*DAY):''):'')+(s.scope.anchor==='provider'&&source?' · '+source.name+'承担疲弱':'')+(s.combination?.intentCost?' · 每队消耗'+s.combination.intentCost+'战意':'');
 const targetLabel=s.zone?'阵内可判定':s.side===1?'敌军':'友军';
 return {targetIds:targets.map(u=>u.id),svg:`<svg class="area-side-${s.side===1?1-side:side}" viewBox="0 0 ${HEX_GRID.width} ${AREA_HEIGHT}" preserveAspectRatio="none" aria-hidden="true">${shape}${rings}</svg>`,controls:`<button class="button secondary" data-area-action="cancel">取消</button><div class="stratagem-area-heading"><b title="${esc(stratagemScopeText(s))}">${s.name}</b><span role="status">${p?targetLabel+' '+targets.length+' 队'+shieldText+advanceText+fireText+(r.shape==='unit'&&targets[0]?' · '+esc(targets[0].name):''):r.shape==='unit'?'选择友军':'点击战场选择落点'}</span></div>${effect}<div class="stratagem-area-actions">${r.shape==='rectangle'?`<button type="button" class="button stratagem-area-action stratagem-area-rotate" data-area-action="rotate" title="旋转选区 90°" aria-label="旋转90°">${areaActionIcon('rotate')}</button>`:''}<button type="button" class="button stratagem-area-action stratagem-area-confirm" data-area-action="confirm" ${source&&(targets.length||s.zone&&p)?'':'disabled'} title="施放军略" aria-label="施放">${areaActionIcon('confirm')}</button></div>`};
}
export function stratagemZonesMarkup(b){
 const zones=b.stratagemZones.filter(z=>z.until>b.tick).map(z=>{
  const s=STRATAGEM_DESIGNS[z.key],p=areaPosition(z.point),r=s.scope.radius;
  const spokes=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return `<line x1="${p.x+Math.cos(a)*r*.45}" y1="${p.y+Math.sin(a)*r*.45}" x2="${p.x+Math.cos(a)*r}" y2="${p.y+Math.sin(a)*r}"/>`;}).join('');
  return `<g class="stratagem-zone zone-side-${z.side}" data-zone="${z.side}-${z.key}"><title>${z.side?'敌方':'我方'}${s.name}：${esc(stratagemEffectText(z.source))}</title><circle cx="${p.x}" cy="${p.y}" r="${r}"/><circle class="zone-inner" cx="${p.x}" cy="${p.y}" r="${r*.45}"/>${spokes}<text x="${p.x}" y="${p.y-r+.3}" text-anchor="middle">${s.name} · 余${timeLeft(z.until-b.tick-1)}</text></g>`;
 }).join('');
 return `<svg viewBox="0 0 ${HEX_GRID.width} ${AREA_HEIGHT}" preserveAspectRatio="none" aria-label="持续军略区域">${zones}</svg>`;
}
export function nearestAreaCell(clientX,clientY,rect){
 const p={x:(clientX-rect.left)/rect.width*HEX_GRID.width,y:(clientY-rect.top)/rect.height*AREA_HEIGHT};
 let best=null,dist=Infinity;
 for(let y=0;y<HEX_GRID.rows;y++)for(let x=0;x<HEX_GRID.cols;x++){const c=areaPosition({x,y}),d=(c.x-p.x)**2+(c.y-p.y)**2;if(d<dist){dist=d;best={x,y};}}
 return best;
}
