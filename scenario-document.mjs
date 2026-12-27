import {NATIONAL_SCENARIOS,NATIONAL_FACTIONS,nationalScenario,nationalWorld,nationalRoster,nationalPersonnel,hanOfficerLibrary,scenarioCityOverrides} from './national-scenarios.mjs';
import {OPENING_RELATIONS} from './data/design/diplomacy-rules.mjs';
import {OFFICER_BY_ID,withOfficerLibrary,currentOfficerLibrary} from './officer-catalog.mjs';

export {S11_SEATS,scenarioTown,SCENARIO_TECHS,SCENARIO_BUILDINGS,SCENARIO_DUTIES,SCENARIO_STATES,
 scenarioPeople,scenarioForce,scenarioLocalBuildingLimit,scenarioTechnologyAllowed,
 scenarioDocumentErrors,validateScenarioDocument,scenarioRuntimeId} from './scenario-rules.mjs';

export const newScenarioId=()=> 'scenario:'+crypto.randomUUID();
export const newScenarioForceId=()=> 'user-force-'+crypto.randomUUID();
export function scenarioColor(value){
 if(/^#[0-9a-f]{6}$/i.test(value))return value;
 const m=String(value).match(/^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/);if(!m)return '#667743';
 const h=Number(m[1])/30,s=Number(m[2])/100,l=Number(m[3])/100,a=s*Math.min(l,1-l),part=n=>{const k=(n+h)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');};return '#'+part(0)+part(8)+part(4);
}
export function createScenarioDocument(sourceId=NATIONAL_SCENARIOS[0].id){
 const spec=nationalScenario(sourceId);if(!spec||spec.auditOnly)throw Error('请选择内置或自建剧本');
 if(spec.customDocument){const d=structuredClone(spec.customDocument);d.id=newScenarioId();d.name=d.name.slice(0,44)+' 副本';return d;}
 return withOfficerLibrary(hanOfficerLibrary(),()=>createHanDocument(spec));
}
function createHanDocument(spec){
 const sourceId=spec.id,world=nationalWorld(sourceId),assigned=nationalRoster(sourceId,world.cities);
 const grain=new Map(scenarioCityOverrides(spec).map(c=>[c.id,c.grain]));
 const forces=spec.factions.map(id=>{const f=NATIONAL_FACTIONS[id],leaderId=Object.values(OFFICER_BY_ID).find(u=>u.sourceId===f.leaderSourceId)?.id;return {id,name:f.name,color:scenarioColor(f.color),leaderId,capitalId:assigned.find(o=>o.id===leaderId)?.cityId||world.cities.find(c=>c.owner===id)?.id};});
 return {format:'sango-scenario',version:2,id:newScenarioId(),sourceScenario:sourceId,name:spec.name+' 副本',description:'',year:spec.year,month:1,day:1,kind:spec.kind,level:3,officerLibrary:currentOfficerLibrary(),factions:[...spec.factions],forces,cities:world.cities.map(c=>({id:c.id,owner:c.owner,...(grain.get(c.id)===undefined?{}:{grain:grain.get(c.id)})})),officers:nationalPersonnel(sourceId,world.cities),diplomacy:(OPENING_RELATIONS[sourceId]||[]).map(([a,b,relation,war])=>({a,b,relation,state:war?'war':'neutrality',days:60}))};
}
