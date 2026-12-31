import {openSaveDatabase,SAVE_DATABASE} from '../save-storage.mjs';

// The init script requests a connection before the game. Its transaction
// installs only absent slots, so a reload sees the game's last committed save.
async function seedSlots(openDatabase,database,setup,arg){
 // Context init scripts also run in the initial empty tab in Edge. It has
 // no origin or storage. Seed only the game document after navigation.
 if(location.protocol==='about:'||window!==window.top)return;
 const slots=new Map();
 setup(arg,(key,raw)=>slots.set(key,raw));
 if(!slots.size)return;
 const db=await openDatabase(indexedDB,database);
 const tx=db.transaction(['slots','slot-versions'],'readwrite');
 const data=tx.objectStore('slots'),versions=tx.objectStore('slot-versions');
 for(const [key,raw] of slots){
  const prior=versions.getKey(key);
  prior.onsuccess=()=>{
   if(prior.result!==undefined)return;
   data.put(raw,key);
   versions.put(crypto.randomUUID(),key);
  };
 }
 db.close();
}

export function addSaveFixture(target,setup,arg){
 return target.addInitScript({content:`(${seedSlots})(${openSaveDatabase},${JSON.stringify(SAVE_DATABASE)},${setup},${JSON.stringify(arg)});`});
}

// Replace a running game's fixture through its real import flow. Direct storage
// writes can be overwritten by that game's pagehide save during navigation.
export async function importSaveFixture(page,data){
 const raw=typeof data==='string'?data:JSON.stringify(data);
 await page.locator('[data-action="settings"]').first().waitFor({state:'attached'});
 await page.evaluate(()=>{document.querySelector('#page-guide-root [data-guide-action="close"]')?.click();document.querySelector('#toast .toast-message').textContent='';});
 await page.locator('[data-action="settings"]:visible').first().click();
 await page.evaluate(()=>document.querySelector('[data-guide-action="toggle"][aria-pressed="true"]')?.click());
 await page.locator('#import-file').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await page.getByText('存档导入成功',{exact:true}).waitFor();
}
