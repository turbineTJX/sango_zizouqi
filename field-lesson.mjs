// Session-only coaching. Never issue orders, acknowledge reports or inspect
// other factions' current troop counts. Persist nothing to the campaign.
import {scoutJourney} from './scouting-state.mjs';
import {intelligenceLabel} from './strategic-vision.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './road-network.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';

export function createFieldLesson(){
 let mission=null,phase='scout',reviewed=false,issued=false;
 function ordered(command,task){
  if(command.kind==='scout'&&phase==='scout'&&task){
   mission={id:task.id,home:command.cityId,target:command.target};
  }
  if(command.kind==='expedition'&&phase==='army'){issued=true;}
 }
 function cue(doc,{state:s,ui}){
  if(!s.campaign||s.finished||s.battle||ui.textDetails||s.campaign.allAI||ui.mode==='lobby')return;
  const c=s.campaign,own=playerFaction(s),find=q=>doc.querySelector(q);
  const step=(key,selector,stage,title,what,why,detail)=>['field-'+key,selector,stage,title,what,why,detail];
  const act=a=>'[data-action="'+a+'"]';
  const play='.turn-seal[data-action="campaign-begin"]:enabled';
  const destination=id=>id?mapNode(s,id)?.name+' · '+intelligenceLabel(s,id):'';
  const cities='.faction-navigation [data-action="map-quick-open"][data-kind="city"]';
  const close='.hall>header [data-action="close"]';
  if(ui.modal==='scouting'&&phase==='scout'){
   const submit=find(act('scout-dispatch'));
   if(!submit&&mission&&find('.scout-missions')&&mission.id===ui.scout?.dispatched)
    return step('sent','.scouting-screen [data-action="close"]',1,'斥候已出发','核对已付费用，关闭侦察。','斥候沿途带回情报，到达终点后负责人恢复待命。');
   if(!submit)return step('return','.scouting-screen [data-action="close"]',1,'核对在途任务','返回后可重新安排侦察。','已有任务不需要重复派遣。');
   const {city,officer,target}=submit.dataset;
   const pick=k=>find('.scout-option[data-field="'+k+'"]')?'.scout-options':'#scout-'+k;
   if(!city)return step('city',pick('city'),1,'选一座派出城','看可派人数与费用，选有空闲武将的城。','费用由派出城支付。选靠近目标的城可以缩短行程。');
   if(!officer)return step('officer',find('#scout-officer:disabled')?'#scout-city':pick('officer'),1,'谁去探路？',find('#scout-officer:disabled')?'本城无人可派，换一座城。':'选一位空闲武将，对比侦察方式。','正在办事的人可能要改派。想保留原安排，就换人或换城。');
   if(!target)return step('target',pick('target'),1,'探明前路','选一处想查探的终点，也可在地图上点选。','优先找守军不明的据点。行程越长，得到消息通常越晚。');
   if(submit.disabled)return step('blocked','#scout-readiness',1,'先解决派遣限制','核对下方原因，改选路线或派出城。','尚未派遣，调整预览不会扣金。');
   return step('send',act('scout-dispatch'),1,'这趟值得吗？','核对路线与城仓。确认派遣会实际付费。','点重选终点可比较另一条路线。遇到任职冲突时，先看清被打断的差事。',find('.scout-route')?.textContent+' · '+find('.scout-cost')?.textContent);
  }
  if(ui.modal==='campaign-picker'&&phase==='army'&&ui.officerPick?.task==='expedition'){
   const p=ui.officerPick,next=act('campaign-command-next'),ready=find(next+':enabled');
   if(p.step==='unit-select'){
    if(!ready&&!find('[data-command-army-unit]:enabled'))return step('empty',act('campaign-unit-list'),3,'没有可派的部队','先编制部队，或取消后换城。','武将需要领兵才能出征，编制会用到本城预备兵。');
    return step('units',ready?next:'tr:has([data-command-army-unit]:enabled)',3,'留多少兵守城？',ready?'查看留守兵力，满意后任命将领。':'勾选一支部队，观察出征与留守兵力。','选中只表示加入草案，取消不会派兵。留意城内还有多少部队可用。',p.selected.length+' 队入选');
   }
   if(p.step==='commanders')return step('roles',ready?next:'[data-expedition-role="leader"]',3,'谁来领军？','核对军团长、军师与可用军略，再选路线。','军师会影响可用军略。可以返回选队，换人后再检查任命。');
   if(p.step==='target')return step('route',ready?next:'.command-destination',3,'选一条能走的路',ready?'确认终点只进入复核，还未出兵。':'点地图上的据点，查看路线和所需天数。','先用己方据点练习调动。若去交战，先看探报日期和补给。',p.destination?destination(p.destination):mission?'曾查探 · '+mapNode(s,mission.target)?.name:'');
   if(p.step==='review'){
    return step('review',act('campaign-command-cancel'),4,'最后一次核对','看兵力、路线和携粮。只演练就取消，确认出征会正式下令。','情报记录的是当时的情况。路线或留守不合适，可以退回修改。',destination(p.destination));
   }
   if(p.step==='unit-review')return step('build',ready?next:act('campaign-unit-new'),3,'检查城内部队',ready?'核对编制，准备好后选择出征部队。':'点新增部队，先选主将。','本城编制和这次派出的队伍是两个选择。');
   if(p.step==='formation'&&!p.choosingMain)return step('formation',ready?next:'#command-readiness',3,'编好一支部队','选择兵种、分配兵力，核对费用后暂存。','暂存后还要选择哪些队伍出征。保留足够的守军。');
   return;
  }
  if(ui.modal==='council'){
   if(find('.hall-issues'))return;
   if(mission||phase==='army')return step('leave',close,2,'回到地图','关闭议事厅，核对当前命令。','关闭窗口不会推进日期。');
   if(find('.hall-reports'))return step('orders','.hall>header [data-action="council-orders"]',1,'安排一次侦察','看完奏报，打开本旬安排。','已有情报可能过时，动兵前先了解前路。');
   if(!find('.hall [data-action="scout-open"]'))return step('policy','.hall [data-action="council-section"][data-value="scout"]',1,'安排一次侦察','进入侦察方针。','拟案尚未执行。可在这里自行选人探路。');
   return step('open','.hall [data-action="scout-open"]',1,'安排一次侦察','打开派遣斥候，先比较路线。','预览不花钱，派遣才会下令。');
  }
  if(ui.modal||!isCampaignPlanning(s))return;
  if(phase==='scout'&&mission){
   const {home,target}=mission;
   const task=c.scouting.tasks.find(t=>t.faction===own&&t.id===mission.id);
   if(task){
    const remaining=scoutJourney(s,task.location,task.route,task.progress);
    const itinerary=mapNode(s,home)?.name+' → '+mapNode(s,target)?.name;
    return step('advance',play,2,task.paused?'侦察暂停':'等斥候回报','准备好后推进一旬，也可以先办其他事务。','派遣后不需要重复下令。行程可能跨旬，围城会打断侦察。',itinerary+(task.paused||!remaining?'':' · 还需 '+remaining.days+' 天'));
   }
   const prefix='personnel:scout:'+mission.id+':';
   const reports=c.activity.nodes.filter(n=>n.faction===own&&n.sourceId?.startsWith(prefix));
   const complete=reports.find(n=>n.phase==='SCOUT_COMPLETE');
   if(complete){
    const intel=reports.findLast(n=>n.phase==='SCOUT_INTEL');
    const link='.scout-turn-summary [data-list-detail]';
    const latest=c.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction===own);
    const current=latest?.result?.appointmentIds?.includes(complete.id)&&find(link)?.getClientRects().length;
    return step('report',current?link:cities,2,'探报送达 · '+mapNode(s,target)?.name,
     current?'打开本旬探报，核对观察日期，再决定是否筹划出征。':intel?.text||complete.text,
     '沿途发现不等于终点守军。视野消失后，记录不会随敌情变化。情报不足时可以暂缓。',destination(target));
   }
   mission=null;
  }
  if(phase==='scout')return step('start','.world-commands [data-action="council-open"]',1,'先探路，再动兵','进入议事厅，找一条需要侦察的路线。','也可以直接练出征。未经侦察的守军不能当作零人。');
  if(issued||reviewed)return step('done',cities,4,issued?'已下达出征令':'已撤回演练草案',issued?'核对命令后，再决定何时推进。':'这次预演没有派兵。可以换城再练。','核对出征前后的兵力与粮草，随时留意最新探报。');
  if(find('.city-command-grid [data-task="expedition"]'))return step('dispatch','.city-command-grid [data-task="expedition"]',3,'拟一份出征令','打开出征，先看可用部队。','进入选队不会直接派兵。');
  if(find('.map-selection-card [data-group="military"]'))return step('military','.map-selection-card [data-group="military"]',3,'拟一份出征令','展开这座城的军事命令。','出征使用本城部队和物资。');
  if(ui.mapDirectoryOpen&&ui.mapQuickKind==='city')return step('base','.map-quick-directory [data-kind="city"][data-action="map-quick-select"]',3,'选择出兵城','选择有驻军的己方城市。','可从侦察的出发地开始，也可另选靠近目标的城市。');
  return step('cities',cities,3,'选择出兵城','打开城市名册，找一座有驻军的城。','先比较出发地到目标的距离、驻军和粮食。');
 }
 return {cue,ordered,cancel(p){if(phase==='army'&&p?.task==='expedition'&&p.step==='review')reviewed=true;},army(){phase='army';reviewed=false;issued=false;}};
}
