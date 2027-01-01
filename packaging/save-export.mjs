import {randomUUID} from 'node:crypto';
import {open,rename,unlink} from 'node:fs/promises';
import {dirname,join} from 'node:path';

// Never truncate the player's previous backup while exporting a replacement.
// Stage on the same volume so the final rename cannot become a copy.
export async function writeSaveExport(destination,data){
 const temporary=join(dirname(destination),'.sango-'+randomUUID()+'.tmp');
 const file=await open(temporary,'wx',0o600);
 try{
  try{
   await file.writeFile(data,'utf8');
   await file.sync();
  }finally{await file.close();}
  await rename(temporary,destination);
 }catch(error){
  await unlink(temporary).catch(()=>{});
  throw error;
 }
}
