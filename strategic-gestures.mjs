// Pointer state belongs to the visible panel. Only a completed gesture may
// change a draft. Normal clicks and keyboard activation keep their own path.
const choiceSelector='input[type=checkbox]:is([data-command-army-unit],[data-personnel-choice])';
const idOf=input=>input.dataset.commandArmyUnit||input.dataset.personnelChoice;
const rowChoice=el=>el?.closest('tr')?.querySelector(choiceSelector);
const range=(a,b)=>{
 const choices=[...a.closest('tbody').querySelectorAll(choiceSelector)];
 const start=choices.indexOf(a),end=choices.indexOf(b);
 return choices.slice(Math.min(start,end),Math.max(start,end)+1).filter(el=>!el.disabled);
};

function selectionDrag(input,selection){
 const adding=!input.checked,body=input.closest('tbody');
 let marked=[];
 function clear(){
  for(const row of marked)row.classList.remove('range-add','range-remove','range-invalid');
  marked=[];
 }
 return {
  clear,
  preview(target){
   clear();
   const last=rowChoice(target);
   if(!last||last.closest('tbody')!==body)return {error:'请在同一张表内松开'};
   const items=range(input,last),result=selection(items.map(idOf),adding);
   if(!result)return {error:'当前无法选择'};
   marked=items.map(el=>el.closest('tr'));
   for(const row of marked)row.classList.add(result.error?'range-invalid':adding?'range-add':'range-remove');
   return result;
  }
 };
}

function moveDrag(source,container,selector,describe){
 const rows=[...container.querySelectorAll(selector)];
 const options=new Map(rows.map(row=>[row,describe(row)]));
 for(const [row,option] of options)row.classList.add(option.error?'drop-blocked':'drop-allowed');
 let previous=null;
 return {
  clear(){for(const row of rows)row.classList.remove('drop-allowed','drop-blocked','drop-here','insert-after','insert-before');},
  preview(target){
   const row=target?.closest(selector);
   previous?.classList.remove('drop-here','insert-after','insert-before');
   previous=null;
   if(!options.has(row))return {error:'移回高亮区域，或松开取消'};
   previous=row;
   const result=options.get(row);
   row.classList.add('drop-here');
   if(!result.error&&source.matches('.priority-row'))row.classList.add(rows.indexOf(row)>rows.indexOf(source)?'insert-after':'insert-before');
   return result;
  }
 };
}

export function installStrategicGestures(root,{appointment,priority,selection,treasure,showError}){
 let pending=null,suppressClick=null,anchor=null;
 const attached=el=>root.contains(el)&&!el.closest('[inert]')&&el.checkVisibility();
 function start(el){
  const item=el.closest('.treasure-choices button:enabled');
  if(item)return ()=>{
   const targets=treasure(item.dataset.id);
   return moveDrag(item,item.closest('.treasure-panel'),'.task-candidate-list tbody tr:has([data-assignment-choice])',row=>targets(row.querySelector('[data-assignment-choice]').dataset.assignmentChoice));
  };
  const officer=el.closest('[data-drag-officer]');
  if(officer)return ()=>moveDrag(officer,officer.closest('.domestic-directions'),'.domestic-direction',row=>appointment(officer.dataset.dragOfficer,row.dataset.direction));
  const priorityRow=el.closest('.priority-row[data-reorder]');
  if(priorityRow&&!el.closest('button'))return ()=>moveDrag(priorityRow,priorityRow.parentElement,'.priority-row',row=>priority(priorityRow.dataset.priorityDirection,row.dataset.priorityDirection));
  const input=el.closest('[data-range-selection] td:first-child')?.querySelector(choiceSelector);
  if(input&&!input.disabled&&selection())return ()=>selectionDrag(input,selection);
 }
 function stop(commit=false){
  const drag=pending;if(!drag)return;
  pending=null;
  if(!drag.mode)return;
  suppressClick=drag.pointer;
  drag.mode.clear();
  drag.tip.remove();
  drag.el.classList.remove('gesture-source');
  if(drag.el.hasPointerCapture(drag.pointer))drag.el.releasePointerCapture(drag.pointer);
  if(commit&&attached(drag.el)&&!drag.result?.error)drag.result?.apply?.();
 }
 function update(event){
  const drag=pending;
  if(!drag||event.pointerId!==drag.pointer)return;
  if(!attached(drag.el)){stop();return;}
  const {clientX:x,clientY:y}=event;
  if(!drag.mode){
   if(Math.hypot(x-drag.x,y-drag.y)<6)return;
   drag.mode=drag.begin();
   drag.el.setPointerCapture(drag.pointer);
   drag.el.classList.add('gesture-source');
   drag.tip=document.createElement('div');
   drag.tip.className='strategic-drag-tip';
   document.body.append(drag.tip);
  }
  const tip=drag.tip,result=drag.mode.preview(document.elementFromPoint(x,y));
  drag.result=result;
  tip.classList.toggle('invalid',!!result.error);
  tip.textContent=result.error||result.label;
  tip.style.left=Math.max(4,Math.min(x+16,innerWidth-tip.offsetWidth-8))+'px';
  tip.style.top=(y+tip.offsetHeight+24<innerHeight?y+16:y-tip.offsetHeight-12)+'px';
 }
 root.addEventListener('pointerdown',event=>{
  if(pending||event.button!==0||!event.isPrimary||!attached(event.target))return;
  const begin=start(event.target);
  if(begin)pending={begin,el:event.target,x:event.clientX,y:event.clientY,pointer:event.pointerId};
 });
 window.addEventListener('pointerdown',()=>{suppressClick=null;if(pending)stop();},true);
 window.addEventListener('pointermove',update,true);
 window.addEventListener('pointerup',event=>{
  if(event.pointerId!==pending?.pointer)return;
  if(pending.mode)update(event);
  stop(true);
 },true);
 for(const name of ['pointercancel','lostpointercapture'])window.addEventListener(name,event=>{
  if(event.pointerId===pending?.pointer)stop();
 },true);
 window.addEventListener('blur',()=>stop());
 root.addEventListener('dragstart',event=>{if(pending)event.preventDefault();});
 window.addEventListener('keydown',event=>{
  if(!pending)return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();stop();}
 },true);
 window.addEventListener('click',event=>{
  if(suppressClick!==null&&event.detail&&event.pointerId===suppressClick){
   suppressClick=null;event.preventDefault();event.stopImmediatePropagation();
  }
 },true);
 // The game rerenders the table after a change. Keep a stable identity local
 // to this draft and resolve the interval in the current filtered sort order.
 function extend(event,input){
  const draft=selection();
  if(!draft||input.disabled)return;
  const first=anchor?.draft===draft&&[...input.closest('tbody').querySelectorAll(choiceSelector)].find(el=>idOf(el)===anchor.id);
  if(!event.shiftKey||!first||first===input){anchor={draft,id:idOf(input)};return;}
  event.stopImmediatePropagation();
  const result=selection(range(first,input).map(idOf),first.checked);
  function apply(){
   if(result.error)showError(result.error);
   else result.apply();
  }
  // Cancelling a checkbox click restores its old value *after* synchronous
  // rendering. Handle the native change once, instead of fighting that reset.
  if(event.type==='click'){
   input.addEventListener('change',change=>{
    change.stopImmediatePropagation();
    input.checked=draft.selected.includes(idOf(input));
    apply();
   },{once:true});
  }else{event.preventDefault();apply();}
 }
 root.addEventListener('click',event=>{
  if(event.target.matches(choiceSelector)&&event.target.closest('[data-range-selection]'))extend(event,event.target);
 },true);
 root.addEventListener('keydown',event=>{
  if(event.key===' '&&event.shiftKey&&event.target.matches(choiceSelector))extend(event,event.target);
 },true);
 return ()=>stop();
}
