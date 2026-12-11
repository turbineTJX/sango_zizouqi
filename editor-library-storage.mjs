// Read and edit the current authored library inside one IndexedDB transaction.
export async function openEditorLibrary({factory,database,storeName,key,validate,empty,unavailable,blocked,failed}){
 if(!factory)throw Error(unavailable);
 const db=await new Promise((resolve,reject)=>{
  const request=factory.open(database,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error(blocked));
 });
 db.onversionchange=()=>db.close();
 function transact(operation){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName,operation?'readwrite':'readonly',operation?{durability:'strict'}:undefined);
   const store=tx.objectStore(storeName),read=store.get(key);let result,error;
   read.onsuccess=()=>{
    try{
     const current=read.result===undefined?empty():validate(read.result);
     result=operation?operation(current):current;
     if(result!==current){result=validate(result);store.put(result,key);}
    }catch(cause){error=cause;tx.abort();}
   };
   tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||tx.error||Error(failed));
  });
 }
 return {read:()=>transact(),update:transact,write:value=>transact(()=>value),close:()=>db.close()};
}
