import {roundResult} from './number-rules.mjs';

const cellText=v=>Number.isFinite(v)?roundResult(v):v;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function detailLink(title,groups,label='查看详情'){
 return `<button class="text-button" data-action="text-details" data-details="${esc(JSON.stringify({title,groups}))}">${esc(label)}</button>`;
}

// Keep structured values intact. A name can itself contain punctuation.
export function listDetail(title,columns,rows,unit='项',label=rows.length+' '+unit,wide){
 if(!rows.length)return '无';
 return `<button type="button" class="list-detail-link" data-list-detail="${esc(JSON.stringify({title,columns,rows,wide}))}" aria-haspopup="dialog" aria-label="${esc(title+'，'+label)}">${esc(label)}</button>`;
}
export function routeDetailLink(names){
 return listDetail('路线详情',['路段','起点','终点'],names.slice(1).map((to,i)=>[i+1,names[i],to]),'段');
}
export function listDetailTable({columns,rows}){
 return `<table class="personnel-table"><thead><tr>${columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(cellText(v)??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
// A native modal keeps the caller mounted, including unsaved form controls,
// map selection, focus, scroll position and the current replay frame.
export function openListDetail(trigger,render=listDetailTable){
 const {columnTitle,columnHelp}=trigger.dataset;
 const data=columnHelp?{title:columnTitle}:JSON.parse(trigger.dataset.listDetail);
 const dialog=document.createElement('dialog');
 dialog.className='modal list-detail'+(columnHelp?' column-explanation':'');
 if(data.wide)dialog.classList.add('wide-list');
 if(columnHelp)dialog.setAttribute('aria-describedby','column-description');
 dialog.setAttribute('aria-labelledby','list-detail-title');
 dialog.innerHTML=`<header class="modal-header"><h2 id="list-detail-title">${esc(data.title)}</h2><button type="button" class="close-button" aria-label="关闭">×</button></header><div class="modal-body" tabindex="0">${columnHelp?'<p id="column-description">'+esc(columnHelp)+'</p>':render(data)}</div><footer class="modal-footer"><button type="button" class="button secondary">返回</button></footer>`;
 dialog.addEventListener('click',e=>{
  e.stopPropagation();
  if(e.target.closest('button'))dialog.close();
 });
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.getElementById('overlay-root').append(dialog);
 dialog.showModal();
 return dialog;
}
export function detailTable(data,index=0){
 const group=data.groups[index]||data.groups[0];
 const filter=group.search?`<label class="detail-filter"><input type="search" data-detail-search placeholder="${esc(group.search)}" aria-label="${esc(group.search)}"><output>${group.rows.length} 组</output></label>`:'';
 return `<section class="text-detail-view${data.overview?' ability-overview':''}${data.groups.some(g=>g.search)?' has-search':''}">${data.groups.length>1?`<nav aria-label="说明分类">${data.groups.map((g,i)=>`<button data-action="text-details-tab" data-index="${i}" aria-pressed="${i===index}">${esc(g.name)}</button>`).join('')}</nav>`:''}${filter}<div class="text-detail-scroll"><table><thead><tr><th>名称</th><th>说明</th></tr></thead><tbody>${group.rows.map(r=>`<tr${r[4]?` data-terms="${esc(r[4])}"`:''}><th scope="row">${esc(r[0])}</th><td>${data.overview&&r[3]?`<details><summary>${esc(cellText(r[2]))}</summary><p>${esc(cellText(r[3]))}</p></details>`:esc(cellText(r[2]))}</td></tr>`).join('')}</tbody></table></div></section>`;
}
