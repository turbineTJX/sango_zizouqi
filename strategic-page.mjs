import {captureArmyMarch,animateArmyMarch} from './strategic-army-markers.mjs';
import {attachStrategicMap,detachStrategicMap} from './art-strategic-map.mjs';
import {patchStrategicDOM,rememberStrategicDOM} from './strategic-dom.mjs';
import {withIntelligenceQueries} from './strategic-vision.mjs';
import {strategicView} from './strategic-view.mjs';
import {mapSeasonForDay} from './national-map-view.mjs';

// A new or restored world gets fresh selections. Ordinary repaints keep drafts.
export function resetCampaignPage(ui){
 Object.assign(ui,{
  observedBattleId:null,commandTargets:null,cityBudgetDrafts:{},pendingAction:null,
  targetPick:null,diplomacyForm:null,diplomacyDetails:null,treasurePick:null,officerPick:null,
  endingMap:false,endingOfficersPage:0,endingEventsPage:0,postbattleAppointmentDraft:{},
  domesticAlertDeferred:false,domesticProposalDeferred:false,domesticReturnPaused:null,domesticProposalAction:'',encounterNotices:new Set(),
  strategicMapView:null,mapFocusKey:null,mapCameraManual:false,mapObject:null
 });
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
 ui.mapQuickScrolls??={};
 const kind=ui.mapQuickKind||'city';
 if(ui.mapQuickResetScroll){delete ui.mapQuickScrolls[kind];ui.mapQuickResetScroll=false;}
 const list=root.querySelector('.map-quick-directory .city-directory-list');
 if(list?.clientHeight)list.scrollTop=ui.mapQuickScrolls[kind]||0;
 attachStrategicMap(root,ui,render);
 animateArmyMarch(root,positions,{advance:advanceMarch});

 return ()=>{
  const visibleKind=root.querySelector('.map-quick-directory nav [aria-pressed="true"]')?.dataset.kind;
  const visibleList=root.querySelector('.map-quick-directory .city-directory-list');
  if(visibleKind&&visibleList?.clientHeight)ui.mapQuickScrolls[visibleKind]=visibleList.scrollTop;
  detachStrategicMap(root);
 };
}
