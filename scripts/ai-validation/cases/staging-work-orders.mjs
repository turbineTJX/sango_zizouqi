import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// The unmodified Guandu opening reaches this decision after one turn.
// Registration uses the saved position. The standalone regression plays to it.
export async function exercise({source,save}){
 const {advanceCampaignDay,newCampaign,serializeCampaign,validateCampaign}=await import(pathToFileURL(join(source,'strategic-campaign.mjs')));
 const world=save?validateCampaign(JSON.parse(await readFile(save,'utf8'))):newCampaign(90941,'guandu-200','cao',{allAI:true});
 while(world.campaign.day<11)advanceCampaignDay(world);
 const id='person-334',from='town-9',to='town-11';
 const assignment=s=>s.campaign.domestic.assignments.find(a=>a.officerId===id&&a.cityId===from);
 const action=assignment(world)?.action;
 assert.equal(world.campaign.day,11);
 assert.equal(action?.key,'build_farm');
 assert.equal(action.cost,500);
 advanceCampaignDay(world);

 const orders=world.campaign.domestic.orders.filter(q=>q.officerIds.includes(id));
 const waits=world.campaign.activity.nodes.filter(n=>n.phase==='order-wait'&&n.officerIds.includes(id));
 const unitAtHome=world.cities.find(c=>c.id===from).units.some(u=>u.id===id&&u.troops>0);
 const checks={
  originalWorkContinues:unitAtHome&&assignment(world)?.action?.id===action.id,
  transferWaitsForFarm:orders.length===1&&orders[0].kind==='transfer'&&orders[0].target===to
   &&orders[0].waits.some(w=>w.officerId===id&&w.actionId===action.id),
  oneWaitingReceipt:waits.length===1&&waits[0].result.orderId===orders[0]?.id,
 };
 const reload=validateCampaign(JSON.parse(serializeCampaign(world)));
 for(const s of [world,reload])advanceCampaignDay(s);
 checks.sameNextDayAfterReload=serializeCampaign(world)===serializeCampaign(reload);
 return checks;
}
