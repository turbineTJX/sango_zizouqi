// Save payloads live in IndexedDB; localStorage remains for small preferences.
export const SAVE_DATABASE='sango-saves';
export const MAX_SAVE_BYTES=256*1024*1024;
export const SAVE_KEY='sango-sovereign-v2';
export const HISTORY_SAVE_KEY='sango-historical-battle-v1';
export const AUTOMATIC_KEYS=[SAVE_KEY,HISTORY_SAVE_KEY];
export const ARCHIVE_PREFIX='sango-manual-save-v1:';
export const isSaveKey=key=>AUTOMATIC_KEYS.includes(key)||typeof key==='string'&&key.startsWith(ARCHIVE_PREFIX)&&/^[a-zA-Z0-9-]+$/.test(key.slice(ARCHIVE_PREFIX.length));
const unavailable=()=>new Error('本机存档存储不可用，请导出当前进度');

export function openSaveDatabase(factory,database){
 return new Promise((resolve,reject)=>{
  let blocked=false;
  const request=factory.open(database,2);
  request.onupgradeneeded=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains('slots'))db.createObjectStore('slots');
   db.createObjectStore('slot-versions');
  };
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{blocked=true;reject(new Error('请关闭其它游戏窗口后重试存档'));};
  request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result);};
 });
}

export async function openSaveStorage({database=SAVE_DATABASE,indexedDB:factory}={}){
 let db=null,openingError;
 try{
  factory??=globalThis.indexedDB;
  if(!factory)throw unavailable();
  db=await openSaveDatabase(factory,database);
 }catch(error){openingError=error;}
 function transaction(mode,operation){
  if(!db)return Promise.reject(openingError||unavailable());
  // Create the transaction now, including during pagehide, rather than after
  // an asynchronous queue. IndexedDB serializes writes in submission order.
  return new Promise((resolve,reject)=>{
   let tx,request;
   const fail=error=>{try{tx?.abort();}catch{}reject(error);};
   try{
    tx=db.transaction(['slots','slot-versions'],mode,mode==='readwrite'?{durability:'strict'}:undefined);
    tx.oncomplete=()=>resolve(typeof request==='function'?request():request?.result);
    tx.onabort=()=>reject(tx.error||new Error('存档写入未完成，原存档已保留'));
    request=operation(tx.objectStore('slots'),tx.objectStore('slot-versions'),fail);
   }catch(error){fail(error);}
  });
 }
 function changeSlot(key,expectedVersion,change){
  if(expectedVersion===undefined)return transaction('readwrite',change);
  // Check the selected revision and update both stores in one transaction.
  return transaction('readwrite',(slots,versions,fail)=>{
   const current=versions.get(key);let applied=false;
   current.onsuccess=()=>{
    if((current.result??null)!==expectedVersion)return;
    // This callback runs after transaction()'s try block. Keep any synchronous
    // failure (including metadata writes) on the same rollback path.
    try{change(slots,versions);applied=true;}catch(error){fail(error);}
   };
   return ()=>applied;
  }).then(applied=>{if(!applied)throw new Error('存档已更新，请重新选择');});
 }
 const storage={
  get available(){return !!db;},
  async getItem(key){
   return (await storage.getItemWithVersion(key)).raw;
  },
  async getItemWithVersion(key){
   if(!isSaveKey(key))throw new Error('无效存档');
   return transaction('readonly',(slots,versions)=>{
    const raw=slots.get(key),version=versions.get(key);
    return ()=>({raw:version.result===undefined?null:raw.result,version:version.result??null});
   });
  },
  async entryVersions(){
   return transaction('readonly',(_,versions)=>{
    const keys=versions.getAllKeys(),values=versions.getAll();
    return ()=>new Map(keys.result.map((key,i)=>[key,values.result[i]]).filter(([key])=>isSaveKey(key)));
   });
  },
  setItem(key,value,{expectedVersion}={}){
   if(!isSaveKey(key)||typeof value!=='string')return Promise.reject(new Error('无效存档'));
   return changeSlot(key,expectedVersion,(store,versions)=>{
    store.put(value,key);
    versions.put(crypto.randomUUID(),key);
   });
  },
  async removeItem(key,{expectedVersion}={}){
   if(!isSaveKey(key))throw new Error('无效存档');
   await changeSlot(key,expectedVersion,(store,versions)=>{
    store.delete(key);
    versions.delete(key);
   });
  },
  keys(){return transaction('readonly',(_,versions)=>versions.getAllKeys()).then(keys=>keys.filter(isSaveKey));},
  close(){db?.close();db=null;},
 };
 if(db)db.onversionchange=()=>storage.close();
 return storage;
}

// Browser verification tools use the same persistence boundary as the app.
export async function readSavedGame(key){const store=await openSaveStorage();try{return await store.getItem(key);}finally{store.close();}}
export async function writeSavedGame(key,value){const store=await openSaveStorage();try{await store.setItem(key,value);}finally{store.close();}}
export async function removeSavedGame(key){const store=await openSaveStorage();try{await store.removeItem(key);}finally{store.close();}}
