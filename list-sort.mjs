import {columnFace} from './page-visuals.mjs';
import {columnHelp} from './column-help.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export {compareValues,sortRows} from './row-order.mjs';
export function sortButton(scope,key,label,sort,direction='desc'){
 const active=sort===key,next=active&&direction==='asc'?'降序':'升序';
 const button=`<button type="button" class="field-sort ${active?'active':''}" data-field-sort="${scope}" data-sort-key="${key}" data-sort-current="${active?direction:''}" title="按${esc(label)}${next}" aria-label="${esc(label)}，${active?(direction==='asc'?'升序':'降序')+'，':''}点击${next}">${columnFace(label)} <span aria-hidden="true">${active?(direction==='asc'?'↑':'↓'):'↕'}</span></button>`;
 if(!['army','catalog','owned'].includes(scope))return button;
 const title=({统:'统率',武:'武力',智:'智力',政:'政治'})[label]||label;
 return `<span class="sort-with-help">${button}${columnHelp(title,undefined,true)}</span>`;
}
export function sortHeader(scope,key,label,sort,direction='desc',description){
 return `<th scope="col" aria-sort="${sort===key?(direction==='asc'?'ascending':'descending'):'none'}">${sortButton(scope,key,label,sort,direction)}${columnHelp(label,description,true)}</th>`;
}
