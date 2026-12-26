import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {assignDomestic,setDomesticAutoApprove,ACTIONS} from '../domestic.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {setBuildingLevel} from '../tests/building-fixtures.mjs';
import {cityPersonnel} from '../city-personnel.mjs';

export function warehouseRiskFixture(){
 const s=peacefulCities(newCampaign(27)),c=s.cities.find(c=>c.id==='xuchang');
 assert.equal(beginExecution(s),null);
 while(s.campaign.day<11)assert.ok(advanceCampaignDay(s).dayEnded);
 assert.equal(s.campaign.phase,'planning');
 assert.equal(c.domestic.opportunities.find(e=>e.kind==='mold')?.expires,15);
 return s;
}

export function domesticIncidentFixture(joint,seed=joint?2710938419:3171201372){
 const s=peacefulCities(newCampaign(7));fundCities(s,40000);setDomesticAutoApprove(s,true);const c=s.cities.find(c=>c.id==='xuchang'),people=[...s.campaign.idle.filter(o=>o.location===c.id),...cityPersonnel(s,c.id).filter(o=>!s.campaign.idle.some(p=>p.unit.id===o.unit.id))];setBuildingLevel(c,'commerce',6);setBuildingLevel(c,'drill',1);c.grain=3000;
 for(const [id,def]of Object.entries(ACTIONS))if(def.direction==='commerce'&&id!=='fair')c.domestic.cooldowns[id]=10000;
 for(const p of people.slice(0,joint?2:1))assert.equal(assignDomestic(s,c.id,'commerce',p.unit.id),null);
 if(joint)setRelationshipType(s,people[0].unit.id,people[1].unit.id,'sworn',100);
 assert.equal(beginExecution(s),null);
 s.campaign.domestic.incidents.seed=seed;
 assert.ok(advanceCampaignDay(s).dayEnded);
 return s;
}
