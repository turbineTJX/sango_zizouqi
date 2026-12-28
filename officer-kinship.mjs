import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {BIRTH_FATHER,BIRTH_MOTHER,ADOPTIVE_FATHER,PATERNAL_GRANDFATHER,KIN_GROUPS,SIBLING_GROUPS} from './data/design/succession.mjs';
import {S11_KIN} from './data/design/s11-kin.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,officerCatalogRevision} from './officer-catalog.mjs';

const clans=new Map(),siblings=new Map(),editions=new Map();
for(const group of SIBLING_GROUPS)for(const id of group)siblings.set(id,'siblings:'+group[0]);
for(const group of KIN_GROUPS)for(const id of group)clans.set(id,'clan:'+group[0]);
for(const [key,ids] of Object.entries(S11_KIN))for(const id of ids)editions.set(id,'sp11:'+key);
const sexLabel=(o,male,female,other)=>o.sex===0?male:o.sex===1?female:other;

// Intersect ancestors, never descend through a common child into a spouse's family.
// No relationship score, surname or faction change can alter this catalogue.
function ancestry(records,id){
 const line=new Map([[id,0]]);
 for(const [key,depth] of line){
  const row=records.get(key);
  if(!row){
   const grandfather=key.startsWith('gap:')&&PATERNAL_GRANDFATHER[key.slice(4)];
   if(grandfather&&!line.has(grandfather))line.set(grandfather,depth+1);
   continue;
  }
  for(const parent of [row.fatherId,row.motherId,row.clan,row.siblings,row.gap]){
   if(parent&&!line.has(parent))line.set(parent,depth+1);
  }
 }
 return line;
}
export function buildKinship(officers){
 const rows=new Map(),byId=new Map(officers.map(o=>[o.id,o]));
 for(const o of officers){
  const r=o.relations||{},base=o.sourceKind==='common'||!!REGIONAL_BY_ID[o.id];
  const birthParent=(id,correction)=>{
   if(!base||!correction||correction[0]!==id||correction[1]&&!byId.has(correction[1]))return id;
   return correction[1];
  };
  const fatherId=birthParent(r.fatherId??null,BIRTH_FATHER[o.id]);
  const motherId=birthParent(r.motherId??null,BIRTH_MOTHER[o.id]);
  const adoptive=base&&ADOPTIVE_FATHER[o.id];
  const gap=base&&!fatherId&&byId.has(PATERNAL_GRANDFATHER[o.id])?'gap:'+o.id:null;
  const clan=base?clans.get(o.id):o.s11Edition===2?editions.get(Number(o.id.slice(4))+o.name):null;
  rows.set(o.id,{id:o.id,fatherId,motherId,adoptiveFatherId:adoptive&&byId.has(adoptive)&&adoptive!==fatherId?adoptive:null,
   clan:clan||null,siblings:base?siblings.get(o.id):null,gap,sons:[],daughters:[],relatives:[]});
 }
 const families=new Map(),lines=new Map();
 for(const id of rows.keys()){
  const line=ancestry(rows,id);lines.set(id,line);
  for(const [key,d] of line){
   if(!families.has(key))families.set(key,[]);
   families.get(key).push({id,d});
  }
 }
 for(const r of rows.values()){
  const peers=new Map();
  for(const [key,d] of lines.get(r.id)){
   for(const other of families.get(key)){
    if(other.id===r.id)continue;
    const distance=d+other.d;
    if(peers.has(other.id)&&peers.get(other.id).distance<=distance)continue;
    const o=byId.get(other.id);
    let label='旁系血亲';
    if(!d)label=other.d===1?sexLabel(o,'儿子','女儿','子女'):other.d===2?'孙辈':'后裔';
    else if(!other.d)label=d===1?(r.fatherId===o.id?'父亲':'母亲'):d===2?'祖辈':'先祖';
    else if(d===1&&other.d===1&&(rows.has(key)||r.siblings&&r.siblings===rows.get(o.id).siblings))label=sexLabel(o,'兄弟','姐妹','同胞');
    peers.set(o.id,{id:o.id,label,distance});
   }
  }
  r.relatives=[...peers.values()].sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
  const children=r.relatives.filter(p=>p.distance===1&&p.id!==r.fatherId&&p.id!==r.motherId);
  r.sons=children.filter(p=>byId.get(p.id).sex===0).map(p=>p.id);
  r.daughters=children.filter(p=>byId.get(p.id).sex===1).map(p=>p.id);
 }
 return rows;
}

let revision=-1,records;
export function officerKinship(id){
 if(revision!==officerCatalogRevision){
  records=buildKinship(OFFICER_CATALOG);revision=officerCatalogRevision;
 }
 return records.get(id);
}
export function familyRows(id){
 const row=officerKinship(id),groups=new Map();
 for(const {id:peer,label} of row?.relatives||[]){
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(OFFICER_BY_ID[peer].name);
 }
 if(!groups.size)groups.set('血亲',['未收录']);
 if(row?.adoptiveFatherId)groups.set('养父',[OFFICER_BY_ID[row.adoptiveFatherId]?.name||'未收录']);
 return [...groups].map(([label,names])=>[label,names.join('、')]);
}
