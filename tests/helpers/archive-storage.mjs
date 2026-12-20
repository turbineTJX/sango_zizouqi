import {validateCampaign} from '../../strategic-campaign.mjs';
import {validateSave} from '../../engine.mjs';

export function memory(){
 const entries=new Map();let revision=0;
 return {
  entryVersions:()=>new Map([...entries].map(([k,e])=>[k,e.version])),
  getItemWithVersion:k=>entries.get(k)??{raw:null,version:null},
  getItem:k=>entries.get(k)?.raw??null,
  setItem:(k,raw)=>entries.set(k,{raw,version:String(++revision)}),removeItem:k=>entries.delete(k)
 };
}
export const validate=value=>value.campaign?validateCampaign(value):validateSave(value);
