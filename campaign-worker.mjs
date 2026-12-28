// Release tables must be installed before loading the synchronous engine graph.
// The worker calls the same handlers as the foreground and headless audits.
let engineReady,peachAffairs;
const loadEngine=()=>engineReady??=import('./strategic-campaign.mjs');
self.onmessage=async({data})=>{
 if(!data.id){
  if(data.runtimeData)globalThis[Symbol.for('sango.runtime-data')]=data.runtimeData;
  if(data.preload)void loadEngine().catch(()=>{engineReady=null;});
  // The lesson runs in a separate worker instance and receives only snapshots.
  if(data.action){
   try{
    if(!['snapshot','select','appoint','advance'].includes(data.action))throw Error('无效的教学操作');
    peachAffairs??=import('./peach-affairs.mjs').then(m=>m.createPeachAffairs());
    const lesson=await peachAffairs;
    self.postMessage(lesson[data.action](data.key));
   }catch(error){self.postMessage({error:error?.message||String(error)});}
  }
  return;
 }
 const {id,state,operation}=data;
 try{
  const engine=await loadEngine();
  if(operation==='archive'){
   const {inspectArchiveRaw}=await import('./save-archives.mjs'),{validateGameSave}=await import('./game-save-validation.mjs');
   const archive=inspectArchiveRaw(data.raw,data.manual,validateGameSave);
   if(!data.includeState)delete archive.state;
   self.postMessage({id,archive});return;
  }
  const start=performance.now();
  const {activateOfficerLibrary}=await import('./officer-catalog.mjs');activateOfficerLibrary(state.officerLibrary);
  if(state.campaign?.scenarioDocument){
   const {restoreCustomScenario}=await import('./national-scenarios.mjs');restoreCustomScenario(state.campaign);
  }
  if(state.campaign.revolts?.foundings.length)(await import('./revolt-state.mjs')).restoreHouses(state.campaign);
  const day=state.campaign.day;
  const result=operation==='begin'?engine.beginExecution(state):engine.advanceCampaignDay(state);
  // Finish the usual autosave preparation on this detached world. The UI
  // still owns cancellation, the commit and the actual storage transaction.
  let saveRaw;
  if(data.prepareSave&&(state.campaign.day!==day||operation==='begin'&&!result)){
   const {updateCityBudgetAlerts}=await import('./city-budget.mjs');
   const {recordOfficerActivities}=await import('./officer-activity.mjs');
   updateCityBudgetAlerts(state);recordOfficerActivities(state);
   saveRaw=engine.serializeCampaign(state);
  }
  self.postMessage({id,state,result,saveRaw,computeMs:performance.now()-start});
 }catch(error){self.postMessage({id,error:error?.message||String(error)});}
};
