import {HAN_COMMANDS,HAN_COURT,HAN_MANDATE} from '../data/design/han-commands.mjs';
import {strategyTraits,acceptsCommand,personalTies} from '../officer-strategy.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {factionLord,relation} from '../talent-core.mjs';

// Keep a commission's small local staff available while it is forming.
// Local defence, an immediate relief shipment and orders already made stand.
export function formingCommand(s,c,id){
 if(c.owner!==HAN_COURT||s.campaign.scenarioId!=='yellow-184'||c.hunger||c.grain<HAN_MANDATE.minimumGrain)return false;
 const day=s.campaign.day;
 const q=HAN_COMMANDS.find(x=>day<=x.first+90&&x.seats.includes(c.id)&&
  c.units.some(u=>u.id===x.leader&&u.troops&&!u.mission));
 if(!q||!acceptsCommand(strategyTraits(OFFICER_BY_ID[q.leader]),s.campaign.domestic.loyalty[q.leader]??85))return false;
 if(id===q.leader)return true;
 return day<=180&&(c.units.length<=8||relation(s,id,q.leader)>=70);
}

// The same ruler can govern a different province, or serve another house.
// A direction is available only from a foothold on this campaign's map.
const theatres=[
 [['chenliu','luoyang','atlas-qiao'],['xuchang'],38,'控制颍川'],
 [['chenliu','atlas-qiao','xuchang','town-12'],['xuchang','chenliu','town-12','atlas-qiao','runan'],31,'巩固兖豫'],
 [['xuchang','chenliu','runan'],['luoyang','wan','town-10'],13,'扼守中原门户'],
 [['town-4','town-5','ye','atlas-zhongshan'],['ye','atlas-zhongshan','town-4','town-5'],34,'整合冀州'],
 [['ye','atlas-zhongshan','town-4'],['town-3','jinyang','town-2','atlas-jingxing'],14,'北定幽并'],
 [['town-32','atlas-baling'],['town-27','atlas-xunyang','atlas-yuzhang','town-26'],39,'顺江东下'],
 [['town-27','atlas-xunyang','atlas-yuzhang','town-26','town-23','town-24'],['town-23','town-24','town-25','town-26','atlas-jingkou','town-27','atlas-yuzhang'],33,'稳固江东'],
 [['town-30','town-31','town-29'],['town-28','town-31','town-29','wan'],14,'连守荆襄'],
 [['town-40','town-38','town-39'],['town-37','town-36','town-41'],14,'守益州门户'],
 [['town-11','town-26','wan'],['runan','town-11','atlas-hefei','town-26'],14,'经略淮南'],
 [['town-18','town-20','luoyang'],['luoyang','town-18','town-20'],15,'控制两京']
];
const history=new Set(['yellow-184','coalition-190','warlords-194','wan-197','guandu-200','liucheng-207','red-cliffs-208','changban-208']);

// Public ruler identities and relationships, never enemy units or plans.
export function frontierProfile(s,context,profile){
 if(!history.has(profile.scenarioId)&&!profile.manualTraits)return profile;
 const ties={},rivals={};
 for(const f of Object.keys(context.hostile)){
  if(f==='neutral')continue;
  const other=factionLord(s,f);
  ties[f]=relation(s,profile.lordId,other);
  rivals[f]=strategyTraits(OFFICER_BY_ID[other]);
 }
 return {...profile,ties,rivals};
}

export function hanFront(context,profile){
 const historical=history.has(profile.scenarioId);
 if(!context.territory||!historical&&!profile.manualTraits)return ()=>null;
 const {initiative,temperament,attachment}=profile.traits??strategyTraits(OFFICER_BY_ID[profile.lordId]);
 const own=new Set(context.ownCities.map(c=>c.id));
 const cities=new Map(context.territory.cities.map(c=>[c.id,c]));
 const provinces=new Set([...own].map(id=>cities.get(id)?.province));
 const choices=new Map(),priority=new Map();
 for(const [bases,targets,score,reason] of historical?theatres:[])for(const base of bases){
  if(!own.has(base))continue;
  for(const target of targets){
   if(!cities.has(target)||own.has(target))continue;
   if(!context.territory.edges.some(([a,b])=>a===base&&b===target||b===base&&a===target))continue;
   priority.set(base,Math.max(priority.get(base)??0,score));
   for(const key of [base+':'+target,target])if((choices.get(key)?.score??0)<score)choices.set(key,{score,reason});
  }
 }
 return (base,target,g={})=>{
  const c=cities.get(target);
  if(!c)return null;
  const f=c.owner,aim=choices.get(base?base+':'+target:target);
  // Competing expansionists contest territory. Rulers who both value
  // personal obligations are more reluctant to enter a new conflict.
  const rival=profile.rivals?.[f];
  const challenge=rival?Math.round(((initiative-50)*(rival.initiative-50)-(attachment-50)*(rival.attachment-50))/200):0;
  const friendship=personalTies({attachment},profile.ties?.[f]??50);
  const reach=Math.round((initiative-50)*Math.max(-.5,Math.min(1,((g.assaultDays??10)-10)/20))*.3);
  // Cautious lords prefer to develop their holdings over opening an
  // unrelated front. Do not penalize relieving pressure or joining enclaves.
  const exposed=!aim&&!provinces.has(c.province)&&!g.victoryValue?.connection&&
   !context.enemies?.some(a=>a.faction===f);
  const risk=exposed?Math.round(Math.max(0,47-initiative)*(6-temperament/50)):0;
  // A valuable direction deserves reconnaissance. Once losses, travel and
  // supply have been priced, it can only break a close tie at this depot.
  const first=aim&&aim.score===priority.get(base);
  const style=challenge-friendship+reach-risk;
  const score=(aim?.score??0)+style,preference=(first?3:0)+style;
  const reason=first?aim.reason:risk?'慎开新战线':friendship>0?'顾念旧交':challenge>0?'遏制扩张':challenge<0?'慎起争端':reach?'权衡远征':'权衡交情';
  return score||preference?{score,preference,reason}:null;
 };
}
