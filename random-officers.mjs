// Editor-only draws. Everything that affects a new world is saved before it starts.
import {RANDOM_OFFICER_TEMPLATES as templates,RANDOM_NAMES as names,GENERIC_FACE_RANGES as faces} from './data/design/random-officers.mjs';
import {OFFICER_FAMILIES,OFFICER_STATS,remainingOfficerSlots,officerOrigins,validateOfficerDocument} from './officer-library-data.mjs';
import {PERSONALITY_NAMES} from './data/officer-traits.mjs';

const choose=(items,random)=>items[Math.floor(random()*items.length)];
const integer=(min,max,random)=>min+Math.floor(random()*(max-min+1));
const voices=Object.keys(PERSONALITY_NAMES).map(Number);
const availableFaces=faces.map(({first,count})=>Array.from({length:count},(_,i)=>first+i));
const candidates=availableFaces.flat();
const frequencies=items=>{
 const counts=new Map();
 for(const value of items)counts.set(value,(counts.get(value)||0)+1);
 return counts;
};
function drawLeastUsed(pool,used,random){
 let min=Infinity;
 for(const value of pool)min=Math.min(min,used.get(value)||0);
 const item=choose(pool.filter(value=>(used.get(value)||0)===min),random);
 used.set(item,min+1);
 return item;
}
export function drawPortrait(sex,others,except,random=Math.random){
 const used=frequencies(others.map(o=>o.randomProfile?.portrait));
 return drawLeastUsed(availableFaces[sex].filter(n=>n!==except),used,random);
}
// Each sex has one recorded set per personality. The same choice supplies
// preview, ordinary lines and sovereign lines without a second style switch.
export function drawVoice(except,random=Math.random){
 return choose(voices.filter(v=>v!==except),random);
}
function drawName(sex,used,random){
 const given=[...names.common,...names.given[sex]];
 for(let attempt=0;attempt<50;attempt++){
  const a=choose(given,random),b=choose(names.common,random);
  const name=choose(names.surnames,random)+(a!==b&&random()<.35?b:'')+a;
  if(!used.has(name))return name;
 }
 for(const family of names.surnames)for(const a of given)if(!used.has(family+a))return family+a;
 throw Error('姓名池不足');
}
export function generateCandidates({count=1,template='mixed',sex='mixed',cityId='mixed'}={},existing=[],random=Math.random){
 const remaining=remainingOfficerSlots(existing);
 if(!Number.isInteger(count)||count<1||count>remaining)throw Error('请输入有效人数，剩余自建名额 '+remaining+' 人');
 if(template!=='mixed'&&!Object.hasOwn(templates,template))throw Error('武将模板无效');
 if(!['mixed',0,1].includes(sex))throw Error('性别无效');
 if(cityId!=='mixed'&&!officerOrigins.some(c=>c.id===cityId))throw Error('登场地无效');
 const usedNames=new Set(existing.flatMap(o=>[o.name,...(o.aliases||[])]));
 const prior=existing.filter(o=>o.randomProfile);
 const usedFaces=frequencies(prior.map(o=>o.randomProfile.portrait));
 const usedCities=frequencies(prior.map(o=>o.randomProfile.cityId));
 const usedTemplates=new Map(),usedVoices=[new Map(),new Map()];
 const cityIds=officerOrigins.map(c=>c.id);
 return Array.from({length:count},()=>{
  const portrait=drawLeastUsed(sex==='mixed'?candidates:availableFaces[sex],usedFaces,random);
  const gender=portrait>=faces[1].first?1:0;
  const personality=drawLeastUsed(voices,usedVoices[gender],random);
  const key=template==='mixed'?drawLeastUsed(Object.keys(templates),usedTemplates,random):template;
  const role=templates[key];
  const home=cityId==='mixed'?drawLeastUsed(cityIds,usedCities,random):cityId;
  const name=drawName(gender,usedNames,random);usedNames.add(name);
  const courtesy=choose(names.courtesy,random)+choose(names.common.filter(c=>!name.includes(c)),random);
  const abilities=Object.fromEntries(OFFICER_STATS.map(([k],i)=>[k,integer(...role.ranges[i],random)]));
  const mainGrade=role.grades[OFFICER_FAMILIES.findIndex(([k])=>k===role.type)];
  const aptitudes=Object.fromEntries(OFFICER_FAMILIES.map(([k],i)=>{
   const grade=role.grades[i];
   return [k,k!==role.type&&random()<.18?Math.min(grade+1,mainGrade):grade];
  }));
  aptitudes.ship=role.type==='cavalry'?0:1;
  return validateOfficerDocument({
   id:'custom-'+crypto.randomUUID().replaceAll('-',''),name,courtesy,sex:gender,personality,
   birthYear:integer(157,174,random),deathYear:integer(225,245,random),
   compatibility:integer(0,149,random),righteousness:integer(1,5,random),
   ...abilities,type:role.type,aptitudes,biography:choose(role.stories,random),
   randomProfile:{template:key,cityId:home,portrait}
  });
 });
}
