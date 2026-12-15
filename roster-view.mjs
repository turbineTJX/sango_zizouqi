import {listDetail} from './ui-detail-table.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Render only the names supplied by the current view. Reports and intelligence
// use their own snapshots, independently of the current officer catalogue.
export function nameList(names){
 return `<span class="name-list" role="list">${names.map(name=>`<span role="listitem">${esc(name)}</span>`).join('')}</span>`;
}

// Compact summaries keep the original names available without slicing the roster.
export function rosterSummary(names,unit='人',title='名单'){
 if(names.length<2)return nameList(names);
 return listDetail(title,['序号',unit==='队'?'部队':'名称'],names.map((name,i)=>[i+1,name]),unit);
}
