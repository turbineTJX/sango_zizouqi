import assert from 'node:assert/strict';
import {newCampaign} from '../../strategic-campaign.mjs';
import {refreshTalentDemand} from '../../talent-core.mjs';

// 官渡开局甘宁仍在江夏。劝说苏飞的用例从甘宁已转投江东、驻柴桑时开始。
export function afterGanNingDefects(player='sunce'){
 const s=newCampaign(417,'guandu-200',player);
 const from=s.cities.find(c=>c.id==='town-28'),to=s.cities.find(c=>c.id==='town-27');
 const index=from.units.findIndex(u=>u.id==='person-119');
 assert.ok(index>=0);
 const [unit]=from.units.splice(index,1);
 unit.homeCity=to.id;
 to.units.push(unit);
 refreshTalentDemand(s,true);
 return s;
}
