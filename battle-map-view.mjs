import {HEX_GRID,hexCenter,insideHexGrid} from './hex-grid.mjs';
import {terrainAt,TERRAIN_NAMES} from './battlefield.mjs';
import {hidden} from './battle-status-rules.mjs';
import {battleMap} from './data/design/battle-maps.mjs';
import {battleEnvironmentArtwork,ENVIRONMENT_WIDTH as width,ENVIRONMENT_HEIGHT as height} from './battle-environment-art.mjs';

const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cached=new Map();

// This layer depicts actual terrain cells. It has no simulation or RNG state.
export function battleMapArtwork(b,{prefix='battlefield',art={}}={}){
 const m=battleMap(b),key=JSON.stringify([m,prefix,art]);
 if(cached.has(key))return cached.get(key);
 const result=battleEnvironmentArtwork(m,{prefix,art});
 if(cached.size>=64)cached.delete(cached.keys().next().value);cached.set(key,result);return result;
}

// Only built-in names contain a separate region or terrain prefix. A player's title is literal.
export function mapTitleMarkup(b){
 const {name}=battleMap(b);
 const parts=b.mapData?[name]:name.split(' · ');
 return parts.length===2?`<small class="map-region">${escape(parts[0])}</small> ${escape(parts[1])}`:escape(name);
}

export function battleMapPreview(b){
 const m=battleMap(b),prefix='preview-'+(b.mapId||b.terrain||'land');
 return `<section class="battle-map-preview" aria-label="战场地图预览"><div><b>${mapTitleMarkup(b)}</b><span>地图预览</span></div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape((b.mapData?m.name:m.name.replace(' · ',' '))+'：'+m.description)}">${battleMapArtwork(b,{prefix})}</svg></section>`;
}

// Terrain is fixed for the lifetime of a mounted board. Only aim markers change on a step.
export function battleGridMarkup(b,art){
  const h=100*2/Math.sqrt(3),w=HEX_GRID.width*100,height=HEX_GRID.height*h;
  const cells=Array.from({length:HEX_GRID.cols*HEX_GRID.rows},(_,i)=>{
    const x=i%HEX_GRID.cols,y=Math.floor(i/HEX_GRID.cols),p=hexCenter(x,y),cx=p.x*w,cy=p.y*height;
    const ground=terrainAt(b,x,y);
    return `<polygon data-tactic-aim="" class="hex-${ground} ${x<5?'hex-home':x>8?'hex-away':''}" points="${[[0,-.5],[.5,-.25],[.5,.25],[0,.5],[-.5,.25],[-.5,-.25]].map(([dx,dy])=>[cx+dx*100,cy+dy*h].join(',')).join(' ')}"><title>${TERRAIN_NAMES[ground]}</title></polygon>${ground==='land'?'':`<text class="terrain-cell-label" x="${cx}" y="${cy+h*.34}">${TERRAIN_NAMES[ground]}</text>`}`;
  }).join('');
  return `<svg class="hex-grid" viewBox="0 0 ${w} ${height}" aria-hidden="true">${battleMapArtwork(b,{art})}${cells}</svg>`;
}

// Overlapping areas keep the first visible caster in battle order.
export function visibleTacticAims(b){
 const aims=new Map();
 for(const side of b.sides)for(const u of side.units){
  if(u.status!=='active'||(!u.tacticAim&&!u.beautyAims?.length&&!u.lureAims?.length))continue;
  if(u.side!==0&&hidden(b,u))continue;
  for(const aim of [u.tacticAim,...(u.beautyAims||[]),...(u.lureAims||[])]){
   if(!aim)continue;
   for(const {x,y} of aim.cells){
    const index=y*HEX_GRID.cols+x;
    if(insideHexGrid(x,y)&&!aims.has(index))aims.set(index,u);
   }
  }
 }
 return aims;
}

const markedGrids=new WeakMap();
export function updateBattleAims(grid,b){
 const aims=visibleTacticAims(b);
 let previous=markedGrids.get(grid);
 if(!previous&&!aims.size)return;
 if(!previous){
  previous={cells:grid.querySelectorAll('polygon[data-tactic-aim]'),indices:[]};
  markedGrids.set(grid,previous);
 }
 for(const i of previous.indices)if(!aims.has(i)){
  const cell=previous.cells[i];
  cell.dataset.tacticAim='';
  cell.classList.remove('hex-tactic-aim','aim-side-0','aim-side-1');
 }
 for(const [i,u] of aims){
  const cell=previous.cells[i];
  if(cell.dataset.tacticAim===u.id&&cell.classList.contains('aim-side-'+u.side))continue;
  cell.dataset.tacticAim=u.id;
  cell.classList.remove('aim-side-'+(1-u.side));
  cell.classList.add('hex-tactic-aim','aim-side-'+u.side);
 }
 previous.indices=[...aims.keys()];
}
