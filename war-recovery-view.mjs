import {productionLoss,reliefPosts,warLabels,watchOfficers} from './war-recovery.mjs';
import {ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {playerFaction} from './player-faction.mjs';
import {completedBuildingHp,DURABLE_BUILDINGS} from './building-condition.mjs';
import {buildingSiteName} from './metropolitan-areas.mjs';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const jobs=Object.values(ACTIONS).filter(d=>d.kind==='restore');
const affected=c=>Object.keys(warLabels).some(k=>c.domestic.war[k]);
const weight=c=>Object.values(c.domestic.war).reduce((a,b)=>a+b,0);
const lossLabel=(c,key)=>warLabels[key]+' '+c.domestic.war[key]+(key==='disorder'?'点':'%');
export function recoveryNotice(s){
 const cities=s.cities.filter(c=>c.owner===playerFaction(s)&&affected(c)).sort((a,b)=>weight(b)-weight(a));
 if(!cities.length)return '';
 return '<div class="recovery-notice"><b>战后重建</b>'+cities.map(c=>'<button class="button secondary" data-action="affairs-city" data-town="'+esc(c.id)+'">'+esc(c.name)+' · 治安 '+c.order+' ›</button>').join('')+'</div>';
}
export function reliefHint(c,direction){
 const key=reliefPosts[direction],d=jobs.find(x=>x.value===key);
 if(!d||!c.domestic.war[key])return '';
 return '<p class="recovery-hint">'+lossLabel(c,key)+'。委任后可办理“'+d.name+'”，每次'+d.cost+'金，通常需'+d.days+'天。普通成功消除'+d.power+'点损失，按剩余损失封顶。武将会兼顾本城急务。</p>';
}
export function recoveryPanel(s,c){
 if(c.owner!==playerFaction(s))return '';
 const guards=watchOfficers(c,s);
 const watch=guards.length?'<details class="watch-list"><summary>轮值守备 · '+guards.length+' 人　'+guards.map(u=>esc(u.name)).join('、')+'</summary>驻城实兵轮值30天，计入任事，减轻战时治安损失与民户流离。优先安排久闲者，调离或另有职务时换人。轮值不计独立领军。</details>':'';
 const damaged=[];
 for(const [key,sites] of Object.entries(c.buildings))for(const [id,site]of Object.entries(sites)){
  const complete=completedBuildingHp(c,key,id);
  if(site.hp<complete)damaged.push((id===c.id?'':esc(buildingSiteName(s,id))+'·')+DURABLE_BUILDINGS[key].name+' '+site.hp+'/'+complete);
 }
 if(!affected(c))return (damaged.length?'<p class="recovery-hint">受损设施　'+damaged.join('　')+'。委任所属方向的负责人办理修缮，城防由军务负责。</p>':'')+watch;
 const effects=[['gold','金'],['grain','粮'],['manpower','兵源']].map(([k,name])=>name+' −'+productionLoss(c,k)+'%').join('　');
 const cards=jobs.filter(d=>c.domestic.war[d.value]>0).map(d=>{
  const active=s.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.action?.key===d.id);
  const plan=active?(active.action.paused?'已暂停':'在办 · 余'+active.action.remaining+'天'):d.cost+'金 · '+d.days+'天';
  return '<button class="recovery-card" data-action="domestic-direction-open" data-town="'+esc(c.id)+'" data-direction="'+d.direction+'"><strong>'+d.name+' ›</strong><span>'+lossLabel(c,d.value)+'</span><small>'+DIRECTIONS[d.direction]+' · '+plan+'</small></button>';
 }).join('');
 return '<section class="war-recovery"><header><b>战后重建　治安 '+c.order+'</b><span>民生损失　'+effects+'</span></header><div class="recovery-options">'+cards+'</div>'+
  (damaged.length?'<p>受损设施　'+damaged.join('　')+'</p>':'')+
  '<p>点击事务委任负责人。重建可与修城同时进行，设施损坏还会降低产出。</p></section>'+watch;
}
