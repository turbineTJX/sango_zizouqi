import {peachBattleDraft} from './peach-battle.mjs';
import {nationalWorld,registerCustomScenario,campaignDate} from './national-scenarios.mjs';
import {newCampaign,beginExecution,advanceCampaignDay} from './strategic-campaign.mjs';
import {CAMPAIGN_TIME} from './campaign-calendar.mjs';
import {domesticPriority,setDomesticPriority,fillFactionAppointments} from './faction-affairs.mjs';
import {ACTIONS,DIRECTIONS,pendingDomesticProposals} from './domestic.mjs';
import {harvestStocks,RESOURCE_KEYS} from './harvest-summary.mjs';
import {withOfficerLibrary} from './officer-catalog.mjs';

const home='town-5',enemy='town-4',own='force-2',opponent='force-29';
const priorities=['commerce','agriculture','military'];

// Run in the lesson's own worker. The scenario registry belongs to that worker
// and disappears with it. Only the opening rosters are shared with the battle.
function opening(){
 const draft=peachBattleDraft(),sourceScenario='all-heroes-251';
 const stationed=(team,cityId,faction)=>team.map(({id,type,troops,level})=>({
  id,type,troops,level,state:'serving',cityId,faction
 }));
 const id=registerCustomScenario({
  format:'sango-scenario',version:2,id:'scenario:peach-affairs',sourceScenario,
  name:'平原起兵',year:184,month:1,day:1,level:5,kind:'fictional',
  factions:[own,opponent],
  forces:[
   {id:own,name:'刘备',color:'#744893',leaderId:draft.ownTeamRoles.leader,capitalId:home},
   {id:opponent,name:'黄巾军',color:'#936b48',leaderId:draft.enemyTeamRoles.leader,capitalId:enemy}
  ],
  cities:nationalWorld(sourceScenario).cities.map(({id})=>({
   id,owner:id===home?own:id===enemy?opponent:'neutral'
  })),
  officers:[...stationed(draft.ownTeam,home,own),...stationed(draft.enemyTeam,enemy,opponent)]
 });
 // The same seed lets players compare priorities under the same conditions.
 return newCampaign(18422,id,own);
}

const resources=read=>Object.fromEntries(RESOURCE_KEYS.map(key=>[key,read(key)]));
export function createPeachAffairs(){
 let state=withOfficerLibrary(undefined,opening),receipt=null;
 const order=[...domesticPriority(state)];
 const openingTroops=new Map(state.cities.find(c=>c.id===home).units.map(u=>[u.id,u.troops]));
 const assignments=()=>state.campaign.domestic.assignments.filter(a=>a.cityId===home);
 function snapshot(){
  const city=state.cities.find(c=>c.id===home),priority=domesticPriority(state)[0];
  const results=receipt?state.campaign.activity.nodes.filter(n=>receipt.appointmentIds?.includes(n.id)&&n.key):[];
  const people=assignments().map(({officerId:id,direction})=>{
   const event=results.find(n=>n.officerId===id),unit=city.units.find(u=>u.id===id);
   return {id,name:unit.name,spent:event?.result?.spent??0,troops:unit.troops,reinforced:unit.troops-openingTroops.get(id),direction,label:DIRECTIONS[direction],
    result:ACTIONS[event?.key]?.name||'',detail:event?.text||''};
  });
  return {
   city:city.name,day:state.campaign.day,date:campaignDate(state),priority,priorityLabel:DIRECTIONS[priority],
   appointed:people.length>0,advanced:!!receipt,people,stocks:harvestStocks(state),shortage:!!city.budget.warning,
   income:resources(key=>receipt?receipt.recurring[key]+receipt.work[key]:0),
   net:resources(key=>receipt?.net[key]??0)
  };
 }
 function select(key){
  if(!priorities.includes(key))throw Error('请选择商业、农业或军务');
  if(assignments().length)throw Error('本旬已经委任');
  const error=setDomesticPriority(state,[key,...order.filter(k=>k!==key)]);
  if(error)throw Error(error);
  return snapshot();
 }
 function appoint(){
  if(assignments().length)return snapshot();
  const {count,error}=withOfficerLibrary(state.officerLibrary,()=>fillFactionAppointments(state));
  if(!count)throw Error(error||'平原暂无可委任的人选');
  return snapshot();
 }
 function advance(){
  if(receipt)return snapshot();
  if(!assignments().length)throw Error('请先统一委任');
  // Only publish a completed turn. A new decision or stalled day must not
  // silently skip a player choice, retry forever, or award a partial receipt.
  const next=structuredClone(state);
  const error=withOfficerLibrary(next.officerLibrary,()=>beginExecution(next));
  if(error)throw Error(error);
  for(let i=0;i<CAMPAIGN_TIME.daysPerTurn;i++){
   if(pendingDomesticProposals(next).length)throw Error('平原有待审批的内政提案');
   const day=next.campaign.day;
   advanceCampaignDay(next);
   if(next.campaign.day!==day+1)throw Error('本旬遇到待处理的军情');
  }
  const record=next.campaign.activity.nodes.find(n=>n.phase==='harvest'&&n.faction===next.campaign.playerFaction);
  if(!record||next.campaign.phase!=='planning')throw Error('本旬还未结算');
  state=next;receipt=record.result;
  return snapshot();
 }
 return {select,appoint,advance,snapshot};
}
