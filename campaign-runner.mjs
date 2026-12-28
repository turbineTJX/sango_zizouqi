// A calculation owns a detached world. Only its current caller may commit it.
// Cancelling never changes the last committed day, resources or random states.
export class CampaignRunner {
 constructor({createWorker=()=>new Worker(new URL('./campaign-worker.mjs',import.meta.url),{type:'module'}),runtimeData=globalThis[Symbol.for('sango.runtime-data')]}={}){
  this.createWorker=createWorker;this.runtimeData=runtimeData;this.sequence=0;this.pending=null;this.worker=null;
 }
 get busy(){return !!this.pending;}
 run(state,operation='day'){
  return this.request({state,operation});
 }
 inspectArchive(raw,manual=false,includeState=false){return this.request({operation:'archive',raw,manual,includeState});}
 // Load code and tables while the player plans. No world is sent and no
 // time is advanced. A failed warm-up can retry on the next real request.
 preload(){
  if(this.worker)return;
  try{this.startWorker(true);}catch(error){this.fail(error);}
 }
 startWorker(preload=false){
  const worker=this.worker=this.createWorker();
  worker.onmessage=({data})=>{
   const commit=()=>{
    if(this.pending?.id!==data.id)return;
    const pending=this.pending;this.pending=null;
    if(data.error)pending.reject(Error(data.error));else pending.resolve(data);
   };
   // Deserialize and draw on separate frames. A pause between them
   // invalidates the request just like a pause during simulation.
   if(data.saveRaw&&globalThis.requestAnimationFrame)requestAnimationFrame(()=>setTimeout(commit,0));
   else commit();
  };
  worker.onerror=event=>{if(this.worker!==worker)return;event.preventDefault?.();this.fail(Error(event.message||'Campaign worker failed'));};
  worker.onmessageerror=()=>{if(this.worker===worker)this.fail(Error('Campaign result could not be read'));};
  worker.postMessage({runtimeData:this.runtimeData,preload});
  return worker;
 }
 request(payload){
  if(this.pending)throw Error('A campaign calculation is already running');
  return new Promise((resolve,reject)=>{
   const id=++this.sequence;this.pending={id,resolve,reject};
   try{
    (this.worker||this.startWorker()).postMessage({id,...payload});
   }catch(error){this.fail(error);}
  });
 }
 fail(error){const pending=this.pending;this.pending=null;this.worker?.terminate();this.worker=null;pending?.reject(error);}
 cancel(){const pending=this.pending;if(!pending)return;this.pending=null;this.worker?.terminate();this.worker=null;pending.resolve(null);}
 destroy(){this.cancel();this.worker?.terminate();this.worker=null;}
}
