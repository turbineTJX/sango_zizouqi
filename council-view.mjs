import {policyFields} from './council-policy.mjs';
import {canDraftCouncil} from './council-plan.mjs';
import {recentActivityReports} from './activity-nodes.mjs';
import {campaignTurn} from './campaign-calendar.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {awaitsPlayerReply} from './diplomatic-labels.mjs';
import {playerFaction} from './player-faction.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {domesticAlertsMarkup} from './domestic-feedback.mjs';
import {turnPlanBadge} from './turn-plan-view.mjs';
import {openingPlan} from './strategic-hud.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {prisonerLink} from './court-view.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>v.toLocaleString('zh-CN');
const person=id=>OFFICER_BY_ID[id]?.name||'君主';
const btn=(action,label,attr='')=>'<button type="button" data-action="'+action+'" '+attr+'>'+esc(label)+'</button>';
const choice=(action,label,value,selected)=>btn(action,label,'data-value="'+value+'" aria-pressed="'+(value===selected)+'"');
const portrait=(id,scene)=>'<span class="hall-art" data-art-portrait="'+esc(id)+'" data-art-scene="'+scene+'" aria-hidden="true"><span>'+esc(person(id).slice(-1))+'</span></span>';
const sections={
 military:['战略',['approach','goal'],'军团与兵力','本旬无军团调动或整补'],
 domestic:['内政',['domestic'],'各城委任','暂无内政委任'],
 people:['人事',['people'],'太守与调任','暂无太守任命或调任'],
 envoy:['外交',['envoy','partner'],'对外事务','暂无外交安排'],
 scout:['侦察',['scout'],'斥候行程','本旬无侦察任务']
};
export function councilReports(s){
 const turn=campaignTurn(s.campaign.day),recent=recentActivityReports(s);
 const offers=s.campaign.diplomacy.proposals.filter(p=>awaitsPlayerReply(s,p));
 const pending=s.campaign.activity.nodes.filter(n=>n.faction===playerFaction(s)&&n.category==='diplomacy'&&n.phase==='pending'&&
  offers.some(p=>p.id===n.result.proposalId&&p.version===n.result.version));
 return {pending,current:recent.filter(n=>campaignTurn(n.day)===turn),previous:recent.filter(n=>campaignTurn(n.day)<turn)};
}
function dispatches(s,reports){
 const groups=[['pending','待答复'],['current','本旬奏报'],['previous','上旬奏报']].filter(([key])=>reports[key].length);
 const body=groups.map(([key,label])=>{
  const events=reports[key];
  return '<section><h3>'+label+' · '+events.length+'</h3>'+domesticAlertsMarkup(s,events)+'</section>';
 }).join('');
 return '<div class="hall-reports">'+(body||'<p>暂无重要奏报</p>')+'</div>';
}
const field=(h,k)=>'<label>'+policyFields[k]+'<select data-council-key="'+k+'" '+(h.original?'disabled':'')+'>'+
 Object.entries(h.choices[k]).map(([v,l])=>'<option value="'+esc(v)+'" '+(h.terms[k]===v?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
function shortcuts(s,h){
 const planning=isCampaignPlanning(s)&&!s.finished;
 switch(h.section){
 case 'military':return btn('campaign-battles','战役记录');
 case 'people':return btn('faction-directory','人才名册','data-kind="officer"')+prisonerLink(s)+(planning?btn('treasure-open','宝物赏赐'):'');
 case 'domestic':return planning?btn('faction-domestic','统一委任'):'';
 case 'envoy':return btn(planning?'faction-diplomacy':'diplomacy-preview','外交详情');
 case 'scout':return planning?btn('scout-open','派遣斥候'):'';
 }
}
const changes=rows=>rows.filter(r=>r.change).length;
function orders(s,h){
 const [,keys,title,empty]=sections[h.section],rows=h.rows[h.section];
 return '<div class="hall-orders"><nav aria-label="五项方针">'+Object.entries(sections).map(([k,[name]])=>
  choice('council-section',name+(changes(h.rows[k])?' · '+changes(h.rows[k]):''),k,h.section)).join('')+'</nav>'+
  '<div class="hall-scroll">'+(h.manual?'':'<div class="hall-fields">'+keys.map(k=>field(h,k)).join('')+'</div>')+
  '<div class="hall-intent"><b>'+esc(h.summary)+'</b> '+esc(h.reason)+h.notes.map(n=>'<p>'+esc(n)+'</p>').join('')+'</div>'+
  '<div class="hall-sub"><h3>'+title+' · '+rows.length+'</h3><div>'+shortcuts(s,h)+'</div></div>'+
  (rows.length?'<ul>'+rows.map(r=>'<li><strong>'+esc(r.label)+'</strong><span>'+esc(r.where)+'</span><span>'+esc(r.what)+'</span>'+(r.change?'<em>拟</em>':'')+'</li>').join('')+'</ul>':'<p class="hall-empty">'+empty+'</p>')+
  '</div></div>';
}
function objections(h){
 const {issues,original,seat}=h;
 if(!original)return '<p>'+(h.manual?'各项现令已列入本旬安排。':'请定本旬方针。标「拟」的安排尚未下令，听议后由主公裁定。')+'</p>';
 if(!issues.length)return '<p>'+(seat.officers.length?'在座诸将皆无异议。':'暂无同席武将，由君主亲裁。')+'</p>';
 return '<div class="hall-issues">'+issues.map(({officerId,key,value,reason,status},i)=>{
  const attrs='data-index="'+i+'"';
  return '<article><div><strong>'+esc(person(officerId))+'</strong> · '+policyFields[key]+' <span>'+esc(original.choices[key][original.terms[key]])+' → '+esc(original.choices[key][value])+'</span></div>'+
   '<p>'+esc(reason)+'</p>'+(status?'<b>'+({rejected:'已驳回',accepted:'已批准',expired:'条件已变'})[status]+'</b>':
    btn('council-approve','批准',attrs)+btn('council-reject','驳回',attrs))+'</article>';
 }).join('')+'</div>';
}
function chamber(s,h,ui){
 const {id,place,officers}=h.seat,speaker=h.issues.find(i=>!i.status)?.officerId||id;
 const pending=h.issues.filter(i=>!i.status).length,accepted=h.issues.filter(i=>i.status==='accepted').length;
 const audience=officers.map(u=>'<div>'+portrait(u.id,'roster')+esc(u.name)+'</div>').join('');
 return '<aside class="hall-chamber"><div class="hall-stage">'+portrait(speaker,speaker===id?'domestic':'report-concern')+
  '<div><small>'+esc(place)+'</small><b>'+esc(person(speaker))+'</b></div></div>'+
  '<div class="hall-voices">'+objections(h)+'</div>'+
  (pending&&accepted?btn('council-remaining','驳回剩余 '+pending+' 条'):'')+
  (accepted||pending?btn('council-dismiss',accepted?'恢复原案 · 撤销 '+accepted+' 条批准':'全部驳回，依原案'):'')+
  '<div class="hall-seat">同席武将 · '+officers.length+'</div>'+(audience?'<div class="hall-audience">'+audience+'</div>':'')+
  '</aside><div class="hall-desk">'+orders(s,h)+
  (isCampaignPlanning(s)?'<div class="hall-direct"><span>手动办理</span>'+turnPlanBadge(s,ui)+openingPlan(s,ui)+'</div>':'')+'</div>';
}
function actions(s,h){
 if(h.reports)return btn('journal','全部日志')+btn('council-orders','查看安排','class="hall-primary"');
 if(h.manual)return (canDraftCouncil(s)?btn('council-draft','重新拟定'):'')+btn('close','返回地图','class="hall-primary"');
 const undecided=h.issues.some(i=>!i.status);
 return '<span class="hall-cost">拟动用　金 '+number(h.gold)+'　粮 '+number(h.grain)+'　余闲将 '+h.idle+'</span>'+
  btn('council-manual','放弃拟案，手动安排')+(h.original?btn('council-redraft','修改方针')+
  (undecided?'<span>请裁决异议</span>':btn('council-adopt','批准方案','class="hall-primary"')):btn('council-convene','听取异议','class="hall-primary"'));
}
export function councilMarkup(s,h,ui={}){
 const reports=councilReports(s),total=reports.current.length+reports.pending.length+reports.previous.length;
 return '<div class="modal-backdrop sovereign-council"><section class="hall" role="dialog" aria-modal="true" aria-labelledby="modal-title">'+
  '<header><div><h2 id="modal-title">议事厅</h2><span>'+esc(campaignDate(s))+' · '+(h.manual?'现令':h.original?'廷议':'拟案')+'</span></div>'+
  '<nav>'+choice('council-orders','本旬安排','orders',h.reports?'reports':'orders')+choice('council-reports','重要奏报 · '+total,'reports',h.reports?'reports':'orders')+'</nav>'+
  btn('close','×','aria-label="关闭议事厅"')+'</header>'+
  '<main>'+(h.reports?dispatches(s,reports):chamber(s,h,ui))+'</main>'+
  '<footer>'+actions(s,h)+'</footer></section></div>';
}
