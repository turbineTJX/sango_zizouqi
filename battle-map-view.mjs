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
