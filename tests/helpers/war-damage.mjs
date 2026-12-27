import {newCampaign,serializeCampaign,validateCampaign} from '../../strategic-campaign.mjs';
import {applyWarDamage,assignWatches} from '../../war-recovery.mjs';
import {writeBattleBuildingDamage} from '../../building-durability.mjs';

// An isolated demonstration of the common settlement and repair rules.
// No result, resource grant or synthetic assignment is stored in the game.
export function damagedCity(){
 const s=newCampaign(81),c=s.cities.find(t=>t.id==='xuchang');
 applyWarDamage(c,'capture');
 const damage=(key,hp)=>{
  const {maxHp,hp:initialHp}=c.buildings[key][c.id];
  return {source:{cityId:c.id,siteId:c.id,key},hp,initialHp,maxHp};
 };
 writeBattleBuildingDamage(s,{buildings:[damage('commerce',500),damage('walls',3000)]});
 assignWatches(s);
 return validateCampaign(JSON.parse(serializeCampaign(s)));
}
