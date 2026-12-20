import {OFFICER_DESIGNS} from './officers.mjs';
import {FIELD_BONDS} from './field-bonds.mjs';

export const BOND_IDS=Object.keys(FIELD_BONDS);
export const BOND_ASSIGNMENTS=Object.fromEntries(Object.keys(OFFICER_DESIGNS).map(id=>[id,{}]));
for(const [id,{groups}] of Object.entries(FIELD_BONDS))groups.forEach((officers,i)=>{
 for(const key of officers){
  if(!BOND_ASSIGNMENTS[key]||BOND_ASSIGNMENTS[key][id])throw Error('羁绊名单错误 '+key+' '+id);
  BOND_ASSIGNMENTS[key][id]=i+1;
 }
});
