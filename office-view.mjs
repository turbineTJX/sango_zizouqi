import {capacityLine} from './visual-metrics.mjs';
import {loyaltyText} from './officer-bands.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {isPlayerControlled,playerFaction} from './player-faction.mjs';
import {servingPeople} from './serving-people.mjs';
import {officeConfirmation} from './office-decisions.mjs';
import {districtOptions,districtOf,districtState,officeDays,officeKinds,officeName} from './district-governance.mjs';
import {supervisionProfile} from './governor-supervision.mjs';
import {CAREER_RULES as R} from './data/design/talent-loyalty.mjs';
import {ACTIONS} from './domestic-designs.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=(s,id)=>s.cities.find(c=>c.id===id)?.name||'原驻地';
function supervisionExample(s,trial,city){
 const a=s.campaign.domestic.assignments.find(x=>x.cityId===city.id&&x.action&&!x.action.paused);
 const work=a?.action||{key:'fair'};
 const score=view=>supervisionProfile(view,city,a?.officerId,work)?.points||0;
 return esc(city.name)+' · '+(a?esc(ACTIONS[work.key].name):esc(ACTIONS.fair.name)+'示例')+'　'+score(s)+' → '+score(trial)+' 点';
}

export function officePanel(s,id){
 const pay=s.campaign.stipends[id],o=servingPeople(s).get(id),q=pay?.career.request;
 if(!o||o.faction!==playerFaction(s)||pay?.faction!==o.faction||!officeKinds.includes(q?.kind))
  return {title:'武将请命',body:'这份请命已结束。'};
 const home=s.cities.find(c=>c.id===o.location&&c.owner===o.faction),d=districtOf(s,id);
 const today=s.campaign.day,needed=officeDays[q.kind];
 const readOnly=!isCampaignPlanning(s)||!isPlayerControlled(s,o.faction);
 function button(choice,label,peer){
  if(readOnly)return '';
  return '<button class="button '+(choice==='decline'||choice==='recall'?'secondary':'primary')+'" data-action="office-answer" data-id="'+esc(id)+'" data-choice="'+choice+'"'+(peer?' data-peer="'+esc(peer)+'"':'')+'>'+esc(label)+'</button>';
 }
 const rows=[];
 const add=(title,info,button='')=>rows.push('<div class="office-choice"><div><b>'+title+'</b><small>'+info+'</small></div>'+button+'</div>');
 let explanation='';
 if(q.progress>=needed)explanation=pay.arrears?'差事已办满，待补清欠薪后核定。':'差事已办满，待旬末核定。';
 else if(q.kind==='command'){
  explanation='须任军团长，本人有兵，全军至少'+R.commandTroops+'人。行军、在外驻防或交战累计'+R.commandDays+'天。军师、普通部将、原地待命和未执行的军令不计。';
  const here=home&&!o.army&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting;
  add(here?esc(home.name)+'出征':'军团任命','编组时选入'+esc(o.unit.name)+'，并在任命时选为军团长。结合实际战事决定何时出兵。',
   here&&!readOnly?'<button class="button primary" data-action="campaign-pick" data-task="expedition" data-town="'+esc(home.id)+'">筹划出征</button>':'');
 }else if(q.kind==='governor'){
  explanation='须在同一座主城连续担任太守'+R.governorDays+'天。离任或换城重新计算。升阶和临时挂名不能代替履职。';
  const check=officeConfirmation(s,{id,choice:'governor'});
  add(home?esc(home.name)+'太守':'主城太守',home?.governor===id?'已在任，继续留任即可。':esc(check.error||check.consequence),check.error?'':button('governor','任命太守'));
 }else{
  explanation='督领'+R.districtDays+'天，本城保留七成督办。邻城借八成，与当地太守择优。两城各管审批和钱粮，受围停计，失城或通路易主则解任。';
  if(d){
   add(esc(name(s,d.home))+'、'+esc(name(s,d.peer))+' · '+({active:'在任',paused:'暂停',lost:'辖区已失',removed:'太守已离任'})[districtState(s,d)],
    '提前收权保留太守职位，会降低忠诚。',button('recall','收回职权'));
  }else{
   const peers=home?.id===q.home?districtOptions(s,home,id):[];
   if(!peers.length)add('暂无可兼督的邻城','须留任原城太守，两座主城相连、同属本方、均未被围，且未授予其他都督。');
   else{
    explanation+=' 以下为每日督办点数，按首件在办事务或交情泛泛的示例估算。';
    for(const peer of peers){
     const trial={...s,campaign:{...s.campaign,districts:[...s.campaign.districts,{home:home.id,peer:peer.id,id,faction:o.faction,since:today}]}};
     add(esc(home.name)+'兼督'+esc(peer.name),supervisionExample(s,trial,home)+'<br>'+supervisionExample(s,trial,peer),button('district','委任都督',peer.id));
    }
   }
  }
 }
 if(!d&&q.progress<needed){
  const answer=officeConfirmation(s,{id,choice:'decline'});
  add('暂不授职','久候'+R.tolerance+'天可能开始扣忠诚。'+(q.loss?'忠诚已有所下降。':'')+'婉拒后'+R.repeatDays+'天内不再请示。',answer.error?'':button('decline',answer.data.amount?'婉拒 · 忠诚下降':'婉拒'));
 }
 const title=esc(o.unit.name)+' · '+officeName[q.kind];
 return {title,body:'<section class="office-petition"><strong>已请命 '+(today-q.opened)+' 天　履职 '+q.progress+' / '+needed+' 天　忠诚 '+loyaltyText(s.campaign.domestic.loyalty[id]??85)+'</strong>'+capacityLine(q.progress,needed)+'<p>'+explanation+'</p>'+rows.join('')+(readOnly?'<p>只能在本方筹划时答复。</p>':'')+'</section>'};
}
