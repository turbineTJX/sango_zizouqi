import {LOCAL_SERIES} from './data/design/local-series.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {GENERIC_FACE_RANGES,RANDOM_OFFICER_TEMPLATES} from './data/design/random-officers.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';

export const officerOrigins=CITY_DESIGNS.filter(c=>c.kind==='city');
export const CUSTOM_OFFICER_LIMIT=256;
const maxRecords=Object.keys(OFFICER_DESIGNS).length+CUSTOM_OFFICER_LIMIT;
export const remainingOfficerSlots=rows=>CUSTOM_OFFICER_LIMIT-rows.filter(o=>customOfficerId(o.id)).length;

export const OFFICER_STATS=[['leadership','统率'],['force','武力'],['intellect','智力'],['politics','政治'],['charm','魅力']];
import {OFFICER_STRATEGY_FIELDS} from './officer-bands.mjs';
export {OFFICER_STRATEGY_FIELDS};
export const OFFICER_FAMILIES=[['spear','枪兵'],['halberd','戟兵'],['cavalry','骑兵'],['archer','弓兵']];
const shipAptitude=['ship','舰船'];
export const OFFICER_APTITUDES=[...OFFICER_FAMILIES,shipAptitude];
export const EQUIPMENT_APTITUDES=[['siege','兵器'],shipAptitude];
export function officerYear(o,field){
 const year=o[field],source=o.s11Dates?.[field==='birthYear'?0:1];
 if(year==null)return '未载';
 const value=year<0?'前'+(-year):String(year);
 return source==='推定'?value+'（推定）':source==='列传约年'?'约'+value:value;
}
export const OFFICER_EDIT_FIELDS=['name','courtesy',...OFFICER_STATS.map(([k])=>k),'personality','righteousness','compatibility','sex','birthYear','deathYear','type','aptitudes','biography'];
export const emptyOfficerLibrary=()=>({format:'sango-officer-library',version:1,officers:[]});
export const customOfficerId=id=>typeof id==='string'&&/^custom-[a-f0-9]{32}$/.test(id);
const fail=message=>{throw Error(message);};
const integer=(value,min,max,label,nullable=false)=>{if(nullable&&value===null)return null;if(!Number.isSafeInteger(value)||value<min||value>max)fail(`${label}须为 ${min}～${max} 的整数`);return value;};
const text=(value,max,label,required=false)=>{if(typeof value!=='string'||value.length>max||required&&!value.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))fail(`${label}${required?'不能为空，且':''}最多 ${max} 字`);if(label!=='生平'&&/[<>"'&\r\n\t]/.test(value))fail(`${label}不能包含换行或 < > " ' &`);return value.trim();};
export function officerEdit(source){
 const result={id:source.id,...Object.fromEntries(OFFICER_EDIT_FIELDS.map(k=>[k,structuredClone(source[k]??(k==='biography'?'':null))]))};
 if(source.strategyTraits)result.strategyTraits=structuredClone(source.strategyTraits);
 if(source.randomProfile)result.randomProfile=structuredClone(source.randomProfile);
 return result;
}
// Import only missing records. A second import must preserve local character edits.
export function regionalOfficerPack(library=emptyOfficerLibrary()){
 const existing=new Set(library.officers.map(o=>o.id));
 const officers=Object.entries(REGIONAL_BY_ID).filter(([id])=>!existing.has(id)).map(([id,row])=>officerEdit({...row,id}));
 return validateOfficerLibrary({...emptyOfficerLibrary(),officers});
}
export function newOfficerDocument(id){
 return {id,name:'新武将',courtesy:'',leadership:50,force:50,intellect:50,politics:50,charm:50,personality:2,righteousness:3,compatibility:75,sex:0,birthYear:170,deathYear:250,type:'spear',aptitudes:{spear:1,halberd:1,cavalry:1,archer:1,ship:1},biography:''};
}
export function validateOfficerDocument(value){
 return validateRecord(value,false);
}
export const s11OfficerId=id=>typeof id==='string'&&/^s11-(?:[0-7]\d{2}|8[0-4]\d)$/.test(id);
function validateRecord(value,imported,legacy=false){
 if(!value||typeof value!=='object'||Array.isArray(value)||!(imported?s11OfficerId(value.id):Object.hasOwn(OFFICER_DESIGNS,value.id)||customOfficerId(value.id)))fail('武将编号无效');
 if(Object.keys(value).some(k=>k!=='id'&&k!=='randomProfile'&&k!=='strategyTraits'&&!OFFICER_EDIT_FIELDS.includes(k)))fail('武将含有不支持的字段');
 const d={id:value.id,name:text(value.name,20,'姓名',true),courtesy:text(value.courtesy,20,'字')};
 for(const [k,label]of OFFICER_STATS)d[k]=integer(value[k],0,legacy?120:100,label);
 for(const [k,max,label]of [['personality',4,'性格'],['righteousness',5,'义理'],['compatibility',149,'相性'],['sex',1,'性别']])d[k]=integer(value[k],0,max,label,true);
 for(const [k,label] of [['birthYear','出生年'],['deathYear','死亡年']]){
  d[k]=integer(value[k],imported?-9999:0,imported?9999:999,label,true);
 }
 if(d.birthYear!==null&&d.deathYear!==null&&d.deathYear<=d.birthYear)fail('死亡年须晚于出生年');
 if(!OFFICER_FAMILIES.some(([k])=>k===value.type))fail('常用兵种无效');d.type=value.type;
 const fields=imported&&Object.keys(value.aptitudes??{}).length===6?[...OFFICER_FAMILIES,...EQUIPMENT_APTITUDES]
  :!imported&&Object.hasOwn(value.aptitudes??{},'ship')?OFFICER_APTITUDES:OFFICER_FAMILIES;
 if(!value.aptitudes||Object.keys(value.aptitudes).length!==fields.length)fail('请填写完整的兵种适性');
 d.aptitudes=Object.fromEntries(fields.map(([k,label])=>[k,integer(value.aptitudes[k],0,3,label+'适性')]));
 text(value.biography,6000,'生平');d.biography=value.biography;
 // Omission keeps the campaign's automatic calculation. A manual profile
 // always carries all three values, including deliberate zeroes.
 if(Object.hasOwn(value,'strategyTraits')){
  const p=value.strategyTraits;
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==OFFICER_STRATEGY_FIELDS.length||
     !OFFICER_STRATEGY_FIELDS.every(([key])=>Object.hasOwn(p,key)))fail('性格须完整填写性情、志向、情义，请使用新版武将资料或重新开局');
  d.strategyTraits=Object.fromEntries(OFFICER_STRATEGY_FIELDS.map(([key,label])=>[key,integer(p[key],0,100,label)]));
 }
 if(Object.hasOwn(value,'randomProfile')){
  const p=value.randomProfile,range=GENERIC_FACE_RANGES[d.sex];
  if(!customOfficerId(d.id)||REGIONAL_BY_ID[d.id]||!p||Object.keys(p).sort().join(',')!=='cityId,portrait,template'
    ||typeof p.template!=='string'||!Object.hasOwn(RANDOM_OFFICER_TEMPLATES,p.template)||!officerOrigins.some(c=>c.id===p.cityId))fail('随机武将模板或登场地无效');
  if(!range||!d.personality)fail('随机武将须指定性别和性格');
  integer(p.portrait,range.first,range.first+range.count-1,'通用头像编号');
  d.randomProfile={template:p.template,cityId:p.cityId,portrait:p.portrait};
 }
 return d;
}
export function validateOfficerLibrary(value){
 return validateLocalRecords(value,false);
}
function validateLocalRecords(value,snapshot){
 if(!value||value.format!=='sango-officer-library'||value.version!==1||!Array.isArray(value.officers)||value.officers.length>maxRecords+(snapshot?Object.keys(REGIONAL_BY_ID).length:0))fail('武将包格式或版本无效');
 const officers=value.officers.map(validateOfficerDocument);
 if(new Set(officers.map(o=>o.id)).size!==officers.length)fail('武将编号重复');
 if(remainingOfficerSlots(snapshot?officers.filter(o=>!REGIONAL_BY_ID[o.id]):officers)<0)fail('自建武将最多 '+CUSTOM_OFFICER_LIMIT+' 人');
 return {...emptyOfficerLibrary(),officers};
}
// Only a scenario or a running world's snapshot can contain S11 slots.
// The local editor still enforces the ordinary 256-person limit and 100-point scale.
export function validateOfficerSnapshot(value){
 if(!Array.isArray(value?.officers)||!value.officers.some(o=>s11OfficerId(o?.id)))return validateLocalRecords(value,true);
 if(!LOCAL_SERIES)fail('此剧本仅支持本地源码版，请在本地打开原存档');
 if(value.officers.length>maxRecords+850)fail('剧本武将过多');
 const local=validateOfficerLibrary({...value,officers:value.officers.filter(o=>!s11OfficerId(o?.id))});
 const rows=value.officers.filter(o=>s11OfficerId(o?.id)),ids=new Set(rows.map(o=>o.id));
 if(ids.size!==rows.length)fail('剧本武将编号重复');
 // Unversioned SP11 snapshots keep their original numbers and loadouts on reload.
 const edition=rows[0].s11Edition;
 if(![undefined,1,2].includes(edition)||rows.some(o=>o.s11Edition!==edition))fail('剧本武将配置版本不一致');
 for(const {relations,s11Edition,s11Dates,...input} of rows){
  const d=validateRecord(input,true,s11Edition===undefined);
  if(s11Edition)d.s11Edition=s11Edition;
  if(s11Dates!==undefined){
   if(!Array.isArray(s11Dates)||s11Dates.length!==2||[d.birthYear,d.deathYear].some((year,i)=>
     year===null?s11Dates[i]!=='未载':year===0||!['列传','列传约年','推定'].includes(s11Dates[i])))fail('生卒年代来源无效');
   d.s11Dates=[...s11Dates];
  }
  const valid=id=>ids.has(id)&&id!==d.id;
  if(!relations||![relations.fatherId,relations.motherId].every(id=>id===null||valid(id)))fail('剧本亲属无效');
  d.relations={fatherId:relations.fatherId,motherId:relations.motherId};
  for(const key of ['spouseIds','swornSiblingIds','likedIds','dislikedIds']){
   const list=relations[key];
   if(!Array.isArray(list)||list.length>5||!list.every(valid)||new Set(list).size!==list.length)fail('剧本人物关系无效');
   d.relations[key]=[...list];
  }
  local.officers.push(d);
 }
 return local;
}
export function mergeOfficerLibrary(library,incoming){
 const current=validateOfficerLibrary(library),pack=validateOfficerLibrary(incoming),byId=new Map(current.officers.map(o=>[o.id,o]));
 for(const o of pack.officers)byId.set(o.id,o);
 return validateOfficerLibrary({...current,officers:[...byId.values()]});
}
