const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Render only the names supplied by the current view. Reports and intelligence
// use their own snapshots, independently of the current officer catalogue.
export function nameList(names){
 return `<span class="name-list" role="list">${names.map(name=>`<span role="listitem">${esc(name)}</span>`).join('')}</span>`;
}

// Compact summaries keep the original names available without slicing the roster.
export function rosterSummary(names,unit='人',limit=4){
 const list=nameList(names);
 return names.length<=limit?list:`<details class="roster-disclosure"><summary>${names.length} ${esc(unit)}</summary>${list}</details>`;
}
