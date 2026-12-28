// Published delta packs contain portraits only. Never treat the head crops
// as new neutral, command or work masters, or discard an existing identity.
export const faceURL=url=>typeof url==='string'&&/^\.\/assets\/officers\/faces\/[a-f0-9]{16}\/[a-z0-9-]+\.webp$/.test(url)?url:null;
// Three SP11 slots refer to different people in different openings. Keep the
// simulation ID unchanged and qualify only their presentation keys.
const sharedSlots=new Set(['s11-700','s11-701','s11-702']);
export function officerFaceId(id,name){
 if(!sharedSlots.has(id)||!name)return id;
 return id+'-name-'+Array.from(name,c=>c.codePointAt(0).toString(16)).join('-');
}
export function validateFaceSet(raw){
 if(raw?.version!==1||raw.id!=='officer-faces'||!Array.isArray(raw.files)||!raw.files.length||raw.files.length>5000)throw Error('Invalid officer face set');
 const seen=new Set();
 for(const e of raw.files){
  if(!/^[a-z0-9-]+$/.test(e.id)||seen.has(e.id)||!faceURL(e.url)||!e.url.endsWith('/'+e.id+'.webp')||
   !/^[0-9a-f]{64}$/.test(e.sha256)||![e.width,e.height].every(n=>Number.isInteger(n)&&n>0&&n<=2048))throw Error('Invalid officer face');
  seen.add(e.id);
 }
 return raw.files;
}
export function mergeOfficerFaces(existing,faces){
 const merged={...existing};
 for(const {id,url,width,height} of validateFaceSet(faces)){
  if(merged[id]?.portrait||merged[id]?.neutral)continue;
  merged[id]={...merged[id],portrait:{url,width,height,fit:'cover',focus:'50% 35%',framing:'face'}};
 }
 return merged;
}
