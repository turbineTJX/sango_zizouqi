import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only the reproduction reads a campaign save. The controls vary one fact
// at a time on a separate, deterministic contact map.
export async function exercise({source,save}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {planStrategicAI}=await load('strategic-ai.mjs');
 const {strategicContext}=await load('strategic-context.mjs');
 const {initializeVision}=await load('strategic-vision.mjs');
 const checks={};
 function decision(s,targetId){
  const d=s.campaign.diplomacy;
  planStrategicAI(s);
  const strategy=s.campaign.ai.factions.yuan.strategy;
  const guarded=strategy.trace.at(-1)?.admission.some(a=>a.target===targetId&&a.stage==='guard');
  return {war:d.wars['cao:yuan'].active,goal:strategy.goal?.targetCity===targetId,guarded};
 }
 function trial(kind){
  const {s,home,target,rear}=planningFront();
  const d=s.campaign.diplomacy;
  d.wars['cao:yuan']={active:kind==='war',day:1};
  d.relations['cao:yuan']=kind==='cold'?40:62;
  d.contracts=[];
  const other=s.cities.find(c=>c.id==='town-3');
  other.owner=other.domestic.owner='sunquan';
  d.wars['sunquan:yuan']={active:kind!=='peace',day:1};
  s.roads.push([rear.id,other.id]);
  s.roadSegments[[rear.id,other.id].sort().join(':')]={distance:1};
  other.x=-20;other.y=0;
  rear.citySize=kind==='secure'?'large':'small';
  initializeVision(s);
  s.campaign.day=201;
  // Move out of direct sight after recording the opening garrison.
  if(kind!=='visible')target.x=90;
  for(const u of home.units)u.troops=6000;
  home.grain=70000;
  if(kind==='hidden')for(const u of target.units)u.troops=9900;
  const report=strategicContext(s,'yuan').reports.find(r=>r.id===target.id);
  assert.equal(report.observedDay,kind==='visible'?201:1);
  return decision(s,target.id);
 }
 const risk=trial('stale');
 checks.recheckBeforeSecondWar=!risk.war&&!risk.goal&&risk.guarded===true;
 checks.hiddenGarrisonIgnored=JSON.stringify(risk)===JSON.stringify(trial('hidden'));
 for(const kind of ['visible','war','secure','cold','peace']){
  const r=trial(kind);
  checks[kind]=r.war&&r.goal;
 }
 if(save){
  const {validateCampaign}=await load('strategic-campaign.mjs');
  const {withOfficerLibrary}=await load('officer-catalog.mjs');
  const s=validateCampaign(JSON.parse(await readFile(save,'utf8')));
  assert.ok(s.campaign.allAI);
  const ctx=strategicContext(s,'yuan'),target=ctx.reports.find(r=>r.owner==='cao'&&r.observedDay===1168);
  assert.equal(ctx.day,1351);
  assert.ok(target&&!target.visible&&!ctx.hostile.cao);
  assert.equal(ctx.territory.cities.filter(c=>c.owner==='yuan'&&c.citySize!=='small').length,1);
  // The nationwide trace has a display cap, so verify the real orders.
  const r=withOfficerLibrary(s.officerLibrary,()=>decision(s,target.id));
  checks.naturalRecheck=!r.war&&!r.goal;
 }
 return checks;
}
