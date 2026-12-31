import {captureArmyMarch,animateArmyMarch} from './strategic-army-markers.mjs';
import {attachStrategicMap,detachStrategicMap} from './art-strategic-map.mjs';
import {patchStrategicDOM,rememberStrategicDOM} from './strategic-dom.mjs';
import {cityIntelligence,withIntelligenceQueries} from './strategic-vision.mjs';
import {banditMapMarkup} from './bandit-view.mjs';
import {strategicView} from './strategic-view.mjs';
import {mapSeasonForDay} from './national-map-view.mjs';

export const MAP_DAY_MS=3000;

// Ownership, revealed places and bandits still affect more than one
// map layer. Fall back to mounting the complete map when its layout changes.
function mapLayout(s){
 return withIntelligenceQueries(s,()=>{
  return JSON.stringify([s.campaign.playerFaction,banditMapMarkup(s),s.cities.map(c=>{
   const info=cityIntelligence(s,c.id);
   return [c.id,info.owner,info.visible,!!info.data];
  })]);
 });
}
export function canRefreshMapDay(root,source,state){
 const before=source.campaign,after=state.campaign;
 const begin=after.day===before.day&&before.phase==='planning'&&after.phase==='executing';
 return (begin||after.day===before.day+1)&&after.scenarioId===before.scenarioId&&
  !!root.querySelector('.national-world.map-gpu-active [data-map-forces]')&&mapLayout(source)===mapLayout(state);
}

// A new or restored world gets fresh selections. Ordinary repaints keep drafts.
export function resetCampaignPage(ui){
 Object.assign(ui,{
  observedBattleId:null,commandTargets:null,cityBudgetDrafts:{},pendingAction:null,
  targetPick:null,diplomacyForm:null,diplomacyDetails:null,treasurePick:null,officerPick:null,
  planTab:null,keptProposals:new Set(),commandReturn:null,interruption:null,
  endingMap:false,endingOfficersPage:0,endingEventsPage:0,postbattleAppointmentDraft:{},
  domesticAlertDeferred:false,domesticProposalDeferred:false,domesticReturnPaused:null,domesticProposalAction:'',encounterNotices:new Set(),
  strategicMapView:null,mapFocusKey:null,mapCameraManual:false,mapObject:null,openingFolded:false,foldedHarvest:null,
  affairsReturn:null,affairsQuery:''
 });
}

// The previous DOM still identifies the list being left, even if ui already
// points to a different tab. Apply the same rules when reusing the live map.
export function rememberDirectoryScroll(root,ui){
 const panel=root.querySelector('.map-quick-directory');
 const kind=panel?.querySelector('nav [aria-pressed="true"]')?.dataset.kind;
 if(!kind)return;
 const list=panel.querySelector('.city-directory-list');
 if(list?.clientHeight)(ui.mapQuickScrolls??={})[kind]=list.scrollTop;
}
export function restoreDirectoryScroll(root,ui){
 if(!ui.mapDirectoryOpen)return;
 const kind=ui.mapQuickKind||'city';
 if(ui.mapQuickResetScroll){delete ui.mapQuickScrolls?.[kind];ui.mapQuickResetScroll=false;}
 const list=root.querySelector('.map-quick-directory .city-directory-list');
 if(list)list.scrollTop=ui.mapQuickScrolls?.[kind]||0;
}
export function mountCampaignPage(root,state,ui,advanceMarch,render){
 const positions=captureArmyMarch(root);
 const terrain=root.querySelector(':scope > .strategy-map-first .national-map-terrain .ancient-atlas-terrain');
 const preserveTerrain=!!state.campaign.scenarioId&&terrain?.dataset.season===mapSeasonForDay(state.campaign.day,ui.mapSeason);
 const markup=withIntelligenceQueries(state,()=>strategicView(state,ui,{preserveTerrain,layeredTerrain:true,deferHiddenPanel:true}));
 if(!preserveTerrain||!patchStrategicDOM(root,markup)){
  root.innerHTML=markup;
  rememberStrategicDOM(root);
 }
 restoreDirectoryScroll(root,ui);
 attachStrategicMap(root,ui,render);
 animateArmyMarch(root,positions,{advance:advanceMarch,duration:ui.paused?undefined:MAP_DAY_MS});

 return ()=>{
  rememberDirectoryScroll(root,ui);
  detachStrategicMap(root);
 };
}
