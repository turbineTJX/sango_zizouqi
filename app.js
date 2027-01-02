import {timeLeft} from './skill-time.mjs';
import {marchSummary} from './campaign-info-status.mjs';
import {troopFace,selectFace} from './army-setup-view.mjs';
import {durability} from './page-visuals.mjs';
import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {bandIndex,loyaltyText} from './officer-bands.mjs';
import {recordScenarioFrame,scenarioReplayRecord} from './campaign-recording.mjs';
import {integerText,percentText,attributeText,playbackSpeedText} from './number-rules.mjs';
import {deploymentSupportModel,deploymentSupportInfo,deploymentSupportOverlay} from './deployment-support.mjs';
import {equippedTreasureIds,treasureSlot} from './treasure-equipment.mjs';
import {assignmentCandidates,assignmentPickerMarkup,selectScoutField} from './assignment-picker.mjs';
import {icon,troopIcon} from './ui-icons.mjs';
import {installCommandControls} from './ui-controls.mjs';
import {TeamworkReader,teamworkCard,teamworkReview} from './teamwork-feedback.mjs';
import {CampaignRunner} from './campaign-runner.mjs';
import {ArchiveReader} from './archive-reader.mjs';
import {validateGameSave} from './game-save-validation.mjs';
import {patchMarkup,patchElement,patchStrategicDOM,forgetMarkup} from './strategic-dom.mjs';
import {installStrategicGestures} from './strategic-gestures.mjs';
import {domesticAssignmentError,domesticStaffing} from './domestic-staffing.mjs';
import {appointBattleRoles} from './battle-appointments.mjs';
import {appointEncounterRoles} from './strategic-campaign.mjs';
import {pendingCourt,decideCourt} from './succession.mjs';
import {courtDialog,prisonerPanel,prisonerConfirmation} from './court-view.mjs';
import {decidePrisoner} from './captive-affairs.mjs';
import {pendingArmyAppointments,confirmPostbattleAppointments} from './postbattle-appointments.mjs';
import {reinforcementArrivalMarkup,appointmentResultMarkup,battleStrength,reinforcementWaveText} from './battle-experience-view.mjs';
import {armyAppointmentCandidates} from './army-appointments.mjs';
import {appointmentFields} from './army-appointments-view.mjs';
import {isNativeApplication,saveLocationText,exportSaveFile,installNativeLifecycle,exitApplication} from './runtime-platform.mjs';
import {treasureDesign} from './data/design/treasures.mjs';
import {treasuresMarkup,treasureUnitMarkup,kitBrowser,filterItems} from './treasure-view.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
import {grantTreasure,storeTreasure} from './treasures.mjs';
import {buildingEffectText} from './building-rules.mjs';
import {setCityBudget,updateCityBudgetAlerts} from './city-budget.mjs';
import {changeOfficerGrade,repayPayroll} from './officer-salaries.mjs';
import {officePanel} from './office-view.mjs';
import {officeConfirmation,respondToOffice} from './office-decisions.mjs';
import {payrollConfirmation} from './payroll-view.mjs';
import {combatType,combatFamily,equipmentNames,troopTypes,isWeaponTactic} from './troop-equipment.mjs';
import {siegeFigureMarkup,siegeAppearance} from './unit-appearance.mjs';
import {highestAptitudeTroop,battleTroopTypes} from './troop-choice.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {officerActivityMarkup,siteActivityMarkup} from './officer-activity-view.mjs';
import {domesticPriority,setDomesticPriority,fillFactionAppointments,appointmentReview,setCityFocus,keepCityAppointment} from './faction-affairs.mjs';
import {assignDiplomat,dismissDiplomat,setDiplomaticGoal,setDiplomaticBudget,approveDiplomaticProposal,decideDiplomaticProposal,cancelDiplomaticOrder} from './diplomacy.mjs';
import {replayFrames} from './campaign-replay.mjs';
import {battleDay,battleDays,battleClock,commandTiming,battleSteps} from './player-time.mjs';
import {customArmyColumns,arrivalLabel,battleArrivalLabel,hasArrivedAtBattle,removeCustomReinforcement} from './reinforcement-arrival.mjs';
import {BATTLE_EVENTS,battleEventSummary} from './battle-events.mjs';
import {campaignLesson,lessonInstruction,nextCampaignLesson,completedLessons,rememberLessonVictory} from './campaign-lessons.mjs';
import {battleReportMarkup,campaignReportMarkup} from './battle-report-view.mjs';
import {offersScoutLesson,scoutLessonStage,scoutLessonReport} from './opening-scout-lesson.mjs';
import {battleJournalMarkup,battleLogFilters,updateBattleJournal} from './report-presentation.mjs';
import {captureScenarioDeployment,restoreScenarioDeployment} from './scenario-deployment.mjs';
import {activityReportMarkup} from './reward-presentation.mjs';
import {reportSceneMarkup,reportBuildingView} from './report-scene.mjs';
import {pendingReportDecisions,acknowledgeDomesticAlerts,domesticAlertsMarkup} from './domestic-feedback.mjs';
import {recentActivityReports} from './activity-nodes.mjs';
import {MAP_DAY_MS,canRefreshMapDay,mountCampaignPage,resetCampaignPage,rememberDirectoryScroll,restoreDirectoryScroll} from './strategic-page.mjs';
import {captureArmyMarch,animateArmyMarch} from './strategic-army-markers.mjs';
import {historicalBattleDraft,HISTORICAL_BATTLES} from './historical-battle-library.mjs';
import {battleMap} from './data/design/battle-maps.mjs';
import {savedBattleScenario} from './scenario-catalog.mjs';
import {createTreasureEditor} from './treasure-editor.mjs';
import {createBattleMapEditor} from './battle-map-editor.mjs';
import {createOfficerEditor} from './officer-editor.mjs';
import {createScenarioEditor} from './scenario-editor.mjs';
import {mapCatalog,applyMapToDraft} from './battle-map-library.mjs';
import {battleGridMarkup,updateBattleAims,mapTitleMarkup} from './battle-map-view.mjs';
import {battleBuildingArtwork,decorateBattleBuildings} from './battle-building-art.mjs';
import {configureReserveEntry,previewReserveEntry} from './reserve-entry.mjs';
import {marchModes,armyStrategicTrait} from './strategic-traits.mjs';
import {setArmyMarchMode} from './strategic-campaign.mjs';
import {battleBondsMarkup,personalBondsMarkup,bondsMarkup} from './bond-display.mjs';
import {dispatchScout,recallScout,scoutRoute,scoutAssignments} from './scouting.mjs';
import {editRouteWaypoint,attachMapRouteEditor} from './map-route-editor.mjs';
import {TARGET_TITLES,mapTargetCandidates,targetMapMarkup,syncMapTargetAttributes,mapTargetSummary,mapTargetSearchMarkup} from './map-target-picker.mjs';
import {centeredMapView} from './strategic-map-camera.mjs';
import {scoutSelection,scoutingMarkup,scoutingReportMarkup,scoutPointPlan,changeScoutRoute,undoScoutRoute,scoutRouteControls,scoutDetours} from './scouting-view.mjs';
import {banditMarkup} from './bandit-view.mjs';
import {intelligenceWorld,cityVisible,withIntelligenceQueries} from './strategic-vision.mjs';
import {installDecisionPreviews} from './decision-items.mjs';
import {installBondHover} from './bond-hover.mjs';
import {installStatusInspection} from './status-inspection.mjs';
import {FACTION_DIRECTORIES,FACTION_DIRECTORY_TITLES,factionDirectoryRows,factionDirectoryMarkup,mapQuickDirectory,mapDirectoryData} from './faction-directory.mjs';
import {canPrepareSiegeDefense} from './strategic-roster.mjs';
import {frontlineCapacity,armyFrontlineCapacity,validFrontline} from './army-trait-rules.mjs';
import {BATTLE_LOG_KINDS,BATTLE_LOG_LIMIT} from './battle-log.mjs';
import {isAreaStratagem,stratagemScopeText} from './stratagem-area.mjs';
import {areaPreview,nearestAreaCell,stratagemZonesMarkup,stratagemTargetIds} from './stratagem-area-view.mjs';
import {retreatDestinations,configureRetreatDestination} from './strategic-retreat.mjs';
import {bondOverview} from './bond-reference.mjs';
import {abilityReference,abilityButton,abilityOverview,shipLoadoutMarkup} from './ability-reference.mjs';
import {traitChips} from './trait-display.mjs';
import {detailTable,openListDetail,listDetail} from './ui-detail-table.mjs';
let listDialog;
import {mapNode,mapNodes,isJunction} from './road-network.mjs';
import {hidden,decoyTargets,detected} from './battle-status-rules.mjs';
import {battleStratagemSource} from './engine.mjs';
import {BATTLE_FORMATIONS,formationId,formationCell,gatePriorityCell,cellEffects,unitFormationCell,chooseBattleFormation} from './battle-formations.mjs';
import {battleCouncilMarkup,battleReserveBenchMarkup,changeBattleCouncil,configureCouncilRetreat,syncCouncilDeployment} from './battle-council.mjs';
import {createModalScrollMemory} from './modal-scroll.mjs';
import {pageGuideId} from './page-guides.mjs';
import {createPeachTutorial,peachBattleHint,peachReportActions} from './peach-tutorial.mjs';
import {createPageGuideView} from './page-guide-view.mjs';
import {createDetailPanels,isObjectDetail,captureInteractionFocus,restoreInteractionFocus,visibleFocusTargets} from './detail-panels.mjs';
import {ARCHIVE_PREFIX,archiveSummary,listArchives,readArchiveSnapshot,readArchiveBytes,writeArchive,deleteArchive,archivesMarkup,readArchive} from './save-archives.mjs';
import {SAVE_KEY,HISTORY_SAVE_KEY,openSaveStorage,MAX_SAVE_BYTES} from './save-storage.mjs';
import {saveScenarioUnit,newScenarioSetup,newBattleSetup,scenarioSetupMarkup,scenarioSetupSteps,scenarioSetupError,scenarioSetupDraft,scenarioSetupUnits,scenarioSetupOfficer,changeScenarioSetup,applyBattleSetup,scenarioReviewMarkup} from './scenario-setup.mjs';
import {playerFaction,playerHome} from './player-faction.mjs';
import {setCombatPage,switchCombatPage,combatComparison} from './combat-comparison.mjs';
import {sortRows,sortButton} from './list-sort.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {newMilitaryFlow,militarySteps,previewMilitaryFlow,militaryFlowMarkup,encounterFlowMarkup,siegeDefenseOptionsMarkup} from './military-flow.mjs';
import {releaseCaptive,ransomCost} from './officer-fates.mjs';
import {battleUnitSummaryMarkup,battleTacticDetailMarkup,battleTacticAvailability,commandRallyPreview} from './battle-info.mjs';
import {battleInspectionBriefMarkup,battleInspectionTacticsMarkup,battleInspectionContextMarkup,battleInspectionStatusesMarkup} from './battle-inspection-view.mjs';
import {battleHelpMarkup} from './battle-help.mjs';
import {createBattleOnboarding} from './battle-onboarding.mjs';
import {campaignInfoMenu,campaignInfoMarkup,campaignInfoDetail,campaignInfoSections,rememberInfoDirectory,selectInfoDirectory} from './campaign-info.mjs';
import {mapObjectActions,mapObjectMenu} from './map-object-menu.mjs';
import {cityForce} from './city-units.mjs';
import {commandMarchPreview,setCommandReverse,selectCommandOfficers,selectCommandArmy,resetCommandTarget,selectCommandPoint,editCommandWaypoint,removeCommandUnit,changeCommandUnit,newCommand,commandRoute,commandSteps,commandMarkup,commandCanAdvance,prepareCommandFormation,expeditionFormation} from './strategic-command.mjs';
import {diplomaticSelection,diplomaticPlanPreview} from './diplomacy-view.mjs';
import {previewBattlePlacement} from './battle-deployment.mjs';
import {updateAppointmentSelection} from './army-appointments-view.mjs';
import {tacticUsesLeft,tacticUseLimit,tacticThresholdText,isShipTactic} from './tactic-tempo.mjs';
import {commanderStratagems,selectStratagemSource,stratagemEffectText,stratagemEffectSummary} from './stratagems.mjs';
import {cancelPlayerOrder,executePendingOrder,currentDomesticWork,requestStrategicOrder,strategicOrderLabel} from './strategic-orders.mjs';
import {DIRECTIONS,pendingDomesticProposals,decideDomesticProposal,setGovernorApproval,assignmentFor} from './domestic.mjs';
import {domesticApprovalMarkup,visibleDomesticProposals} from './domestic-proposal-view.mjs';
import {openGrainRelief,grainReliefView,selectGrainSource,updateGrainInput,reliefCommand} from './grain-relief.mjs';
import {interruptionMarkup,officerWorkMarkup,reassignmentMarkup,draftComparisonMarkup} from './strategic-order-view.mjs';
import {campaignOfficers,campaignRosterMarkup,cityRosterMarkup,pickerReason} from './strategic-roster.mjs';
import {aptitudesMarkup,aptitudeGrade} from './aptitude-display.mjs';
import {initializeTacticLearning,LEARNING_TROOPS,troopAptitude,sharedNavalOrders} from './tactic-learning.mjs';
import {nationalLobby,nationalDetail,nationalDetailMarkup,nationalStrategies,nationalStrategyMarkup} from './national-lobby.mjs';
import {setFactionStrategies} from './strategic-ai.mjs';
import {campaignEndingMarkup} from './campaign-ending-view.mjs';
import {nationalScenario,restoreCustomScenario} from './national-scenarios.mjs';
import {campaignFactions,restoreHouses} from './revolt-state.mjs';
import {canTrain} from './domestic.mjs';
import {art} from './art-assets.mjs';
import {BattleArt} from './art-battle.mjs';
import {SceneLoading,waitForSceneImages} from './scene-loading.mjs';
import {BattleLabels,battleMapStatusMarkup} from './battle-labels.mjs';
import {battleHealth,battleHealthText,battleHealthStyle} from './battle-health-view.mjs';
let battleLabels=null;
import {attachStrategicMap,detachStrategicMap,canReuseMap,updateMapView,refreshMapStaff} from './art-strategic-map.mjs';
import {newCampaign,setObserverFaction,serializeCampaign,isPlanning,canEditArmy,armyBattle,activeBattles,battleRecord,beginExecution,advanceCampaignStep,advanceCampaignDay,canCommandCampaignBattle,chooseEncounter,takeOverBattle,viewCampaignMap,recruitCampaign,splitCampaignArmy,mergeCampaignArmies,createCampaignArmy,commissionProject,relieveCity,appointGovernor,changeCampaignTroop,prepareAutoSiegeDefense,relinquishSiegeDefense,validateCampaign,calendar,orderCampaignArmy,transferOfficer,assignDomestic} from './strategic-campaign.mjs';
import {cityDomesticMarkup,campaignJournalMarkup,campaignBattleBar,snapshotMarkup,commandMap,factionAffairsMarkup,battlesPanel,replayMarkup,replayView,observedBattleMarkup,observedBattleView,campaignBattleName,campaignBattleDate,strategicView} from './strategic-view.mjs';
import {campaignTurnControl,factionNavigation,mapPlayback} from './strategic-hud.mjs';
import {turnPlan} from './turn-planning.mjs';
import {turnPlanMarkup} from './turn-plan-view.mjs';
import {openCouncil,refreshCouncilDraft,changePolicy,conveneCouncil,answerCouncil,adoptCouncil,canDraftCouncil} from './council-plan.mjs';
import {councilMarkup,councilReports} from './council-view.mjs';
import {domesticDirectionMarkup} from './domestic-direction-view.mjs';
import {governorApprovalControl} from './domestic-governance-view.mjs';
const treasureEditor=await createTreasureEditor({onRender:render,onMessage:message=>toast(message),onBack:()=>showLobby(ui.treasureEditorReturn||'modes'),onDecorate:root=>art.decorate(root)});
const newGame = (scenarioId='guandu-200',faction='cao',options={}) => newCampaign(521200,scenarioId,faction,{...options,treasureDesigns:treasureEditor.pack.treasures});
function nationalResume(data){
 const campaign=data.campaign;
 if(!nationalScenario(campaign?.scenarioId))return null;
 return {scenarioId:campaign.scenarioId,day:campaign.day,progress:archiveSummary(data).progress,playerFaction:playerFaction(data),allAI:campaign.allAI};
}
const validateSave=validateGameSave;
import {troopCapacity,formedUnitCount,MAX_ARMY_UNITS} from './troop-capacity.mjs';
import {relationshipInfo,setRelationshipType,RELATIONSHIP_TIERS} from './relationships.mjs';
import {OFFICER_BY_ID,activateOfficerLibrary,withOfficerLibrary} from './officer-catalog.mjs';
import {rosterMarkup,officerCommandMarkup,officerDetailMarkup,officerProfileMarkup,relationshipEditorMarkup} from './officer-roster.mjs';
import {makeOfficer} from './engine.mjs';
import { unitAttributes, ATTRIBUTE_LABELS } from './unit-stats.mjs';
import {intentIncome, officerLevel, passiveDamageTaken} from './passives.mjs';
import {meritNeeded} from './progression.mjs';
import { shieldLayers } from './tactics.mjs';
import { TACTICS_BOOK, defaultTacticIds, CATEGORY_NAMES } from './tactics.mjs';
import { TROOPS, FACTIONS, GRID, COMBAT, armyTroops, armyById, cityById, startBattle, stepBattle, issueCommand, settleBattle, activeUnits, recruit, splitArmy, mergeArmies } from './engine.mjs';
import {visibleStatuses,inspectionStatuses} from './status-display.mjs';
import { BattleEffects } from './battle-effects.mjs';
import {GameAudio} from './game-audio.mjs';
import {BattleAudioReader,interactionCue} from './audio-events.mjs';
import {BattleVoiceReader,StrategicVoiceReader,isVoiceRuler} from './officer-voice-events.mjs';
import {officerVoiceLine} from './officer-voice-lines.mjs';
import {MusicDirector} from './music-director.mjs';
import {assetCatalog} from './asset-catalog.mjs';
import {tacticPowerPreview} from './tactic-power.mjs';
import {statusPower,tacticGrid,personalTactic} from './tactics.mjs';
import { HEX_ASPECT, hexCellStyle } from './hex-grid.mjs';
import { CommandCue } from './command-cue.mjs';
import {generateBattle} from './battle-generator.mjs';
import {mountLobbyPage,campaignLobby,modeLobby} from './campaign-lobby.mjs';
import {defaultCustomBattle,validateCustomBattle,customRoles,customParticipants,customBattleTotals,customTroopBudget,customReserveTroops,swapCustomBattle,customBattleMarkup} from './custom-battle.mjs';
import {canOccupy,waveSummary,terrainAt,unitTerrain,BATTLE_TERRAINS,TERRAIN_NAMES,TERRAIN_HELP} from './battlefield.mjs';
import {armyCommanders,officerStratagems,armyStratagems,battleStratagems,commandUnavailableReason,commandIncome,COMMAND_RESOURCE,battleWounded,attackRange,unitTactics,hasStatus,STRATAGEMS,isDeploying,isBattleCouncil,isReinforcementCouncil,openReinforcementCouncil,confirmReinforcementCouncil,deployUnit,reserveDeploymentUnit,resetDeployment,configureBattleTerrain,lockDeployment,commandIntellect} from './engine.mjs';
import {SCENARIOS,createScenario,scenarioDraft} from './scenarios.mjs';

const storageKey = () => state.testScenario ? HISTORY_SAVE_KEY : SAVE_KEY;
const routeKey = () => location.hash === '#historical-battle' ? HISTORY_SAVE_KEY : SAVE_KEY;
const $ = selector => document.querySelector(selector);
installDecisionPreviews();
const bondHover=installBondHover({decorate:root=>art.decorate(root)});
installStatusInspection();
const esc = value => String(value ?? '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
const fmt = value => Math.round(value).toLocaleString('zh-CN');
const compact = fmt;
const saveStorage=await openSaveStorage();
const automaticSnapshots=new WeakMap();
// The first map interval starts on the player's click. Even when planning
// outlasts that interval, show and durably save its result before advancing.
const turnStartPainted=new WeakMap();
function restoreAutomaticSave(raw,restored=validateSave(JSON.parse(raw))){
 automaticSnapshots.set(restored,{raw,write:null});
 return restored;
}
let state, loadWarning = '';
let hall=null;
const campaignRunner=new CampaignRunner();
const archiveReader=new ArchiveReader(),archiveReadOptions={inspect:(...args)=>archiveReader.inspect(...args)};
function cancelCampaignCalculation(){const busy=campaignRunner.busy;campaignRunner.cancel();ui.campaignComputing=false;if(busy)campaignProgress();}
try {
 const raw=await saveStorage.getItem(routeKey());
 state=raw===null?newGame():restoreAutomaticSave(raw);
}catch{
 state=newGame();
 history.replaceState(null,'',location.pathname+location.search);
 loadWarning=saveStorage.available?'此存档无法读取，原件已保留。可在读取列表中备份原件或选择其他进度。':'本机存档存储不可用，请在设置中导出当前进度。';
}
const ui = { army: state.armies.find(a => a.faction === playerFaction(state))?.id, city: playerHome(state), mode: 'map', modal: null, paused: true, speed: 1, effectMode: 'clear', deploymentSelection: null, selectedSplit: new Set(), savedAt: null, lastTime: 0, catalogQuery:'',catalogKind:'all',catalogSort:'source',catalogPage:0 };
const battlePortrait=matchMedia('(max-width: 600px) and (orientation: portrait)');
activateOfficerLibrary(state.officerLibrary);
battlePortrait.addEventListener('change',()=>{if((state.battle||ui.observedBattleId)&&ui.mode!=='lobby'&&battlePortrait.matches){ui.paused=true;if(state.battle)updateBattle();else campaignProgress();}});
let practice=null;
let guideWasPaused=true;
let guideStorage;try{guideStorage=localStorage;}catch{}
const battleOnboarding=createBattleOnboarding(guideStorage);
function battleGuideCue(id){
 const b=state.battle;
 if(practice||!b||state.testScenario?.lessonId||ui.mode==='lobby'||ui.modal||ui.textDetails||battlePortrait.matches||
    !['deployment','combat'].includes(id)||ui.areaDraft||ui.deploymentSelection||ui.councilOpen)return;
 return battleOnboarding.cue({key:`${state.testScenario?.seed??state.seed}:${b.id}`,locked:b.deploymentLocked,
  result:!!b.result,panel:ui.battlePanel,paused:ui.paused});
}
const audio=new GameAudio({storage:guideStorage,onChange:refreshAudioControls,onError:message=>toast(message,'error'),onVoice:showOfficerVoice});
const battleAudio=new BattleAudioReader();
const battleVoice=new BattleVoiceReader(),strategicVoice=new StrategicVoiceReader();
const musicDirector=new MusicDirector();
const teamwork=new TeamworkReader();
let teamworkNotice,teamworkTimer;
function clearTeamworkNotice(){
 clearTimeout(teamworkTimer);
 teamworkNotice?.remove();teamworkNotice=null;
}
function syncTeamwork(map){
 const active=!!(map&&state.campaign&&!state.finished&&!document.hidden&&!ui.observedBattleId);
 const blocked=!!(ui.modal||ui.textDetails||pageGuides.isOpen||ui.rewardMapReport||listDialog?.open);
 const reset=teamwork.world!==state||teamwork.faction!==playerFaction(state);
 const row=teamwork.read(state,{active,blocked});
 if(reset||!active||blocked)clearTeamworkNotice();
 if(!row||!active||blocked)return;
 // Keep a breakthrough visible even when the next day brings an ordinary result.
 if(teamworkNotice&&Number(teamworkNotice.dataset.weight)>=row.weight)return;
 clearTeamworkNotice();
 const notice=document.createElement('div');
 notice.className='teamwork-notice';
 notice.setAttribute('role','status');
 notice.setAttribute('aria-live','polite');
 notice.dataset.weight=row.weight;
 notice.innerHTML=teamworkCard(row,{scene:true});
 document.body.append(notice);art.decorate(notice);
 teamworkNotice=notice;
 teamworkTimer=setTimeout(clearTeamworkNotice,4600);
}
function showOfficerVoice(line){
 const el=document.getElementById('officer-voice');if(!el)return;el.hidden=!line;if(!line)return;
 el.dataset.side=String(line.side??0);el.querySelector('[data-voice-name]').textContent=(line.side===1?'敌 · ':'')+line.name+(line.context||line.label?' · '+(line.context||line.label):'');el.querySelector('[data-voice-text]').textContent=line.text;
}
function acknowledgeOfficer(id,event='acknowledge'){
 const officer=OFFICER_BY_ID[id];if(officer)void audio.playOfficer({...officerVoiceLine(officer,event,{sovereign:isVoiceRuler(state,id)}),priority:7});
}
installCommandControls();
function refreshAudioControls(){
 for(const button of document.querySelectorAll('[data-action="audio-toggle"]')){const muted=audio.preferences.muted;button.setAttribute('aria-pressed',String(muted));button.setAttribute('aria-label',muted?'开启声音':'静音');button.title=muted?'开启声音':'静音';}
 for(const el of document.querySelectorAll('[data-audio-status]'))el.textContent=audio.statusText();
}
let audioModal,voiceState,voiceBattle,voiceLobby,voicePaused,voiceModal;
function syncAudioScene(){
 const lobby=ui.mode==='lobby'||(!state.battle&&!!state.testScenario),b=!lobby?state.battle:null;
 if(voiceState!==undefined&&(voiceState!==state||voiceBattle!==b||voiceLobby!==lobby||voiceModal!==ui.modal||b&&ui.paused&&!voicePaused))audio.stopOfficerSpeech();
 voiceState=state;voiceBattle=b;voiceLobby=lobby;voicePaused=ui.paused;voiceModal=ui.modal;
 if(!b){battleAudio.read(null);battleVoice.read(null);}
 syncTeamwork(!lobby&&!b);
 const reportIds=['journal-reports','council'].includes(ui.modal)&&!ui.textDetails&&!pageGuides.isOpen?[...document.querySelectorAll('#overlay-root [data-report-node]')].map(el=>el.dataset.reportNode):[];
 const currentReport=audio.officerVoice.current?.line.reportId;if(currentReport&&!reportIds.includes(currentReport))audio.stopOfficerSpeech();
 for(const line of strategicVoice.read(state,{faction:playerFaction(state),audible:!lobby&&!b&&!document.hidden&&!pageGuides.isOpen,reportIds}))void audio.playOfficer(line);
 audio.setScene(musicDirector.update(state,ui,performance.now()/1000),{soft:!!ui.modal||!!ui.textDetails||pageGuides.isOpen||!!b&&ui.paused});
 if(audioModal!==undefined&&audioModal!==ui.modal&&['domestic-alerts','domestic-proposals','encounter'].includes(ui.modal))audio.play('notify',{priority:5});
 audioModal=ui.modal;refreshAudioControls();
}
function mapIsRunning(){
 return ui.mode!=='lobby'&&state.campaign&&!state.battle&&mapPlayback(state,ui).running;
}
// Capture before SVG inspection, keyboard activation, UI sounds and act(),
// which otherwise cancels the worker even for a rejected command.
function guardMapPlayback(event){
 if(!mapIsRunning())return;
 const target=event.target;
 if(event.type==='keydown'&&!['F1','Enter',' ','Escape'].includes(event.key))return;
 if(event.key!=='F1'&&(!target.closest?.('.strategy-map-first')||target.closest('.turn-seal')))return;
 event.preventDefault();
 event.stopImmediatePropagation();
}
for(const type of ['click','dblclick','keydown'])document.addEventListener(type,guardMapPlayback,true);
document.addEventListener('click',event=>{
 const trigger=event.target.closest?.('[data-list-detail],[data-column-help]');
 if(!trigger)return;
 event.preventDefault();
 event.stopImmediatePropagation();
 clearTeamworkNotice();
 const isTeamwork=trigger.closest('.teamwork-review');
 listDialog=openListDetail(trigger,isTeamwork?teamworkReview:undefined);
 if(isTeamwork){listDialog.classList.add('teamwork-list');art.decorate(listDialog);}
},true);
document.addEventListener('pointerdown',()=>{void audio.unlock();},{capture:true,passive:true});
document.addEventListener('keydown',event=>{if(!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey)void audio.unlock();},{capture:true});
document.addEventListener('click',event=>{
 const element=event.target.closest?.('button,a[data-action],[role="button"],[data-city],[data-command-city],[data-campaign-army],[data-unit]');
 const cue=interactionCue(element);if(!cue)return;
 if(audio.active)audio.play(cue);else void audio.unlock().then(ok=>{if(ok)audio.play(cue);});
},true);
document.addEventListener('input',event=>{
 if(event.target.dataset.cityBudgetKey){const el=event.target;ui.cityBudgetDrafts??={};ui.cityBudgetDrafts[el.dataset.cityBudgetId]??={};ui.cityBudgetDrafts[el.dataset.cityBudgetId][el.dataset.cityBudgetKey]=el.value;el.removeAttribute('aria-invalid');const status=document.querySelector(`[data-budget-draft-status="${el.dataset.cityBudgetId}"]`);if(status)status.textContent='未保存';return;}
 if(event.target.id==='archive-name')ui.archiveName=event.target.value;
 const key=event.target.dataset?.audioVolume;if(!['music','sfx','voice'].includes(key))return;
 audio.setPreferences({[key]:Number(event.target.value)/100});
 event.target.style.setProperty('--slider-fill',event.target.value+'%');
 const output=document.querySelector(`[data-audio-output="${key}"]`);if(output)output.textContent=event.target.value+'%';
});
document.addEventListener('change',event=>{if(event.target.matches?.('[data-audio-track]')){audio.setPreferences({track:event.target.value});syncAudioScene();void audio.unlock();}});
let playerManualOpen=false;
async function openPlayerManual(){
 if(playerManualOpen)return;
 playerManualOpen=true;
 const wasPaused=ui.paused;cancelCampaignCalculation();ui.paused=true;syncAudioScene();
 try{await globalThis.sangoDesktop.openManual();}
 catch{toast('操作手册无法打开，请重新安装电脑版','error');}
 finally{playerManualOpen=false;ui.paused=wasPaused;ui.lastTime=performance.now();syncAudioScene();}
}
const hasSavedGames=await saveStorage.keys().then(keys=>keys.length>0).catch(()=>false);
const tutorial=createPeachTutorial({render,esc,
 enterBattle(next){
  practice={original:practice?.original??state,speed:practice?.speed??ui.speed,instructed:false};
  state=next;ui.lobbyPage='modes';ui.speed=1;ui.councilOpen=false;ui.commandTargets=null;
  restoreUI();
 },
 async leave(guides=false){
  await showLobby();
  if(guides)pageGuides.opening.start();
 }
});
const pageGuides=createPageGuideView({fieldContext:()=>({state,ui}),battleGuideCue,skipBattleGuide:()=>battleOnboarding.skip(),hasSavedGames,onIntro:()=>showLobby('tutorial'),root:document.getElementById('page-guide-root'),storage:guideStorage,getTopic:()=>pageGuideId(ui,state),decorate:root=>art.decorate(root),allowAutomatic:()=>!practice&&ui.lobbyPage!=='tutorial'&&!state.battle&&!ui.observedBattleId,openManual:globalThis.sangoDesktop?.openManual?openPlayerManual:null,
 onOpen(){guideWasPaused=ui.paused;cancelCampaignCalculation();ui.paused=true;syncAudioScene();},
 onClose(){ui.paused=guideWasPaused;ui.lastTime=performance.now();pageGuides.schedule();syncAudioScene();},
 onPreferences(){renderModal();},
 onStorageError(){toast('指引设置仅本次有效');}
});
ui.mode = location.hash==='#strategy'||(location.hash==='#historical-battle'&&state.testScenario) ? 'map' : 'lobby';

if(ui.mode==='map')restoreMapView(routeKey());
ui.customBattle = structuredClone(state.testScenario?.customBattle??defaultCustomBattle());

function saveCustomDraft(){try{localStorage.setItem('sango-custom-draft-v46',JSON.stringify(validateCustomBattle(ui.customBattle)));}catch{}}
function renderCustomDraft(){
 const editor=$('#app>.custom-workspace>.custom-battle');
 if(!editor){render();return;}
 // The atlas and historical rosters above the form are independent of the draft.
 patchElement(editor,customBattleMarkup(ui.customBattle,mapEditor.library));
 art.decorate(editor);bondHover.refresh();pageGuides.schedule();
}
function refreshCustomDraft(){
 for(const key of ['ownTeam','enemyTeam'])ui.customBattle[key+'Roles']??=customRoles(ui.customBattle,key);
 saveCustomDraft();renderCustomDraft();
}
const mapEditor=await createBattleMapEditor({onRender:render,onMessage:message=>toast(message),onBack:()=>showLobby('custom'),onApply:map=>{ui.customBattle=applyMapToDraft(ui.customBattle,map);saveCustomDraft();showLobby('custom');}});
const officerEditor=await createOfficerEditor({
 onRender:render,onMessage:message=>toast(message),onBack:()=>showLobby(ui.officerEditorReturn||'modes'),
 stopPreview:()=>audio.stopOfficerSpeech(),
 async previewVoice(officer){
  if(!audio.preferences.voice||audio.preferences.muted)return toast('请先在声音设置中开启语音','error');
  const line=officerVoiceLine(officer,'acknowledge');
  if(!line||!await audio.unlock())return toast('语音暂不可用','error');
  if(ui.mode==='lobby'&&ui.lobbyPage==='officers'&&!await audio.playOfficer(line,{preview:true}))toast('未能播放试听，请检查语音素材','error');
 }
});
if(ui.mode==='lobby')activateOfficerLibrary(officerEditor.library);
try { const draft=localStorage.getItem('sango-custom-draft-v46');if(draft)ui.customBattle=withOfficerLibrary(officerEditor.library,()=>validateCustomBattle(JSON.parse(draft))); } catch {}
const scenarioEditor=await createScenarioEditor({getOfficerLibrary:()=>officerEditor.library,onRender:render,onMessage:message=>toast(message),onBack:()=>showLobby(ui.scenarioEditorReturn||'national'),onPlay:scenarioId=>{ui.nationalDraft={scenarioId,faction:null,allAI:false};return showLobby('national','faction');}});
if(ui.mode !== 'lobby')ui.modal=state.report?'report':state.pending?'encounter':null;
try { ui.effectMode = localStorage.getItem('sango-effects-mode') === 'clear' ? 'clear' : 'full'; } catch { ui.effectMode='full'; }
let toastTimer, modalOpener;
let battleFx = null;
let battleArt = null,replayScene = null;
const sceneLoading=new SceneLoading();
const lobbyEditors={maps:mapEditor,officers:officerEditor,'scenario-editor':scenarioEditor,'treasure-editor':treasureEditor};
let unmountPage,renderedScene=null;
const commandCue = new CommandCue();
function toast(text,cue='notify') {
  audio.play(cue,{priority:cue==='order'?7:cue==='error'?5:3});
  const notice = $('#toast');
  notice.dataset.cue = cue;
  notice.querySelector('.toast-symbol').innerHTML = icon(({error:'alert',confirm:'check',order:'flag'})[cue] || 'info');
  notice.querySelector('.toast-message').textContent = text;
  notice.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => notice.classList.remove('show'), 3400);
}
async function save(silent = true,{refreshMap=true,preparedRaw,confirmation}={}) {
  if(practice||ui.mode==='lobby')return true;
  if(refreshMap)mapNeedsRefresh=true;
  cancelCampaignCalculation();
  if(state.campaign&&!preparedRaw)withOfficerLibrary(state.officerLibrary,()=>{
   const warnings=!mapNeedsRefresh&&state.cities.map(c=>c.budget.warning);
   updateCityBudgetAlerts(state);recordOfficerActivities(state);
   if(warnings&&state.cities.some((c,i)=>c.budget.warning!==warnings[i]))mapNeedsRefresh=true;
  });
  const current=state;
  let snapshot=automaticSnapshots.get(current);
  try {
    const raw=preparedRaw??(current.campaign?serializeCampaign(current):JSON.stringify(current));
    // Leaving an unchanged game must not replace newer progress from another window.
    // A repeated save while its write is pending shares that transaction's outcome.
    if(snapshot?.raw!==raw){
      snapshot={raw,write:saveStorage.setItem(storageKey(),raw)};
      automaticSnapshots.set(current,snapshot);
    }
    await snapshot.write;
    if(state===current&&automaticSnapshots.get(current)===snapshot){
      snapshot.committed=true;
      rememberMapView(storageKey());
      ui.savedAt=new Date();
      if(confirmation)toast(confirmation);
      else if(!silent)toast(current.testScenario?'战役进度已单独保存':'进度已保存到本机');
    }
    return true;
  }catch{
    if(automaticSnapshots.get(current)===snapshot)automaticSnapshots.set(current,{failed:true});
    cancelCampaignCalculation();ui.paused=true;render();
    toast('本机存档写入失败，原存档已保留，请在设置中导出当前进度','error');
    return false;
  }
}
// Saving an already rendered world or changing a preference leaves its markers intact.
const saveCurrent=()=>save(true,{refreshMap:false});
// Opening a file dialog, minimizing or closing must not silently repeat a failed
// overwrite. The paused state remains exportable and the next explicit save can retry.
const saveOnBackground=()=>automaticSnapshots.get(state)?.failed?false:saveCurrent();
function openArchives(exporting=false){
  ui.archiveFromSettings=ui.modal==='settings';
  ui.paused=true;ui.archiveExporting=exporting;ui.archiveConfirm=null;ui.archiveEntries=null;ui.archiveError=null;
  if(ui.mode!=='lobby'){
    const summary=archiveSummary(state);
    ui.archiveName=summary.scenario+(summary.faction?' · '+summary.faction:'')+' · '+summary.progress;
  }
  openModal('archives');
  void refreshArchives();
}
async function refreshArchives(request){
 request??=ui.archiveRequest=(ui.archiveRequest||0)+1;
 try{const entries=await listArchives(saveStorage,validateSave,archiveReadOptions);if(request!==ui.archiveRequest)return;ui.archiveEntries=entries;ui.archiveError=null;}
 catch{if(request!==ui.archiveRequest)return;ui.archiveError='本机存储不可用，无法读取存档列表。'+(ui.mode==='lobby'?'':'可返回设置导出当前进度。');}
 if(ui.modal==='archives')renderModal();
}
function archiveListMarkup(){return ui.archiveError?`<p>${ui.archiveError}</p>`:ui.archiveEntries?archivesMarkup(ui.archiveEntries,{exporting:ui.archiveExporting,canSave:ui.mode!=='lobby',name:ui.archiveName}):'<p role="status">正在读取存档…</p>';}
function selectedArmy() { return armyById(state, ui.army) || state.armies.find(a => a.faction === playerFaction(state)); }
function currentScenario() {
 if(practice)return {name:'桃园初战',ownName:'义军',enemyName:'黄巾军'};
 return savedBattleScenario(state.testScenario);
}
function historicalResume(saved){
 const scenario=savedBattleScenario(saved.testScenario);
 if(!scenario?.campaign||(!saved.battle&&!saved.report))return null;
 return {name:scenario.name,finished:!!saved.report,stage:saved.report?'本役已结束':isDeploying(saved.battle)?'待布阵':`第 ${battleDay(saved.battle.tick)} 天 · 已暂停`};
}
const lobbySummaries=new Map();
async function readLobbyResume(key){
  const cached=lobbySummaries.get(key);
  if(cached&&(await saveStorage.entryVersions()).get(key)===cached.version)return cached.summary;
  const {raw,version}=await saveStorage.getItemWithVersion(key);
  let summary=null;
  if(raw!==null){
   try{
    const loaded=automaticSnapshots.get(state)?.raw===raw?state:validateSave(JSON.parse(raw));
    summary=key===SAVE_KEY?nationalResume(loaded):historicalResume(loaded);
   }catch{
    if(key===HISTORY_SAVE_KEY)summary={name:'战役试玩存档不可用',stage:'版本不兼容或数据损坏，请重新开始',invalid:true};
   }
  }
  if(version)lobbySummaries.set(key,{version,summary});else lobbySummaries.delete(key);
  return summary;
}
let lobbyNavigation=0;
async function showLobby(page = 'modes',nationalStep='scenario') {
  if(practice){
   ui.mode='lobby';ui.speed=practice.speed;state=practice.original;practice=null;
   resetBattlePage();ui.commandTargets=null;
  }
  if(ui.lobbyPage==='tutorial')tutorial.stop();
  const request=++lobbyNavigation,previousState=state;
  ui.paused=true;
  if(ui.mode!=='lobby'&&!await save())return;
  let resume=null;
  try{
    if(page==='national')resume=await readLobbyResume(SAVE_KEY);
    if(page==='campaign'||page==='custom')resume=await readLobbyResume(HISTORY_SAVE_KEY);
  }catch{}
  if(request!==lobbyNavigation||state!==previousState)return;
  ui.lobbyResume=resume;
  ui.completedLessons=completedLessons(guideStorage);
  activateOfficerLibrary(officerEditor.library);
  const draftPeople=[...ui.customBattle.ownTeam,...ui.customBattle.enemyTeam,...(ui.customBattle.reinforcements||[]).flatMap(a=>a.team)];
  if(draftPeople.some(u=>!Object.hasOwn(OFFICER_BY_ID,u.id))){ui.customBattle=defaultCustomBattle();saveCustomDraft();toast('战役草稿含已删除武将，已恢复默认编制');}
  ui.lobbyPage=page;
  if(page==='tutorial')tutorial.start();
  if(page==='national')ui.nationalDraft={...ui.nationalDraft,step:nationalStep};
  ui.modal=null;ui.mode='lobby';ui.battlePanel=null;ui.observedBattleId=null;
  history.replaceState(null,'',location.pathname+location.search);render();window.scrollTo(0,0);
}
async function continueAutomaticGame(button,key){
 const request=++lobbyNavigation;
 const current=()=>request===lobbyNavigation&&ui.mode==='lobby'&&!ui.modal&&button.isConnected;
 const label=button.querySelector('strong')||button,previous=label.textContent;
 button.disabled=true;button.setAttribute('aria-busy','true');label.textContent='读取中…';
 try{
  const raw=await saveStorage.getItem(key);
  if(!current())return;
  if(!raw)throw Error(key===HISTORY_SAVE_KEY?'尚无战役进度，请选择战役开始':'尚无普通模式存档');
  const {state:next}=await archiveReader.inspect(raw,false,true);
  if(!current())return;
  const matchesMode=key===HISTORY_SAVE_KEY?savedBattleScenario(next.testScenario)?.campaign:next.campaign;
  if(!matchesMode)throw Error('该存档与当前模式不符');
  state=restoreAutomaticSave(raw,next);restoreUI(null,storageKey());
 }catch(error){if(current())toast('无法继续：'+error.message,'error');}
 finally{if(button.isConnected){button.disabled=false;button.removeAttribute('aria-busy');label.textContent=previous;}}
}
function launchScenario(draft,{seed=draft.seed,treasureDesigns=treasureEditor.pack.treasures,openingDeployment=null,lessonId=null}={}) {
  try {
    const next=generateBattle({...draft,seed},{treasureDesigns});
    if(campaignLesson(lessonId))next.testScenario.lessonId=lessonId;
    if(openingDeployment){restoreScenarioDeployment(next.battle,openingDeployment);next.testScenario.openingDeployment=structuredClone(openingDeployment);}
    save(); state = next;
    ui.speed = 1; restoreUI(lessonId==='hefei'&&!openingDeployment?'hefei':null); saveCurrent();
  } catch (error) { toast(error.message); }
}
function scenarioControls() {
  if(practice)return peachReportActions(false);
  const s = currentScenario();
  if (!s) return '';
  return `<div class="scenario-toolbar"><div><b>${esc(s.name)}</b></div><div><button class="button secondary" data-action="retry-scenario">同局重试</button><button class="button secondary" data-action="rematch-scenario">换局再战</button><button class="button secondary" data-action="campaign-lobby">切换战役</button><button class="button secondary" data-action="lobby">模式首页</button></div></div>`;
}
function siegeTerrain(b) {
  return [...(b.siege?.gate?[b.siege.gate]:[]),...(b.buildings||[])].map(g=>buildingMarker(b,g)).join('');
}
function buildingMarker(b,g) {
  return `<button class="siege-gate has-building-art side-${g.side} ${g.hp===0?'is-destroyed':''}" data-action="${g.type==='gate'?'inspect-gate':'inspect-building'}" data-building="${esc(g.id)}" style="${hexCellStyle(g.x,g.y)}" aria-label="${g.side===0?'我方':'敌方'}${esc(g.name)}，耐久${g.hp}/${g.maxHp}" title="${esc(g.name)} 耐久 ${fmt(g.hp)} / ${fmt(g.maxHp)}">${battleBuildingArtwork(g)}<span class="unit-name">${esc(g.name)}</span><span class="unit-health"><i style="width:${g.hp/g.maxHp*100}%"></i></span><span class="unit-number">${compact(g.hp)}/${compact(g.maxHp)}</span>${b.sides[0].focus===g.id&&b.sides[0].focusUntil>b.tick?'<span class="target-ring"></span>':''}</button>`;
}
function reinforcementPanel(b) {
  const wave=w=>{
    const name=state.armies.find(a=>a.id===w.armyId)?.name||'第'+w.wave+'批';
    const [symbol,label,detail]=!w.arrived?['hourglass','待抵达',arrivalLabel(w,b.sides.flatMap(s=>s.units),state.armies)]:
      w.waiting?['check','已抵达',w.waiting+'队等候补位']:w.active?['sword','已投入战斗']:['exit','已离场'];
    return `<div class="reinforcement-wave"><b>${esc(name)} <span>${w.total}队</span></b>
      <small>${icon(symbol)}${label}</small>${detail?`<small>${esc(detail)}</small>`:''}</div>`;
  };
  const groups=[0,1].map(side=>{
    const waves=waveSummary(b,side);
    return waves.length?'<h4>'+(side?'敌军':'我军')+'援军</h4>'+waves.map(wave).join(''):'';
  }).join('');
  if(!groups&&!b.siege)return '';
  return `<div class="reinforcement-panel">${groups}${b.siege?`<h4>城门 ${fmt(b.siege.gate.hp)} / ${fmt(b.siege.gate.maxHp)}</h4><div class="meter"><i style="width:${b.siege.gate.hp/b.siege.gate.maxHp*100}%"></i></div>`:''}</div>`;
}
function avatar(unit, small = false, detailAction = null, scene = 'roster') { const portrait=`<span data-art-portrait="${esc(unit.id)}" data-art-scene="${scene}" class="portrait ${combatFamily(unit)} ${small ? 'small' : ''}"><span>${esc(unit.name.slice(-1))}</span><i>${esc(TROOPS[combatType(unit)].icon)}</i></span>`; return detailAction?`<button type="button" class="portrait-inspect" data-action="${detailAction}" data-inspect="${esc(unit.id)}" aria-label="查看${esc(unit.name)}详情">${portrait}</button>`:portrait; }
function battleHeader(b) {
  const scenario=currentScenario();
  const title=scenario?.name || (state.campaign?battleRecord(state,state.campaign.focusId)?.name:null) || cityById(state,b.cityId).name+'之战';
  const strengths=b.sides.map((side,i)=>{
    const s=battleStrength(b,i),name=i?(scenario?.enemyName||'敌军'):(scenario?.ownName||'我军');
    const reserves=[['后备',s.reserve],['待援',s.pending]];
    if(s.withdrawn)reserves.push(['撤离',s.withdrawn]);
    return `<span class="side-${i}"><strong class="strength-side">${esc(name)}</strong><b>${fmt(s.active)} <small>在场</small></b><small class="strength-breakdown">${reserves.map(([label,n])=>`<span>${label} <em>${fmt(n)}</em></span>`).join('')}</small><i aria-hidden="true"><em style="width:${s.hp/Math.max(1,s.total)*100}%"></em></i></span>`;
  }).join('');
  const lesson=campaignLesson(state.testScenario?.lessonId);
  const limit=battleDays(b.holdUntil||b.maxTicks);
  const day=Math.min(battleDay(b.tick),limit);
  const objective=b.holdUntil?(b.deploymentLocked?`守城 第 ${day}/${limit} 天`:`守住城门 ${limit} 天`):'';
  const instruction=lesson?`<div class="lesson-instruction">${objective?`<strong data-day="${day}">${objective}</strong>`:''}<button data-action="lesson-hints" aria-expanded="${!!ui.lessonHintsOpen}">${lesson.skill}</button>${ui.lessonHintsOpen?`<span>${lessonInstruction(lesson,b)}</span>`:''}</div>`:'';
  return `<div class="arena-header"><div class="arena-title"><h1>${esc(title)}</h1><div class="battle-clock">${battleClock(b)}</div>${practice?peachBattleHint(b,ui,practice):''}</div><div class="arena-strength" aria-label="双方兵力：在场、后备、未抵达">${strengths}</div><div class="battle-header-tools"><button class="button secondary toolbar-icon-button" data-action="battle-help" title="战场指引" aria-label="战场指引">${icon('help')}</button><button class="button secondary toolbar-icon-button" data-action="lobby" title="${practice?'退出教学':'保存并返回模式首页'}" aria-label="${practice?'退出教学':'保存并返回模式首页'}">${icon('home')}</button><button class="button secondary toolbar-icon-button" data-action="battle-panel" data-panel="tools" title="战斗工具" aria-label="战斗工具">${icon('gear')}</button></div></div>${instruction}`;
}

function battlePlayback(b){
 const deploying=isDeploying(b),councilLabel=isReinforcementCouncil(b)?'援军军议':'军议',playLabel=deploying?'开战':isReinforcementCouncil(b)?'继续作战':ui.paused?'继续战斗':'暂停';
 return `${isBattleCouncil(b)?'<button class="button secondary toolbar-icon-button" data-action="show-council" aria-controls="deployment-guide" aria-expanded="'+!!ui.councilOpen+'" title="'+councilLabel+'" aria-label="'+councilLabel+'">'+icon('people')+'</button>':''}<button class="button primary" data-action="pause" title="${playLabel}" aria-label="${playLabel}">${icon(ui.paused?'play':'pause')}${deploying?'开战':ui.paused?'继续':'暂停'}</button><button class="button secondary" data-action="speed" title="切换战斗速度" aria-label="切换战斗速度">${playbackSpeedText(ui.speed)}</button>`;
}


function tacticChips(u,b) {
  return '<div class="tactic-chips">'+unitTactics(u).map(s=>'<button class="tactic-chip '+(s.special?'special':'')+'" data-action="tactic-detail" data-inspect="'+u.id+'" data-skill="'+s.id+'"><strong>'+(s.special?'★ ':'')+esc(s.name)+'</strong>'+(inspectionBattle()?'<em>剩余 '+tacticUsesLeft(u,s)+'/'+tacticUseLimit(u,s)+' 次</em>':'')+'</button>').join('')+'</div>';
}

function battleUnitMarkup(u, b) {
  const targeted = b.sides[0].focus === u.id && b.sides[0].focusUntil > b.tick;
  const health=battleHealth(u),intent=Math.max(0,Math.min(100,(u.intent||0)/COMBAT.intentCap*100));
  const statuses=inspectionStatuses(b,u),summary=statuses.map(s=>`${s.name} · ${s.time}`).join('；');
  const inspectName=ui.paused&&b.deploymentLocked&&!ui.areaDraft&&!b.result&&!u.isDecoy;
  const teachName=practice?!b.deploymentLocked:state.testScenario?.lessonId==='hefei'&&ui.lessonHintsOpen&&!b.deploymentLocked&&u.side===0&&['person-70','person-610'].includes(u.id);
  return `<span class="unit-hit-target" aria-hidden="true"></span>${siegeFigureMarkup(u,b)}<span class="unit-type">${TROOPS[siegeAppearance(u,b)||combatType(u)].icon}</span>
  <span class="unit-map-caption" style="${battleHealthStyle(health)}" title="${esc(summary)}">
    ${inspectName?`<span class="lesson-unit-name paused-unit-name side-${u.side}${health.current<=health.maximum*.3?' critical':''}">${esc(u.name)}</span>`:teachName?`<span class="lesson-unit-name">${esc(u.name)}${practice?`<span>${TROOPS[combatType(u)].name}</span>`:''}</span>`:''}
    <span class="map-portrait-row"><span class="map-portrait-ring">${avatar(u,true)}</span><span class="map-troop-type">${TROOPS[combatType(u)].icon}</span></span>
    <b>${esc(u.name)}</b><span class="map-troops">${Math.round(u.hp)}</span>
    <span class="map-health-bar" role="progressbar" aria-label="兵力" aria-valuemin="0" aria-valuemax="${health.maximum}" aria-valuenow="${health.current}" aria-valuetext="${battleHealthText(health)}" title="${battleHealthText(health)}"><i></i></span>
    <span class="map-statuses">${battleMapStatusMarkup(statuses)}</span>
    <span class="map-intent-pips" role="progressbar" aria-label="战意" aria-valuemin="0" aria-valuemax="${COMBAT.intentCap}" aria-valuenow="${u.intent||0}"><i style="width:${intent}%"></i></span>
    <span class="unit-current-action" hidden></span>
  </span>${targeted ? '<span class="target-ring"></span>' : ''}`;
}
function enemyCommandMarkup(b){
  const c=b.enemyCommand,last=c.lastCommand;
  const known=battleStratagems(b,1).map(k=>[STRATAGEMS[k].name]);
  return '<div class="enemy-command-state"><b>敌军军略 '+Math.floor(c.commandProgress/COMMAND_RESOURCE.capacity*100)+'%</b><p>已掌握：'+listDetail('敌军军略',['名称'],known)+'</p><span>'+(last?'最近施放：'+(STRATAGEMS[last.key]?.name||last.key)+'':'蓄势中')+'</span></div>';
}
function battleSidebar(b) {
  return `<aside class="battle-sidebar">${reinforcementPanel(b)}${enemyCommandMarkup(b)}<p class="terrain-note"><b>${mapTitleMarkup(b)}</b>（${BATTLE_TERRAINS[b.terrain]}）</p><div class="battle-summary"><div><b>${activeUnits(b, 0).length}<small> / ${frontlineCapacity(b,0)}</small></b><span>我军在场</span></div><div><b>${b.sides[0].units.filter(u => u.status === 'reserve').length}</b><span>预备部队</span></div></div><div class="combo-summary"><span>我军连携 <b>${b.comboCounts?.[0]||0}</b></span><span>敌军连携 <b>${b.comboCounts?.[1]||0}</b></span></div><button class="button secondary full" data-action="unit-stats">部队详情</button><h4>前线诸将</h4><div class="frontline-list">${activeUnits(b, 0).map(u => `<div>${avatar(u, true, 'unit-stats')}<div><b><button class="unit-inspect-link" data-action="unit-stats" data-inspect="${u.id}">${u.name}</button><span>${compact(u.hp)}</span></b><small class="unit-facts"><span>${esc(u.action)}</span><span>战法 ${u.skillCasts || 0} 次</span></small><small class="unit-facts"><span>${TERRAIN_NAMES[unitTerrain(b,u)]}</span><span>本场伤兵 ${battleWounded(u)}</span><span>射程 ${attackRange(b,u)}</span></small><small class="intent-label">战意 <b>${u.intent || 0} / ${COMBAT.intentCap}</b></small>${tacticChips(u,b)}<div class="meter"><i style="width:${u.hp / u.maxHp * 100}%"></i></div></div></div>`).join('')}</div><h4>后备序列</h4><div class="reserve-list">${b.sides[0].units.filter(u => u.status === 'reserve').map(u => `<button class="unit-inspect-link" data-action="unit-stats" data-inspect="${u.id}">${u.name}<small class="unit-facts"><span>${TROOPS[u.type].name}</span><span>战意 ${u.intent || 0}</span></small></button>`).join('') || '<p class="muted">暂无待命预备队</p>'}</div></aside>`;
}
function marchModeMetrics(army,mode){
 const trait=armyStrategicTrait(army,mode==='light'?'lightMarch':'forcedMarch');
 if(mode==='normal'||!trait)return '';
 const r=trait.strategic,rows=[['速度',percentText(r.speed)],...(mode==='light'?[['携粮容量',Math.round(r.capacity*100)+'%']]:[['每日士气','−'+r.morale],['最低士气',r.minimum],['停行休整',r.recovery+'天']])];
 return '<dl class="info-fields march-mode-metrics">'+rows.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+abilityButton('trait',trait.id,trait.name+'详情');
}
function commands(b) {
  const available=battleStratagems(b),progress=(b.commandProgress||0)/COMMAND_RESOURCE.capacity;
  const income=commandIncome(b),estimate=progress<1&&income>0&&!isDeploying(b)&&!b.sides[0].field?.second?'按当前在场智力，预计还需'+timeLeft(Math.ceil((COMMAND_RESOURCE.capacity-b.commandProgress)/income))+'蓄满。':'';
  const reasons=new Map([...available,'retreat'].map(key=>[key,commandUnavailableReason(b,key)]));
  const command = (action, symbol, name, hint, cost, meta='') => {
    const reason=reasons.get(action),cd=Math.max(0,(b.commandReady?.[action]||0)-b.tick);
    const used=STRATAGEMS[action]?.maxUses&&b.sides[0].stratagemUses?.[action]>=STRATAGEMS[action].maxUses;
    const detail=cost&&(used||cd||!reason)?commandTiming(b,action,STRATAGEMS[action],battleStratagemSource(b,action)):progress<1?'':reason;
    return `<button class="command-button" data-command="${action}" ${reason?'disabled':''}>${icon(symbol)}<span><b>${name}</b><small>${esc(hint)}</small>${meta?`<small class="command-meta">${esc(meta)}</small>`:''}${detail?`<small>${esc(detail)}</small>`:''}</span><em>${cost ? b.sides[0].field?.second?'再令':'满条' : '免费'}</em></button>`;
  };
  const strategies = Object.entries(STRATAGEMS).filter(([key])=>available.includes(key)).map(([key,s])=>{const source=battleStratagemSource(b,key);return `<article class="stratagem-choice">${command(key,s.icon,s.name,stratagemEffectSummary(source),s.cost,(source?.name||'')+' · '+stratagemScopeText(s))}${abilityButton('stratagem',key,'详情',stratagemEffectText(source))}</article>`;}).join('');
  const statuses=b.sides.flatMap((side,index)=>Object.entries(side.stratagemEffects||{}).filter(([field,p])=>side[field]>b.tick).map(([field,p])=>`<span class="army-buff ${index?'debuff':''}">${abilityButton('stratagem',p.key,STRATAGEMS[p.key].name,stratagemEffectText(p))}<b>${index?'敌军':'我军'}</b></span>`)).join('');
  const ready=available.some(key=>!reasons.get(key)),recover=ready?commandRallyPreview(b):[];
  const recoveryHint=recover.length?'<p class="muted">有机会重整'+esc(recover.join('、'))+'</p>':'';
  const percent=Math.floor(progress*100);
  const status=isDeploying(b)?'战前筹备':b.sides[0].field?.second?'枭雄再令':progress<1?'蓄势中':ready?'可施放':'暂不可施放';
  const resource=available.length?`<div class="command-resource"><b>${percent}%</b><div class="meter" role="progressbar" aria-label="军略积累" aria-valuemin="0" aria-valuemax="${progress>1?200:100}" aria-valuenow="${percent}"><i style="width:${Math.min(100,percent)}%"></i></div><span>${status}</span></div>`:'';
  return `${resource}${available.length?`<p class="command-clock">${estimate}蓄势与军略冷却同时进行。</p>`:''}${statuses ? `<div class="army-buffs">${statuses}</div>` : ''}${recoveryHint}<div class="command-row stratagem-options">${strategies || '<p class="muted">暂无可用军略</p>'}</div><div class="command-row tactical-orders">${command('retreat','wind','全军撤退','向己方边缘脱离',0)}</div>`;
}
function updateDeploymentSupport(draft=null){
 const b=state.battle,overlay=$('#deployment-support-overlay'),info=$('#deployment-support-info');
 if(!overlay||!info)return;
 const id=ui.deploymentSelection||(['unit-stats','tactic-detail'].includes(ui.modal)?ui.inspectUnit:null)||ui.supportPreviewUnit;
 const model=isDeploying(b)?deploymentSupportModel(b,id,ui.supportPreviewSkill,draft||ui.deploymentDraft):null;
 patchMarkup(overlay,deploymentSupportOverlay(model));patchMarkup(info,deploymentSupportInfo(model));info.hidden=!info.children.length;
}
function previewSupportDrop(target){
 if(!isDeploying(state.battle)||!ui.deploymentSelection)return;
 if(target?.closest('[data-reserve-bench]')){
  updateDeploymentSupport({kind:'reserve',battleId:state.battle.id,unitId:ui.deploymentSelection,toId:target.closest('[data-council-unit]')?.dataset.councilUnit});
  return;
 }
 const cell=target?.closest('[data-deploy-x]'),marker=target?.closest('[data-unit],[data-inspect]');
 const u=marker&&state.battle.sides[0].units.find(u=>u.id===(marker.dataset.unit||marker.dataset.inspect));
 const x=cell?Number(cell.dataset.deployX):u?.x,y=cell?Number(cell.dataset.deployY):u?.y;
 updateDeploymentSupport(Number.isInteger(x)?{battleId:state.battle.id,unitId:ui.deploymentSelection,x,y}:null);
}
document.addEventListener('pointerover',event=>{
 if(!isDeploying(state.battle)||ui.deploymentSelection)return;
 const marker=event.target.closest('.battle-unit.side-0,.unit-nameplate.side-0');
 if(marker){ui.supportPreviewUnit=marker.dataset.unit||marker.dataset.inspect;updateDeploymentSupport();}
});
document.addEventListener('focusin',event=>{
 const marker=event.target.closest('.battle-unit.side-0,.unit-nameplate.side-0');
 if(isDeploying(state.battle)&&marker){ui.supportPreviewUnit=marker.dataset.unit||marker.dataset.inspect;updateDeploymentSupport();}
});
function siegeDuty(cell,unit){
  if(!gatePriorityCell(cell))return '优先接敌';
  return unit?.equipment?.siege?'主动寻找攻门位置':'射程内优先攻门';
}
function deploymentBoard(b) {
  const cells=[];
  for(let y=0;y<GRID.rows;y++)for(let x=0;x<5;x++){
    cells.push(`<button class="deployment-cell" data-deploy-x="${x}" data-deploy-y="${y}" style="${hexCellStyle(x,y)}" aria-label="布阵第${x+1}列第${y+1}行 · ${TERRAIN_NAMES[terrainAt(b,x,y)]}"></button>`);
  }
  return cells.join('');
}
function updatePlacementCells(b){
  const grid=$('#deployment-grid');
  if(!grid||grid.hidden)return;
  const selected=ui.deploymentSelection,draft=ui.deploymentDraft;
  const allies=b.sides[0].units;
  const selectedUnit=allies.find(u=>u.id===selected&&u.arrivalConfirmed!==false&&(u.arrivalTick??0)<=b.tick);
  const armyId=selectedUnit?.armyId??(ui.formationBattle===b.id?ui.formationArmy:null)??allies.find(u=>u.status==='active')?.armyId;
  const plan=formationId(b.sides[0],armyId);
  const showPlan=!!selectedUnit||ui.councilOpen&&!selected;
  const savedEntry=ui.reserveEntrySelection&&b.sides[0].units.find(u=>u.id===selected)?.reserveEntry;
  const preview=ui.reserveEntrySelection?previewReserveEntry:previewBattlePlacement;
  for(const cell of grid.querySelectorAll('[data-deploy-x]')){
    const x=Number(cell.dataset.deployX),y=Number(cell.dataset.deployY);
    if(savedEntry&&savedEntry.x===x&&savedEntry.y===y)cell.setAttribute('aria-current','location');
    else cell.removeAttribute('aria-current');
    cell.classList.toggle('deploy-preview',!!draft&&draft.kind!=='reserve'&&draft.x===x&&draft.y===y);
    const error=selected&&preview(b,selected,x,y).error;
    cell.classList.toggle('deploy-unavailable',!!error);
    const slot=formationCell(plan,{x,y}),effects=cellEffects(slot);
    const labels=[BATTLE_FORMATIONS[plan].name,slot.role,...effects];
    if(b.siege?.attackerSide===0)labels.push(siegeDuty(slot,selectedUnit));
    const description=labels.join('，');
    cell.dataset.terrainLabel??=cell.getAttribute('aria-label');
    cell.setAttribute('aria-label',cell.dataset.terrainLabel+'，'+description);
    cell.title=error||description;
    const empty=!allies.some(u=>u.status==='active'&&u.x===x&&u.y===y);
    const visible=showPlan&&empty&&canOccupy(b,selectedUnit||{equipment:{ship:'ship'}},x,y);
    const key=visible?plan:'';
    if(cell.dataset.plan!==key){
      cell.dataset.plan=key;
      cell.innerHTML=visible?`<span aria-hidden="true" class="formation-tile" data-role="${slot.role}"><strong>${slot.role}</strong>${effects.map(text=>'<small class="full-effect">'+text+'</small><small class="compact-effect">'+text.replace('初始战意','战意').replace('防御','防').replace('攻击','攻')+'</small>').join('')}</span>`:'';
    }
  }
}
function deploymentPreviewText(b,unit,draft){
 const units=b.sides[0].units;
 if(draft?.kind==='entry')return draft.x===null?'自动入场':`入场位置 · ${draft.x+1}列 ${draft.y+1}行`;
 if(draft?.kind==='reserve'){
  const next=units.find(u=>u.id===draft.toId);
  return (unit.status==='active'?'撤至后备':'调整后备顺序')+' · '+(next?'排在'+next.name+'之前':'排在队末');
 }
 if(draft){
  const target=units.find(u=>u.id===draft.swapId),point=`第${draft.x+1}列、第${draft.y+1}行`;
  if(unit.status==='reserve')return point+'上阵'+(target?' · '+target.name+'回后备':'');
  return point+(target?' · 与'+target.name+'交换站位':'');
 }
 if(ui.reserveEntrySelection)return unit.reserveEntry?`已设入场位置 · ${unit.reserveEntry.x+1}列 ${unit.reserveEntry.y+1}行`:'选择入场格';
 if(isReinforcementCouncil(b)||unit.arrivalConfirmed===false||(unit.arrivalTick||0)>b.tick)return '选择后备席位调整顺序';
 if(unit.status==='reserve'){
  if(!validFrontline(b,0,[...activeUnits(b,0),unit]))return '选择要换下的首发部队';
  return '选择空格上阵，或选择首发部队换下';
 }
 return '选择落点、本方部队或后备席位';
}
function hexBoard(b) {
  const region=({forest:'mountain',hill:'frontier'})[battleMap(b).terrain]||'plain';
  const {battlefield,town}=assetCatalog;
  return battleGridMarkup(b,{...battlefield,landscape:town.terrains[region],cliff:town.terrains.mountain});
}
function battle() {
  const b=state.battle;
  return `${state.campaign?campaignBattleBar(state):''}<main class="battle-page arena-page"><div class="battle-rotate-notice" role="status"><span class="rotate-device" aria-hidden="true">▯ ↻ ▭</span><h2>请横屏游玩</h2><p>战斗已暂停</p><button class="button secondary" data-action="lobby">返回首页</button></div><div id="battle-header"><div data-battle-heading>${battleHeader(b)}</div>
    <div id="ability-cues" class="ability-cues" aria-label="特性与战法发动"></div>
  </div><div id="stratagem-area-controls" class="stratagem-area-controls" hidden></div><div class="battle-layout"><div id="battle-unit-labels" class="battle-bond-dock" aria-label="羁绊"><button id="battle-bonds-toggle" class="button secondary toolbar-icon-button" data-action="battle-bonds-toggle" aria-controls="battle-bond-panel" title="收起羁绊" aria-label="收起羁绊">${icon('bond')}</button><div id="battle-bond-panel" class="bond-dock-panel"><button id="battle-bond-side" class="button secondary" data-action="battle-bond-side" title="查看敌军羁绊" aria-label="查看敌军羁绊">我军</button><aside class="roster-side roster-side-0"><div id="battle-bonds" class="battle-bonds"></div></aside><aside class="roster-side roster-side-1"><div id="enemy-battle-bonds" class="battle-bonds"></div></aside></div></div><div class="arena-stage"><div class="battle-board" id="battle-board" style="--hex-aspect:${HEX_ASPECT}">${hexBoard(b)}<div id="siege-terrain">${siegeTerrain(b)}</div><div id="deployment-grid"></div><div id="deployment-support-overlay" aria-hidden="true"></div><div id="battle-units"></div><div id="stratagem-zone-overlay"></div><div id="stratagem-area-overlay"></div><canvas id="battle-effects" aria-hidden="true"></canvas></div></div></div><button id="tactic-result" class="tactic-result" data-action="battle-panel" data-panel="events" disabled>暂无记录</button><div class="arena-context"><span class="battlefield-name" title="${esc(battleMap(b).description)}">${esc(battleMap(b).name)}</span><span class="terrain-legend">${[...new Set(Array.from({length:112},(_,i)=>terrainAt(b,i%14,Math.floor(i/14))))].map(t=>`<span class="terrain-key terrain-${t}">${TERRAIN_NAMES[t]}</span>`).join('')}</span><span id="pause-note" hidden>已暂停</span><span class="arena-legend"><i></i>我军 <i></i>敌军</span><span id="enemy-command-note" class="enemy-command-state"></span><span id="gate-summary"></span></div><div id="deployment-guide" class="deployment-guide"></div><div id="deployment-preview"></div><aside id="deployment-support-info" class="deployment-support-info" aria-label="布阵支援预览" hidden></aside><footer class="arena-dock"><div id="battle-playback" class="battle-playback">${battlePlayback(b)}</div><section id="deployment-bench" class="deployment-bench" aria-label="后备席" hidden></section><button id="command-cue" class="command-cue" data-action="choose-stratagem" aria-haspopup="dialog"><span id="command-cue-label"></span><span class="cue-track" role="progressbar" aria-label="军略进度" aria-valuemin="0" aria-valuemax="100"><i></i></span></button><button class="button secondary toolbar-icon-button" data-action="battle-panel" data-panel="intel" title="战况" aria-label="战况">${icon('info')}</button><button class="button secondary toolbar-icon-button" data-action="battle-panel" data-panel="events" title="战斗日志" aria-label="战斗日志">${icon('scroll')}</button></footer><span id="command-announcement" class="sr-only" role="status" aria-live="polite"></span><section id="arena-panel" class="arena-panel" hidden><header><b id="arena-panel-title"></b><span id="battle-log-limit" hidden>最近${BATTLE_LOG_LIMIT}条</span><button class="button secondary toolbar-icon-button" data-action="close-battle-panel" title="收起" aria-label="收起">${icon('close')}</button></header><div id="battle-sidebar"></div><section class="battle-events" id="battle-events" aria-label="战斗动态"><nav id="battle-log-filters" class="battle-log-filters" aria-label="日志筛选"></nav><div id="battle-journal" class="battle-journal" role="log" aria-label="战斗日志" aria-live="off"></div><div id="skill-feed" hidden class="skill-feed" role="log" aria-label="特性与战法战斗日志" aria-live="off"></div><div id="stratagem-feedback" aria-live="polite"></div></section><div id="battle-tools"><div class="arena-tools">${!practice&&state.testScenario?.customBattle?'<button class="button secondary" data-action="custom-edit">编辑战役</button>':''}<button class="button secondary" data-action="army">军团情报</button><button class="button secondary" data-action="effects-mode" id="effects-mode"></button><button class="button secondary" data-action="settings">设置</button><button class="button secondary" data-action="help">玩法说明</button></div><div id="scenario-controls">${scenarioControls()}</div></div></section></main>`;
}
function updateArena(b) {
  const enemy=b.enemyCommand,last=enemy.lastCommand;
  $('#enemy-command-note').textContent='敌军军略 '+Math.floor(enemy.commandProgress/COMMAND_RESOURCE.capacity*100)+'%'+(last?'（'+(STRATAGEMS[last.key]?.name||last.key)+'）':'');

  const panel=ui.battlePanel,drawer=$('#arena-panel');
  drawer.hidden=!panel;
  if(panel){
   $('#arena-panel-title').textContent=({intel:'战况',events:'战斗日志',tools:'战斗工具'})[panel];
   $('#battle-log-limit').hidden=panel!=='events'||b.logs.length<BATTLE_LOG_LIMIT;
   for(const [name,id] of Object.entries({intel:'battle-sidebar',events:'battle-events',tools:'battle-tools'}))$('#'+id).hidden=panel!==name;
   if(panel==='events')updateBattleJournal(drawer,b,ui.battleLogFilter);
   if(panel==='intel')patchMarkup($('#battle-sidebar'),battleSidebar(b));
   if(panel==='tools'){
    const effects=$('#effects-mode'),clear=ui.effectMode==='clear';
    effects.textContent=clear?'清晰特效':'完整特效';
    effects.setAttribute('aria-label','切换特效，当前'+(clear?'清晰模式':'完整模式'));
    patchMarkup($('#scenario-controls'),scenarioControls());
   }
  }
  document.querySelectorAll('[data-action="battle-panel"]').forEach(el=>el.setAttribute('aria-expanded',String(el.dataset.panel===panel)));
  const progress=Math.min(100,Math.floor((b.commandProgress||0)/COMMAND_RESOURCE.capacity*100));
  const available=battleStratagems(b);
  const ready=(progress===100||!!b.sides[0].field?.second)&&available.some(key=>!commandUnavailableReason(b,key));
  $('#command-cue').classList.toggle('ready',ready);
  $('#command-cue-label').textContent=b.sides[0].retreat?'正在撤退':!available.length?'暂无军略':ready?(b.sides[0].field?.second?'枭雄再令':b.commandProgress>=2*COMMAND_RESOURCE.capacity?'军略两份':commandRallyPreview(b).length?'军略重整':'施放军略'):isDeploying(b)?'待开战':progress===100?'暂不可施放':'蓄势 '+progress+'%';
  $('#command-cue .cue-track').setAttribute('aria-valuenow',progress);
  $('#command-cue .cue-track i').style.width=progress+'%';
  if(commandCue.update(b,ready)) $('#command-announcement').textContent='军略就绪';
  else if(!ready) $('#command-announcement').textContent='';
  const g=b.siege?.gate;
  $('#gate-summary').textContent=g?`${g.side?'敌方':'我方'}城门 ${fmt(g.hp)} / ${fmt(g.maxHp)}`:'';
}

function updateFieldUnits(unitLayer,b,{paused,deploying=false,preview=null,affected=new Set(),inspect=null}){
  // Keep a visible casualty's identity until its recorded killing blow lands.
  const markers=new Map();
  for(const el of [...unitLayer.children]){
    if(el.dataset.unit)markers.set(el.dataset.unit,el);
    else if(el.classList.contains('decoy-marker'))el.remove();
  }
  const live = b.sides.flatMap(s => s.units).filter(u => (u.status === 'active'||!paused&&u.status==='defeated'&&markers.has(u.id)&&b.effects.some(e=>e.to===u.id))&&(deploying||u.side===0||!hidden(b,u)));
  const activeIds=new Set(live.map(u=>u.id));
  for(const d of [0,1].flatMap(side=>decoyTargets(b,side))){const el=document.createElement('div');el.className='decoy-marker side-'+d.side;el.style.cssText=hexCellStyle(d.x,d.y);el.textContent=detected(b,d,0)?'已识破':'疑兵';el.title=d.name+' · 耐久 '+d.hp+' · 无攻击力';unitLayer.append(el);}
  for(const [id,el] of markers)if(!activeIds.has(id))el.remove();
  for(const u of live){
    let el=markers.get(u.id);
    if(!el){el=document.createElement('button');el.dataset.unit=u.id;unitLayer.append(el);}
    const weapon=siegeAppearance(u,b);
    el.className = `battle-unit side-${u.side} ${weapon||combatType(u)}${weapon?' equipment-deployed':''}${hasStatus(b,u,'decoy')?' has-illusion':''}${deploying && ui.deploymentSelection === u.id ? ' deploy-selected' : ''}`;
    el.dataset.combatType=weapon||combatType(u);
    el.classList.toggle('stratagem-affected',affected.has(u.id));
    el.classList.toggle('stratagem-muted',!!preview&&!!ui.areaDraft.point&&!affected.has(u.id));
    el.classList.toggle('status-stealth',hasStatus(b,u,'stealth'));
    el.classList.toggle('buff-attack',b.sides[u.side].assaultUntil > b.tick);
    el.classList.toggle('inspected',inspect===u.id&&!!ui.modal);
    el.classList.toggle('buff-defense',b.sides[u.side].fortifyUntil > b.tick);
    el.classList.toggle('debuffed',b.sides[u.side].disruptUntil > b.tick);
    for(const key of ['scorch','confuse','seal','ward','phalanx','shield','burn','haste','valor'])el.classList.toggle(`status-${key}`,hasStatus(b,u,key));
    el.draggable = deploying && u.side === 0;
    el.style.cssText = hexCellStyle(u.x,u.y);
    patchMarkup(el,battleUnitMarkup(u,b)); el.title = `${u.name} · ${TROOPS[combatType(u)].name} · ${fmt(u.hp)} 人 · 战意 ${u.intent || 0} · ${u.action}`;
    el.setAttribute('aria-label', `${u.side ? '敌军' : '我军'}${u.name}，${TROOPS[combatType(u)].name}${weapon?'，施用'+TROOPS[weapon].name:''}，兵力${u.hp}${visibleStatuses(b,u).map(s=>'，'+s.name+' '+s.time).join('')}，点击查看部队属性`);
  }
  return live;
}
function presentField(b,board,fx,labels,layer,sounds,voices,{paused,speed,deploying=false,audible}){
  fx.update(b, { paused,speed, mode: ui.effectMode });
  for(const cue of sounds.read(b,{audible}))fx.queueAudio(cue,sound=>audio.play(sound.key,sound));
  for(const cue of voices.read(b,{audible}))fx.queueAudio(cue,()=>{void audio.playOfficer(cue);});
  layer??=new BattleArt(board,fx);
  labels.modelRises=layer.captionRises;layer.onCaptionChange=()=>labels?.layout();
  layer?.update(b,{paused:paused||deploying,speed});
  fx.unitPosition=id=>{const u=layer?.units.get(id);return u?layer.position(u):null;};
  fx.bodyAnchors=id=>layer?.bodies.get(id);
  return layer;
}
function updateBattle() {
  if(battlePortrait.matches)ui.paused=true;
  if(ui.deploymentBattleId&&ui.deploymentBattleId!==state.battle?.id){ui.deploymentSelection=null;ui.deploymentDraft=null;ui.deploymentBattleId=null;}
  if(ui.areaDraft&&(ui.areaDraft.battleId!==state.battle?.id||state.battle?.result))ui.areaDraft=null;
  if(ui.areaDraft&&battleStratagemSource(state.battle,ui.areaDraft.key)?.id!==ui.areaDraft.sourceId)ui.areaDraft=null;
  const overlay=$('#stratagem-area-overlay'),controls=$('#stratagem-area-controls');
  const preview=ui.areaDraft?areaPreview(state.battle,STRATAGEMS[ui.areaDraft.key],ui.areaDraft):null;
  if(ui.commandTargets&&(ui.commandTargets.battleId!==state.battle?.id||state.battle.tick>=ui.commandTargets.until))ui.commandTargets=null;
  const affected=new Set(preview?.targetIds||ui.commandTargets?.ids||[]);
  if(overlay&&controls){

    patchMarkup(overlay,preview?.svg||'');patchMarkup(controls,preview?.controls||'');controls.hidden=!preview;
  }
  if (!state.battle || !$('#battle-units')) return;
  pageGuides.schedule();
  const b = state.battle;
  patchMarkup($('#stratagem-zone-overlay'),stratagemZonesMarkup(b));
  $('#battle-board').dataset.battleId=b.id;
  $('#battle-board').classList.toggle('stratagem-targeting',!!preview&&!!ui.areaDraft.point);
  const campaignBar=$('#campaign-battle-bar');
  if(state.campaign&&campaignBar&&!campaignBar.contains(document.activeElement))campaignBar.outerHTML=campaignBattleBar(state);
  if(practice){
   practice.canTeachCommand=!practice.cast&&b.deploymentLocked&&!b.result&&battleStratagems(b).includes('disrupt')&&!commandUnavailableReason(b,'disrupt');
   if(practice.canTeachCommand&&!practice.instructed){practice.instructed=true;ui.paused=true;}
  }
  patchMarkup($('#battle-header [data-battle-heading]'),battleHeader(b));
  patchMarkup($('#battle-playback'),battlePlayback(b));
  const playback=$('.battle-playback');if(playback&&!playback.querySelector('[data-action="audio-toggle"]'))playback.insertAdjacentHTML('beforeend',audio.buttonMarkup());
  $('#battle-board').classList.toggle('clear-effects',ui.effectMode==='clear');
  $('#battle-board').style.setProperty('--battle-move-ms', Math.round(220/ui.speed)+'ms');
  patchMarkup($('#siege-terrain'),siegeTerrain(b));
  decorateBattleBuildings($('#siege-terrain'));
  // Leave the scroll container and live bond highlights in place across battle steps.
  patchMarkup($('#battle-bonds'),battleBondsMarkup(b,0));
  patchMarkup($('#enemy-battle-bonds'),battleBondsMarkup(b,1));
  const bondSide=ui.bondSide===1?1:0,bondOpen=ui.bondDockOpen!==false;
  $('#battle-bond-panel').hidden=!bondOpen;
  $('#battle-unit-labels').dataset.side=String(bondSide);
  $('#battle-bonds-toggle').setAttribute('aria-expanded',String(bondOpen));
  $('#battle-bonds-toggle').title=($('#battle-bonds-toggle').ariaLabel=(bondOpen?'收起':'展开')+'羁绊');
  $('#battle-bond-side').textContent=bondSide?'敌军':'我军';
  $('#battle-bond-side').title=($('#battle-bond-side').ariaLabel='查看'+(bondSide?'我军':'敌军')+'羁绊');
  $('.roster-side-0').hidden=bondSide!==0;$('.roster-side-1').hidden=bondSide!==1;
  updateArena(b);
  updateDeploymentSupport();
  const deploying = isDeploying(b), council = isBattleCouncil(b),entryTargeting=council&&ui.reserveEntrySelection&&b.sides[0].units.some(u=>u.id===ui.deploymentSelection&&u.status==='reserve');
  $('.arena-page').classList.toggle('is-deploying',deploying);
  $('.arena-page').classList.toggle('has-reserve-bench',council);
  $('.arena-page').classList.toggle('deployment-selecting',!!ui.deploymentSelection&&council);
  const bench=$('#deployment-bench'),benchScroll=bench.querySelector('[data-reserve-bench]')?.scrollLeft||0;
  patchMarkup(bench,battleReserveBenchMarkup(b,{armies:state.armies}));bench.hidden=!council;
  if(bench.querySelector('[data-reserve-bench]'))bench.querySelector('[data-reserve-bench]').scrollLeft=benchScroll;
  $('#ability-cues').hidden=deploying;
  $('#tactic-result').hidden=deploying;
  updateBattleAims($('#battle-board .hex-grid'),b);
  $('#pause-note').hidden = !ui.paused || deploying;
  $('#battle-board').classList.toggle('deployment-on',deploying||entryTargeting);
  $('#battle-board').classList.toggle('deployment-targeting',(deploying||entryTargeting)&&!!ui.deploymentSelection);
  $('#deployment-grid').hidden = !(deploying||entryTargeting);
  $('#deployment-guide').hidden = !council||!ui.councilOpen;
  $('#deployment-preview').replaceChildren();
  if (council) {
    if ((deploying||entryTargeting) && !$('#deployment-grid').children.length) $('#deployment-grid').innerHTML = deploymentBoard(b);
    const retreatBatchDraft=$('[data-retreat-batch]')?.value;
    $('#deployment-guide').innerHTML = '<button class="button secondary council-close" data-action="show-council" title="收起军议" aria-label="收起军议">'+icon('close')+'</button>'+battleCouncilMarkup(b,{appointments:ui.battleAppointmentDraft||{},armies:state.armies,destinations:state.campaign?retreatDestinations(state,b):[],appointmentsOpen:$('#deployment-guide .council-appointments')?.open,retreatOpen:$('#deployment-guide .retreat-council')?.open,selected:ui.retreatBattleId===b.id?ui.retreatSelected:[]})+(deploying?`<div class="deployment-actions"><label>地形 <select id="battle-terrain" aria-label="战场地形" ${state.testScenario||state.campaign?'disabled':''}>${Object.entries(BATTLE_TERRAINS).map(([id,name])=>`<option value="${id}" ${b.terrain===id?'selected':''} ${id!=='river'&&b.sides.some(s=>s.units.some(u=>u.type==='ship'))?'disabled':''}>${name}</option>`).join('')}</select></label><button class="button secondary toolbar-icon-button" data-action="army" title="军团" aria-label="军团">${icon('flag')}</button><button class="button secondary toolbar-icon-button" data-action="loadout" title="固定战法" aria-label="固定战法">${icon('sword')}</button><button class="button secondary toolbar-icon-button" data-action="reset-deployment" title="重置阵型" aria-label="重置阵型">${icon('reset')}</button></div>`:'');
    if(retreatBatchDraft!==undefined&&$('[data-retreat-batch]'))$('[data-retreat-batch]').value=retreatBatchDraft;
  }
  if(!council){ui.formationArmy=null;ui.formationBattle=null;ui.deploymentSelection=null;ui.deploymentDraft=null;ui.reserveEntrySelection=false;ui.councilOpen=false;}
  if(council&&ui.deploymentSelection){
   const chosen=b.sides[0].units.find(u=>u.id===ui.deploymentSelection),p=ui.deploymentDraft?.battleId===b.id?ui.deploymentDraft:null,swapped=p?.swapId&&b.sides[0].units.find(u=>u.id===p.swapId);
   $('#deployment-preview').insertAdjacentHTML('beforeend',`<div class="deployment-preview" role="status"><b>${esc(chosen?.name||'本方部队')}</b><span>${p?p.kind==='entry'?(p.x===null?'自动入场':'入场位置 '+(p.x+1)+'列 '+(p.y+1)+'行'):p.kind==='reserve'?'调整后备顺序 → '+esc(b.sides[0].units.find(u=>u.id===p.toId)?.name||'队末'):`第${p.x+1}列、第${p.y+1}行${swapped?' · 与'+esc(swapped.name)+'交换':''}`:'选择落点或本方部队'}</span><button class="button secondary toolbar-icon-button" data-action="deployment-cancel" title="取消调整" aria-label="取消调整">${icon('close')}</button><button class="button primary toolbar-icon-button" data-action="deployment-confirm" title="确认调整" aria-label="确认调整" ${p?'':'disabled'}>${icon('check')}</button></div>`);
  }
  updatePlacementCells(b);
  const live=updateFieldUnits($('#battle-units'),b,{paused:ui.paused,deploying,preview,affected,inspect:ui.inspectUnit});
  if(!battleLabels)battleLabels=new BattleLabels($('#battle-board'));
  battleLabels.onHighlight=id=>{if(battleFx){battleFx.focusedUnit=ui.areaDraft?null:id;battleFx.invalidate();}};
  battleLabels.update(live);
  if (!battleFx) battleFx = new BattleEffects($('#battle-effects'), $('#skill-feed'), $('#tactic-result'), $('#ability-cues'));
  battleFx.onOrderImpact=order=>{
    if(order.side!==0||ui.areaDraft||ui.commandTargets?.serial!==order.serial)return;
    // The actual status now identifies the recipients. Reclaim the space
    // occupied by the expanded preview before the short-lived impact fades.
    ui.commandTargets=null;
    for(const el of document.querySelectorAll('#battle-units .stratagem-affected'))el.classList.remove('stratagem-affected');
    battleLabels.update(live);
  };
  battleFx.focusedUnit=ui.areaDraft?null:battleLabels.highlighted;
  battleFx.captionPositions=battleLabels.positions;
  battleArt=presentField(b,$('#battle-board'),battleFx,battleLabels,battleArt,battleAudio,battleVoice,{
   paused:ui.paused||!!ui.modal,speed:ui.speed,deploying,audible:ui.mode!=='lobby'&&!document.hidden
  });
  syncAudioScene();
  art.decorate($('#app'));
  bondHover.refresh();
  const feedback = $('#stratagem-feedback');
  const enemy=state.battle.enemyCommand.lastCommand;
  if(enemy&&STRATAGEMS[enemy.key]&&b.tick-enemy.tick<=2){
    const s=STRATAGEMS[enemy.key];
    feedback.dataset.enemy='true';
    clearTimeout(ui.commandFeedbackTimer);
    feedback.innerHTML='<div class="stratagem-banner enemy"><span>敌军军略</span><b>'+s.name+'</b><strong>'+esc(stratagemEffectSummary(enemy.source).replaceAll('敌军','我方部队'))+'</strong></div>';
    return;
  }
  if(feedback.dataset.enemy){feedback.innerHTML='';delete feedback.dataset.enemy;}
  if (b.lastCommand && b.tick-b.lastCommand.tick <= 1 && feedback.dataset.serial !== String(b.commandSerial)) {
    feedback.dataset.serial = String(b.commandSerial);
    const s = STRATAGEMS[b.lastCommand.key];
    if (s) {
      feedback.innerHTML = `<div class="stratagem-banner ${s.side ? 'enemy' : ''}"><span>军略生效</span><b>${s.name}</b><strong>${esc(stratagemEffectSummary(b.lastCommand.source))}</strong><small>${b.lastCommand.source.duration ? '生效中' : '立即生效'}</small></div>`;
      clearTimeout(ui.commandFeedbackTimer); ui.commandFeedbackTimer = setTimeout(()=>{ feedback.innerHTML=''; },3500);
    }
  }
}
function leaveDetailForMapManagement(){
 if(ui.infoReturn==='domestic-alerts'||ui.modal==='domestic-alerts')ui.domesticAlertDeferred=true;
 ui.mapDirectoryOpen=false;
 ui.paused=true;ui.modal=null;ui.textDetails=null;ui.infoReturn=null;ui.infoHistory=[];detailPanels.clear();
}
function showDomesticReview(modal){
 ui.domesticReturnPaused=ui.paused;
 ui.paused=true;ui.modal=modal;
 if(modal==='domestic-proposals'&&!visibleDomesticProposals(state,{actionKey:ui.domesticProposalAction}).length)ui.domesticProposalAction='';
}
// Keep notifications outside saves. Loading a settled campaign starts with an empty queue.
const battleNotices=new WeakMap();
function presentBattleReport(){
 if(!state.campaign||state.campaign.allAI||ui.mode==='lobby')return false;
 const settled=state.campaign.battles.filter(r=>r.settled&&r.report);
 let notices=battleNotices.get(state);
 if(!notices){
  battleNotices.set(state,{seen:new Set(settled.map(r=>r.id)),queue:[]});
  return false;
 }
 for(const r of settled){
  if(notices.seen.has(r.id))continue;
  notices.seen.add(r.id);
  if(state.campaign.activity.nodes.some(n=>n.category==='battle'&&n.phase==='settled'&&n.faction===playerFaction(state)&&n.result?.battleId===r.id))notices.queue.push(r.id);
 }
 if(!notices.queue.length)return false;
 const appointments=pendingArmyAppointments(state);
 if(appointments.length)notices.queue=notices.queue.filter(id=>!appointments.some(p=>p.battleId===id));
 if(!notices.queue.length||appointments.length||pendingCourt(state)||ui.modal||ui.textDetails||ui.rewardMapReport)return false;
 ui.campaignHistory=notices.queue.shift();ui.reportReturn=null;ui.paused=true;ui.modal='campaign-report';
 return true;
}
function presentDomesticAlerts(){
 if(presentBattleReport())return true;
 if(!state.campaign||state.finished||state.campaign.allAI||ui.mode==='lobby'||ui.modal||ui.rewardMapReport)return false;
 const events=ui.domesticAlertDeferred?[]:pendingReportDecisions(state);
 if(events.length){ui.domesticAlertIds=events.map(e=>e.id);showDomesticReview('domestic-alerts');return true;}
 if(pendingDomesticProposals(state).length&&!ui.domesticProposalDeferred){showDomesticReview('domestic-proposals');return true;}
 return false;
}
function returnFromDomesticReview(){
 ui.modal=null;
 ui.paused=(ui.domesticReturnPaused??true)||campaignPlaybackBlocked();
 ui.domesticReturnPaused=null;ui.lastTime=performance.now();
}
function finishDomesticDecision(){
 if(ui.modal==='domestic-proposals'){
  if(!pendingDomesticProposals(state).length)returnFromDomesticReview();
  else if(!visibleDomesticProposals(state,{actionKey:ui.domesticProposalAction}).length)ui.domesticProposalAction='';
 }
 save();render();
}
let mapMarchDay=null;
let mapNeedsRefresh=true,renderedWorld=null,renderedMapView='';
const mapViewKey=()=>JSON.stringify([ui.mode,ui.city,ui.army,ui.strategyTab,ui.mapPanelOpen,ui.mapDirectoryOpen,ui.mapQuickKind,ui.mapSupplyArmy]);
const mapIsCurrent=()=>!ui.mapCommandView&&!mapNeedsRefresh&&renderedWorld===state&&renderedMapView===mapViewKey();
let commandOrigin=null;
function finishModalClose(){
 const previous=commandOrigin;
 commandOrigin=null;
 if(previous)queueMicrotask(()=>{
  if(!ui.modal&&!ui.textDetails&&document.activeElement===document.body)restoreInteractionFocus($('#app'),previous,{fallback:false});
 });
 if(state.battle&&$('#battle-board')?.dataset.battleId===state.battle.id){renderModal();updateBattle();return;}
 if(!mapIsCurrent()){renderMapUI();return;}
 // Closing a report on a retained map can reveal a pending opening approval.
 if(!ui.textDetails)presentDomesticAlerts();
 renderModal();if(state.battle)updateBattle();
 campaignProgress();
}
function syncGeneratedPortraits(){
 const known=Object.values(state.campaign?.bandits?.observations?.[playerFaction(state)]||{}).flatMap(o=>o.data.units);
 const custom=ui.mode==='lobby'?officerEditor.library.officers:state.officerLibrary?.officers||[];
 const editing=ui.mode==='lobby'&&ui.lobbyPage==='officers';
 art.setGeneratedOfficers([...known,...(state.battle?.sides.flatMap(s=>s.units)||[])],
  editing?[...custom,officerEditor.draft,...(officerEditor.candidates||[])]:custom);
}
function mountBattlePage(root,previousView){
  root.innerHTML=battle();
  updateBattle();
  const stage=root.querySelector('.arena-stage');
  if(previousView?.id===state.battle.id){
    stage.scrollLeft=previousView.x;
    stage.scrollTop=previousView.y;
    root.querySelectorAll('.roster-list,.battle-bonds .bond-list').forEach((el,i)=>{
      const saved=previousView.rosters[i];
      if(saved){el.scrollLeft=saved.x;el.scrollTop=saved.y;}
    });
  }else if(!isDeploying(state.battle)){
    stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2;
    stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2;
  }
  return ()=>{
    const view={
      id:root.querySelector('#battle-board')?.dataset.battleId,x:stage.scrollLeft,y:stage.scrollTop,
      rosters:Array.from(root.querySelectorAll('.roster-list,.battle-bonds .bond-list'),el=>({x:el.scrollLeft,y:el.scrollTop}))
    };
    battleLabels?.destroy();battleLabels=null;
    battleArt?.destroy();battleArt=null;
    battleFx?.destroy();battleFx=null;
    return view;
  };
}
// Only explicit navigation requests may reuse a live view. Simulation steps,
// imports, changes of perspective and saves with map effects use render().
const renderMapUI=()=>render(true);
let parkedWorld=null,routeEditor=null;
function clearRouteEditor(){routeEditor?.destroy();routeEditor=null;}
function hasLiveWorld(){
 return renderedWorld===state&&!mapNeedsRefresh&&!ui.observedBattleId&&(!state.battle||ui.mapCommandView)&&state.campaign?.scenarioId&&
  ui.mode!=='lobby'&&(!state.finished||ui.endingMap)&&canReuseMap($('#app'),state.campaign.day,ui.mapSeason);
}
function moveMapControls(from,to,anchor=null){
 for(const selector of ['.national-map-tools','.map-information','.national-map-stage']){
  to.insertBefore(from.querySelector(selector),anchor);
 }
}
function restoreStrategicScreen(){
 if(!ui.mapCommandView)return !!$('#app>.strategy-map-first');
 if(!parkedWorld)return false;
 const panel=parkedWorld.querySelector('.strategy-map-panel');
 moveMapControls($('#app .command-map'),panel,panel.lastElementChild);
 $('#app').replaceChildren(parkedWorld);parkedWorld=null;
 return true;
}
function render(keepMap=false,daySource=null) {
  syncGeneratedPortraits();
  const observedWorld=ui.observedBattleId&&state.campaign&&!state.battle&&!state.finished&&!isPlanning(state)?intelligenceWorld(state):null;
  const observed=observedWorld&&activeBattles(observedWorld).find(r=>r.id===ui.observedBattleId);
  if(!observed)ui.observedBattleId=null;
  const scene=state.campaign&&ui.mode!=='lobby'?(state.battle?'battle:'+state.battle.id:observed?'observe:'+observed.id:'map'):null;
  if(scene&&scene!==renderedScene&&!sceneLoading.busy){
   const world=state,continueNavigation=ui.navigationContinue===scene;ui.navigationContinue=null;
   const current=()=>world===state&&renderedScene===scene&&!automaticSnapshots.get(world)?.failed;
   ui.paused=true;
   void sceneLoading.run(state.battle||observed?'正在进入战场':'正在返回大地图',async report=>{
    render();
    let artLayer;
    do{artLayer=battleArt;await artLayer?.whenReady(report);await waitForSceneImages($('#app'),report);}while(artLayer!==battleArt);
   }).catch(error=>toast(error.message,'error')).finally(()=>{if(continueNavigation&&current())resumeCampaignNavigation(scene);});
   return;
  }
  renderedScene=scene;
  const root=$('#app');
  clearRouteEditor();
  const advanceDay=!!daySource&&daySource===renderedWorld&&!ui.mapCommandView&&!ui.observedBattleId&&!state.battle&&!state.finished&&
   ui.mode!=='lobby'&&canReuseMap(root,state.campaign.day,ui.mapSeason)&&canRefreshMapDay(root,daySource,state);
  const retainMap=advanceDay||keepMap&&hasLiveWorld()&&restoreStrategicScreen();
  parkedWorld=null;ui.mapCommandView=false;
  const previousView=retainMap?null:unmountPage?.();
  if(!retainMap)unmountPage=null;
  presentDomesticAlerts();
  const lobby=ui.mode==='lobby'||(!state.battle&&!!state.testScenario);
  const ending=!!state.finished&&!!state.campaign&&!ui.endingMap;
  const page=lobby?'lobby':ending?'ending':observed?'observe':state.battle?'battle':'map';
  const inBattle=page==='battle'||page==='observe';
  document.body.classList.toggle('battle-view',inBattle);
  if(inBattle&&battlePortrait.matches)ui.paused=true;
  const advanceMarch=mapMarchDay===state.campaign?.day;
  mapMarchDay=null;
  if(page!=='map')forgetMarkup(root);
  switch(page){
    case 'lobby':
     if(ui.lobbyPage==='tutorial')root.innerHTML=tutorial.markup();
     else unmountPage=mountLobbyPage(root,ui,lobbyEditors,figure=>art.decorate(figure));
     break;
    case 'ending': root.innerHTML=campaignEndingMarkup(state,ui);break;
    case 'observe': root.innerHTML=observedBattleMarkup(observedWorld,observed,ui.paused);break;
    case 'battle': unmountPage=mountBattlePage(root,previousView);break;
    case 'map': {
      const markup=retainMap&&withIntelligenceQueries(state,()=>strategicView(state,ui,{preserveTerrain:true,retainMap:true,deferHiddenPanel:true}));
      if(markup)rememberDirectoryScroll(root,ui);
      if(markup&&patchStrategicDOM(root,markup)){
        restoreDirectoryScroll(root,ui);
        const positions=advanceDay&&captureArmyMarch(root);
        withIntelligenceQueries(state,()=>updateMapView(root,intelligenceWorld(state),ui,{onMapFailure:render,advanceDay}));
        if(positions)animateArmyMarch(root,positions,{advance:advanceMarch,duration:ui.paused?undefined:MAP_DAY_MS});
      }else{
        if(retainMap)unmountPage?.();
        unmountPage=mountCampaignPage(root,state,ui,advanceMarch,render);
      }
      break;
    }
  }
  renderModal();
  art.decorate();
  bondHover.refresh();
  if(ui.mapObject?.kind==='army')positionArmyCard();
  const soundTools=$('.lobby-nav')||$('.battle-playback')||$('.world-toolbar')||$('.strategy-heading>div:last-child');
  if(soundTools&&!soundTools.querySelector('[data-action="audio-toggle"]'))soundTools.insertAdjacentHTML('beforeend',audio.buttonMarkup());
  syncAudioScene();
  pageGuides.schedule();
  if(page==='map'||page==='observe')campaignProgress();
  if(page==='map'&&isPlanning(state)&&typeof Worker!=='undefined'&&!campaignRunner.worker){
   const current=state;
   const preload=()=>{if(state===current&&!document.hidden&&ui.mode!=='lobby')campaignRunner.preload();};
   if(globalThis.requestIdleCallback)requestIdleCallback(preload);else setTimeout(preload,0);
  }
  mapNeedsRefresh=false;renderedWorld=state;renderedMapView=mapViewKey();
}
function modalShell(title, subtitle, body, footer = '', wide = false) {
  const inspection=state.battle&&['unit-stats','unit-officer','tactic-detail','battle-building','gate'].includes(ui.modal);
  const detail=isObjectDetail(ui);
  const management=!ui.textDetails&&(['faction-directory','campaign-info','info-menu'].includes(ui.modal)||ui.modal==='campaign-affairs'&&ui.affairsTab!=='diplomacy');
  return `<div class="modal-backdrop ${inspection?'battle-inspection':''} ${detail?'detail-inspection':''} ${management?'management-backdrop':''}"><section class="modal ${wide ? 'wide' : ''} ${management?'management-window':''}" role="dialog" aria-modal="${!detail}" aria-labelledby="modal-title"><header class="modal-header"><div>${subtitle?`<div class="eyebrow">${subtitle}</div>`:''}<h2 id="modal-title">${title}</h2></div>${ui.modal==='court'?'':'<button class="close-button" data-action="close" aria-label="关闭弹窗">×</button>'}</header><div class="modal-body">${body}</div>${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}</section></div>`;
}
function loadoutUnits() {
  return state.battle ? state.battle.sides[0].units : state.armies.filter(a=>a.faction===playerFaction(state)&&(!state.campaign||canEditArmy(state,a))).flatMap(a=>a.units);
}
function inspectContext(unit) {
  const inspected=inspectionBattle();if (inspected) return { unit, battle:inspected, stats:unitAttributes(unit,inspected) };
  const army=ui.scenarioInspect?{units:scenarioSetupUnits(ui.scenarioSetup),...ui.scenarioSetup.roles,tactic:ui.scenarioSetup.tactic}:state.armies.find(a=>a.units.some(u=>u.id===unit.id));
  const role=key=>army?.units.find(u=>u.id===army[key]);
  const preview={...unit,hp:unit.troops,maxHp:Math.max(1,unit.troops),side:0,commandBonus:(role('leader')?.leadership||60)/1000,advisorBonus:(role('advisor')?.intellect||0)/1000};
  const battle={tick:0,terrain:ui.scenarioInspect?(ui.scenarioSetup.terrain||ui.scenarioSetup.draft.terrain):'land',sides:[{tactic:army?.tactic}]};
  return {unit:preview,battle,stats:unitAttributes(preview,battle)};
}
function growthLabel(u) {
  return `等级 ${officerLevel(u)} / 10 · ${officerLevel(u)===10?`满级 · 功绩余额 ${u.merit||0}`:`功绩 ${u.merit||0} / ${meritNeeded(officerLevel(u))}`}`;
}
function passiveMarkup(u,b=null) {return personalBondsMarkup(u,b)+'<section class="passive-panel"><h3>特性</h3>'+traitChips(u,b)+'</section>';}

const precise=integerText;
function inspectionBattle(){if(ui.scenarioInspect||ui.commandInspect)return null;return ui.militaryReturn&&ui.inspectBattleId?battleRecord(state,ui.inspectBattleId)?.battle:state.battle;}
function inspectionUnits(roster=null){if(ui.commandInspect&&ui.officerPick){const p=ui.officerPick,preview=prepareCommandFormation(state,{...p,selected:[...new Set([...p.selected,ui.inspectUnit].filter(Boolean))]});return campaignOfficers(preview.state||state).map(r=>r.unit);}if(ui.scenarioInspect){const units=scenarioSetupUnits(ui.scenarioSetup);if(!units.some(u=>u.id===ui.inspectUnit))units.push(scenarioSetupOfficer(ui.scenarioSetup,ui.inspectUnit));return units;}const b=inspectionBattle();return b?b.sides.flatMap(s=>s.units):state.campaign?(roster||campaignOfficers(state)).map(r=>r.unit):state.armies.filter(a=>a.faction===playerFaction(state)).flatMap(a=>a.units);}
function campaignInspectionStatus(id){if(ui.scenarioInspect||ui.commandInspect)return '';const b=inspectionBattle();if(b){const u=b.sides.flatMap(s=>s.units).find(u=>u.id===id);return u?battleUnitSummaryMarkup(b,u):'';}return state.campaign?campaignInfoSections(campaignInfoDetail(state,'officer',id,{sections:ui.modal==='unit-officer'?['status','payroll']:['status']})):'';}
function officerUnitModal(){
  const roster=state.campaign&&!ui.scenarioInspect?campaignOfficers(state):null;
  const u=inspectionUnits(roster).find(u=>u.id===ui.inspectUnit);if(!u)return modalShell('武将属性','暂无武将','');
  const profile=OFFICER_BY_ID[u.id]||u,row=roster?.find(r=>r.unit.id===u.id);
  return modalShell('武将属性','',
    campaignInspectionStatus(u.id)+'<div class="inspection-heading">'+avatar(u,false,null,'detail')+'<div><h3>'+esc(u.name)+(u.courtesy?' <small>字 '+esc(u.courtesy)+'</small>':'')+'</h3><p>'+growthLabel(u)+' · 忠诚 '+loyaltyText(state.campaign?.domestic.loyalty[u.id]??u.loyalty)+'</p></div></div><div class="officer-four">'+[['统率',u.leadership],['武力',u.force],['智力',u.intellect],['政治',u.politics],['魅力',u.charm??profile.charm]].map(([n,v])=>'<div><span>'+n+'</span><b>'+v+'</b></div>').join('')+'</div>'+treasureUnitMarkup(u,{manage:!!row})+'<h3>兵种适性</h3>'+aptitudesMarkup(u)+campaignLearningMarkup(u,row)+passiveMarkup(u,inspectionBattle())+officerCommandMarkup(u.id,u)+officerProfileMarkup(u,state.battle?.relationshipScores||state.relationshipScores,state.battle?.relationshipTypes||state.relationshipTypes)+'<details class="profile-disclosure"><summary>人物生平</summary><p>'+esc(profile.biography||'暂无记录')+'</p></details>',
    (ui.personnelReturn?'<button class="button secondary" data-action="campaign-person-back">返回</button>':'')+'<button class="button secondary" data-action="unit-stats" data-inspect="'+u.id+'">部队</button><button class="button primary" data-action="close">关闭</button>',true);
}
function campaignLearningMarkup(u,row){
 if(!state.campaign&&!ui.scenarioInspect)return '';
 const duty=row?.duty&&row.duty!=='—'?`<dl class="info-fields"><div><dt>任职</dt><dd>${esc(row.duty)}</dd></div></dl>`:'';
 return (ui.scenarioInspect?'':officerWorkMarkup(state,u.id))+duty+`<h3>各兵种战法</h3><div class="personnel-learning">${LEARNING_TROOPS.map(type=>{const learned=u.tacticLearning?.byTroop[type];return `<article><b>${TROOPS[type].name} · ${APTITUDE_LABELS[troopAptitude(u,type)]}</b><p>${(learned?.order||[]).map(id=>esc(personalTactic(u,id).name)).join('、')||'无可用战法'}</p></article>`;}).join('')}</div><p>当前携带：${listDetail('当前战法',['战法'],unitTactics(u).map(t=>[t.name]))}</p><p>军略：${listDetail('军略',['名称'],officerStratagems(u.id).map(k=>[STRATAGEMS[k].name]))}</p>`;
}
function tacticDetailModal(){
  const u=inspectionUnits().find(u=>u.id===ui.inspectUnit),skill=u&&personalTactic(u,ui.inspectSkill);if(!skill||!u)return '';
  const {unit,battle}=inspectContext(u);
  return modalShell(skill.name,u.name+' · '+CATEGORY_NAMES[skill.category]+'类',
    (inspectionBattle()?battleTacticDetailMarkup(battle,unit,skill):'')+'<div class="info-strip">'+(skill.passive?'持续光环 · 占用一个战法槽':'战意 ≥ '+tacticThresholdText(skill)+' · 冷却 '+battleDays(skill.cooldown)+' 天 · '+(inspectionBattle()?'剩余 '+tacticUsesLeft(unit,skill)+'/'+tacticUseLimit(unit,skill)+' 次':'每场 '+skill.maxUses+' 次'))+'</div><h3>效果</h3><p>'+esc(skill.description)+'</p><p class="power-preview">'+esc(tacticPowerPreview(skill,statusPower(unit,skill,battle)))+'</p><details class="profile-disclosure"><summary>威力、成功率与暴击</summary><p>'+esc(skill.powerDescription)+'</p></details><p>地形：'+esc(skill.terrainDescription)+'</p>'+(skill.tradeoff?'<p>取舍：'+esc(skill.tradeoff)+'</p>':''),'<button class="button secondary" data-action="inspection-back">返回</button>');
}
function unitStatsModal() {
  const inspected=inspectionBattle(),units=inspectionUnits().filter(u=>!inspected||isDeploying(inspected)||u.side===0||!hidden(inspected,u));
  const chosen=units.find(u=>u.id===ui.inspectUnit)||units[0];if(!chosen)return modalShell('部队属性','暂无部队','');
  ui.inspectUnit=chosen.id;
  const {unit:u,battle:b,stats}=inspectContext(chosen),inBattle=!!inspectionBattle();
  const precise=integerText;
  const mitigation=kind=>precise((1-(kind==='dot'?1:1-stats.damageReduction)*passiveDamageTaken(inBattle?b:null,u,kind))*100);
  const suffix=key=>({move:'',range:'格',attackSpeed:''}[key]||'');
  const notes={attack:'当前士兵合计的普通攻击威力；减员时降低',defense:'抵御普攻与武力战法',move:'100% 为移动速度上限，行进距离随时间累计',range:'普攻与兵器战法射程；计策另有施法范围',siege:'当前攻击 × 兵种攻城系数，再计入攻城专属加成；用于普攻城门',attackSpeed:'提高攻速可缩短普攻间隔，不影响战法冷却',discipline:'抵御谋略伤害，降低混乱与封技命中率',martialPower:'当前士兵合计的武力战法威力；减员时降低',strategyPower:'当前士兵合计的谋略威力；影响伤害与辅助效果',supportPower:'政治为主、智力辅助；影响救护、休整与修缮，随现役兵力降低'};
  const cards=Object.entries(ATTRIBUTE_LABELS).map(([key,name])=>{
    const d=stats.breakdown[key],baseLabel=key==='siege'?'当前攻击 × 兵种攻城系数':['attack','martialPower','strategyPower'].includes(key)?'现役兵员基础贡献':'兵种基础';
    return `<details class="attribute-card"><summary><span>${name}</span><b>${attributeText(key,d.value)} <small>${suffix(key)}</small></b></summary><p>${notes[key]}</p><dl><div><dt>${baseLabel}</dt><dd>${attributeText(key,d.base)}</dd></div><div><dt>${d.source}</dt><dd>+${attributeText(key,d.officer)}</dd></div>${d.modifiers.map(m=>`<div><dt>${m.label}</dt><dd>${m.add!==undefined?'+'+attributeText(key,m.add):percentText(m.factor)}</dd></div>`).join('')}</dl></details>`;
  }).join('');
  const layers=inBattle?shieldLayers(b,u):[];
  const states=[['原兵种',TROOPS[u.type].name],['兵种适性',aptitudeGrade(troopAptitude(u))],['当前形态',TROOPS[combatType(u)].name],['携带装备',equipmentNames(u)],['宝物',equippedTreasureIds(u).map(id=>treasureImageMarkup(id,u)+' '+esc(treasureDesign(id,u).name)).join('<br>')||'未装备'],['士兵数',fmt(inBattle?u.hp:u.troops)],['带兵上限',fmt(troopCapacity(u))],...(inBattle?[['本场初始兵力',fmt(u.initial)]]:[]),['战意',`${u.intent||0} / ${COMBAT.intentCap}`],['普攻战意',`+${precise(intentIncome(u,b).attack)}`],['受击战意',`+${precise(intentIncome(u,b).hit)}`],...(u.tactics?.includes('camp')?[['修缮物资',`${Math.max(0,3-(u.tacticCasts?.camp||0))} / 3 组`]]:[]),['护盾',fmt(layers.reduce((n,l)=>n+l.amount,0))],['伤兵数',fmt(inBattle?battleWounded(u):u.wounded)]];
  if(inBattle&&u.status==='active'){
   states.push(['所在格',TERRAIN_NAMES[unitTerrain(b,u)]]);
   const cell=unitFormationCell(b,u);
   if(cell)states.push(['军团阵法',BATTLE_FORMATIONS[formationId(b.sides[u.side],u.armyId)].name],[cell.role,cellEffects(cell).join('，')]);
   if(cell&&b.siege?.attackerSide===u.side)states.push(['攻城职责',siegeDuty(cell,u)]);
  }
  const statuses='<p class="muted">尚未交战</p>';
  const deploymentActions=(inBattle&&isDeploying(b)&&u.side===0&&['active','reserve'].includes(u.status)&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick&&!detailPanels.hasSource?'<button class="button secondary" data-action="deployment-select" data-inspect="'+u.id+'">调整站位</button>':'')+(inBattle&&isBattleCouncil(b)&&u.side===0&&u.status==='reserve'&&u.hp>0&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick&&!detailPanels.hasSource?'<button class="button secondary" data-action="reserve-entry-select" data-inspect="'+u.id+'">入场位置</button>'+(u.reserveEntry?'<button class="button secondary" data-action="reserve-entry-clear" data-inspect="'+u.id+'">自动入场</button>':''):'');
  if(inBattle){
    const switcher='<div class="battle-inspection-switcher"><button class="button secondary officer-entry" data-action="unit-officer" data-inspect="'+u.id+'" title="查看武将资料" aria-label="查看'+esc(u.name)+'武将资料">'+avatar(u,true)+'</button><label class="sr-only" for="inspect-unit">切换部队</label><select id="inspect-unit" aria-label="切换部队">'+[0,1].map(side=>{const group=units.filter(a=>a.side===side);return group.length?'<optgroup label="'+(side?'敌军':'我军')+'">'+group.map(a=>'<option value="'+a.id+'" '+(a.id===u.id?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</optgroup>':'';}).join('')+'</select><span class="battle-inspection-type" role="img" aria-label="'+esc(TROOPS[combatType(u)].name)+'" title="'+esc(TROOPS[combatType(u)].name)+'">'+troopIcon(combatType(u))+'</span></div>';
    const effects=battleInspectionStatusesMarkup(b,u);
    const moreStates=states.filter(([name])=>!['士兵数','本场初始兵力','战意','护盾'].includes(name));
    const more='<details class="battle-inspection-more"><summary>详细情报</summary>'+battleInspectionContextMarkup(b,u)+'<div class="unit-state-grid">'+moreStates.map(([name,value])=>'<div><span>'+name+'</span><b>'+value+'</b></div>').join('')+'</div>'+passiveMarkup(u,b)+'<h3>战斗属性</h3><div class="attribute-grid">'+cards+'</div><details class="profile-disclosure"><summary>减伤与普攻</summary><dl class="info-fields">'+[['普攻间隔',precise(stats.attackInterval*COMBAT.stepMs)+' 毫秒'],['普攻减伤',mitigation('basic')+'%'],['武技减伤',mitigation('force')+'%'],['谋略减伤',mitigation('intellect')+'%'],['持续减伤',mitigation('dot')+'%'],['控制减免',precise(stats.controlResistance*100)+'%']].map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>').join('')+'</dl></details></details>';
    const live=b===state.battle&&!detailPanels.hasSource&&!ui.militaryReturn;
    return modalShell('部队属性','',
      '<div class="battle-unit-inspection">'+switcher+battleInspectionBriefMarkup(b,u)+battleInspectionTacticsMarkup(b,u)+effects+more+'</div>',
      deploymentActions+'<button class="button secondary" data-action="close">'+(live?'返回战场':'返回')+'</button>'+(canContinueInspection(b)?'<button class="button primary" data-action="battle-inspection-resume">继续战斗</button>':''));
  }
  return modalShell('部队属性',(inBattle?'':'出战预览'),
    campaignInspectionStatus(u.id)+'<div class="loadout-toolbar"><label>选择部队<select id="inspect-unit">'+units.map(a=>'<option value="'+a.id+'" '+(a.id===u.id?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label><button class="officer-entry" data-action="unit-officer" data-inspect="'+u.id+'">'+avatar(u,true)+'<span><small>所属武将</small><b>'+u.name+' →</b></span></button></div><div class="unit-state-grid">'+states.map(([name,value])=>'<div><span>'+name+'</span><b>'+value+'</b></div>').join('')+'</div><div class="inspection-section-heading"><h3>状态</h3></div>'+(inBattle&&!inspectionStatuses(b,u).length?'<p class="muted">暂无临时状态</p>':statuses)+passiveMarkup(u,b)+'<div class="inspection-section-heading"><h3>战法</h3></div>'+tacticChips(u,b)+'<div class="inspection-section-heading"><h3>战斗属性</h3></div><div class="attribute-grid">'+cards+'</div><details class="profile-disclosure"><summary>减伤与普攻</summary><dl class="info-fields">'+[['普攻间隔',precise(stats.attackInterval*COMBAT.stepMs)+' 毫秒'],['普攻减伤',mitigation('basic')+'%'],['武技减伤',mitigation('force')+'%'],['谋略减伤',mitigation('intellect')+'%'],['持续减伤',mitigation('dot')+'%'],['控制减免',precise(stats.controlResistance*100)+'%']].map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>').join('')+'</dl></details>',
    (inBattle&&isDeploying(b)&&u.side===0&&['active','reserve'].includes(u.status)&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick&&!detailPanels.hasSource?'<button class="button secondary" data-action="deployment-select" data-inspect="'+u.id+'">调整站位</button>':'')+(inBattle&&isBattleCouncil(b)&&u.side===0&&u.status==='reserve'&&u.hp>0&&u.arrivalConfirmed!==false&&(u.arrivalTick||0)<=b.tick&&!detailPanels.hasSource?'<button class="button secondary" data-action="reserve-entry-select" data-inspect="'+u.id+'">入场位置</button>'+(u.reserveEntry?'<button class="button secondary" data-action="reserve-entry-clear" data-inspect="'+u.id+'">自动入场</button>':''):'')+'<button class="button primary" data-action="close">返回</button>',true);

}
function loadoutModal() {
  const units=loadoutUnits();if(!units.length)return modalShell('固定战法','暂无部队','');
  const u=units.find(u=>u.id===ui.loadoutUnit)||units[0];ui.loadoutUnit=u.id;
  const skills=unitTactics(u),grade=APTITUDE_LABELS[troopAptitude(u)];
  const shared=u.equipment?.ship?sharedNavalOrders(u):[];
  const options=units.map(a=>'<option value="'+a.id+'" '+(a.id===u.id?'selected':'')+'>'+esc(a.name)+'</option>').join('');
  const cards=tacticGrid(u).map(({skill,known},i)=>{
    const slot=['武一','武二','武三','智一','智二','智三'][i]||'谋略';
    const description=!known?'本分支未掌握':isShipTactic(skill.id)?'舰船自带':shared.includes(skill.id)?'水陆通用':'已掌握';
    const detail=known?'<footer>每场 '+skill.maxUses+' 次 · 门槛 '+tacticThresholdText(skill)+' · 冷却 '+battleDays(skill.cooldown)+' 天</footer><button class="unit-inspect-link" data-action="tactic-detail" data-inspect="'+u.id+'" data-skill="'+skill.id+'">战法说明</button>':'';
    return '<article class="loadout-card compact-loadout'+(known?'':' muted')+'"><header><b>'+slot+'</b><span>'+description+'</span></header><h3>'+esc(skill.name)+'</h3>'+(skill.upgrade?'<small>'+skill.upgrade+' · 由'+skill.baseName+'进阶</small>':'')+detail+'</article>';
  }).join('');
  const ledger=LEARNING_TROOPS.map(type=>{const p=u.tacticLearning.byTroop[type];return '<li><b>'+TROOPS[type].name+' · '+APTITUDE_LABELS[troopAptitude(u,type)]+'</b><p>'+p.order.map(id=>personalTactic(u,id).name).join('、')+'</p></li>';}).join('');
  return modalShell('部队固定战法','',
    '<div class="loadout-toolbar"><label>选择部队<select id="loadout-unit">'+options+'</select></label><span>'+growthLabel(u)+' · '+TROOPS[combatType(u)].name+'适性 '+grade+'</span></div>'+
    '<h3>本场携带 · '+skills.length+' 项</h3><div class="loadout-grid">'+cards+'</div>'+
    skills.filter(s=>isWeaponTactic(s.id)).map(s=>'<p>兵器战法 '+abilityButton('tactic',s.id,s.name)+'　平时按原兵种普攻，出招时使用兵器。</p>').join('')+
    shipLoadoutMarkup(u)+'<details class="profile-disclosure"><summary>全部兵种固定配置</summary><ul>'+ledger+'</ul></details>',
    '<button class="button primary" data-action="close">完成</button>',true);
}

function armyModal() {
  const army = selectedArmy(); if (!army) return '';
  const locked = !!state.battle || !!state.campaign&&!canEditArmy(state,army);
  const leaders = role => army.units.map(u => `<option value="${u.id}" ${army[role] === u.id ? 'selected' : ''}>${u.name}</option>`).join('');
  return modalShell('军团编制', '', `<div class="roster-overview"><div><b>${esc(army.name)}</b><span>${cityById(state, army.location).name} · ${fmt(armyTroops(army))} 人</span></div><div class="roster-controls"><label>主将<select data-role="leader" ${locked ? 'disabled' : ''}>${leaders('leader')}</select></label><label>军师<select data-role="advisor" ${locked ? 'disabled' : ''}>${leaders('advisor')}</select></label></div></div>${locked?'<p class="info-strip">战斗中，编制锁定</p>':''}${bondsMarkup(army.units,{army})}<section class="commander-repertoire"><h3>军团军略 · ${armyStratagems(army).length} 种</h3>${armyCommanders(army).map(c=>`<div><b>${c.role==='leader'?'主将':'军师'} · ${c.name}</b><div class="repertoire-skills">${commanderStratagems(c).map(key=>abilityButton('stratagem',key,STRATAGEMS[key].name,stratagemEffectText(selectStratagemSource(armyCommanders(army),key)))).join('') || '暂无军略'}</div></div>`).join('')}</section><div class="roster-table"><div class="roster-table-head"><span>${[['first','首发'],['name','武将']].map(([k,n])=>sortButton('army',k,n,ui.armySort?.sort,ui.armySort?.direction)).join('')}</span><span>${[['leadership','统'],['force','武'],['intellect','智'],['politics','政']].map(([k,n])=>sortButton('army',k,n,ui.armySort?.sort,ui.armySort?.direction)).join('')}</span><span>${sortButton('army','type','所率兵种',ui.armySort?.sort,ui.armySort?.direction)}</span><span>${sortButton('army','formation','战场位置',ui.armySort?.sort,ui.armySort?.direction)}</span><span>${[['troops','兵力'],['wounded','伤兵']].map(([k,n])=>sortButton('army',k,n,ui.armySort?.sort,ui.armySort?.direction)).join('')}</span></div>${(ui.armySort?.sort?sortRows(army.units,ui.armySort.sort,ui.armySort.direction,(u,k)=>k==='type'?TROOPS[u.type].name:k==='formation'?({front:0,middle:1,back:2,left:3,right:4})[u.formation]:u[k]):army.units).map(u => `<div class="roster-row"><div><input type="checkbox" data-first="${u.id}" aria-label="${u.name}首发" ${u.first ? 'checked' : ''} ${locked ? 'disabled' : ''}>${avatar(u, true, 'unit-stats')}<div><button class="unit-inspect-link" data-action="unit-stats" data-inspect="${u.id}">${u.name} · ${officerLevel(u)} 级 ↗</button><small>${unitTactics(u).map(s=>`${s.special ? '★' : ''}${s.name} ${tacticThresholdText(s)}`).join(' · ')}</small></div></div><div class="stat-trio"><span>${u.leadership}</span><span>${u.force}</span><span>${u.intellect}</span><span>${u.politics}</span></div><select class="kit-select troop-select" data-type="${u.id}" aria-label="${u.name}兵种" ${locked ? 'disabled' : ''}>${selectFace}${troopTypes().map(key => `<option value="${key}" ${u.type === key ? 'selected' : ''} ${state.campaign&&!canTrain(cityById(state,army.location),key)?'disabled':''}>${troopFace(u,key)}${state.campaign&&!canTrain(cityById(state,army.location),key)?'（本城未解锁）':''}</option>`).join('')}</select><select data-formation="${u.id}" aria-label="${u.name}位置" ${locked ? 'disabled' : ''}>${Object.entries({ front: '前排', middle: '中排', back: '后排', left: '左翼', right: '右翼' }).map(([key, name]) => `<option value="${key}" ${u.formation === key ? 'selected' : ''}>${name}</option>`).join('')}</select><div class="troop-count"><b>${fmt(u.troops)}<small> / ${fmt(troopCapacity(u))}</small></b><small>伤兵 ${fmt(u.wounded)}</small></div></div>`).join('')}</div>`, `<button class="button secondary" data-action="loadout">固定战法</button><button class="button secondary" data-action="split" ${locked || state.pending ? 'disabled' : ''}>拆分军团</button><button class="button secondary" data-action="merge" ${locked || state.pending ? 'disabled' : ''}>合并军团</button><button class="button primary" data-action="close">完成编制</button>`, true);
}
const modalScroll=createModalScrollMemory(),mapCommandScroll=createModalScrollMemory();
const detailPanels=createDetailPanels($('#overlay-root'));
const cancelStrategicGesture=installStrategicGestures(detailPanels.panelRoot,{
 appointment:previewAppointment,priority:previewPriority,selection:previewSelection,treasure:previewTreasure,showError:message=>toast(message,'error')
});
const detailContext=()=>Object.fromEntries(['modal','domesticDirection','textDetails','textDetailsTab','scenarioInspect','commandInspect','infoView','infoReturn','personnelReturn','militaryReturn','snapshotReturn','inspectionReturn','inspectBattleId'].map(key=>[key,ui[key]]).concat([['infoHistory',[...(ui.infoHistory||[])]]]));
function restoreDetailSource(context){Object.assign(ui,context);ui.scenarioInspect=!!context.scenarioInspect;}
for(const kind of ['click','input','change','keydown'])document.addEventListener(kind,event=>{const context=detailPanels.sourceContext(event.target);if(context)restoreDetailSource(context);},true);
function switchMapInspection(kind,id){
 if(!isObjectDetail(ui)||detailPanels.hasSource)return false;
 ui.textDetails=null;ui.textDetailsTab=0;ui.infoReturn=null;ui.infoHistory=[];ui.infoView={type:kind,id,objectOnly:true};ui.modal='campaign-info';return true;
}
function openMapInspection(kind,id){
 ui.mapObject=null;ui.infoReturn=ui.modal&&!isObjectDetail(ui)?ui.modal:ui.infoReturn;ui.infoHistory=[];ui.infoView={type:kind,id,objectOnly:true};
 openModal('campaign-info');
}
function openOfficerInspection(id){
 // Battle and scenario inspections use their own snapshots. In a draft the
 // person is live, but returning to the unit must restore the uncommitted preview.
 if(!state.campaign||ui.scenarioInspect||inspectionBattle()){
  ui.inspectUnit=id;openModal('unit-officer');return;
 }
 ui.infoReturn=ui.modal;ui.infoHistory=[];
 ui.infoView={type:'officer',id,objectOnly:true,fromPersonnel:true,commandInspect:ui.commandInspect};
 openModal('campaign-info');
}
function openCityCommands(id,anchor,event,{keepDirectory=false}={}){
 openMapObjectCard('city',id,anchor,event,{keepDirectory});
}
// Cards are siblings of the live map. Updating a card must not tear down the
// camera, hit targets, label layer and GPU resources beneath it.
function renderCityCard(){
 const root=$('#app'),workspace=root.querySelector('.strategy-map-first');
 if(!workspace){render();return;}
 workspace.querySelector('.map-object-menu')?.remove();
 if(ui.mapObject)workspace.insertAdjacentHTML('beforeend',withIntelligenceQueries(state,()=>mapObjectMenu(state,ui.mapObject)));
 forgetMarkup(root);pageGuides.schedule();
}
function openMapObjectCard(kind,id,anchor,event,{keepDirectory=false}={}){
 const rect=anchor?.getBoundingClientRect();
 const directory=keepDirectory&&anchor?.closest('.map-quick-directory');
 const x=directory?directory.getBoundingClientRect().left-360-12:(event?.clientX||rect?.right||innerWidth/2)+12;
 const y=(event?.clientY||rect?.top||innerHeight/2)+12;
 if(kind==='army')ui.army=id;else ui.city=id;
 ui.strategyTab=kind;ui.mapFocusKey=null;ui.mapPanelOpen=false;ui.mapDirectoryOpen=keepDirectory;
 ui.modal=null;ui.textDetails=null;ui.infoReturn=null;ui.infoHistory=[];
 ui.mapSupplyArmy=kind==='army'?id:null;ui.mapObject={kind,id,x,y};
 renderMapUI();
 if(!event?.detail)document.querySelector('.map-selection-card button:not(:disabled)')?.focus({preventScroll:true});
}
function closeMapObjectCard(){
 const menu=ui.mapObject;ui.mapObject=null;ui.mapSupplyArmy=null;
 if(menu?.kind==='army')renderMapUI();else renderCityCard();
 const key=menu?.kind==='army'?'data-campaign-army':menu?.kind==='node'?'data-junction':'data-city';
 document.querySelector(`.strategy-world [${key}="${menu?.id}"]`)?.focus({preventScroll:true});
}
function positionArmyCard(){
 const card=document.querySelector('.map-selection-card[data-map-object-kind="army"]');if(!card)return;
 const box=card.getBoundingClientRect(),path=document.querySelector('.army-supply-route')?.getBoundingClientRect(),marker=document.querySelector(`.strategy-world [data-campaign-army="${ui.mapSupplyArmy}"]`)?.getBoundingClientRect();
 const directory=document.querySelector('.directory-open .map-quick-directory')?.getBoundingClientRect();
 const overlap=(a,b)=>b?Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)):0;
 const right=Math.max(12,(directory?.width?directory.left:innerWidth)-box.width-12),bottom=Math.max(12,innerHeight-Math.ceil(box.height)-12);
 const top=Math.min(96,bottom);
 const choices=[{x:Math.min(box.x,right),y:Math.min(box.y,bottom)},{x:12,y:top},{x:right,y:top},{x:12,y:bottom},{x:right,y:bottom}].map(p=>({...p,width:box.width,height:box.height}));
 const score=p=>overlap(p,path)*20+overlap(p,marker)*40+Math.hypot(p.x-box.x,p.y-box.y);
 choices.sort((a,b)=>score(a)-score(b));card.style.setProperty('--menu-x',choices[0].x+'px');card.style.setProperty('--menu-y',choices[0].y+'px');
}
function modalScrollKey(){
 if(ui.modal==='national-detail')return JSON.stringify([ui.modal,ui.nationalDetail.tab,ui.nationalDetail.query||'']);
 if(ui.textDetails)return JSON.stringify(['detail',ui.textDetails.title,ui.textDetails.groups[0]?.name,ui.textDetailsTab||0]);
 const name=ui.modal;if(!name)return null;
 const p=name==='scenario-setup'?ui.scenarioSetup:name==='campaign-picker'?ui.officerPick:name==='military-flow'?ui.militaryFlow:null;
 const filter=name==='scenario-setup'?p?.filter:['campaign-picker','campaign-personnel','city-personnel'].includes(name)?ui.personnel:null;
 return JSON.stringify([name,p?.step,p?.choosingMain,p?.choosingMain?null:p?.editorId,p?.choosingMain?null:p?.unitOfficer,p?.team,p?.task,p?.kind,p?.city,p?.armyId,filter?.query,filter?.city,filter?.status,filter?.page,
 name==='campaign-info'?[ui.infoView?.scope,ui.infoView?.type,ui.infoView?.id,ui.infoView?.page,ui.infoView?.query]:null,
 name==='faction-directory'?[ui.factionDirectoryKind,ui.factionDirectories?.[ui.factionDirectoryKind]?.query]:null,
 name==='city-personnel'?ui.personnelCity:null,
 name==='campaign-picker'?p?.direction:null,
 name==='treasures'?[ui.treasurePick?.id,ui.treasurePick?.query]:null,
 name==='domestic-direction'?[ui.city,ui.domesticDirection]:null,
 ['officers','custom-person-picker'].includes(name)?[ui.catalogQuery,ui.catalogKind,ui.catalogPage]:null,
 ['unit-stats','unit-officer','tactic-detail'].includes(name)?[ui.inspectUnit,name==='tactic-detail'?ui.inspectSkill:null]:null,
 name==='encounter-flow'?[ui.encounterFlow?.id,ui.encounterFlow?.step]:null]);
}
function mapTargetContext(){return {scout:ui.targetPick?.scout||ui.scout||{},command:ui.officerPick||{},battle:state.battle};}
function diplomacyDetailKey(el){
 return el.closest('[data-diplomatic-proposal]')?.dataset.diplomaticProposal||el.className;
}
function captureDiplomacyForm(){
 const panel=document.querySelector('.diplomacy-panel');if(!panel)return;
 ui.diplomacyForm??={};
 for(const el of panel.querySelectorAll('input[id],select[id]'))ui.diplomacyForm[el.id]=el.value;
 ui.diplomacyDetails=Object.fromEntries([...panel.querySelectorAll('details')].map(el=>[diplomacyDetailKey(el),el.open]));
}
function updateTransferCargo(input){
 const p=ui.officerPick,key=input.dataset.transferCargo;
 if(ui.modal!=='campaign-picker'||p?.task!=='transfer'||p.step!=='target'||!['gold','grain','manpower'].includes(key))return;
 p.cargo[key]=input.value===''?0:input.valueAsNumber;
 input.setAttribute('aria-invalid',String(!Number.isSafeInteger(p.cargo[key])||p.cargo[key]<0||p.cargo[key]>Number(input.max)));
 input.setAttribute('aria-describedby','command-readiness');
 // Keep the input and action button alive during pointerdown/blur/click.
 // Only the read-only preview changes while the player edits a quantity.
 const m=commandMarkup(state,ui,''),template=document.createElement('template');template.innerHTML=m.body+m.footer;
 for(const selector of ['.command-sidebar-summary','#command-readiness']){
  const current=document.querySelector(selector),next=template.content.querySelector(selector);
  if(current&&next)current.replaceChildren(...next.childNodes);
 }
 const next=template.content.querySelector('[data-action="campaign-command-next"]'),button=document.querySelector('.map-command-footer [data-action="campaign-command-next"]');
 if(button&&next)button.disabled=next.disabled;
}
function canAppointHere(direction){
 return ui.modal==='city-domestic'&&DIRECTIONS[direction]&&isPlanning(state)&&!state.finished&&!state.campaign.allAI&&
  state.cities.some(c=>c.id===ui.city&&c.owner===playerFaction(state));
}
function previewAppointment(id,direction){
 if(!canAppointHere(direction))return {error:'当前不能委任'};
 const row=campaignOfficers(state).find(r=>r.unit.id===id);
 const current=assignmentFor(state,id);
 if(!row||current?.cityId!==ui.city)return {error:'负责人已离任'};
 if(current.direction===direction)return {error:'已在此任职'};
 const error=pickerReason(state,row,newCommand(state,'domestic',ui.city,{direction}));
 if(error)return {error};
 return {label:row.unit.name+' → '+DIRECTIONS[direction]+' · 松开核对',apply:()=>openVacancy(direction,id)};
}
function openVacancy(direction,id=null){
 if(!canAppointHere(direction))return;
 if(id){
  const {error}=previewAppointment(id,direction);
  if(error){toast(error,'error');return;}
 }else if(!domesticStaffing(state,ui.city,direction).remaining)return;
 const pick=newCommand(state,'domestic',ui.city,{direction});
 if(id){selectCommandOfficers(pick,[id]);pick.focused=id;}
 ui.commandReturn='city-domestic';ui.domesticDirection=direction;
 ui.vacancyReturn={direction,id};
 ui.personnel={city:ui.city};ui.personnelReturn=null;ui.officerPick=pick;
 openModal('campaign-picker');
 if(id)document.querySelector('#modal-panel-root [data-personnel-choice]:checked')?.scrollIntoView({block:'center'});
 else detailPanels.panelRoot.querySelector('.task-candidate-list')?.scrollTo(0,0);
}
function previewPriority(direction,target){
 const next=domesticPriority(state).indexOf(target);
 if(direction===target)return {error:'顺位不变'};
 return {label:DIRECTIONS[direction]+' → 第 '+(next+1)+' 位',apply:()=>movePriority(direction,next)};
}
function movePriority(direction,next,action){
 const order=[...domesticPriority(state)],i=order.indexOf(direction);
 if(i<0||next<0||next>=order.length)return;
 if(next!==i){
  order.splice(next,0,...order.splice(i,1));
  const error=setDomesticPriority(state,order);
  if(error){toast(error,'error');return;}
  saveCurrent();renderModal();
  if(action!=='faction-priority-first'){
   const controls=document.querySelector(`.priority-row[data-priority-direction="${CSS.escape(direction)}"]`);
   (controls?.querySelector(`[data-action="${action}"]:enabled`)||controls?.querySelector('button:enabled'))?.focus({preventScroll:true});
  }
 }
 if(next===0)pageGuides.opening.prioritized();
}
function previewSelection(ids,adding){
 const p=ui.officerPick;
 if(ui.modal!=='campaign-picker'||!p||state.finished||!isPlanning(state)||state.campaign.allAI)return null;
 const staffing=p.task==='domestic'&&p.step==='officers';
 if(!staffing&&!(p.task==='expedition'&&p.step==='unit-select'))return null;
 if(!ids)return p;
 const chosen=new Set(p.selected);
 for(const id of ids){if(adding)chosen.add(id);else chosen.delete(id);}
 const selected=[...chosen];
 const error=staffing?domesticAssignmentError(state,p.city,p.direction,selected):selected.length>MAX_ARMY_UNITS?`出征最多 ${MAX_ARMY_UNITS} 队，请缩小范围`:'';
 if(error)return {error};
 const count=Math.abs(p.selected.length-selected.length);
 return {label:(adding?'选入 ':'移除 ')+count+(staffing?' 人':' 队'),apply(){
  if(!count||previewSelection()!==p)return;
  if(staffing)p.focused=ids.at(-1);
  selectCommandOfficers(p,selected);
  renderModal();
 }};
}
function openAssignmentPicker(kind,direction=''){
 if(!state.campaign||state.campaign.allAI)return;
 const diplomacy=kind.startsWith('diplomacy-');if(diplomacy)captureDiplomacyForm();
 const city=diplomacy?ui.diplomacyForm?.['diplomacy-city-'+direction]:ui.scout?.city;
 const officer=diplomacy?ui.diplomacyForm?.['diplomacy-officer-'+direction]:ui.scout?.officer;
 ui.assignmentPick={kind,direction,city,officer,selected:kind.endsWith('city')?city:kind.endsWith('officer')?officer:ui.scout?.target,returnModal:ui.modal};
 if(kind==='scout-target')ui.assignmentPick.draft=ui.scout;
 openModal('assignment-picker');
}
function finishAssignmentPicker(confirm){
 const p=ui.assignmentPick;if(!p)return;
 if(confirm){
  const row=assignmentCandidates(state,p).find(r=>r.id===p.selected&&!r.reason);if(!row){toast('请选择可用人选或目标');return;}
  if(p.kind.startsWith('scout-'))selectScoutField(ui.scout,p.kind.slice(6),row.id);
  else {const key='diplomacy-'+(p.kind.endsWith('city')?'city':'officer')+'-'+p.direction;if(ui.diplomacyForm[key]!==row.id){ui.diplomacyForm[key]=row.id;if(p.kind.endsWith('city'))ui.diplomacyForm['diplomacy-officer-'+p.direction]='';}}
 }
 ui.assignmentPick=null;openModal(p.returnModal);
 document.getElementById(p.kind.startsWith('scout-')?p.kind:p.kind+'-'+p.direction+'-button')?.focus({preventScroll:true});
}
// Keep one set of map controls and one renderer for the active world. A
// command only replaces its form, targets and draft path. Its camera belongs
// to the draft, so cancelling restores the player's original viewport.
function commandScreen(mapUI,army,reviewRoute=null){
 const root=$('#app'),reuse=hasLiveWorld();
 let targets;
 const map=reuse?selection=>{targets=selection;return '';}:commandMap(state,mapUI,army);
 return {map,show(markup){
  clearRouteEditor();detailPanels.clear();root.removeAttribute('inert');document.body.classList.remove('modal-open');
  if(reuse){
   const current=root.firstElementChild,template=document.createElement('template');
   template.innerHTML=markup;
   const next=template.content.firstElementChild;
   if(ui.mapCommandView&&current.className===next.className){
    next.querySelector('.command-map').setAttribute('data-retain-map','');
    patchElement(current,next);
   }else{
    if(!ui.mapCommandView)parkedWorld=current;
    moveMapControls(current,next.querySelector('.command-map'));
    root.replaceChildren(next);
   }
   ui.mapCommandView=true;
  }else{
   parkedWorld=null;ui.mapCommandView=true;
   detachStrategicMap(root);root.innerHTML=markup;
   attachStrategicMap(root,mapUI,renderModal);
   mapNeedsRefresh=false;renderedWorld=state;
  }
  if(reviewRoute){
   frameCommandMap(mapUI,{city:mapNode(state,reviewRoute.from),route:reviewRoute.route});
   targets??={ids:[reviewRoute.from,...reviewRoute.route],selected:mapUI.city};
  }
  if(reuse||reviewRoute)withIntelligenceQueries(state,()=>updateMapView(root,intelligenceWorld(state),mapUI,{army,targets,onMapFailure:renderModal}));
  syncMapTargetAttributes(root);
 }};
}
function frameCommandMap(mapUI,{city,targets,route}){
 const bounds=$('.command-map .national-world')?.getBoundingClientRect();
 if(!city||!bounds?.width||!bounds.height)return;
 const {width,height}=bounds,points=[city,...(route?route.map(id=>mapNode(state,id)):targets)];
 const xs=points.map(n=>n.x),ys=points.map(n=>n.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 // On short screens keep nearby stops far enough apart for separate taps.
 const fit=Math.min((width-108)/Math.max(1,right-left),(height-90)/Math.max(1,bottom-top));
 const local=!route&&fit<3,center=local?city:{x:(left+right)/2,y:(top+bottom)/2};
 const scale=local?Math.min(3.2,height/66):Math.min(9,Math.max(1,fit));
 mapUI.commandMapViewport={width,height};
 mapUI.strategicMapView=centeredMapView(center,width/scale,height/scale);
 mapUI.mapFocusKey='place:'+mapUI.city;
}
function showScoutRoute(mapUI,selected){
 if(!selected.officer)return;
 const {city,route}=selected,key=route?.join('/')||'';
 if(mapUI.scoutRouteKey===key)return;
 const view=mapUI.strategicMapView,bounds=mapUI.commandMapViewport;
 const fits=route&&bounds&&[city.id,...route].every(id=>{
  const n=mapNode(state,id),x=(n.x-view.x)*bounds.width/view.width,y=(n.y-view.y)*bounds.height/view.height;
  return x>=48&&x<=bounds.width-48&&y>=32&&y<=bounds.height-40;
 });
 if(!fits)frameCommandMap(mapUI,selected);
 mapUI.scoutRouteKey=key;
}
function renderScouting(){
 const focusSnapshot=captureInteractionFocus($('#app'));
 const p=ui.scout??={},selected=scoutSelection(state,p),focus=selected.city||mapNode(state,p.city)||state.cities.find(c=>c.owner===playerFaction(state))||state.cities[0];
 p.mapUI??={city:focus.id,strategyTab:'city',strategicMapView:centeredMapView(focus,360,360),mapCameraManual:true};
 showScoutRoute(p.mapUI,selected);
 const screen=commandScreen(p.mapUI),map=targetMapMarkup(screen.map,(selected.officer?selected.targets:selected.cities).map(n=>n.id),selected.officer?selected.target?.id:selected.city?.id);
 screen.show(`<main class="map-command-screen scouting-screen"><header><h1>侦察</h1><button class="button secondary" data-action="close">返回舆图</button></header>${scoutingMarkup(state,p,map,selected)}</main>`);
 art.decorate($('.scouting-workbench>aside'));
 attachScoutRouteEditor(p,selected);
 mapCommandScroll.restore($('#app'),JSON.stringify(['scout',p.city]));restoreInteractionFocus($('#app'),focusSnapshot,{fallback:false});
 pageGuides.schedule();
}
function attachScoutRouteEditor(p,selected){
 if(selected.route)routeEditor=attachMapRouteEditor($('#app'),state,{from:selected.city.id,target:selected.target.id,route:selected.route,waypoints:p.waypoints,candidates:selected.targets.filter(n=>!n.units).map(n=>n.id),edit:(index,id)=>{
  const next=editRouteWaypoint({...p,route:selected.route},selected.city.id,selected.target.id,index,id,via=>scoutRoute(state,selected.city.id,selected.target.id,via));
  if(!next)return false;changeScoutRoute(p,next);renderModal();return true;
 },onError:message=>toast(message,'error')});
}
function activeScoutDraft(){
 return ui.modal==='scouting'?ui.scout:ui.modal==='map-target'?ui.targetPick?.scout:null;
}
function pickScoutPoint(draft,id){
 const selected=scoutSelection(state,draft);
 if(!selected.officer){
  if(!selected.cities.some(c=>c.id===id)){toast('请选择己方城市');return;}
  selectScoutField(draft,'city',id);
 }else{
  if(selected.target?.id===id)return;
  if(!selected.targets.some(n=>n.id===id)){toast('不在本城侦察范围内');return;}
  if(selected.route?.includes(id)){toast(`路线已经过${mapNode(state,id).name}`);return;}
  const plan=scoutPointPlan(state,draft,selected,id);
  if(!plan){
   const name=mapNode(state,id).name;
   toast(selected.target.units?`无法途经${name}到达${selected.target.name}，可重选终点`:`从${selected.target.name}无法继续前往${name}，可重选终点`,'error');return;
  }
  changeScoutRoute(draft,plan);
 }
 renderModal();
}
function attachCommandRouteEditor(p){
 syncMapTargetAttributes($('#app'));
 const route=commandRoute(state,p);if(!route||!['march','expedition'].includes(p.task))return;
 const observed=intelligenceWorld(state);
 routeEditor=attachMapRouteEditor($('#app'),observed,{from:route.from,target:p.destination,route:route.route,waypoints:p.waypoints,candidates:mapNodes(observed).map(n=>n.id),edit:(index,id)=>{
  if(!editCommandWaypoint(state,p,index,id))return false;renderModal();return true;
 },onError:message=>toast(message,'error')});
}
function openMapTarget(kind){
 if(!TARGET_TITLES[kind]||!state.campaign||state.campaign.allAI)return;
 const candidates=mapTargetCandidates(state,kind,mapTargetContext());
 let selected=kind==='scout-city'?ui.scout?.city:kind==='scout-target'?ui.scout?.target:kind==='relay'?ui.officerPick?.relay:kind==='retreat'?state.battle?.sides[0].retreatDestination:null;
 if(kind==='diplomacy'){
  // Preserve every unfinished form control across the map round trip.
  captureDiplomacyForm();
  selected=candidates.find(c=>c.owner===ui.diplomacyForm['diplomacy-target'])?.id;
 }
 const home=kind.startsWith('scout-')?ui.scout?.city:kind==='relay'?ui.officerPick?.city:ui.city;
 const focus=mapNode(state,selected||home)||candidates[0];
 ui.targetPick={kind,selected: selected||null,returnModal:ui.modal,battleForm:kind==='retreat'?{open:$('.retreat-council')?.open,appointmentsOpen:$('.council-appointments')?.open,batch:$('[data-retreat-batch]')?.value}:null,mapUI:{city:focus?.id,strategyTab:'city',strategicMapView:focus?centeredMapView(focus,360,360):undefined,mapCameraManual:true}};
 // Route edits replace arrays, keeping this independent draft cancellable.
 if(kind==='scout-target'){
  ui.targetPick.scout={...ui.scout};
 }
 const source=document.querySelector('.map-command-screen')||detailPanels.panelRoot;
 ui.targetPick.sourceScroll={x:window.scrollX,y:window.scrollY};ui.targetPick.sourceDetails=[...source.querySelectorAll('details')].map(el=>el.open);
 openModal('map-target');
 window.scrollTo(0,0);$('.map-target-screen h1')?.focus({preventScroll:true});
}
function syncDiplomacyTarget(){
 const target=document.getElementById('diplomacy-target'),label=document.querySelector('[data-diplomacy-target-label]'),clear=document.querySelector('[data-action="diplomacy-target-clear"]');
 if(!target)return;
 label.textContent=FACTIONS[target.value]?.name||'地图选势力';
 clear.hidden=!target.value;
 const plan=diplomaticPlanPreview(state,document.getElementById('diplomacy-goal').value,target.value);
 const hint=document.querySelector('.diplomatic-policy .diplomatic-hint');
 hint.textContent=plan.hint;
 hint.classList.toggle('decision-risk',!!plan.error);
 const submit=document.querySelector('[data-action="diplomacy-goal"]');
 submit.hidden=!plan.changed;
 submit.disabled=!!plan.error;
 for(const section of document.querySelectorAll('[data-envoy-direction]')){
  section.classList.toggle('matches-goal',section.dataset.envoyDirection===plan.direction);
 }
}
function renderMapTarget(){
 const focusSnapshot=captureInteractionFocus($('#app'));
 const p=ui.targetPick,context=mapTargetContext(),candidates=mapTargetCandidates(state,p.kind,context),selected=candidates.find(n=>n.id===(p.scout?p.scout.target:p.selected));
 const scout=p.scout&&scoutSelection(state,p.scout);
 if(scout)showScoutRoute(p.mapUI,scout);
 const screen=commandScreen(p.mapUI),map=targetMapMarkup(screen.map,candidates.map(n=>n.id),selected?.id);
 screen.show(`<main class="map-command-screen map-target-screen"><header><h1 tabindex="-1">${TARGET_TITLES[p.kind]}</h1></header><div class="command-target-layout"><div class="command-map">${map}</div><aside>${mapTargetSummary(state,p,selected,context)}${scout?scoutDetours(state,p.scout,scout):''}<label class="strategy-field">查找<input type="search" data-map-target-search value="${esc(p.query||'')}" placeholder="名称"></label><div class="map-target-results">${mapTargetSearchMarkup(state,p.kind,candidates,p.query)}</div>${!candidates.length?'<p>暂无可选目标</p>':''}</aside></div><footer class="map-command-footer">${scout?scoutRouteControls(p.scout):''}<button class="button secondary" data-action="map-target-cancel">取消</button><button class="button primary" data-action="map-target-confirm" ${selected?'':'disabled'}>确认</button></footer></main>`);
 if(scout)attachScoutRouteEditor(p.scout,scout);
 restoreInteractionFocus($('#app'),focusSnapshot,{fallback:false});
}
function finishMapTarget(confirm){
 const p=ui.targetPick;if(!p)return;
 if(confirm){
  const n=mapTargetCandidates(state,p.kind,mapTargetContext()).find(n=>n.id===(p.scout?p.scout.target:p.selected));if(!n){toast('请在地图上选择可用目标');return;}
  if(p.kind==='scout-city'&&ui.scout.city!==n.id){ui.scout={city:n.id};}
  if(p.kind==='scout-target')ui.scout=p.scout;
  if(p.kind==='relay')ui.officerPick.relay=n.id;
  if(p.kind==='diplomacy')ui.diplomacyForm['diplomacy-target']=n.owner;
  if(p.kind==='retreat'){const error=configureRetreatDestination(state,state.battle,n.id);if(error){toast(error,'error');return;}save();}
 }
 ui.targetPick=null;ui.modal=p.returnModal;
 if(ui.modal==='scouting'||ui.modal==='campaign-picker')renderModal();else renderMapUI();
 const source=document.querySelector('.map-command-screen')||detailPanels.panelRoot;
 [...source.querySelectorAll('details')].forEach((el,i)=>{if(p.sourceDetails[i]!==undefined)el.open=p.sourceDetails[i];});
 if(p.battleForm){if($('.retreat-council'))$('.retreat-council').open=!!p.battleForm.open;if($('.council-appointments'))$('.council-appointments').open=!!p.battleForm.appointmentsOpen;if($('[data-retreat-batch]'))$('[data-retreat-batch]').value=p.battleForm.batch||'';}
 if(p.kind==='diplomacy'){
  for(const [id,value] of Object.entries(ui.diplomacyForm||{})){const el=document.getElementById(id);if(el)el.value=value;}
  syncDiplomacyTarget();
 }
 document.querySelector(`[data-action="map-target-open"][data-kind="${p.kind}"]`)?.focus({preventScroll:true});window.scrollTo(p.sourceScroll.x,p.sourceScroll.y);
}
document.addEventListener('input',event=>{
 if(!event.target.matches('[data-map-target-search]')||!ui.targetPick)return;
 const p=ui.targetPick;p.query=event.target.value;
 document.querySelector('.map-target-results').innerHTML=mapTargetSearchMarkup(state,p.kind,mapTargetCandidates(state,p.kind,mapTargetContext()),p.query);
});
document.addEventListener('toggle',event=>{
 if(event.target.matches?.('.harvest-strip')&&!ui.modal&&!pageGuides.isOpen)pageGuides.opening.review(event.target);
},true);
function renderModal() {
 cancelStrategicGesture();
 destroyReplayScene();
 if(!ui.modal&&!ui.rewardMapReport)hall=null;
 syncGeneratedPortraits();
  if(ui.mapCommandView&&document.querySelector('.map-command-screen'))mapCommandScroll.capture($('#app'));
  const focusSnapshot=captureInteractionFocus(detailPanels.panelRoot),mapFocusSnapshot=captureInteractionFocus($('#app'));
  if(!$('#app').inert&&ui.modal){
   const trigger=mapFocusSnapshot?.el;
   commandOrigin=trigger?.matches('.force-numbers button,.main-menu button,.lobby-nav button,.world-commands button,.opening-plan button,.world-toolbar button,.faction-navigation button,.battle-header-tools button,.battle-playback button')?mapFocusSnapshot:null;
  }
  const dispatchReview=ui.modal==='campaign-picker'&&ui.officerPick?.task==='expedition'&&ui.officerPick.step==='review';
  const mapCommand=dispatchReview||ui.modal==='scouting'||ui.modal==='map-target'||ui.modal==='campaign-picker'&&ui.officerPick?.step==='target'&&['march','expedition','transfer'].includes(ui.officerPick.task);
  const overScout=ui.assignmentPick?.returnModal==='scouting'||ui.modal==='scout-report';
  if(ui.mapCommandView&&!mapCommand&&!overScout){renderMapUI();return;}
  modalScroll.capture(detailPanels.panelRoot);
  if(ui.modal==='map-target'){renderMapTarget();return;}
  if(ui.modal==='scouting'){renderScouting();return;}
  let html = '';
  if(ui.modal==='national-detail')html=modalShell(esc(ui.nationalDetail.name),'',nationalDetailMarkup(ui.nationalDetail),'',true);
  if(ui.modal==='national-strategies')html=modalShell('势力策略','普通模式',nationalStrategyMarkup(ui.nationalDraft,ui.strategyChoices),'<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="strategy-confirm">确定</button>',true);
  if(ui.modal==='assignment-picker'){const m=assignmentPickerMarkup(state,ui.assignmentPick);html=modalShell(m.title,'',m.body,m.footer,true);}
  if(ui.modal==='campaign-confirmation'&&ui.pendingAction){const q=ui.pendingAction;html=modalShell(q.title,'',q.changes?draftComparisonMarkup(state,q.draft)+reassignmentMarkup(state,q.changes,q.consequence):'<p class="decision-risk">'+esc(q.consequence)+'</p>','<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="campaign-confirm-action">确认</button>',true);}
  if(ui.modal==='opening-scout-report'&&scoutLessonStage(state)==='report')html=modalShell('沿途探报','首旬目标',scoutLessonReport(state.campaign.openingScoutLesson,day=>campaignBattleDate(state,day)),'<button class="button primary" data-action="close">返回</button>');
  if(ui.modal==='scout-report'){const report=scoutingReportMarkup(state,ui.scoutReport);html=modalShell(report.title,'',report.body,'<button class="button secondary" data-action="scout-open">返回</button>',true);}
  if(ui.modal==='bandit-camp'){const camp=banditMarkup(state,ui.banditCamp);html=modalShell(camp.title,'',camp.body,'',true);}
  if(ui.modal==='treasures')html=modalShell('宝物','',treasuresMarkup(state,ui.treasurePick),'',true);
  if(ui.modal==='diplomacy-interruption'){const r=ui.diplomaticInterruption;html=modalShell('改派使臣','',interruptionMarkup(state,{command:{kind:'diplomacy',officerIds:[r.officerId],direction:r.direction},work:[currentDomesticWork(state,r.officerId)].filter(Boolean),replacing:[]}),`<button class="button primary" data-action="diplomacy-assign-now" data-direction="${r.direction}" data-officer="${r.officerId}">立即执行</button><button class="button secondary" data-action="diplomacy-assign-after" data-direction="${r.direction}" data-officer="${r.officerId}">完成后执行</button><button class="button secondary" data-action="close">取消</button>`,true);}
  if(state.testScenario&&ui.mode!=='lobby'&&state.battle?.reinforcementCouncil==='pending'&&!ui.modal){ui.modal='reinforcement-arrival';ui.paused=true;}
  if(ui.modal==='reinforcement-arrival')html=modalShell('援军抵达','',reinforcementArrivalMarkup(state.battle,state.armies),'<button class="button primary" data-action="battle-reinforcement-council">援军军议</button><button class="button secondary" data-action="battle-reinforcement-continue">继续作战</button>',true);
  if(state.campaign&&ui.mode!=='lobby'&&activeBattles(state).some(r=>r.battle.reinforcementCouncil==='pending')&&!ui.modal){ui.modal='campaign-encounters';ui.paused=true;}
  if(state.campaign&&ui.mode!=='lobby'&&(state.battle?.deploymentLocked||ui.observedBattleId)&&activeBattles(state).some(r=>r.awaiting&&!ui.encounterNotices?.has(r.id))&&!ui.modal){ui.modal='campaign-encounters';ui.encounterNotices??=new Set();for(const r of activeBattles(state).filter(r=>r.awaiting))ui.encounterNotices.add(r.id);}
  if (ui.mode!=='lobby' && state.report && !['settings','archives','archive-confirm','scenario-journal','campaign-replay'].includes(ui.modal)) ui.modal = 'report';
  else if (ui.mode!=='lobby' && state.pending && !ui.modal) ui.modal = 'encounter';
  if (ui.modal === 'gate' && state.battle?.siege) {
    const g=state.battle.siege.gate;
    html=modalShell('城门', '', `<p class="modal-intro">${durability(g.hp,g.maxHp)}耐久归零，守方立即败北。</p>`);
  }
  if(ui.modal==='battle-building'&&state.battle){
    const g=state.battle.buildings.find(a=>a.id===ui.battleBuilding);
    if(g)html=modalShell(g.name,'战场设施 · '+(g.side?'敌军':'我军'),`<p class="modal-intro">${durability(g.hp,g.maxHp)}${g.level!==undefined?g.level+'级 · ':''}${icon(g.hp<=0?'alert':g.level===0?'build':'check')} ${g.hp<=0?'已损毁':g.level===0?'施工中':'已建成'}</p><div class="info-strip">${esc(buildingEffectText(g)||'可攻击 · 可修缮')}${g.hp<=0?' · 已停用':''}</div>`);
  }
  if(ui.modal==='stratagem-picker'&&state.battle)html=modalShell('选择军略',practice?.canTeachCommand?'关羽 · 攻心乱敌':'','<div class="stratagem-picker">'+commands(state.battle)+'</div>','<button class="button secondary" data-action="close">取消</button>',true);
  if(ui.modal==='battle-help'&&state.battle){
   html=modalShell('战场指引','',battleHelpMarkup(ui.battleHelpTopic),'<button class="button primary" data-action="close">返回战场</button>',true);
  }
  if(ui.modal==='march-mode'){const a=state.armies.find(a=>a.id===ui.marchArmy);html=modalShell('行军方式','',a?`<p>${a.name} · 士气 ${a.morale} · 携粮 ${Math.floor(a.supply)} / ${a.supplyCapacity}</p>${marchModeMetrics(a,ui.marchChoice)}<div class="button-row">${marchModes(a).map(m=>`<button class="button ${ui.marchChoice===m.id?'primary':'secondary'}" data-action="march-mode-select" data-mode="${m.id}">${m.name}</button>`).join('')}</div>`:'军团不存在','<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="march-mode-confirm">确认</button>',true);}
  if(ui.modal==='grain-relief'){
   const view=grainReliefView(state,ui.grainRelief);
   html=modalShell('调运粮草','',view.body,view.footer,true);
  }
  if(ui.modal==='domestic-interruption')html=modalShell('改派武将','',interruptionMarkup(state,ui.interruption),`<button class="button secondary" data-action="campaign-command-return">返回</button><button class="button secondary" data-action="campaign-order-choice" data-choice="now">立即执行</button>${ui.interruption.immediateOnly||!ui.interruption.work.length?'':'<button class="button primary" data-action="campaign-order-choice" data-choice="after">办完执行</button>'}`,true);
  if(ui.modal==='faction-battle')html=modalShell('战场','',battlesPanel({...state,campaign:{...state.campaign,battles:state.campaign.battles.filter(r=>r.id===ui.directoryBattle),archive:[]}},isPlanning(state)),'<button class="button secondary" data-action="directory-back">返回</button>',true);
  if(ui.modal==='office-review'){
   const p=officePanel(state,ui.petitioner);
   html=modalShell(p.title,'',p.body,'<button class="button secondary" data-action="close">返回薪册</button>',true);
  }
  if(ui.modal==='faction-directory')html=modalShell(FACTION_DIRECTORY_TITLES[ui.factionDirectoryKind],'',factionDirectoryMarkup(state,ui.factionDirectoryKind,ui.factionDirectories[ui.factionDirectoryKind]),'',true);
  if(ui.modal==='campaign-affairs')html=modalShell(ui.affairsTab==='diplomacy'?'外交':'内政','',factionAffairsMarkup(state,ui.affairsTab||'domestic',ui.diplomacyForm||{},{actionKey:ui.domesticProposalAction||'',proposalId:ui.diplomacyReviewId,query:ui.affairsQuery}),'',true);
  if(ui.modal==='turn-plan')html=modalShell('本旬安排','',turnPlanMarkup(state,ui),'<button class="button secondary" data-action="close">返回'+(hall?.back==='turn-plan'?'议事厅':'地图')+'</button>',true);
  if(ui.modal==='campaign-battles')html=modalShell('战役','',battlesPanel(state,isPlanning(state)),'',true);
  if(ui.modal==='campaign-navigation'&&ui.campaignNavigation){
   const q=ui.campaignNavigation;
   html=modalShell('确认切换','',`<p>确定切换到「${esc(q.name)}」${q.observe?'观战':''}吗？</p>${state.battle&&!state.battle.result?'<p>当前战场交由 AI 指挥。</p>':q.observe?'<p>交战双方由 AI 指挥。</p>':'<p>其他战场由 AI 指挥。</p>'}<p>切换后继续进行。</p>`, '<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="campaign-navigation-confirm">确认</button>');
  }
  if(ui.modal==='info-menu'){const info=campaignInfoMenu(ui.infoScope||'self');html=modalShell(info.title,'',info.body,'');}
  if(ui.modal==='campaign-info'){
   const view=ui.infoView,info=campaignInfoMarkup(state,view?.id?{...view,objectOnly:!(view.rosterIds?.length>1)}:view);
   const previous=ui.infoHistory?.at(-1);
   const back=previous?'<button class="button secondary" data-action="campaign-info-back">'+(previous.type==='officer'&&previous.id?'返回武将':'返回')+'</button>':view?.fromPersonnel?'<button class="button secondary" data-action="campaign-person-back">返回</button>':'';
   const manage=['city','army'].includes(view?.type)&&view?.id?mapObjectActions(state,view.type,view.id):'';
   const directory=ui.infoReturn==='faction-directory'&&view?.id?'<button class="button secondary" data-action="directory-back">返回名册</button>':!view?.id||view.objectOnly||previous?'':'<button class="button secondary" data-action="campaign-info-home">返回名册</button>';
   html=modalShell(info.title,'',info.body,back+manage+directory,true);
  }
  if(ui.modal==='domestic-alerts')html=modalShell('战略奏报','待答复',domesticAlertsMarkup(state,pendingReportDecisions(state)), '<button class="button secondary" data-action="close">稍后处理</button>',true);
  if(ui.modal==='journal-reports')html=modalShell('战略奏报','本旬与上旬',domesticAlertsMarkup(state,recentActivityReports(state)), '<button class="button secondary" data-action="close">返回日志</button>',true);
  if(ui.modal==='domestic-proposals')html=modalShell('内政提案','',domesticApprovalMarkup(state,{actionKey:ui.domesticProposalAction||''}),'<button class="button secondary" data-action="close">返回</button>',true);
  if(ui.modal==='harvest-review'){const receipt=state.campaign.activity.nodes.find(n=>n.id===ui.harvestReviewId),nodes=state.campaign.activity.nodes.filter(n=>receipt?.result.nodeIds.includes(n.id));html=modalShell('本旬成果','',domesticAlertsMarkup(state,nodes),'<button class="button secondary" data-action="close">返回</button>',true);}
  if(ui.modal==='activity-record'){
   const p=ui.activityRecord,node=state.campaign.activity.nodes.find(n=>n.id===p.nodeId);
   const scene=reportSceneMarkup(state,node),detail=activityReportMarkup(state,node);
   html=modalShell('事项详情','',scene?`<div class="report-with-scene">${scene}${detail}</div>`:detail,`<button class="button secondary" data-action="close">${p.returnModal==='harvest-review'?'返回成果':'返回奏报'}</button>`,true);
  }
  if(ui.modal==='city-domestic')html=modalShell('委任',state.cities.find(c=>c.id===ui.city)?.name||'',cityDomesticMarkup(state,ui.city,ui),'<button class="button secondary" data-action="close">'+(ui.affairsReturn?.plan?'返回据点':ui.affairsReturn?'返回内政':'返回地图')+'</button>',true);
  if(ui.modal==='prisoners')html=modalShell('俘虏处置','人才',prisonerPanel(state),'<button class="button secondary" data-action="close">返回</button>',true);
  if(ui.modal==='domestic-direction')html=modalShell(DIRECTIONS[ui.domesticDirection]||'内政方向',state.cities.find(c=>c.id===ui.city)?.name||'',domesticDirectionMarkup(state,ui.city,ui.domesticDirection),'<button class="button secondary" data-action="close">返回</button>',true);
  if(ui.modal==='city-personnel')html=modalShell((state.cities.find(c=>c.id===ui.personnelCity)?.name||'据点')+' · 武将','',cityRosterMarkup(state,ui,ui.personnelCity),'',true);
  if(ui.modal==='campaign-personnel')html=modalShell('麾下武将','',campaignRosterMarkup(state,ui),'',true);
  if(ui.modal==='campaign-picker'){const p=ui.officerPick,route=commandRoute(state,p),a=p.task==='expedition'?{...cityForce(state.cities.find(c=>c.id===p.city)),units:p.selected.map(id=>state.cities.find(c=>c.id===p.city).units.find(u=>u.id===id)).filter(Boolean),leader:p.leader,advisor:p.advisor,}:state.armies.find(a=>a.id===p.armyId);p.mapUI||={strategicMapView:ui.strategicMapView&&Math.min(ui.strategicMapView.width,ui.strategicMapView.height)<=360?{...ui.strategicMapView}:centeredMapView(mapNode(state,p.city),360,360)};
   p.mapUI.city=p.destination||p.city;
   p.mapUI.commandRoute=route&&['march','expedition'].includes(p.task)?[route.from,...route.route]:null;
   p.mapUI.army=p.armyId;p.mapUI.strategyTab=!p.destination&&p.task==='march'?'army':'city';const projected=a&&p.task==='march'?commandMarchPreview(state,a,p):a;const preview=projected&&route?{...projected,location:projected.travel?projected.location:route.from,travel:projected.travel||null,route:projected.travel?[projected.travel.to,...route.route]:route.route,roadPolicy:p.policy}:projected;const screen=mapCommand?commandScreen(dispatchReview?{...p.mapUI}:p.mapUI,preview,dispatchReview?route:null):null;
   const m=commandMarkup(state,ui,screen?.map||'');
   if(mapCommand){screen.show('<main class="map-command-screen"><header><h1>'+m.title+'</h1>'+(m.subtitle?'<p>'+m.subtitle+'</p>':'')+'</header>'+m.body+(m.footer?'<footer class="map-command-footer">'+m.footer+'</footer>':'')+'</main>');
    if(dispatchReview)art.decorate($('.dispatch-review>aside'));
    else attachCommandRouteEditor(p);
    mapCommandScroll.restore($('#app'),JSON.stringify([p.task,p.city,p.armyId,p.step]));restoreInteractionFocus($('#app'),mapFocusSnapshot,{fallback:false});pageGuides.schedule();return;}html=modalShell(m.title,m.subtitle,m.body,m.footer,true);}
  if(ui.modal==='military-flow'){const m=militaryFlowMarkup(state,ui.militaryFlow);html=modalShell(m.title,'',m.body,m.footer,true);}
  if(ui.modal==='encounter-flow'){const m=encounterFlowMarkup(state,ui.encounterFlow);html=modalShell(m.title,'',m.body,m.footer,true);}
  if (ui.modal === 'army') html = armyModal();
  if (ui.modal === 'loadout') html = loadoutModal();
  if (ui.modal === 'unit-stats') html = unitStatsModal();
  if (ui.modal === 'unit-officer') html = officerUnitModal();
  if (ui.modal === 'tactic-detail') html = tacticDetailModal();
  if (ui.modal === 'owned-officers') html = modalShell('麾下群英', '', `<div class="field-sort-bar">${[['name','武将'],['leadership','统率'],['force','武力'],['intellect','智力'],['politics','政治'],['level','等级'],['loyalty','忠诚']].map(([k,n])=>sortButton('owned',k,n,ui.ownedSort?.sort,ui.ownedSort?.direction)).join('')}</div><div class="officer-grid">${sortRows(state.armies.filter(a=>a.faction===playerFaction(state)).flatMap(a=>a.units.map(u=>({a,u}))),ui.ownedSort?.sort,ui.ownedSort?.direction,({u},k)=>k==='loyalty'?bandIndex('loyalty',state.campaign?.domestic.loyalty[u.id]??u.loyalty):u[k]).map(({a,u}) => `<article class="officer-card">${avatar(u,false,'unit-officer')}<div><h3>${u.name}<small>字 ${u.courtesy}</small></h3><span class="trait">${u.trait}</span><small class="officer-growth">${growthLabel(u)}</small></div><p>战法 ${listDetail(u.name+'的战法',['名称'],unitTactics(u).map(s=>[s.name]))}<span>${TROOPS[u.type].name}</span></p><div class="officer-stats">${[['统率', u.leadership], ['武力', u.force], ['智力', u.intellect], ['政治', u.politics]].map(([n, v]) => `<div><b>${v}</b><small>${n}</small></div>`).join('')}</div><button class="button secondary full" data-action="unit-officer" data-inspect="${u.id}">属性</button><p class="officer-strategies">军略：${listDetail(u.name+'的军略',['名称'],officerStratagems(u.id).map(key=>[STRATAGEMS[key].name]))}</p><footer>${esc(a.name)} · ${cityById(state, a.location).name}<span>忠诚 ${loyaltyText(state.campaign?.domestic.loyalty[u.id]??u.loyalty)}</span></footer></article>`).join('')}</div>`, '', true);
  if(ui.modal==='scenario-setup'){const m=scenarioSetupMarkup(ui.scenarioSetup,ui.scenarioSetup.sourceArmy?state:{treasureDesigns:treasureEditor.pack.treasures});html=modalShell(m.title,'',m.body,m.footer,true);}
  if(ui.modal==='scenario-review'){html=modalShell('战前确认','',scenarioReviewMarkup(ui.customBattle),'<button class="button secondary" data-action="close">返回编制</button><button class="button primary" data-action="scenario-launch-confirm">进入布阵</button>',true);}
  if(ui.modal==='scenario-army-info'){const a=selectedArmy(),units=state.battle?.sides[0].units||a.units;html=modalShell(a?.name||'参战军团','',combatComparison(state,units,state.battle?{commanders:state.battle.sides[0].commanders}:a),'<button class="button primary" data-action="close">返回战场</button>',true);}
  if(ui.modal==='officers')html=modalShell('武将名录',Object.keys(OFFICER_BY_ID).length+' 人',rosterMarkup({query:ui.catalogQuery,sort:ui.catalogSort,direction:ui.catalogDirection,kind:ui.catalogKind,page:ui.catalogPage}),'<button class="button secondary" data-action="owned-officers">武将</button>',true);
  if(ui.modal==='catalog-detail'){
    const u=OFFICER_BY_ID[ui.catalogInspect];
    html=modalShell(u?.name||'武将资料','',officerDetailMarkup(ui.catalogInspect,state.relationshipScores,state.relationshipTypes)+relationshipEditorMarkup(ui.catalogInspect,ui.relationshipPartner,state.relationshipScores,!!(state.battle&&!state.battle.result&&(state.battle.deploymentLocked||state.battle.tick>0)),state.relationshipTypes)+(u?passiveMarkup({...makeOfficer(u.id),level:1}):''),'<button class="button secondary" data-action="officers">返回</button>',true);
  }
  if (ui.modal === 'journal') html = modalShell('日志', '', state.campaign?campaignJournalMarkup(state,ui.journalTab):`<div class="journal">${state.logs.map(l => `<div class="${l.type}"><p>${esc(l.text)}</p></div>`).join('')}</div>`,'',true);
  if (ui.modal === 'settings') html = practice?modalShell('教学设置','',pageGuides.settingsMarkup(),peachReportActions(false)):modalShell('游戏设置', currentScenario()?.name||'', `<h3 class="settings-section-title">存档</h3><div class="settings-actions"><button data-action="save" ${ui.mode==='lobby'?'disabled':''} title="新建命名存档或覆盖已有存档">${icon('save')}保存</button><button data-action="load" title="查看手动存档与自动存档">${icon('scroll')}读取</button><button data-action="export" title="下载 JSON 文件">${icon('export')}导出</button><button data-action="import" title="选择 JSON 文件">${icon('import')}导入</button></div><p id="import-status" role="status" hidden>正在读取存档…</p><div class="settings-divider"></div><div class="reset-row"><button class="button danger" data-action="${state.testScenario?'retry-scenario':'reset-confirm'}">${state.testScenario?'重开本役':'新开一局'}</button></div>${pageGuides.settingsMarkup()}<input type="file" id="import-file" accept=".json,application/json" hidden>`);
  if(ui.modal==='archives'){
    const back=ui.archiveFromSettings?'<button class="button secondary" data-action="settings">返回设置</button>':'<button class="button secondary" data-action="close">返回</button>';
    html=modalShell(ui.archiveExporting?'导出存档':'游戏存档','',archiveListMarkup(),back,true);
  }
  if(ui.modal==='archive-confirm'&&ui.archiveConfirm){const q=ui.archiveConfirm;html=modalShell(q.kind==='delete'?'删除存档':'覆盖存档','',`<p>${q.kind==='delete'?`删除「${esc(q.name)}」后无法恢复。`:`用当前进度覆盖「${esc(q.name)}」？`}</p>`,`<button class="button secondary" data-action="archive-cancel">取消</button><button class="button ${q.kind==='delete'?'danger':'primary'}" data-action="archive-confirm">${q.kind==='delete'?'删除':'覆盖'}</button>`);}
  if (ui.modal === 'reset') html = modalShell('新开一局', '', '<p class="modal-intro">新局将覆盖自动存档，手动存档保留。</p>', '<button class="button secondary" data-action="settings">取消</button><button class="button primary" data-action="reset">开始</button>');
  if (ui.modal === 'encounter' && state.pending) {
    const p = state.pending, city = cityById(state, p.cityId), attack = armyById(state, p.attackerId);
    const friendlyAttack = attack.faction === playerFaction(state), defenders = p.defenderIds.map(id => armyById(state, id));
    const own = friendlyAttack ? [attack] : defenders, enemy = friendlyAttack ? defenders : [attack];
    const ownN = own.reduce((n, a) => n + armyTroops(a), 0) + (city.owner === playerFaction(state) ? city.garrison : 0);
    const enemyN = enemy.reduce((n, a) => n + armyTroops(a), 0) + (city.owner !== playerFaction(state) && city.owner !== attack.faction ? city.garrison : 0);
    if (own[0]) ui.army = own[0].id;
    html = modalShell('两军相逢', `${city.name} · ${friendlyAttack ? '我军进攻' : '敌军来袭'}`, `<div class="encounter-symbol">${icon('sword')}</div><h3 class="encounter-title">${city.name}之战</h3><div class="encounter-versus"><div><span class="faction-token cao">曹</span><b>曹操军</b><strong>${fmt(ownN)}</strong></div><span>VS</span><div><span class="faction-token yuan">${FACTIONS[friendlyAttack ? p.defenderFaction : attack.faction].short}</span><b>${FACTIONS[friendlyAttack ? p.defenderFaction : attack.faction].name}军</b><strong>${fmt(enemyN)}</strong></div></div>`, `<button class="button secondary" data-action="loadout">固定战法</button><button class="button secondary" data-action="army" ${own.length ? '' : 'disabled'}>战前编制</button><button class="button primary" data-action="start-battle">${icon('sword')}进入战场</button>`);
  }
  if (ui.modal === 'report' && state.report) {
    const r = state.report, won = r.winner === 0;
    const lesson=campaignLesson(state.testScenario?.lessonId),nextLesson=won&&lesson&&nextCampaignLesson(lesson.id);
    const courseFooter=nextLesson?`<button class="button primary" data-action="begin-lesson" data-lesson="${nextLesson.id}">下一战 · ${HISTORICAL_BATTLES.find(h=>h.id===nextLesson.id).name}</button>`:lesson&&won?'<button class="button primary" data-action="campaign-lobby">返回战役目录</button>':'';
    const name=currentScenario()?.name||r.city+'之战';
    const body=battleReportMarkup(r,{name,armies:state.armies});
    const aftermath=state.testScenario?'':`<p>${r.captured?esc(r.city)+'现归'+esc(FACTIONS[r.owner].name)+'势力所有':esc(r.city)+'归属未变'} · ${won?'声望 +30 · 府库 +300':'退回己方城池'}</p>`;
    const ending=state.finished?`<div class="campaign-complete"><b>${state.finished==='victory'?'已统一中原':'城池尽失'}</b></div>`:'';
    html = modalShell('战报','',body+aftermath+ending, practice?peachReportActions(won):state.testScenario ? scenarioPlaybackActions()+(state.testScenario?.customBattle?'<button class="button secondary" data-action="custom-edit">编辑战役</button>':'') +courseFooter+`<button class="button ${lesson&&won?'secondary':'primary'}" data-action="retry-scenario">同局重试</button><button class="button secondary" data-action="rematch-scenario">换局再战</button>${lesson&&!won?'<button class="button secondary" data-action="campaign-lobby">返回战役目录</button>':'<button class="button secondary" data-action="lobby">首页</button>'}` : '<button class="button primary full" data-action="close-report">返回天下</button>');
  }
  if(ui.modal==='scenario-journal'&&state.report?.logs){
    const r=state.report,filter=ui.reportLogFilter||'all';
    const sides=r.stats.map((side,i)=>({faction:side.faction,units:r.participation[i]}));
    const filters=battleLogFilters(filter,'scenario-journal-filter');
    html=modalShell('战斗日志',currentScenario()?.name||'',`<nav class="battle-log-filters" aria-label="日志筛选">${filters}</nav><div class="battle-journal" role="log">${battleJournalMarkup({sides,logs:r.logs},filter)}</div>`);
  }
  if (ui.modal === 'split') {
    const army = selectedArmy();
    html = modalShell('拆分军团', '', `<p class="modal-intro">双方至少各留一支有兵部队</p><div class="split-list">${army.units.map(u => `<label><input type="checkbox" data-split="${u.id}" ${ui.selectedSplit.has(u.id) ? 'checked' : ''}>${avatar(u, true)}<b>${u.name}</b><span>${fmt(u.troops)} 人</span></label>`).join('')}</div>`, '<button class="button secondary" data-action="army">返回编制</button><button class="button primary" data-action="confirm-split">组建军团</button>');
  }
  if (ui.modal === 'merge') {
    const army = selectedArmy(), others = state.armies.filter(a => a.id !== army.id && a.faction === playerFaction(state) && a.location === army.location && !a.route.length);
    html = modalShell('合并军团', '', `<p class="modal-intro">并入 ${esc(army.name)} · 全部部队及携粮</p><div class="settings-actions">${others.map(a => `<button data-merge="${a.id}">${esc(a.name)}<span>${a.units.length} 名武将 · ${fmt(armyTroops(a))} 人 → 合并</span></button>`).join('') || '<p class="muted">同城暂无可合并的军团。</p>'}</div>`, '<button class="button secondary" data-action="army">返回编制</button>');
  }
  if(ui.modal==='campaign-encounters'&&state.campaign)html=modalShell('战斗准备','',activeBattles(state).filter(r=>r.awaiting||r.battle.reinforcementCouncil==='pending').map(r=>`<article class="strategy-battle-card"><h3>${r.battle.reinforcementCouncil?'援军抵达 · ':''}${esc(r.name)}</h3>${r.battle.reinforcementCouncil?reinforcementArrivalMarkup(r.battle,state.armies):''}${siegeDefenseOptionsMarkup(state,r)}<button class="button primary" data-action="${!r.battle.reinforcementCouncil?'campaign-prepare':r.id===state.campaign.focusId?'battle-reinforcement-council':'campaign-focus'}" data-battle="${r.id}">${r.battle.reinforcementCouncil?'援军军议':'战前准备'}</button>${r.battle.reinforcementCouncil?`<button class="button secondary" data-action="reinforcement-continue" data-battle="${r.id}">继续作战</button>`:''}</article>`).join(''));
  if(ui.modal==='campaign-report'&&state.campaign){
   const r=battleRecord(intelligenceWorld(state),ui.campaignHistory);
   if(r?.report)html=modalShell('战报',campaignBattleDate(state,r.endedDay),campaignReportMarkup(state,r),
    `<button class="button secondary" data-action="campaign-replay" data-battle="${esc(r.id)}">战场回放</button><button class="button primary" data-action="close">${ui.reportReturn?'返回':'确定'}</button>`);
  }
  if(ui.modal==='campaign-archive'&&state.campaign){const r=intelligenceWorld(state).campaign.archive.find(r=>r.id===ui.campaignHistory);if(r){
   const title=r.winner?FACTIONS[r.winner].name+'获胜':'双方收兵';
   const dates=campaignBattleDate(state,r.startedDay)+' 至 '+campaignBattleDate(state,r.endedDay);
   html=modalShell('战报',dates,battleReportMarkup(r,{name:campaignBattleName(r),title}),'',true);
  }}
  if(ui.modal==='campaign-replay'){const r=currentReplayRecord();if(r)html=modalShell(r.standalone?currentScenario()?.name:campaignBattleName(r),'历史回放 · 只读',replayMarkup(state,r,ui.replayIndex||0,ui.replayPlaying,ui.replaySpeed||1),'',true);}
  if(ui.modal==='campaign-history'&&state.campaign){const r=battleRecord(intelligenceWorld(state),ui.campaignHistory);if(r)html=modalShell(campaignBattleName(r),'每日快照 · 只读',snapshotMarkup(state,r,ui.campaignSnapshotDay,ui.snapshotSort),'',true);}
  if(ui.modal==='council'&&hall)html=councilMarkup(state,hall,ui);
  html=ui.textDetails?modalShell(ui.textDetails.title,'',(ui.textDetails.treasureId?'<div class="treasure-detail-art">'+treasureImageMarkup(ui.textDetails.treasureId)+'</div>':'')+detailTable(ui.textDetails,ui.textDetailsTab||0),'<button class="button secondary" data-action="close">返回</button>',true):html;
  if(ui.modal==='settings')html=html.replace('存档保存在当前浏览器。',saveLocationText()).replace('<input type="file"',audio.settingsMarkup()+'<input type="file"');
  if(ui.mode!=='lobby'&&!['scenario-journal','campaign-replay'].includes(ui.modal)&&pendingArmyAppointments(state).length){
   ui.modal='postbattle-appointments';ui.paused=true;ui.postbattleAppointmentDraft??={};
   html=modalShell('战果与任命','', appointmentResultMarkup(state,pendingArmyAppointments(state),currentScenario()?.name)+pendingArmyAppointments(state).map(p=>{const a=state.armies.find(a=>a.id===p.armyId);return appointmentFields(a,armyAppointmentCandidates(a),ui.postbattleAppointmentDraft[a.id]||a,{kind:'postbattle',locked:true});}).join(''),state.testScenario?scenarioPlaybackActions():'',true);
  }
  const pending=ui.mode!=='lobby'&&pendingCourt(state);
  if(pending){
   ui.modal='court';ui.paused=true;ui.textDetails=null;
   const m=courtDialog(state,pending,ui.courtConfirm===pending.key);
   html=modalShell(m.title,m.subtitle,m.body,m.footer,pending.kind==='succession');
  }
  const overlay=detailPanels.render(html,detailContext());
  if(ui.modal==='campaign-replay')updateCampaignReplay();
  for(const input of document.querySelectorAll('[data-city-budget-key]')){const draft=ui.cityBudgetDrafts?.[input.dataset.cityBudgetId];if(draft&&Object.hasOwn(draft,input.dataset.cityBudgetKey))input.value=draft[input.dataset.cityBudgetKey];const status=document.querySelector(`[data-budget-draft-status="${input.dataset.cityBudgetId}"]`);if(status)status.textContent=draft?'未保存':'';}
  if(ui.modal==='campaign-affairs'&&ui.affairsTab==='diplomacy'){
   for(const [id,value] of Object.entries(ui.diplomacyForm||{})){const el=document.getElementById(id);if(el)el.value=value;}
   for(const el of document.querySelectorAll('.diplomacy-panel details')){
    const open=ui.diplomacyDetails?.[diplomacyDetailKey(el)];
    if(open!==undefined)el.open=open;
   }
   syncDiplomacyTarget();
  }
  modalScroll.restore(detailPanels.panelRoot,html?modalScrollKey():null,overlay.restored);
  art.decorate($('#overlay-root'));
  if(ui.modal==='treasures')detailPanels.panelRoot.querySelectorAll('[data-item-query]').forEach(filterItems);
  if(ui.modal==='campaign-picker'&&ui.officerPick.step==='target')attachStrategicMap(detailPanels.panelRoot,ui.officerPick.mapUI,renderModal);
  document.body.classList.toggle('modal-open',overlay.blocking);
  const main = $('#app');
  if(overlay.blocking && !main.inert && mapFocusSnapshot) {
    modalOpener = {screen:main.firstElementChild, focus:mapFocusSnapshot};
  }
  main.toggleAttribute('inert',overlay.blocking);
  if(!overlay.blocking && modalOpener) {
    if(!html && modalOpener.screen === main.firstElementChild) restoreInteractionFocus(main,modalOpener.focus,{fallback:false});
    modalOpener = null;
  }
  if(html){
   if(state.battle)ui.paused=true;
   restoreInteractionFocus(detailPanels.panelRoot,overlay.focus||focusSnapshot);
   if(ui.modal==='city-domestic'&&!ui.textDetails&&ui.vacancyReturn){
    const {direction,id}=ui.vacancyReturn;ui.vacancyReturn=null;
    const panel=detailPanels.panelRoot;
    const source=id?panel.querySelector(`[data-drag-officer="${CSS.escape(id)}"]`):panel.querySelector(`[data-vacancy="${CSS.escape(direction)}"]`);
    (source||panel.querySelector(`[data-action="domestic-direction-open"][data-direction="${CSS.escape(direction)}"]`))?.focus();
   }
   const current=detailPanels.panelRoot.querySelector('.info-object[aria-current="true"]');
   if(current){
    const list=current.parentElement,top=current.getBoundingClientRect().top-list.getBoundingClientRect().top;
    if(top<0||top+current.offsetHeight>list.clientHeight)list.scrollTop+=top-(list.clientHeight-current.offsetHeight)/2;
   }
  }
  pageGuides.schedule();
  syncAudioScene();
}
let musterRenderFrame=null;
function renderMusterChange(el){
 if(!el.closest('.unit-muster,.troop-slider')){renderModal();return;}
 // Let a blur's click or Tab reach its destination before restoring focus.
 if(musterRenderFrame!==null)cancelAnimationFrame(musterRenderFrame);
 musterRenderFrame=requestAnimationFrame(()=>{musterRenderFrame=null;renderModal();});
}
function openModal(name) { cancelCampaignCalculation();ui.mapObject=null;const mapMenu=document.querySelector('.map-object-menu');if(mapMenu){mapMenu.remove();forgetMarkup($('#app'));}if(!['unit-stats','unit-officer','tactic-detail'].includes(name))ui.commandInspect=false;ui.textDetails=null;ui.textDetailsTab=0;ui.modal = name; if (state.battle) ui.paused = true; renderModal(); if (state.battle&&ui.mode!=='lobby') updateBattle(); }
function canContinueInspection(b){return b&&b===state.battle&&ui.mode!=='lobby'&&!b.result&&!isBattleCouncil(b)&&!battlePortrait.matches&&!ui.deploymentSelection&&!ui.areaDraft&&!detailPanels.hasSource&&!ui.militaryReturn;}
function previewTreasure(id){
 const candidates=assignmentCandidates(state,{kind:'treasure-officer',treasureId:id});
 const item=treasureDesign(id,state);
 return recipientId=>{
  const row=candidates.find(r=>r.id===recipientId);
  if(!row||row.reason)return {error:row?.reason||'无法授予该武将'};
  const label=item.name+' → '+row.name+(row.equipment?' · 将替换'+row.equipment:' · 松开核对');
  return {label,apply(){
   const error=grantTreasure(state,id,recipientId,{checkOnly:true});
   if(error){toast(error,'error');return;}
   Object.assign(ui.treasurePick,{id,recipientId});
   renderModal();
   detailPanels.panelRoot.querySelector('[data-assignment-choice]:checked')?.scrollIntoView({block:'nearest'});
  }};
 };
}
function finishTreasureGrant(){
 const {id,officerId,filter,category,itemQuery}=ui.treasurePick;
 ui.treasurePick={officerId,filter,category,itemQuery};renderModal();
 const button=detailPanels.panelRoot.querySelector(`[data-action="treasure-select"][data-id="${CSS.escape(id)}"]`);
 (button||detailPanels.panelRoot.querySelector('[data-treasure-category]'))?.focus({preventScroll:true});
}
function closeModal() {
 if(!ui.textDetails&&ui.modal==='domestic-interruption'&&ui.grainRelief){
  ui.interruption=null;openModal('grain-relief');return;
 }
 if(!ui.textDetails&&ui.modal==='grain-relief')ui.grainRelief=null;
 if(ui.modal==='treasures'&&ui.treasurePick?.id&&!ui.textDetails){finishTreasureGrant();return;}
 if(ui.modal==='campaign-report'&&!ui.textDetails){
  const target=ui.reportReturn;ui.reportReturn=null;ui.modal=null;
  if(target)openModal(target);
  else {presentDomesticAlerts();finishModalClose();}
  return;
 }
 if(ui.modal==='council'&&!ui.textDetails){hall=null;ui.modal=null;finishModalClose();return;}
 if(hall?.back===ui.modal&&ui.modal&&!ui.textDetails&&!ui.affairsReturn&&!ui.snapshotReturn){returnToHall();return;}
 if(ui.modal==='prisoners'&&ui.prisonerReturn==='council'&&hall){ui.prisonerReturn=null;returnToHall();return;}
 if(ui.modal==='court'){ui.courtConfirm=null;renderModal();return;}
 if(ui.modal==='prisoners'){openModal(ui.prisonerReturn||'faction-directory');return;}
 if(ui.modal==='campaign-replay'&&state.testScenario){ui.replayPlaying=false;openModal('report');return;}if(ui.modal==='scenario-journal'){openModal('report');return;}if(ui.modal==='assignment-picker'&&!ui.textDetails){finishAssignmentPicker(false);return;}if(ui.modal==='map-target'){finishMapTarget(false);return;}if(ui.modal==='postbattle-appointments'){ui.modal=null;save();render();return;}
 if(ui.modal==='campaign-navigation'){cancelCampaignNavigation();return;}
 if(ui.modal==='campaign-confirmation'){restoreCampaignConfirmation();return;}
 if(ui.modal==='office-review'&&!ui.textDetails){openModal('faction-directory');return;}
 if(ui.modal==='domestic-direction'&&!ui.textDetails){openModal('city-domestic');return;}
 if(ui.modal==='city-domestic'&&!ui.textDetails&&ui.affairsReturn){
  const town=ui.city,{city,plan}=ui.affairsReturn;
  ui.city=city;ui.affairsReturn=null;openModal(plan?'turn-plan':'campaign-affairs');
  document.querySelector(`#overlay-root [data-action="${plan?'city-domestic':'affairs-city'}"][data-town="${CSS.escape(town)}"]`)?.focus({preventScroll:true});
  return;
 }
 if(!ui.textDetails&&isObjectDetail(ui)&&detailPanels.hasSource){restoreDetailSource(detailPanels.returnContext());renderModal();if(state.battle&&ui.mode!=='lobby')updateBattle();return;}
 if(!ui.textDetails&&ui.modal==='campaign-picker'&&returnToPlanDirections())return;
 if(ui.modal==='diplomacy-interruption'){ui.diplomaticInterruption=null;openModal('campaign-affairs');return;}
 if(ui.modal==='campaign-affairs'&&ui.diplomacyReportReturn){const target=ui.diplomacyReportReturn;ui.diplomacyReportReturn=null;if(target==='activity-record'&&state.campaign.activity.nodes.some(n=>n.id===ui.activityRecord?.nodeId)){openModal(target);return;}if(pendingReportDecisions(state).length){openModal('domestic-alerts');return;}ui.modal='domestic-alerts';}
 if(ui.modal==='journal-reports'&&!ui.textDetails){openModal('journal');return;}
 if(ui.modal==='activity-record'){const target=ui.activityRecord?.returnModal||'domestic-alerts';ui.activityRecord=null;openModal(target);return;}
 if(ui.modal==='domestic-proposals'&&!ui.textDetails){
  returnFromDomesticReview();ui.domesticProposalDeferred=pendingDomesticProposals(state).length>0;
  if(ui.domesticProposalDeferred)ui.paused=true;
  render();return;
 }
 if(ui.modal==='domestic-alerts'&&!ui.textDetails){
  acknowledgeDomesticAlerts(state,ui.domesticAlertIds||[]);ui.domesticAlertIds=[];returnFromDomesticReview();
  if(ui.domesticProposalDeferred&&pendingDomesticProposals(state).length)ui.paused=true;
  save();render();return;
 }
 if(ui.modal==='faction-battle'&&!ui.textDetails){openModal('faction-directory');return;}if(['campaign-history','campaign-replay','campaign-archive'].includes(ui.modal)&&ui.snapshotReturn&&!ui.textDetails){const target=ui.snapshotReturn;ui.snapshotReturn=null;openModal(target);return;} if(ui.modal==='campaign-info'&&!ui.textDetails){const target=ui.infoReturn;ui.infoReturn=null;if(target){openModal(target);return;}}  if(ui.textDetails){ui.textDetails=null;ui.textDetailsTab=0;renderModal();return;} if(ui.modal==='archive-confirm'){ui.archiveConfirm=null;openModal('archives');return;}if(ui.modal==='archives'){ui.modal=null;finishModalClose();return;} if(ui.scenarioInspect){ui.scenarioInspect=false;openModal('scenario-setup');return;}if(ui.modal==='scenario-setup')ui.scenarioSetup=null; if(ui.militaryReturn&&['unit-stats','unit-officer','tactic-detail'].includes(ui.modal)){const target=ui.militaryReturn;ui.militaryReturn=null;openModal(target);return;} if(['military-flow','encounter-flow'].includes(ui.modal)){ui.militaryFlow=null;ui.encounterFlow=null;}  if(['unit-officer','unit-stats','tactic-detail'].includes(ui.modal)&&['campaign-picker','city-domestic','domestic-direction','city-personnel','campaign-personnel','assignment-picker'].includes(ui.personnelReturn)){openModal(ui.personnelReturn);return;} if(ui.modal==='domestic-interruption'&&(ui.officerPick||ui.commandReturn)){ui.interruption=null;openModal(ui.officerPick?'campaign-picker':ui.commandReturn);if(!ui.officerPick)ui.commandReturn=null;return;} if(ui.modal==='campaign-picker'){ui.officerPick=null;ui.personnelReturn=null;if(ui.commandReturn){const target=ui.commandReturn;ui.commandReturn=null;openModal(target);return;}} if(ui.mode==='lobby'){ui.modal=null;finishModalClose();return;} if (state.report) return closeReport(); ui.modal = state.pending ? 'encounter' : null; finishModalClose(); }
function currentReplayRecord(){
 return state.testScenario?scenarioReplayRecord(state):battleRecord(intelligenceWorld(state),ui.campaignHistory);
}
function scenarioPlaybackActions(){
 const replay=state.testScenario?.replay?'<button class="button secondary" data-action="scenario-replay">战场回放</button>':'';
 const journal=state.report?.logs?.length?'<button class="button secondary" data-action="scenario-journal">战斗日志</button>':'';
 return replay+journal;
}
function stepPlayedBattle(){
 stepBattle(state.battle);
 recordScenarioFrame(state);
}
function settlePlayedBattle(){
  recordScenarioFrame(state);
  settleBattle(state);
  rememberLessonVictory(guideStorage,state.testScenario?.lessonId,state.report);
}
async function returnToCampaignList(){
 const lesson=state.testScenario.lessonId;
 await showLobby('custom');
 if(ui.mode!=='lobby'||ui.lobbyPage!=='custom')return;
 const entry=lesson?[...document.querySelectorAll('[data-action="begin-lesson"]')].find(el=>el.dataset.lesson===lesson):document.querySelector('[data-action="launch-custom"]');
 if(entry){
  (entry.closest('.historical-map-card')||entry).scrollIntoView({block:'center'});
  entry.focus({preventScroll:true});
 }
}
function closeReport() { if (state.testScenario) return practice?showLobby():returnToCampaignList(); state.report = null; ui.modal = null; ui.city = selectedArmy()?.location || playerHome(state); save(); render(); }
// The hearing and its simulated world live only for the current dialog.
const hallDetails={'campaign-battles':'campaign-battles','faction-domestic':'campaign-affairs','faction-diplomacy':'campaign-affairs','diplomacy-review':'campaign-affairs','diplomacy-preview':'campaign-affairs','opening-domestic':'campaign-affairs','treasure-open':'treasures','scout-open':'scouting','opening-scout':'scouting','turn-plan':'turn-plan','faction-directory':'faction-directory',journal:'journal'};
function returnToHall(){
 const {section,reports,source}=hall;
 ui.diplomacyReportReturn=null;
 if(source!==JSON.stringify(state)){
  hall={...refreshCouncilDraft(state,hall),section,reports};
  toast(hall.manual?'已保留手动安排，可重新拟定其余事务':'已按原方针更新拟案，请重新核对');
 }else{delete hall.source;delete hall.back;}
 openModal('council');
}
async function hallAction(action,el){
 try{
  if(action==='council-open'){
   const manual=!canDraftCouncil(state)||state.campaign.council?.day===state.campaign.day;
   const reports=councilReports(state);
   hall=openCouncil(state,{manual});
   hall.reports=!canDraftCouncil(state)||!!reports.pending.length||reports.current.some(n=>!n.read);
   openModal('council');return;
  }
  if(!hall||ui.modal!=='council'||hall.saving)return;
  const {value,index,councilKey}=el.dataset;
  switch(action){
   case 'council-orders':hall.reports=false;break;
   case 'council-reports':hall.reports=true;break;
   case 'council-section':hall.section=value;break;
   case 'council-field':hall=changePolicy(state,hall,councilKey,el.value);break;
   case 'council-manual':closeModal();return;
   case 'council-draft':hall=openCouncil(state);break;
   case 'council-redraft':hall={...hall,issues:[],original:null};break;
   case 'council-convene':hall=conveneCouncil(state,hall);break;
   case 'council-remaining':hall=answerCouncil(state,hall,'remaining');break;
   case 'council-dismiss':hall=answerCouncil(state,hall,'all');break;
   case 'council-approve':case 'council-reject':hall=answerCouncil(state,hall,+index,action==='council-approve');break;
   case 'council-adopt':{
    const current=hall;
    adoptCouncil(state,current);current.saving=true;ui.paused=true;
    const saved=await save();
    if(hall!==current||ui.modal!=='council')return;
    hall=null;ui.modal=null;render();
    if(saved)toast('已按方案配置，仍可调整。点“进行”开始本旬。');
    return;
   }
  }
  renderModal();
 }catch(error){
  if(action==='council-open'||action==='council-adopt'){
   hall=openCouncil(state,{manual:true});openModal('council');
  }else renderModal();
  toast(error.message,'error');
 }
}
function closeKit(browser){
 const trigger=browser.previousElementSibling.querySelector('[aria-expanded=true]');
 browser.remove();trigger?.setAttribute('aria-expanded','false');trigger?.focus({preventScroll:true});
}
function handleKit(action,el){
 const p=ui.scenarioSetup,root=el.closest('.scenario-treasures');
 if(!p||p.sourceArmy||!root||!['formation','unit-review'].includes(p.step))return;
 const browser=root.querySelector('.kit-browser');
 if(action==='kit-close')return closeKit(browser);
 const row=action==='kit-open'?el.closest('.kit-loadout'):browser?.previousElementSibling;
 const id=row?.dataset.kitUnit,slot=action==='kit-open'?el.dataset.treasureSlot:browser?.dataset.slot;
 if(!p.selected.includes(id)||!p.entries[id])return;
 const catalog=treasureEditor.pack.treasures;
 if(action==='kit-open'){
  const same=el.getAttribute('aria-expanded')==='true';
  if(browser)closeKit(browser);
  if(same)return;
  el.setAttribute('aria-expanded','true');
  row.insertAdjacentHTML('afterend',kitBrowser(p.entries[id],slot,catalog));
  const panel=row.nextElementSibling,input=panel.querySelector('input');
  art.decorate(panel);filterItems(input);
  panel.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});return;
 }
 const item=el.dataset.id;
 if(item!==''&&(!Object.hasOwn(catalog,item)||treasureSlot(item)!==slot))return;
 changeScenarioSetup(p,'treasureIds',id,{slot,id:item||null});
 renderModal();
 const target=detailPanels.panelRoot.querySelector(`[data-kit-unit="${CSS.escape(id)}"] [data-treasure-slot="${slot}"]`);
 target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});
}
async function act(action, el) {
  if(sceneLoading.busy)return;
  if(ui.archiveBusy)return;
  if(ui.modal==='court'&&action!=='court-decide')return;
  if(action==='peach-training'||action==='peach-field'){
   await showLobby('national');
   if(ui.mode==='lobby'&&ui.lobbyPage==='national'){pageGuides.opening.train(action==='peach-field');pageGuides.schedule();}
   return;
  }
  if(action?.startsWith('peach-'))return tutorial.handle(action,el);
  if(practice&&(/^(archive-|custom-)/.test(action)||['load','save','import','export','retry-scenario','rematch-scenario','reset'].includes(action)))return;
  if(mapIsRunning()&&action!=='campaign-run')return;
  cancelCampaignCalculation();
 if(action?.startsWith('council-'))return hallAction(action,el);
 if(ui.modal==='council'&&hall&&(Object.hasOwn(hallDetails,action)||action==='prisoner-list')){
  hall.back=hallDetails[action];hall.source=JSON.stringify(state);
 }
 if(action==='ending-export'){return act('export',el);}
 if(action==='ending-map'){viewCampaignMap(state);ui.endingMap=true;ui.paused=true;ui.modal=null;render();return;}
 if(action==='ending-show'){ui.endingMap=false;ui.modal=null;render();return;}
 if(action==='ending-page'){ui[el.dataset.kind==='officers'?'endingOfficersPage':'endingEventsPage']=Number(el.dataset.page);render();return;}
 if(action==='ending-new')return showLobby('national');
 if(action==='audio-toggle'){audio.setPreferences({muted:!audio.preferences.muted});if(!audio.preferences.muted)void audio.unlock().then(ok=>{if(ok)audio.play('confirm');});return;}
 if(action==='audio-voice-preview'){
  if(audio.preferences.muted||!audio.preferences.voice){toast('请先开启声音并调高武将语音音量','error');return;}
  void audio.unlock().then(async ok=>{if(!ok)return toast('声音暂不可用','error');const played=await audio.officerVoice.previewSample();if(!played)toast('中文语音暂不可用，请检查语音素材或设备中文语音设置','error');});return;
 }
 if(action==='audio-preview'){if(audio.preferences.muted){toast('请先开启声音','error');return;}if(!audio.preferences.sfx){toast('请先调高操作音效音量','error');return;}void audio.unlock().then(ok=>{if(ok)audio.play('melee',{style:'thrust',phase:'impact',priority:2});else toast('声音暂不可用，请检查浏览器声音设置','error');});return;}
 if(action==='assignment-picker-open'){openAssignmentPicker(el.dataset.kind,el.dataset.direction);return;}
 if(action==='assignment-picker-cancel'||action==='assignment-picker-confirm'){finishAssignmentPicker(action==='assignment-picker-confirm');return;}
 if(action==='map-target-open'){openMapTarget(el.dataset.kind);return;}
 if(action==='map-target-confirm'){finishMapTarget(true);return;}
 if(action==='map-target-cancel'){finishMapTarget(false);return;}
 if(action==='transfer-relay-clear'){ui.officerPick.relay=null;renderModal();return;}
 if(action==='diplomacy-target-clear'){document.getElementById('diplomacy-target').value='';captureDiplomacyForm();syncDiplomacyTarget();return;}
 if(action==='map-target-locate'){
  const n=mapNode(state,el.dataset.id),pick=ui.targetPick;
  if(n&&pick){
   const {mapUI}=pick,view=pick.scout?mapUI.strategicMapView:null;
   mapUI.strategicMapView=centeredMapView(n,view?.width||360,view?.height||360);
   mapUI.mapFocusKey='place:'+mapUI.city;renderModal();
  }
  return;
 }
 if(action==='help')return pageGuides.open(null);
 if(action==='treasure-editor'){ui.treasureEditorReturn=ui.lobbyPage||'modes';showLobby('treasure-editor');return;}
 if(action==='battle-map-editor'){mapEditor.open(ui.customBattle);showLobby('maps');return;}
 if(action==='officer-editor'){ui.officerEditorReturn=ui.lobbyPage||'modes';showLobby('officers');return;}
 if(action==='bond-overview'){ui.textDetails=bondOverview();ui.textDetailsTab=0;renderModal();return;}
 if(action==='ability-reference'||action==='tactic-detail'){
  const data=el.dataset.details?JSON.parse(el.dataset.details):abilityReference(action==='tactic-detail'?'tactic':el.dataset.kind,el.dataset.id||el.dataset.skill);
  if(!data)return;
  const rows=data.groups[0].rows;
  if(action==='tactic-detail'){
   const u=inspectionUnits().find(u=>u.id===el.dataset.inspect),skill=u&&personalTactic(u,el.dataset.skill);
   if(u&&skill){
    const {unit,battle}=inspectContext(u),live=inspectionBattle();
    if(skill.upgrade)rows.unshift([skill.name,'',skill.baseName+'由'+skill.upgrade+'进阶']);
    rows.push(['威力','',tacticPowerPreview(skill,statusPower(unit,skill,battle))],
     ['施放次数','',live?'剩余 '+tacticUsesLeft(unit,skill)+'/'+tacticUseLimit(unit,skill)+' 次':'每场 '+skill.maxUses+' 次']);
    if(live)rows.push(['施放情况','',battleTacticAvailability(battle,unit,skill).state]);
   }
  }
  if(el.dataset.effect)rows.push(['当前效果','',el.dataset.effect]);
  ui.textDetails=data;ui.textDetailsTab=0;renderModal();return;
 }

 if(action==='treasure-open'){ui.treasurePick={officerId:el.dataset.officer||null};ui.scenarioInspect=false;return openModal('treasures');}
 if(action==='treasure-select'){
  const id=el.dataset.id,officerId=ui.treasurePick?.officerId;
  const recipientId=officerId&&!grantTreasure(state,id,officerId,{checkOnly:true})?officerId:null;
  if(ui.treasurePick?.id===id)return;
  ui.treasurePick={...ui.treasurePick,id,recipientId,query:'',sort:null,order:null};renderModal();
  const root=detailPanels.panelRoot;
  root.querySelector('.treasure-choices [aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  root.querySelector('[data-assignment-query]')?.focus({preventScroll:true});
  root.querySelector('[data-assignment-choice]:checked')?.scrollIntoView({block:'center'});
  return;
 }
 if(action==='treasure-cancel'){finishTreasureGrant();return;}
 if(action==='treasure-confirm'){
  const p=ui.treasurePick;
  if(!p?.id||!p.recipientId)return;
  const error=grantTreasure(state,p.id,p.recipientId,{replace:true});
  if(error)return toast(error,'error');
  save();finishTreasureGrant();return;
 }
 if(action==='treasure-store'){
  const error=storeTreasure(state,el.dataset.id);
  if(error)return toast(error,'error');
  save();renderModal();return;
 }
 if(action==='text-details'){ui.textDetails=JSON.parse(el.dataset.details);ui.textDetailsTab=0;renderModal();return;}
 if(action==='text-details-tab'){ui.textDetailsTab=Number(el.dataset.index);renderModal();return;}
 if(action==='map-city-inspect'){if(!cityVisible(state,el.dataset.town||ui.city)){ui.infoView={type:'city',id:el.dataset.town||ui.city,objectOnly:true};openModal('campaign-info');return;}ui.city=el.dataset.town||ui.city;ui.strategyTab=isJunction(state,ui.city)?'node':'city';ui.modal=null;ui.mapObject=null;ui.mapPanelOpen=false;renderMapUI();$('#app .national-world')?.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id:ui.city}}));return;}
  if(action==='map-object-close'){closeMapObjectCard();return true;}
 if(action==='map-city-commands'){if(ui.mapObject?.kind==='city'){ui.mapObject.group=el.dataset.group||null;renderCityCard();document.querySelector('.city-command-grid button:not(:disabled)')?.focus({preventScroll:true});}return true;}
 if(action==='map-object-manage'){if(el.dataset.kind==='army'){ui.army=el.dataset.id;ui.strategyTab='army';}else if(el.dataset.kind==='city'){ui.city=el.dataset.id;ui.strategyTab='city';}ui.mapSupplyArmy=el.dataset.kind==='army'?el.dataset.id:null;leaveDetailForMapManagement();ui.mapObject=null;ui.mapPanelOpen=true;renderMapUI();return true;}
 if(action==='city-domestic'){
  if(ui.modal==='turn-plan')ui.affairsReturn={city:ui.city,plan:true};
  ui.city=el.dataset.town||ui.city;ui.mapObject=null;openModal('city-domestic');return true;
 }
 if(action==='combat-page'){switchCombatPage(el);return;}
  if(action==='scenario-setup-open'){
    if(!Number.isSafeInteger(ui.customBattle.seed)||ui.customBattle.seed<0||ui.customBattle.seed>0xffffffff)return toast('请先设置有效随机种子');
    ui.scenarioSetup=newScenarioSetup(ui.customBattle,el.dataset.team,el.dataset.reinforcement===undefined?null:Number(el.dataset.reinforcement));ui.scenarioSetup.treasureDesigns=treasureEditor.pack.treasures;ui.scenarioInspect=false;return openModal('scenario-setup');
  }
  if(action==='army'&&state.battle){
    if(state.testScenario&&isDeploying(state.battle)){ui.scenarioSetup=newBattleSetup(state,selectedArmy().id);ui.scenarioInspect=false;return openModal('scenario-setup');}
    return openModal('scenario-army-info');
  }
 if(action==='task-picker-tab'||action==='task-picker-traits'){const filter=el.dataset.scope==='faction-directory'?ui.factionDirectories[ui.factionDirectoryKind]:el.dataset.scope==='scenario'?ui.scenarioSetup.filter:(ui.personnel??={});if(action==='task-picker-tab')filter.tab=el.dataset.tab;else filter.traitPage=Math.max(0,Number(el.dataset.page)||0);renderModal();return;}
  if(action==='troop-min'||action==='troop-max'){const input=el.closest('.troop-slider')?.querySelector('input');if(input&&!input.disabled){input.value=action==='troop-min'?input.min:input.max;input.dispatchEvent(new Event('change',{bubbles:true}));}return;}
  if(action==='scenario-unit-choose'||action==='scenario-unit-picker-back'){ui.scenarioSetup.choosingMain=action==='scenario-unit-choose';renderModal();return;}
  if(action==='scenario-unit-disband'){const p=ui.scenarioSetup;if(p.sourceArmy)return;changeScenarioSetup(p,'selected',el.dataset.id,false);if(p.editorId===el.dataset.id)p.editorId=null;renderModal();return;}
  if(action==='scenario-unit-edit'||action==='scenario-unit-list'){const p=ui.scenarioSetup;if(action==='scenario-unit-edit'&&!p.selected.includes(el.dataset.id))return;Object.assign(p,{step:action==='scenario-unit-edit'?'formation':'unit-review',editorId:el.dataset.id||null,choosingMain:false});renderModal();return;}
  if(['kit-open','kit-close','kit-equip'].includes(action))return handleKit(action,el);
  if(action==='scenario-unit-new'){Object.assign(ui.scenarioSetup,{editorId:null,step:'formation',choosingMain:false});renderModal();return;}
  if(action==='scenario-unit-save'){const error=saveScenarioUnit(ui.scenarioSetup);if(error)toast(error,'error');renderModal();return;}
  if(action==='scenario-setup-page'){ui.scenarioSetup.filter.page=Math.max(0,Number(el.dataset.page)||0);renderModal();return;}
  if(action==='scenario-setup-unit-detail'){ui.scenarioInspect=true;ui.personnelReturn=null;ui.inspectUnit=el.dataset.officer||el.dataset.id;return openModal('unit-stats');}
  if(action==='scenario-setup-detail'){ui.scenarioInspect=true;ui.personnelReturn=null;ui.inspectUnit=el.dataset.officer||el.dataset.id;return openModal('unit-officer');}
  if(action==='scenario-setup-cancel'){ui.scenarioSetup=null;ui.scenarioInspect=false;ui.modal=null;finishModalClose();return;}
  if(action==='scenario-setup-move'){const p=ui.scenarioSetup,ids=p.armySelected??p.selected,i=ids.indexOf(el.dataset.id),j=i+Number(el.dataset.offset);if(i>=0&&j>=0&&j<ids.length)[ids[i],ids[j]]=[ids[j],ids[i]];renderModal();return;}
  if(['scenario-setup-next','scenario-setup-back','scenario-setup-step'].includes(action)){
    const p=ui.scenarioSetup,steps=scenarioSetupSteps(p),index=steps.indexOf(p.step),error=scenarioSetupError(p);
    if(action==='scenario-setup-next'&&error)return toast(error,'error');
    const target=action==='scenario-setup-step'?steps.indexOf(el.dataset.step):index+(action==='scenario-setup-next'?1:-1);
    if(target>=0&&target<steps.length&&(action!=='scenario-setup-step'||target<index)){p.step=steps[target];setCombatPage('combat-本军',p.step==='commanders'?'appointments':'units');}renderModal();return;
  }
  if(action==='scenario-setup-confirm'){
    const p=ui.scenarioSetup,error=scenarioSetupError(p);if(error)return toast(error,'error');
    try{if(p.sourceArmy){state=applyBattleSetup(state,p);save();}else{ui.customBattle=scenarioSetupDraft(p);saveCustomDraft();}ui.scenarioSetup=null;ui.modal=null;if(p.sourceArmy)render();else{renderCustomDraft();renderModal();}}catch(e){toast(e.message,'error');}return;
  }
 if(action==='unit-workbench-preview'){const p=ui.modal==='scenario-setup'?ui.scenarioSetup:ui.officerPick;if(p){p.workbench={id:el.dataset.id,tab:el.dataset.tab||p.workbench?.tab||'unit'};renderModal();}return;}
  if(state.campaign&&handleCampaignAction(action,el))return;
  if(state.campaign&&action==='relationship-reset'&&activeBattles(state).length)return toast('交战期间人物关系锁定');

  if(action==='rematch-scenario')return launchScenario(state.testScenario.customBattle,{lessonId:state.testScenario.lessonId,seed:crypto.getRandomValues(new Uint32Array(1))[0],treasureDesigns:state.treasureDesigns||null});
  if(action==='begin-lesson'){
    if(!campaignLesson(el.dataset.lesson))return;
    return launchScenario(historicalBattleDraft(el.dataset.lesson),{lessonId:el.dataset.lesson});
  }
  if(action==='lesson-hints'){ui.lessonHintsOpen=!ui.lessonHintsOpen;updateBattle();return;}
  if(action==='dismiss-scout-lesson'&&scoutLessonStage(state)){
    delete state.campaign.openingScoutLesson;save();render();return;
  }
  if(action==='opening-scout-report'&&scoutLessonStage(state)==='report'){openModal('opening-scout-report');return;}
  if(action==='historical-template'){
    const title=el.closest('.historical-map-card')?.querySelector('h3')?.textContent||'历史战役';
    ui.customBattle=historicalBattleDraft(el.dataset.history);refreshCustomDraft();
    const muster=document.querySelector('.custom-battle'),heading=muster?.querySelector('h2');
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    if(muster){
      muster.classList.add('is-template-loaded');
      muster.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
      setTimeout(()=>muster.classList.remove('is-template-loaded'),1600);
    }
    toast('已载入'+title);return;
  }
  if(action==='launch-custom'){try{validateCustomBattle(ui.customBattle);openModal('scenario-review');}catch(e){toast(e.message,'error');}return;}
  if(action==='scenario-launch-confirm')return launchScenario(ui.customBattle);
  if(action==='custom-setup'){showLobby('custom');return;}
  if(action==='custom-reinforcement-add'){
    const used=new Set(customParticipants(ui.customBattle).map(u=>u.id)),officer=Object.values(OFFICER_BY_ID).find(u=>!used.has(u.id));if(!officer)return toast('暂无未参战武将');
    ui.customBattle.reinforcements??=[];ui.customBattle.reinforcements.push({side:1,name:'援军'+(ui.customBattle.reinforcements.length+1),tick:Math.min(battleSteps(2),Math.max(0,(ui.customBattle.limit??480)-1)),team:[{id:officer.id,type:highestAptitudeTroop(officer,battleTroopTypes(ui.customBattle.terrain)),troops:Math.min(3000,troopCapacity({...officer,level:5})),level:5}],roles:{leader:officer.id,advisor:officer.id,}});refreshCustomDraft();return;
  }
  if(action==='custom-reinforcement-remove'){removeCustomReinforcement(ui.customBattle,Number(el.dataset.index));refreshCustomDraft();return;}
  if(action==='custom-event-add'){ui.customBattle.events??=[];if(ui.customBattle.events.length<32)ui.customBattle.events.push({kind:'supply-cut',side:1,tick:Math.min(48,(ui.customBattle.limit??480)-1),duration:BATTLE_EVENTS['supply-cut'].duration});refreshCustomDraft();return;}
  if(action==='custom-event-remove'){ui.customBattle.events.splice(Number(el.dataset.index),1);refreshCustomDraft();return;}
  if(action==='battle-formation'){
   const b=state.battle,armyId=el.dataset.armyId;
   const error=chooseBattleFormation(b,armyId,el.dataset.formation);
   if(error)return toast(error,'error');
   ui.formationArmy=armyId;ui.formationBattle=b.id;
   save();updateBattle();return;
  }
  if(action==='battle-appointments-confirm'){
   const armyId=el.dataset.armyId,roles=ui.battleAppointmentDraft?.[armyId]||Object.fromEntries(['leader','advisor'].map(role=>[role,state.battle.sides[0].commanders.find(c=>c.armyId===armyId&&c.role===role)?.id??null]));
   const error=state.campaign?appointEncounterRoles(state,armyId,roles):appointBattleRoles(state.battle,armyId,roles);if(error)return toast(error,'error');delete ui.battleAppointmentDraft?.[armyId];save();updateBattle();return;
  }
  if(action==='postbattle-appointments-confirm'){
   const armyId=el.dataset.armyId,a=state.armies.find(a=>a.id===armyId),error=confirmPostbattleAppointments(state,armyId,ui.postbattleAppointmentDraft?.[armyId]||{leader:a.leader,advisor:a.advisor});
   if(error)return toast(error,'error');delete ui.postbattleAppointmentDraft?.[armyId];ui.modal=null;save();render();return;
  }
  if(action==='battle-reinforcement-council'){const error=openReinforcementCouncil(state.battle);if(error)return toast(error,'error');ui.paused=true;ui.councilOpen=true;ui.modal=null;save();render();return;}
  if(action==='battle-reinforcement-continue'){const error=confirmReinforcementCouncil(state.battle);if(error)return toast(error,'error');ui.modal=null;ui.paused=false;ui.lastTime=performance.now();save();render();return;}
  if(action==='custom-wave-add'){ui.customBattle.waves??=[];if(ui.customBattle.waves.length<4)ui.customBattle.waves.push({count:1,tick:(ui.customBattle.waves.at(-1)?.tick??0)+25});refreshCustomDraft();return;}
  if(action==='custom-wave-remove'){ui.customBattle.waves.splice(Number(el.dataset.index),1);refreshCustomDraft();return;}
  if(action==='custom-edit'){ui.customBattle=structuredClone(state.testScenario.customBattle);ui.customBattle.seed=state.testScenario.seed;saveCustomDraft();showLobby('custom');return;}
  if(action==='custom-swap'){try{ui.customBattle=swapCustomBattle(ui.customBattle);refreshCustomDraft();}catch(e){toast(e.message,'error');}return;}
  if(action==='lobby')return showLobby();
  if(action==='exit-game'){
    ui.paused=true;
    if(!await save())return;
    try{if(!await exitApplication())toast('请关闭当前游戏标签页');}
    catch{toast('退出失败，请重试','error');}
    return;
  }
  if(action==='campaign-lobby')return showLobby('custom');
  if(action==='strategy'){ui.nationalDraft??={step:'scenario'};return showLobby('national');}
  if(action==='scenario-editor'){ui.scenarioEditorReturn=ui.lobbyPage||'modes';return showLobby('scenario-editor');}
  if(action==='select-national-scenario'){if(!nationalScenario(el.dataset.scenario))return;const old=ui.nationalDraft,same=old?.scenarioId===el.dataset.scenario;ui.nationalDraft={step:'faction',scenarioId:el.dataset.scenario,faction:same?old.faction:null,allAI:!!old?.allAI,strategies:same?old.strategies:null};render();window.scrollTo(0,0);return;}
  if(action==='national-strategies'){
    ui.strategyChoices=nationalStrategies(ui.nationalDraft);
    openModal('national-strategies');return;
  }
  if(action==='strategy-distribute'&&ui.modal==='national-strategies'){
    ui.strategyChoices=nationalStrategies({...ui.nationalDraft,strategies:ui.strategyChoices},el.dataset.mode);
    renderModal();return;
  }
  if(action==='strategy-confirm'&&ui.modal==='national-strategies'){
    ui.nationalDraft.strategies={...ui.nationalDraft.strategies,...ui.strategyChoices};
    closeModal();return;
  }
  if(action==='national-detail'){
    const tab=el.dataset.tab;
    if(ui.modal==='national-detail'){
      if(tab!==ui.nationalDetail.tab){Object.assign(ui.nationalDetail,{tab,query:'',sort:null,direction:'desc'});renderModal();}
    }else{
      ui.nationalDetail=nationalDetail(ui.nationalDraft,tab);
      if(ui.nationalDetail)openModal('national-detail');
    }
    return;
  }
  if(action==='national-control'){
    const scroll=$('.ruler-strip')?.scrollLeft||0;
    ui.nationalDraft.allAI=!ui.nationalDraft.allAI;render();
    $('.ruler-strip').scrollLeft=scroll;
    $('[data-action="national-control"]').focus({preventScroll:true});return;
  }
  if(action==='national-back'){ui.nationalDraft.step='scenario';render();window.scrollTo(0,0);return;}
  if(action==='select-national-faction'){
    if(!nationalScenario(ui.nationalDraft?.scenarioId)?.factions.includes(el.dataset.faction))return;
    const city=el.querySelector('[data-selection-city]')?.dataset.selectionCity,scroll=$('.ruler-strip').scrollLeft;
    ui.nationalDraft.faction=el.dataset.faction;render();
    const strip=$('.ruler-strip'),ruler=strip.querySelector('[aria-pressed="true"]');
    strip.scrollLeft=scroll;
    const bounds=strip.getBoundingClientRect(),choice=ruler.getBoundingClientRect();
    strip.scrollLeft+=Math.min(0,choice.left-bounds.left)+Math.max(0,choice.right-bounds.right);
    const target=city?document.querySelector(`[data-selection-city="${CSS.escape(city)}"]`)?.closest('[role="button"]'):ruler;
    target?.focus({preventScroll:true});return;
  }
  if(action==='continue-national')return continueAutomaticGame(el,SAVE_KEY);
  if(action==='launch-national'){
    const draft=ui.nationalDraft;
    if(draft?.step!=='faction'||!nationalScenario(draft.scenarioId)?.factions.includes(draft.faction))return;
    state=newGame(draft.scenarioId,draft.faction,{allAI:!!draft.allAI});
    if(draft.strategies)setFactionStrategies(state,nationalStrategies(draft));
    if(draft.scoutLesson&&offersScoutLesson(draft.scenarioId,draft.faction,draft.allAI))state.campaign.openingScoutLesson=true;
    ui.strategyTab='city';restoreUI(draft.allAI||state.campaign.openingScoutLesson?null:'strategy');save();return;
  }
  if(action==='continue-history')return continueAutomaticGame(el,HISTORY_SAVE_KEY);
  if(action==='inspect-building'){const b=state.battle,g=[...(b?.siege?.gate?[b.siege.gate]:[]),...(b?.buildings||[])].find(a=>a.id===el.dataset.building);if(g){ui.battleBuilding=g.id;openModal(g.type==='gate'?'gate':'battle-building');}return;}
  if (action === 'inspect-gate') {
    openModal('gate');
    return;
  }
  if(action==='relationship-reset'){
    const partner=$('#relationship-partner').value,source=relationshipInfo(ui.catalogInspect,partner);
    const error=setRelationshipType(state,ui.catalogInspect,partner,source.type,source.base);
    if(error)return toast(error,'error');
    ui.relationshipPartner=partner;save(true,{confirmation:'已恢复初始关系'});renderModal();return;
  }
  if(action==='catalog-detail'){ui.catalogInspect=el.dataset.id;return openModal('catalog-detail');}
  if(action==='catalog-page'){ui.catalogPage=Math.max(0,Number(el.dataset.page)||0);renderModal();return;}
  if(action==='owned-officers')return openModal('owned-officers');
  if(action==='scenario-replay'&&state.testScenario?.replay&&state.report){ui.replayIndex=0;ui.replayPlaying=false;ui.paused=true;openModal('campaign-replay');return;}
  if(action.startsWith('replay-')){const r=currentReplayRecord();if(!r?.settled||ui.modal!=='campaign-replay')return true;const last=replayFrames(r).length-1;if(action==='replay-toggle')ui.replayPlaying=!ui.replayPlaying;else{ui.replayPlaying=false;ui.replayIndex=action==='replay-reset'?0:Math.max(0,Math.min(last,(ui.replayIndex||0)+(action==='replay-next'?1:-1)));}ui.replayTime=performance.now();updateCampaignReplay();return true;}
  if(action==='scenario-journal'&&state.report?.logs){ui.reportLogFilter='all';openModal('scenario-journal');return;}
  if(action==='scenario-journal-filter'&&ui.modal==='scenario-journal'&&Object.hasOwn(BATTLE_LOG_KINDS,el.dataset.kind)){ui.reportLogFilter=el.dataset.kind;renderModal();return;}
  if (action === 'retry-scenario') return launchScenario(state.testScenario.customBattle,{treasureDesigns:state.treasureDesigns||null,openingDeployment:state.testScenario.openingDeployment,lessonId:state.testScenario.lessonId});
  if (action === 'step-scenario') {
    if (!state.testScenario || !state.battle || isDeploying(state.battle)) return;
    ui.paused = true;
    for (let i=0; i<Number(el.dataset.steps) && !state.battle.result; i++) stepPlayedBattle();
    if (state.battle.result) { settlePlayedBattle(); ui.modal='report'; render(); } else updateBattle();
    save(); return;
  }
  if(action==='journal-tab'){ui.journalTab=el.dataset.tab;renderModal();}
  else if(action==='journal-reports'&&state.campaign&&ui.modal==='journal')openModal('journal-reports');
  else if(action==='battle-log-filter'&&ui.battlePanel==='events'&&Object.hasOwn(BATTLE_LOG_KINDS,el.dataset.kind)){
    ui.battleLogFilter=el.dataset.kind;
    updateBattleJournal($('#arena-panel'),state.battle,ui.battleLogFilter);
  }
  else if(action==='battle-bonds-toggle'){ui.bondDockOpen=ui.bondDockOpen===false;updateBattle();}
  else if(action==='battle-bond-side'){ui.bondSide=ui.bondSide===1?0:1;updateBattle();}
  else if(action==='battle-help'){ui.battleHelpTopic='basics';openModal('battle-help');}
  else if(action==='battle-help-topic'){ui.battleHelpTopic=el.dataset.topic;renderModal();}
  else if(action==='battle-help-tour'){closeModal();pageGuides.open(pageGuideId(ui,state));}
  else if(action==='battle-panel') { ui.battlePanel=ui.battlePanel===el.dataset.panel?null:el.dataset.panel; if(ui.battlePanel==='events') ui.paused=true; updateBattle(); }
  else if(action==='close-battle-panel') { ui.battlePanel=null; updateBattle(); }
  else if(action==='choose-stratagem') {ui.stratagemPaused=ui.paused;ui.battlePanel=null;openModal('stratagem-picker');}
  else if(action==='unit-stats'){ui.inspectUnit=el.dataset.inspect||ui.inspectUnit;openModal('unit-stats');}
  else if(action==='battle-inspection-resume'){if(!canContinueInspection(inspectionBattle())||ui.modal!=='unit-stats')return;ui.modal=null;ui.paused=false;ui.battlePanel=null;ui.lastTime=performance.now();renderModal();updateBattle();save();}
  else if(action==='support-preview-skill'){ui.supportPreviewUnit=el.dataset.supportUnit;ui.supportPreviewSkill=el.dataset.skill;updateDeploymentSupport();}
  else if(action==='deployment-select'){const u=state.battle?.sides[0].units.find(u=>u.id===el.dataset.inspect&&['active','reserve'].includes(u.status));if(!isDeploying(state.battle)||!u)return;ui.reserveEntrySelection=false;closeModal();ui.councilOpen=false;ui.deploymentBattleId=state.battle.id;ui.deploymentDraft=null;ui.deploymentSelection=u.id;updateBattle();}
  else if(action==='reserve-entry-select'){const b=state.battle,u=b?.sides[0].units.find(u=>u.id===el.dataset.inspect&&u.status==='reserve');if(!isBattleCouncil(b)||!u)return;closeModal();ui.councilOpen=false;ui.deploymentSelection=u.id;ui.deploymentBattleId=b.id;ui.deploymentDraft=null;ui.reserveEntrySelection=true;updateBattle();}
  else if(action==='reserve-entry-clear'){closeModal();ui.councilOpen=false;ui.reserveEntrySelection=true;draftReserveEntry(el.dataset.inspect,null,null);}
  else if(action==='deployment-cancel'){ui.deploymentSelection=null;ui.deploymentDraft=null;ui.reserveEntrySelection=false;updateBattle();}
  else if(action==='deployment-confirm'){
   commitDeploymentDraft();
  }
  else if(action==='unit-officer')openOfficerInspection(el.dataset.inspect||ui.inspectUnit);
  else if(action==='tactic-detail'){ui.inspectionReturn=ui.modal;ui.inspectUnit=el.dataset.inspect;ui.inspectSkill=el.dataset.skill;openModal('tactic-detail');}
  else if(action==='inspection-back'){if(ui.inspectionReturn)openModal(ui.inspectionReturn);else closeModal();}
  else if(action==='loadout')openModal('loadout');


  else if (['army', 'officers', 'journal', 'settings', 'merge'].includes(action)) openModal(action);
  else if (action === 'close') closeModal();
  else if (action === 'recruit') { const error = state.campaign?recruitCampaign(state,selectedArmy()?.id):recruit(state, selectedArmy()?.id); toast(error || '兵员已补充，粮草已拨付',error?'error':'confirm'); save(); render(); }
  else if (action === 'start-battle') { const error = startBattle(state); if (error) toast(error,'error'); else { ui.modal = null; ui.paused = true; ui.deploymentSelection = null; save(); render(); window.scrollTo(0, 0); } }
  else if(action==='retreat-batch-apply'){const value=$('[data-retreat-batch]').value,ids=ui.retreatBattleId===state.battle?.id?ui.retreatSelected:[];const error=configureCouncilRetreat(state.battle,ids,value===''?null:Number(value));if(error)toast(error,'error');else{syncCouncilDraft();save();}updateBattle();}
  else if (action === 'pause' || action === 'tactical-pause') { if(battlePortrait.matches)return; if(ui.deploymentSelection){toast('请先确认或取消站位调整');return;} if(ui.areaDraft){toast('请先确认或取消军略选区');return;} if(isReinforcementCouncil(state.battle)){confirmReinforcementCouncil(state.battle);ui.deploymentSelection=null;ui.paused=false;} else if (isDeploying(state.battle)) { const error=lockDeployment(state.battle);if(error){toast(error,'error');return;} pageGuides.opening.deployed(); if(state.testScenario){state.testScenario.openingDeployment=captureScenarioDeployment(state.battle);recordScenarioFrame(state);}ui.deploymentSelection = null; ui.paused = false; } else ui.paused = !ui.paused; if(!ui.paused) ui.battlePanel=null; ui.lastTime = performance.now(); updateBattle(); save(); }
  else if(action==='show-council'){ui.councilOpen=!ui.councilOpen;updateBattle();}
  else if(action==='council-order'){const error=changeBattleCouncil(state.battle,{id:el.dataset.id,offset:Number(el.dataset.offset)});if(error)toast(error,'error');else{audio.play('confirm');ui.deploymentSelection=null;syncCouncilDraft();save();}updateBattle();}
  else if (action === 'reset-deployment') {ui.deploymentDraft=null; const error = resetDeployment(state.battle); if (error) toast(error,'error'); else { ui.deploymentSelection = null; updateBattle(); save(); } }
  else if (action === 'speed') { ui.speed = ui.speed === 4 ? .5 : ui.speed * 2; updateBattle(); }
  else if (action === 'effects-mode') { ui.effectMode = ui.effectMode === 'clear' ? 'full' : 'clear'; try { localStorage.setItem('sango-effects-mode',ui.effectMode); } catch {} updateBattle(); }
  else if (action === 'save'||action === 'load') openArchives();
  else if(action==='archive-create'){
    if(ui.mode==='lobby')return;
    ui.archiveName=$('#archive-name')?.value||'';
    ui.archiveBusy=true;
    try{const key=await writeArchive(saveStorage,{name:ui.archiveName,data:state.campaign?serializeCampaign(state):JSON.stringify(state)},validateSave,archiveReadOptions);rememberMapView(key);await refreshArchives();toast('手动存档已保存','confirm');}
    catch(error){toast(error.name==='QuotaExceededError'?'浏览器空间不足，请导出或删除不需要的手动存档':`保存失败：${error.message}`,'error');}
    finally{ui.archiveBusy=false;}
  }
  else if(action==='archive-export'||action==='archive-backup'){
    const backup=action==='archive-backup';
    const row=ui.archiveEntries?.find(entry=>entry.key===el.dataset.key&&!!entry.error===backup);
    if(!row)return;
    const request=++ui.archiveRequest;
    const current=()=>request===ui.archiveRequest&&ui.modal==='archives'&&el.isConnected;
    el.disabled=true;
    try{
      const raw=await readArchiveBytes(saveStorage,row.key,row.version);
      if(!current())return;
      const manual=row.key.startsWith(ARCHIVE_PREFIX);
      if(!backup&&!row.version)await archiveReader.inspect(raw,manual,false);
      if(!current())return;
      const bytes=!backup&&manual?JSON.parse(raw).data:raw;
      if(await exportSaveFile('君临-'+row.name+(backup?'-原件':'')+'.json',bytes,{backup})!==false&&current())toast(backup?'存档原件已导出':'存档已导出','confirm');
    }catch(error){if(current()){toast(error.message,'error');await refreshArchives();}}
    finally{if(el.isConnected)el.disabled=false;}
  }
  else if(action==='archive-load'){
    const request=++ui.archiveRequest;
    const current=()=>request===ui.archiveRequest&&ui.modal==='archives'&&!ui.archiveBusy&&el.isConnected;
    const previous=$('.archive-buttons [aria-busy="true"]');
    if(previous){previous.removeAttribute('aria-busy');previous.disabled=false;previous.textContent='读取';}
    el.disabled=true;el.setAttribute('aria-busy','true');el.textContent='读取中…';
    try{
      const row=ui.archiveEntries?.find(entry=>entry.key===el.dataset.key);
      if(!row||row.error)return;
      const snapshot=await readArchiveSnapshot(saveStorage,row.key,validateSave,{...archiveReadOptions,expectedVersion:row.version});
      if(!current())return;
      state=row.automatic?restoreAutomaticSave(snapshot.raw,snapshot.state):snapshot.state;
      restoreUI(null,row.key);if(row.automatic||await save())toast('已读取所选存档，游戏已暂停','confirm');
    }catch(error){if(current()){toast(`读取失败：${error.message}`,'error');await refreshArchives(request);}}
    finally{if(current()){
      el.removeAttribute('aria-busy');el.disabled=!!ui.archiveEntries?.find(row=>row.key===el.dataset.key)?.error;el.textContent='读取';
    }}
  }
  else if(action==='archive-overwrite'||action==='archive-delete'){
    if(action==='archive-overwrite'&&ui.mode==='lobby')return;
    try{const entry=ui.archiveEntries?.find(x=>x.key===el.dataset.key&&!x.automatic);if(!entry)return;ui.archiveName=$('#archive-name')?.value||ui.archiveName;ui.archiveConfirm={key:entry.key,name:entry.name,expectedVersion:entry.version,kind:action==='archive-delete'?'delete':'overwrite'};openModal('archive-confirm');}
    catch(error){toast(`无法选择存档：${error.message}`,'error');}
  }
  else if(action==='archive-cancel'){ui.archiveConfirm=null;openModal('archives');}
  else if(action==='archive-confirm'){
    const q=ui.archiveConfirm;if(!q)return;
    ui.archiveBusy=true;
    try{if(q.kind==='delete'){await deleteArchive(saveStorage,q.key,{expectedVersion:q.expectedVersion});try{guideStorage?.removeItem('sango-map-view:'+q.key);}catch{}}else{if(ui.mode==='lobby')return;await writeArchive(saveStorage,{key:q.key,name:q.name,expectedVersion:q.expectedVersion,data:state.campaign?serializeCampaign(state):JSON.stringify(state)},validateSave,archiveReadOptions);rememberMapView(q.key);}ui.archiveConfirm=null;await refreshArchives();openModal('archives');toast(q.kind==='delete'?'手动存档已删除':'手动存档已更新','confirm');}
    catch(error){ui.archiveConfirm=null;await refreshArchives();openModal('archives');toast(error.name==='QuotaExceededError'?'浏览器空间不足，原存档已保留':`操作失败：${error.message}`,'error');}
    finally{ui.archiveBusy=false;}
  }
  else if (action === 'export') {
    if(ui.mode==='lobby')return openArchives(true);
    const name=state.testScenario?`君临-战役-${state.testScenario.id}.json`:`君临-第${state.turn}旬.json`;
    exportSaveFile(name,state.campaign?serializeCampaign(state):JSON.stringify(state,null,2)).then(result=>{if(result!==false)toast('存档已导出','confirm');}).catch(error=>toast('未能导出存档：'+error.message,'error'));
  }
  else if (action === 'import') $('#import-file').click();
  else if (action === 'reset-confirm') openModal('reset');
  else if (action === 'reset') { closeModal();showLobby('national'); }
  else if (action === 'close-report') closeReport();
  else if (action === 'split') { ui.selectedSplit.clear(); openModal('split'); }
  else if (action === 'confirm-split') { const error = state.campaign?splitCampaignArmy(state,selectedArmy().id,[...ui.selectedSplit]):splitArmy(state, selectedArmy().id, [...ui.selectedSplit]); if (error) toast(error,'error'); else { save(); openModal('army'); toast('新军团已组建'); } }
}
function resetBattlePage(){
  Object.assign(ui,{
    deploymentBattleId:null,deploymentDraft:null,deploymentSelection:null,reserveEntrySelection:false,
    councilOpen:false,
    battleAppointmentDraft:{},battlePanel:null,areaDraft:null
  });
}
// Keep local presentation preferences separate from exported game data.
function viewIdentity(){
 const {scenarioId,playerFaction,day}=state.campaign;
 return JSON.stringify([scenarioId,playerFaction,day,state.seed]);
}
function rememberMapView(key){
 if(!state.campaign||ui.mode!=='map'||!ui.strategicMapView)return;
 const {city,strategicMapView:view,foldedHarvest}=ui;
 try{guideStorage?.setItem('sango-map-view:'+key,JSON.stringify({game:viewIdentity(),city,view,foldedHarvest}));}catch{}
}
function restoreMapView(key){
 if(!state.campaign||!key)return;
 try{
  const saved=JSON.parse(guideStorage?.getItem('sango-map-view:'+key)||'null');
  if(saved?.game!==viewIdentity()||!['x','y','width','height'].every(k=>Number.isFinite(saved.view?.[k])))return;
  const city=mapNode(state,saved.city)?.id??playerHome(state);
  Object.assign(ui,{city,strategyTab:'city',mapFocusKey:'place:'+city,mapCameraManual:true,strategicMapView:saved.view,foldedHarvest:saved.foldedHarvest});
 }catch{}
}
function restoreUI(opening=null,viewKey=null) {
  pageGuides.opening.enter(opening);
  activateOfficerLibrary(state.officerLibrary);
  restoreCustomScenario(state.campaign);
  restoreHouses(state.campaign);
  rememberLessonVictory(guideStorage,state.testScenario?.lessonId,state.report);
  ui.lessonHintsOpen=false;
  resetCampaignPage(ui);
  resetBattlePage();
  const faction=playerFaction(state);
  const ownArmies=state.armies.filter(a=>a.faction===faction);
  const leader=FACTIONS[faction]?.leaderSourceId;
  ui.army=(ownArmies.find(a=>a.units.some(u=>OFFICER_BY_ID[u.id]?.sourceId===leader))||ownArmies[0])?.id;
  ui.city=selectedArmy()?.location||playerHome(state);
  ui.mode='map';
  restoreMapView(viewKey);
  ui.paused=true;
  ui.modal=state.report?'report':state.pending?'encounter':null;
  history.replaceState(null,'',location.pathname+location.search+(practice?'':state.testScenario?'#historical-battle':'#strategy'));
  render();
  window.scrollTo(0,0);
}
document.addEventListener('contextmenu',event=>{
  const unit=event.target.closest('[data-unit]');
  if(!unit||!state.battle)return;
  event.preventDefault();ui.inspectUnit=unit.dataset.unit;openModal('unit-stats');
});
document.addEventListener('keydown',event=>{
  if(event.key!=='ContextMenu'&&!(event.shiftKey&&event.key==='F10'))return;
  const unit=event.target.closest('[data-unit]');if(!unit||!state.battle)return;
  event.preventDefault();ui.inspectUnit=unit.dataset.unit;openModal('unit-stats');
});
// One completion path for both immediate commands and confirmed area casts.
function castManualCommand(key,point=null){
 const b=state.battle;ui.paused=true;
 const targets=stratagemTargetIds(b,key,point);
 const error=issueCommand(b,key,point);
 if(error){toast(error,'error');return;}
 recordScenarioFrame(state);
 if(practice)practice.cast=key;
 const actual=stratagemTargetIds(b,key,point,{cast:true,fallback:targets});
 ui.commandTargets={battleId:b.id,serial:b.commandSerial,ids:actual,until:b.tick+4};
 ui.areaDraft=null;ui.battlePanel=null;ui.modal=null;renderModal();
 // The tutorial pauses automatically until the prompted cast succeeds.
 ui.paused=(!practice&&ui.stratagemPaused)||battlePortrait.matches||isBattleCouncil(b)||!!b.result;
 ui.lastTime=performance.now();
 if(key==='retreat')toast('军令已传达','confirm');
 else if(ui.effectMode==='clear'||battleFx?.reduced)toast('军略已施放','confirm');
 else $('#toast').classList.remove('show');
 save();updateBattle();
}

document.addEventListener('click', event => {
  if(ui.mapObject&&!event.target.closest('.map-object-menu,[data-city],[data-junction],[data-campaign-army],[data-action="map-quick-select"]')){ui.mapObject=null;ui.mapSupplyArmy=null;document.querySelector('.map-object-menu')?.remove();document.querySelector('.army-supply-route')?.remove();forgetMarkup($('#app'));}
  if(ui.areaDraft){
    const action=event.target.closest('[data-area-action]');
    if(action){
      if(action.disabled)return;
      if(action.dataset.areaAction==='cancel')ui.areaDraft=null;
      else if(action.dataset.areaAction==='rotate'){ui.areaDraft.rotation=ui.areaDraft.rotation===90?0:90;if(ui.areaDraft.point)ui.areaDraft.point.rotation=ui.areaDraft.rotation;}
      else {castManualCommand(ui.areaDraft.key,ui.areaDraft.point);return;}
      updateBattle();return;
    }
    const board=event.target.closest('#battle-board');
    if(board){ui.areaDraft.point={...nearestAreaCell(event.clientX,event.clientY,board.getBoundingClientRect()),rotation:ui.areaDraft.rotation};updateBattle();return;}
  }
  const sortField=event.target.closest('[data-field-sort]');
  if(sortField){
    event.preventDefault();
    const key=sortField.dataset.sortKey,direction=sortField.dataset.sortCurrent==='asc'?'desc':'asc',scope=sortField.dataset.fieldSort;
    if(scope==='assignment'){const pick=ui.modal==='treasures'?ui.treasurePick:ui.assignmentPick;pick.sort=key;pick.order=direction;}
    else if(scope==='national'){ui.nationalDetail.sort=key;ui.nationalDetail.direction=direction;}
    else if(scope==='catalog'){ui.catalogSort=key;ui.catalogDirection=direction;ui.catalogPage=0;}
    else {const target=scope==='faction-directory'?ui.factionDirectories[ui.factionDirectoryKind]:scope==='scenario'?ui.scenarioSetup.filter:scope==='info'?(ui.infoView??={}):scope==='army'?(ui.armySort??={}):scope==='owned'?(ui.ownedSort??={}):scope==='snapshot'?(ui.snapshotSort??={}):(ui.personnel??={});target.sort=key;target.direction=direction;if(scope==='scenario')target.page=0;}
    renderModal();
    const panel=scope==='info'&&ui.infoView?.id?detailPanels.panelRoot:document;
    panel.querySelector(`[data-field-sort="${scope}"][data-sort-key="${key}"]`)?.focus({preventScroll:true});
    return;
  }
  if(activeScoutDraft()&&event.target.closest('[data-command-city]')){
   pickScoutPoint(activeScoutDraft(),event.target.closest('[data-command-city]').dataset.commandCity);return;
  }
  if(ui.modal==='map-target'&&event.target.closest('[data-command-city]')){const id=event.target.closest('[data-command-city]').dataset.commandCity;if(!mapTargetCandidates(state,ui.targetPick.kind,mapTargetContext()).some(n=>n.id===id)){toast('此处不能作为当前目标');return;}ui.targetPick.selected=id;renderModal();return;}
  const junction=event.target.closest('[data-junction]');
  if(junction){openMapObjectCard('node',junction.dataset.junction,junction,event);return;}
  const target=event.target.closest('[data-command-city]');
  if(target&&ui.modal==='campaign-picker'){const p=ui.officerPick;if(p.step!=='target')return;const id=target.dataset.commandCity,c=mapNode(state,id);if(p.task==='transfer'&&(id===p.city||c.owner!==playerFaction(state))){toast('请选择其它可调入的据点');return;}if(['march','expedition'].includes(p.task)){const error=selectCommandPoint(state,p,id);if(error)toast(error,'error');}else {p.destination=id;if(p.relay===id)p.relay=null;}renderModal();return;}
  const transport=event.target.closest('[data-transport-officer]');
  if(transport&&state.campaign){openMapInspection('journey',transport.dataset.transportOfficer);return;}
  const legion=event.target.closest('[data-campaign-army]');
  if(legion&&state.campaign){openMapObjectCard('army',legion.dataset.campaignArmy,legion,event);return;}
  const action = event.target.closest('[data-action]');
  if (action) { event.preventDefault(); if (!action.disabled) act(action.dataset.action, action); return; }
  const city = event.target.closest('[data-city]');
  if (city&&state.campaign) {openCityCommands(city.dataset.city,city,event);return;}
  const command = event.target.closest('[data-command]');
  if (command && !command.disabled && state.battle) {
    if(ui.modal!=='stratagem-picker')ui.stratagemPaused=ui.paused;
    ui.paused=true;ui.commandTargets=null;
    if(isAreaStratagem(STRATAGEMS[command.dataset.command])){
      ui.areaDraft={key:command.dataset.command,sourceId:battleStratagemSource(state.battle,command.dataset.command)?.id,battleId:state.battle.id,point:null,rotation:0};ui.paused=true;ui.battlePanel=null;ui.modal=null;renderModal();updateBattle();return;
    }
    ui.areaDraft=null;
    castManualCommand(command.dataset.command);return;
  }
  const unit = event.target.closest('[data-unit]');
  if(unit&&state.battle&&isObjectDetail(ui)){ui.inspectUnit=unit.dataset.unit;openModal('unit-stats');return;}
  if (unit && isDeploying(state.battle)) {
    const target=activeUnits(state.battle,0).find(u=>u.id===unit.dataset.unit);
    if(ui.deploymentSelection&&target&&target.id!==ui.deploymentSelection){draftBattlePlacement(ui.deploymentSelection,target.x,target.y);return;}
    ui.deploymentSelection=null;ui.inspectUnit=unit.dataset.unit;openModal('unit-stats');return;
  }
  const cell = event.target.closest('[data-deploy-x]');
  if (cell && isDeploying(state.battle)) { placeSelected(cell); return; }
  if(unit&&state.battle){ui.inspectUnit=unit.dataset.unit;openModal('unit-stats');return;}
  const merge = event.target.closest('[data-merge]');
  if (merge) { const error = state.campaign?mergeCampaignArmies(state,selectedArmy().id,merge.dataset.merge):mergeArmies(state, selectedArmy().id, merge.dataset.merge); if (error) toast(error,'error'); else { save(); openModal('army'); toast('军团已合并'); } }
});
function placeSelected(cell) {
  if (!ui.deploymentSelection) return toast('请拖动我军部队，或在详情中选择“调整站位”');
  draftBattlePlacement(ui.deploymentSelection,Number(cell.dataset.deployX),Number(cell.dataset.deployY));
}
function commitDeploymentDraft(){
 const p=ui.deploymentDraft,b=state.battle;if(!p||p.battleId!==b?.id||p.unitId!==ui.deploymentSelection)return false;
 const error=p.kind==='entry'?configureReserveEntry(b,p.unitId,p.x===null?null:{x:p.x,y:p.y}):p.kind==='reserve'?reserveDeploymentUnit(b,p.unitId,p.toId):deployUnit(b,p.unitId,p.x,p.y);
 if(error){toast(error,'error');return false;}
 ui.deploymentDraft=null;ui.deploymentSelection=null;ui.reserveEntrySelection=false;syncCouncilDraft();save();updateBattle();return true;
}
function draftBattlePlacement(id,x,y,immediate=false){
 ui.reserveEntrySelection=false;
 ui.deploymentBattleId=state.battle?.id;
 const draft=previewBattlePlacement(state.battle,id,x,y);ui.deploymentDraft=null;ui.deploymentSelection=id;
 if(draft.error){toast(draft.error,'error');updateBattle();return false;}
 ui.deploymentDraft=draft;if(immediate)return commitDeploymentDraft();updateBattle();return true;
}
function draftReservePlacement(id,toId=null,immediate=false){
 ui.reserveEntrySelection=false;
 ui.deploymentBattleId=state.battle?.id;
 const b=state.battle,error=reserveDeploymentUnit(structuredClone(b),id,toId);ui.deploymentDraft=null;ui.deploymentSelection=id;
 if(error){toast(error,'error');updateBattle();return false;}
 ui.deploymentDraft={kind:'reserve',battleId:b.id,unitId:id,toId};if(immediate)return commitDeploymentDraft();updateBattle();return true;
}

function draftReserveEntry(id,x,y){
 const draft=previewReserveEntry(state.battle,id,x,y);ui.deploymentSelection=id;ui.deploymentDraft=null;ui.reserveEntrySelection=true;
 if(draft.error)toast(draft.error,'error');else ui.deploymentDraft=draft;updateBattle();
}

// A tap handled on pointerup can replace the whole arena. Consume its native
// click before document-level listeners see the button now under the finger.
window.addEventListener('click',suppressDeploymentTouchClick,true);
// Active targeting takes precedence over the ordinary detail buttons on labels.
document.addEventListener('click',event=>{
 const portrait=prioritizeBattleCaption(event),el=portrait?.querySelector('.map-portrait-row')||event.target,board=el.closest('#battle-board'),marker=el.closest('.battle-unit,[data-action="unit-stats"][data-inspect]');
 if(ui.deploymentSelection&&isBattleCouncil(state.battle)&&el.closest('[data-reserve-bench]')&&!marker){
  event.preventDefault();event.stopImmediatePropagation();
  if(!ui.reserveEntrySelection)draftReservePlacement(ui.deploymentSelection);
  return;
 }
 if(!board&&!marker)return;
 if(ui.areaDraft){
  const b=state.battle,u=marker&&b.sides.flatMap(side=>side.units).find(u=>u.id===(marker.dataset.unit||marker.dataset.inspect));
  const point=u?{x:u.x,y:u.y}:board?nearestAreaCell(event.clientX,event.clientY,board.getBoundingClientRect()):null;
  ui.areaDraft.point=point?{...point,rotation:ui.areaDraft.rotation}:null;
  event.preventDefault();event.stopImmediatePropagation();updateBattle();return;
 }
 if(ui.deploymentSelection&&ui.reserveEntrySelection&&isBattleCouncil(state.battle)){
  const cell=el.closest('[data-deploy-x]'),u=marker&&activeUnits(state.battle,0).find(u=>u.id===(marker.dataset.unit||marker.dataset.inspect));
  if(!cell&&!u)return;
  event.preventDefault();event.stopImmediatePropagation();draftReserveEntry(ui.deploymentSelection,cell?Number(cell.dataset.deployX):u.x,cell?Number(cell.dataset.deployY):u.y);return;
 }
 if(ui.deploymentSelection&&isDeploying(state.battle)){
  const cell=el.closest('[data-deploy-x]'),u=marker&&activeUnits(state.battle,0).find(u=>u.id===(marker.dataset.unit||marker.dataset.inspect));
  if(!cell&&!u){const reserve=marker&&state.battle.sides[0].units.find(u=>u.id===marker.dataset.inspect&&u.status==='reserve');if(reserve){event.preventDefault();event.stopImmediatePropagation();draftReservePlacement(ui.deploymentSelection,reserve.id);}return;}
  event.preventDefault();event.stopImmediatePropagation();draftBattlePlacement(ui.deploymentSelection,cell?Number(cell.dataset.deployX):u.x,cell?Number(cell.dataset.deployY):u.y);
  return;
 }
 if(ui.deploymentSelection&&isBattleCouncil(state.battle)&&marker){const u=state.battle.sides[0].units.find(u=>u.id===marker.dataset.inspect&&u.status==='reserve');if(u){event.preventDefault();event.stopImmediatePropagation();draftReservePlacement(ui.deploymentSelection,u.id);}}
 if(portrait&&!ui.deploymentSelection){event.preventDefault();event.stopImmediatePropagation();ui.inspectUnit=portrait.dataset.unit;openModal('unit-stats');}
},true);
function beginDeploymentDrag(id){
 ui.reserveEntrySelection=false;ui.deploymentSelection=id;
 ui.deploymentBattleId=state.battle.id;ui.deploymentDraft=null;
 if(isDeploying(state.battle)){
  $('#battle-board')?.classList.add('deployment-targeting');
  updatePlacementCells(state.battle);
 }
 $('.arena-page')?.classList.add('deployment-selecting');
}
function deploymentDrop(id,el){
 if(!isBattleCouncil(state.battle)||!el)return false;
 const bench=el.closest('[data-reserve-bench]'),row=el.closest('[data-council-unit]');
 if(bench){if(row?.dataset.councilUnit===id)return false;return draftReservePlacement(id,row?.dataset.councilUnit,true);}
 if(!isDeploying(state.battle))return false;
 const cell=el.closest('[data-deploy-x]'),target=el.closest('.battle-unit.side-0,.unit-nameplate.side-0');
 const u=target&&activeUnits(state.battle,0).find(u=>u.id===(target.dataset.unit||target.dataset.inspect));
 if(!cell&&!u||u?.id===id)return false;
 return draftBattlePlacement(id,cell?Number(cell.dataset.deployX):u.x,cell?Number(cell.dataset.deployY):u.y,true);
}

// Mouse, touch and pen share validation and commit a legal drop on release.
let deploymentTouch=null,deploymentTouchClick=null,deploymentTouchButton=null;
function prioritizeBattleCaption(event){
 const board=$('#battle-board');if(!board)return null;
 const hit=document.elementFromPoint(event.clientX,event.clientY);let unit=null,distance=Infinity;
 if(hit?.closest('#battle-board'))for(const candidate of board.querySelectorAll('[data-unit]')){
  const r=candidate.querySelector('.map-portrait-row')?.getBoundingClientRect();if(!r)continue;
  const d=Math.hypot(event.clientX-r.left-r.width/2,event.clientY-r.top-r.height/2);
  if(d<=Math.min(r.width,r.height)/2+2&&d<distance){unit=candidate;distance=d;}
 }
 unit ||= hit?.closest('.unit-map-caption')?.closest('[data-unit]')||null;
 for(const el of board.querySelectorAll('[data-unit]'))el.classList.toggle('caption-priority',el===unit);
 return unit;
}
document.addEventListener('pointermove',prioritizeBattleCaption,{capture:true,passive:true});
function suppressDeploymentTouchClick(event){
 const last=deploymentTouchClick;
 if(!last||performance.now()>last.until)return false;
 if(event.pointerId!==last.pointerId&&('pointerId' in event||!event.detail||Math.hypot(event.clientX-last.x,event.clientY-last.y)>20))return false;
 deploymentTouchClick=null;event.preventDefault();event.stopImmediatePropagation();return true;
}
function endDeploymentTouch(event,cancel=false){
 deploymentTouchButton=null;
 const drag=deploymentTouch;if(!drag)return;
 deploymentTouch=null;cancelAnimationFrame(drag.frame);drag.ghost?.remove();drag.source.classList.remove('touch-drag-source');drag.target?.classList.remove('touch-drop-target');
 if(drag.source.hasPointerCapture(drag.pointerId))drag.source.releasePointerCapture(drag.pointerId);
 if(!drag.started){
  if(!cancel&&drag.source.isConnected&&drag.source.contains(document.elementFromPoint(drag.x,drag.y))){
   deploymentTouchClick={pointerId:drag.pointerId,x:drag.x,y:drag.y,until:performance.now()+700};drag.source.click();
  }
  return;
 }
 deploymentTouchClick={pointerId:drag.pointerId,x:event?.clientX??drag.x,y:event?.clientY??drag.y,until:performance.now()+700};
 if(state.battle?.id!==drag.battleId||!isBattleCouncil(state.battle)){updateBattle();return;}
 const target=!cancel&&document.elementFromPoint(drag.x,drag.y);
 if(target&&deploymentDrop(drag.id,target)){
  if(drag.panelHidden){ui.councilOpen=false;updateBattle();}
 }else{Object.assign(ui,drag.previous);updateBattle();}
}
function moveDeploymentTouch(){
 const drag=deploymentTouch;if(!drag?.started)return;
 const panel=$('#deployment-guide');
 if(drag.fromPanel&&panel&&!panel.hidden){const r=panel.getBoundingClientRect();if(drag.x<r.left||drag.x>r.right||drag.y<r.top||drag.y>r.bottom){panel.hidden=true;drag.panelHidden=true;}}
 drag.ghost.style.left=drag.x+'px';drag.ghost.style.top=drag.y+'px';
 const hit=document.elementFromPoint(drag.x,drag.y);
 previewSupportDrop(hit);
 const target=hit?.closest('[data-deploy-x],.battle-unit.side-0,.unit-nameplate.side-0,[data-reserve-bench]');
 if(target!==drag.target){drag.target?.classList.remove('touch-drop-target');drag.target=target;target?.classList.add('touch-drop-target');}
 for(const list of document.querySelectorAll('.arena-page .roster-list,.arena-page [data-reserve-bench]')){
  const r=list.getBoundingClientRect();if(!r.width||drag.x<r.left||drag.x>r.right||drag.y<r.top||drag.y>r.bottom)continue;
  if(list.scrollHeight>list.clientHeight)list.scrollTop+=drag.y<r.top+18?-6:drag.y>r.bottom-18?6:0;
  if(list.scrollWidth>list.clientWidth)list.scrollLeft+=drag.x<r.left+18?-6:drag.x>r.right-18?6:0;
 }
 drag.frame=requestAnimationFrame(moveDeploymentTouch);
}
document.addEventListener('pointerdown',event=>{
 const caption=prioritizeBattleCaption(event);
 deploymentTouchClick=null;
 deploymentTouchButton=null;
 if(deploymentTouch&&event.pointerId!==deploymentTouch.pointerId){endDeploymentTouch(null,true);return;}
 if(!['touch','pen'].includes(event.pointerType)||!event.isPrimary||event.button!==0||!isBattleCouncil(state.battle)||ui.modal||ui.areaDraft)return;
 const button=event.target.closest('.arena-page button:not([draggable="true"])');
 if(button&&!button.disabled){deploymentTouchButton={button,pointerId:event.pointerId,x:event.clientX,y:event.clientY};return;}
 const source=caption||event.target.closest('.arena-page [draggable="true"]');if(!source?.matches('[draggable="true"]'))return;
 const id=source.dataset.councilUnit||source.dataset.unit,u=state.battle.sides[0].units.find(u=>u.id===id);
 if(!u||u.hp<=0||!['active','reserve'].includes(u.status)||isReinforcementCouncil(state.battle)&&u.status!=='reserve')return;
 deploymentTouch={id,battleId:state.battle.id,pointerId:event.pointerId,source,fromPanel:!!source.closest('#deployment-guide'),x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,previous:{deploymentSelection:ui.deploymentSelection,deploymentDraft:ui.deploymentDraft,reserveEntrySelection:ui.reserveEntrySelection,deploymentBattleId:ui.deploymentBattleId}};
},true);
document.addEventListener('pointermove',event=>{
 if(deploymentTouchButton?.pointerId===event.pointerId&&Math.hypot(event.clientX-deploymentTouchButton.x,event.clientY-deploymentTouchButton.y)>=8)deploymentTouchButton=null;
 const drag=deploymentTouch;if(!drag||event.pointerId!==drag.pointerId)return;
 if(state.battle?.id!==drag.battleId||!isBattleCouncil(state.battle)||ui.modal||ui.areaDraft){endDeploymentTouch(event,true);return;}
 drag.x=event.clientX;drag.y=event.clientY;
 if(!drag.started){
  if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<8)return;
  drag.started=true;beginDeploymentDrag(drag.id);drag.source.classList.add('touch-drag-source');
  drag.ghost=document.createElement('div');drag.ghost.className='deployment-drag-ghost';drag.ghost.setAttribute('aria-hidden','true');
  const portrait=drag.source.querySelector('.portrait');if(portrait)drag.ghost.append(portrait.cloneNode(true));
  const label=document.createElement('b');label.textContent=state.battle.sides[0].units.find(u=>u.id===drag.id).name;drag.ghost.append(label);document.body.append(drag.ghost);
  moveDeploymentTouch();
 }
},{capture:true,passive:true});
document.addEventListener('pointerup',event=>{
 const press=deploymentTouchButton;
 if(press?.pointerId===event.pointerId){
  deploymentTouchButton=null;
  if(press.button.isConnected&&!press.button.disabled&&document.elementFromPoint(event.clientX,event.clientY)?.closest('button')===press.button){
   // Activate once on release; a browser's subsequent compatibility click is ignored.
   deploymentTouchClick={pointerId:event.pointerId,x:event.clientX,y:event.clientY,until:performance.now()+700};press.button.click();
  }
 }
 if(deploymentTouch?.pointerId===event.pointerId){deploymentTouch.x=event.clientX;deploymentTouch.y=event.clientY;endDeploymentTouch(event);}
},true);
document.addEventListener('pointercancel',event=>{deploymentTouchButton=null;if(deploymentTouch?.pointerId===event.pointerId)endDeploymentTouch(event,true);},true);
document.addEventListener('lostpointercapture',event=>{if(deploymentTouch?.pointerId===event.pointerId)endDeploymentTouch(event,true);},true);
document.addEventListener('contextmenu',event=>{if(deploymentTouch&&event.target.closest('[draggable="true"]'))event.preventDefault();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&deploymentTouch){endDeploymentTouch(null,true);event.preventDefault();event.stopImmediatePropagation();}},true);
window.addEventListener('blur',()=>endDeploymentTouch(null,true));
window.addEventListener('resize',()=>endDeploymentTouch(null,true));
document.addEventListener('visibilitychange',()=>{if(document.hidden)endDeploymentTouch(null,true);});
document.addEventListener('dragstart',event=>{
 if(deploymentTouch){event.preventDefault();return;}
 if(!isBattleCouncil(state.battle))return;
 const el=event.target.closest(isReinforcementCouncil(state.battle)?'[data-council-unit]':'[data-council-unit],.battle-unit.side-0');if(!el)return;
 beginDeploymentDrag(el.dataset.councilUnit||el.dataset.unit);
 event.dataTransfer.setData('text/plain',ui.deploymentSelection);event.dataTransfer.effectAllowed='move';
});
document.addEventListener('dragover',event=>{prioritizeBattleCaption(event);previewSupportDrop(event.target);if(isBattleCouncil(state.battle)&&event.target.closest(isReinforcementCouncil(state.battle)?'[data-reserve-bench]':'[data-reserve-bench],[data-deploy-x],.battle-unit.side-0,.unit-nameplate.side-0'))event.preventDefault();});
document.addEventListener('drop',event=>{
 if(!isBattleCouncil(state.battle))return;
 const id=event.dataTransfer.getData('text/plain');if(id&&deploymentDrop(id,prioritizeBattleCaption(event)||event.target))event.preventDefault();
});
document.addEventListener('dragend',event=>{
 if(!ui.deploymentDraft&&event.dataTransfer?.dropEffect==='none')ui.deploymentSelection=null;
 updateBattle();
});
const searchTimers=new WeakMap();
const composingFields=new WeakSet();
function deferSearch(input,selector,refresh=renderModal){
 clearTimeout(searchTimers.get(input));const modal=ui.modal;
 searchTimers.set(input,setTimeout(()=>{
  if(!input.isConnected||ui.modal!==modal)return;
  const focused=document.activeElement===input,start=input.selectionStart,end=input.selectionEnd;
  refresh();const next=document.querySelector(selector);
  if(focused&&next){next.focus({preventScroll:true});if(start!==null)next.setSelectionRange(start,end);}
 },100));
}
function renderQuickSearch(){
 if(!ui.mapDirectoryOpen)return;
 const panel=document.querySelector('.map-quick-directory');if(!panel)return;
 withIntelligenceQueries(state,()=>patchElement(panel,mapQuickDirectory(intelligenceWorld(state),ui)));
 const list=panel.querySelector('.city-directory-list');if(list)list.scrollTop=0;ui.mapQuickResetScroll=false;
}
function updateSearchQuery(input){
 if(input.dataset.scenarioQuery){ui.scenarioSetup.filter.query=input.value;ui.scenarioSetup.filter.page=0;deferSearch(input,'[data-scenario-query]');return;}
 if(input.id==='map-quick-query'){ui.mapQuickQueries??={};ui.mapQuickQueries[ui.mapQuickKind||'city']=input.value;deferSearch(input,'#map-quick-query',renderQuickSearch);return;}
 if(input.id==='national-query'){ui.nationalDetail.query=input.value;deferSearch(input,'#national-query');return;}
 if(input.id==='faction-directory-query'){ui.factionDirectories[ui.factionDirectoryKind].query=input.value;deferSearch(input,'#faction-directory-query');return;}
 if(input.id==='campaign-info-query'||input.id==='officer-relationship-query'){ui.infoView.query=input.value;deferSearch(input,'#'+input.id);return;}
 if(input.hasAttribute('data-assignment-query')){(ui.modal==='treasures'?ui.treasurePick:ui.assignmentPick).query=input.value;deferSearch(input,'[data-assignment-query]');return;}
 if(input.dataset.personnelFilter==='query'){ui.personnel.query=input.value;deferSearch(input,'[data-personnel-filter="query"]');return;}
 if(input.id==='catalog-query'){ui.catalogQuery=input.value;ui.catalogPage=0;deferSearch(input,'#catalog-query');}
}
document.addEventListener('compositionstart',({target})=>{
 composingFields.add(target);
 clearTimeout(searchTimers.get(target));
});
document.addEventListener('compositionend',({target})=>{
 composingFields.delete(target);
 updateSearchQuery(target);
});
document.addEventListener('input',event=>{
 const input=event.target;
 if(event.isComposing||composingFields.has(input))return;
 if(ui.modal==='grain-relief'&&input.matches('[data-grain-officer],[data-grain-number],[data-grain-range]')){updateGrainInput(ui.grainRelief,input);return;}
 if(input.hasAttribute('data-item-query')){
  if(ui.modal==='treasures')ui.treasurePick.itemQuery=input.value;
  filterItems(input);return;
 }
 if(input.id==='campaign-replay-frame'){ui.replayIndex=Number(input.value);ui.replayPlaying=false;updateCampaignReplay();return;}
 if(input.dataset.transferCargo){updateTransferCargo(input);return;}
 updateSearchQuery(input);
});

document.addEventListener('input',event=>{
 const el=event.target,group=el.closest('.troop-slider');if(!group)return;
 const number=group.querySelector('input[type="number"]'),range=group.querySelector('input[type="range"]');
 if(el===range)number.value=range.value;
 else if(el===number){range.value=number.value;number.setAttribute('aria-invalid',String(!number.validity.valid));}
 range.style.setProperty('--slider-fill',((Number(range.value)-Number(range.min))/Math.max(1,Number(range.max)-Number(range.min))*100)+'%');
 // Keep command drafts current even when accessible activation skips native blur/change.
 if(number.dataset.commandTroops&&ui.officerPick)changeCommandUnit(state,ui.officerPick,number.dataset.commandTroops,'troops',number.value);
});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&event.target.matches('.troop-slider input[type="number"]')){event.preventDefault();event.target.dispatchEvent(new Event('change',{bubbles:true}));}
});
document.addEventListener('compositionend',event=>{if(event.target.id==='national-query'||event.target.id==='map-quick-query'||event.target.id==='faction-directory-query'||event.target.id==='campaign-info-query'||event.target.id==='catalog-query'||event.target.dataset.personnelFilter==='query'||event.target.dataset.scenarioQuery)event.target.dispatchEvent(new Event('input',{bubbles:true}));});
document.addEventListener('input',event=>{
 if(event.target.matches?.('[data-detail-search]')){
  const panel=event.target.closest('.text-detail-view'),words=event.target.value.trim().split(/\s+/);
  let count=0;
  for(const row of panel.querySelectorAll('tbody tr')){
   const terms=[row.cells[0].textContent,row.querySelector('summary')?.textContent,row.dataset.terms].join(' ');
   row.hidden=!words.every(word=>terms.includes(word));
   if(!row.hidden)count++;
  }
  panel.querySelector('output').textContent=count?count+' 组':'无匹配';
  return;
 }
 if(event.target.matches?.('[data-plan-search]')){
  ui.planQuery=event.target.value;
  for(const row of document.querySelectorAll('[data-plan-person]'))row.hidden=!row.dataset.planPerson.includes(ui.planQuery.trim());
  return;
 }
 if(!event.target.matches?.('[data-focus-filter]'))return;
 ui.affairsQuery=event.target.value;
 const panel=event.target.closest('.domestic-governance'),name=event.target.value.trim();
 let shown=0;
 for(const row of panel.querySelectorAll('[data-focus-city-name]')){
  row.hidden=!row.dataset.focusCityName.includes(name);
  if(!row.hidden)shown++;
 }
 panel.querySelector('[data-focus-empty]').hidden=shown!==0;
 panel.querySelector('.personnel-table-wrap').scrollTop=0;
});
document.addEventListener('change', async event => {
 if(event.target.matches?.('[data-council-key]'))return hallAction('council-field',event.target);
 if(state.campaign&&event.target.matches?.('[data-payroll-grade]')){
  const id=event.target.dataset.payrollGrade,grade=Number(event.target.value);
  event.target.value='';
  if(grade)handleCampaignAction('payroll-grade',{dataset:{id,grade}});
  return;
 }
 if(event.target.matches?.('[data-city-focus]')){
  const error=setCityFocus(state,event.target.dataset.cityFocus,event.target.value);
  if(error){toast(error,'error');renderModal();return;}
  forgetMarkup($('#app'));
  await saveCurrent();return;
 }
 if(ui.modal==='national-strategies'){
  if(event.target.matches('[data-strategy-all]')&&event.target.value){
   ui.strategyChoices=nationalStrategies(ui.nationalDraft,event.target.value);
   event.target.value='';renderModal();
  }
  if(event.target.matches('[data-faction-strategy]'))ui.strategyChoices[event.target.dataset.factionStrategy]=event.target.value;
  return;
 }
 if(event.target.id==='national-observer'){
  const left=$('.ruler-strip').scrollLeft;
  ui.nationalDraft.allAI=event.target.checked;
  render();
  $('.ruler-strip').scrollLeft=left;
  $('#national-observer').focus({preventScroll:true});
  return;
 }
 if(event.target.matches('[data-domestic-proposal-filter]')){ui.domesticProposalAction=event.target.value;renderModal();return;}
 if(event.target.id==='campaign-view-target'){
  const target=event.target.value,current=ui.observedBattleId||state.campaign.focusId;event.target.value=current;
  if(target!==current)await act(target==='map'?'campaign-map':'campaign-focus',{dataset:{battle:target}});
  return;
 }
 if(event.target.closest('.diplomacy-panel')){
  captureDiplomacyForm();
  if(event.target.id==='diplomacy-goal')syncDiplomacyTarget();
  if(event.target.dataset.diplomacyCity)ui.diplomacyForm['diplomacy-officer-'+event.target.dataset.diplomacyCity]='';
  if(event.target.dataset.diplomacyCity||event.target.dataset.diplomacyOfficer){renderModal();return;}
 }
 if(event.target.id==='opening-scout-choice'){ui.nationalDraft.scoutLesson=event.target.checked;return;}
 if(['scout-city','scout-officer','scout-target'].includes(event.target.id)){
  selectScoutField(ui.scout??={},event.target.id.slice(6),event.target.value);
  renderModal();return;
 }
  const el = event.target, army = selectedArmy();
  if(el.hasAttribute('data-treasure-category')){ui.treasurePick.category=el.value;renderModal();return;}
  if(el.hasAttribute('data-treasure-filter')){ui.treasurePick.filter=el.value;renderModal();return;}

 if(el.hasAttribute('data-troop-range')){el.closest('.troop-slider').querySelector('input[type="number"]').dispatchEvent(new Event('change',{bubbles:true}));return;}
  if(ui.modal==='scenario-setup'){
    const p=ui.scenarioSetup,d=el.dataset;
    if(d.scenarioArmyUnit)changeScenarioSetup(p,'army-selected',d.scenarioArmyUnit,el.checked);
    else if(d.scenarioChoice)changeScenarioSetup(p,'unit-main',d.scenarioChoice,el.checked);
    else if(d.scenarioRole)changeScenarioSetup(p,'role',d.scenarioRole,el.value);
    else if(el.id==='scenario-setup-tactic')changeScenarioSetup(p,'tactic',null,el.value);
    else {const field=['type','formation','first','level','troops','siege','ship'].find(k=>d['scenario'+k[0].toUpperCase()+k.slice(1)]);if(!field)return;changeScenarioSetup(p,field,d['scenario'+field[0].toUpperCase()+field.slice(1)],field==='first'?el.checked:el.value);}
    renderMusterChange(el);return;
  }

  if(el.name==='encounter-control'){ui.encounterFlow.control=el.value;return;}
  if(ui.militaryFlow&&ui.modal==='military-flow'){
   const p=ui.militaryFlow;
   if(el.dataset.militaryUnit)p.selected=el.checked?[...p.selected,el.dataset.militaryUnit]:p.selected.filter(id=>id!==el.dataset.militaryUnit);
   else if(el.dataset.militaryTarget)p.target=el.dataset.militaryTarget;
   else if(el.dataset.militaryRole)p.roles[el.dataset.militaryRole]=el.value||null;
   else if(el.dataset.militaryFirst)p.units[el.dataset.militaryFirst].first=el.checked;
   else if(el.dataset.militarySiege||el.dataset.militaryShip){const slot=el.dataset.militarySiege?'siege':'ship',id=el.dataset.militarySiege||el.dataset.militaryShip;p.units[id].equipment[slot]=el.value||null;}
   else if(el.dataset.militaryType)p.units[el.dataset.militaryType].type=el.value;
   else if(el.dataset.militaryPosition)p.units[el.dataset.militaryPosition].formation=el.value;
   else if(el.id==='military-tactic')p.tactic=el.value;else return;
   renderMusterChange(el);return;
  }
  if(el.dataset.commandArmyUnit){const p=ui.officerPick,id=el.dataset.commandArmyUnit;selectCommandOfficers(p,el.checked?[...p.selected,id]:p.selected.filter(x=>x!==id));renderModal();return;}
  if(el.dataset.battleAppointmentRole){
   const id=el.dataset.armyId;ui.battleAppointmentDraft??={};ui.battleAppointmentDraft[id]??=Object.fromEntries(['leader','advisor'].map(role=>[role,state.battle.sides[0].commanders.find(c=>c.armyId===id&&c.role===role)?.id??null]));
   ui.battleAppointmentDraft[id][el.dataset.battleAppointmentRole]=el.value||null;updateAppointmentSelection(el);return;
  }
  if(el.dataset.postbattleAppointmentRole){const id=el.dataset.armyId,a=state.armies.find(a=>a.id===id);ui.postbattleAppointmentDraft??={};ui.postbattleAppointmentDraft[id]??={leader:a.leader,advisor:a.advisor};ui.postbattleAppointmentDraft[id][el.dataset.postbattleAppointmentRole]=el.value||null;updateAppointmentSelection(el);return;}
  if(el.dataset.expeditionRole){if(ui.officerPick[el.dataset.expeditionRole]===(el.value||null))return;ui.officerPick[el.dataset.expeditionRole]=el.value||null;resetCommandTarget(ui.officerPick);renderModal();return;}
  if(el.id==='command-reverse'){setCommandReverse(state,ui.officerPick,el.value==='reverse');renderModal();return;}
  if(el.hasAttribute('data-transfer-cycles')){ui.officerPick.cycles=Number(el.value);renderModal();return;}
  if(el.dataset.transferCargo){updateTransferCargo(el);return;}
  if(el.id==='command-reinforce'){ui.officerPick.reinforce=el.checked;renderModal();return;}
  // Removing a focused number field on Escape can fire change after its draft was discarded.
  if(el.dataset.commandTroops){if(!ui.officerPick)return;if(el.closest('.unit-muster'))changeCommandUnit(state,ui.officerPick,el.dataset.commandTroops,'troops',el.value);else (ui.officerPick.troops??={})[el.dataset.commandTroops]=Number(el.value);renderMusterChange(el);return;}
  if(el.dataset.commandSiege||el.dataset.commandShip){changeCommandUnit(state,ui.officerPick,el.dataset.commandSiege||el.dataset.commandShip,el.dataset.commandSiege?'siege':'ship',el.value);renderMusterChange(el);return;}
  if(el.dataset.commandType){if(el.closest('.unit-muster'))changeCommandUnit(state,ui.officerPick,el.dataset.commandType,'type',el.value);else ui.officerPick.types[el.dataset.commandType]=el.value;renderMusterChange(el);return;}
  if(el.dataset.personnelFilter){if(ui.personnel[el.dataset.personnelFilter]===el.value)return;ui.personnel[el.dataset.personnelFilter]=el.value;renderModal();return;}
  if(el.dataset.assignmentChoice){
   if(ui.modal==='treasures')ui.treasurePick.recipientId=el.dataset.assignmentChoice;
   else ui.assignmentPick.selected=el.dataset.assignmentChoice;
   renderModal();return;
  }
  if(el.dataset.personnelChoice){const p=ui.officerPick,id=el.dataset.personnelChoice;p.focused=id;if(p.choosingMain){p.unitOfficer=id;(p.troops??={})[id]??=Math.max(1000,campaignOfficers(state).find(r=>r.unit.id===id)?.unit.troops||0);p.choosingMain=false;renderModal();return;}selectCommandOfficers(p,['draft','domestic','expedition','defense'].includes(p.task)?(el.checked?[...p.selected,id]:p.selected.filter(x=>x!==id)):[id]);renderModal();return;}
  if(el.dataset.customReinforcement){
   const a=ui.customBattle.reinforcements[Number(el.dataset.index)],field=el.dataset.customReinforcement;
   if(a){
    if(field==='arrivalType'){
     delete a.tick;delete a.arrivalCondition;
     if(el.value==='time')a.tick=Math.min(battleSteps(2),Math.max(0,(ui.customBattle.limit??480)-1));
     else a.arrivalCondition={type:el.value,[el.value==='unit-defeated'?'unitId':'armyId']:''};
    }else if(['unitId','armyId'].includes(field))a.arrivalCondition[field]=el.value;
    else a[field]=field==='tick'?battleSteps(Number(el.value)):field==='side'?Number(el.value):el.value;
   }
   refreshCustomDraft();return;
  }
  if(el.dataset.customEvent){const e=ui.customBattle.events[Number(el.dataset.index)],key=el.dataset.customEvent;if(e){e[key]=['tick','duration'].includes(key)?battleSteps(Number(el.value)):key==='side'?Number(el.value):el.value;if(key==='kind'&&BATTLE_EVENTS[e.kind])e.duration=BATTLE_EVENTS[e.kind].duration;}refreshCustomDraft();return;}
  if(el.dataset.customWave){const w=ui.customBattle.waves[Number(el.dataset.index)];if(w)w[el.dataset.customWave]=el.dataset.customWave==='tick'?battleSteps(Number(el.value)):Number(el.value);refreshCustomDraft();return;}
 if(el.dataset.customOption){if(el.dataset.customOption==='terrain'){delete ui.customBattle.mapId;delete ui.customBattle.mapData;}if(el.dataset.customOption==='mapId'){if(el.value){const record=mapCatalog(mapEditor.library,ui.customBattle.mapData).find(m=>m.id===el.value);if(record){ui.customBattle=applyMapToDraft(ui.customBattle,record);refreshCustomDraft();}return;}delete ui.customBattle.mapId;delete ui.customBattle.mapData;}ui.customBattle[el.dataset.customOption]=['seed','gateHp','limit','shieldPercent','holdUntil','ownTroopBudget'].includes(el.dataset.customOption)?(['limit','holdUntil'].includes(el.dataset.customOption)?battleSteps(Number(el.value)):Number(el.value)):el.value;if(el.dataset.customOption==='battleKind'&&el.value==='field')delete ui.customBattle.holdUntil;refreshCustomDraft();return;}
  if(state.campaign&&el.dataset.domesticDirection){if(el.value)submitStrategicOrder({kind:'assign',cityId:el.dataset.town,direction:el.dataset.domesticDirection,officerIds:[el.value]});return;}
  if(state.campaign&&el.dataset.cityBudgetKey){return;}
  if(state.campaign&&el.id==='campaign-governor'){const error=appointGovernor(state,el.dataset.town,el.value);if(error)toast(error,'error');else saveStaffChange(el.dataset.town);return;}
  if(ui.modal==='campaign-replay'&&el.id==='campaign-replay-frame'){ui.replayIndex=Number(el.value);ui.replayPlaying=false;updateCampaignReplay();return;}
  if(ui.modal==='campaign-replay'&&el.id==='campaign-replay-speed'){ui.replaySpeed=Number(el.value);updateCampaignReplay();return;}
  if(state.campaign&&el.id==='campaign-snapshot-day'){ui.campaignSnapshotDay=Number(el.value);renderModal();return;}
  if(state.campaign&&el.id==='relationship-type'&&activeBattles(state).length){toast('交战期间人物关系锁定');renderModal();return;}
  if(state.campaign&&el.id==='battle-terrain'){toast('战略战场地形由交战位置决定');updateBattle();return;}

  if(el.id==='battle-terrain'){
    const error=configureBattleTerrain(state.battle,el.value);
    if(error){toast(error,'error');updateBattle();return;}
    ui.deploymentSelection=null;save();render();return;
  }
  if(el.id==='relationship-type'){
    const error=setRelationshipType(state,ui.catalogInspect,$('#relationship-partner').value,el.value,RELATIONSHIP_TIERS[el.value]?.base);
    if(error){renderModal();toast(error,'error');return;}
    save();renderModal();toast('当前关系已变更');return;
  }
  if(el.id==='relationship-partner'){ui.relationshipPartner=el.value;renderModal();return;}
  if(el.id==='catalog-kind'){ui.catalogKind=el.value;ui.catalogPage=0;renderModal();return;}
  if (el.id === 'import-file') {
    const file = el.files?.[0]; if (!file) return;
    const status=$('#import-status'),current=()=>el.isConnected&&el.files?.[0]===file;
    if (file.size > MAX_SAVE_BYTES) {el.value='';status.hidden=true;return toast('文件过大，请选择君临导出的存档','error');}
    status.hidden=false;
    try {
      const raw=await file.text();if(!current())return;
      const imported=await archiveReader.inspect(raw,false,true);if(!current())return;
      state=imported.state;restoreUI();if(await save())toast('存档导入成功','confirm');
    }catch(error){if(current())toast(`导入失败：${error.message}`,'error');}
    finally{if(current()){el.value='';status.hidden=true;}}
    return;
  }
  if(el.hasAttribute('data-retreat-all')||el.dataset.retreatPick){
   if(!isBattleCouncil(state.battle))return;
   if(ui.retreatBattleId!==state.battle.id){ui.retreatBattleId=state.battle.id;ui.retreatSelected=[];}
   if(el.hasAttribute('data-retreat-all'))ui.retreatSelected=el.checked?state.battle.sides[0].units.filter(u=>u.hp>0&&['active','reserve'].includes(u.status)&&!u.withdrawing).map(u=>u.id):[];
   else ui.retreatSelected=el.checked?[...new Set([...ui.retreatSelected,el.dataset.retreatPick])]:ui.retreatSelected.filter(id=>id!==el.dataset.retreatPick);
   updateBattle();return;
  }
  if(el.dataset.unitRetreat){
   const ids=el.dataset.unitRetreat?[el.dataset.unitRetreat]:ui.retreatBattleId===state.battle?.id?ui.retreatSelected:[];
   const error=configureCouncilRetreat(state.battle,ids,el.value===''?null:Number(el.value));
   if(error)toast(error,'error');else{syncCouncilDraft();save();}
   updateBattle();return;
  }
  if(el.id==='inspect-unit'){ui.inspectUnit=el.value;renderModal();if(state.battle)updateBattle();return;}
  if(el.id==='loadout-unit'){ui.loadoutUnit=el.value;renderModal();return;}

  if (el.dataset.split) { el.checked ? ui.selectedSplit.add(el.dataset.split) : ui.selectedSplit.delete(el.dataset.split); return; }
  if (!army || state.battle || state.campaign&&(!canEditArmy(state,army)||army.faction!==playerFaction(state))) return;
  if (el.id === 'tactic-select') army.tactic = el.value;
  if (el.dataset.role) {army[el.dataset.role] = el.value;let n=0;for(const u of army.units)if(u.first)u.first=++n<=armyFrontlineCapacity(army);}
  if (el.dataset.first) {
    if (el.checked && army.units.filter(u => u.first).length >= armyFrontlineCapacity(army)) { el.checked = false; return toast(`最多配置 ${armyFrontlineCapacity(army)} 名首发，请先取消另一名武将`); }
    army.units.find(u => u.id === el.dataset.first).first = el.checked;
  }
  if (el.dataset.type) {if(state.campaign){const error=changeCampaignTroop(state,army.id,el.dataset.type,el.value);if(error){toast(error,'error');renderModal();return;}}const u=army.units.find(u=>u.id===el.dataset.type);u.type=el.value;u.tactics=defaultTacticIds(u);toast('兵种已更换');}
  if (el.dataset.formation) army.units.find(u => u.id === el.dataset.formation).formation = el.value;
  save();
  if(el.dataset.role)renderModal();
  if (el.dataset.type) { const id=el.dataset.type;renderModal();document.querySelector(`[data-type="${id}"]`)?.focus({preventScroll:true}); }
});
document.addEventListener('keydown', event => {
  if(event.isComposing||event.keyCode===229||composingFields.has(event.target))return;
  const force=event.target.closest?.('.selection-map [data-action]');if(force&&(event.key==='Enter'||event.key===' ')){event.preventDefault();act(force.dataset.action,force);return;}
  // Let an open native picker handle Escape before closing the underlying army draft.
  if(event.key==='Escape'&&CSS.supports('selector(select:open)')&&document.querySelector('select.kit-select:open'))return;
  if(event.key==='Escape'&&ui.modal==='scenario-setup'){
   const browser=detailPanels.panelRoot.querySelector('.kit-browser');
   if(browser){event.preventDefault();closeKit(browser);return;}
  }
if (event.key === 'Escape') { if(ui.mode==='lobby'&&ui.lobbyPage==='tutorial'&&!ui.modal){showLobby();return;} if(ui.textDetails){closeModal();return;} if(ui.deploymentSelection&&!ui.modal){act('deployment-cancel');return;} if(ui.areaDraft){ui.areaDraft=null;updateBattle();return;} if(ui.mapObject&&!ui.modal){closeMapObjectCard();return;} if(document.querySelector('.task-trait-popover:popover-open')) return; if(!ui.modal&&ui.mode==='map'&&!ui.mapPanelOpen&&!ui.mapDirectoryOpen&&!pageGuides.isOpen&&document.querySelector('.harvest-fold')?.getClientRects().length){document.querySelector('.harvest-fold').click();return;} if (ui.modal) closeModal(); else { ui.deploymentSelection=null; ui.battlePanel=null; if(state.battle&&ui.mode!=='lobby') updateBattle(); else render(); } }
  if (event.key === ' ' && !event.defaultPrevented && ui.mode!=='lobby' && (state.battle||ui.observedBattleId) &&
      !ui.modal && !ui.textDetails && !pageGuides.isOpen && !battlePortrait.matches &&
      !event.target.isContentEditable && !event.target.closest?.('button, input, select, textarea, summary, a[href], [role="button"]')) {
    event.preventDefault();
    if (!event.repeat) act(state.battle?'pause':'campaign-run');
  }
  if ((event.key === 'Enter' || event.key === ' ') && (event.target.dataset.roadFrom||event.target.dataset.junction||event.target.dataset.city||event.target.dataset.commandCity||event.target.dataset.campaignArmy||event.target.dataset.transportOfficer||event.target.dataset.scoutTask||event.target.matches?.('[data-map-battle-anchor],[data-action="bandit-open"]'))) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  if (event.key === 'Tab' && (ui.modal||ui.textDetails)&&(!isObjectDetail(ui)||detailPanels.hasSource)) {
    const nodes = visibleFocusTargets(ui.mapCommandView&&!$('#app').inert?$('#app'):$('#overlay-root'));
    if (!nodes.length) return;
    if(!nodes.includes(document.activeElement)){event.preventDefault();(event.shiftKey?nodes.at(-1):nodes[0]).focus();return;}
    if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes.at(-1).focus(); }
    if (!event.shiftKey && document.activeElement === nodes.at(-1)) { event.preventDefault(); nodes[0].focus(); }
  }
});
function destroyReplayScene(){
 if(!replayScene)return;
 replayScene.layer?.destroy();replayScene.labels.destroy();replayScene.fx?.destroy();
 replayScene=null;
}
function presentReplay(root,frame,index){
 const board=root.querySelector('.replay-art'),paused=!ui.replayPlaying,speed=ui.replaySpeed||1;
 const seek=replayScene&&paused&&index!==replayScene.index;
 if(!replayScene){
  board.insertAdjacentHTML('afterbegin',hexBoard(frame.battle));
  replayScene={labels:new BattleLabels(board),battle:{}};
 }
 const scene=replayScene;
 if(seek||!scene.fx){
  scene.started=false;
  scene.fx?.destroy();
  scene.fx=new BattleEffects(board.querySelector('canvas.replay-effects'),root.querySelector('.replay-feed'),null,root.querySelector('.ability-cues'));
  scene.sounds=new BattleAudioReader();scene.voices=new BattleVoiceReader();
  if(scene.layer){
   scene.layer.fx=scene.fx;
   scene.layer.units.clear();scene.layer.clock=0;scene.layer.batch=null;
   scene.labels.positions.clear();
  }
 }
 // Audio readers track the identity of a running battle between ticks.
 const b=Object.assign(scene.battle,frame.battle,{deploymentLocked:index!==0||!paused||scene.started});
 if(!paused)scene.started=true;
 scene.index=index;
 const terrain=board.querySelector('.replay-buildings');
 patchMarkup(terrain,siegeTerrain(b));decorateBattleBuildings(terrain);
 patchMarkup(board.querySelector('.replay-zones'),stratagemZonesMarkup(b));
 const units=board.querySelector('.replay-troops');
 if(seek)units.replaceChildren();
 // Pausing a killing blow must retain the target until the impact.
 const live=updateFieldUnits(units,b,{paused:paused&&!scene.fx.isBusy()});
 scene.labels.update(live);
 scene.fx.captionPositions=scene.labels.positions;
 scene.layer=presentField(b,board,scene.fx,scene.labels,scene.layer,scene.sounds,scene.voices,{paused,speed,audible:!paused&&!document.hidden});
 art.decorate(board);
}
function updateCampaignReplay(){
 const root=document.querySelector('.campaign-replay'),r=currentReplayRecord();
 if(!root||!r?.settled)return;
 const index=ui.replayIndex||0,last=replayFrames(r).length-1,view=replayView(state,r,index);if(!view)return;
 presentReplay(root,view.frame,index);
 root.querySelector('[data-replay-position]').textContent=view.position;
 root.querySelector('[data-replay-summary]').innerHTML=view.summary;
 root.querySelector('[data-replay-lineup]').innerHTML=view.lineup;
 root.querySelector('#campaign-replay-frame').value=index;
 for(const [action,disabled]of [['replay-prev',index<=0],['replay-next',index>=last],['replay-toggle',index>=last&&!ui.replayPlaying]])root.querySelector(`[data-action="${action}"]`).disabled=disabled;
 root.querySelector('[data-action="replay-toggle"]').textContent=ui.replayPlaying?'暂停回放':'播放回放';
}
function runCampaignReplay(){
 const fx=replayScene?.fx;
 if(!ui.replayPlaying||document.hidden||!fx||fx.isPresentationPlaying()||performance.now()-(ui.replayTime||0)<fx.stepDelay(COMBAT.stepMs))return;
 const r=currentReplayRecord();if(!r?.settled){ui.replayPlaying=false;return;}
 const last=replayFrames(r).length-1;
 if(ui.replayIndex>=last){
  if(fx.isBusy())return;
  ui.replayPlaying=false;
 }else ui.replayIndex=(ui.replayIndex||0)+1;
 ui.replayTime=performance.now();updateCampaignReplay();
}
setInterval(() => {
  if(listDialog?.open)return;
  if(ui.modal==='campaign-replay'){runCampaignReplay();return;}
  if(state.campaign){runCampaignClock();return;}
  if (ui.mode==='lobby' || !state.battle || ui.areaDraft || ui.paused || ui.modal || pageGuides.isOpen || document.hidden) return;
  // Finish the recorded action window before advancing another simulation step.
  // Playback remains single-step and never catches up in a burst afterwards.
  if (battleFx?.isPresentationPlaying()) return;
  if (state.battle.result) {
    // Let the killing blow and casualty numbers finish before replacing the board.
    if (!battleFx?.isBusy()) { settlePlayedBattle(); ui.paused = true;  ui.modal = 'report'; save(); render(); }
    return;
  }
  const now = performance.now(); if (now - ui.lastTime < (battleFx?.stepDelay(COMBAT.stepMs)??COMBAT.stepMs/ui.speed)) return; ui.lastTime = now;
  stepPlayedBattle();
  if(state.battle.reinforcementCouncil){ui.paused=true;renderModal();}
  updateBattle(); save();
}, 50);

function refreshStaffDisplays(cityId,{panel=false}={}){
 const root=$('#app');
 return withIntelligenceQueries(state,()=>{
  const world=intelligenceWorld(state),city=world.cities.find(c=>c.id===cityId);
  if(!city||!refreshMapStaff(root,world,city))return false;
  if(panel)return true; // The upcoming HUD render updates both lists.
  const directory=mapDirectoryData(world);
  patchElement(root.querySelector('.faction-navigation'),factionNavigation(world,ui,directory));
  if(ui.mapDirectoryOpen)patchElement(root.querySelector('.map-quick-directory'),mapQuickDirectory(world,ui,directory));
  forgetMarkup(root);return true;
 });
}
function saveStaffChange(cityId,stayInDialog=false){
 saveCurrent();
 const panel=!stayInDialog||ui.mapPanelOpen||!!$('.opening-plan');
 if(!mapNeedsRefresh&&(!hasLiveWorld()||ui.mapCommandView||!refreshStaffDisplays(cityId,{panel})))mapNeedsRefresh=true;
 if(stayInDialog&&(mapNeedsRefresh||!panel))renderModal();
 else renderMapUI();
}
function submitStrategicOrder(command,choice=null){
 const people=campaignOfficers(state).filter(r=>command.officerIds?.includes(r.unit.id)).map(r=>r.unit.name),subject=command.armyId?state.armies.find(a=>a.id===command.armyId)?.name:command.kind==='expedition'?`${mapNode(state,command.cityId)?.name} · ${people.length} 队`:people.length>1?people[0]+'等'+people.length+'人':people[0]||'',orderLabel=ui.grainRelief&&command.kind==='transfer'?('向'+mapNode(state,command.target).name+'运粮 '+fmt(command.cargo.grain)):strategicOrderLabel(state,command);
 // Interruptions can change construction, travel, proposals and city funds.
 // Only plain in-town staffing changes can reuse the current map models.
 const staffing=['assign','dismiss'].includes(command.kind);
 const staffOnly=staffing&&!choice&&command.officerIds.every(id=>{
  const a=assignmentFor(state,id);return !a?.action&&!a?.proposal;
 });
 const result=requestStrategicOrder(state,command,choice);
 if(result.error){toast(result.error,'error');return;}
 if(result.confirmation){ui.interruption=result.confirmation;openModal('domestic-interruption');return;}
 if(command.kind==='scout'){
  const task=scoutAssignments(state).find(t=>t.officerId===command.officerIds[0]);
  pageGuides.opening.ordered(command,task);
  ui.scout={city:command.cityId,mapUI:ui.scout.mapUI,dispatched:task?.id};
 }
 if(command.kind==='expedition')pageGuides.opening.ordered(command);
 const marching=result.applied&&(command.kind==='expedition'?state.armies.find(a=>a.units.some(u=>u.id===command.leader)):command.kind==='march'?state.armies.find(a=>a.id===command.armyId):null);
 const receipt=marching&&marchSummary(state,marching);
 ui.modal=ui.commandReturn||(ui.modal==='city-domestic'?'city-domestic':null);ui.commandReturn=null;ui.officerPick=null;ui.interruption=null;ui.personnelReturn=null;toast(`${subject} · ${result.queued?'办完后'+orderLabel:'已下令'+(receipt||orderLabel)}`,'order');
 ui.grainRelief=null;
 const appointmentWindow=staffing&&['city-domestic','domestic-direction','turn-plan'].includes(ui.modal);
 if(staffOnly&&result.applied)saveStaffChange(command.cityId,appointmentWindow);
 else{
  save();
  // A suspended map is refreshed once when returning from the dialog.
  if(appointmentWindow||ui.modal==='scouting')renderModal();
  else render();
 }
 const speaker=command.leader||command.officerIds?.[0]||state.armies.find(a=>a.id===command.armyId)?.leader;
 acknowledgeOfficer(speaker,!result.queued&&['expedition','march'].includes(command.kind)?'march':'acknowledge');
}
function restoreCampaignConfirmation(){
 const q=ui.pendingAction;if(!q)return null;
 ui.pendingAction=null;detailPanels.clear();
 // Rebuild the original source before reopening its detail. A confirmation is
 // never a source list and must not remain behind the restored object panel.
 if(q.returnSource){restoreDetailSource(q.returnSource);renderModal();}
 restoreDetailSource(q.returnContext);renderModal();return q;
}
function campaignPlaybackBlocked(){
 return !!(state.finished||isPlanning(state)||ui.modal||ui.textDetails||pageGuides.isOpen||document.hidden||(state.battle||ui.observedBattleId)&&battlePortrait.matches||pendingCourt(state)||pendingArmyAppointments(state).length||activeBattles(state).some(r=>r.awaiting||r.battle.reinforcementCouncil||r.control==='manual'&&!r.battle.deploymentLocked));
}
function resumeCampaignNavigation(scene){
 if(renderedScene!==scene||!state.campaign)return;
 ui.paused=campaignPlaybackBlocked()||pendingDomesticProposals(state).length>0;ui.lastTime=performance.now();
 $('.strategy-map-first')?.classList.toggle('map-paused',ui.paused);
 if(state.battle)updateBattle();else campaignProgress();
 syncAudioScene();
}
function cancelCampaignNavigation(){
 const q=ui.campaignNavigation;if(!q)return;
 ui.campaignNavigation=null;ui.modal=q.returnModal;ui.paused=q.paused;ui.lastTime=performance.now();
 renderModal();if(state.battle)updateBattle();
 document.querySelector('#campaign-view-target')?.focus({preventScroll:true});
}
function returnToPlanDirections(){
 const p=ui.officerPick;
 if(!p?.planOfficer||p.step!=='officers')return false;
 const direction=p.direction;
 Object.assign(p,{selected:[p.planOfficer],focused:p.planOfficer,direction:undefined,step:'direction'});
 ui.personnel={city:p.city};ui.personnelReturn=null;
 renderModal();
 document.querySelector(`[data-action="campaign-command-direction"][data-direction="${CSS.escape(direction)}"]`)?.focus({preventScroll:true});
 return true;
}
function handleTurnPlan(action,el){
 if(!isPlanning(state)||state.campaign.allAI||ui.campaignComputing)return;
 if(action==='turn-plan'){
  ui.planTab=el.dataset.tab==='ready'?null:el.dataset.tab;ui.planQuery='';ui.paused=true;openModal('turn-plan');return;
 }
 if(ui.modal!=='turn-plan')return;
 const {tab,key,town,officer}=el.dataset;
 if(action==='turn-plan-tab'){ui.planTab=tab;renderModal();return;}
 const plan=turnPlan(state,ui),proposal=plan.proposals.find(p=>p.key===key);
 if(key&&!proposal){renderModal();return;}
 if(action==='turn-plan-keep'&&proposal){
  (ui.keptProposals??=new Set()).add(key);
  forgetMarkup($('#app'));renderModal();return;
 }
 if(action!=='turn-plan-pick')return;
 const city=proposal?.city.id||town,task=proposal?'domestic':el.dataset.task,id=proposal?.unit.id||officer;
 if(!proposal&&(task==='governor'?!plan.cities.some(r=>r.city.id===city&&r.needsGovernor):!plan.idle.some(o=>o.city.id===city&&o.unit.id===id)))return;
 ui.commandReturn='turn-plan';ui.personnelReturn=null;ui.personnel={city};
 ui.officerPick=newCommand(state,task,city,{direction:proposal?.direction});
 if(proposal)ui.officerPick.adviceKey=proposal.key;
 if(task==='domestic'&&!proposal&&id)ui.officerPick.planOfficer=id;
 if(id)selectCommandOfficers(ui.officerPick,[id]);
 openModal('campaign-picker');
}
function handleCampaignAction(action,el){
 if(action==='court-decide'){
  const {id,kind,choice}=el.dataset;
  if(kind==='ransom'&&['execute','back'].includes(choice)){
   ui.courtConfirm=choice==='execute'?id:null;renderModal();return true;
  }
  if(kind==='ransom'&&choice==='confirm'&&ui.courtConfirm!==id)return true;
  const error=decideCourt(state,id,kind,kind==='ransom'&&choice==='confirm'?'execute':choice);
  if(error){toast(error,'error');return true;}
  ui.courtConfirm=null;ui.modal=null;ui.paused=true;
  save();render();return true;
 }
 if(action==='prisoner-list'){
  ui.prisonerReturn=ui.modal;openModal('prisoners');return true;
 }
 if(action==='prisoner-order'){
  const {id,order,confirmed}=el.dataset;
  if(confirmed!=='true'){
   const q=prisonerConfirmation(state,id,order);if(!q)return true;
   ui.pendingAction={action,...q,data:{id,order},returnContext:detailContext()};
   openModal('campaign-confirmation');return true;
  }
  const error=decidePrisoner(state,id,order);
  if(error)toast(error,'error');
  else{
   const refused=order==='recruit'&&state.campaign.domestic.people.some(p=>p.id===id&&p.status==='CAPTIVE');
   toast(refused?'拒绝归降，本旬不能再劝':({recruit:'已归降，留在关押城待命',ransom:'已付赎金',release:'已释放',execute:'已处决'})[order]);
   save();
  }
  renderMapUI();return true;
 }
 if(action.startsWith('turn-plan')){handleTurnPlan(action,el);return true;}
 if(action==='opening-toggle'){ui.openingFolded=!ui.openingFolded;renderModal();return true;}
 if(action==='opening-scout')action='scout-open';
 if(action==='opening-domestic')action='faction-domestic';
 if(action==='campaign-navigation-confirm'){
  const request=ui.campaignNavigation;if(!request)return true;
  ui.campaignNavigation=null;ui.modal=null;
  return handleCampaignAction(request.target==='map'?'campaign-map':'campaign-focus',{dataset:{battle:request.target,navigationConfirmed:'true'}});
 }
 if(['campaign-map','campaign-focus'].includes(action)){
  const target=action==='campaign-map'?'map':el.dataset.battle;
  if(target===state.campaign.focusId||target==='map'&&!state.battle&&!ui.observedBattleId)return true;
  const record=target==='map'?null:activeBattles(intelligenceWorld(state)).find(r=>r.id===target);
  const error=target!=='map'?(state.campaign.allAI?'观战时无法指挥战斗':isPlanning(state)?'请先点“进行”结束筹划':!record?'该战场已经结束或不在当前视野内':null):null;
  if(error){toast(error,'error');return true;}
  const observe=!!record&&!canCommandCampaignBattle(state,record);
  if(target===ui.observedBattleId&&observe)return true;
  if(el.dataset.navigationConfirmed!=='true'){
   ui.campaignNavigation={target,name:record?.name||'大地图',observe,paused:ui.paused,returnModal:ui.modal};
   ui.paused=true;openModal('campaign-navigation');return true;
  }
  if(observe){
   viewCampaignMap(state);ui.observedBattleId=record.id;ui.navigationContinue='observe:'+record.id;
   ui.paused=true;ui.modal=null;ui.battlePanel=null;ui.mapObject=null;detailPanels.clear();save();render();return true;
  }
 }
 if(action==='city-budget-reset'){delete ui.cityBudgetDrafts?.[el.dataset.city];renderModal();return true;}
 if(action==='campaign-confirm-action'){const q=restoreCampaignConfirmation();if(!q)return true;return handleCampaignAction(q.action,{dataset:{...q.data,confirmed:'true'}});}
 if(action==='office-review'){
  ui.petitioner=el.dataset.id;openModal('office-review');return true;
 }
 if(action==='office-answer'){
  if(el.dataset.confirmed!=='true'){
   const q=officeConfirmation(state,el.dataset);
   if(q.error){toast(q.error,'error');return true;}
   ui.pendingAction={action,...q,returnContext:detailContext()};openModal('campaign-confirmation');return true;
  }
  const error=respondToOffice(state,el.dataset);
  if(error){toast(error,'error');return true;}
  save();openModal('faction-directory');renderMapUI();toast('已答复请命');return true;
 }
 if(action==='payroll-grade'||action==='payroll-repay'){
  const q=payrollConfirmation(state,action,el.dataset);
  if(q.error){toast(q.error,'error');return true;}
  if(el.dataset.confirmed!=='true'){
   ui.pendingAction={action,...q,returnContext:detailContext(),returnSource:isObjectDetail(ui)?detailPanels.returnContext():null};
   openModal('campaign-confirmation');return true;
  }
  if(q.data.amount!==el.dataset.amount||q.data.previous!==el.dataset.previous){toast('薪册已变动，请重新核对','error');return true;}
  const error=action==='payroll-grade'?changeOfficerGrade(state,q.data.id,q.data.grade):repayPayroll(state,q.data.city);
  if(error){toast(error,'error');return true;}
  save();detailPanels.refreshSource();renderMapUI();toast(action==='payroll-grade'?'已调整官阶':'本城欠薪已补清');return true;
 }
 if(['campaign-defense-relinquish','personnel-release','personnel-ransom'].includes(action)&&el.dataset.confirmed!=='true'){
  if(state.campaign.allAI){toast('观战时无法下令');return true;}
  const r=action==='campaign-defense-relinquish'?battleRecord(state,el.dataset.battle):null,p=state.campaign.domestic.people.find(p=>p.id===el.dataset.id&&p.status==='CAPTIVE');
  if(!r&&!p)return true;
  const name=r?mapNode(state,r.cityId)?.name:p.unit.name;
  ui.pendingAction={action,data:{id:el.dataset.id,battle:el.dataset.battle},returnContext:detailContext(),returnSource:isObjectDetail(ui)?detailPanels.returnContext():null,title:(r?'放弃守城':action==='personnel-ransom'?'赎回':'释放')+' · '+name,consequence:r?`${name}将交给敌军。`:action==='personnel-ransom'?`支付 ${ransomCost(p)} 金，${name}获释后沿路返城。`:`${name}将获释返城，不能撤销。`};
  openModal('campaign-confirmation');return true;
 }
 if(action==='city-budget-save'){
  const id=el.dataset.city,fields=[...document.querySelectorAll('[data-city-budget-key]')].filter(input=>input.dataset.cityBudgetId===id);
  const city=state.cities.find(c=>c.id===id);
  if(!city||fields.length!==2)return true;
  // Stage both fields together. setCityBudget only writes to this city's budget.
  const draft={...city,budget:{...city.budget}},preview={...state,cities:state.cities.map(c=>c===city?draft:c)};
  for(const input of fields){const error=input.value.trim()===''||setCityBudget(preview,id,input.dataset.cityBudgetKey,Number(input.value));if(error){input.setAttribute('aria-invalid','true');toast('保留金粮须为允许范围内的非负整数','error');input.focus();return true;}}
  city.budget=draft.budget;ui.cityBudgetDrafts??={};delete ui.cityBudgetDrafts[id];
  save(true,{refreshMap:false,confirmation:'预算已保存'});detailPanels.refreshSource();renderMapUI();return true;
 }
 if(action==='bandit-open'){ui.banditCamp=el.dataset.camp;openModal('bandit-camp');return true;}
 if(action==='observer-next'){const factions=campaignFactions(state.campaign);const error=setObserverFaction(state,factions[(factions.indexOf(playerFaction(state))+1)%factions.length]);if(error)toast(error,'error');else{ui.city=playerHome(state);ui.army=null;ui.mapObject=null;ui.mapFocusKey=null;}save();render();return true;}
 if(state.campaign.allAI&&/^(campaign-pick|campaign-order|campaign-command|campaign-clear-governor|campaign-project|campaign-relief|campaign-create-army|campaign-transfer|campaign-defense-|city-idle-assign|domestic-dismiss|domestic-assign|domestic-auto|domestic-proposal-|faction-priority-|faction-appoint|scout-|diplomacy-|treasure-grant|treasure-equip|treasure-store|treasure-remove|march-mode-|interruption-)/.test(action)){toast('观战时无法下令');return true;}
 if(action==='activity-alert-record'){const node=state.campaign.activity.nodes.find(n=>n.id===el.dataset.node);if(!node||node.faction!==playerFaction(state))return true;ui.activityRecord={nodeId:node.id,beforeDay:node.day,returnModal:ui.modal};openModal('activity-record');return true;}
 if(action==='harvest-toggle'){
   ui.foldedHarvest=el.dataset.receipt||null;
   renderMapUI();document.querySelector('[data-action="harvest-toggle"]')?.focus({preventScroll:true});return true;
  }
  if(action==='harvest-review'){const receipt=state.campaign.activity.nodes.find(n=>n.id===el.dataset.node&&n.phase==='harvest'&&n.faction===playerFaction(state));if(!receipt)return true;ui.harvestReviewId=receipt.id;ui.paused=true;openModal('harvest-review');return true;}
 if(action==='reward-show-building'){
  const node=state.campaign.activity.nodes.find(n=>n.id===el.dataset.node&&n.faction===playerFaction(state)),reward=node?.result?.reward,site=reward?.kind==='building'?mapNode(state,reward.siteId):null;if(!site)return true;
  ui.rewardMapView=Object.fromEntries(['city','strategyTab','mapObject','mapPanelOpen','mapDirectoryOpen','mapFocusKey','mapCameraManual','strategicMapView'].map(key=>[key,ui[key]]));
  const bounds=$('.national-world')?.getBoundingClientRect();
  ui.rewardMapReport=ui.modal;ui.paused=true;ui.city=site.id;ui.strategyTab='city';ui.mapObject=null;ui.mapPanelOpen=false;ui.mapDirectoryOpen=false;ui.mapFocusKey='place:'+site.id;ui.mapCameraManual=true;
  ui.strategicMapView=reportBuildingView(site,reward,bounds?.width&&bounds.height?bounds:{width:innerWidth,height:innerHeight});
  ui.modal=null;renderMapUI();
  requestAnimationFrame(()=>{
   if(!ui.rewardMapReport||ui.modal||ui.city!==site.id)return;
   const target=$(`[data-scene-city="${CSS.escape(site.id)}"] [data-city-building="${CSS.escape(reward.buildingKey)}"]`);
   if(target&&cityVisible(state,site.id))target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
   else toast('暂时无法查看该设施，已定位到建设地点');
  });return true;
 }
 if(action==='reward-return-report'){const target=ui.rewardMapReport,view=ui.rewardMapView;ui.rewardMapReport=null;ui.rewardMapView=null;if(view)Object.assign(ui,view);if(target)openModal(target);renderMapUI();return true;}
 if(action==='grain-source'&&ui.modal==='grain-relief'){
  selectGrainSource(state,ui.grainRelief,el.dataset.town);renderModal();return true;
 }
 if(action==='grain-send'&&ui.modal==='grain-relief'){
  const {error,command}=reliefCommand(state,ui.grainRelief);
  if(error){toast(error,'error');ui.grainRelief=openGrainRelief(state,ui.grainRelief.target);renderModal();}
  else submitStrategicOrder(command);
  return true;
 }
 if(action==='domestic-alert-city'){
  if(!isPlanning(state)){openMapInspection('city',el.dataset.town);return true;}
  if(el.dataset.shortage==='grain'&&!state.campaign.allAI&&!state.finished){
   const dest=state.cities.find(c=>c.id===el.dataset.town&&c.owner===playerFaction(state));
   if(!dest){toast('收粮据点已不可用','error');return true;}
   ui.commandReturn=null;ui.officerPick=null;ui.grainRelief=openGrainRelief(state,dest.id);
   openModal('grain-relief');return true;
  }
  acknowledgeDomesticAlerts(state,ui.domesticAlertIds||[]);ui.domesticAlertIds=[];ui.paused=true;ui.city=el.dataset.town;ui.mapCameraManual=false;ui.mapObject=null;ui.modal='city-domestic';saveCurrent();renderMapUI();return true;
 }
 if(action==='map-object-close'){closeMapObjectCard();return true;}
 if(action==='map-object-manage'){if(el.dataset.kind==='army'){ui.army=el.dataset.id;ui.strategyTab='army';}else if(el.dataset.kind==='city'){ui.city=el.dataset.id;ui.strategyTab='city';}ui.mapSupplyArmy=el.dataset.kind==='army'?el.dataset.id:null;leaveDetailForMapManagement();ui.mapObject=null;ui.mapPanelOpen=true;renderMapUI();return true;}
 if(action==='city-domestic'){ui.city=el.dataset.town||ui.city;ui.mapObject=null;openModal('city-domestic');return true;}
 if(action==='combat-page'){switchCombatPage(el);return true;}
 if(['army','split','merge','recruit'].includes(action)&&selectedArmy()&&!state.battle){ui.militaryFlow=newMilitaryFlow(state,selectedArmy().id,action==='army'?'purpose':action);ui.militaryReturn=null;openModal('military-flow');return true;}
 if(action==='military-purpose'){ui.militaryFlow=newMilitaryFlow(state,ui.militaryFlow.armyId,el.dataset.kind);renderModal();return true;}
 if(action==='military-detail'){ui.militaryReturn=ui.modal;ui.inspectUnit=el.dataset.id;ui.inspectBattleId=el.dataset.battle||null;openModal('unit-stats');return true;}
 if(action==='military-cancel'){ui.militaryReturn=null;ui.militaryFlow=null;ui.encounterFlow=null;ui.modal=null;renderMapUI();return true;}
 if(action==='military-back'||action==='military-next'){
  const p=ui.militaryFlow,steps=militarySteps(p),next=steps.indexOf(p.step)+(action==='military-next'?1:-1);
  if(p.step==='select'&&action==='military-next'){
   const a=state.armies.find(a=>a.id===p.armyId),units=a.units.filter(u=>p.selected.includes(u.id));
   if(p.kind==='split'){if(!units.length||units.length===a.units.length||!units.some(u=>u.troops>0)||!a.units.some(u=>!p.selected.includes(u.id)&&u.troops>0)){toast('两支军团都须保留有兵力的部队');return true;}for(const role of ['leader','advisor'])if(!units.some(u=>u.id===p.roles[role]))p.roles[role]=units[0].id;}
   else {const result=previewMilitaryFlow(state,p);if(result.error){toast(result.error,'error');return true;}}
  }
  if(next>=0&&next<steps.length){p.step=steps[next];if(p.step==='commanders')setCombatPage('combat-本军','appointments');}renderModal();return true;
 }
 if(action==='military-confirm'){const kind=ui.militaryFlow.kind,result=previewMilitaryFlow(state,ui.militaryFlow);if(result.error){toast(result.error,'error');return true;}state=result.state;ui.army=result.army.id;ui.militaryFlow=null;ui.modal=null;save();render();if(kind==='recruit'){
   const count=Object.values(result.reinforcements).filter(men=>men>0).length;
   toast(`${result.army.name} · ${count} 队补入 ${integerText(result.men)} 人，消耗 ${integerText(result.gold)} 金`);
  }else toast(`${result.army.name}：已${({adjust:'调整编制',split:'拆分军团',merge:'合并军团'})[kind]} · ${formedUnitCount(result.army.units)} 队`);
  return true;}
 if(['campaign-manual','campaign-auto','campaign-prepare','encounter-select'].includes(action)||action==='campaign-focus'&&battleRecord(state,el.dataset.battle)?.awaiting){
  const r=battleRecord(state,el.dataset.battle||el.dataset.id);
  if(!r?.awaiting||!canCommandCampaignBattle(state,r)){toast('只能指挥己方参战的战场','error');return true;}
  ui.encounterFlow={id:r.id,step:0,control:action==='campaign-auto'?'auto':'manual'};ui.city=r.cityId;ui.paused=true;openModal('encounter-flow');return true;
 }
 if(action==='encounter-next'||action==='encounter-back'){ui.encounterFlow.step+=action==='encounter-next'?1:-1;renderModal();return true;}
 if(action==='encounter-confirm'){const p=ui.encounterFlow,error=chooseEncounter(state,p.id,p.control==='manual');if(error){toast(error,'error');return true;}ui.paused=true;ui.modal=null;ui.encounterFlow=null;ui.battlePanel=null;save();render();return true;}
 if(action==='personnel-ransom'||action==='personnel-release'){
  const ransom=action==='personnel-ransom',name=state.campaign.domestic.people.find(p=>p.id===el.dataset.id)?.unit.name,error=releaseCaptive(state,el.dataset.id,{ransom});
  if(error)toast(error,'error');else{
   const detail=detailContext(),source=detailPanels.returnContext();detailPanels.clear();
   if(source){restoreDetailSource(source);renderModal();if(ransom)restoreDetailSource(detail);}
   else if(!ransom&&ui.modal==='campaign-info')ui.modal=ui.infoReturn||null;
   if(ransom&&ui.infoView?.type==='custody')ui.infoView=ui.infoHistory.pop()||{type:'officer',id:el.dataset.id,objectOnly:true};
   save();render();toast(`${name}${ransom?'已赎回':'已释放'}`);
  }return true;
 }
  let error=null;
  if(action==='map-quick-open'){ui.mapQuickKind=el.dataset.kind;ui.mapDirectoryOpen=true;ui.mapPanelOpen=false;ui.mapObject=null;renderMapUI();return true;}
  if(action==='map-city-filter'){ui.mapCityFilter=el.dataset.filter==='idle'?'idle':'all';ui.mapQuickResetScroll=true;renderMapUI();return true;}
  if(action==='city-idle-assign'){const c=state.cities.find(c=>c.id===el.dataset.town&&c.citySize!=='small'&&c.owner===playerFaction(state));if(!c){renderMapUI();return true;}ui.city=c.id;ui.strategyTab='city';ui.mapFocusKey=null;ui.mapPanelOpen=false;ui.mapObject=null;ui.paused=true;ui.modal='city-domestic';renderMapUI();return true;}
  if(action==='map-quick-manage'){ui.mapDirectoryOpen=false;ui.mapPanelOpen=true;ui.strategyTab=el.dataset.kind;if(el.dataset.kind==='city')ui.city=el.dataset.id;else ui.army=el.dataset.id;ui.mapSupplyArmy=el.dataset.kind==='army'?el.dataset.id:null;ui.mapFocusKey=null;renderMapUI();return true;}
  if(action==='map-quick-select'){
   const kind=el.dataset.kind,row=factionDirectoryRows(state,kind).find(r=>String(r.id)===el.dataset.id);if(!row){renderMapUI();return true;}
   if(kind==='city'||kind==='army'){openMapObjectCard(kind,row.id,el,null,{keepDirectory:true});return true;}
   ui.directoryBattle=row.id;
   ui.strategyTab=kind;ui.mapDirectoryOpen=true;ui.mapPanelOpen=false;ui.mapObject=null;ui.mapFocusKey=null;if(kind==='army')switchMapInspection(kind,row.id);renderMapUI();return true;
  }
  if(action==='officer-directory-tab'){ui.factionDirectories.officer.tab=el.dataset.tab;renderModal();return true;}
  if(action==='directory-back'){if(detailPanels.hasSource)closeModal();else openModal('faction-directory');return true;}
  if(action==='faction-directory'){
   const kind=el.dataset.kind;if(!FACTION_DIRECTORIES[kind])return true;
   ui.factionDirectoryKind=kind;ui.factionDirectories??={};const filter=ui.factionDirectories[kind]??={};
   if(kind==='officer'&&el.hasAttribute('data-petitions'))Object.assign(filter,{tab:'payroll',query:'诉求'});
   openModal('faction-directory');return true;
  }
  if(action==='faction-object'){
   const kind=el.dataset.kind,id=el.dataset.id;if(!factionDirectoryRows(state,kind).some(r=>String(r.id)===id)){toast('对象已不在本势力名册');renderModal();return true;}
   if(isPlanning(state)&&(kind==='city'||kind==='army')){if(kind==='city')ui.city=id;else ui.army=id;ui.mapSupplyArmy=kind==='army'?id:null;ui.strategyTab=kind;ui.mapFocusKey=null;ui.mapPanelOpen=true;ui.mapDirectoryOpen=false;ui.mapObject=null;ui.modal=null;renderMapUI();return true;}
   if(kind==='battle'){ui.directoryBattle=state.campaign.battles.find(r=>String(r.id)===id).id;openModal('faction-battle');return true;}
   // Keep the exact filtered order, including the separately sorted payroll.
   const roster=kind==='officer'&&el.closest('.officer-directory');
   const rosterIds=roster?Array.from(roster.querySelectorAll('[data-action="faction-object"][data-kind="officer"]'),button=>button.dataset.id):undefined;
   ui.infoReturn='faction-directory';ui.infoHistory=[];ui.infoView={type:kind,id,objectOnly:true,rosterIds,page:kind==='officer'?({abilities:'基本',aptitudes:'兵种适性',traits:'特性',bonds:'羁绊',tactics:'战法',stratagems:'军略'}[ui.factionDirectories.officer.tab]||'基本'):undefined};openModal('campaign-info');return true;
  }
  if(action==='scout-report'){ui.scoutReport={task:el.dataset.task,key:el.dataset.key};openModal('scout-report');return true;}
  if(action==='scout-choose'&&ui.modal==='scouting'&&isPlanning(state)){
   const {field,id}=el.dataset,p=ui.scout;
   if(field==='officer'){
    if(!scoutSelection(state,p).candidates.some(o=>o.unit.id===id))return true;
    selectScoutField(p,field,id);renderModal();
   }else pickScoutPoint(p,id);
   const next=$('.scout-options button')||$('.scouting-screen [data-action="scout-dispatch"]:enabled');
   next?.focus({preventScroll:true});
   next?.scrollIntoView({block:'nearest'});
   return true;
  }
  if(action==='scout-open'){
   if(!isPlanning(state)){
    const scout=scoutAssignments(state).find(t=>String(t.id)===el.dataset.scoutTask&&t.faction===playerFaction(state));
    if(scout)openMapInspection('scout',scout.officerId);
    return true;
   }
   if(ui.modal!=='scout-report'){
    const task=el.dataset.action==='opening-scout'&&scoutAssignments(state).find(t=>t.faction===playerFaction(state));
    ui.scout=task?{city:task.homeCity,dispatched:task.id}:{city:el.dataset.town||null};
   }
   openModal('scouting');return true;
  }
  if(action==='scout-dispatch'){ui.commandReturn='scouting';submitStrategicOrder({kind:'scout',cityId:ui.scout.city,officerIds:[ui.scout.officer],target:ui.scout.target,route:scoutSelection(state,ui.scout).route});return true;}
  if(action==='scout-recall'){const error=recallScout(state,el.dataset.officer);if(error)toast(error,'error');else{save();if(ui.modal==='scouting')renderModal();else render();}return true;}
  if(action==='campaign-battles'){openModal(action);return true;}
  if(action==='info-menu-scope'){ui.infoScope=el.dataset.scope;renderModal();return true;}
  if(action==='info-reference'){ui.textDetails=el.dataset.kind==='bond'?bondOverview():abilityOverview(el.dataset.kind);ui.textDetailsTab=0;renderModal();return true;}
  if(action==='info-menu-list'){ui.infoReturn='info-menu';selectInfoDirectory(ui,el.dataset.kind,ui.infoScope||'self');openModal('campaign-info');return true;}
  if(action==='campaign-info'){ui.mapObject=null;openModal('info-menu');return true;}
  if(action==='campaign-info-detail'){ui.mapObject=null;
   if(ui.modal==='campaign-info'&&ui.infoView?.type==='officer'&&el.dataset.kind==='officer'&&el.dataset.id===ui.infoView.id){
    ui.infoView.page='基本';renderModal();return true;
   }
   rememberInfoDirectory(ui);
   const objectOnly=action==='campaign-info-detail'&&(ui.modal!=='campaign-info'||ui.infoView?.objectOnly);
   if(ui.modal!=='campaign-info')ui.infoReturn=ui.modal;
   if(ui.modal==='campaign-info')ui.infoHistory.push({...ui.infoView});else ui.infoHistory=[];
   ui.infoView={scope:ui.infoView?.scope,type:el.dataset.kind||'city',id:el.dataset.id||null,page:el.dataset.page,query:'',objectOnly};openModal('campaign-info');return true;
  }
  if(action==='campaign-info-page'){ui.infoView.page=el.dataset.page;renderModal();return true;}
  if(action==='campaign-activity-page'){if(ui.modal==='activity-record')ui.activityRecord.beforeDay=Number(el.dataset.day);else{ui.infoView.activityBefore=Number(el.dataset.day);ui.infoView.page='当前动态';}renderModal();return true;}
  if(action==='campaign-info-peer'){
   if(!ui.infoView?.rosterIds?.includes(el.dataset.id))return true;
   ui.infoView={...ui.infoView,id:el.dataset.id,activityBefore:undefined};renderModal();return true;
  }
  if(action==='campaign-info-back'){if(!ui.infoHistory.at(-1)?.id&&detailPanels.hasSource){closeModal();return true;}ui.infoView=ui.infoHistory.pop()||{type:'city'};renderModal();return true;}
  if(action==='campaign-info-home'&&detailPanels.hasSource){closeModal();return true;}
  if(action==='campaign-info-tab'||action==='campaign-info-home'||action==='campaign-info-scope'){selectInfoDirectory(ui,el.dataset.kind||ui.infoView.type,el.dataset.scope||ui.infoView.scope);renderModal();return true;}
  if(action==='campaign-info-clear'){ui.infoView.query='';renderModal();document.querySelector('#campaign-info-query')?.focus({preventScroll:true});return true;}
  if(action==='campaign-order-choice'){submitStrategicOrder(ui.interruption.command,el.dataset.choice);return true;}
  if(action==='campaign-order-stop'||action==='campaign-order-now'){
   const stop=action==='campaign-order-stop'?{officerId:el.dataset.officer,actionId:Number(el.dataset.work)}:null;
   const result=executePendingOrder(state,Number(el.dataset.order),stop);
   if(result.error){toast(result.error,'error');return true;}
   save();render();
   toast(result.applied?'命令已执行':result.returning?'已下令折返，待武将返城后执行':'已中止该武将的事务，继续等待');
   return true;
  }
  if(action==='campaign-cancel-order'){
   if(cancelPlayerOrder(state,Number(el.dataset.order))){save();render();}
   return true;
  }
  if(action==='campaign-city-personnel'||action==='campaign-personnel'&&el.dataset.town){ui.personnelCity=el.dataset.town;ui.cityPersonnelFilters??={};ui.personnel=ui.cityPersonnelFilters[ui.personnelCity]??={};ui.personnelReturn=null;openModal('city-personnel');return true;}
  if(action==='campaign-personnel'){ui.personnel=ui.factionPersonnelFilter??={};ui.personnelReturn=null;openModal('campaign-personnel');return true;}
  if(action==='campaign-candidate-focus'){ui.officerPick.focused=el.dataset.officer;renderModal();return true;}
  if(action==='campaign-unit-detail'){ui.commandInspect=ui.modal==='campaign-picker';ui.personnelReturn=ui.commandInspect?'campaign-picker':null;ui.inspectUnit=el.dataset.officer||el.dataset.id;openModal('unit-stats');return true;}
  if(action==='campaign-person-detail'){
   ui.personnelReturn=['campaign-picker','campaign-personnel','city-personnel','city-domestic','domestic-direction','assignment-picker'].includes(ui.modal)?ui.modal:null;
   openOfficerInspection(el.dataset.officer);return true;
  }
  if(action==='campaign-person-back'){
   if(ui.modal==='campaign-info'&&ui.infoReturn==='unit-stats'){
    ui.commandInspect=ui.infoView.commandInspect;openModal('unit-stats');
   }
   else if(ui.modal==='campaign-info'||detailPanels.hasSource)closeModal();
   else openModal(ui.personnelReturn||'campaign-personnel');
   return true;
  }
  if(action==='campaign-defense-prepare'){const r=battleRecord(state,el.dataset.battle);if(!canPrepareSiegeDefense(state,r)){toast('没有可临时编制的武将，请使用现有守军进入战前准备');return true;}ui.encounterFlow??={id:r.id,step:1,control:'manual'};ui.commandReturn='encounter-flow';ui.officerPick=newCommand(state,'defense',r.cityId);ui.officerPick.battleId=r.id;ui.personnel={city:r.cityId};openModal('campaign-picker');return true;}
  if(action==='campaign-defense-auto'){
   const result=prepareAutoSiegeDefense(state,el.dataset.battle);if(result.error){toast(result.error,'error');return true;}
   state=result.state;ui.encounterFlow={id:el.dataset.battle,step:1,control:ui.encounterFlow?.control||'manual'};ui.modal='encounter-flow';ui.paused=true;save();render();return true;
  }
  if(action==='campaign-defense-relinquish'){
   const error=relinquishSiegeDefense(state,el.dataset.battle);if(error){toast(error,'error');return true;}
   ui.encounterFlow=null;ui.modal=activeBattles(state).some(r=>r.awaiting)?'campaign-encounters':null;ui.paused=true;save();render();return true;
  }
  if(activeScoutDraft()&&['scout-via','scout-undo','scout-reselect','route-reset'].includes(action)){
   const draft=activeScoutDraft();
   if(action==='scout-via'){pickScoutPoint(draft,el.dataset.id);return true;}
   if(action==='scout-undo')undoScoutRoute(draft);
   else changeScoutRoute(draft,{target:action==='scout-reselect'?null:draft.target,route:null,waypoints:[]});
   renderModal();return true;
  }
  if(action==='route-reset'){
   if(ui.officerPick?.destination)selectCommandPoint(state,ui.officerPick,ui.officerPick.destination,{resetRoute:true});
   renderModal();return true;
  }
  if(action==='march-mode-open'){if(el.dataset.army)ui.army=el.dataset.army;const a=selectedArmy();if(a){ui.marchArmy=a.id;ui.marchChoice=a.marchMode||'normal';openModal('march-mode');}return true;}
  if(action==='march-mode-select'){ui.marchChoice=el.dataset.mode;renderModal();return true;}
  if(action==='march-mode-confirm'){const error=setArmyMarchMode(state,ui.marchArmy,ui.marchChoice);if(error)toast(error,'error');else {ui.modal=null;save();}render();return true;}
  if(action==='domestic-direction-open'){const c=state.cities.find(c=>c.id===el.dataset.town);if(c?.owner!==playerFaction(state)||!DIRECTIONS[el.dataset.direction])return true;ui.city=c.id;ui.domesticDirection=el.dataset.direction;openModal('domestic-direction');return true;}
  if(action==='campaign-order-hold'){
   const a=state.armies.find(a=>a.id===(el.dataset.army||ui.army)&&!a.disbanded&&a.faction===playerFaction(state));
   if(!a||!isPlanning(state)||armyBattle(state,a.id))return true;
   if(el.dataset.confirmed!=='true'){
    ui.pendingAction={action,data:{army:a.id},returnContext:detailContext(),returnSource:isObjectDetail(ui)?detailPanels.returnContext():null,title:'驻守',consequence:`${a.name}将就地驻守，取消原行军安排，继续消耗粮草。`};
    openModal('campaign-confirmation');return true;
   }
   ui.army=a.id;ui.mapObject=null;submitStrategicOrder({kind:'hold',armyId:a.id});return true;
  }
  if(action==='campaign-pick'||action==='campaign-order'){
   if(el.dataset.vacancy){openVacancy(el.dataset.vacancy);return true;}
   if(el.dataset.task==='domestic'&&el.dataset.direction&&ui.modal!=='domestic-direction'){ui.city=el.dataset.town;ui.domesticDirection=el.dataset.direction;openModal('domestic-direction');return true;}
   ui.commandReturn=['city-domestic','domestic-direction','assignment-picker','office-review'].includes(ui.modal)?ui.modal:null;ui.mapObject=null;
   if(action==='campaign-order'&&el.dataset.army)ui.army=el.dataset.army;
   const a=action==='campaign-order'?selectedArmy():null;
   ui.officerPick=newCommand(state,a?'march':el.dataset.task,a?.location||el.dataset.town,{direction:el.dataset.direction,armyId:a?.id});
   if(el.dataset.banditTarget){ui.officerPick.destination=el.dataset.banditTarget;ui.officerPick.contextDestination=el.dataset.banditTarget;ui.officerPick.banditTarget=ui.banditCamp;}
   ui.personnel={city:ui.officerPick.city};ui.personnelReturn=null;openModal('campaign-picker');return true;
  }
  if(action==='campaign-selection-remove'){
   const p=ui.officerPick;if(p?.step!=='unit-select'||!p.selected.includes(el.dataset.id))return true;
   const index=p.selected.indexOf(el.dataset.id);selectCommandOfficers(p,p.selected.filter(id=>id!==el.dataset.id));renderModal();
   const chips=[...document.querySelectorAll('[data-action="campaign-selection-remove"]')];
   (chips[Math.min(index,chips.length-1)]||document.querySelector('[data-command-army-unit]:not(:disabled)'))?.focus({preventScroll:true});return true;
  }
  if(action==='campaign-unit-choose'||action==='campaign-unit-picker-back'){ui.officerPick.choosingMain=action==='campaign-unit-choose';renderModal();return true;}
  if(action==='campaign-unit-disband'){const error=removeCommandUnit(state,ui.officerPick,el.dataset.id);if(error)toast(error,'error');renderModal();return true;}
  if(action==='campaign-unit-edit'||action==='campaign-unit-list'){const p=ui.officerPick;if(p.task==='expedition'&&p.step==='unit-select'){p.armySelection=[...p.selected];p.selected=[...(p.formationPool||[])];}Object.assign(p,{step:action==='campaign-unit-edit'?'formation':'unit-review',unitOfficer:el.dataset.id||null,choosingMain:false});renderModal();return true;}
  if(action==='campaign-unit-new'){const p=ui.officerPick;if(['unit-select','commanders','target','review'].includes(p.step)){p.armySelection=[...p.selected];if(p.formationPool)p.selected=[...p.formationPool];}Object.assign(p,{step:'formation',unitOfficer:null,choosingMain:false});renderModal();return true;}
  if(action==='campaign-command-cancel'){if(returnToPlanDirections())return true;pageGuides.opening.cancelled(ui.officerPick);ui.officerPick=null;ui.personnelReturn=null;ui.interruption=null;closeModal();return true;}
  if(action==='campaign-command-return'){if(ui.grainRelief){closeModal();return true;}ui.interruption=null;if(ui.officerPick)openModal('campaign-picker');else closeModal();return true;}
  if(action==='campaign-command-army'){const error=selectCommandArmy(state,ui.officerPick,el.dataset.army);if(error)toast(error,'error');renderModal();return true;}
  if(action==='campaign-command-direction'){
   if(ui.commandReturn==='turn-plan'){
    Object.assign(ui.officerPick,{direction:el.dataset.direction,step:'officers'});renderModal();return true;
   }
   ui.city=ui.officerPick.city;ui.domesticDirection=el.dataset.direction;ui.officerPick=null;ui.commandReturn=null;openModal('domestic-direction');return true;
  }
  if(action==='campaign-command-next'||action==='campaign-command-back'||action==='campaign-command-step'){
   const p=ui.officerPick,steps=commandSteps(p),index=steps.indexOf(p.step);
   if(action==='campaign-command-next'&&!commandCanAdvance(state,p))return true;
   if(action==='campaign-command-next'&&p.step==='formation'){p.selected=[...new Set([...p.selected,p.unitOfficer])];p.formationPool=[...p.selected];}
   const next=action==='campaign-command-step'?steps.indexOf(el.dataset.step):index+(action==='campaign-command-next'?1:-1);
   if(next>=0&&next<steps.length&&(action!=='campaign-command-step'||next<index)){if(p.step==='unit-select')p.armySelection=[...p.selected];if(steps[next]==='unit-select'&&index<next){p.formationPool=[...p.selected];if(p.armySelection)p.selected=p.armySelection.filter(id=>p.formationPool.includes(id)||state.cities.find(c=>c.id===p.city)?.units.some(u=>u.id===id));}if(['formation','unit-review'].includes(steps[next])&&p.formationPool)p.selected=[...p.formationPool];if(steps[next]==='commanders'){if(!p.selected.includes(p.leader))p.leader=rankOfficerCandidates(state,campaignOfficers(state).filter(r=>p.selected.includes(r.unit.id)).map(r=>r.unit),{task:'role',role:'leader',city:p.city})[0]?.unit.id;if(!p.selected.includes(p.advisor))p.advisor=rankOfficerCandidates(state,campaignOfficers(state).filter(r=>p.selected.includes(r.unit.id)).map(r=>r.unit),{task:'role',role:'advisor',city:p.city})[0]?.unit.id;}p.step=steps[next];if(p.step==='commanders')setCombatPage('combat-本军','appointments');renderModal();}return true;
  }
  if(action==='campaign-pick-confirm'){
   const p=ui.officerPick,rows=campaignOfficers(state),chosen=p?.selected||[];
   if(!p||(p.step!=='review'&&!(['domestic','governor'].includes(p.task)&&p.step==='officers')))return true;
   if(p.task==='expedition'){submitStrategicOrder({kind:'expedition',cityId:p.city,officerIds:p.selected,leader:p.leader,advisor:p.advisor,target:p.destination,...(p.banditTarget?{banditTarget:p.banditTarget}:{}),policy:p.policy,...(p.route?{route:p.route}:{}),formation:expeditionFormation(state,p)});return true;}
   if(p.task==='march'){submitStrategicOrder({kind:'march',armyId:p.armyId,target:p.destination,policy:p.policy,...(p.reverse?{reverse:true}:{}),...(p.route?{route:p.route}:{})});return true;}
   if(!chosen.length&&!p.disbandIds?.length)return true;
   error=chosen.map(id=>{const row=rows.find(r=>r.unit.id===id);return row?pickerReason(state,row,p.task==='draft'&&row.cityUnit?{...p,task:'defense'}:p):'武将已离开';}).find(Boolean);
   if(!error){
    if(p.task==='domestic'){submitStrategicOrder({kind:'assign',cityId:p.city,direction:p.direction,officerIds:chosen,adviceKey:p.adviceKey});return true;}
    else if(p.task==='governor')error=appointGovernor(state,p.city,chosen[0]);
    else if(p.task==='transfer'){submitStrategicOrder({kind:'transfer',cityId:p.city,officerIds:chosen,target:p.destination,cargo:p.cargo,relay:p.relay,cycles:p.cycles});return true;}
    else if(['draft','defense'].includes(p.task)){const result=prepareCommandFormation(state,p);error=result.error;if(!error){state=result.state;ui.city=p.city;ui.strategyTab='city';}}
   }
   if(error){toast(error,'error');return true;}
   ui.modal=ui.commandReturn==='turn-plan'?'turn-plan':p.task==='defense'&&ui.encounterFlow?'encounter-flow':null;ui.commandReturn=null;ui.officerPick=null;ui.personnelReturn=null;toast(p.task==='governor'?`${mapNode(state,p.city)?.name}：${rows.find(r=>r.unit.id===chosen[0])?.unit.name}任太守`:`${mapNode(state,p.city)?.name}：已更新编制 · ${mapNode(state,p.city)?.units.length} 队`);
   if(p.task==='governor')saveStaffChange(p.city,ui.modal==='turn-plan');else{save();render();}return true;
  }
  if(action==='campaign-clear-governor'){error=appointGovernor(state,el.dataset.town,null);if(error)toast(error,'error');else saveStaffChange(el.dataset.town);return true;}
  if(action==='map-panel-toggle'){ui.mapObject=null;ui.mapPanelOpen=!ui.mapPanelOpen;ui.mapDirectoryOpen=false;renderMapUI();return true;}
  if(action==='map-directory-toggle'){ui.mapObject=null;ui.mapDirectoryOpen=!ui.mapDirectoryOpen;renderMapUI();return true;}
  if(action==='campaign-tab'){ui.strategyTab=el.dataset.tab;renderMapUI();return true;}
  if(['faction-domestic','faction-diplomacy','diplomacy-preview','diplomacy-review'].includes(action)){
   ui.affairsQuery='';ui.affairsReturn=null;
   ui.diplomacyDetails=null;
   ui.diplomacyReviewId=action==='diplomacy-review'?Number(el.dataset.proposal):null;
   ui.diplomacyReportReturn=action==='diplomacy-review'?ui.modal:null;
   if(action==='diplomacy-review')ui.paused=true;
   ui.affairsTab=action==='faction-domestic'?'domestic':'diplomacy';
   openModal('campaign-affairs');
   if(ui.diplomacyReviewId)document.querySelector('.diplomatic-pending')?.scrollIntoView({block:'start'});
   return true;
  }
  if(el.closest?.('.diplomacy-panel')&&action.startsWith('diplomacy-'))captureDiplomacyForm();
  if(action==='diplomacy-goal'){const error=setDiplomaticGoal(state,document.querySelector('#diplomacy-goal').value,document.querySelector('#diplomacy-target').value||null);if(error)toast(error,'error');else save(true,{refreshMap:false,confirmation:'外交目标已保存'});renderModal();return true;}
  if(action==='diplomacy-budget'){const values=Object.fromEntries(['feeBudget','goldReserve','grainReserve','manpowerReserve'].map(k=>[k,Number(document.querySelector('#diplomacy-'+k).value)])),error=setDiplomaticBudget(state,values);if(error)toast(error,'error');saveCurrent();renderModal();return true;}
  if(action==='diplomacy-assign'||action==='diplomacy-assign-now'||action==='diplomacy-assign-after'){
   const direction=el.dataset.direction,id=el.dataset.officer||document.querySelector('#diplomacy-officer-'+direction)?.value;
   if(action==='diplomacy-assign'){captureDiplomacyForm();if(diplomaticSelection(state,ui.diplomacyForm,direction).officer?.unit.id!==id){toast('请选择派出城市和本城武将');return true;}}
   const result=assignDiplomat(state,id,direction,{choice:action==='diplomacy-assign-now'?'now':action==='diplomacy-assign-after'?'after':null});
   if(result.confirmation){ui.diplomaticInterruption=result.confirmation;openModal('diplomacy-interruption');return true;}
   if(result.error)toast(result.error,'error');else if(ui.diplomacyForm)delete ui.diplomacyForm['diplomacy-officer-'+direction];save();ui.modal='campaign-affairs';ui.affairsTab='diplomacy';render();if(result.changed)acknowledgeOfficer(id);return true;
  }
  if(action==='diplomacy-dismiss'){const error=dismissDiplomat(state,el.dataset.officer);if(error)toast(error,'error');save();if(ui.modal)renderModal();else render();return true;}
  if(action==='diplomacy-cancel-order'){const error=cancelDiplomaticOrder(state,Number(el.dataset.order));if(error)toast(error,'error');save();renderModal();return true;}
  if(['diplomacy-approve','diplomacy-renegotiate','diplomacy-reject'].includes(action)){
   const id=Number(el.dataset.proposal);
   const error=action==='diplomacy-approve'?approveDiplomaticProposal(state,id,Number(el.dataset.version)):decideDiplomaticProposal(state,id,action==='diplomacy-renegotiate'?'renegotiate':'reject');
   if(error){toast(error,'error');return true;}
   toast(action==='diplomacy-approve'?'我方已批准，双方同意后复核签署':action==='diplomacy-renegotiate'?'已要求重新交涉':'已否决提议');
   save();render();return true;
  }
  if(action==='domestic-proposals'){ui.domesticProposalDeferred=false;showDomesticReview('domestic-proposals');openModal('domestic-proposals');return true;}
  if(action==='domestic-keep'){
   const error=keepCityAppointment(state,el.dataset.officer);
   if(error)toast(error,'error');else save();
   renderModal();return true;
  }
  if(action==='domestic-governor-approval'){const c=state.cities.find(c=>c.id===el.dataset.city),enabled=!c?.domestic.approvalGovernor,error=setGovernorApproval(state,el.dataset.city,enabled);if(error)toast(error,'error');else toast(enabled?'已委托太守审批':'已收回审批委托');finishDomesticDecision();return true;}
  if(action==='domestic-proposal-approve-page'||action==='domestic-proposal-reject-page'){
   const approve=action==='domestic-proposal-approve-page',scope={cityId:el.dataset.city,actionKey:el.dataset.proposalAction};
   const offered=new Set((el.dataset.proposalIds||'').split(',').map(Number));
   const ids=visibleDomesticProposals(state,scope).map(a=>a.proposal.id).filter(id=>!approve||offered.has(id));
   let decided=0,firstError='';
   for(const id of ids){const error=decideDomesticProposal(state,id,approve);if(error)firstError||=error;else decided++;}
   const remaining=visibleDomesticProposals(state,scope).length;
   finishDomesticDecision();
   toast(`已${approve?'同意':'暂缓'} ${decided} 项${remaining?'，本页待处理 '+remaining+' 项':''}${firstError?'。'+firstError:''}`,firstError?'error':'order');return true;
  }
  if(action==='domestic-proposal-approve'||action==='domestic-proposal-reject'){const officer=pendingDomesticProposals(state).find(a=>a.proposal.id===Number(el.dataset.proposal))?.officerId,error=decideDomesticProposal(state,Number(el.dataset.proposal),action==='domestic-proposal-approve');if(error)toast(error,'error');finishDomesticDecision();if(!error&&action==='domestic-proposal-approve')acknowledgeOfficer(officer);return true;}

  if(action==='affairs-city'&&ui.modal==='campaign-affairs'&&ui.affairsTab==='domestic'){
   const city=state.cities.find(c=>c.id===el.dataset.town&&c.owner===playerFaction(state));
   if(city){ui.affairsReturn={city:ui.city};ui.city=city.id;openModal('city-domestic');}
   return true;
  }
  if(['faction-priority-first','faction-priority-up','faction-priority-down'].includes(action)){
   const direction=el.dataset.direction,i=domesticPriority(state).indexOf(direction);
   movePriority(direction,action==='faction-priority-first'?0:i+(action==='faction-priority-up'?-1:1),action);
   return true;
  }
  if(action==='faction-appoint'){
   if(el.dataset.confirmed!=='true'){
    const {changes,draft}=appointmentReview(state,hall);
    if(changes.length||draft){
     ui.pendingAction={action,data:{},returnContext:detailContext(),title:draft?'统一委任 · 核对拟案':'将打断已有安排',consequence:'统一委任将调整原有自动委任',changes,draft};
     openModal('campaign-confirmation');return true;
    }
   }
   const result=fillFactionAppointments(state);
   if(result.error){toast(result.error,'error');return true;}
   pageGuides.opening.appointed();
   toast(result.count?'已办理 '+result.count+' 项委任':'暂无可补的岗位');
   save();renderModal();return true;
  }
  if(action==='campaign-archive'){ui.snapshotReturn=ui.modal;ui.campaignHistory=el.dataset.battle;openModal('campaign-archive');return true;}
  if(action==='campaign-report'){
   const r=battleRecord(intelligenceWorld(state),el.dataset.battle);
   if(!r?.settled||!r.report)return true;
   ui.reportReturn=ui.modal;ui.campaignHistory=r.id;ui.paused=true;openModal('campaign-report');return true;
  }
  if(action==='campaign-replay'){const r=battleRecord(intelligenceWorld(state),el.dataset.battle);if(!r?.settled){toast('战斗结束后才能回放');return true;}ui.snapshotReturn=ui.modal;ui.campaignHistory=el.dataset.battle;ui.replayIndex=0;ui.replayPlaying=false;ui.paused=true;detailPanels.clear();ui.modal=null;renderModal();openModal('campaign-replay');return true;}

  if(action==='campaign-history'){ui.snapshotReturn=ui.modal;ui.campaignHistory=el.dataset.battle;ui.campaignSnapshotDay=null;ui.paused=true;openModal('campaign-history');return true;}
  if(action==='campaign-map'){viewCampaignMap(state);ui.observedBattleId=null;ui.paused=true;ui.navigationContinue=el.dataset.navigationConfirmed==='true'?'map':null;ui.modal=null;ui.strategyTab='battles';save();render();return true;}
  if(action==='campaign-begin'){
    ui.keptProposals?.clear();
    ui.domesticAlertDeferred=false;ui.domesticProposalDeferred=false;
    ui.lastTime=performance.now();
    if(!state.battle&&typeof Worker!=='undefined'){ui.paused=false;void calculateCampaign('begin');return true;}
    error=beginExecution(state);
    if(!error){
     ui.paused=false;if(state.battle)ui.lastTime=performance.now();
     presentDomesticAlerts();publishCampaignResult('begin',null,true);return true;
    }
  }
  else if(action==='campaign-run'){ui.domesticAlertDeferred=false;ui.domesticProposalDeferred=false;ui.paused=!ui.paused;ui.lastTime=performance.now();saveCurrent();renderMapUI();return true;}
  else if(action==='campaign-day'){
    ui.domesticAlertDeferred=false;ui.domesticProposalDeferred=false;
    ui.paused=true;
    if(state.battle&&isBattleCouncil(state.battle))error='请先确认部署';
    else if(isPlanning(state))error='请先点“进行”结束筹划';
    else if(!state.battle&&typeof Worker!=='undefined'){void calculateCampaign('day');return true;}
    else {advanceCampaignDay(state);mapMarchDay=state.campaign.day;ui.strategyTab=activeBattles(state).some(r=>r.awaiting)?'battles':ui.strategyTab;}
  }
  else if(action==='campaign-manual') {error=chooseEncounter(state,el.dataset.battle,true);ui.paused=true;ui.modal=null;ui.battlePanel=null;}
  else if(action==='campaign-auto'){error=chooseEncounter(state,el.dataset.battle,false);ui.modal=null;ui.paused=activeBattles(state).some(r=>r.awaiting);}
  else if(action==='reinforcement-continue'){const r=battleRecord(state,el.dataset.battle);if(!r||!canCommandCampaignBattle(state,r)){toast('只能指挥己方参战的战场','error');return true;}error=confirmReinforcementCouncil(r.battle);ui.modal=null;ui.paused=isPlanning(state)||activeBattles(state).some(r=>r.awaiting||r.battle.reinforcementCouncil);ui.lastTime=performance.now();}
  else if(action==='campaign-focus'){error=takeOverBattle(state,el.dataset.battle);ui.paused=true;ui.navigationContinue=!error&&el.dataset.navigationConfirmed==='true'?'battle:'+el.dataset.battle:null;ui.councilOpen=isReinforcementCouncil(state.battle);ui.modal=null;ui.battlePanel=null;}
  else if(action==='campaign-project')error=commissionProject(state,el.dataset.town,el.dataset.project);
  else if(action==='domestic-dismiss'){if(['city-domestic','domestic-direction','assignment-picker'].includes(ui.modal))ui.commandReturn=ui.modal;const row=campaignOfficers(state).find(r=>r.unit.id===el.dataset.officer);submitStrategicOrder({kind:'dismiss',cityId:state.campaign.domestic.assignments.find(a=>a.officerId===el.dataset.officer)?.cityId||row?.location,officerIds:[el.dataset.officer]});return true;}
  else if(action==='campaign-relief')error=relieveCity(state,el.dataset.town);
  else if(action==='campaign-create-army'){error=createCampaignArmy(state,el.dataset.town,[...document.querySelectorAll('[data-draft-officer]:checked')].map(x=>x.dataset.draftOfficer));if(!error){ui.army=state.armies.find(a=>a.location===el.dataset.town&&a.faction===playerFaction(state)&&!a.travel&&!a.route.length)?.id;ui.strategyTab='army';}}
  else if(action==='campaign-transfer'){const row=campaignOfficers(state).find(r=>r.unit.id===el.dataset.officer);submitStrategicOrder({kind:'transfer',cityId:state.campaign.domestic.assignments.find(a=>a.officerId===el.dataset.officer)?.cityId||row?.location,officerIds:[el.dataset.officer],target:document.querySelector('[data-transfer-target="'+el.dataset.officer+'"]').value});return true;}
  else return false;
  if(error)toast(error,'error');save();render();return true;
}
function runCampaignClock(){
  if(campaignRunner.busy)return;
  if(ui.mode==='lobby'||ui.paused||ui.modal||pageGuides.isOpen||document.hidden){ui.lastTime=performance.now();return;}
  if(turnStartPainted.has(state)){
   if(!turnStartPainted.get(state)||!automaticSnapshots.get(state)?.committed)return;
   turnStartPainted.delete(state);
  }
  if((isPlanning(state)&&!state.campaign.allAI)||state.finished){ui.paused=true;render();return;}
  if(state.battle&&battleFx?.isPresentationPlaying())return;
  if(state.battle?.result&&battleFx?.isBusy())return;
  // Map playback advances one day every three seconds; battle speed is local
  // to watching combat and must not accelerate marching after returning here.
  const observing=!!ui.observedBattleId,watching=!!state.battle||observing;
  const now=performance.now(),delay=watching?(battleFx?.stepDelay(COMBAT.stepMs)??COMBAT.stepMs/ui.speed):MAP_DAY_MS;
  if(now-ui.lastTime<delay)return;ui.lastTime=now;
  if(!watching&&typeof Worker!=='undefined'){void calculateCampaign('day');return;}
  const previous=state.battle,focusId=state.campaign.focusId,day=state.campaign.day;
  const result=watching?advanceCampaignStep(state):advanceCampaignDay(state);
  mapMarchDay=state.campaign.day;
  if(result.proposals)ui.domesticProposalDeferred=false;
  else if(result.appointments||result.paused||result.encounter||result.reinforcement||result.deployment||result.planning||(isPlanning(state)&&!state.campaign.allAI)||state.finished)ui.paused=true;
  const domesticAlert=presentDomesticAlerts();
  if(observing){
   const world=intelligenceWorld(state),r=activeBattles(world).find(r=>r.id===ui.observedBattleId);
   if(!r||isPlanning(state)||state.finished){
    ui.observedBattleId=null;ui.navigationContinue='map';save();render();return;
   }
   const canTakeOver=canCommandCampaignBattle(state,r);
   if(ui.paused||domesticAlert||canTakeOver!==!!$('[data-observed-battle] [data-action="campaign-focus"]')){save();render();return;}
   const view=observedBattleView(r),bar=$('#campaign-battle-bar');
   if(bar&&!bar.contains(document.activeElement))bar.outerHTML=campaignBattleBar(world,r);
   $('[data-observed-units]').innerHTML=view.units;
   $('[data-observed-summary]').textContent=view.summary;
   if(day!==state.campaign.day)save();
   return;
  }
  if(result.court||domesticAlert||previous!==state.battle||!state.battle||result.encounter||result.reinforcement){
   if(result.encounter||result.reinforcement)ui.strategyTab='battles';
   // A turn boundary can also clear the focus without ending the battle.
   const settledBattleId=previous?.result&&!state.battle?focusId:null;
   if(settledBattleId&&!ui.paused)ui.navigationContinue='map';
   render();
  }
  else updateBattle();
  if(result.court||day!==state.campaign.day||result.encounter||result.reinforcement||result.deployment||previous!==state.battle)save();
}

function campaignProgress(){
 const observerButton=$('[data-observed-battle] [data-action="campaign-run"]');
 if(observerButton)observerButton.textContent=ui.paused?'继续':'暂停';
 const running=$('.turn-seal');
 if(running){
  const turn=campaignTurnControl(state,ui);
  running.dataset.action=turn.action;running.dataset.running=String(turn.running);running.textContent=turn.label;
 }
 $('.world-turn')?.setAttribute('aria-busy',String(!!ui.campaignComputing));
 const map=$('.strategy-map-first');
 if(!map)return;
 const {running:mapRunning}=campaignTurnControl(state,ui);
 map.classList.toggle('map-paused',!mapRunning);
 map.classList.toggle('map-running',mapRunning);
 if(mapRunning){
  ui.mapObject=null;ui.mapSupplyArmy=null;ui.mapPanelOpen=false;ui.mapDirectoryOpen=false;
  map.classList.remove('panel-open','directory-open');
  map.querySelector('.map-object-menu')?.remove();
  map.querySelector('.army-supply-route')?.remove();
 }
 const navigation=map.querySelector('.faction-navigation');
 if(navigation)navigation.inert=mapRunning;
}
function publishCampaignResult(operation,source,persist,preparedRaw){
 const current=state;
 if(operation==='begin')turnStartPainted.set(current,false);
 if(persist)void save(true,{preparedRaw});
 const refresh=()=>{
  if(state!==current)return;
  if(source&&$('#app .map-camera-moving,#app [data-map-camera-moving="true"]')){setTimeout(refresh,100);return;}
  if(source)withIntelligenceQueries(state,()=>render(false,source));
  else render();
  if(operation==='begin')requestAnimationFrame(()=>requestAnimationFrame(()=>turnStartPainted.set(current,true)));
 };
 refresh();
}
async function calculateCampaign(operation){
 const source=state,day=source.campaign.day;ui.campaignComputing=true;campaignProgress();
 try{
  const computed=await campaignRunner.request({state:source,operation,prepareSave:true});
  if(!computed||state!==source)return;
  ui.campaignComputing=false;
  if(typeof computed.result==='string'&&computed.result){ui.paused=true;toast(computed.result,'error');campaignProgress();return;}
  if(source.campaign.openingScoutLesson===undefined&&computed.state.campaign.openingScoutLesson!==undefined){
   delete computed.state.campaign.openingScoutLesson;computed.saveRaw=undefined;
  }
  strategicVoice.continueWithState(state,computed.state);
  teamwork.continueWithState(state,computed.state);
  if(battleNotices.has(source))battleNotices.set(computed.state,battleNotices.get(source));
  state=computed.state;restoreHouses(state.campaign);const result=computed.result||{};
  // The running clock already started this interval when dispatching the day.
  // Don't add worker time to every step, or catch up after a long calculation.
  if(ui.paused||state.battle||operation==='day'&&performance.now()-ui.lastTime>=MAP_DAY_MS)ui.lastTime=performance.now();
  if(operation==='day')mapMarchDay=state.campaign.day;
  if(result.proposals)ui.domesticProposalDeferred=false;
  else if(result.appointments||result.paused||result.encounter||result.reinforcement||result.deployment||result.planning||(isPlanning(state)&&!state.campaign.allAI)||state.finished)ui.paused=true;
  if(result.encounter||result.reinforcement)ui.strategyTab='battles';
  presentDomesticAlerts();
  // Commit a completed day once. Camera movement may finish before its DOM patch.
  const persist=result.court||operation==='begin'||day!==state.campaign.day||result.encounter||result.reinforcement||result.deployment;
  publishCampaignResult(operation,source,persist,computed.saveRaw);
 }catch(error){ui.campaignComputing=false;ui.paused=true;console.error('Campaign calculation:',error);toast('今日进度已暂停，点“进行”重试','error');campaignProgress();}
}

document.addEventListener('visibilitychange', () => { if(state.campaign)ui.lastTime=performance.now();void audio.setHidden(document.hidden); if (document.hidden){clearTeamworkNotice();teamwork.read(state,{active:false});battleFx?.clearVoiceAudio();strategicVoice.read(state,{audible:false});saveOnBackground();} });
window.addEventListener('pagehide', () => {campaignRunner.destroy();archiveReader.destroy();battleFx?.clearVoiceAudio();strategicVoice.read(state,{audible:false});void audio.setHidden(true);saveOnBackground();});
window.addEventListener('pageshow', () => {if(!document.hidden)void audio.setHidden(false);});
if (!isNativeApplication()&&'serviceWorker' in navigator){navigator.serviceWorker.addEventListener('controllerchange',()=>{void audio.officerVoice.warmLibrary();},{once:true});navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(() => {});}
installNativeLifecycle({pauseAndSave({background=false}={}){
 ui.paused=true;battleFx?.clearVoiceAudio();strategicVoice.read(state,{audible:false});void audio.setHidden(true);
 return background?saveOnBackground():saveCurrent();
},back(){
 if(listDialog?.open){listDialog.close();return true;}
 if(sceneLoading.busy)return true;
 if(pageGuides.isOpen){pageGuides.close();return true;}
 const open=!!(ui.modal||ui.textDetails||ui.areaDraft||ui.mapObject||ui.deploymentSelection||ui.battlePanel);
 if(!open&&(practice||ui.mode==='lobby'&&ui.lobbyPage==='tutorial')){showLobby();return true;}
 if(open)document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 return open;
}}).catch(error=>console.error('Native lifecycle:',error));
// Art is optional. Refresh only presentation after each catalog becomes ready;
// rebuilding the page here would discard in-progress inputs and battle clocks.
const readyArtKinds=new Set();let artRefreshFrame=0;
function refreshReadyArt(kind){
 readyArtKinds.add(kind);if(artRefreshFrame)return;
 artRefreshFrame=requestAnimationFrame(()=>{
  artRefreshFrame=0;
  if(readyArtKinds.has('catalog')){
   audio.setLibrary(assetCatalog.music);audio.setVoiceLibrary(assetCatalog.voices);
   // Restoring a paused deployment can paint the procedural terrain before
   // images decode. Refresh just the field, without resetting the battle.
   const grid=$('#battle-board .hex-grid');
   if(state.battle&&grid){
    grid.outerHTML=hexBoard(state.battle);
    updateBattleAims($('#battle-board .hex-grid'),state.battle);
   }
  }
  for(const changed of readyArtKinds)document.dispatchEvent(new CustomEvent('sango-art-ready',{detail:changed}));
  readyArtKinds.clear();art.decorate();
  if(state.battle&&$('#battle-board')?.dataset.battleId===state.battle.id){
   patchMarkup($('#siege-terrain'),siegeTerrain(state.battle));decorateBattleBuildings($('#siege-terrain'));
   battleArt?.update(state.battle,{paused:ui.paused||!!ui.modal||isDeploying(state.battle),speed:ui.speed});battleFx?.invalidate();
  }
 });
}
const artReady=art.init({onChange:refreshReadyArt});
render();
if(loadWarning)toast(loadWarning,'error');

document.addEventListener('toggle',event=>{const key=event.target.dataset.cityDisclosure;if(key&&event.target.isConnected){ui.cityDisclosures||={};ui.cityDisclosures[key]=event.target.open;}},true);

function syncCouncilDraft(){
 const originals=state.campaign&&battleRecord(state,state.campaign.focusId)?.armies;
 syncCouncilDeployment(state,originals||state.armies);
}

document.addEventListener('dragend',()=>{ui.councilDrag=null;});
