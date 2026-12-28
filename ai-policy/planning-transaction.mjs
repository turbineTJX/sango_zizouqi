const key=x=>x.id!==undefined?'id:'+x.id:x.unit?.id?'person:'+x.unit.id:null;
// Preserve live city, army and officer references held by callers, including
// movement between containers. This applies only after a whole plan is admitted.
export function installWorld(target,draft){
 const seen=new WeakMap(),claimed=new WeakMap(),officers=new Map();
 for(const c of target.cities)for(const u of c.units)officers.set(u.id,u);
 for(const a of target.armies)for(const u of a.units)officers.set(u.id,u);
 for(const o of target.campaign.idle)officers.set(o.unit.id,o.unit);
 // A recording can have the same officer ids as a live formation. Identify the
 // live containers once instead of building a text path for every property.
 const rosters=new Set(),idle=new Set(draft.campaign.idle);
 for(const c of draft.cities)rosters.add(c.units);
 for(const a of draft.armies)rosters.add(a.units);
 function merge(old,value,officer=false){
  const existing=seen.get(value);if(existing)return existing;
  if(officer&&value.id&&value.troops!==undefined)old=officers.get(value.id)||old;
  // A prior alias may have been split by planning. Never merge two distinct
  // draft objects into the same old object: JSON reloads have no such aliases.
  if(old&&typeof old==='object'){const prior=claimed.get(old);if(prior&&prior!==value)old=undefined;else claimed.set(old,value);}
  if(Array.isArray(value)){
   const result=Array.isArray(old)?old:[],roster=rosters.has(value);seen.set(value,result);
   // Save keyed entries before reordering. Unkeyed entries stay at their old
   // index, so even very long arrays of replay values need no snapshot.
   let byKey;
   for(const item of result)if(item&&typeof item==='object'){
    const id=key(item);if(id)(byKey??=new Map()).set(id,item);
   }
   result.length=value.length;
   for(let i=0;i<value.length;i++){
    const item=value[i];
    if(!item||typeof item!=='object'){result[i]=item;continue;}
    const id=key(item);
    result[i]=merge(id?byKey?.get(id):result[i],item,roster);
   }
   return result;
  }
  const result=old&&typeof old==='object'&&!Array.isArray(old)?old:{};seen.set(value,result);
  for(const k of Object.keys(result))if(!Object.hasOwn(value,k))delete result[k];
  for(const k of Object.keys(value)){
   const v=value[k];
   result[k]=v&&typeof v==='object'?merge(result[k],v,k==='unit'&&idle.has(value)):v;
  }
  return result;
 }
 merge(target,draft);
}
