// The lesson only reads rendered, player-visible information. Normal handlers
// own the campaign, orders and saves, even when the player takes a shortcut.
import {metricLabel} from './visual-metrics.mjs';
const tasks={
 scenario:[1,'选择剧本','推荐「官渡风云」。','剧本决定初始版图。曹操治下城池众多，可统一委任各城官员。'],
 ruler:[1,'选择君主','选择势力，查阅城池与人才。','各城从本地选派武将。人手不足时，优先补齐排在前列的职缺。'],
 observer:[1,'观战模式','取消观战后可亲自委任。','以观战模式开局将结束指引。'],
 begin:[1,'接掌势力','开始游戏将更新普通模式自动存档。','如需保留原有进度，请返回原对局另行存档。'],
 domestic:[2,'筹议内政','进入议事厅，查阅本旬安排。','筹议期间日期不变。可批准拟案，也可自行委任。'],
 orders:[2,'筹议内政','切换至「本旬安排」。','奏报记载已发生的军政事务，本旬安排列出待决事项。'],
 policy:[2,'查核职缺','选择「内政」，查阅各城职缺。','标有「拟」的安排尚未执行。'],
 staff:[2,'查核职缺','打开「统一委任」，查看各城任职情况。','查看名单不会变更现职。'],
 priority:[2,'委任顺序','选择优先方向，立即保存顺序。','商业筹金，农业备粮，军务补兵。执行统一委任后，各城按顺序补缺。'],
 appoint:[2,'统一委任','按当前顺序补齐各城职缺。','仅在本城有合适人选且该职有事务可办时委任。'],
 'staff-close':[2,'委任结果','核对仍有职缺的城池，返回议事厅。','任职后须推进日期，方可结算收益。'],
 'hall-close':[2,'委任已生效','返回地图。','关闭议事厅不会推进日期，仍可调整命令。'],
 turn:[3,'推进一旬','选择「进行」，推进十天。','遇到需拨款的提案，可核对费用后批准或暂缓。'],
 harvest:[4,'本旬收支','展开「收获」，查阅城仓净变化。','入库仅计收入，净变化已扣除支出。'],
 result:[4,'首旬结算','据本旬盈亏调整下旬方针。','净变化计入全势力各项收支，委任仅影响其中一部分。']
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
  if(!find('.harvest-strip[open]'))return cue('harvest',find('.harvest-reopen')?'.harvest-reopen':'.harvest-strip>summary');
  if(!find('.harvest-change b'))return;
  // Compare one stock with its own income. Do not attribute the whole
  // treasury change to one appointment or add unlike resources together.
  const stocks=[...doc.querySelectorAll('.harvest-change b')];
  const index=Math.max(0,stocks.findIndex(el=>el.classList.contains('is-negative')));
  const name=['金','粮','预备兵'][index];
  const gross=doc.querySelectorAll('.harvest-totals b')[index]?.textContent;
  const net=stocks[index].textContent;
  const result=cue('result','.harvest-ledger',[[name,gross,'入库'],[name,net,'净变化']]);
  if(stocks[index].classList.contains('is-negative'))result[4]=`本旬${name}的支出超过收入。可查阅各城预算。`;
  return result;
 }
 if(!base||!tasks[base[0]])return;
 const [key,selector]=base;
 const selected=find('.staffing-summary [data-direction][aria-pressed=true]');
 const name=selected?.querySelector('b')?.textContent;
 if(key==='appoint'&&selected){
  if(!chosen)return cue('priority','.staffing-summary [role=group]',name+'优先');
  return cue(key,selector,name+'优先');
 }
 if(key==='staff-close'){
  const count=find('.staffing-summary [role=status] b')?.textContent;
  return cue(key,selector,'已委任 '+count+' 人');
 }
 return cue(key,selector);
}

export function lessonAdvice(card,cue,independent){
 const [key,,stage,title,instruction,why,detail]=cue;
 card.classList.add('turn-lesson');
 card.innerHTML='<header><span></span><div role="progressbar" aria-label="指引进度" aria-valuemin="0" aria-valuemax="4"></div></header><strong></strong><b></b><p role="status"></p><section hidden></section><footer><button type="button" data-guide-action="reason" aria-expanded="false">规则说明</button><button type="button" data-guide-action="guidance"></button><button type="button" data-guide-action="skip"></button></footer>';
 const field=key.startsWith('field-')||card.parentElement.hasAttribute('data-field');
 card.querySelector('header span').textContent=(field?'军事指引':'内政指引');
 card.querySelector('header div').setAttribute('aria-valuenow',stage);
 card.querySelector('header div').innerHTML=[1,2,3,4].map(n=>'<i'+(n<=stage?' class="filled"':'')+'></i>').join('');
 card.querySelector('strong').textContent=title;
 if(card.parentElement.hasAttribute('data-map-coach')){
  card.querySelector('header').insertAdjacentHTML('beforeend','<button type="button" data-guide-action="move" aria-label="移动指引">换边</button>');
 }
 const line=card.querySelector('b');
 line.hidden=!detail;
 if(Array.isArray(detail)){
  for(const [label,value,caption] of detail){
   const row=card.ownerDocument.createElement('span');
   row.innerHTML=metricLabel(label);
   const amount=card.ownerDocument.createElement('span');
   amount.textContent=(caption?caption+' ':'')+value;
   row.append(amount);
   line.append(row);
  }
 }else line.textContent=detail||'';
 const text=card.querySelector('p');
 text.textContent=instruction;
 card.querySelector('section').textContent=why;
 card.querySelector('[data-guide-action=skip]').textContent='结束指引';
 const control=card.querySelector('[data-guide-action=guidance]');
 const branch={result:['field','军事指引'],'field-start':['army','跳过侦察'],'field-report':['army','筹划出征'],'field-done':['army','重新筹划']}[key];
 if(branch){
  control.dataset.guideAction=branch[0];control.textContent=branch[1];
  card.parentElement.removeAttribute('data-solo');return;
 }
 control.hidden=['begin','observer'].includes(key);
 control.textContent=independent?'显示提示':'隐藏提示';
 const solo=independent&&!control.hidden;
 text.hidden=solo&&!['turn','priority','field-send','field-review','field-blocked'].includes(key);
 card.parentElement.toggleAttribute('data-solo',solo);
}
