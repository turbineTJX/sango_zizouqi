// Release tables must be installed before loading the synchronous engine graph.
// The worker calls the same handlers as the foreground and headless audits.
let engine;
self.onmessage=async({data})=>{
 if(!data.id){if(data.runtimeData)globalThis[Symbol.for('sango.runtime-data')]=data.runtimeData;return;}
 const {id,state,operation}=data;
 try{
  engine??=await import('./strategic-campaign.mjs');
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
  const day=state.campaign.day;
  const result=operation==='begin'?engine.beginExecution(state):engine.advanceCampaignDay(state);
  // Finish the usual autosave preparation on this detached world. The UI
  // still owns cancellation, the commit and the actual storage transaction.
  let saveRaw;
  if(data.prepareSave&&state.campaign.day!==day){
   const {updateCityBudgetAlerts}=await import('./city-budget.mjs');
   const {recordOfficerActivities}=await import('./officer-activity.mjs');
   updateCityBudgetAlerts(state);recordOfficerActivities(state);
   saveRaw=engine.serializeCampaign(state);
  }
  self.postMessage({id,state,result,saveRaw,computeMs:performance.now()-start});
 }catch(error){self.postMessage({id,error:error?.message||String(error)});}
};
