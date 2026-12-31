// The lesson only reads rendered, player-visible information. Normal handlers
// own the campaign, orders and saves, even when the player takes a shortcut.
const tasks={
 scenario:[1,'选一方诸侯','推荐官渡风云，也可以换剧本。','剧本决定起始版图。官渡的曹操有多座城，适合练习全势力委任。'],
 ruler:[1,'选一方诸侯','选择君主，查看他的城池与人才。','城多要管的岗位也多。人手有限时，补缺顺序会影响谁先得到人手。'],
 observer:[1,'亲自执政','取消观战才能亲自委任。','保持观战也能开局，届时结束实习。'],
 begin:[1,'接掌势力','开始游戏会更新普通模式自动存档。','这是正式对局。要保留旧进度，请先返回并另存旧局。'],
 domestic:[2,'给各城派人','进入议事厅，筹划时日期不动。','这次先练手动委任。也可以按自己的方针听取异议、批准整套方案。'],
 orders:[2,'给各城派人','查阅奏报后，切回本旬安排。','奏报记录已经发生的事，本旬安排决定接下来做什么。'],
 policy:[2,'给各城派人','选择内政，找出哪些岗位缺人。','标“拟”的安排还没执行。手动委任会保留你的实际安排。'],
 staff:[2,'给各城派人','打开统一委任，先看各方向的缺口。','这里先查看各城的岗位覆盖情况。打开列表不会派人。'],
 priority:[2,'决定先补哪一类空缺','筹金选商业，备粮选农业，补兵选军务。点选即保存顺序，也可直接委任。','选择立即保存顺序，统一委任才派人。各城分别补缺，人手不足时优先考虑排在前面的方向。'],
 appoint:[2,'给各城派人','统一委任会按顺序补缺。','只有当地有人可派、岗位有事可做才会补上。也可以改选其他方向。'],
 'staff-close':[2,'核对任职结果','核对各方向覆盖城数，返回议事厅。','先看哪些城市还缺人。任职不等于已有产出，要等时间推进。'],
 'hall-close':[2,'核对任职结果','手动安排已保留，返回地图。','此时还可以调整命令。关闭议事厅不会替你推进日期。'],
 turn:[3,'检验这一旬的安排','点进行，结束筹划并推进十天。','如果武将提出要花钱的事务，先核对费用再决定同意或暂缓。'],
 harvest:[4,'这一旬真正攒下了多少？','展开收获，找出城仓净变化。','入库只算收入。要判断钱粮能否支撑军队，还得扣掉消耗。'],
 result:[4,'首旬实习完成','查看净变化，再决定下一旬的重心。','净增减包含全势力各项收支，不能全部归功于一次委任。若粮草减少，可先核对各城预算。']
};

export function firstTurnCue(doc,id,base,chosen){
 const find=s=>doc.querySelector(s);
 const cue=(key,selector,detail)=>[key,selector,...tasks[key],detail];
 if(id==='scenarios'){
  const preferred='.scenario-ribbon[data-scenario="guandu-200"]';
  return cue('scenario',find(preferred)?preferred:'.scenario-ribbon');
 }
 if(id==='factions'){
  if(find('#national-observer:checked'))return cue('observer','#national-observer');
  if(find('[data-action="launch-national"]:enabled'))return cue('begin','[data-action="launch-national"]');
  const cao='.ruler-strip [data-faction="cao"]';
  return cue('ruler',find(cao)?cao:'.ruler-strip button');
 }
 if(id==='map'&&find('.harvest-strip')){
  if(!find('.harvest-strip[open]'))return cue('harvest','.harvest-strip>summary');
  if(!find('.harvest-net dd'))return;
  // Compare one stock with its own income. Do not attribute the whole
  // treasury change to one appointment or add unlike resources together.
  const stocks=[...doc.querySelectorAll('.harvest-net dd')];
  const index=Math.max(0,stocks.findIndex(el=>el.classList.contains('is-negative')));
  const name=['金','粮','预备兵'][index];
  const gross=doc.querySelectorAll('.harvest-totals b')[index]?.textContent;
  const net=stocks[index].textContent;
  const result=cue('result','.harvest-net',`${name}入库 ${gross}　净变化 ${net}`);
  if(stocks[index].classList.contains('is-negative'))result[4]=`本旬${name}的支出超过收入。下一旬先查各城收支预算，再决定怎么补缺。`;
  return result;
 }
 if(!base||!tasks[base[0]])return;
 const [key,selector]=base;
 const selected=find('.staffing-summary [data-direction][aria-pressed=true]');
 const name=selected?.querySelector('b')?.textContent;
 if(key==='appoint'&&selected){
  if(!chosen)return cue('priority','.staffing-summary [role=group]','当前优先 · '+name);
  return cue(key,selector,name+'优先 · '+selected.querySelector('span').textContent+'已覆盖');
 }
 if(key==='staff-close'){
  const count=find('.staffing-summary [role=status] b')?.textContent;
  return cue(key,selector,'已委任 '+count+' 人'+(name?' · '+name+' '+selected.querySelector('span').textContent:''));
 }
 return cue(key,selector);
}

export function lessonAdvice(card,cue,independent){
 const [key,,stage,title,instruction,why,detail]=cue;
 card.classList.add('turn-lesson');
 card.innerHTML='<header><span></span><div aria-hidden="true"></div></header><strong></strong><b></b><p role="status"></p><section hidden></section><footer><button type="button" data-guide-action="reason" aria-expanded="false">为什么</button><button type="button" data-guide-action="guidance"></button><button type="button" data-guide-action="skip"></button></footer>';
 const field=key.startsWith('field-')||card.parentElement.hasAttribute('data-field');
 card.querySelector('header span').textContent=(field?'军事实习':'首旬实习')+' · '+stage+'/4';
 card.querySelector('header div').innerHTML=[1,2,3,4].map(n=>'<i'+(n<=stage?' class="filled"':'')+'></i>').join('');
 card.querySelector('strong').textContent=title;
 if(card.parentElement.hasAttribute('data-map-coach')){
  card.querySelector('header').insertAdjacentHTML('beforeend','<button type="button" data-guide-action="move" aria-label="移动实习提示">移开</button>');
 }
 const line=card.querySelector('b');
 line.hidden=!detail;line.textContent=detail||'';
 const text=card.querySelector('p');
 text.textContent=instruction;
 card.querySelector('section').textContent=why;
 card.querySelector('[data-guide-action=skip]').textContent=key==='result'?'自由执政':'结束实习';
 const control=card.querySelector('[data-guide-action=guidance]');
 const branch={result:['field','军事实习'],'field-start':['army','直接练出征'],'field-report':['army','筹划出征'],'field-done':['army','再练一次']}[key];
 if(branch){
  control.dataset.guideAction=branch[0];control.textContent=branch[1];
  card.parentElement.removeAttribute('data-solo');return;
 }
 control.hidden=['begin','observer'].includes(key);
 control.textContent=independent?'给我指路':'自己试试';
 const solo=independent&&!control.hidden;
 text.hidden=solo;
 card.parentElement.toggleAttribute('data-solo',solo);
}
