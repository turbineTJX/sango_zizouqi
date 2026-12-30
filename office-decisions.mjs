import {loyaltyLoss} from './officer-bands.mjs';
import {CAREER_RULES as R} from './data/design/talent-loyalty.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {isAIControlled,isPlayerControlled,playerFaction} from './player-faction.mjs';
import {servingPeople} from './serving-people.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {isMainCity} from './city-classification.mjs';
import {isLord} from './faction-lord.mjs';
import {appointGovernor,governorDismissalLoss} from './campaign-personnel.mjs';
import {closeOffice} from './officer-career.mjs';
import {report} from './talent-search.mjs';
import {districtOf,districtOptions,governorInSeat,officeDays,officeKinds,officeName} from './district-governance.mjs';

export function officeConfirmation(s,{id,choice,peer},{faction=playerFaction(s),scheduled=false}={}){
 if(!isCampaignPlanning(s)||!(scheduled?isAIControlled(s,faction):isPlayerControlled(s,faction)))return {error:'只能在筹划时答复本方请命'};
 const pay=s.campaign.stipends[id],q=pay?.career.request,o=servingPeople(s).get(id);
 if(!o||o.faction!==faction||pay?.faction!==faction||!officeKinds.includes(q?.kind)||q.progress>=officeDays[q.kind])return {error:'此人已无待答复的请命'};
 const name=o.unit.name,live=districtOf(s,id);
 const data={id,choice,peer,opened:q.opened,kind:q.kind};
 if(choice==='decline'||choice==='recall'){
  if(!!live!==(choice==='recall'))return {error:'请重新核对当前任命'};
  const loss=Math.min(live?R.recallLoss:R.declineLoss,R.maximumLoss-q.loss,s.campaign.domestic.loyalty[id]??85);
  data.amount=loss;
  return {title:live?'收回都督职权':'婉拒请命',data,consequence:(live?'两城将恢复独立督办，'+name+'保留太守之职。':'婉拒'+name+'的“'+officeName[q.kind]+'”，现有职务不变。')+loyaltyLoss(s.campaign.domestic.loyalty[id]??85,loss)+'，'+R.repeatDays+'天内不再请示。'};
 }
 if(live)return {error:'此人已任都督'};
 const home=s.cities.find(c=>c.id===o.location&&c.owner===faction);
 if(!isMainCity(home)||!residentOfficer(s,id)||o.unit.scouting||o.unit.mission||s.campaign.domestic.orders.some(order=>order.officerIds.includes(id)))return {error:'须先回到本方主城并完成外派或待执行命令'};
 data.city=home.id;data.previous=home.governor;
 if(choice==='governor'&&q.kind==='governor'){
  if(home.governor===id)return {error:'已在本城担任太守'};
  if(districtOf(s,home.governor))return {error:'现任太守仍在督领两城，请先核对都督任期'};
  const old=servingPeople(s).get(home.governor)?.unit.name,loss=governorDismissalLoss(s,home);
  return {title:'任命太守',data,consequence:name+'出任'+home.name+'太守，须连续在任'+R.governorDays+'天。'+(old?'将替换'+old+(loss?'，其'+loyaltyLoss(s.campaign.domestic.loyalty[home.governor]??85,loss):'')+'，原太守的审批委托同时解除。':'')+'若有使臣委任，将一并解除。'};
 }
 if(choice!=='district'||q.kind!=='district'||home.id!==q.home)return {error:'请命与任命不符'};
 const target=districtOptions(s,home,id).find(c=>c.id===peer);
 if(!target)return {error:'两城须同属本方、接壤、未受围且未另授都督'};
 return {title:'委任都督',data,consequence:name+'兼督'+home.name+'与'+target.name+'，任满'+R.districtDays+'天。'+home.name+'保留七成督办，'+target.name+'可借八成，与当地太守择优。两城各自收支和审批。围城暂停，提前收权或撤换太守会降低忠诚。'};
}
export function respondToOffice(s,answer,options={}){
 const check=officeConfirmation(s,answer,options);
 if(check.error)return check.error;
 const {data}=check;
 if(Object.keys(data).some(k=>data[k]!==answer[k]))return '请命或任命已有变化，请重新核对';
 const {id,choice,peer,city}=data,faction=s.campaign.stipends[id].faction;
 const name=servingPeople(s).get(id).unit.name;
 if(choice==='governor'){
  const error=appointGovernor(s,city,id,{faction,scheduled:!!options.scheduled});
  if(error)return error;
  report(s,'office-start',id,name+'获任'+s.cities.find(c=>c.id===city).name+'太守。',faction);
 }else if(choice==='district'){
  s.campaign.districts.push({id,home:city,peer,faction,since:s.campaign.day});
  report(s,'office-start',id,name+'受命兼督'+s.cities.find(c=>c.id===peer).name+'，任期'+R.districtDays+'天。',faction);
 }else closeOffice(s,id,data.amount,name+(choice==='recall'?'的都督职权被收回':'的请命被婉拒'),report);
 return null;
}

// Reconsider only a petition in hand. No extra march is ordered to satisfy
// a title, and a ruling lord or a current regional governor is never displaced.
export function considerOffices(s,c,available){
 if(!isCampaignPlanning(s)||!isAIControlled(s,c.owner)||!isMainCity(c))return;
 const options={scheduled:true,faction:c.owner};
 const consider=(id,choice,peer)=>{
  const q=officeConfirmation(s,{id,choice,peer},options);
  if(!q.error)respondToOffice(s,q.data,options);
 };
 const id=c.governor,gov=governorInSeat(s,c);
 if(id&&gov&&s.campaign.stipends[id]?.career.request?.kind==='district'&&!districtOf(s,id)){
  const jobs=city=>s.campaign.domestic.assignments.filter(a=>a.cityId===city.id).length;
  const need=city=>Math.max(0,gov.politics*R.peerShare-(governorInSeat(s,city)?.politics||0))*jobs(city);
  const peer=districtOptions(s,c,id).sort((a,b)=>need(b)-need(a)||a.id.localeCompare(b.id))[0];
  if(peer&&need(peer)>gov.politics*(1-R.homeShare)*jobs(c))consider(id,'district',peer.id);
 }
 if(id&&(isLord(s,id,c.owner)||districtOf(s,id)||c.domestic.approvalGovernor))return;
 for(const u of available){
  if(s.campaign.stipends[u.id]?.career.request?.kind!=='governor'||u.id===id||gov&&u.politics+R.officeBonus<gov.politics)continue;
  consider(u.id,'governor');break;
 }
}
