import {battleDay} from '../player-time.mjs';
import {OFFICER_BANDS,loyaltyText} from '../officer-bands.mjs';
import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {nationalScenario} from '../national-scenarios.mjs';
// Real UI captures for the maintained action guide. Isolated browser contexts
// and labelled demonstration saves never touch a player's browser profile.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {newCampaign,appointGovernor,launchExpedition,serializeCampaign,beginExecution,advanceCampaignDay,advanceCampaignStep,activeBattles,chooseEncounter,validateCampaign,transferOfficer,disbandCityUnits,orderCampaignArmy} from '../strategic-campaign.mjs';
import {roadDistance} from '../strategic-movement.mjs';
import {assignDomestic,assignmentFor,cancelDomestic,ACTIONS,setDomesticAutoApprove,beginDomesticTurn} from '../domestic.mjs';
import {constructionProjectStatus} from '../domestic-feedback.mjs';
import {resolveTalentResignations} from '../talent-lifecycle.mjs';
import {scoutCandidates,scoutTargets,dispatchScout} from '../scouting.mjs';
import {updateVision} from '../strategic-vision.mjs';
import {COMMAND_RESOURCE} from '../engine.mjs';
import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
import {recordOfficerActivities} from '../officer-activity.mjs';
import {grainCapacity,syncResourceTotals} from '../city-resources.mjs';
import {updateCityBudgetAlerts} from '../city-budget.mjs';
import {chooseCommandTarget,chooseMapTarget,panMapTo} from './map-target-ui-helpers.mjs';
import {fieldFromCity,approachDestination,approachFieldContact,peacefulCities} from '../tests/helpers/field-campaign.mjs';
import {reinforcementCampaign} from '../tests/helpers/reinforcement-campaign.mjs';
import {rewardReportFixture} from './reward-report-fixture.mjs';
import {busyFixture} from '../tests/helpers/domestic-orders.mjs';
import {staffedCampaign} from '../tests/helpers/turn-planning.mjs';
import {setCityFocus,prepareCityAppointments,factionAppointmentChanges} from '../faction-affairs.mjs';
import {siegeMobilizationFixture} from '../tests/helpers/siege-mobilization.mjs';
import {treasureRecord,treasureOfficerRows} from '../treasures.mjs';
import {lordCity,diplomaticOfficerCandidates,assignDiplomat} from '../diplomacy.mjs';
import {proposeDiplomatic,untilDiplomatic,prepareGrainBuyer} from '../tests/helpers/diplomacy-campaign.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {preparePair} from './audit-battle-decisions.mjs';
import {hexCenter} from '../hex-grid.mjs';
import {captureScenarioDeployment} from '../scenario-deployment.mjs';
import {recordScenarioFrame} from '../campaign-recording.mjs';
import {syncCouncilDeployment} from '../battle-council.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {deployUnit,issueCommand,lockDeployment,stepBattle,settleBattle,validateSave} from '../engine.mjs';
import {settleCourt} from '../succession.mjs';
import {servingPeople,factionLord} from '../talent-core.mjs';
import {resolveOfficerLoss,officerLossResult,fateRoll,updateCaptives,ransomCost} from '../officer-fates.mjs';
import {endingCampaign} from '../tests/helpers/ending-campaign.mjs';
import {pendingArmyAppointments} from '../postbattle-appointments.mjs';
import {recommendArmyAppointments} from '../army-appointments.mjs';
import {setStatus} from '../tactics.mjs';

// Manual screenshots may be shipped with Windows. Keep /assets, disable
// external playtest overlays in this server and delegated capture groups.
process.env.SANGO_ART='off';

if(process.argv[2]==='desktop'){process.argv.push('--capture');await import('./verify-desktop-manual.mjs');process.exit(0);}
if(process.argv[2]==='navigation'){process.argv.push('--capture');await import('./verify-battle-navigation-ui.mjs');process.exit(0);}
if(process.argv[2]==='position-support'){process.argv.push('--manual');await import('./verify-position-support-ui.mjs');process.exit(0);}
if(process.argv[2]==='reserve-entry'){process.argv.push('--manual');await import('./verify-autochess-positioning-ui.mjs');process.exit(0);}
if(process.argv[2]==='replay'){process.argv.push('--capture');await import('./verify-campaign-replay-ui.mjs');process.exit(0);}
if(process.argv[2]==='scenario-editor'){process.argv.push('--manual');await import('./verify-scenario-editor-ui.mjs');process.exit(0);}
if(process.argv[2]==='scenario-opening'){process.argv.push('--manual');await import('./verify-scenario-opening-ui.mjs');process.exit(0);}
if(process.argv[2]==='s11-pursuits'){process.argv.push('--manual');await import('./verify-s11-ui.mjs');process.exit(0);}
if(process.argv[2]==='talent-subversion'){
 const capturePort=String(process.env.ACTION_GUIDE_PORT||4383),server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:capturePort},windowsHide:true,stdio:'pipe'});
 try{await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});process.env.GAME_URL=`http://127.0.0.1:${capturePort}`;process.argv.push('--manual');await import('./verify-talent-subversion-ui.mjs');}
 finally{server.kill();}process.exit(0);
}
const group=process.argv[2]||'civic',port=Number(process.env.ACTION_GUIDE_PORT)||4383,origin=`http://127.0.0.1:${port}`,out=process.env.ACTION_GUIDE_OUT||'docs/images/player-actions';
await mkdir(out,{recursive:true});await mkdir('outputs/action-guide',{recursive:true});
const manifestPath=`${out}/captures.json`,manifest=JSON.parse(await readFile(manifestPath,'utf8').catch(()=>'{}'));
 const files=['battle-onboarding.mjs','battle-help.mjs','page-guide-view.mjs','app.js','military-flow.mjs','city-budget.mjs','page-guides.mjs','strategic-command.mjs','battle-council.mjs','army-appointments-view.mjs','combat-comparison.mjs','status-display.mjs','battle-presentation.css','battle-labels.mjs','battle-health-view.mjs','battle-effects.mjs','battle-info.mjs','battle-inspection-view.mjs','art-battle.mjs','art-models.mjs','strategic.css','faction-directory.mjs','detail-panels.mjs','map-object-menu.mjs','strategic-workspace.css','management-ui.css','assignment-picker.mjs','scouting-view.mjs','diplomacy-view.mjs'];
files.push('ui-controls.mjs','ui-icons.mjs','ui-materials/menu-brush.svg','ui-materials/roundel.svg');
if(['diplomacy','diplomacyPanels','diplomacyOverview','diplomacyReplies','diplomacyRelations','submission'].includes(group))files.push('diplomatic-matrix.mjs','diplomacy.mjs','diplomatic-labels.mjs','diplomatic-access.mjs');
if(group==='submission')files.push('diplomatic-submission.mjs','submission-settlement.mjs','campaign-ending.mjs','campaign-ending-view.mjs','diplomatic-proposals.mjs','diplomatic-labels.mjs','diplomacy.mjs','data/design/diplomacy-rules.mjs');
if(group==='upgradeTraits')files.push('trait-display.mjs','ability-reference.mjs','campaign-info.mjs');
if(group==='court')files.push('court-view.mjs','succession.mjs','captive-affairs.mjs','court.css','officer-kinship.mjs','data/design/s11-kin.mjs','campaign-info.mjs','officer-fates.mjs','data/design/succession.mjs','talent-lifecycle.mjs','domestic-direction-view.mjs');
if(['revolt','appointments'].includes(group))files.push('officer-bands.mjs','officer-reactions.mjs','officer-strategy.mjs','data/design/talent-loyalty.mjs');
if(group==='revolt')files.push('officer-revolt.mjs','revolt-state.mjs','campaign-info.mjs','relationships.mjs','treasure-view.mjs','payroll-view.mjs','reward-presentation.mjs','data/design/talent-loyalty.mjs');
if(group==='navalRoster')files.push('combat-comparison.mjs','data/design/battle-maps.mjs','unit-stats.mjs','data/design/troops.mjs','aptitude-display.mjs','tactic-learning.mjs','data/design/officers.mjs','data/design/han-regional.mjs');
if(['payroll','talentPay','personnel','loyalty'].includes(group))files.push('officer-salaries.mjs','payroll-view.mjs','city-income.mjs','city-commitments.mjs','finance-view.mjs');
if(group==='system')files.push('audio.css','game-audio.mjs');
if(group==='peach')files.push('field-lesson.mjs','first-turn-lesson.mjs','opening-guide.mjs','page-guides.css','peach-tutorial.mjs','peach-tutorial.css','peach-battle.mjs','peach-affairs.mjs','campaign-worker.mjs','battle-presentation.css');
if(group==='quickStart')files.push('opening-guide.mjs','page-guide-targets.mjs','page-guides.css','campaign-lobby.mjs','national-lobby.mjs','historical-battle-library.mjs','campaign-lessons.mjs','strategic-hud.mjs','domestic-governance-view.mjs','reward-presentation.mjs');
if(['turnPlan','timing','scouting','cityDirectory','opening'].includes(group))files.push('strategic-hud.mjs','turn-planning.mjs','turn-plan-view.mjs','turn-planning.css','strategic-order-view.mjs');
if(['setup','briefing','configuration','refinements'].includes(group))files.push('roster-view.mjs','ui-icons.mjs','battle-briefing.mjs','custom-battle.mjs','battle-events.mjs','data/design/battle-events.mjs','data/design/battle-statuses.mjs','army-setup-view.mjs','scenario-setup.mjs','bond-display.mjs');
if(['selection','observer','setup','briefing'].includes(group))files.push('historical-battle-library.mjs','battle-environment-art.mjs','campaign-lobby.mjs','campaign-lobby.css','national-lobby.mjs','ui-materials/dawn-rider.webp','ui-materials/junlin-ink.webp');
if(['observer','selection','quickStart'].includes(group))files.push('ai-policy/faction-methods.mjs','strategic-hud.mjs');
if(['sceneArt','mapSelection'].includes(group))files.push('national-map-view.mjs','art-strategic-map.mjs','map-gpu-renderer.mjs','map-screen-labels.mjs','city-scene.mjs','city-scene.css','battle-environment-art.mjs','art-troop-models.mjs','battle-presentation.mjs','assets/manifest.json','troop-animation.mjs','battle-cinematic.mjs','battle-cast-animation.mjs','battle-signals.mjs','strategic-hud.mjs','metropolitan-map.mjs','ui-materials/dawn-rider.webp','ui-materials/hall.svg','ui-materials/scout.svg','ui-materials/treaty.svg','ui-materials/ritual.svg','ui-materials/standard.svg');
if(group==='treasures')files.push('treasures.mjs','treasure-view.mjs','treasure-battle.mjs','data/design/treasures.mjs','bond-state.mjs');
if(group==='treasure-editor')files.push('treasure-editor.mjs','treasure-editor.css','treasure-catalog.mjs','data/design/treasures.mjs');
if(group==='lessons')files.push('campaign-lessons.mjs','campaign-lobby.mjs','campaign-lobby.css','historical-battle-library.mjs','battle-report-view.mjs','battle-log.mjs','opening-scout-lesson.mjs','national-lobby.mjs','strategic-hud.mjs','scouting.mjs');
if(group==='interface')files.push('campaign-lobby.mjs','campaign-lobby.css','historical-battle-library.mjs','national-lobby.mjs','strategic-hud.mjs','ancient-atlas-terrain.mjs','strategic-relief.mjs','battle-environment-art.mjs','ui-icons.mjs','ui-materials/river-command.webp','ui-materials/selection-atlas.webp','ui-materials/battle-ground.webp','ui-materials/battle-trees.webp','ui-materials/battle-water.webp');
if(group==='officerEditor')files.push('officer-bands.mjs','officer-editor.mjs','officer-editor.css','officer-library.mjs','officer-library-data.mjs','officer-catalog.mjs','officer-strategy.mjs','data/design/officer-strategy.mjs','data/design/talent-loyalty.mjs','campaign-lobby.mjs');
if(group==='treasures')files.push('treasures.mjs','treasure-view.mjs','treasure-art.mjs','treasure-equipment.mjs','treasure-appearance.mjs','treasure-battle.mjs','treasure-statuses.mjs','data/design/treasures.mjs');
if(group==='warRecovery')files.push('tests/helpers/war-damage.mjs','war-recovery.mjs','war-recovery-view.mjs','domestic-direction-view.mjs','strategic-view.mjs','strategic.css','domestic.mjs','data/design/domestic-actions.mjs');
if(group==='officeCommand')files.push('office-view.mjs','office-decisions.mjs','district-governance.mjs','governor-supervision.mjs','officer-career.mjs','payroll-view.mjs','strategic.css','talent-lifecycle.mjs','data/design/talent-loyalty.mjs');
if(group==='balanceCareer')files.push('talent-search.mjs','activity-nodes.mjs','reward-presentation.mjs','officer-salaries.mjs','officer-career.mjs','talent-lifecycle.mjs','payroll-view.mjs','strategic.css','diplomatic-balance.mjs','diplomacy-view.mjs','diplomatic-proposals.mjs','data/design/diplomacy-rules.mjs','data/design/talent-loyalty.mjs');
if(group==='statecraft')files.push('talent-core.mjs','talent-lifecycle.mjs','domestic.mjs','ui-detail-table.mjs','strategic.css','strategic-vision.mjs','strategic-command.mjs','diplomacy.mjs','diplomacy-view.mjs','talent-view.mjs','diplomatic-proposals.mjs','data/design/diplomacy-rules.mjs');
if(group==='loyalty')files.push('talent-core.mjs','talent-lifecycle.mjs','data/design/talent-loyalty.mjs','domestic.mjs','domestic-direction-view.mjs','reward-presentation.mjs','activity-nodes.mjs');
if(['specialties','opportunities','appointments','loyalty','governor','workDetails','diplomacy','scouting'].includes(group))files.push('ui-detail-table.mjs','domestic-direction-view.mjs','governor-supervision.mjs','strategic-roster.mjs','diplomatic-traits.mjs','talent-view.mjs');
if(['opening','affairs','scouting'].includes(group))files.push('strategic-hud.mjs','strategic-view.mjs','scouting-options.mjs','scouting-state.mjs','scouting.mjs','scouting-view.mjs','domestic-governance-view.mjs','faction-affairs.mjs','domestic-staffing.mjs','domestic.mjs','management-ui.css','reward-presentation.mjs','reward-reports.css');
if(group==='teamwork')files.push('ui-detail-table.mjs','city-opportunities-view.mjs','teamwork-feedback.mjs','reward-reports.css','reward-presentation.mjs','city-opportunities.mjs','domestic.mjs','diplomacy.mjs','activity-nodes.mjs','talent-lifecycle.mjs');
if(['localTechnology','technology'].includes(group))files.push('technology-tree.css','city-technology.mjs','technology-opportunities.mjs','technology-view.mjs','city-opportunities.mjs','city-opportunities-view.mjs','domestic.mjs','diplomacy.mjs','strategic-roster.mjs','reward-presentation.mjs');
if(group==='listDetails')files.push('ui-detail-table.mjs','faction-directory.mjs','scouting-view.mjs','map-target-picker.mjs','strategic.css','military-flow.mjs');
if(group==='workDetails')files.push('campaign-info.mjs','campaign-info-status.mjs','domestic-governance-view.mjs','domestic-staffing.mjs','domestic.mjs','management-ui.css','treasure-view.mjs','styles.css');
if(group==='armyStats')files.push('campaign-info.mjs','campaign-info-status.mjs','army-details.mjs');
if(group==='cityStats')files.push('campaign-info.mjs','campaign-info-status.mjs','domestic-staffing.mjs','metropolitan-areas.mjs');
if(group==='incidentReview')files.push('activity-retention.mjs','domestic-incident-view.mjs','domestic-incidents.mjs','strategic-view.mjs','city-events.mjs','data/design/events.mjs');
if(group==='armyOrders')files.push('strategic-campaign.mjs','strategic-orders.mjs','strategic-vision.mjs','strategic-army-markers.mjs','map-target-picker.mjs');
const showsCompany=['armyOrders','armyStats','supplyRecovery','scouting'].includes(group);
if(showsCompany)files.push('strategic-map-figures.mjs','map-figure-layout.mjs','art-strategic-map.mjs');
if(group==='expeditionSupply')files.push('strategic-route-supply.mjs','strategic-movement.mjs','army-supply.mjs','city-logistics.mjs');
if(['specialties','opportunities','diplomacy','reports','scouting','appointments','loyalty'].includes(group))files.push('data/design/assignments.mjs','data/design/traits.mjs','appointment-methods.mjs','assignment-picker.mjs','scouting-view.mjs','city-opportunities.mjs','city-opportunities-view.mjs','talent-view.mjs','talent-lifecycle.mjs','talent-core.mjs','domestic.mjs','diplomacy.mjs','scouting.mjs','strategic-roster.mjs','reward-presentation.mjs','reward-reports.css');
if(['reports','opportunities'].includes(group))files.push('teamwork-feedback.mjs','city-opportunities-view.mjs');
if(['appointments','opportunities','specialties','teamwork','workDetails','governor'].includes(group))files.push('data/design/domestic-actions.mjs','governor-supervision.mjs','domestic-cooperation.mjs');
if(group==='reports')files.push('report-scene.mjs','city-scene.mjs','town-layout.mjs','reward-presentation.mjs','reward-reports.css','activity-nodes.mjs');
if(group==='occupation')files.push('campaign-settlement.mjs','strategic-vision.mjs','strategic-view.mjs','reward-presentation.mjs');
if(group==='cityDirectory')files.push('strategic-hud.mjs','strategic-view.mjs','strategic-roster.mjs','domestic-feedback.mjs','army-inspection.mjs');
if(group==='construction')files.push('city-scene.mjs','strategic-view.mjs','domestic-feedback.mjs','domestic-direction-view.mjs','building-durability.mjs','metropolitan-areas.mjs');
if(['sceneArt','mapSelection','construction','mapTargets'].includes(group))files.push('ui-theme.css','ui-ink-tokens.css','map-gpu-resources.mjs','map-3d-country.mjs','map-3d-country-renderer.mjs','map-3d-country-shaders.mjs','map-3d-gl.mjs','map-3d-geometry.mjs','strategic-map-camera.mjs','map-3d-renderer.mjs','map-3d-terrain.mjs','map-3d-shaders.mjs','map-detail-level.mjs','road-network-view.mjs');
if(['mapTargets','bandits','formation','guardReview'].includes(group))files.push('art-strategic-map.mjs','map-gpu-renderer.mjs','map-screen-labels.mjs','map-label-layout.mjs','map-target-picker.mjs','assets/manifest.json');
if(['formations','siegeDeployment'].includes(group))files.push('engine.mjs','battle-formations.mjs','data/design/battle-formations.mjs','unit-stats.mjs','battle-presentation.css');
if(group==='battle-review')files.push('engine.mjs','scenario-deployment.mjs','stratagem-area.mjs','battle-journal.mjs','historical-battle-library.mjs','data/design/historical-battles.mjs','styles.css');
if(group==='reinforcements')files.push('engine.mjs','strategic-campaign.mjs','battlefield.mjs','reinforcement-arrival.mjs','battle-experience-view.mjs','historical-battle-library.mjs','data/design/historical-battles.mjs','styles.css');
if(group==='battle-archives')files.push('save-archives.mjs','scenario-catalog.mjs','campaign-lobby.mjs','campaign-lobby.css','classical.css','custom-battle.mjs','historical-battle-library.mjs');
if(['battleHelp','officerInspection'].includes(group))files.push('battle-help.mjs','status-inspection.mjs','data/design/tactics.mjs');
if(['tacticPowers','areaOrders','reserveOrder','abilityOverview'].includes(group))files.push('ability-reference.mjs','bond-reference.mjs','ui-detail-table.mjs','data/design/bond-assignments.mjs','data/design/stratagems.mjs','strategic.css','data/design/tactics.mjs','data/design/assignments.mjs','data/design/tactic-selection.mjs','tactics.mjs','tactic-learning.mjs','tactic-power.mjs','tactic-tempo.mjs','engine.mjs');
if(group==='directInteraction')files.push('strategic-gestures.mjs','strategic-view.mjs','strategic-roster.mjs','treasure-view.mjs','domestic-staffing.mjs');
const hash=createHash('sha256');
if(showsCompany)hash.update(JSON.stringify(JSON.parse(await readFile('assets/manifest.json','utf8')).mapFigures));
for(const f of [...files,'decision-items.mjs','column-help.mjs','list-sort.mjs','personnel-movement.mjs','strategic-retreat.mjs','data/design/movement-rules.mjs','data/design/traits.mjs','ui-tokens.css','ui-ink-tokens.css','ui-theme.css','ink-palette.mjs','ui-fonts/font-face.css','ui-fonts/noto-serif-sc.woff2','ui-materials/ink-grain.svg','ui-materials/cloud-jade-frame.png','ui-materials/ink-silk-panel.png','ui-materials/river-command.webp'])hash.update(f).update(await readFile(f));const sourceHash=hash.digest('hex');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page,context,sample='',errors=[];
const a=id=>page.locator(`[data-action="${id}"]`);
import {enterCouncil,councilCommand,closeCouncil,councilCommandNames} from './council-ui-helpers.mjs';
const click=async id=>{
 if(councilCommandNames.includes(id)&&!await a(id).filter({visible:true}).count())return councilCommand(page,id);
 if(id==='campaign-begin')await closeCouncil(page);
 const modal=page.locator('#overlay-root [data-action="'+id+'"]').filter({visible:true});
 await (await modal.count()?modal.first():a(id).filter({visible:true}).first()).click();
};
const save=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
async function dismiss(){for(let i=0;i<4;i++){if(await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await page.locator('.modal-header [data-action="close"]').last().click();else break;}}
async function load(s=newCampaign(203,'guandu-200'),label='官渡剧本演示开局',battle=false,keepReports=false,firstBattle=false){
 await context?.close();sample=label;context=await browser.newContext({viewport:{width:1440,height:900},hasTouch:['openingTouch','waitingPeople'].includes(group),serviceWorkers:'block',acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 if(s?.campaign&&!keepReports)acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));
 const key=battle?'sango-historical-battle-v1':'sango-sovereign-v2',raw=s?(s.campaign?serializeCampaign(s):JSON.stringify(s)):null;
 await addSaveFixture(context, ({raw,key,firstBattle,fresh}, seedSave)=>{if(!fresh)localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));localStorage.setItem('sango-audio-v1',JSON.stringify({muted:true}));if(!firstBattle)localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));if(raw&&!sessionStorage.getItem('action-guide-seeded')){seedSave(key,raw);sessionStorage.setItem('action-guide-seeded','1');}},{raw,key,firstBattle,fresh:group==='quickStart'});
 await page.goto(origin+(s?battle?'/#historical-battle':'/#strategy':'/'));await page.locator(s?battle?'.arena-stage,[data-action="retry-scenario"],[data-action="postbattle-appointments-confirm"]':'.national-world,.strategy-world,.campaign-ending':'[data-action="strategy"]').first().waitFor();
 await page.locator('.scene-loading[open]').waitFor({state:'hidden'});if(!keepReports)await dismiss();
 if(battle&&s?.battle&&!s.battle.result){await page.waitForFunction(()=>{const b=document.querySelector('#battle-board');return b?.dataset.modelStatus==='ready'&&Number(b.dataset.modelCount)>=b.querySelectorAll('[data-unit]').length;});await page.locator('#battle-board').evaluate(async el=>{await Promise.all([...el.querySelectorAll('img')].map(img=>img.complete?null:new Promise(ok=>{img.addEventListener('load',ok,{once:true});img.addEventListener('error',ok,{once:true});})));await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});}
 return s;
}
async function reviewProposal(s,p,label){
 untilDiplomatic(s,()=>s.campaign.phase==='planning');
 assert.equal(p.status,'pending');
 acknowledgeActivityReports(s,pendingActivityReports(s).filter(n=>n.result?.proposalId!==p.id||n.phase!=='pending').map(n=>n.id));
 await load(s,label,false,true);
 await page.locator(`[data-action="diplomacy-review"][data-proposal="${p.id}"]`).first().click();
 await page.locator(`[data-diplomatic-proposal="${p.id}"] [data-action="diplomacy-approve"]`).waitFor({state:p.goal==='submission'?'attached':'visible'});
}
async function portraitClick(side){const el=page.locator('.battle-unit.side-'+side+' .map-portrait-row').first(),r=await el.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await el.click();}
function campaignWithScoutReport(){
 const state=newCampaign(203,'coalition-190','cao'),officer=scoutCandidates(state,'chenliu')[0].unit.id;
 assert.equal(dispatchScout(state,'chenliu',officer,'xuchang'),null);
 assert.equal(beginExecution(state),null);
 for(let i=0;i<10;i++)advanceCampaignDay(state);
 assert.ok(state.campaign.scouting.tasks.find(task=>task.officerId===officer)?.contacts.length);
 validateCampaign(JSON.parse(serializeCampaign(state)));
 return state;
}
function waitForMap(){
 return page.waitForFunction(()=>{
  const map=document.querySelector('.national-world')?.dataset;
  const ready=map?.mapGPUReady==='true'&&map.mapSpritePending==='0'||document.querySelector('.national-world .ancient-atlas-terrain')?.dataset.isolated==='true';
  return ready&&!map.mapFlight&&map.mapCameraMoving!=='true';
 },null,{timeout:45000});
}
async function drag(from,to,id,title){
 const src=await from.boundingBox(),dst=await to.boundingBox();
 await page.mouse.move(src.x+src.width/2,src.y+src.height/2);await page.mouse.down();
 await page.mouse.move(dst.x+dst.width/2,dst.y+dst.height/2,{steps:8});
 await page.locator('.strategic-drag-tip:not(.invalid)').waitFor();
 await shot(id,title,null,{keepPointer:true});await page.mouse.up();
}
async function shot(id,title,selector=null,{keepPointer=false}={}){
 if(selector)await page.locator(selector).first().scrollIntoViewIfNeeded();
 await page.evaluate(()=>document.fonts.ready);if(!keepPointer)await page.mouse.move(2,2);await page.waitForTimeout(250);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal page overflow: '+id);
 await page.screenshot({path:`${out}/${id}.webp`,type:'webp',quality:88,animations:id==='teamwork-live'?'allow':'disabled',style:'#toast{visibility:hidden}',fullPage:['treasure-editor','officerEditor'].includes(group)});
 Object.assign(manifest,JSON.parse(await readFile(manifestPath,'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;})));
 manifest[id]={title,file:`images/player-actions/${id}.webp`,group,sample,viewport:page.viewportSize(),capturedAt:new Date().toISOString(),sourceHash,playtestArt:false};
 await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');console.log('CAPTURE '+id+' '+title);
}
async function closeMapCard(){
 if(await page.locator('[data-action="map-object-close"]').isVisible())await click('map-object-close');
 else await page.keyboard.press('Escape');
}
async function city(id='xuchang'){
 if(!await page.locator('.national-world').count()){await page.locator('.strategy-world [data-city="'+id+'"]').first().click();return;}
 if(!await page.locator('#national-city-search').isVisible())await page.locator('.map-search summary').click();
 await page.locator('#national-city-search').selectOption(id);
}
function availableCarrier(s){
 const c=s.cities.find(c=>c.id==='xuchang');
 const o=s.campaign.idle.find(o=>o.location===c.id&&o.unit.id!==c.governor&&!o.unit.troops&&!o.unit.wounded);
 assert.ok(o);return o;
}
async function command(task,place='xuchang'){
 await city(place);await page.locator(`[data-action="map-city-commands"][data-group="${['transfer','governor'].includes(task)?'personnel':'military'}"]`).click();await page.locator(`.city-command-grid [data-task="${task}"]`).click();
}
async function info(kind,id,scope='self'){await click('campaign-info');if(scope!=='self')await page.locator('[data-action="info-menu-scope"][data-scope="'+scope+'"]').click();await page.locator(`[data-action="info-menu-list"][data-kind="${kind}"]`).click();if(id)await page.locator(`.info-directory [data-action="campaign-info-detail"][data-id="${id}"]`).click();}
async function military(kind){await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="army"]').click();await page.locator('[data-action="map-quick-select"][data-kind="army"]').first().click();await page.locator('.map-selection-card [data-action="map-object-manage"]').click();await click('army');await page.locator(`[data-action="military-purpose"][data-kind="${kind}"]`).click();}

async function captureNationalSelection(){
  await load(null,'官渡风云开局');await page.waitForLoadState('networkidle');
  await shot('lobby','游戏主菜单');
  await click('strategy');
  if(group==='selection'){
   sample='普通模式三国编年与各期主家';
   await page.locator('.scenario-ribbon[data-scenario="yellow-184"]').focus();
  }
  await shot('scenarios','选择剧本');
  if(group==='selection'){
   await page.locator('.scenario-ribbon[data-scenario="guandu-200"]').focus();
   await shot('first-scenario','选择 200 年官渡风云');
  }
  sample='官渡风云开局';
  await page.locator('[data-scenario="guandu-200"]').click();await page.locator('.ruler-strip [data-faction="cao"]').click();
  await shot('faction','选择势力');
  if(group==='selection')await shot('first-faction','选曹操，保留观战未勾选');
  await page.locator('.force-numbers [data-tab="cities"]').click();await shot('opening-cities','城池与驻将人数');
  await page.locator('.opening-directory [data-tab="officers"]').click();await shot('opening-officers','武将驻地与能力');
  await click('close');
}
async function captureCustomEditor(){
  await load(null,'自定义战役配置演示');await click('campaign-lobby');await page.locator('.custom-battle').evaluate(el=>el.scrollIntoView({block:'start'}));await shot('custom-editor','自定义战役的地图场景与军团入口');await click('custom-reinforcement-add');await shot('custom-reinforcements','援军的阵营到达条件与军团编制','.custom-reinforcements');
}
async function captureCustomArmy(){
  await load(null,'独立战役单军编组操作演示');await click('campaign-lobby');await page.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]').click();await click('scenario-setup-next');await shot('custom-select','从编好的部队中选队');await click('scenario-setup-next');await shot('custom-roles','独立战役军团任命');await click('scenario-setup-next');await shot('custom-army-review','确认军团编组');
}
async function captureCustomReview(){
  await load(null,'独立战役编辑演示');await click('campaign-lobby');
  const card=page.locator('.historical-map-card').filter({has:page.locator('[data-history="guandu"]')});
  await card.locator('summary').click();
  await page.setViewportSize({width:1440,height:1390});
  await page.evaluate(()=>scrollTo(0,0));
  await shot('custom','历史战役的先遣、援军和事件');
  await card.locator('summary').click();
  await page.setViewportSize({width:1440,height:900});
  await page.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]').click();await shot('custom-army','自定义战役单军编制');await click('scenario-setup-cancel');
  await page.locator('[data-history="xiapi"]').click();await click('launch-custom');await shot('custom-review','战前确认');await click('close');
}
async function showBalanceGoals(){
  const red=newCampaign(417,'changban-208','sunquan');
  await load(red,'长坂余波孙权开局，查看可联合的诸侯与助饷方向');
  await click('faction-diplomacy');
  const original=await save();
  await page.locator('#diplomacy-goal').selectOption('balance');
  assert.match(await page.locator('.diplomacy-panel').innerText(),/曹操占22座主城/);
  await shot('balance-coalition','孙权按所知形势比较合纵伙伴和助饷方向','#diplomacy-goal');
  assert.deepEqual(await save(),original);
  const two=newCampaign(81);
  await load(two,'两强对峙，曹操与袁绍分别拥有两座和四座主城');
  await click('faction-diplomacy');await page.locator('#diplomacy-goal').selectOption('peace');
  assert.match(await page.locator('.diplomacy-panel').innerText(),/300金换30天/);
  await shot('balance-truce','两强对峙时查看短期休兵的代价与期限','#diplomacy-goal');
}
async function showAllianceGoal(s){
  await load(s,'赤壁孙权开局，刘备与孙权和平，交情65');
  await click('faction-diplomacy');await page.locator('#diplomacy-goal').selectOption('alliance');
  await shot('diplomacy-alliance','联合抗敌的期限、限援义务和使臣方向','#diplomacy-goal');
}
const groups={
 async planningReturn(){
  const s=newCampaign(1),own=fieldFromCity(s,'xuchang'),enemy=fieldFromCity(s,'guandu');
  setDomesticAutoApprove(s,true);
  for(let day=2;day<=9;day++){s.campaign.day=day;recordOfficerActivities(s);}
  for(const army of [own,enemy]){army.target=army===own?'guandu':'xuchang';army.route=[army.target];}
  beginExecution(s);approachFieldContact(s,own,enemy);
  for(let i=0;i<24&&!activeBattles(s).length;i++)advanceCampaignStep(s);
  const r=activeBattles(s)[0];
  assert.equal(chooseEncounter(s,r.id,true),null);assert.equal(lockDeployment(r.battle),null);
  for(let i=0;i<48&&s.campaign.phase!=='planning';i++)advanceCampaignStep(s);
  assert.equal(s.campaign.resumeId,r.id);
  await load(s,'许昌道跨旬遭遇战演示');
  await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="battle"]').click();
  await page.locator('[data-action="map-quick-select"][data-id="'+r.id+'"]').click();
  const resume=page.locator('.map-quick-actions [data-action="campaign-begin"]');
  await resume.waitFor();await shot('planning-resume','旬初恢复亲自指挥的战场，同时推进全局');
  await resume.click();await page.locator('#battle-board[data-battle-id="'+r.id+'"]').waitFor();
  await load(newCampaign(31,'guandu-200','force-2'),'刘备在议事厅给糜竺升至四阶');
  await click('council-open');await page.locator('.hall [data-value=people]').click();
  await page.locator('.hall [data-action=faction-directory]').click();await page.locator('[data-tab=payroll]').click();
  await page.locator('[data-payroll-grade="person-533"]').selectOption('4');
  await click('campaign-confirm-action');await page.locator('[data-payroll-officer="person-533"] [data-field=pay]').filter({hasText:'90'}).waitFor();
  await page.keyboard.press('Escape');await page.locator('.hall header').filter({hasText:'拟案'}).waitFor();
  await shot('planning-pay','调阶后回到人事，核对按原方针刷新的拟案');
 },
 async upgradeTraits(){
  const s=newCampaign(42,'guandu-200','force-2');
  await load(s,'官渡，刘备军张飞');
  await info('officer','person-433');
  for(const tab of ['技能','特性'])await page.locator('[data-action="campaign-info-page"][data-page="'+tab+'"]').click();
  const chip=page.locator('[data-info-section="traits"] .unit-trait-name').filter({hasText:'威震'});
  await chip.click();
  assert.match(await page.locator('.text-detail-view').innerText(),/将「震喝」进阶为「怒喝」/);
  await shot('officer-upgrade','在张飞的特性页点威震，查看进阶效果与当前状态');
  await load(s,'官渡，刘备军典籍');
  await click('campaign-info');
  await page.locator('[data-action="info-menu-scope"][data-scope="other"]').click();
  await page.locator('[data-action="info-reference"][data-kind="trait"]').click();
  await page.getByRole('button',{name:'战法进阶',exact:true}).click();
  const row=page.locator('.ability-overview tr').filter({hasText:'威震'});
  await row.locator('summary').click();
  assert.match(await row.innerText(),/张飞/);
  await shot('traits-upgrades','在特性一览展开威震，查看战法进阶与代表武将');
 },
 async council(){
  await load();
  await shot('guide','地图左侧的议事厅与进行');
  await enterCouncil(page);
  await shot('turn-overview','本旬方针、拟办事项与手动办理');
  await click('council-convene');
  if(await a('council-approve').count()>1){
   await a('council-approve').first().click();
   await shot('council-remaining','保留已批准意见，驳回其余意见，或撤销批准恢复原案');
   await click('council-remaining');
  }else if(await a('council-dismiss').count())await click('council-dismiss');
  await shot('council-hearing','裁决异议后点“批准方案”');
  await click('council-adopt');await page.locator('.hall').waitFor({state:'hidden'});
  assert.ok((await save()).campaign.council);
  await shot('first-turn','批准方案后仍在旬初，可逐城调整或点“进行”');
  await load(campaignWithScoutReport(),'曹操派斥候探查许昌后的次旬');
  await enterCouncil(page);
  await click('council-reports');await page.locator('.hall [data-report-node]').first().waitFor();
  await shot('council-reports','本旬与上旬的奏报及事项详情入口');
 },
 async peach(){
  await load(null,'桃园初战，刘备在平原委任三将，率军讨伐黄巾');
  await page.getByRole('button',{name:'新手指引'}).click();
  await a('peach-priority').first().waitFor();await page.waitForLoadState('networkidle');
  await shot('start-guide','首页点新手指引，选择平原内政重心');
  await page.locator('[data-action="peach-priority"][data-key="agriculture"]').click();
  await click('peach-appoint');await a('peach-advance').waitFor();
  await shot('peach-appoint','农业优先，统一委任后点进行');
  await click('peach-advance');await a('peach-next').waitFor();
  await shot('peach-harvest','一旬后的任职成果和府库净增减');
  await click('peach-reset');await page.locator('[data-action="peach-priority"][data-key="commerce"]').click();
  await click('peach-appoint');await click('peach-advance');await a('peach-next').waitFor();
  await shot('peach-compare','同一开局对比商业和农业优先的首旬净增减');
  await click('peach-next');await shot('peach-troop','刘备的特性和战法，选弓兵在后排远射');
  for(const key of ['archer','cavalry','spear'])await page.locator('[data-action="peach-troop"][data-key="'+key+'"]').click();
  await click('peach-next');await shot('peach-bench','关张同阵，猛将还差一点');
  await click('peach-liu');await shot('peach-bond','刘备上场，猛将达到五点');
  await click('peach-battle');
  await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready',null,{timeout:60000});
  await shot('peach-deploy','拖张飞到亮格，枪兵拦骑兵');
  await page.locator('.battle-unit[data-unit="person-433"]').dragTo(page.locator('[data-deploy-x="4"][data-deploy-y="6"]'));
  await click('pause');await click('speed');await click('speed');
  await page.locator('[data-peach-step="command"]').waitFor({timeout:90000});
  await page.locator('#command-cue.ready').click();await shot('peach-command','军略蓄满，选关羽的攻心乱敌');
  await page.locator('[data-command="disrupt"]').click();await portraitClick(1);
  await page.locator('[data-area-action="confirm"]:enabled').waitFor();await shot('peach-aim','点敌将头像选定范围，确认施放');
  await page.locator('[data-area-action="confirm"]').click();
  await page.locator('.modal-footer [data-action="peach-finish"]').waitFor({timeout:90000});
  await shot('peach-win','战报中可重打此战或进入内政指引');
  await click('peach-training');
  await page.locator('.scenario-ribbon[data-scenario="guandu-200"]').click();
  await page.locator('.ruler-strip [data-faction="cao"]').click();
  await page.locator('[data-opening-hint="begin"] .turn-lesson').waitFor();
  await shot('training-launch','内政指引会开始正式对局，更新普通模式自动存档');
  await click('launch-national');
  await a('council-open').waitFor({timeout:60000});
  await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
  await click('faction-domestic');
  await page.locator('.staffing-summary [data-direction="agriculture"]').click();
  await page.locator('[data-opening-hint="appoint"] .turn-lesson').waitFor();
  await shot('training-appoint','农业优先，确认后按顺序补缺');
  await click('faction-appoint');
  if(await a('campaign-confirm-action').isVisible()){
   await shot('training-review','确认统一委任前，比较拟案与调整后的人选');
   await click('campaign-confirm-action');
  }
  await page.locator('[data-opening-hint="staff-close"]').waitFor();
  await click('close');await closeCouncil(page);
  await click('campaign-begin');
  await page.locator('.harvest-strip>summary').click({timeout:90000});
  await page.locator('[data-opening-hint="result"] .turn-lesson').waitFor();
  await shot('training-result','核对入库和净变化，决定下一旬的重心');
  await page.locator('[data-guide-action="field"]').click();
  await page.locator('[data-opening-hint="field-start"]').waitFor();
  await shot('field-start','首旬结算后可接着探路，也可跳过侦察');
  await page.locator('[data-guide-action="army"]').click();
  await command('expedition','chenliu');
  await page.locator('[data-command-army-unit]:enabled').first().check();
  await shot('field-units','选一支队伍，核对出征与留守人数');
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'runan');await click('campaign-command-next');
  await page.locator('[data-opening-hint="field-review"]').waitFor();
  await shot('field-review','核对目的地情报时效和路线，只演练可取消');
  await click('campaign-command-cancel');
  await load(null,'从桃园进入军事指引，官渡曹操从许昌派斥候探汝南');
  await page.getByRole('button',{name:'新手指引'}).click();await click('peach-field');
  await page.locator('.scenario-ribbon[data-scenario="guandu-200"]').click();
  await page.locator('.ruler-strip [data-faction="cao"]').click();await click('launch-national');
  await a('council-open').waitFor({timeout:60000});
  await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
  await click('scout-open');await chooseAssignment(page,'#scout-city','xuchang');
  await page.locator('.scout-option[data-field="officer"]').first().click();
  await chooseAssignment(page,'#scout-target','runan');
  await shot('field-send','从许昌探汝南，派遣前核对行程和金');
  await click('scout-dispatch');await a('scout-recall').first().waitFor();
  await page.locator('.scouting-screen [data-action="close"]').click();
  await closeCouncil(page);await click('campaign-begin');
  await page.locator('.harvest-strip').waitFor({timeout:90000});
  await page.locator('[data-opening-hint="field-advance"]').waitFor();
  await shot('field-journey','跨旬侦察仍在继续，不必再付费');
  await click('campaign-begin');
  await page.locator('[data-opening-hint="field-report"]').waitFor({timeout:90000});
  await shot('field-report','探报送达后对照视野剩余时间');
 },
 async quickStart(){
  const guided=async key=>page.locator('[data-opening-hint="'+key+'"]').waitFor();
  await load(null,'从首页进入合肥之战，保留初始布阵');
  await page.waitForLoadState('networkidle');await shot('lobby','经营城池或单场作战');
  await page.getByRole('button',{name:'新手指引'}).click();await click('peach-guides');await guided('start');
  await click('campaign-lobby');await guided('hefei');
  await shot('first-lesson','第 1 战合肥之战，点进入布阵');
  await page.locator('[data-lesson="hefei"]').click();
  await guided('deploy');
  await page.locator('.scene-loading[open]').waitFor({state:'hidden',timeout:60000});
  await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready',null,{timeout:60000});
  await shot('first-battle','默认阵容已就位，左下角开战');
  await click('pause');await page.locator('[aria-label="暂停"]').first().waitFor();
  await click('speed');await click('speed');
  await page.locator('.lesson-instruction strong[data-day]').waitFor();
  await shot('first-hold','战场上方显示守城天数');
  await page.locator('.modal-footer [data-lesson="xiapi"]').waitFor({timeout:180000});
  await shot('first-result','合肥守城成功，战报中可重试或进入下一战');
  await load(null,'从首页进入官渡风云，曹操按默认顺序统一委任');
  await click('strategy');await page.locator('.scenario-ribbon[data-scenario="guandu-200"]').waitFor();
  await shot('first-scenario','选择 200 年官渡风云');
  await page.locator('.scenario-ribbon[data-scenario="guandu-200"]').click();
  await page.locator('.ruler-strip [data-faction="cao"]').click();await page.locator('[data-action="launch-national"]:enabled').waitFor();
  await shot('first-faction','选曹操，保留观战未勾选');
  await click('launch-national');await a('council-open').waitFor({timeout:60000});
  await page.locator('.scene-loading[open]').waitFor({state:'hidden',timeout:60000});
  await guided('domestic');await shot('guide','首旬筹划，先入议事厅');
  await click('faction-domestic');await guided('appoint');await shot('first-appoint','保持补缺顺序，点统一委任');
  await click('faction-appoint');
  if(await a('campaign-confirm-action').isVisible())await click('campaign-confirm-action');
  await page.waitForFunction(()=>Number(document.querySelector('.staffing-summary [role="status"] b')?.textContent)>0);
  assert.ok(Number(await page.locator('.staffing-summary [role="status"] b').innerText())>0);
  await shot('first-return','核对已委任人数，关闭内政');
  await click('close');await closeCouncil(page);await guided('turn');await shot('first-turn','回到地图，点进行');
  await click('campaign-begin');await page.locator('.harvest-strip>summary').waitFor({timeout:90000});
  await page.locator('.teamwork-notice').waitFor({state:'hidden'});await page.locator('.harvest-strip>summary').click();await shot('first-harvest','下一旬展开收获栏，查看收支');
 },
 async briefing(){
  await captureCustomEditor();await captureCustomArmy();await captureCustomReview();
  await load(null,'下邳之战军议，军团原有三万八千人');await click('campaign-lobby');
  await page.locator('[data-action="begin-lesson"][data-lesson="xiapi"]').click();
  await page.locator('.lesson-instruction').waitFor();
  const army=page.locator('#deployment-guide [data-action="army"]');
  if(!await army.isVisible())await click('show-council');
  await army.click();await page.locator('.unit-muster').waitFor();
  const troops=async(id,n)=>{const input=page.locator('[data-scenario-troops="'+id+'"]').first();await input.fill(String(n));await input.press('Enter');};
  await troops('person-174',2000);
  await page.locator('[data-scenario-troops="person-661"][max="7000"]').click();
  await shot('historical-redistribute','侯成减兵后，本军待分配两千人');
  await troops('person-661',7000);
  await shot('historical-redistributed','吕布增至七千人，兵力已全部分配');
 },
 async turnPlan(){
  await load();
  await enterCouncil(page);
  const badge=()=>page.locator('.turn-plan-badge'),openTab=async id=>{await enterCouncil(page);await badge().locator('[data-tab="'+id+'"]').click();};
  await shot('turn-overview','议事厅中的手动办理入口');
  await openTab('cities');await page.locator('.turn-city').first().waitFor();
  await shot('turn-cities','尚缺委任的据点与太守人选入口');
  await click('city-domestic');await page.locator('.domestic-workbench').waitFor();
  await click('close');await page.locator('.turn-city').first().waitFor();
  await click('close');
  await openTab('officers');
  const idle=page.locator('.turn-people article'),count=await idle.count();
  assert.ok(count>0);
  const candidate=idle.filter({hasText:'陈群'});
  await candidate.scrollIntoViewIfNeeded();await shot('turn-idle','从尚未受命的武将中找到陈群');
  const query=page.locator('[data-plan-search]');
  await query.fill(await candidate.locator('b').innerText());
  assert.equal(await page.locator('[data-plan-person]:visible').count(),1);
  await query.clear();
  await candidate.locator('[data-task="domestic"]').click();
  await shot('turn-direction','按武将能力、特性和可用名额比较六个方向');
  await page.locator('[data-action="campaign-command-direction"]:enabled').first().click();
  assert.equal(await page.locator('[data-personnel-choice]:checked').count(),1);
  await click('campaign-pick-confirm');
  assert.equal(await idle.count(),count-1);
  await click('close');
  assert.equal(await badge().locator('[data-tab="officers"] b').innerText(),String(count-1));
  const focus=newCampaign(203,'guandu-200');
  assert.equal(setCityFocus(focus,'xuchang','technology'),null);prepareCityAppointments(focus);
  assert.equal(setCityFocus(focus,'xuchang','military'),null);
  const changes=factionAppointmentChanges(focus);assert.ok(changes.length);
  await load(focus,'许昌改换重心后核对统一委任的人员变化');
  await openTab('officers');const before=await save();
  await click('faction-appoint');
  assert.equal(await page.locator('.roster-group .decision-item').count(),changes.length);
  await page.locator('.decision-risk [data-list-detail]').click();
  assert.equal(await page.locator('dialog.list-detail tbody tr').count(),changes.length);
  await shot('turn-reassign','统一委任前核对原职和新任');
  await page.locator('dialog.list-detail footer button').click();
  await click('close');assert.deepEqual(await save(),before);
  await click('faction-appoint');await click('campaign-confirm-action');
  const assigned=validateCampaign(await save());
  for(const row of changes)assert.equal(assigned.campaign.domestic.assignments.find(a=>a.officerId===row.officerId)?.direction,row.to);
  await load(staffedCampaign(),'两城已任职并实际推进一旬，开局调低粮草以演示改派建议');
  const original=await save();
  await enterCouncil(page);
  assert.equal(await badge().getAttribute('data-ready'),'true');
  await shot('turn-ready','本旬诸事已定，卷轴另有提议');
  await openTab('proposals');
  const notes=page.locator('.turn-advice'),amount=await notes.count();assert.ok(amount>0);
  await shot('turn-proposal','查看武将建议改派的缘由和原任职');
  await click('turn-plan-pick');
  await page.locator('#command-readiness .order-risk').waitFor();
  await shot('turn-switch','确认改任前提示受影响的原安排');
  await click('campaign-command-cancel');
  await click('turn-plan-keep');
  assert.equal(await notes.count(),amount-1);assert.deepEqual(await save(),original);
  for(const [width,height] of [[390,844],[844,390]]){
   await click('close');await page.setViewportSize({width,height});
   await badge().scrollIntoViewIfNeeded();
   const hit=await badge().locator('[data-tab="proposals"]').evaluate(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   });
   assert.ok(hit,'回合入口被遮挡');
   await page.screenshot({path:'outputs/action-guide/plan-map-'+width+'.png'});
   await openTab('proposals');
   await page.screenshot({path:'outputs/action-guide/plan-panel-'+width+'.png',animations:'disabled'});
   assert.ok(await page.locator('.turn-plan').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await click('turn-plan-pick');await click('campaign-pick-confirm');
  assert.equal(await notes.count(),amount-2);
  const result=validateCampaign(await save());assert.equal(result.campaign.day,original.campaign.day);
  assert.ok(result.campaign.domestic.assignments.some(a=>a.direction==='agriculture'));
 },
 async openingTouch(){
  for(const [width,height] of [[390,844],[844,390],[360,720],[1024,768]]){
   await load(newCampaign(203,'guandu-200'),'首旬筹划窄屏检验');
   await page.setViewportSize({width,height});
   const check=async(id,button)=>{
    await page.waitForTimeout(300);
    await page.screenshot({path:`outputs/action-guide/${width}-${id}.png`});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+id);
    assert.ok(await button.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),width+' '+id+' is obscured');
    await button.tap();
   };
   await enterCouncil(page);await a('opening-scout').scrollIntoViewIfNeeded();
   await check('map',a('opening-scout'));
   await check('officer',page.locator('.scout-option[data-field="officer"]').first());
   await check('target',page.locator('.scout-option[data-field="target"]').first());
   await check('preview',a('scout-dispatch'));
   await enterCouncil(page,'domestic');await a('faction-domestic').scrollIntoViewIfNeeded();
   await check('sent',a('faction-domestic'));
   await check('affairs',a('faction-appoint'));
   await click('close');
   await page.locator('.opening-plan[data-ready=true]').waitFor();
   await closeCouncil(page);await check('ready',a('campaign-begin'));
  }
 },
 async opening(){
  await load(null,'官渡风云，曹操首旬在许昌选将');
  await click('strategy');await page.locator('[data-scenario="guandu-200"]').click();
  await page.locator('.ruler-strip [data-faction="cao"]').click();await click('launch-national');
  await a('council-open').waitFor({timeout:60000});
  await page.locator('.scene-loading[open]').waitFor({state:'hidden',timeout:60000});await dismiss();
  await enterCouncil(page);
  const before=await save(),home=await a('opening-scout').getAttribute('data-town');
  assert.ok(home);
  await click('opening-toggle');assert.equal(await a('opening-scout').count(),0);
  await click('opening-toggle');await shot('map','首旬筹划与势力命令');
  await click('opening-scout');
  const field=key=>page.locator('#scout-'+key).getAttribute('data-selected');
  assert.equal(await field('city'),home);assert.equal(await field('officer'),'');assert.equal(await field('target'),'');
  await shot('opening-officer','比较各人能带回的侦察收获');
  const choice=field=>page.locator(`[data-action="scout-choose"][data-field="${field}"]`).first();
  const officer=await choice('officer').getAttribute('data-id');await choice('officer').click();
  assert.equal(await field('officer'),officer);assert.equal(await field('target'),'');
  await shot('opening-destinations','比较探明邻城与就近探路');
  const target=await choice('target').getAttribute('data-id');await choice('target').click();
  assert.equal(await field('target'),target);assert.deepEqual(await save(),before);
  await shot('opening-preview','核对收获、行程和费用');
  const gold=parseInt(await page.locator('.scout-cost').innerText());
  await click('scout-dispatch');await a('scout-recall').waitFor();
  const dispatched=await save(),task=dispatched.campaign.scouting.tasks.find(t=>t.officerId===officer);
  const funds=s=>s.cities.find(c=>c.id===home).gold;
  assert.equal(task.targetCity,target);assert.equal(funds(before)-funds(dispatched),gold);assert.equal(task.lastDay,0);
  await click('faction-domestic');
  const first=page.locator('[data-action="faction-priority-first"][aria-pressed=false]').first(),direction=await first.getAttribute('data-direction');
  await first.click();assert.equal((await save()).campaign.domestic.priorities.cao[0],direction);
  assert.equal((await save()).campaign.domestic.assignments.length,0);
  await click('faction-appoint');
  if(await a('campaign-confirm-action').isVisible())await click('campaign-confirm-action');
  const appointed=validateCampaign(await save());
  assert.ok(appointed.campaign.domestic.assignments.length);
  assert.ok(!appointed.campaign.domestic.assignments.some(a=>a.officerId===officer));
  assert.equal(funds(appointed),funds(dispatched));
  await shot('opening-staff','统一委任后各方向已有负责人的城市数');
  const filter=page.locator('[data-focus-filter]');
  await filter.fill('许昌');await page.locator('[data-action="affairs-city"]:visible').click();
  await page.locator('.domestic-workbench').waitFor();await click('close');
  assert.equal(await filter.inputValue(),'许昌');assert.equal(await page.locator('[data-city-focus]:visible').count(),1);
  await click('close');await page.reload();await enterCouncil(page);await page.locator('.opening-plan[data-ready=true]').waitFor();
  assert.equal(funds(await save()),funds(appointed));await shot('opening-ready','已派斥候并安排内政，等待进行');
  await click('opening-scout');
  await page.locator('.scout-missions article').first().waitFor();
  assert.equal(await a('scout-recall').count(),1);
  await click('close');
  assert.equal(funds(await save()),funds(appointed));
  await closeCouncil(page);await click('campaign-begin');await page.locator('.opening-plan').waitFor({state:'hidden'});
  setDomesticAutoApprove(appointed,true);
  assert.equal(beginExecution(appointed),null);
  for(let i=0;i<10;i++)advanceCampaignDay(appointed);
  assert.equal(appointed.campaign.day,11);
  await load(appointed,'许昌的斥候查勘鄢陵，次旬核对探报');
  await page.locator('.scout-turn-summary .list-detail-link').click();
  const report=page.locator('dialog.list-detail[open]');
  assert.match(await report.innerText(),/鄢陵/);
  await shot('opening-intel','从旬收获查阅本旬探报');
 },
 async payroll(){
  await load();
  await info('city','xuchang');await page.locator('[data-action="campaign-info-page"][data-page="收支预算"]').click();await shot('budget','城市钱粮预算');
  const original=await save(),gold=page.locator('[data-city-budget-key="goldReserve"]');await gold.fill('900');await gold.press('Tab');assert.deepEqual(await save(),original);await shot('budget-draft','保留金粮修改后显示未保存','[data-action="city-budget-save"]');
  const grain=page.locator('[data-city-budget-key="grainReserve"]');await grain.fill('1.5');await click('city-budget-save');assert.deepEqual(await save(),original);await grain.fill(String(original.cities.find(c=>c.id==='xuchang').budget.grainReserve));await click('city-budget-save');assert.equal((await save()).cities.find(c=>c.id==='xuchang').budget.goldReserve,900);await shot('budget-saved','点击保存预算后统一生效','[data-action="city-budget-save"]');
  await shot('payroll-spending','逐项核对内政、军务、俸禄、外交和运输开支','.finance-spending');
  const world=newCampaign(41),r=world.campaign.stipends.jia;
  Object.assign(r,{arrears:90,loss:4,months:1});
  world.campaign.domestic.loyalty.jia=81;
  await load(world,'演示局，预设许昌欠郭嘉一月俸禄');
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').first().click();
  await page.locator('[data-action="officer-directory-tab"][data-tab="payroll"]').click();
  await shot('payroll-directory','人才名册的薪册按欠薪、月俸或忠诚排序');
  await page.locator('[data-payroll-grade="jia"]').first().selectOption('3');
  assert.match(await page.locator('.decision-risk').innerText(),/忠诚 忠心 → 安分/);
  await shot('payroll-demotion','降阶前查看每月支出和忠诚损失');
  await click('campaign-confirm-action');
  await page.waitForFunction(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.stipends.jia.grade===3);
  await page.reload();
  await page.locator('[data-action="campaign-info-detail"][data-id="xuchang"][data-page="收支预算"]').first().click();
  await shot('payroll-arrears','从城市收支预算补清欠薪','[data-action="payroll-repay"]');
  await click('payroll-repay');await click('campaign-confirm-action');
  await page.waitForFunction(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.stipends.jia.arrears===0);
  assert.equal((await save()).campaign.domestic.loyalty.jia,71);
 },
 selection:captureNationalSelection,
 async lessons(){
  await load(null,'从历史战役目录进入合肥，以默认阵容和真实结算守城',false,false,true);
  await click('campaign-lobby');await shot('lesson-catalog','从合肥开始的六场教学战役');
  await page.locator('[data-lesson="hefei"]').click();
  await page.locator('.lesson-instruction').waitFor();
  assert.equal(await a('lesson-hints').getAttribute('aria-expanded'),'false');
  assert.ok(await page.locator('.lesson-instruction strong').isVisible());
  await shot('lesson-deploy','合肥布阵与守城目标');
  await page.reload();await page.locator('.lesson-instruction').waitFor();
  assert.equal(await page.getByText('关闭全部新手指引',{exact:true}).count(),0);
  const from=await page.locator('.battle-unit[data-unit="person-70"]').boundingBox(),to=await page.locator('[data-deploy-x="2"][data-deploy-y="3"]').boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:12});await page.mouse.up();
  assert.equal(await a('deployment-confirm').count(),0,'合法拖放应直接落位');
  await click('lesson-hints');await page.getByText(/乐进和李典已相邻/).waitFor();
  await page.reload();await click('lesson-hints');await page.getByText(/乐进和李典已相邻/).waitFor();
  await page.setViewportSize({width:844,height:390});await click('lesson-hints');
  assert.equal(await page.locator('.lesson-instruction span').count(),0);await click('lesson-hints');
  assert.ok(await page.locator('.lesson-instruction span').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.setViewportSize({width:1440,height:900});
  // Keep the formation committed by the real drag. Resolve the long wait
  // with the same engine and replay recording, then let the UI finish it.
  const raw=await page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1'));
  const lesson=validateSave(JSON.parse(raw)),board=lesson.battle;
  assert.equal(lockDeployment(board),null);
  lesson.testScenario.openingDeployment=captureScenarioDeployment(board);
  recordScenarioFrame(lesson);
  while(!board.result&&board.tick<board.holdUntil-1){
   stepBattle(board,{pauseForReinforcements:false});
   recordScenarioFrame(lesson);
  }
  assert.ok(!board.result&&board.tick===board.holdUntil-1);
  await load(validateSave(lesson),'合肥守军沿用上一步布阵，坚守期限即将结束',true);
  await click('pause');
  const reportRetry=page.locator('.modal-footer [data-action="retry-scenario"]');
  const appointments=a('postbattle-appointments-confirm');
  await appointments.or(reportRetry).first().waitFor();
  if(await appointments.isVisible()){
   for(const field of await page.locator('[data-postbattle-appointment-role]:enabled').all()){
    await field.selectOption({index:1});
   }
   await click('postbattle-appointments-confirm');
   await page.reload();
  }
  await reportRetry.waitFor();
  assert.equal(await page.locator('.battle-report-units tbody tr').count(),23);
  await shot('lesson-review','合肥七日战果、双方逐队贡献与下一战');
  await page.reload();await page.locator('.modal-footer [data-action="begin-lesson"][data-lesson="xiapi"]').click();
  await page.locator('.lesson-instruction').waitFor();
  assert.match(await page.locator('.lesson-instruction').innerText(),/首发与后备/);
  await click('lobby');await click('campaign-lobby');
  assert.match(await page.locator('.historical-map-card').first().innerText(),/已通关/);
  if(process.argv.includes('--battle-only'))return;
  await load(null,'官渡曹操从许昌派斥候前往陈留，随后用其真实完工存档核对探报');
  await click('strategy');await page.locator('[data-scenario="guandu-200"][data-action]').first().click();
  await page.locator('button[data-faction="cao"]').click();await page.locator('#opening-scout-choice').check();
  await shot('faction','选择曹操与可选首旬目标');
  await click('launch-national');await page.locator('.opening-scout-lesson').waitFor();
  await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
  await shot('opening-scout','官渡曹操的可选首旬侦察目标');
  await page.locator('.opening-scout-lesson [data-action="scout-open"]').click();
  const before=await save(),officer=scoutCandidates(before,'xuchang')[0].unit.id;
  await chooseAssignment(page,'#scout-officer',officer);await chooseAssignment(page,'#scout-target','chenliu');
  await click('scout-dispatch');if(await a('campaign-order-choice').first().isVisible())await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').click();
  await page.waitForFunction(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.scouting.tasks.some(t=>t.targetCity==='chenliu'));
  const after=validateCampaign(await save());
  assert.ok(after.cities.find(c=>c.id==='xuchang').gold<before.cities.find(c=>c.id==='xuchang').gold);
  assert.equal(beginExecution(after),null);
  for(let i=0;i<16&&after.campaign.openingScoutLesson===true;i++){
   if(after.campaign.phase==='planning')assert.equal(beginExecution(after),null);
   advanceCampaignDay(after);
  }
  assert.ok(after.campaign.openingScoutLesson.contacts.length);
  await load(validateCampaign(JSON.parse(serializeCampaign(after))),'同一次许昌至陈留任务完成后的实际沿途记录');
  await click('opening-scout-report');await shot('opening-scout-report','带观察日期的沿途探报');
  await click('close');await click('dismiss-scout-lesson');await page.reload();
  await page.locator('.national-world').waitFor();assert.equal(await page.locator('.opening-scout-lesson').count(),0);
 },

 async construction(){
  const s=newCampaign(5,'red-cliffs-208','sunquan'),origin=s.cities.find(c=>c.id==='atlas-yuzhang'),officer=s.campaign.idle.find(p=>p.location===origin.id&&p.unit.id==='person-382');
  fundCities(s,40000);origin.grain=Math.floor(grainCapacity(origin)/2);syncResourceTotals(s);
  for(const [key,action] of Object.entries(ACTIONS))if(action.direction==='agriculture'&&key!=='build_farm')origin.domestic.cooldowns[key]=100;
  assert.equal(assignDomestic(s,origin.id,'agriculture',officer.unit.id),null);setDomesticAutoApprove(s,true);beginDomesticTurn(s);
  const site=origin.project.siteId;assert.equal(site,origin.id);assert.equal(beginExecution(s),null);
  for(let i=0;i<5;i++)assert.ok(advanceCampaignDay(s).dayEnded);
  cancelDomestic(s,officer.unit.id);
  for(let i=0;i<5;i++)assert.ok(advanceCampaignDay(s).dayEnded);
  validateCampaign(JSON.parse(serializeCampaign(s)));
  await load(s,'赤壁演示存档，孙瑜驻豫章，预设开工条件，豫章农田实际施工五日后撤下负责人');
  await page.locator('.faction-navigation [data-kind=city]').click();
  await page.locator('.city-directory-item[data-id="'+origin.id+'"]').click();await closeMapCard();
  await page.locator('[data-action=map-quick-manage][data-id="'+origin.id+'"]').click();
  const facilities=page.locator('.domestic-facilities');await facilities.locator('summary').click();
  const job=facilities.locator('.project-progress');assert.match(await job.innerText(),/豫章工地 · 停工 · 待农业负责人接续/);
  await waitForMap();
  await shot('construction-site','在豫章的设施栏查看本城工地与接续岗位','.domestic-facilities .project-progress');
  await page.locator('.strategy-panel [data-action=map-panel-toggle]').click();await city(site);await closeMapCard();
  const field=page.locator('[data-city="'+site+'"] [data-map-building=farm]');await field.dblclick();
  await page.locator('.is-town-focused [data-city-building=farm] .city-district-hit').click();
  const {completed,required}=constructionProjectStatus(s,origin);
  assert.ok(completed>0&&completed<required);assert.equal(required,1000);
  const text=await page.locator('.city-building-card').innerText();
  assert.ok(text.includes(`${completed} / 1,000 · ${Math.floor(completed*100/required)}%`),text);
  assert.ok(text.replace(/\s+/g,' ').includes(`耐久 ${(1000+completed).toLocaleString('zh-CN')} / 2,000`),text);
  await waitForMap();
  await shot('construction-progress','豫章农田的本次工程进度、总耐久与已付费用','.city-building-card');
 },
 async warRecovery(){
  const {damagedCity}=await import('../tests/helpers/war-damage.mjs');
  const demo=damagedCity();
  await load(demo,'演示局，许昌受过战火，市场剩余一半耐久，城防受损。');
  const first=await save();
  await city();await click('city-domestic');
  const panel=page.locator('.war-recovery');
  await panel.waitFor();
  assert.equal(await panel.locator('.recovery-card').count(),4);
  assert.match(await panel.innerText(),/治安 56/);
  await shot('recovery-city','许昌的战后损失、受损设施与四个重建方向');
  await page.setViewportSize({width:844,height:390});
  await panel.scrollIntoViewIfNeeded();
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await shot('recovery-mobile','在手机横屏上比较复耕、复市、巡防和安置所需人手');
  await page.setViewportSize({width:1440,height:900});
  await panel.locator('[data-direction="agriculture"]').click();
  await page.locator('.domestic-direction-detail .recovery-hint').waitFor();
  assert.match(await page.locator('.recovery-hint').innerText(),/复耕荒田/);
  await shot('recovery-farms','农业委任中查看复耕费用与实际可恢复的损失');
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  await page.locator('[data-personnel-choice]').first().waitFor();
  await click('close');
  assert.deepEqual((await save()).cities,first.cities);
  await load(damagedCity(),'演示局，受损许昌的轮值守军。');
  await city();await click('city-domestic');await page.locator('.watch-list summary').click();
  await shot('recovery-guard','轮值守备计入任事，调离或改任后由其他部队接班');
 },
 async officeCommand(){
  const {officeScenario,districtId,governorId,commanderId}=await import('../tests/helpers/office-petitions.mjs');
  const demo=officeScenario();
  await load(demo,'演示局，预设荀彧在许昌任职60天，荀彧、陈群、张辽各在本方立功800点。');
  const first=await save();
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').first().click();
  await page.locator('[data-action="officer-directory-tab"][data-tab="payroll"]').click();
  await page.locator('#faction-directory-query').fill('诉求');
  const openRequest=id=>page.locator('[data-action="office-review"][data-id="'+id+'"]').click();
  const answer=choice=>page.locator('[data-action="office-answer"][data-choice="'+choice+'"]').first().click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-action="office-review"]').length===3);
  await shot('office-roster','从薪册查看独立领军、出任太守和督领两城的请命');
  await openRequest(districtId);
  await page.locator('.office-petition').waitFor();
  assert.match(await page.locator('.office-petition').innerText(),/许昌兼督陈留/);
  await shot('office-district','荀彧兼督陈留前，比较许昌与陈留的督办变化');
  await page.setViewportSize({width:844,height:390});
  await shot('office-district-mobile','手机横屏核对都督职权、任期与婉拒代价');
  assert.ok(await page.locator('.office-petition').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await page.setViewportSize({width:1440,height:900});
  await answer('district');await click('close');await page.locator('.office-petition').waitFor();
  assert.deepEqual(await save(),first,'查看和取消不改变存档');
  await answer('district');await click('campaign-confirm-action');
  assert.equal((await save()).campaign.districts[0].peer,'chenliu');
  await openRequest(districtId);await answer('recall');
  await page.locator('.decision-risk').waitFor();
  await shot('office-recall','提前收权保留太守职位，确认前核对忠诚代价');
  await click('campaign-confirm-action');
  const after=await save();assert.equal(after.campaign.districts.length,0);
  assert.equal(after.campaign.domestic.loyalty[districtId],71);
  await openRequest(governorId);await answer('governor');
  await page.locator('.decision-risk').waitFor();
  await shot('office-governor','陈群请任陈留太守，核对在任期限与旧职变动');
  await click('campaign-confirm-action');
  assert.equal((await save()).cities.find(c=>c.id==='chenliu').governor,governorId);
  await openRequest(commanderId);
  await shot('office-leader','张辽请领军，从请命页筹划许昌出征');
  await page.locator('[data-task="expedition"][data-action="campaign-pick"]').click();
  await page.locator('.office-petition').waitFor({state:'detached'});
  await click('close');await page.locator('.office-petition').waitFor();
  await answer('decline');await click('campaign-confirm-action');
  const last=await save();assert.equal(last.campaign.domestic.loyalty[commanderId],77);
  validateCampaign(last);
 },
 async balanceCareer(){
  await showBalanceGoals();
  const {servingPeople}=await import('../serving-people.mjs'),{changeMerit}=await import('../progression.mjs');
  const {reviewCareer,presentPetitions}=await import('../officer-career.mjs');
  const {report}=await import('../talent-search.mjs');
  const demo=newCampaign(81);
  for(const [id,day] of [['jia',160],['liao',170],['dun',180]]){
   const o=servingPeople(demo).get(id),r=demo.campaign.talent.records[id];
   demo.campaign.day=day;demo.turn=day/10;
   if(id==='jia'){r.idleDays=70;r.idleTurns=7;}
   else r.workedDays=100;
   if(id==='liao')changeMerit(o.unit,1200);
   const queue=new Map();
   reviewCareer(demo,o,r,report,queue);presentPetitions(demo,queue,report);
  }
  demo.campaign.day=181;demo.turn=19;demo.campaign.domestic.lastFinishedDay=demo.campaign.talent.lastDay=180;
  validateCampaign(JSON.parse(serializeCampaign(demo)));
  await load(demo,'演示局，预设郭嘉闲置、张辽新增1200功绩、夏侯惇任职期间无新功',false,true);
  await click('journal');await click('journal-reports');
  const dispatch=page.locator('[data-report-node]').filter({hasText:'夏侯惇'}).filter({has:page.locator('[data-petitions]')}).first();
  await dispatch.scrollIntoViewIfNeeded();
  assert.match(await dispatch.innerText(),/求历练[\s\S]*30点新功/);
  await shot('career-report','从新诉求奏报直达本方薪册');
  await dispatch.locator('[data-petitions]').click();
  assert.equal(await page.locator('#faction-directory-query').inputValue(),'诉求');
  await page.locator('#faction-directory-query').fill('求晋阶');
  await page.waitForFunction(()=>document.querySelectorAll('[data-payroll-officer]').length===1);
  await page.locator('#faction-directory-query').fill('诉求');
  const rows=page.locator('[data-payroll-officer]');
  await page.waitForFunction(()=>document.querySelectorAll('[data-payroll-officer]').length===3);
  for(const text of ['求晋阶','求任','求历练'])assert.match((await rows.allTextContents()).join(''),new RegExp(text));
  await shot('career-petitions','薪册中搜索“诉求”，比较求任、历练和晋阶');
  await page.setViewportSize({width:844,height:390});
  await shot('career-petitions-mobile','手机横屏查看武将诉求与调阶入口');
  await page.setViewportSize({width:1440,height:900});
  await page.locator('[data-payroll-grade="liao"]').first().selectOption('4');
  assert.match(await page.locator('.decision-risk').innerText(),/足额发薪/);
  await shot('career-promotion','张辽请求晋阶，足额实领后才算兑现');
  await click('campaign-confirm-action');const promoted=await save();
  assert.equal(promoted.campaign.stipends.liao.grade,4);assert.ok(promoted.campaign.stipends.liao.career.request);
 },
 async statecraft(){
  const {discoverTalent}=await import('../talent-lifecycle.mjs');
  const {earnEndorsement}=await import('../talent-core.mjs');
  const {setRelationshipType}=await import('../relationships.mjs');
  const demo=newCampaign(417,'red-cliffs-208','sunquan');
  const home=demo.cities.find(c=>c.id==='town-26'),candidate=demo.campaign.domestic.people.find(p=>p.id==='person-263');
  candidate.cityId=home.id;
  assert.equal(setRelationshipType(demo,candidate.id,home.governor,'sworn',90),null);
  discoverTalent(demo,candidate.id,home.owner);
  earnEndorsement(demo,home,{supervisors:[{officerId:home.governor,days:5}]});
  await load(demo,'保举演示，设定蒋琬在庐江，太守程普与他相熟且有督办成果');
  await city(home.id);await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="talent"]').click();
  await page.locator('.domestic-direction-detail .list-detail-link').first().click();
  const table=page.locator('dialog.list-detail');
  assert.match(await table.innerText(),/故旧保举/);assert.match(await table.innerText(),/农商/);
  await shot('talent-local-fit','庐江的人才官比较本城农商人手，程普保举蒋琬');
  const {setDiplomaticGoal,approveDiplomaticProposal}=await import('../diplomacy.mjs');
  const s=newCampaign(417,'red-cliffs-208','sunquan'),d=s.campaign.diplomacy;
  await showAllianceGoal(s);
  assert.equal(setDiplomaticGoal(s,'peace','force-7'),null);
  const envoy=diplomaticOfficerCandidates(s,'sunquan','negotiation').find(o=>o.unit.name==='吕蒙');
  assert.ok(assignDiplomat(s,envoy.unit.id,'negotiation',{choice:'now'}).applied);
  for(const [name,target] of [['潘璋','atlas-hefei'],['徐琨','town-11']]){
   const o=scoutCandidates(s,'town-26').find(x=>x.unit.name===name);
   assert.equal(dispatchScout(s,'town-26',o.unit.id,target),null);
  }
  for(let day=1;day<=20;day++){
   if(s.campaign.phase==='planning'){
    for(const p of d.proposals.filter(x=>x.factions[0]==='sunquan'&&x.status==='pending'))
     assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
    assert.equal(beginExecution(s),null);
   }
   advanceCampaignDay(s);assert.equal(s.campaign.day,day+1);
  }
  await load(s,'赤壁孙权第21天，吕蒙议和，潘璋与徐琨分探合肥和寿春');
  await command('expedition','town-26');
  for(const id of ['person-467','person-164'])await page.locator('[data-command-army-unit="'+id+'"]').check();
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'atlas-hefei');await click('campaign-command-next');
  const pane=page.locator('.command-decree .approach-briefing');
  assert.match(await pane.innerText(),/刘表停战/);assert.match(await pane.innerText(),/寿春方向/);
  await shot('expedition-intelligence','出征前比较停战余期、去程和邻城军报','.approach-briefing');
  await page.setViewportSize({width:844,height:390});
  await shot('expedition-intelligence-mobile','手机横屏核对合肥守军与寿春方向','.approach-briefing');
 },
 async expeditionSupply(){
  await load(newCampaign(203,'guandu-200'),'官渡曹操开局，陈留张辽率现役2,000人出征汝南');
  await command('expedition','chenliu');
  await page.locator('[data-command-army-unit]:not(:disabled)').first().check();
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'runan');await click('campaign-command-next');
  const review=page.locator('.command-decree');
  assert.match(await review.innerText(),/去程粮需\s+1,080 粮 · 预计可供/);
  assert.match(await review.innerText(),/原路往返 108 天\s+2,160 粮 · 预计可供/);
  await shot('expedition-long-route','陈留出征汝南的去程与原路往返粮需','.command-decree .decision-facts:last-of-type');
 },
 async reinforcements(){
  const {s,r}=reinforcementCampaign();
  for(let day=0;day<10&&!r.battle.reinforcementCouncil;day++)advanceCampaignDay(s);
  assert.equal(r.battle.reinforcementCouncil,'pending');
  await load(null,'普通模式手动指挥的道路遭遇，夏侯渊和于禁率先抵达');
  await importSaveFixture(page,serializeCampaign(s));await page.locator('.scene-loading[open]').waitFor({state:'hidden'});
  const arrival=page.getByRole('dialog',{name:'战斗准备',exact:true});
  await arrival.getByRole('button',{name:'援军军议'}).waitFor();
  assert.match(await arrival.innerText(),/夏侯渊[\s\S]*于禁/);
  await shot('reinforcement-arrival','普通模式当前战场收到援军，可进入军议或继续作战');
  await arrival.getByRole('button',{name:'援军军议'}).click();
  assert.equal(await page.locator('.council-unit').count(),2);
  const arrivedId=r.battle.sides[0].units.find(u=>u.arrivalTick===r.battle.tick).armyId;
  await page.locator('[data-action="battle-formation"][data-army-id="'+arrivedId+'"][data-formation="circle"]').click();
  await shot('reinforcement','夏侯渊军团抵达后选方圆阵，夏侯渊与于禁编入后备席');
  await page.locator('.council-appointments>summary').click();
  await shot('reinforcement-roles','援军军议中可核对新到夏侯渊军团的军团长和军师','[data-appointment-army="'+arrivedId+'"]');

  const chibi=generateBattle(historicalBattleDraft('chibi')),b=chibi.battle;
  assert.equal(lockDeployment(b),null);while(b.tick<24&&!b.result)stepBattle(b);
  await load(chibi,'赤壁第2天，荆州前锋等候补位，刘备追击军尚在途中',true);
  await page.getByRole('button',{name:'战况',exact:true}).click();
  const intel=page.locator('#battle-sidebar');
  const waitingCount=side=>b.sides[side].units.filter(u=>u.status==='reserve'&&(u.arrivalTick??0)<=b.tick);
  const pioneers=waitingCount(1).filter(u=>u.arrivalTick===0);
  assert.ok(pioneers.length>0);
  assert.ok((await intel.locator('.reinforcement-panel').innerText()).includes(pioneers.length+'队等候补位'));
  const reserves=b.sides[0].units.filter(u=>u.status==='reserve');
  assert.equal(reserves.length-waitingCount(0).length,3);
  assert.match(await intel.locator('.battle-summary').innerText(),new RegExp(reserves.length+'\\s+预备部队'));
  assert.equal(await intel.locator('.battle-summary>div').evaluateAll(nodes=>new Set(nodes.map(n=>n.offsetTop)).size),1);
  await shot('reinforcement-intel','赤壁战况中每批援军的在场数、候补数与预计到达时间','.reinforcement-panel');
  const waiting=intel.locator('.reserve-list').last();assert.match(await waiting.innerText(),/刘备[\s\S]*关羽[\s\S]*张飞/);
  await shot('reinforcement-queue','赤壁后备序列与仍在路上的刘备、关羽、张飞','#battle-sidebar .reserve-list');
  await click('close-battle-panel');
  await page.getByRole('button',{name:'战斗日志',exact:true}).click();
  await page.locator('#battle-log-filters [data-kind="attack"]').click();
  assert.ok(await page.locator('#battle-journal .compact-journal-row').count()>0);
  await shot('battle-journal-attack','从战斗日志筛选本场的攻击记录');
  while(b.tick<71&&!b.result)stepBattle(b);
  await load(chibi,'赤壁第3天，刘备追击军即将抵达',true);
  await click('pause');
  await click('battle-reinforcement-continue');await click('choose-stratagem');
  await page.locator('.modal [data-command="retreat"]').click();
  const participation=page.locator('.modal .battle-report-units');
  await page.locator('.modal .result-breakdown > summary').click({timeout:90000});
  await participation.waitFor({timeout:90000});
  assert.match(await participation.innerText(),/程昱/);
  sample='赤壁刘备追击军抵达后下达全军撤退，结算时曹军后续船队仍在途中';
  await shot('reinforcement-report','撤退战报列出双方全部部队的战斗贡献','.battle-report-units');
 },
 async 'battle-archives'(){
  const guandu=generateBattle(historicalBattleDraft('guandu'));
  assert.equal(lockDeployment(guandu.battle),null);
  while(guandu.battle.tick<33)stepBattle(guandu.battle,{pauseForReinforcements:false});
  await load(guandu,'官渡自然交战至第2天，在同一浏览器另开赤壁',true);
  const openSlots=async()=>{await page.getByRole('button',{name:'战斗工具'}).click();await click('settings');await click('save');await page.locator('.archive-card').first().waitFor();};
  await openSlots();assert.match(await page.locator('#archive-name').inputValue(),/官渡/);
  await page.locator('#archive-name').fill('北方主攻');await click('archive-create');await page.locator('.archive-card h3').filter({hasText:'北方主攻'}).waitFor();
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'保存并返回模式首页'}).click();await click('campaign-lobby');
  await page.locator('.lobby-resume').waitFor();assert.match(await page.locator('.lobby-resume').innerText(),/已暂停/);
  await shot('historical-resume','战役列表显示最近战役的地图、进度与继续入口');
  await page.locator('[data-history="chibi"]').click();await click('launch-custom');await click('scenario-launch-confirm');
  await page.locator('#battle-board').waitFor();await openSlots();
  assert.match(await page.locator('#archive-name').inputValue(),/赤壁/);
  assert.match(await page.locator('.archive-card').filter({hasText:'北方主攻'}).innerText(),/官渡/);
  await shot('historical-archives','赤壁自动存档与官渡命名档显示各自地图和阶段');
 },
 async 'battle-review'(){
  const chibi=generateBattle(historicalBattleDraft('chibi')),b=chibi.battle;
  const [first,second]=b.sides[0].units.filter(u=>u.status==='active');
  const reserve=b.sides[0].units.find(u=>u.status==='reserve'&&!u.arrivalTick&&u.arrivalConfirmed!==false);
  assert.equal(deployUnit(b,first.id,second.x,second.y),null);
  assert.equal(deployUnit(b,reserve.id,first.x,first.y),null);
  syncCouncilDeployment(chibi);assert.equal(lockDeployment(b),null);
  chibi.testScenario.openingDeployment=captureScenarioDeployment(b);
  while(!b.result)stepBattle(b,{pauseForReinforcements:false});
  settleBattle(chibi);validateSave(chibi);
  await load(chibi,'赤壁原图第'+battleDay(b.tick)+'天自然结算，核对战后缺职',true);
  const leader=page.locator('[data-postbattle-appointment-role]:enabled').first();
  await leader.selectOption({index:2});const selected=await leader.inputValue();assert.ok(selected);await shot('standalone-appointments','孙刘联军战后补任，可在确认之前查看日志');
  await click('scenario-journal');await page.locator('[data-action="scenario-journal-filter"][data-kind="tactic"]').click();
  assert.ok(await page.locator('.modal-backdrop .journal-row p').count()>0);
  await shot('standalone-journal','赤壁战后按战法筛选本场战斗日志');
  await page.keyboard.press('Escape');assert.equal(await leader.inputValue(),selected);
  await click('postbattle-appointments-confirm');await a('retry-scenario').first().waitFor();
  await shot('standalone-report','赤壁战果、战斗日志与重试选项');
  await click('retry-scenario');await page.locator('#battle-board').waitFor();
  await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready');
  await shot('standalone-retry-deployment','同局重试回到原图，可再次调整首发与站位');
 },
 async interface(){
  await load(null,'首次进入游戏');
  await shot('lobby','游戏主菜单');
  await click('strategy');
  await shot('scenarios','普通模式剧本');
  await page.locator('[data-action="select-national-scenario"][data-scenario="guandu-200"]').click();
  await page.locator('button[data-action="select-national-faction"][data-faction="cao"]').click();
  await shot('faction','势力选择与开始');
  await load(null,'独立战役开局');
  await click('campaign-lobby');
  await shot('custom','历史模板与自定义战役');
  await load();
  await shot('map','天下地图与势力命令');
  await click('settings');
  await shot('settings','声音表现与存档设置');
  await load(generateBattle(defaultCustomBattle()),'独立战役布阵演示',true);
  await shot('battlefield','战前战场与双方部队');
 },
 async armyOrders(){
  const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.id==='xuchang'),army=fieldFromCity(s,home.id,{ids:home.units.filter(u=>!u.cityGuard&&u.id!==home.governor).slice(0,2).map(u=>u.id)});
  assert.equal(orderCampaignArmy(s,army.id,'chenliu'),null);
  army.travel={from:army.location,to:army.route[0],road:'main',progress:roadDistance(s,army.location,army.route[0])/3};recordOfficerActivities(s);updateVision(s);
  await load(s,'筹划阶段中途行军的己方军团，点选后驻守或变更目的地');await city(army.location);await closeMapCard();
  const card=()=>page.locator(`[data-campaign-army="${army.id}"]`);
  await card().press('Enter');const before=await save();await shot('army-card','军团驻守、变更目的地与兵员粮草');
  await page.setViewportSize({width:844,height:390});await shot('army-card-landscape','手机横屏军团驻守与变更目的地');await click('campaign-order-hold');await shot('army-hold-landscape','手机横屏驻守确认');await page.keyboard.press('Escape');assert.deepEqual(await save(),before);
  await page.setViewportSize({width:1440,height:900});await card().press('Enter');await click('campaign-order');await chooseCommandTarget(page,'chenliu');await shot('march-route','从当前路段位置变更目的地');await click('campaign-command-next');await shot('march-review','变更目的地最终核阅');await click('campaign-command-cancel');assert.deepEqual(await save(),before);
  await card().press('Enter');await click('campaign-order-hold');await shot('army-hold','就地驻守确认与粮草消耗');await click('campaign-confirm-action');
  await page.waitForFunction(async id=>{const raw=await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2');return JSON.parse(raw).armies.find(a=>a.id===id)?.route.length===0;},army.id);
  const held=(await save()).armies.find(a=>a.id===army.id);assert.deepEqual(held.travel,army.travel);assert.equal(held.target,null);assert.equal(held.supply,army.supply);assert.deepEqual(held.units,army.units);
  await page.reload();await card().waitFor();await page.locator('.scene-loading[open]').waitFor({state:'hidden'});assert.equal(await card().getAttribute('data-army-state'),'stationed');await card().press('Enter');await click('campaign-order');await chooseCommandTarget(page,'chenliu');await click('campaign-command-next');await click('campaign-pick-confirm');
  await page.waitForFunction(async id=>{const raw=await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2');return JSON.parse(raw).armies.find(a=>a.id===id)?.route.length>0;},army.id);
  assert.deepEqual((await save()).armies.find(a=>a.id===army.id).travel,army.travel);
  await card().press('Enter');await click('map-object-manage');await shot('army-menu','军团管理中的驻守与变更目的地','.strategy-panel [data-action="campaign-order-hold"]');
  assert.equal(dispatchScout(s,home.id,scoutCandidates(s,home.id)[0].unit.id,'luoyang'),null);
  await load(s,'许昌同时派出军团与斥候，斥候负责人留在本城');
  await city(home.id);await closeMapCard();await waitForMap();
  const scout=page.locator('.scout-company.figure-ready').first();
  await scout.waitFor();await card().locator('[data-map-figure="army"].figure-ready').waitFor();
  const box=await scout.boundingBox(),view=await page.locator('.national-world').getAttribute('data-camera-view-box');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-430);
  await page.waitForFunction(before=>document.querySelector('.national-world')?.dataset.cameraViewBox!==before,view);
  await waitForMap();await shot('map-companies','举旗的军团与携弓的单骑斥候');
 },
 async 'treasure-editor'(){
  await load(null,'宝物初始配置编辑演示');await click('treasure-editor');
  await page.locator('[data-treasure-editor-action="select"][data-id="skyHalberd"]').click();
  await page.locator('[data-treasure-editor-field="name"]').fill('试制画戟');
  await page.locator('[data-treasure-editor-field="kind"]').selectOption('bond');
  await page.locator('[data-treasure-editor-field="effect"]').selectOption('bondTiger');
  await page.locator('[data-treasure-editor-action="save"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-treasure-editor-status]')?.textContent==='已保存'&&getComputedStyle(document.getElementById('toast')).opacity==='0');
  await page.locator('[data-treasure-editor-field="query"]').fill('吴子');
  await page.locator('[data-treasure-editor-action="select"][data-id="wuzi"]').click();
  assert.match(await page.locator('.treasure-editor-effect').innerText(),/先锋/);
  await shot('treasure-editor','吴子的羁绊与用兵取意');await page.setViewportSize({width:844,height:390});await shot('treasure-editor-landscape','宝物编辑器手机横屏');
 },
 async governor(){
  const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='chenliu');
  await load(s,'官渡剧本陈留：实际选人任命太守、另行委托审批及解除');
  await city(c.id);await page.locator('[data-action="map-city-commands"][data-group="personnel"]').click();await shot('governor-entry','城市人事中的太守任命入口');
  await page.locator('.city-command-grid [data-task="governor"]').click();
  const choice=page.locator('[data-personnel-choice]:not(:disabled)').first(),id=await choice.getAttribute('data-personnel-choice');await choice.check();
  const before=await save();await page.keyboard.press('F1');await page.locator('.page-guide-coach[data-guide-topic="governor"]').waitFor();
  await page.waitForFunction(()=>Number(document.querySelector('.page-guide-coach')?.dataset.guideTargetCount)>0);
  await shot('governor-guide','任命太守时比较人选');
  await page.setViewportSize({width:390,height:844});await shot('governor-guide-mobile','手机上的太守任命指引');
  await page.locator('[data-guide-action="step"][data-guide-index="1"]').click();await page.waitForFunction(()=>Number(document.querySelector('.page-guide-coach')?.dataset.guideTargetCount)>0);
  assert.deepEqual(await save(),before,'reading appointment help never appoints or changes resources');await page.locator('.page-guide-x').click();assert.ok(await choice.isChecked());
  await page.setViewportSize({width:1440,height:900});await shot('governor','比较施政倾向、最高加成和每旬常规增收');
  await page.locator('tr.selected [data-outlook="policy"] button').click();
  const policy=page.locator('dialog.list-detail');
  assert.match(await policy.innerText(),/偏重/);
  await policy.getByRole('button',{name:'返回',exact:true}).click();
  await page.locator('tr.selected [data-outlook="examples"] .list-detail-link').click();
  const examples=page.locator('dialog.list-detail');
  await examples.waitFor();
  assert.equal(await examples.locator('tbody tr').count(),6);
  assert.match(await examples.innerText(),/守城操演/);
  await shot('governor-supervision','以六类具体事务比较太守督办效果');
  await examples.getByRole('button',{name:'返回',exact:true}).click();
  assert.ok(await choice.isChecked());assert.deepEqual(await save(),before);
  await click('campaign-pick-confirm');
  let current=await save();assert.equal(current.cities.find(x=>x.id===c.id).governor,id);assert.equal(current.cities.find(x=>x.id===c.id).domestic.approvalGovernor,null,'appointment does not delegate approval');
  await click('faction-domestic');const control=page.locator(`[data-action="domestic-governor-approval"][data-city="${c.id}"]`);await control.scrollIntoViewIfNeeded();await shot('governor-delegation','任命后在城市审批中另行开启委托');
  const undelegated=await save();await page.keyboard.press('F1');await page.locator('.page-guide-coach[data-guide-topic="affairs"]').waitFor();await page.locator('[data-guide-action="step"][aria-label="委托太守审批"]').click();
  await page.waitForFunction(()=>Number(document.querySelector('.page-guide-coach')?.dataset.guideTargetCount)>0);await shot('governor-delegation-guide','内政指引框选城市审批表');
  await page.setViewportSize({width:390,height:844});await shot('governor-delegation-guide-mobile','手机上的太守审批委托指引');assert.deepEqual(await save(),undelegated,'reading delegation help never toggles approval');await page.locator('.page-guide-x').click();
  await page.setViewportSize({width:1440,height:900});await control.click();current=await save();assert.equal(current.cities.find(x=>x.id===c.id).domestic.approvalGovernor,id);await shot('governor-delegated','本城已开启太守审批，仍可随时收回');await click('close');
  await closeCouncil(page);
  await city(c.id);await page.locator('.city-command-menu [data-action="campaign-info-detail"]').click();await page.locator('[data-action="map-object-manage"][data-kind="city"]').click();
  await page.locator(`.city-affairs[data-city-disclosure="${c.id}:offices"]>summary`).click();await shot('governor-assigned','城市管理中的现任太守、审批开关与解除入口','[data-action="campaign-clear-governor"]');
  const assigned=await save();await page.keyboard.press('F1');await page.locator('.page-guide-coach[data-guide-topic="city"]').waitFor();await page.locator('[data-guide-action="step"][data-guide-index="4"]').click();await shot('governor-management-guide','城市指引框选太守管理与解除入口');assert.deepEqual(await save(),assigned);await page.locator('.page-guide-x').click();
  await click('campaign-clear-governor');current=await save();assert.equal(current.cities.find(x=>x.id===c.id).governor,null);assert.equal(current.cities.find(x=>x.id===c.id).domestic.approvalGovernor,null);await shot('governor-removed','解除太守后同步收回本城审批委托');
 },
 async transportCycles(){
  const s=newCampaign(203,'guandu-200'),carrier=treasureOfficerRows(s).find(o=>o.unit.id==='person-195');assert.ok(carrier);
  if(s.cities.find(c=>c.id===carrier.location).governor===carrier.unit.id)assert.equal(appointGovernor(s,carrier.location,'person-332'),null);
  await load(s,'谯城改任太守后，由无兵无伤兵的国渊安排循环运粮');await command('transfer',carrier.location);await page.locator('[data-personnel-choice="'+carrier.unit.id+'"]').check();await click('campaign-command-next');await chooseCommandTarget(page,'chenliu');
  await page.locator('[data-transfer-cargo="grain"]').fill('47');await page.locator('.transport-options summary').click();await page.locator('[data-transfer-cycles]').selectOption('3');assert.ok(await a('campaign-command-next').isEnabled());await shot('transport-cycles','无部队与伤兵的漕运人员选择真实循环批次');
 },
 async lightTransfer(){
  const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),o=s.campaign.idle.find(o=>o.location===c.id&&o.unit.id!==c.governor&&!o.unit.troops&&!o.unit.wounded);assert.ok(o);
  await load(s,'真正空身、无部队无伤兵且不携物资的人员调任演示');await command('transfer',c.id);await page.locator(`[data-personnel-choice="${o.unit.id}"]`).check();await shot('light-transfer-person','选择真正空身的调任武将');
  await click('campaign-command-next');await chooseCommandTarget(page,'chenliu');await shot('light-transfer-target','空身人员选择终点，金粮与预备兵保持零');await click('campaign-command-next');
  assert.ok(!(await page.locator('.transport-cargo').innerText()).includes('随行兵力'));await shot('transfer-empty-review','空身调任核阅：无随行部队与物资');
 },
 async revolt(){
  const s=newCampaign(417,'guandu-200','cao'),c=s.cities.find(c=>c.id==='town-18'),id=c.governor;
  s.campaign.domestic.loyalty[id]=42;s.campaign.revolts.seed=1972;
  setDomesticAutoApprove(s,true);s.campaign.domestic.incidents.enabled=false;
  const advance=()=>{assert.equal(beginExecution(s),null);for(let i=0;i<10;i++)assert.equal(advanceCampaignDay(s).dayEnded,true);validateCampaign(JSON.parse(serializeCampaign(s)));};
  const label='官渡演示，预设长安太守忠诚动摇及反叛抽签种子，按旬正常结算，仅演示操作';
  advance();assert.equal(s.campaign.revolts.warnings[id].city,c.id);
  await load(s,label,false,true);
  if(!await page.locator('.report-dispatch').count()){await click('journal');await click('journal-reports');}
  const alert=page.locator('[data-report-node]').filter({hasText:'有自立之意'}).first();
  await alert.scrollIntoViewIfNeeded();await shot('revolt-warning','自立传闻尚未证实，可从奏报前往当地人才事务');
  await alert.locator('[data-action="domestic-direction-open"]').click();
  await page.locator('[data-domestic-direction-detail="talent"]').waitFor();
  await load(structuredClone(s),label);
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').first().click();
  await page.locator('[data-action="officer-directory-tab"][data-tab="payroll"]').click();
  await page.locator('#faction-directory-query').fill('钟繇');
  await page.locator('[data-payroll-officer="'+id+'"] .payroll-warning').waitFor();
  const viewport=page.viewportSize();
  await page.setViewportSize({width:1440,height:1080});
  await page.locator('.payroll-rules summary').click();
  await shot('revolt-payroll','在薪册按姓名核对自立传闻，展开查看应对办法');
  const listed=await page.locator('[data-payroll-officer="'+id+'"] [data-field="loyalty"]').innerText();
  await page.locator('[data-payroll-officer="'+id+'"] [data-action="faction-object"]').click();
  const overview=page.locator('[data-info-kind="officer"] [data-info-section="overview"]');
  const loyalty=overview.locator('div').filter({has:page.getByText('忠诚',{exact:true})}).locator('dd');
  await loyalty.waitFor({state:'visible',timeout:4500});
  assert.equal(await loyalty.innerText(),loyaltyText(s.campaign.domestic.loyalty[id]));
  assert.equal(await loyalty.innerText(),listed);
  await page.setViewportSize({width:1366,height:768});
  const fullSheet=async()=>{
   const sheet=page.locator('.modal .officer-sheet');
   assert.equal(await sheet.locator('.officer-ratings dt').count(),5);
   assert.ok(await sheet.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.modal-footer').getBoundingClientRect().top+1));
  };
  await fullSheet();
  await shot('officer-loyalty','在武将基本页对照所属、当前忠诚、五维和性格');
  const sheet=page.locator('.modal .officer-sheet');
  assert.equal(await sheet.locator('[data-info-section="troops"],[data-info-section="work"]').count(),0);
  await sheet.locator('.affiliation-links [data-kind="unit"]').click({timeout:4500});
  await page.locator('[data-info-kind="unit"] [data-info-section="troops"]').waitFor({timeout:4500});
  await shot('officer-unit','点所属的部队名，查看现役兵与伤兵','[data-info-section="troops"]');
  await page.locator('[data-action="campaign-info-back"]').click();
  assert.equal(await loyalty.innerText(),listed);
  const desktopOnly=process.argv.includes('--desktop-only');
  if(!desktopOnly){
   await page.setViewportSize({width:390,height:844});
   assert.equal(await loyalty.innerText(),listed);
   await fullSheet();
   await shot('officer-loyalty-mobile','手机上查看武将的当前忠诚');
   await page.setViewportSize({width:844,height:390});
   await shot('officer-loyalty-landscape','横屏查看所属、忠诚和五维');
   await page.setViewportSize({width:390,height:844});
  }
  await page.locator('[data-action="campaign-info-page"][data-page="交情"]').click();
  const list=page.locator('.relationship-list');
  await list.waitFor({timeout:4500});
  if(!desktopOnly)await shot('officer-relations-mobile','手机上查阅与已知武将的交情');
  await page.setViewportSize(viewport);
  const query=page.locator('#officer-relationship-query');
  await query.fill('亲密');
  await page.waitForFunction(()=>{
   const rows=[...document.querySelectorAll('.relationship-list tbody tr')];
   return rows.length&&rows.every(row=>row.cells[3]?.textContent==='亲密');
  });
  const peer=list.locator('[data-kind="officer"]').first();
  await peer.click();await loyalty.waitFor();
  await page.locator('[data-action="campaign-info-back"]').click();
  assert.equal(await query.inputValue(),'亲密');
  await query.fill('曹操');
  await page.waitForFunction(()=>document.querySelector('.relationship-list tbody button')?.dataset.id==='cao');
  await peer.click();
  await shot('officer-ruler','从交情页点姓名查看对方的武将资料');
  await page.locator('[data-action="campaign-info-page"][data-page="交情"]').click();
  await list.waitFor({timeout:4500});
  await shot('officer-relations','查阅曹操与各人的关系和当前交情');
  const sort=list.locator('[data-sort-key="score"]');
  for(const direction of ['asc','desc']){
   await sort.click();
   const values=(await list.locator('.relation-score').allTextContents()).map(label=>OFFICER_BANDS.relationship.labels.indexOf(label));
   assert.ok(values.every(n=>n>=0));
   assert.ok(values.length>1&&Math.min(...values)<Math.max(...values));
   assert.deepEqual(values,[...values].sort((a,b)=>direction==='asc'?a-b:b-a));
  }
  await page.locator('[data-action="campaign-info-back"]').click();
  await list.waitFor({timeout:4500});
  await page.locator('[data-action="campaign-info-page"][data-page="基本"]').click({timeout:4500});
  await page.getByText('情义',{exact:true}).first().waitFor({timeout:4500});
  await shot('revolt-ambition','在基本页对照性情、志向、情义与忠诚');
  advance();assert.notEqual(c.owner,'cao');
  await load(s,label,false,true);
  if(!await page.locator('.report-dispatch').count()){await click('journal');await click('journal-reports');}
  const loss=page.locator('[data-report-node]').filter({hasText:'据城反叛'}).first();
  await loss.scrollIntoViewIfNeeded();await shot('revolt-outcome','失城奏报列出起兵者与拒绝追随的部属');
 },
 async loyalty(){
  const s=newCampaign(203,'guandu-200'),target='person-409';
  const post=structuredClone(s);
  post.campaign.domestic.loyalty[target]=55;post.campaign.talent.seed=0;
  resolveTalentResignations(post,cancelDomestic);recordOfficerActivities(post);
  await load(post,'张勋驻钟离，府不设人才委任',false,true);
  if(!await page.locator('.report-dispatch').count()){await click('journal');await click('journal-reports');}
  const warning=page.locator('.report-dispatch').filter({hasText:'张勋'});
  await warning.waitFor();assert.match(await warning.innerText(),/忠诚偏低/);
  assert.equal(await warning.locator('[data-action="domestic-direction-open"]').count(),0);
  await shot('loyalty-post','府的忠诚提醒没有不可用的人才委任入口');
  // Zhongli is now an outpost. Seat this idle officer in a main city
  // so the warning can lead to an actual local talent appointment.
  const officer=s.campaign.idle.find(o=>o.unit.id===target);
  assert.equal(officer.faction,'cao');officer.location='xuchang';
  const {prepareCityUnits}=await import('../campaign-muster.mjs');
  assert.equal(prepareCityUnits(s,'xuchang',[target]),null);
  const town=s.cities.find(c=>c.owner==='cao'&&cityPersonnel(s,c.id).some(o=>o.unit.id===target));
  const home=town.id,executor=cityPersonnel(s,home).map(o=>o.unit).filter(u=>u.id!==target&&u.id!==town.governor).sort((a,b)=>b.charm-a.charm)[0].id;
  s.campaign.domestic.loyalty[target]=55;s.campaign.talent.seed=0;
  resolveTalentResignations(s,cancelDomestic);recordOfficerActivities(s);
  await load(s,'低忠诚提醒演示：张勋驻许昌，忠诚动摇但未离职',false,true);
  if(!await page.locator('.report-dispatch').count()){await click('journal');await click('journal-reports');}
  const reminder=page.locator('.report-dispatch').filter({hasText:'张勋'});
  await reminder.waitFor();assert.match(await reminder.innerText(),/忠诚偏低（动摇）/);
  assert.doesNotMatch(await reminder.innerText(),/预计|将于|倒计时|30天/);
  await shot('loyalty-warning','忠诚偏低提醒及人才事务入口');
  await reminder.locator('[data-action="domestic-direction-open"][data-direction="talent"]').click();
  await page.locator('[data-domestic-direction-detail="talent"]').waitFor();
  assert.match(await page.locator('.modal-header').last().innerText(),/人才/);
  await shot('loyalty-talent',`直接进入${town.name}的人才方向，查看岗位及负责人`);
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  await page.locator(`[data-personnel-choice="${executor}"]`).check();
  await shot('loyalty-appointment','按魅力及相关特性选择人才负责人');
  await click('campaign-pick-confirm');await page.locator('[data-domestic-officer="'+executor+'"]').waitFor();
  const saved=await save();assert.ok(saved.campaign.domestic.assignments.some(a=>a.cityId===home&&a.direction==='talent'&&a.officerId===executor));
  assert.equal(saved.campaign.domestic.loyalty[target],55,'任命负责人不能提前增加目标忠诚');
  await shot('loyalty-assigned','人才负责人已委任，安抚须实际办理才提高忠诚');
  await click('close');await click('close');await dismiss();
  await page.locator('.faction-navigation [data-action="faction-directory"][data-kind="officer"]').click();
  await page.locator('[data-action="officer-directory-tab"][data-tab="abilities"]').click();
  await page.locator('[data-sort-key="loyalty"]').click();
  await shot('loyalty-roster','人才名册能力页查看当前忠诚');
 },
 async transportMovement(){
  await groups.lightTransfer();
  const s=newCampaign(203,'guandu-200'),unit=s.cities.find(c=>c.id==='xuchang').units.find(u=>u.id==='dun');
  assert.equal(transferOfficer(s,unit.id,'chenliu',{cargo:{gold:0,grain:500,manpower:200}}),null);
  s.campaign.ai.lastPlanDay=s.campaign.day;beginExecution(s);advanceCampaignDay(s);
  const carrier=s.campaign.idle.find(o=>o.unit.id===unit.id);assert.ok(carrier?.journey.progress>0);
  await load(s,'通过共同调任处理器下令并真实推进一天的运兵与物资混载演示，未修改道路、速度或位置');
  await city(carrier.location);await closeMapCard();
  const marker=page.locator(`[data-transport-officer="${unit.id}"]`);
  await panMapTo(page,await marker.evaluate(el=>({x:+el.dataset.x,y:+el.dataset.y})));
  await shot('transport-running','运输队沿实际道路移动并显示在途位置');
  await marker.press('Enter');await shot('transport-detail','运输队的随行兵力、物资、路段与剩余天数');
  await page.setViewportSize({width:844,height:390});await shot('transport-detail-landscape','手机横屏滚动查看随行物资与兵力','[data-info-section="status"] .posting-table tbody tr:last-child');
  await groups.transportCycles();
 },
 async scoutContacts(){
  await load(campaignWithScoutReport(),'陈留派往许昌的斥候到达尉氏，下一旬核对沿途报告');
  await councilCommand(page,'scout-open');await page.locator('.scout-contact-list>summary').first().click();
  await shot('scout-contacts','任务收到的有日期情报');await click('scout-report');await shot('scout-report','侦察报告的观察日期与具体情报');
 },
 async scouting(){
  const {s,id}=busyFixture(),home='xuchang',target=scoutTargets(s,home)[0];
  assert.ok(target);await load(s,'在办内政人员转任侦察的隔离演示：返回保留原工作，立即执行后才解除');
  await click('scout-open');await shot('scout-source','侦察先确定派出城市');await page.locator('#scout-city').click();await shot('scout-cities','侦察派出城市表');await click('assignment-picker-cancel');await chooseAssignment(page,'#scout-city',home);
  await page.locator('#scout-officer').click();await shot('scout-officers','侦察执行人表');await click('assignment-picker-cancel');await chooseAssignment(page,'#scout-officer',id);
  await page.locator('[data-action="map-target-open"][data-kind="scout-target"]').click();await page.locator(`[data-command-city="${target.id}"]`).press('Enter');await shot('scout-endpoint-map','在地图选择侦察终点并确认');await click('map-target-confirm');await shot('scout-route','侦察终点路线与预计抵达');
  const before=await save();await click('scout-dispatch');await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').waitFor();
  assert.equal(await page.locator('[data-action="campaign-order-choice"][data-choice="after"]').count(),0);assert.deepEqual(await save(),before);await shot('player-handoff','侦察与在办事务冲突：返回保留原工作，立即执行才中止');
  await click('campaign-command-return');assert.deepEqual(await save(),before);await click('scout-dispatch');await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').click();
  const after=await save();assert.ok(after.campaign.scouting.tasks.some(t=>t.officerId===id));assert.ok(!after.campaign.domestic.assignments.some(a=>a.officerId===id));assert.equal(after.campaign.scouting.tasks.find(t=>t.officerId===id).lastDay,0);await shot('scout-running','侦察派遣后待出发，实际执行才开始观察');
  for(let i=0;i<60&&(after.campaign.phase!=='planning'||after.campaign.scouting.tasks.some(t=>t.officerId===id));i++){if(after.campaign.phase==='planning')assert.equal(beginExecution(after),null);for(const battle of activeBattles(after).filter(r=>r.awaiting))chooseEncounter(after,battle.id,false);advanceCampaignDay(after);}
  assert.equal(after.campaign.scouting.tasks.some(t=>t.officerId===id),false);await load(after,'已付费的侦察任务沿真实道路执行至抵达，任务结束并释放负责人，保留限时视野');await click('scout-open');await shot('scout-completed','抵达后斥候和任务消失，已留下的视野保留');
  const detour=newCampaign(203,'coalition-190'),scout=scoutCandidates(detour,'chenliu')[0].unit;
  await load(detour,'群雄讨董，陈留派'+scout.name+'负责侦察许昌，比较直达与绕行草稿');
  await click('scout-open');await chooseAssignment(page,'#scout-city','chenliu');await chooseAssignment(page,'#scout-officer',scout.id);
  await page.locator('[data-command-city="xuchang"]').press('Enter');
  await shot('scout-detours','选许昌后，比较途经鄢陵或虎牢关的用时与费用');
  await page.locator('[data-action="scout-via"][data-id="junction:atlas-qiao:xuchang"]').click();
  assert.equal(await page.locator('.scout-itinerary [data-list-detail]').innerText(),'3 段');
  await shot('scout-via','途经鄢陵，终点仍是许昌');
  await page.locator('.scout-itinerary button').click();
  await shot('scout-legs','逐段核对侦察路线');
  await page.locator('dialog.list-detail').getByRole('button',{name:'返回',exact:true}).click();
  await page.setViewportSize({width:844,height:390});await page.locator('[data-action="map-target-open"][data-kind="scout-target"]').click();
  await shot('scout-landscape','横屏核对完整途经路线，确认前可撤销改线');
 },
 async listDetails(){
  const openList=async(trigger,id,title)=>{
   const before=await save();
   await trigger.click();
   const dialog=page.locator('dialog.list-detail[open]');
   await dialog.locator('tbody tr').first().waitFor();
   await shot(id,title);
   await dialog.getByRole('button',{name:'返回'}).click();
   assert.deepEqual(await save(),before);
  };
  await load();await page.locator('.self-city-navigation').click();
  const list=page.locator('.map-quick-directory');
  await list.locator('[data-filter="idle"]').click();
  await list.locator('[data-action="map-quick-select"][data-id="xuchang"]').click();
  await closeMapCard();await shot('city-directory','筛选有空闲武将的城市');
  await openList(list.locator('.map-quick-staff [data-list-detail]'),'city-idle-officers','查看本城空闲武将');
  await load(newCampaign(203,'coalition-190'),'群雄讨董，陈留派荀攸途经鄢陵侦察许昌');
  await click('scout-open');await chooseAssignment(page,'#scout-city','chenliu');await chooseAssignment(page,'#scout-officer','yu');
  await page.locator('[data-command-city="xuchang"]').press('Enter');
  await page.locator('[data-action="scout-via"][data-id="junction:atlas-qiao:xuchang"]').click();
  await shot('scout-via','途经鄢陵，终点仍是许昌');
  await openList(page.locator('.scout-itinerary [data-list-detail]'),'scout-legs','逐段核对侦察路线');
  const s=newCampaign(33,'guandu-200');fieldFromCity(s,'xuchang');
  await load(s,'官渡许昌驻军使用本城兵源整补');await military('recruit');
  const candidates=page.locator('[data-military-unit]:enabled');await candidates.nth(0).check();await candidates.nth(1).check();
  await shot('army-recruit','核对预备兵与编制缺额');await click('military-next');await shot('army-recruit-review','核对补员总数与实际用金');
  await openList(page.locator('[data-list-detail][aria-label^="逐队补员"]'),'army-recruit-units','逐队核对补员人数');
 },
 async incidentReview(){
  const {domesticIncidentFixture,warehouseRiskFixture}=await import('./domestic-incident-fixture.mjs');
  await load(warehouseRiskFixture(),'许昌仓储霉变，进入下旬筹划');
  await click('faction-domestic');
  await page.locator('[data-city-event="mold"] button').click();
  await page.getByRole('heading',{name:'许昌 · 仓储霉变',exact:true}).waitFor();
  await shot('incident-risks','核对本城尚有几天能保粮、办理费用和当前负责人');
  const s=domesticIncidentFixture(false);
  acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));
  while(s.campaign.day<11)assert.ok(advanceCampaignDay(s).dayEnded);
  await load(s,'许昌强夺市货，到下一旬主动核对实际损失');
  assert.equal(await page.locator('.domestic-alert-list').count(),0);
  await click('journal');
  await shot('journal-reports','从日志打开本旬与上旬的奏报');
  await click('journal-reports');
  const card=page.locator('[data-report-node]').filter({hasText:'强夺市货'});
  await card.waitFor();
  await shot('incident-optional','查看已结算的人物纪事及其他城中消息','[data-report-node]:has-text("强夺市货")');
  await page.getByRole('button',{name:'返回日志',exact:true}).click();
  await page.locator('.modal-header [data-action="close"]').last().click();
  await click('faction-domestic');
  const story=page.locator('[data-city-incident]').filter({hasText:'强夺市货'});
  const before=await save();
  await shot('incident-review','内政页下方可查本方城池的上旬纪事','[data-city-incident]');
  await story.getByRole('button').click();
  const detail=page.locator('.modal').filter({has:page.getByRole('heading',{name:'内政纪事',exact:true})});
  assert.match(await detail.innerText(),/预备兵减少800.+交情泛泛 → 疏远/);
  await page.setViewportSize({width:1440,height:1050});
  await shot('incident-receipt','核对荀彧和夏侯惇的交情及事发时实际扣除的预备兵');
  await detail.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
 },
 async workDetails(){
  const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang');
  const ids=cityPersonnel(s,c.id).map(o=>o.unit.id).filter(id=>id!==c.governor);
  const assign=direction=>assert.equal(assignDomestic(s,c.id,direction,ids.shift()),null);
  fundCities(s,40000);
  ['technology','commerce','military','military','commerce','martial','commerce','military'].forEach(assign);
  setDomesticAutoApprove(s,true);beginDomesticTurn(s);setDomesticAutoApprove(s,false);
  ['technology','talent','talent'].forEach(assign);
  const label='官渡剧本，许昌增资并委任多名负责人，展示在办和待命状态';
  await load(s,label);await info('city',c.id);
  const count=page.locator('[data-info-section="status"] [data-page="武将与内政"]');
  const jobs=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.action);
  assert.equal(await count.innerText(),jobs.length+' 项');
  await shot('city-work-count','点“在办”的项数');await count.click();
  const table=page.locator('[data-info-section="work"] tbody');
  await table.waitFor();assert.equal(await table.locator('tr').filter({hasText:'办理中'}).count(),jobs.length);
  await shot('city-work','逐人查看事务和剩余天数');
  const worker=jobs.find(a=>c.units.some(u=>u.id===a.officerId))||jobs[0];
  await table.locator('[data-kind="officer"][data-id="'+worker.officerId+'"]').first().click({timeout:4500});
  const task=page.locator('.affiliation-links [data-kind="work"]');
  await task.waitFor({timeout:4500});assert.equal(await task.getAttribute('data-id'),worker.officerId);
  await shot('officer-duty','所属列出当前城池、承办的内政和所领部队');
  await task.click();
  const workView=page.locator('.officer-object[data-info-kind="work"] .posting-table');
  await workView.waitFor({timeout:4500});assert.match(await workView.innerText(),/剩余时间[\s\S]*已付费用/);
  await shot('officer-work','点所属的内政事务，查看进度、费用与督办');
  await page.locator('[data-action="campaign-info-back"]').click();await task.waitFor({timeout:4500});
  const unitLink=page.locator('.affiliation-links [data-kind="unit"]');
  assert.equal(await unitLink.getAttribute('data-id'),worker.officerId);
  await unitLink.click();await page.locator('[data-info-kind="unit"] [data-info-section="troops"]').waitFor({timeout:4500});
  await page.locator('[data-action="campaign-info-back"]').click();await task.waitFor({timeout:4500});
  await page.locator('.affiliation-links [data-kind="city"]').click();
  await page.locator('[data-info-kind="city"] [data-info-section="resources"]').waitFor({timeout:4500});
  await page.locator('[data-action="campaign-info-back"]').click();await task.waitFor({timeout:4500});
  await load(s,label);await click('faction-domestic');
  const list=page.locator('.domestic-work-overview');
  await shot('domestic-jobs','点事务名查看费用和计划','.domestic-work-overview');
  const recruit=jobs.find(a=>a.action.recruitMode==='replenish');
  await list.locator(`[data-domestic-work="${recruit.officerId}"] [data-action="text-details"]`).click();
  const detail=page.locator('.text-detail-view');await detail.waitFor();
  assert.match(await detail.innerText(),/督办太守/);
  await shot('domestic-job-detail','核对经办人、太守督办与拟补部队');
  await load(s,label);await city(c.id);
  await page.locator('[data-action="map-city-commands"][data-group="personnel"]').click();
  await page.locator('.city-command-grid [data-task="governor"]').click();
  const before=await save();
  const choice=page.locator('[data-personnel-choice]:not(:disabled)').first();
  await choice.check();await page.locator('tr.selected [data-outlook="examples"] .list-detail-link').click();
  const duties=page.locator('dialog.list-detail');
  await duties.waitFor();assert.equal(await duties.locator('tbody tr').count(),jobs.length);
  assert.match(await duties.innerText(),/经办人/);
  await shot('governor-duties','按许昌在办事务与经办人比较太守督办预估');
  await duties.getByRole('button',{name:'返回',exact:true}).click();
  assert.ok(await choice.isChecked());assert.deepEqual(await save(),before);
 },
 async expeditionRange(){
  await load();await command('expedition','chenliu');
  const units=page.locator('[data-command-army-unit]:enabled');
  await drag(units.first(),units.nth(2),'expedition-range','沿选择列框选三队');
  assert.equal(await page.locator('.selected-unit-chip').count(),3);await shot('expedition-select','核对已选部队与兵力');
  await units.nth(2).uncheck();
  assert.equal(await page.locator('.selected-unit-chip').count(),2);
  await shot('expedition-remove','取消勾选只影响出征名单');
 },
 async directInteraction(){
  const s=newCampaign(203,'guandu-200');
  assert.equal(assignDomestic(s,'xuchang','commerce','cao'),null);
  setDomesticAutoApprove(s,true);beginDomesticTurn(s);setDomesticAutoApprove(s,false);
  await load(s,'官渡剧本，曹操在许昌负责商业');await city();await click('city-domestic');
  await shot('domestic','本城六个方向的负责人和空缺');
  await drag(page.locator('[data-drag-officer=cao]'),page.locator('.domestic-direction[data-direction=agriculture]'),'direct-appointment','把曹操从商业拖到农业，松开后核对改任');
  assert.ok(await page.locator('[data-personnel-choice=cao]').isChecked());
  await shot('appointment-confirm','原职、在办事务与改任人选');
  await click('campaign-pick-confirm');await page.locator('.work-conflicts').waitFor();
  await shot('appointment-conflict','改任前核对中断后果，选择时机或返回');
  await click('campaign-command-return');await click('campaign-command-cancel');
  await page.locator('[data-vacancy=agriculture]').click();await shot('appointment','从农业的空位直接比较人选');
  const people=page.locator('[data-personnel-choice]:enabled');
  await drag(people.first(),people.nth(1),'appointment-range','沿任用列框选两位负责人');
  assert.equal(await page.locator('[data-personnel-choice]:checked').count(),2);
  const {damagedCity}=await import('../tests/helpers/war-damage.mjs');
  await load(damagedCity(),'战后许昌，四个重建方向与可委任岗位');await city();await click('city-domestic');
  await page.locator('.war-recovery').waitFor();await shot('recovery-city','战后损失、受损设施和重建方向');
  await groups.expeditionRange();
  await load();await click('faction-domestic');
  await shot('affairs-focus','补缺优先、统一委任和城市重心','.staffing-summary');
  const rows=page.locator('.priority-row'),last=await rows.nth(5).getAttribute('data-priority-direction');
  await page.locator('.priority-ledger').scrollIntoViewIfNeeded();
  await drag(rows.nth(5).locator('b'),rows.nth(1).locator('b'),'affairs','拖动第六行调到第二位，松开即保存');
  assert.equal((await save()).campaign.domestic.priorities.cao[1],last);
  await load(newCampaign(7),'曹操势力，核对孙子略解的接收人');await click('treasure-open');
  await page.locator('[data-treasure-category]').selectOption('other');
  await shot('treasures','筛选其它宝物，从孙子略解旁点授予');
  const book=page.locator('[data-action=treasure-select][data-id=sunZiNotes]');
  await book.click();await shot('treasure-recipients','同窗查找和比较接收武将');
  const recipient=page.locator('[data-assignment-choice=cao]');
  await recipient.scrollIntoViewIfNeeded();
  await drag(book,recipient,'treasure-drag','把宝物拖到接收人，只预选不授予');
  assert.ok(await recipient.isChecked());await shot('treasure-grant','核对接收人和同类宝物去向');
  await click('treasure-confirm');await page.locator('[data-action=treasure-store][data-id=sunZiNotes]').waitFor();
  assert.equal(treasureRecord(await save(),'sunZiNotes').holderId,'cao');
  await page.locator('[data-treasure-filter]').selectOption('person');
  const store=page.locator('[data-action=treasure-store][data-id=sunZiNotes]');
  await shot('treasure-equipped','装备与收回势力国库入口','[data-action=treasure-store][data-id=sunZiNotes]');
  await store.click();assert.equal(treasureRecord(await save(),'sunZiNotes').state,'treasury');
  await page.locator('[data-treasure-filter]').selectOption('treasury');
  await shot('treasure-returned','收回后筛选国库，核对孙子略解','[data-action=treasure-select][data-id=sunZiNotes]');
 },
 async affairs(){
  await load();await click('faction-domestic');const before=await save(),second=page.locator('.priority-row').nth(1),direction=await second.getAttribute('data-priority-direction');
  await second.locator('[data-action="faction-priority-up"]').click();assert.equal((await save()).campaign.domestic.priorities.cao[0],direction);
  await click('close');await click('faction-domestic');assert.equal(await page.locator('.priority-row').first().getAttribute('data-priority-direction'),direction);
  await page.locator('[data-city-focus="town-8"]').selectOption('commerce');
  await page.locator('[data-city-focus="town-12"]').selectOption('agriculture');
  await page.locator('[data-city-focus="xuchang"]').selectOption('military');
  assert.equal((await save()).cities.find(c=>c.id==='xuchang').domestic.focus.mode,'military');
  await shot('affairs-focus','补缺优先方向、统一委任和城市重心','.staffing-summary');
  assert.ok(await a('faction-appoint').isEnabled());await shot('affairs','逐项调整委任优先级','.priority-ledger');
  await click('faction-appoint');assert.ok((await save()).campaign.domestic.assignments.length>before.campaign.domestic.assignments.length);
  await shot('opening-staff','统一委任后各方向已有负责人的城市数','.staffing-summary');
  await click('close');await closeCouncil(page);await city('xuchang');await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="military"]').click();
  const keep=a('domestic-keep').first();await keep.waitFor();
  await shot('affairs-pin','从本城军务岗位将自动人选转为手动','[data-action="domestic-keep"]');
  const pinned=await keep.getAttribute('data-officer');await keep.click();
  assert.equal((await save()).campaign.domestic.assignments.find(a=>a.officerId===pinned).automatic,undefined);
 },
 async appointmentHelp(){await load();await page.keyboard.press('F1');await shot('guide','按需查看主界面与城市委任指引');},
 async specialties(){
  const {appointGovernor}=await import('../strategic-campaign.mjs');
  const {setDiplomaticGoal}=await import('../diplomacy.mjs');
  const advance=(s,turns)=>{
   for(let n=0;n<turns;n++){
    assert.equal(beginExecution(s),null);
    for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(s).dayEnded);
    validateCampaign(JSON.parse(serializeCampaign(s)));
   }
  };
  const s=newCampaign(42,'guandu-200');
  await load(s,'官渡，许昌比较识才与踏勘');
  await click('campaign-info');
  await page.locator('[data-action="info-menu-scope"][data-scope="other"]').click();
  await page.locator('[data-action="info-reference"][data-kind="trait"]').click();
  const overview=page.locator('.ability-overview');
  await overview.locator('tr').filter({hasText:'识才'}).locator('summary').click();
  assert.match(await overview.innerText(),/代表人物/);
  await shot('traits-guide','典籍按用途分组，展开特性查看用法和代表武将');
  await load(s,'官渡，许昌比较识才与踏勘');
  await click('scout-open');await chooseAssignment(page,'#scout-city','xuchang');
  await page.locator('#scout-officer').click();
  const table=page.locator('.task-personnel');
  assert.match(await table.innerText(),/踏勘/);assert.match(await table.innerText(),/识才/);
  await shot('traits-scout','曹纯踏勘，沿途兼得图志与商路','[data-assignment-choice="person-338"]');
  await page.locator('[data-assignment-choice="person-338"]').check();await click('assignment-picker-confirm');
  await chooseAssignment(page,'#scout-target','wan');
  const finding=page.locator('.scout-finding button');assert.equal(await finding.innerText(),'2 项');
  await page.setViewportSize({width:844,height:390});
  const draft=await save();
  await finding.click();
  const rewards=page.locator('dialog.list-detail');
  assert.deepEqual(await rewards.locator('tbody td:first-child').allInnerTexts(),['沿途商路','地方图志']);
  await shot('traits-road','横屏点收获项数，核对商路和图志的用处');
  await rewards.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),draft);
  assert.equal(await finding.innerText(),'2 项');
  await page.setViewportSize({width:1440,height:900});
  assert.equal(dispatchScout(s,'xuchang','person-449','luoyang'),null);
  advance(s,5);
  await load(s,'官渡，陈群实地侦察洛阳，比较在野与主动来投的人选');
  await city('luoyang');await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="talent"]').click();
  await page.locator('.domestic-direction-detail .list-detail-link').first().click();
  const known=page.locator('dialog.list-detail');
  assert.match(await known.innerText(),/蔡琰/);assert.match(await known.innerText(),/张承/);
  await shot('traits-contacts','陈群探访洛阳，两人获荐，分别查看意愿与进展');
  await known.getByRole('button',{name:'返回',exact:true}).click();
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  await page.locator('[data-personnel-choice="person-234"]').check();
  const recruit=page.locator('tr.selected .appointment-outlook');
  assert.deepEqual((await recruit.allInnerTexts()).slice(0,3),['登用王凌','+65','较高']);
  // Sima Lang now governs Luoyang. He can supervise Sima Fu, not himself.
  assert.equal(await page.locator('tr.selected [data-outlook="supervision"]').innerText(),'—');
  const subordinate=page.locator('tr').filter({hasText:'司马孚'});
  assert.equal(await subordinate.locator('[data-outlook="supervision"]').innerText(),'+18%');
  await shot('traits-recruit','同样登用王凌，比较各人的推进、把握和太守加成');
  await page.setViewportSize({width:844,height:390});
  await shot('traits-recruit-landscape','手机横屏比较登用王凌的人选');
  const workName=subordinate.locator('.appointment-outlook').first().getByRole('button');
  const start=await save();
  await workName.click();
  assert.match(await known.innerText(),/53点/);
  assert.match(await known.innerText(),/把握 \+18 个百分点/);
  await known.getByRole('button',{name:'返回',exact:true}).click();
  assert.equal(await workName.innerText(),'登用王凌');
  assert.deepEqual(await save(),start);
  await page.setViewportSize({width:1440,height:900});
  const d=newCampaign(42,'guandu-200');
  assert.equal(setDiplomaticGoal(d,'friendship','sunce'),null);
  await load(d,'官渡，从洛阳派使者与孙策交好');
  await click('faction-diplomacy');await page.locator('.diplomatic-staff>summary').click();
  await chooseAssignment(page,'#diplomacy-city-friendship-button','luoyang');
  await page.locator('#diplomacy-officer-friendship-button').click();
  const gifts=page.locator('.task-personnel tbody tr').filter({hasText:'董昭'}).getByRole('button',{name:'名士荐书'});
  await gifts.hover();
  assert.match(await page.locator('.decision-preview:visible').innerText(),/名士荐书[\s\S]*人才接洽/);
  await gifts.click();
  const giftDetail=page.locator('dialog.list-detail');
  assert.deepEqual(await giftDetail.locator('tbody td:first-child').allInnerTexts(),['名士荐书','工匠来投']);
  await giftDetail.getByRole('button',{name:'返回',exact:true}).click();
  await gifts.hover();
  await shot('traits-envoy','董昭的履约回礼，指向图标查看用途',null,{keepPointer:true});
  const w=newCampaign(42,'guandu-200');
  assert.equal(appointGovernor(w,'wan','person-666'),null);
  assert.equal(dispatchScout(w,'wan','person-61','xuchang'),null);
  advance(w,2);
  await load(w,'官渡，太守娄圭使贾诩带回的图志能用于建设');
  await city('wan');await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="commerce"]').click();
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  const work=page.locator('.task-personnel tbody tr').filter({hasText:'满宠'}).locator('.appointment-outlook').first();
  assert.equal(await work.innerText(),'扩建市场');
  assert.doesNotMatch(await page.locator('.task-personnel').innerText(),/娄圭营造/);
  const before=await save();
  await work.getByRole('button').click();
  const details=page.locator('dialog.list-detail');
  assert.match(await details.innerText(),/娄圭营造，额外施工最多10天/);
  await shot('traits-architect','点满宠的“扩建市场”，查看娄圭如何让图志加快施工');
  await details.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
 },
 async opportunities(){
  const advance=s=>{
   assert.equal(beginExecution(s),null);
   for(let day=0;day<10;day++)assert.ok(advanceCampaignDay(s).dayEnded);
   assert.equal(s.campaign.phase,'planning');
   validateCampaign(JSON.parse(serializeCampaign(s)));
  };
  const s=newCampaign(43,'guandu-200'),home='xuchang',who=name=>cityPersonnel(s,home).find(o=>o.unit.name===name).unit;
  assert.equal(dispatchScout(s,home,who('夏侯恩').id,'junction:atlas-qiao:xuchang'),null);
  advance(s);
  await load(s,'官渡，夏侯恩派斥候到鄢陵，带回商路');
  await page.locator('.harvest-strip>summary').click();
  const before=await save();
  await page.locator('.harvest-strip .city-opportunities .list-detail-link').click();
  const detail=page.locator('dialog.list-detail');
  assert.match(await detail.innerText(),/沿途商路/);
  assert.doesNotMatch(await detail.innerText(),/[·→]/);
  await shot('opportunity-market','查看鄢陵商路的来源、用处和剩余天数');
  await detail.getByRole('button',{name:'返回',exact:true}).click();assert.deepEqual(await save(),before);
  await page.locator('.harvest-strip>summary').click();
  await city();await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="commerce"]').click();
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  await page.locator('[data-personnel-choice="'+who('吕虔').id+'"]').check();
  const work=page.locator('tr.selected .appointment-outlook').first();
  assert.equal(await work.innerText(),'举办集市');
  assert.match(await page.locator('tr.selected').innerText(),/沿途商路/);
  await work.getByRole('button').click();
  assert.match(await detail.innerText(),/最多省5天/);
  assert.match(await detail.innerText(),/办成可获商人引荐/);
  await detail.getByRole('button',{name:'返回',exact:true}).click();
  assert.equal(await work.innerText(),'举办集市');
  assert.deepEqual(await save(),before);
  await page.locator('.task-candidate-list').evaluate(el=>{
   const at=el.querySelector('tr.selected').rowIndex;
   const row=el.querySelector('tbody').rows[Math.max(0,at-4)];
   el.scrollTop=row.offsetTop-el.querySelector('thead').offsetHeight;
  });
  await shot('opportunity-fair','吕虔预计开市，其他人选可能继续扩建市场','tr.selected');
  assert.equal(assignDomestic(s,home,'commerce',who('吕虔').id),null);advance(s);
  assert.ok(s.campaign.domestic.leads.some(o=>o.kind==='merchant'&&o.cityId===home));
  const {setDiplomaticGoal}=await import('../diplomacy.mjs');
  assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
  await load(s,'官渡，吕虔开市获商人引荐，比较出使孙策的人选');
  await page.locator('.harvest-strip>summary').click();
  assert.doesNotMatch((await page.locator('.harvest-strip').innerText()).replace('收获 · 全旬净变化',''),/·/);
  await shot('opportunity-harvest','从旬收获查看开市成果及本城下一次出使机会');
  await page.locator('.harvest-strip>summary').click();
  await click('faction-diplomacy');await page.locator('.diplomatic-staff>summary').click();
  await chooseAssignment(page,'#diplomacy-city-friendship-button',home);
  await page.locator('#diplomacy-officer-friendship-button').click();
  const table=page.locator('.task-personnel');
  assert.match(await table.innerText(),/−90金/);
  assert.match(await table.innerText(),/−\d+天/);
  const method=table.locator('tr').filter({hasText:'荀攸'}).getByRole('button',{name:'常礼往来'});
  await method.click();
  const envoyPlan=page.locator('dialog.list-detail');
  assert.match(await envoyPlan.innerText(),/吕虔/);assert.match(await envoyPlan.innerText(),/已省接洽费/);
  await envoyPlan.getByRole('button',{name:'返回',exact:true}).click();
  await shot('opportunity-envoys','比较商人引荐下的洽谈用时、接洽费和履约收获');
  await groups.talentPay();
 },
 async talentPay(){
  // Isolated recruitment example from the Wan introduction test. Other
  // cities do not plan campaigns in this deliberately local demonstration.
  const {setRelationshipType}=await import('../relationships.mjs');
  const {finishDomesticDay}=await import('../domestic.mjs');
  const advance=s=>{
   s.campaign.phase='executing';beginDomesticTurn(s);
   for(let day=0;day<10;day++){finishDomesticDay(s);s.campaign.day++;}
   s.turn++;s.campaign.phase='planning';
   validateCampaign(JSON.parse(serializeCampaign(s)));
  };
  const t=newCampaign(333,'guandu-200'),recruiter=cityPersonnel(t,'wan').find(o=>o.unit.name==='张绣').unit;
  Object.assign(t.campaign.talent.records['person-204'],{phase:'SEEK',phaseUntilDay:181});
  assert.equal(setRelationshipType(t,'person-204','cao','liked',76),null);
  assert.equal(assignDomestic(t,'wan','talent',recruiter.id),null);advance(t);advance(t);
  await load(t,'官渡本地接洽演示，胡车儿与曹操交好，张绣在宛访得胡车儿');
  await city('wan');await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="talent"]').click();
  const original=await save();
  await page.locator('.domestic-direction-detail .list-detail-link').first().click();
  const sponsor=page.locator('dialog.list-detail');
  assert.match(await sponsor.innerText(),/胡车儿/);assert.match(await sponsor.innerText(),/张绣/);
  await shot('talent-sponsor','在人才岗位查周边线索、举荐人、意愿和接洽情况');
  await page.setViewportSize({width:844,height:390});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await shot('talent-sponsor-mobile','手机横屏查看举荐和接洽进展');
  await sponsor.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),original);
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  const estimate=page.locator('.task-personnel .appointment-note');
  assert.match(await estimate.innerText(),/张绣/);
  const appointments=page.locator('.task-personnel tbody tr');
  assert.match(await appointments.filter({hasText:'张绣'}).innerText(),/人才负责人/);
  assert.match(await appointments.filter({hasText:'满宠'}).innerText(),/登用胡车儿\s+\+21\s+较高/);
  assert.deepEqual(await save(),original);
  await shot('talent-rapport','在人才委任表核对现任、协作参考与预计先办事项');
  let signed;
  for(let i=0;i<24&&!signed;i++){
   advance(t);
   signed=pendingActivityReports(t).find(n=>n.phase==='signed'&&n.category==='talent'&&n.officerId==='person-204');
  }
  assert.ok(signed);
  acknowledgeActivityReports(t,pendingActivityReports(t).filter(n=>n.id!==signed.id).map(n=>n.id));
  await load(t,'官渡本地接洽演示，胡车儿与曹操交好，张绣举荐后在第'+signed.day+'天签约',false,true);
  await click('journal');await click('journal-reports');
  const card=page.locator('.reward-officer').filter({hasText:'胡车儿'}).first();
  assert.match(await card.innerText(),/张绣举荐并经办/);
  assert.doesNotMatch(await card.innerText(),/·/);
  await card.scrollIntoViewIfNeeded();await shot('talent-signed','在日志奏报查看胡车儿签约和经办记录');
  await dismiss();await page.locator('.modal-header [data-action="close"]').last().click();
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();
  await page.locator('.talent-panel>summary').click();
  const contacts=page.locator('.talent-panel>table');
  const columns=await contacts.locator('thead th').allInnerTexts();
  const cells=await contacts.locator('tbody tr').filter({hasText:'胡车儿'}).locator('td').allInnerTexts();
  assert.deepEqual(['姓名','状态','举荐','经办','次数','支出（金）'].map(k=>cells[columns.indexOf(k)]),
   ['胡车儿','已签约','张绣','张绣',String(signed.result.attempts),String(signed.result.cost)]);
  await shot('talent-history','在人才名册回看签约记录','.talent-panel');
 },
 async appointments(){
  await load();await shot('map','天下地图与势力命令');await city();await shot('city-menu','城市委任、军事、人事与详情');
  await click('city-domestic');assert.equal(await page.locator('.domestic-direction').count(),6);await shot('domestic','城市委任的六个方向与岗位');
  await page.setViewportSize({width:844,height:390});await shot('domestic-landscape','手机横屏委任，向下滚动查看其余方向');await page.setViewportSize({width:1440,height:900});
  await a('domestic-direction-open').first().click();await shot('direction','方向岗位与当前负责人');await page.locator('.domestic-slots .empty:not([disabled])').first().click();await shot('appointment','比较人选预计办理的事务与工期');
  const chosen=page.getByRole('checkbox',{name:'选择荀彧',exact:true});
  await chosen.check();
  assert.match(await page.locator('.task-personnel').innerText(),/协作/);
  await shot('appointment-selected','比较同岗协作机会并确认任命');
  await page.locator('.task-personnel [data-column-title="太守加成"]').click();
  assert.match(await page.locator('dialog.column-explanation').innerText(),/百分点/);
  await shot('appointment-column','点表头问号查看太守加成的含义');
  await page.locator('dialog.column-explanation').getByRole('button',{name:'返回'}).click();
  assert.ok(await chosen.isChecked());
  const before=await save();
  const allocation=page.locator('.task-personnel tbody tr').filter({has:page.locator('[data-personnel-choice="jia"]')}).locator('[data-outlook="probability"] button');
  await allocation.click();
  const options=page.locator('dialog.list-detail');
  assert.match(await options.innerText(),/先办概率.*适用特性/s);
  assert.ok(await options.locator('tbody tr').count()>1);
  await shot('appointment-probability','点先办概率比较郭嘉当前可办的事务和适用特性');
  await options.getByRole('button',{name:'返回',exact:true}).click();
  assert.ok(await chosen.isChecked());assert.deepEqual(await save(),before);
  const chance=page.locator('.task-personnel tbody tr').filter({has:page.locator('[data-personnel-choice="jia"]')}).locator('[data-outlook="cooperation"] button');
  assert.equal(await chance.innerText(),'90%');
  await chance.click();
  const detail=page.locator('dialog.list-detail');
  assert.match(await detail.innerText(),/荀彧.*郭嘉.*5倍.*45%/s);
  assert.match(await detail.innerText(),/增进.*实效.*%的机会增进交情/s);
  await shot('appointment-cooperation','点郭嘉的协作概率查看与荀彧同岗的实际条件');
  await detail.getByRole('button',{name:'返回',exact:true}).click();
  assert.ok(await chosen.isChecked());assert.deepEqual(await save(),before);
  await page.setViewportSize({width:844,height:390});
  await shot('appointment-landscape','手机横屏选择内政负责人');
  await allocation.click();assert.match(await options.innerText(),/先办概率/);
  await options.getByRole('button',{name:'返回',exact:true}).click();
  await chance.click();assert.match(await detail.innerText(),/额外推进最多20天/);
  await detail.getByRole('button',{name:'返回',exact:true}).click();
  assert.ok(await chosen.isChecked());assert.deepEqual(await save(),before);
  await page.setViewportSize({width:1440,height:900});
  await click('campaign-command-cancel');await click('close');await click('close');
  await click('faction-domestic');await shot('affairs','全势力提案、统一委任与方向优先级');await click('close');
  await click('scout-open');await shot('scout-source','主界面统一侦察，先确定派出城市');await click('close');
  await closeCouncil(page);
  await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="city"]').click();await shot('city-directory','按空闲人数查找城市');
  await page.locator('.map-quick-staff [data-list-detail]').click();await page.locator('dialog.list-detail tbody tr').first().waitFor();await shot('city-idle-officers','空闲武将名单');
  const busy=busyFixture();
  await load(busy.s,'许昌工坊在建，解除技术负责人前先核对在办事务');
  await city();await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="technology"]').click();
  const release=page.locator(`[data-action="domestic-dismiss"][data-officer="${busy.id}"]`);
  await shot('direction-assigned','在技术岗位核对负责人和工坊进度，再点解除');
  const working=await save();
  await release.click();await a('campaign-order-choice').first().waitFor();
  await shot('timing','解除前核对在办事务、已付费用和执行时机');
  await click('campaign-command-return');assert.deepEqual(await save(),working);
  await release.click();await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').click();
  const released=validateCampaign(await save());
  assert.ok(!assignmentFor(released,busy.id));
  assert.equal(released.cities.find(t=>t.id==='xuchang').domestic.suspended.id,assignmentFor(working,busy.id).action.id);
 },
 async battleHelp(){
  const d=defaultCustomBattle();d.shieldPercent=0;d.ownTeam=['cao','jia','liao'].map(id=>({id,type:'spear',troops:3000,level:5}));d.enemyTeam=['shao','wen','yan'].map(id=>({id,type:'spear',troops:3000,level:5}));
  await load(generateBattle(d),'首次战斗指引',true,false,true);
  await page.locator('[data-opening-hint="battle-intel"]:visible').waitFor();
  await shot('battle-help-first','跟随金框打开战况');
  await page.locator('.arena-dock [data-panel="intel"]').click();await click('close-battle-panel');
  await page.locator('[data-opening-hint="battle-start"]:visible').waitFor();await shot('battle-help-first-landscape','布阵完成后点开战');
  await click('pause');await page.locator('[data-opening-hint="battle-events"]:visible').waitFor();
  await shot('battle-help-first-combat','打开战斗日志会暂停战斗');
  await load(generateBattle(d),'战场指引',true);
  await click('battle-help');
  for(const topic of ['basics','controls','tactics','statuses']){await page.locator(`[data-action="battle-help-topic"][data-topic="${topic}"]`).click();await shot('battle-help-'+topic,'战场指引 · '+({basics:'入门',controls:'操作',tactics:'用兵',statuses:'状态'})[topic]);}
  const s=generateBattle(d);lockDeployment(s.battle);const u=s.battle.sides[0].units[0];
  setStatus(s.battle,u,'valor',8,{sourceId:u.id,sourceName:u.name,sourceSkillName:'鼓舞演示'});setStatus(s.battle,u,'confuse',5,{sourceId:s.battle.sides[1].units[0].id,sourceName:s.battle.sides[1].units[0].name,sourceSkillName:'混乱演示'});
  await load(s,'通过公共状态接口施加增益和异常，仅用于状态显示演示，不作为自然战斗或平衡证据',true);await portraitClick(0);
  await page.locator('.battle-brief-effects').scrollIntoViewIfNeeded();
  await page.locator('.effect-tile[data-status="confuse"]>summary').hover();
  assert.ok(await page.locator('.effect-tile[data-status="confuse"] .effect-details').isVisible());
  await shot('battle-buffs','悬停状态名直接查看效果、来源与剩余期限',null,{keepPointer:true});
  assert.ok(await page.locator('.effect-tile[data-status="confuse"] .effect-details').isVisible());
  await page.mouse.move(4,4);await page.setViewportSize({width:844,height:390});
  await page.locator('.effect-tile[data-status="confuse"]>summary').click();
  await shot('battle-buffs-landscape','横屏点击状态名固定展开说明','.battle-brief-effects');
 },
 async information(){
  await load();await click('faction-domestic');await shot('affairs','全势力委任、城市审批与方向优先级');
  await load();await click('campaign-info');await page.locator('[data-action="info-menu-scope"][data-scope="all"]').click();await shot('intelligence-menu','按势力范围和对象类别查询');
  await page.locator('[data-action="info-menu-list"][data-kind="city"]').click();await shot('intelligence-directory','据点情报、分类筛选与固定表头');
  await load(campaignWithScoutReport(),'沿真实道路取得侦察情报的演示');await councilCommand(page,'scout-open');await page.locator('.scout-contact-list>summary').first().click();await click('scout-report');await shot('scout-report','侦察报告的观察日期与具体情报');
 },
 async navalRoster(){
  await load(newCampaign(208,'changban-208','sunquan'),'长坂余波孙权军');
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();
  await page.locator('[data-action="officer-directory-tab"][data-tab="aptitudes"]').click();
  await page.locator('[data-sort-key="ship"]').click();await page.locator('[data-sort-key="ship"]').click();
  await shot('personnel-aptitudes','按舰船适性比较水战人选');
  await load(newCampaign(208,'changban-208','sunquan'),'长坂余波孙权军选队出征');
  await command('expedition','town-27');
  for(const name of ['周瑜','吕蒙']){
   const row=page.locator('.expedition-selection tr').filter({has:page.getByRole('checkbox',{name:'选择'+name+'部队',exact:true})});
   assert.equal(await row.locator('td').nth(2).locator('[aria-label]').first().getAttribute('aria-label'),'走舸');
   assert.equal(await row.locator('td').nth(3).innerText(),'卓绝');
   await row.locator('[data-command-army-unit]').check();
  }
  await shot('naval-expedition','周瑜和吕蒙带队，出征前核对走舸与舰船适性');
  const fleet=names=>names.map(name=>{
   const {id,type}=OFFICER_CATALOG.find(o=>o.name===name);
   return {id,type,level:6,troops:3000,equipment:{ship:'ship',siege:null}};
  });
  const draft={seed:208,mapId:'river-gorge',terrain:'river',ownTeam:fleet(['周瑜','吕蒙','黄盖']),enemyTeam:fleet(['曹操','曹仁','蔡瑁'])};
  const s=generateBattle(draft);
  assert.ok(s.battle.sides.every(side=>side.units.every(u=>u.formType==='ship')));
  await load(s,'自定义战役，双方各三队走舸在峡江布阵',true);
  await shot('naval-gorge','峡江的三条水道，双方均乘船入场');
 },
 async personnel(){
  await load();await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();
  await shot('personnel','人才名册查看所在、任职和事务');
  await page.locator('[data-action="officer-directory-tab"][data-tab="abilities"]').click();
  await shot('personnel-abilities','能力分栏比较五项能力、等级与忠诚');
  await page.locator('[data-action="officer-directory-tab"][data-tab="bonds"]').click();
  await shot('personnel-bonds','羁绊独立分栏，显示固定点数并可查看效果');
  await page.locator('[data-action="officer-directory-tab"][data-tab="tactics"]').click();
  await shot('personnel-tactics','战法独立分栏，查看当前兵种已学战法和进阶');
  await page.locator('[data-action="officer-directory-tab"][data-tab="stratagems"]').click();
  await page.locator('#faction-directory-query').fill('曹操');
  await page.locator('.personnel-table').getByText('金城汤池').first().waitFor();
  await shot('personnel-stratagems','军略独立分栏，查看各武将持有的军略');
  await page.locator('#faction-directory-query').fill('');
  await page.locator('[data-action="officer-directory-tab"][data-tab="abilities"]').click();
  await page.locator('[data-action="faction-object"][data-kind="officer"]').filter({hasText:'曹操'}).click();
  await shot('officer','完整窗口查看个人资料，返回保留名册');
  await click('directory-back');await page.locator('[data-action="officer-directory-tab"][data-tab="status"]').click();
  await page.locator('.talent-panel>summary').click();await shot('talent','任职栏下方查看人才接洽', '.talent-panel');
 },
 async officerInspection(){
  const d=defaultCustomBattle();d.ownTeam=['cao','jia'].map(id=>({id,type:'spear',troops:3000,level:5}));d.ownTeamRoles={leader:'cao',advisor:'jia'};
  d.ownTeam[0].equipment={siege:'siege',ship:null};
  await load(generateBattle(d),'独立战役携投石车的枪兵信息核阅',true);await portraitClick(0);
  assert.match(await page.locator('.battle-brief-tactics').innerText(),/投石/);
  await page.locator('.battle-inspection-more>summary').click();
  assert.ok((await page.locator('.unit-state-grid').innerText()).includes('兵种适性'));
  assert.doesNotMatch(await page.locator('.attribute-grid').innerText(),/\d+\.\d+/);
  await shot('battle-attributes','完整属性整数显示，移速与攻速采用整数百分比','.attribute-grid');
  await page.locator('.battle-inspection-more>summary').click();
  await shot('battle-unit','枪兵保留个人战法，携带投石车额外获得兵器战法投石');
  await click('unit-officer');assert.equal(await page.locator('[data-aptitude-family]').count(),5);
  await shot('battle-officer-aptitudes','战场所属武将的陆战和舰船适性','.catalog-aptitudes');
 },
 async areaOrders(){
  const area=defaultCustomBattle();area.ownTeam=['person-164','person-368','person-668'].map(id=>({id,type:'spear',troops:3000,level:5}));area.enemyTeam=['shao','wen','yan'].map(id=>({id,type:'spear',troops:3000,level:5}));area.ownTeamRoles={leader:'person-164',advisor:'person-368'};const magic=generateBattle(area);lockDeployment(magic.battle);magic.battle.commandProgress=COMMAND_RESOURCE.capacity;
  await load(magic,'充能已满的范围军略机制演示',true);await click('choose-stratagem');await shot('stratagem-list','可用军略的来源充能与次数');await page.locator('[data-command="zhou-redcliffs"]').click();await portraitClick(1);await shot('stratagem-area','军略范围落点旋转与实际目标');
  await page.locator('[data-area-action="cancel"]').click();
  await page.setViewportSize({width:844,height:390});await click('choose-stratagem');
  await page.locator('[data-command="fortify"]').click();await portraitClick(0);
  await page.locator('#stratagem-area-overlay .area-inner').first().waitFor();
  await shot('stratagem-landscape','横屏确认金城汤池的双环名单和护盾总量');
  await page.setViewportSize({width:1440,height:900});await page.locator('[data-area-action="cancel"]').click();await click('choose-stratagem');assert.ok(await page.locator('[data-command="zhou-redcliffs"]').isEnabled());await page.locator('[data-command="zhou-redcliffs"]').click();await portraitClick(1);await page.locator('[data-area-action="confirm"]').click();await shot('stratagem-result','确认后执行军略并扣除资源');
  const {player}=preparePair({key:'xiapi',swapped:false});
  const b=player.battle,lu=b.sides[0].units.find(u=>u.name==='吕布');
  assert.equal(lockDeployment(b),null);
  while(b.tick<51&&!b.result){
   stepBattle(b,{pauseForReinforcements:false});
   if(lu.statuses.rapidAdvance?.sourceTactic==='breakout')break;
  }
  assert.equal(lu.statuses.rapidAdvance?.sourceTactic,'breakout');
  await load(validateSave(player),'下邳吕布横冲后，张辽用疾风迅雷接续突进',true);
  await page.setViewportSize({width:844,height:390});await click('choose-stratagem');
  await page.locator('[data-command="swift"]').click();
  const rect=await page.locator('#battle-board').boundingBox(),point=hexCenter(lu.x,lu.y);
  await page.mouse.click(rect.x+rect.width*point.x,rect.y+rect.height*point.y);
  await page.locator('.stratagem-area-heading [role="status"]').filter({hasText:/续至.*吕布/}).waitFor();
  await shot('stratagem-advance','确认疾风迅雷能续上吕布的战法突进');
 },
 async reserveOrder(){
  const d=defaultCustomBattle();
  d.ownTeam=['cao','jia','liao','dun','yuanxia','chu','yu','person-255','person-267'].map(id=>({id,type:'spear',troops:3000,level:5}));
  d.ownTeamRoles={leader:'cao',advisor:'jia'};
  const b=generateBattle(d);lockDeployment(b.battle);b.battle.commandProgress=COMMAND_RESOURCE.capacity;
  await load(b,'郭嘉任军师且有后备在场外待命，军略充能已满的操作演示',true);
  await click('choose-stratagem');
  const order=page.locator('[data-command="reinforce"]');
  assert.ok(await order.isEnabled());
  assert.match(await order.innerText(),/战意\s*\+10/);
  await shot('stratagem-army','郭嘉施放奇兵突入，一队后备可额外获得10点入场战意');
  const units=page.locator('.battle-unit.side-0'),before=await units.count();
  await order.click();
  await page.waitForFunction(n=>document.querySelectorAll('.battle-unit.side-0').length>n,before);
  assert.equal(before,7);assert.equal(await units.count(),8);
  await shot('stratagem-army-result','曹操任军团长，郭嘉用奇兵突入让一队后备上场');
 },
 async abilityOverview(){
  await load();await click('campaign-info');
  await page.locator('[data-action="info-menu-scope"][data-scope="other"]').click();
  await page.locator('[data-action="info-reference"][data-kind="tactic"]').click();
  assert.equal(await page.locator('.ability-overview summary').count(),6);
  await shot('ability-overview','按兵种查阅战法');
  await page.locator('.modal-footer [data-action="close"]').click();
  await page.locator('[data-action="info-reference"][data-kind="bond"]').click();
  await page.locator('.ability-overview tr').filter({hasText:'虎卫'}).locator('summary').click();
  await shot('ability-overview-bonds','点开虎卫，查看分担与共用盾的生效条件');
 },
 async tacticPowers(){
  const draft=defaultCustomBattle();
  draft.ownTeam=['person-246','person-267'].map(id=>({id,type:'archer',troops:3000,level:1}));
  const state=generateBattle(draft);
  await load(state,'周瑜、小乔各带一队弓兵，查看由振旅进阶的振军',true);
  await page.locator('.battle-unit[data-unit="person-267"]').click();await page.locator('.battle-brief-tactics').waitFor();
  await shot('battle-support-kit','小乔带弓兵，振旅由余策进阶为振军');
  await page.locator('.battle-brief-tactic[data-skill="rally"]').click();await shot('battle-support-power','振军的战意支援与部队当前谋略威力');
  await page.setViewportSize({width:844,height:390});await shot('battle-support-power-landscape','手机横屏查阅振军');
 },
 async configuration(){
  await load();await click('campaign-info');await page.locator('[data-action="info-menu-scope"][data-scope="all"]').click();await shot('intelligence-menu','按势力范围和对象类别查询');await page.locator('[data-action="info-menu-list"][data-kind="city"]').click();await shot('intelligence-directory','据点当前视野与带日期情报');
  await captureCustomEditor();
 },
 async disband(){
  const s=newCampaign(203,'guandu-200'),unit=s.cities.find(c=>c.id==='xuchang').units.find(u=>u.id==='dun');const active=unit.troops-800;unit.troops=active;unit.wounded+=800;
  await load(s,`官渡许昌解散驻军，夏侯惇有${active}现役、800随队伤兵`);await command('draft');await page.locator('[data-action="campaign-unit-disband"][data-id="dun"]').click();await shot('troop-disband','核对解散后返还的预备兵与转入城内的伤兵');await click('campaign-command-next');await shot('troop-disband-review','解散军令最终核阅');
 },
 async refinements(){
  const s=newCampaign(203,'guandu-200'),worker=s.campaign.idle.find(o=>o.location==='xuchang');assert.equal(assignDomestic(s,'xuchang','commerce',worker.unit.id),null);await load(s,'已实际委任负责人的操作演示');await city();await click('city-domestic');await page.locator('[data-action="domestic-direction-open"][data-direction="commerce"]').click();await shot('direction-assigned','现任负责人及解除入口');
  await load();await command('governor');await page.locator('[data-personnel-choice]:not(:disabled)').first().check();await click('campaign-pick-confirm');await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="city"]').click();await page.locator('[data-action="map-quick-select"][data-kind="city"][data-id="xuchang"]').click();await page.locator('.map-selection-card [data-action="campaign-info-detail"]').click();await page.locator('[data-action="map-object-manage"][data-kind="city"]').click();await page.locator('.city-affairs[data-city-disclosure="xuchang:offices"]>summary').click();await shot('governor-assigned','现任太守与解除任命','[data-action="campaign-clear-governor"]');
  const d=newCampaign(281,'guandu-200'),o=diplomaticOfficerCandidates(d,'cao','commerce')[0];assert.ok(assignDiplomat(d,o.unit.id,'commerce',{choice:'now'}).applied);await load(d,'已实际委任外交负责人的操作演示');await click('faction-diplomacy');await page.locator('.diplomatic-staff>summary').click();await shot('diplomat-assigned','已委任使臣与召回入口','[data-action="diplomacy-dismiss"]');
  await groups.reserveOrder();
  await captureCustomArmy();
 },
 async occupation(){
  // Fresh campaigns with the same near-contact setup as the occupation resource regression.
  for(const faction of ['cao','yuan']){
   const {s,c}=siegeMobilizationFixture({zeroPrepared:true});
   s.campaign.playerFaction=faction;
   c.units[0].troops=1000;Object.assign(c,{gold:10001,grain:17003,manpower:907});syncResourceTotals(s);
   for(let step=0;c.owner==='yuan'&&step<1000;step++){
    s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
    if(s.campaign.phase==='planning')beginExecution(s);advanceCampaignStep(s);
   }
   assert.equal(c.owner,'cao');validateCampaign(JSON.parse(serializeCampaign(s)));
   const receipt=s.campaign.activity.nodes.find(n=>n.category==='occupation'&&n.faction===faction&&n.cityId===c.id);
   await load(s,'官渡剧本新局，全自动观察邺城攻守战。测试布置接敌位置和城内兵粮，实际推进至占领。',false,true);
   await click('journal');
   const row=page.locator('.campaign-journal-row').filter({hasText:receipt.text});
   await row.first().waitFor();
   assert.equal(await page.locator('.campaign-journal-row').filter({hasText:/占领邺|失守邺/}).count(),1);
   if(faction==='cao'){
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('journal-capture','曹操军攻占邺后，日志只列一次交接');
   }else{
    await click('journal-reports');
    await page.locator(`[data-report-node="${receipt.id}"] [data-action="activity-alert-record"]`).click();
    await page.locator('.report-facts').getByText('曹操军接收金',{exact:true}).waitFor();
    await shot('journal-loss','袁绍军失守邺，奏报列出曹操军接收的物资','.report-facts');
   }
  }
 },
 async reports(){
  const s=rewardReportFixture();await load(s,'许昌设施、技术完成与人才签约的隔离演示',false,true);await click('journal');await click('journal-reports');const signed=page.locator('[data-report-node]').filter({hasText:'新入麾下'}).first();await signed.scrollIntoViewIfNeeded();await shot('reports','从日志查看签约奏报与相关事项');await signed.locator('[data-action="activity-alert-record"]').click();await page.locator('.activity-report-detail').waitFor();await shot('report-detail','签约武将、签约地点与办理结果');await page.getByRole('button',{name:'返回奏报',exact:true}).click();await dismiss();await page.locator('.modal-header [data-action="close"]').last().click();await page.locator('.harvest-strip>summary').click();await shot('harvest','旬收获与城仓净变化','.harvest-strip');
  const before=await save(),receipt=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest');
  await page.locator('.appointment-receipts .list-detail-link').click();
  const results=page.locator('dialog.list-detail');
  await results.waitFor();
  const ordinary=s.campaign.activity.nodes.filter(n=>receipt.result.appointmentIds.includes(n.id)&&n.phase==='governance');
  assert.equal(await results.locator('tbody tr').count(),receipt.result.appointmentIds.length-ordinary.length);
  assert.match(await results.innerText(),/太守.+督办/);
  await shot('appointment-results','本旬任职成效与办理结果');
  await page.setViewportSize({width:844,height:390});
  await shot('appointment-results-mobile','手机横屏查看任职成效');
  await results.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.governor-income .list-detail-link').click();
  assert.equal(await results.locator('tbody tr').count(),ordinary.length);
  await shot('governor-income','逐城核对太守常规增收');
  await results.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
  await click('harvest-review');await page.locator('.reward-building').waitFor();await page.locator('.reward-technology').waitFor();await shot('harvest-outcomes','本旬完成的设施与技术');
  await page.locator('.reward-building [data-action="activity-alert-record"]').first().click();
  await page.locator('[data-report-building="farm"]').waitFor();
  await shot('report-facility','从许昌全景推近到扩建的农田');
  await page.getByRole('button',{name:'返回成果',exact:true}).click();
  assert.deepEqual(await save(),before);
 },
 async prisonerExchange(){
  const s=newCampaign(15,'guandu-200');fundCities(s,100000);for(const [from,to]of [['cao','yuan'],['yuan','cao']]){const prison=s.cities.find(c=>c.owner===to&&c.units.length).id,unit=s.cities.filter(c=>c.owner===from).flatMap(c=>c.units).find(u=>!['cao','shao'].includes(u.id));let eventId;for(let i=0;i<10000;i++){const key='guide-swap:'+from+':'+i,v=fateRoll(s,key);if(officerLossResult(v,to)==='CAPTIVE'){eventId=key;break;}}assert.equal(resolveOfficerLoss(s,{unit,faction:from,enemy:to,location:prison,eventId}),'CAPTIVE');}const {p}=proposeDiplomatic(s,{goal:'prisoners',direction:'negotiation',other:'yuan'});untilDiplomatic(s,()=>p.status==='pending'&&s.campaign.phase==='planning');await load(s,'双方固定合法被俘人员，经真实谈判至旬初的交换方案演示');await click('faction-diplomacy');await shot('prisoner-exchange','外交交换俘虏的双方名单与批准');
 },
 async armyStats(){
  const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.id==='xuchang'),army=fieldFromCity(s,home.id,{ids:home.units.filter(u=>!u.cityGuard&&u.id!==home.governor).slice(0,2).map(u=>u.id)});army.location='junction:chenliu:xuchang';army.units[0].troops-=175;army.units[0].wounded=175;army.supply-=125;for(const c of s.cities.filter(c=>c.owner===army.faction&&c.id!=='luoyang'))c.grain=0;syncResourceTotals(s);recordOfficerActivities(s);updateCityBudgetAlerts(s);validateCampaign(JSON.parse(serializeCampaign(s)));
  await load(s,'演示存档中仅洛阳有存粮，沿当前有效道路向尉氏军团供粮');await city(army.location);await closeMapCard();await page.locator(`[data-campaign-army="${army.id}"] [data-map-army-card]`).click();await page.locator('.map-selection-card[data-map-object-kind="army"]').waitFor();await shot('army-card','军团兵员、携粮与当前粮道');
  await click('campaign-info-detail');await shot('army-detail','军团完整情报与补给','[data-info-section="supply"]');await page.locator('[data-action="campaign-info-page"][data-page="所属部队"]').click();await shot('army-units','军团各队现役兵与伤兵');await click('close');
  await page.locator(`[data-campaign-army="${army.id}"]`).press('Enter');await click('map-object-manage');await shot('army-menu','军团管理中的兵员、携粮与供给');
 },
 async mapTargets(){
  await load();await command('expedition','chenliu');
  await page.locator('[data-command-army-unit]:not(:disabled)').first().check();
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'runan');await waitForMap();
  await shot('expedition-route','出征目标与路线预览');
  await load(newCampaign(81,'guandu-200'),'官渡曹操开局，袁涣从许昌出发，选择洛阳接力至陈留');
  await command('transfer','xuchang');
  await page.locator('[data-personnel-choice="person-13"]').check();
  await click('campaign-command-next');await chooseCommandTarget(page,'chenliu');
  await page.locator('[data-transfer-cargo="grain"]').fill('47');
  await page.locator('.transport-options summary').click();
  await chooseMapTarget(page,'[data-action="map-target-open"][data-kind="relay"]','luoyang');
  await waitForMap();
  assert.match(await page.locator('[data-kind="relay"]').innerText(),/洛阳/);
  await shot('transport-relay','地图选择接力城后的预览');
 },
 async mapSelection(){
  const ready=waitForMap;
  await load();await ready();await shot('map','天下地图与进行按钮');
  const market=()=>page.locator('.national-world [data-city="xuchang"] [data-map-building="commerce"] .map-building-hit');
  await market().click();await ready();
  assert.equal(await page.locator('.map-selection-card').getAttribute('data-map-object-id'),'xuchang');
  assert.equal(await page.locator('.city-building-card').count(),0);
  await shot('city-menu','点选许昌后的城市命令与兵力、城防');
  await click('campaign-info-detail');await shot('city-detail','核对本城钱粮收支、设施等级与兵力城防');
  await load();await ready();await market().dblclick();
  await page.locator('.is-town-focused .city-scene').waitFor();await ready();
  await shot('city-interior','城内街巷与建筑');
  await page.locator('.is-town-focused [data-city-building="commerce"] .city-district-hit').click();
  await page.locator('.city-building-card').waitFor();await shot('building-detail','市场等级、方向与耐久');
  await load();await ready();await city('junction:chenliu:xuchang');await ready();
  await shot('node-panel','地点归属、驻军与建筑入口');
 },
 async sceneArt(){
  await groups.mapSelection();
  const d=defaultCustomBattle();
  d.ownTeam=['cao','jia','liao','dun','yuanxia','chu','yu','person-255'].map(id=>({id,type:'spear',troops:3000,level:5}));
  d.ownTeamRoles={leader:'cao',advisor:'jia'};
  await load(generateBattle(d),'独立战役八队布阵演示',true);
  await page.locator('.environment-texture').waitFor({state:'attached'});
  await page.waitForLoadState('networkidle');
  await shot('battlefield','战前战场与双方部队');await click('show-council');await shot('council','军议设置与底部后备席');
 },
 async cityDirectory(){
  await load();
  await page.waitForLoadState('networkidle');
  await page.locator('.national-world [data-map-glyph]').filter({visible:true}).first().waitFor();
  await shot('map','天下地图与自辖城市');
  await page.locator('.self-city-navigation').click();
  const list=page.locator('.map-quick-directory');
  await list.locator('[data-filter="idle"]').click();
  await list.locator('[data-action="map-quick-select"][data-id="town-8"]').click();
  await closeMapCard();await shot('city-directory','筛选有空闲武将的城市');
  await list.locator('.map-quick-staff [data-list-detail]').click();
  await page.locator('dialog.list-detail tbody tr').first().waitFor();await shot('city-idle-officers','查看本城空闲武将');
 },
 async cityStats(){
  await load();await city();const before=await save();
  await shot('city-menu','城市现役、预备、伤兵与城防耐久');
  await click('campaign-info-detail');await shot('city-detail','核对本城钱粮收支、设施等级与兵力城防');
  const economy=page.locator('.modal .city-economy');
  for(const [width,height] of [[1440,900],[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   assert.equal(await economy.locator('progress').count(),3);
   assert.ok(await economy.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   const footer=await page.locator('.modal .modal-footer').boundingBox();
   const levels=await economy.locator('.city-levels').boundingBox();
   assert.ok(levels.y+levels.height<=footer.y,'facility levels visible without scrolling');
   await page.screenshot({path:`outputs/action-guide/city-${width}.png`,animations:'disabled'});
   for(const [tab,section] of [['收支预算','finance'],['驻军','units']]){
    await economy.locator(`[data-page="${tab}"]`).click();
    await page.locator(`.modal [data-info-section="${section}"]`).waitFor();
    await click('campaign-info-back');await economy.waitFor();
   }
  }
  assert.deepEqual(await save(),before);
 },
 async nodes(){
  await load();assert.equal((await page.locator('.national-world text').allTextContents()).some(text=>text.includes('未侦察')),false);await shot('map','天下地图与进行按钮');await city();await shot('city-menu','城市名称与一级命令');await closeMapCard();await page.locator('.national-world [data-city="xuchang"] .map-city-banner').dblclick();await page.locator('[data-scene-city="xuchang"] [data-city-building]').first().waitFor({state:'attached'});await shot('city-interior','近看城内建筑与施工');await page.locator('[data-scene-city="xuchang"] [data-city-building]').first().press('Enter');await shot('building-detail','建筑等级状态与负责人');
  await load();await city('junction:chenliu:xuchang');await shot('node-panel','地点归属、驻军与建筑入口');
  const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.id==='xuchang'),army=fieldFromCity(s,home.id,{ids:home.units.filter(u=>!u.cityGuard&&u.id!==home.governor).slice(0,3).map(u=>u.id)});army.location='junction:chenliu:xuchang';
  await load(s,'己方军团驻守尉氏的信息卡片演示');await city(army.location);await closeMapCard();await page.locator(`[data-campaign-army="${army.id}"]`).press('Enter');await shot('army-card','左键点选军团的信息卡片');await click('map-object-manage');await shot('army-menu','主动进入军团管理');
 },
 async extras(){
  await load();await city();await closeMapCard();await page.locator('.national-world [data-city="xuchang"] .map-city-banner').dblclick();await page.locator('[data-scene-city="xuchang"] [data-city-building]').first().waitFor({state:'attached'});await shot('city-interior','近看城内建筑与施工');await page.locator('[data-scene-city="xuchang"] [data-city-building]').first().press('Enter');await shot('building-detail','建筑等级状态与负责人');
  await load();await page.locator('.faction-navigation [data-action="faction-directory"][data-kind="officer"]').click();await shot('talent','人才工作与人员动态');
  const s=newCampaign(203,'guandu-200'),army=fieldFromCity(s,'chenliu');army.leader='yuanxia';await load(s,'实际军团长持有急行特性的演示');await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="army"]').click();await page.locator('[data-action="map-quick-select"][data-kind="army"]').first().click();await page.locator('.map-selection-card [data-action="map-object-manage"]').click();await shot('army-menu','军团管理与行军方式入口','[data-action="march-mode-open"]');await click('march-mode-open');await page.locator('[data-action="march-mode-select"]:not([data-mode="normal"])').first().click();await shot('march-mode','行军方式速度代价与确认');
  await groups.transportCycles();
  await groups.scoutContacts();
 },
 async defense(){
  const {s,c}=siegeMobilizationFixture({allAI:false});advanceCampaignStep(s);const r=activeBattles(s)[0];
  await load(s,'真实接敌的空城守备机制演示');await click('campaign-prepare');await shot('encounter','遭遇敌情与真实日期');await click('encounter-next');await shot('defense','无现役守军时选择整备方式');await click('encounter-next');await shot('encounter-control','选择亲自指挥或委托作战，空城须先编制守军');assert.ok(await a('encounter-confirm').isDisabled());const before=await save();
  await click('campaign-defense-relinquish');await shot('defense-confirm','放弃守城前确认失城后果');await click('close');assert.deepEqual(await save(),before);await click('campaign-defense-relinquish');await click('campaign-confirm-action');assert.equal((await save()).cities.find(x=>x.id===c.id).owner,'yuan');await shot('defense-result','确认放弃后的实际城池归属');
  await load(s,'真实接敌的自动守备编制演示');await click('campaign-prepare');await click('encounter-next');await click('campaign-defense-auto');await shot('defense-auto','自动编制后返回军议');await click('encounter-next');await click('encounter-confirm');await a('show-council').filter({visible:true}).first().waitFor();await page.locator('.scene-loading[open]').waitFor({state:'hidden',timeout:60000});await shot('campaign-battle','普通模式进入真实战场');await click('show-council');await page.locator('.retreat-council>summary').click();await shot('retreat-node','普通模式撤离地点与人数设置','.retreat-council');
  await load(s,'真实接敌的手动守备编制演示');await click('campaign-prepare');await click('campaign-defense-prepare');await shot('defense-manual','围城临编沿用本城部队表单');
 },
 async siegeDeployment(){
  const entry=(id,type,siege=null)=>({id,type,troops:4000,level:8,equipment:{siege,ship:null}});
  const draft={seed:124,terrain:'land',mapId:'plain-open',shieldPercent:0,gateHp:12000,limit:240,battleKind:'siege',
   ownTeam:[entry('yu','crossbow','siege'),entry('dun','halberd'),entry('chu','spear'),entry('person-342','halberd')],
   enemyTeam:[entry('shao','archer'),entry('yan','spear'),entry('he','halberd'),entry('gao','crossbow')]};
  const s=generateBattle(draft);
  const {deployBattleUnit}=await import('../battle-deployment.mjs');
  for(const [id,x,y] of [['yu',3,4],['dun',4,1],['chu',4,2],['person-342',4,3]])assert.equal(deployBattleUnit(s.battle,id,x,y,0),null);
  await load(s,'荀攸携投石车居中军，三队前锋掩护',true);
  await click('show-council');
  await page.waitForLoadState('networkidle');
  await shot('siege-deployment','散阵的前锋接敌，荀攸在中军持投石车攻门');
  const defense=generateBattle({...draft,battleKind:'defense',ownTeam:draft.enemyTeam,enemyTeam:draft.ownTeam});
  for(const [id,x,y] of [['yan',4,4],['he',4,3],['shao',2,4],['gao',2,5]])assert.equal(deployBattleUnit(defense.battle,id,x,y,0),null);
  await load(defense,'守军用前锋封路，弓弩从后方掩护',true);
  await click('show-council');
  await page.setViewportSize({width:844,height:390});
  await shot('gate-defense','手机横屏查看守军的前锋、中军和殿后');
 },
 async formations(){
  const d=defaultCustomBattle();
  d.ownTeam=['cao','liao','dun','chu','yu','yuanxia','jia','person-255'].map((id,i)=>({
   id,type:['halberd','cavalry','spear','halberd','archer','archer','spear','cavalry'][i],troops:3000,level:5}));
  d.ownTeamRoles={leader:'cao',advisor:'jia'};
  d.enemyTeam=['shao','he','yan','wen','gao','ju'].map((id,i)=>({id,type:d.ownTeam[i].type,troops:3000,level:5}));
  const s=generateBattle(d);
  await load(s,'战前军议选阵，七队首发一队后备',true);
  await click('show-council');
  const select=id=>page.locator('[data-action="battle-formation"][data-formation="'+id+'"]').click();
  const occupied=()=>page.locator('.battle-unit.side-0').evaluateAll(nodes=>nodes.map(n=>[n.dataset.unit,n.style.left,n.style.top]));
  const before=await occupied();
  await select('circle');await select('wedge');
  assert.deepEqual(await occupied(),before);
  assert.ok(await page.locator('.formation-tile').count()>=30);
  await page.waitForFunction(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')).battle.sides[0].formations.a1==='wedge');
  await shot('council','军团长选阵与各格职责、加成');
  await page.setViewportSize({width:844,height:390});
  await select('wings');
  await shot('formation-landscape','手机横屏在军议切换雁行阵');
  assert.ok(await page.locator('.formation-choice').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
  await click('show-council');
  await page.locator('.council-unit').first().click();await click('reserve-entry-select');
  assert.ok(await page.locator('.formation-tile').count()>0);
  await page.locator('[data-deploy-x="1"][data-deploy-y="0"]').click();
  await click('deployment-confirm');
  await page.waitForFunction(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')).battle.sides[0].units.some(u=>u.reserveEntry?.x===1&&u.reserveEntry.y===0));
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.council-unit').first().click();await click('reserve-entry-select');
  await page.locator('[data-deploy-x="3"][data-deploy-y="6"]').click();
  assert.equal(await page.locator('[data-deploy-x="1"][data-deploy-y="0"]').getAttribute('aria-current'),'location');
  assert.equal(await page.locator('.deploy-preview .formation-tile[data-role="前锋"]').count(),1);
  await shot('reserve-entry-change','雁行阵后备从原定中军格预览改至侧翼前锋格');
  await click('deployment-cancel');
  await portraitClick(0);
  const details=page.locator('.battle-inspection-more');
  await details.locator(':scope > summary').click();
  const grid=details.locator('.unit-state-grid');
  assert.match(await grid.innerText(),/军团阵法[\s\S]*雁行阵[\s\S]*(前锋|中军|殿后)/);
  await grid.scrollIntoViewIfNeeded();
  await shot('formation-details','部队详细情报中的军团阵法和本队阵位','.unit-state-grid');
 },
 async battle(){
  const d=defaultCustomBattle();d.ownTeam=['cao','jia','liao','dun','yuanxia','chu','yu','person-255'].map(id=>({id,type:'spear',troops:3000,level:5}));d.ownTeamRoles={leader:'cao',advisor:'jia'};
  const s=generateBattle(d);await load(s,'独立战役八队布阵演示',true);await shot('battlefield','战前战场与双方部队');await click('show-council');await shot('council','军议设置与底部后备席');await page.locator('.council-appointments>summary').click();await shot('battle-appointments','按实际军团任命指挥','.council-appointments');await page.locator('.retreat-council>summary').click();await page.locator('[data-retreat-batch]').fill('600');await page.locator('[data-retreat-all]').check();await shot('retreat-settings','单队和批量自动撤离人数','.retreat-council');await click('retreat-batch-apply');await shot('battle-reset','军议中的重置阵型按钮','[data-action="reset-deployment"]');
  await page.locator('.council-unit').first().click();await click('reserve-entry-select');await shot('reserve-position','为真实后备选择入场位置');await page.keyboard.press('Escape');
  await portraitClick(0);await shot('battle-unit','部队实际属性与战法');await click('deployment-select');await page.locator('[data-deploy-x="0"][data-deploy-y="0"]').click();await shot('deployment-preview','详情点选站位保留预览确认');await click('deployment-cancel');
  await page.locator('.battle-unit.side-0').first().dragTo(page.locator('[data-deploy-x="2"][data-deploy-y="1"]'));assert.equal(await a('deployment-confirm').count(),0);await shot('deployment-drop','拖动松手立即换位，羁绊栏保持显示');
  await groups.areaOrders();
 },
 async postbattle(){
  const s=newCampaign(1),approaching=fieldFromCity(s,'xuchang',{target:'guandu'});approachDestination(s,approaching,.1);fieldFromCity(s,'guandu',{target:'xuchang'});beginExecution(s);for(let i=0;i<30&&!activeBattles(s).length;i++)advanceCampaignDay(s);const r=activeBattles(s)[0];chooseEncounter(s,r.id,true);lockDeployment(r.battle);for(const u of r.battle.sides.flatMap(v=>v.units)){u.cooldown=999;u.skillReady=Object.fromEntries(u.tactics.map(id=>[id,999]));}const army=s.armies.find(a=>a.id===r.armyIds.find(id=>s.armies.find(a=>a.id===id)?.faction==='cao')),leader=r.battle.sides[0].units.find(u=>u.id===army.leader);Object.assign(leader,{x:0,y:0,retreatAt:leader.hp});advanceCampaignStep(s);for(const u of r.battle.sides[1].units){u.battleDamage+=u.hp;u.hp=0;u.status='defeated';}advanceCampaignStep(s);assert.ok(pendingArmyAppointments(s).length);
  await load(s,'控制伤亡以触发缺职的战后任命机制演示，非自然战果');await shot('postbattle-roles','战后军团缺职时暂停补任');await click('close');assert.ok(await a('postbattle-appointments-confirm').isVisible());const roles=recommendArmyAppointments(army);for(const role of ['leader','advisor']){const sel=page.locator(`[data-postbattle-appointment-role="${role}"][data-army-id="${army.id}"]`);if(!await sel.isDisabled())await sel.selectOption(roles[role]);}await click('postbattle-appointments-confirm');await click('campaign-battles');await shot('battle-history','战役记录中的兵力、损失与胜负');
  await a('campaign-report').first().click();
  assert.ok(r.report.woundedCapture.received>0);
  await page.locator('.battle-wounded-capture').waitFor();
  await shot('battle-report','战利品与双方损失');
  await page.locator('.result-breakdown > summary').click();
  await page.locator('.battle-report-units').waitFor();
  await a('campaign-replay').first().click();
  await page.locator('#campaign-replay-frame').waitFor();
  await click('close');await page.locator('.report-spoils').waitFor();
  await click('close');await page.locator('.battle-overview').waitFor();
 },
 async court(){
  const capture=(s,id,at)=>{
   const {unit,faction,location}=servingPeople(s).get(id),enemy=faction==='cao'?(s.campaign.scenarioId==='red-cliffs-208'?'sunquan':'yuan'):'cao';
   const eventId=Array.from({length:3000},(_,i)=>'capture-'+id+'-'+i).find(k=>officerLossResult(fateRoll(s,k),enemy)==='CAPTIVE');
   assert.equal(resolveOfficerLoss(s,{unit,faction,location:at||location,enemy,eventId}),'CAPTIVE');settleCourt(s);
  };
  const family=newCampaign(23,'red-cliffs-208','cao');
  await load(family,'赤壁剧本，核对曹操家谱');await info('officer','cao');
  await page.locator('[data-action="campaign-info-page"][data-page="交情"]').click();
  await page.locator('[data-action="campaign-info-page"][data-page="家谱"]').click();
  await shot('lord-family','家谱显示人物库中已收录的血亲','[data-info-section="family"]');
  const s=newCampaign(23,'red-cliffs-208','cao');capture(s,'cao');
  await load(s,'赤壁剧本，固定曹操战后被俘的结算结果');
  await a('court-decide').first().waitFor();await shot('lord-ransom','己方君主被俘，立即决定是否支付赎金');
  await page.keyboard.press('Escape');await page.locator('[data-choice="execute"]').click();
  await page.locator('[data-choice="confirm"]').click();
  const heir=page.locator('[data-kind="succession"][data-choice]').first();await heir.waitFor();
  assert.equal(await page.locator('[data-kind="succession"]').count(),3);
  await shot('lord-heirs','曹操有三名在仕亲生儿子，选其中一人继位');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('.modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  const chosen=await heir.getAttribute('data-choice');await heir.click();
  await page.locator('.sovereign-portrait[data-art-portrait="'+chosen+'"]').waitFor();
  await page.setViewportSize({width:1440,height:900});
  const rival=newCampaign(23,'guandu-200','cao');capture(rival,factionLord(rival,'yuan'));
  await load(rival,'官渡剧本，固定敌君袁绍被俘的结算结果');
  await a('court-decide').first().waitFor();await shot('lord-offer','俘获敌君后核对赎金和处决后果');
  await page.locator('[data-choice="ransom"]').click();await a('court-decide').first().waitFor({state:'hidden'});
  const ordinary=newCampaign(15);fundCities(ordinary,100000);
  for(const id of ['yan','wen']){capture(ordinary,id,'xuchang');ordinary.campaign.domestic.loyalty[id]=35;}
  capture(ordinary,'dun','guandu');
  await load(ordinary,'演示局，预设双方已到押的普通俘虏');
  await page.locator('[data-action="faction-directory"][data-kind="officer"]').first().click();
  await click('prisoner-list');await shot('prisoner-list','人才名册内处理关押和被俘武将');
  await page.locator('[data-order="recruit"]').first().click();await shot('prisoner-recruit','招降前核对本城经费、成功率和改仕后果');
  await click('campaign-confirm-action');await page.locator('[data-order="execute"]').first().click();
  await click('campaign-confirm-action');await page.locator('[data-order="ransom"]').click();
  await click('campaign-confirm-action');await page.locator('[data-order="ransom"]').waitFor({state:'hidden'});
  await page.waitForTimeout(350);const result=validateCampaign(await save());
  assert.equal(result.campaign.domestic.people.filter(p=>['yan','wen'].includes(p.id)&&p.status==='DEAD').length,1);
  assert.ok(servingPeople(result).get('dun')?.destination);
 },
 async captive(){
  for(const ransom of [true,false]){const s=newCampaign(15);fundCities(s,100000);const home=s.cities.find(c=>c.id===(ransom?'xuchang':'guandu')),unit=home.units.find(u=>u.id!==home.governor&&u.id!==factionLord(s,home.owner));let eventId;for(let i=0;i<10000;i++){const key='guide-capture:'+i,roll=fateRoll(s,key);if(officerLossResult(roll,ransom?'yuan':'cao')==='CAPTIVE'){eventId=key;break;}}assert.equal(resolveOfficerLoss(s,{unit,faction:ransom?'cao':'yuan',location:ransom?'guandu':'xuchang',enemy:ransom?'yuan':'cao',eventId}),'CAPTIVE');for(let i=0;i<300&&s.campaign.domestic.people.find(p=>p.id===unit.id)?.custody;i++)updateCaptives(s);await load(s,'固定合法被俘结果的'+(ransom?'赎回':'释放')+'机制演示');await info('officer',unit.id,'all');await page.locator('.affiliation-links [data-kind="custody"]').click();await shot(ransom?'captive':'prisoner',ransom?'己方被俘武将与赎金':'关押敌方武将与释放入口','[data-info-section="custody"]');const before=await save(),action=ransom?'personnel-ransom':'personnel-release';await click(action);await shot(ransom?'ransom-confirm':'release-confirm',ransom?'确认赎金与返城后果':'释放俘虏前确认对象与后果');await click('close');assert.deepEqual(await save(),before);assert.equal(await a('campaign-confirm-action').count(),0);assert.equal(await page.locator('#detail-source-root .info-directory').count(),1);await click(action);await click('campaign-confirm-action');assert.ok(!(await save()).campaign.domestic.people.some(p=>p.id===unit.id&&p.status==='CAPTIVE'));assert.equal(await a('campaign-confirm-action').count(),0);assert.equal(await page.locator('#detail-source-root .info-directory').count(),ransom?1:0);assert.equal(await page.locator('.info-directory').count(),1);await shot(ransom?'ransom-result':'release-result',ransom?'赎回后沿路返城':'释放后返回更新的名册');}
 },
 async system(){
  await load();await click('settings');await shot('settings','声音表现与存档设置');await click('save');await page.locator('#archive-name').waitFor();await shot('save-create','命名并新建手动存档');await page.locator('#archive-name').fill('官渡 · 流程演示');await click('archive-create');await page.locator('.archive-card h3').filter({hasText:'官渡 · 流程演示'}).waitFor();await shot('saves','自动档手动档与读取');await a('archive-overwrite').first().click();await shot('save-overwrite','覆盖指定存档前核对名称');await click('archive-cancel');await a('archive-delete').first().click();await shot('save-delete','删除存档前确认');await click('archive-cancel');await click('close');await click('settings');await shot('save-transfer','导入导出当前进度','[data-action="export"]');const download=page.waitForEvent('download');await click('export');await(await download).saveAs('outputs/action-guide/export.json');await page.locator('#import-file').setInputFiles('outputs/action-guide/export.json');await dismiss();await page.keyboard.press('F1');await shot('guide','按需查看当前页面指引');await page.keyboard.press('Escape');
  await load(endingCampaign('victory'),'控制最终归属后实际结算的结局页面演示，非自然统一');await shot('ending','整局结果与地图回看');
  await load(null,'旧版本普通模式自动存档，保留本机原件');
  const old=newCampaign(203,'guandu-200');old.campaign.version--;
  const original=serializeCampaign(old);
  await page.evaluate(async raw=>(await import('/save-storage.mjs')).writeSavedGame('sango-sovereign-v2',raw),original);
  await click('load');await a('archive-backup').waitFor();
  await shot('save-unreadable-backup','在读取列表备份无法读取的存档原件');
  const recovery=page.waitForEvent('download');await click('archive-backup');
  assert.equal(await readFile(await (await recovery).path(),'utf8'),original);
  await load(null,'首页选择已保存的官渡与赤壁进度');
  const backupGame=serializeCampaign(newCampaign(203,'guandu-200','yuan'));
  const currentGame=serializeCampaign(newCampaign(204,'red-cliffs-208','cao'));
  await page.evaluate(async({backupGame,currentGame})=>{
   const storage=await(await import('/save-storage.mjs')).openSaveStorage();
   try{
    await storage.setItem('sango-sovereign-v2',currentGame);
    await storage.setItem('sango-manual-save-v1:guide-backup',JSON.stringify({version:1,name:'袁绍 · 官渡开局',savedAt:Date.now(),data:backupGame}));
   }finally{storage.close();}
  },{backupGame,currentGame});
  await click('settings');await click('export');await a('archive-export').first().waitFor();
  await shot('archive-export-selection','在首页按剧本、势力和日期选择导出存档');
  const selectedDownload=page.waitForEvent('download');
  await page.locator('[data-action="archive-export"][data-key="sango-manual-save-v1:guide-backup"]').click();
  assert.equal(await readFile(await(await selectedDownload).path(),'utf8'),backupGame);
 },
 async army(){
  const s=newCampaign(33,'guandu-200'),army=fieldFromCity(s,'xuchang');army.units.forEach(u=>u.troops=100);
  await load(s,'已动员军团的整军演示存档');await military('adjust');await shot('army-adjust','调整军团编制');await click('military-next');await shot('army-roles','整军中的指挥任命');await click('military-next');await shot('army-review','整军前后变化与费用');await click('military-cancel');
  await click('army');await page.locator('[data-action="military-purpose"][data-kind="split"]').click();await page.locator('[data-military-unit]').first().check();await shot('army-split','选择拆出的部队');await click('military-next');await click('military-next');await shot('army-split-roles','为拆出的部队安排军团长和军师');await click('military-next');await shot('army-split-review','新旧两军核阅');await click('military-confirm');await dismiss();
  await click('army');await page.locator('[data-action="military-purpose"][data-kind="merge"]').click();await page.locator('[data-military-target]').first().check();await click('military-next');await click('military-confirm');await dismiss();
  await click('recruit');const candidates=page.locator('[data-military-unit]:enabled');await candidates.nth(0).check();await candidates.nth(1).check();await shot('army-recruit','选队时核对可用预备兵、编制缺额和本次补员');await click('military-next');await shot('army-recruit-review','核对逐队补员人数与实际用金');
  await page.locator('[data-list-detail][aria-label^="逐队补员"]').click();
  const recruits=page.locator('dialog.list-detail[open]');await recruits.locator('tbody tr').first().waitFor();
  await shot('army-recruit-units','逐队核对补员人数');
  await recruits.getByRole('button',{name:'返回'}).click();await click('military-cancel');
  await click('campaign-order');await chooseCommandTarget(page,'chenliu');await shot('march-route','军团调动与返城选路');await click('campaign-command-next');await shot('march-review','行军命令最终核阅');await click('campaign-command-cancel');
  if(await a('march-mode-open').filter({visible:true}).count()){await click('march-mode-open');await shot('march-mode','行军方式选择与确认');}
  const mergeState=newCampaign(203,'guandu-200'),first=fieldFromCity(mergeState,'chenliu'),origin=mergeState.cities.find(c=>c.id==='town-11');
  const second=fieldFromCity(mergeState,origin.id,{ids:origin.units.filter(u=>u.id!==origin.governor).map(u=>u.id)});
  second.location=first.location;first.units.find(u=>u.id==='jin').troops=0;
  await load(validateCampaign(mergeState),'寿春太守留守，曹操两军受控同驻陈留，于禁零兵随军');
  await military('merge');await page.locator('[data-military-target]').first().check();await shot('army-merge','核对合并后的部队与随军待整编人员');
  await click('military-next');await shot('army-merge-review','核对两军合并前后的兵力、携粮和待整编人员');await click('military-confirm');
 },
 async treasures(){
  const t=newCampaign(7);
  assert.equal(treasureRecord(t,'sunZiNotes').state,'treasury');
  for(const id of ['artOfWar','mozi','wuzi'])assert.equal(treasureRecord(t,id).state,'hidden');
  await load(t,'开局曹操本人的孙子略解');await click('treasure-open');await shot('treasures','武器、坐骑、其它和势力国库');
  await page.locator('.treasure-table .treasure-name').filter({hasText:'孙子略解'}).click();
  await page.locator('.treasure-detail-art img').waitFor();await shot('treasure-effect','宝物效果');
  await load(t,'开局曹操本人的孙子略解');await click('treasure-open');await page.locator('[data-action="treasure-select"][data-id="sunZiNotes"]').click();await shot('treasure-recipients','宝物接收武将表');
  const receiver='cao';await page.locator('[data-assignment-choice="'+receiver+'"]').check();await shot('treasure-grant','授予后立即装备，同类宝物归还国库');await click('treasure-confirm');await shot('treasure-equipped','装备与收回势力国库入口');await page.locator('[data-action="treasure-store"][data-id="sunZiNotes"]').click();await shot('treasure-returned','原物收回势力国库');await click('close');
  await load(newCampaign(7),'武将开局装备');await page.locator('[data-action="map-quick-open"][data-kind="city"]').first().click();await page.locator('[data-action="map-quick-select"][data-id="xuchang"]').click();await page.locator('[data-action="map-city-commands"][data-group="personnel"]').click();await page.locator('.city-command-grid [data-action="campaign-city-personnel"]').click();await page.locator('#modal-panel-root [data-action="campaign-person-detail"][data-officer="cao"]').click();await page.locator('.personal-links [data-kind="treasures"]').click();await shot('treasure-slots','武器坐骑其它三栏同时装备','.unit-treasure');
 },
 async submission(){
  const {disputedCourt,submissionAudience}=await import('../tests/helpers/submission.mjs');
  const {setDiplomaticGoal}=await import('../diplomacy.mjs');
  const s=disputedCourt();
  assert.equal(setDiplomaticGoal(s,'submission','force-7'),null);
  await load(s,'赤壁受控继位演示，刘琮继位后由曹操方选择目标');
  await click('faction-diplomacy');
  assert.equal(await page.locator('#diplomacy-goal').inputValue(),'submission');
  assert.equal(await page.locator('[data-diplomatic-faction="force-7"] [data-diplomatic-action="submission"]').innerText(),'可议');
  await shot('submission-goal','选择势力劝降，确认交涉方向与预计安置费','#diplomacy-goal');
  for(const player of ['cao','force-7']){
   const {s,p}=submissionAudience(player),host=player==='force-7';
   await reviewProposal(s,p,host?'赤壁受控继位演示，曹操方实际遣使至双方待答复':'赤壁受控继位演示，曹操方付费整补各城现役，实际遣使至双方待答复');
   const item=page.locator('[data-diplomatic-proposal="'+p.id+'"]');
   if(host){
    await item.locator('summary').filter({hasText:'同意归附'}).click();
    assert.ok(await item.getByRole('button',{name:'确认归附并结束本局'}).isVisible());
   }
   await shot(host?'submission-warning':'submission-offer',host?'交出全境前确认失败后果，亦可否决':'核对全境、安置金与旧部去留','[data-diplomatic-proposal="'+p.id+'"]');
   await item.locator('[data-action="diplomacy-approve"]').click();
   const signed=validateCampaign(await save());
   assert.equal(signed.campaign.diplomacy.proposals.find(q=>q.id===p.id).approvals[player].controller,'player');
   if(host){
    const {diplomaticDay}=await import('../tests/helpers/diplomacy-campaign.mjs');
    diplomaticDay(signed,{validate:true});
    assert.equal(signed.finished,'defeat');
    await load(signed,'赤壁受控继位演示，玩家确认归附后由外交日结签署并结束本局');
    assert.match(await page.locator('.campaign-ending').innerText(),/举境归附/);
    await shot('submission-ending','举境归附的结局和疆域变动');
   }
  }
 },
 async diplomacyRelations(){
  const d=newCampaign(281,'guandu-200'),o=diplomaticOfficerCandidates(d,'cao','commerce')[0];assert.ok(assignDiplomat(d,o.unit.id,'commerce',{choice:'now'}).applied);await load(d,'已实际委任外交负责人的操作演示');await click('faction-diplomacy');await page.locator('.diplomatic-staff>summary').click();await shot('diplomat-assigned','已委任使臣与召回入口','[data-action="diplomacy-dismiss"]');
  const s=newCampaign(15,'guandu-200');fundCities(s,100000);for(const [from,to]of [['cao','yuan'],['yuan','cao']]){const prison=s.cities.find(c=>c.owner===to&&c.units.length).id,unit=s.cities.filter(c=>c.owner===from).flatMap(c=>c.units).find(u=>!['cao','shao'].includes(u.id));let eventId;for(let i=0;i<10000;i++){const key='guide-swap:'+from+':'+i,v=fateRoll(s,key);if(officerLossResult(v,to)==='CAPTIVE'){eventId=key;break;}}assert.equal(resolveOfficerLoss(s,{unit,faction:from,enemy:to,location:prison,eventId}),'CAPTIVE');}const {p}=proposeDiplomatic(s,{goal:'prisoners',direction:'negotiation',other:'yuan'});untilDiplomatic(s,()=>p.status==='pending'&&s.campaign.phase==='planning');await load(s,'双方固定合法被俘人员，经真实谈判至旬初的交换方案演示');await click('faction-diplomacy');await shot('prisoner-exchange','外交交换俘虏的双方名单与批准');
 },
 async diplomacyReplies(){
  const visitors=newCampaign(281,'coalition-190','cao');
  visitors.campaign.diplomacy.relations['force-17:force-19']=0;
  visitors.campaign.diplomacy.wars['force-17:force-19'].active=true;
  for(const f of ['force-18','force-19'])prepareGrainBuyer(visitors,f);
  const gift=()=>visitors.campaign.diplomacy.proposals.find(p=>p.factions[1]==='cao'&&p.status==='pending'&&p.clauses[0].gift);
  untilDiplomatic(visitors,()=>!!gift(),10);
  await reviewProposal(visitors,gift(),'群雄讨董，两家缺粮势力与我方和平，主动赠礼争取购粮资格，我方未委任使臣');
  await shot('diplomacy-visitors','旬初答复对方来使');
  const pending=newCampaign(281,'guandu-200');fundCities(pending,9000);lordCity(pending,'cao').grain=2000;pending.grain=Math.floor(pending.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));const {p}=proposeDiplomatic(pending,{goal:'buyGrain',direction:'commerce',other:'force-7'});untilDiplomatic(pending,()=>p.status==='pending');await reviewProposal(pending,p,'为演示购粮补足金钱并调低存粮，实际谈判至旬初待批准');await shot('diplomacy-proposal','双方给予内容与批准交涉否决');await page.locator(`[data-diplomatic-proposal="${p.id}"] .diplomatic-clause-details summary`).click();await shot('diplomacy-terms','完整条款与实际履约条件');await page.locator('[data-diplomatic-proposal="'+p.id+'"] [data-action="diplomacy-approve"]').click();const signed=await save(),final=signed.campaign.diplomacy.proposals.find(q=>q.id===p.id);assert.equal(final.approvals.cao.version,final.version);
  await shot('diplomacy-waiting','我方已批准，等对方答复时可继续交涉或否决','[data-diplomatic-proposal="'+p.id+'"] .diplomatic-decisions');
  untilDiplomatic(signed,()=>final.status!=='pending');assert.equal(final.status,'signed');untilDiplomatic(signed,()=>signed.campaign.phase==='planning');await load(signed,'玩家批准后按共同外交日结实际签署与履约的演示，不提前交付物资');await click('faction-diplomacy');await page.locator('.diplomatic-contracts>summary').click();await page.locator(`[data-diplomatic-proposal="${p.id}"] .diplomatic-clause-details>summary`).click();await shot('diplomacy-approved','实际批准后签署与履约',`[data-diplomatic-proposal="${p.id}"]`);
 },
 async diplomacyPanels(){
  await showBalanceGoals();
  await showAllianceGoal(newCampaign(417,'red-cliffs-208','sunquan'));
  await groups.diplomacyRelations();
  await groups.diplomacyOverview();
 },
 async diplomacyOverview(){
  const s=newCampaign(281,'guandu-200');await load(s);await click('faction-diplomacy');await shot('diplomacy','外交待处理与目标方针');await page.locator('.diplomatic-staff>summary').click();const o=diplomaticOfficerCandidates(s,'cao','commerce')[0];await page.locator('#diplomacy-city-commerce-button').click();await shot('diplomacy-cities','外交派出城市表');await page.locator('[data-assignment-choice="'+o.location+'"]').check();await click('assignment-picker-confirm');await page.locator('#diplomacy-officer-commerce-button').click();await shot('diplomacy-officers','外交执行人表');await page.locator('[data-assignment-choice="'+o.unit.id+'"]').check();await click('assignment-picker-confirm');await shot('diplomacy-appoint','先选出发城市再选使臣');await page.locator('.diplomatic-budget-settings>summary').click();await shot('diplomacy-budget','外交预算与保存','[data-action="diplomacy-budget"]');
  await groups.diplomacyReplies();
 },
 async diplomacy(){
  await groups.diplomacyOverview();
  const t=newCampaign(7);for(const id of ['brightArmor','artOfWar'])Object.assign(treasureRecord(t,id),{state:'treasury',cityId:null,factionId:'cao',holderId:null});await load(t,'有两件真实登记宝物的演示存档');await click('treasure-open');await shot('treasures','势力国库与已授予宝物');await page.locator('[data-action="treasure-select"][data-id="brightArmor"]').click();const receiver=t.cities.find(c=>c.id==='chenliu').units[0].id;await page.locator('[data-assignment-choice="'+receiver+'"]').check();await shot('treasure-grant','立即授予并装备');await click('treasure-confirm');await shot('treasure-equipped','已装备宝物与收回国库入口');
 },
 async teamwork(){
  const home='xuchang';
  const s=newCampaign(9,'guandu-200'),who=name=>cityPersonnel(s,home).find(o=>o.unit.name===name).unit.id;
  const advance=afterStart=>{
   assert.equal(beginExecution(s),null);
   afterStart?.();
   for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(s).dayEnded);
   validateCampaign(JSON.parse(serializeCampaign(s)));
  };
  assert.equal(dispatchScout(s,home,who('夏侯恩'),'junction:atlas-qiao:xuchang'),null);advance();
  // As in the technology regression, isolate the research job on day 11.
  const homeCity=s.cities.find(t=>t.id===home),scholar=who('郭嘉');
  for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='technology'&&key!=='research')homeCity.domestic.cooldowns[key]=12;
  assert.equal(assignDomestic(s,home,'technology',scholar),null);
  advance(()=>{
   const job=assignmentFor(s,scholar).action;
   assert.equal(job.targetId,'taxation');
   job.researchRoll=.55;
  });
  assert.ok(homeCity.domestic.techs.includes('taxation'));
  const {setDiplomaticGoal}=await import('../diplomacy.mjs');
  assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
  const envoy=who('荀攸');assert.ok(assignDiplomat(s,envoy,'friendship').applied);
  await load(s,'官渡演示，指定本旬研究商税法并设定研究抽签，荀攸将借夏侯恩探明的商路出使');
  assert.equal(await page.locator('.teamwork-notice').count(),0);
  await page.evaluate(()=>document.fonts.ready);
  await click('campaign-begin');
  const live=page.locator('.teamwork-notice');
  const reports=page.getByRole('heading',{name:'战略奏报',exact:true});
  await live.or(reports).first().waitFor({timeout:30000});
  if(await reports.isVisible()){assert.equal(await live.count(),0);await dismiss();}
  await live.waitFor({timeout:12000});
  const shown=await live.evaluate(async el=>{
   await Promise.all([...el.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
   return {text:el.innerText,pointer:getComputedStyle(el).pointerEvents,running:document.querySelector('.turn-seal').dataset.running};
  });
  assert.match(shown.text,/夏侯恩.*荀攸/s);
  assert.match(shown.text,/商税法/);assert.match(shown.text,/省 75 金/);
  assert.equal(shown.pointer,'none');assert.equal(shown.running,'true');
  await live.locator('.teamwork-person .has-art-portrait').last().waitFor();
  assert.doesNotMatch(shown.text,/[·→]/);
  assert.match(shown.text,/出使/);
  assert.equal(await live.locator('.teamwork-person .has-art-portrait').count(),2);
  assert.ok((await live.locator('.teamwork-face').first().boundingBox()).width>=150);
  await page.waitForTimeout(730);
  await shot('teamwork-live','夏侯恩探明商路，荀攸从许昌出使省下75金');
  assert.ok(await live.isVisible(),'即时提示应在实拍时可见');
  await live.waitFor({state:'detached',timeout:6000});
  advance();
  await load(s,'官渡第31天，旬末回看许昌商路实际省下的接洽费');
  const strip=page.locator('.harvest-strip');
  assert.equal(await page.locator('.teamwork-notice').count(),0);
  assert.match(await strip.locator('summary .teamwork-card').innerText(),/省 75 金/);
  await shot('teamwork-harvest','收获栏直接显示本旬配合与实际收益');
  await page.setViewportSize({width:844,height:390});
  const before=await save();
  await strip.locator(':scope>summary').click();
  const link=strip.locator('.teamwork-review button');
  await link.click();
  const dialog=page.locator('dialog.list-detail[open]');
  assert.match(await dialog.innerText(),/商税法/);assert.match(await dialog.innerText(),/荀攸/);
  const envoyScene=dialog.locator('.teamwork-scene').filter({hasText:'荀攸'}).filter({hasText:'夏侯恩'});
  assert.equal(await envoyScene.count(),1);
  assert.equal(await envoyScene.locator('.teamwork-person').count(),2);
  assert.doesNotMatch(await dialog.innerText(),/[·→]/);
  const readable=scene=>scene.evaluate(el=>{
   const box=el.getBoundingClientRect();
   return box.left>=0&&box.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1&&
    [...el.querySelectorAll('.teamwork-line,.teamwork-person strong')].every(n=>n.getBoundingClientRect().bottom<=box.bottom-8);
  });
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await readable(envoyScene),'横屏姓名和台词须在框线内');
  await shot('teamwork-detail-mobile','手机横屏核对连携来源和实际受益日');
  await dialog.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
  await page.setViewportSize({width:390,height:844});
  await strip.locator(':scope>summary').click();
  assert.ok(await strip.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await shot('teamwork-harvest-mobile','手机查看收获栏中的连携');
  if(!await link.isVisible())await strip.locator(':scope>summary').click();
  await link.click();
  assert.ok(await readable(envoyScene),'竖屏姓名和台词须在框线内');
  await dialog.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);

  // Isolate a real two-person market job. The shared daily resolver rolls
  // the cooperation, applies the output cap, and awards any rapport gain.
  const {setBuildingLevel}=await import('../tests/building-fixtures.mjs');
  const fair=peacefulCities(newCampaign(16)),c=fair.cities.find(t=>t.id===home);
  setDomesticAutoApprove(fair,true);fair.campaign.domestic.incidents.enabled=false;fundCities(fair,40000);
  setBuildingLevel(c,'commerce',6);
  for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='commerce'&&key!=='fair')c.domestic.cooldowns[key]=10000;
  for(const o of fair.campaign.idle.filter(o=>o.location===home&&o.faction===c.owner).slice(0,2))assert.equal(assignDomestic(fair,home,'commerce',o.unit.id),null);
  assert.equal(beginExecution(fair),null);
  for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(fair).dayEnded);
  validateCampaign(JSON.parse(serializeCampaign(fair)));
  await load(fair,'隔离演示，荀彧、程昱同办许昌集市，核对协作增收与交情');
  const summary=page.locator('.harvest-strip>summary');
  assert.match(await summary.innerText(),/增收 2,234 金/);
  await summary.click();
  await page.locator('.teamwork-review button').click();
  const records=page.locator('dialog.list-detail .teamwork-record');
  assert.equal(await records.count(),2);
  assert.match(await records.first().innerText(),/原有\s*559.*合力后\s*2,793.*交情\s*渐深/s);
  assert.doesNotMatch(await page.locator('dialog.list-detail').innerText(),/[·→]/);
  assert.doesNotMatch((await page.locator('.harvest-strip').innerText()).replace('收获 · 全旬净变化',''),/·/);
  await shot('teamwork-market','程昱相助，荀彧开市从559金增至2793金，交情渐深');
 },
 async localTechnology(){
  const s=newCampaign(9,'guandu-200'),home='xuchang',who=name=>cityPersonnel(s,home).find(o=>o.unit.name===name).unit.id;
  const advance=({researcher}={})=>{
   assert.equal(beginExecution(s),null);
   if(researcher){
    const job=assignmentFor(s,researcher).action;
    assert.equal(job.targetId,'taxation');job.researchRoll=.55;
   }
   for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(s).dayEnded);
   validateCampaign(JSON.parse(serializeCampaign(s)));
  };
  assert.equal(dispatchScout(s,home,who('夏侯恩'),'junction:atlas-qiao:xuchang'),null);advance();
  await load(s,'官渡第11天，夏侯恩的斥候带回鄢陵商路');
  await city();await click('city-domestic');
  await page.locator('[data-action="domestic-direction-open"][data-direction="technology"]').click();
  await page.locator('.domestic-slots .empty:not([disabled])').first().click();
  await page.locator('[data-personnel-choice="'+who('郭嘉')+'"]').check();
  const work=page.locator('tr.selected .appointment-outlook').first();
  assert.equal(await work.innerText(),'商税法');
  const before=await save();
  await work.getByRole('button').click();
  const detail=page.locator('dialog.list-detail');
  assert.match(await detail.innerText(),/夏侯恩促成沿途商路/);
  assert.match(await detail.innerText(),/本城使臣/);
  await shot('local-research','许昌获得商路，点郭嘉预计先办的商税法查看缘由');
  await page.setViewportSize({width:844,height:390});
  await detail.getByText('可用机会',{exact:true}).scrollIntoViewIfNeeded();
  await shot('local-research-mobile','手机横屏查看商路期限与许昌研成后的用途');
  await detail.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),before);
  const homeCity=s.cities.find(t=>t.id===home);
  for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='technology'&&key!=='research')homeCity.domestic.cooldowns[key]=12;
  assert.equal(assignDomestic(s,home,'technology',who('郭嘉')),null);advance({researcher:who('郭嘉')});
  assert.ok(s.cities.find(c=>c.id===home).domestic.techs.includes('taxation'));
  const {setDiplomaticGoal}=await import('../diplomacy.mjs');
  assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
  await load(s,'官渡第21天，郭嘉在许昌研成商税法，商路尚未使用');
  await page.locator('.harvest-strip>summary').click();await click('harvest-review');
  const card=page.locator('.reward-technology').filter({hasText:'商税法'}).first();
  assert.match(await card.innerText(),/沿途商路/);
  await shot('local-breakthrough','旬收获显示商税法在本城新增的用途','.reward-technology');
  await load(s,'同一商路可留给开市，也可在许昌实际出使时使用');
  page.setDefaultTimeout(30000);
  await click('faction-diplomacy');await page.locator('.diplomatic-staff>summary').click();
  await chooseAssignment(page,'#diplomacy-city-friendship-button',home);
  await page.locator('#diplomacy-officer-friendship-button').click();
  const table=page.locator('.task-personnel');
  assert.match(await table.innerText(),/−75金/);assert.match(await table.innerText(),/−2天/);
  const routeHelp=table.getByRole('button',{name:/商税法/});
  await routeHelp.click();
  const leads=page.locator('dialog.list-detail');
  assert.match(await leads.innerText(),/夏侯恩/);assert.match(await leads.innerText(),/本城出使或开市/);
  await leads.getByRole('button',{name:'返回',exact:true}).click();
  await shot('local-envoys','许昌商路只用一次，比较使臣省钱或抢时间的效果');
  const envoy=who('荀攸');assert.ok(assignDiplomat(s,envoy,'friendship').applied);advance();
  assert.equal(s.campaign.diplomacy.proposals.find(p=>p.officerId===envoy)?.introduction?.viaTech,'taxation');
  await load(s,'官渡第31天，荀攸已经用掉上一份商路，夏侯恩准备从许昌侦察陈留');
  const saved=await save();
  await click('scout-open');await chooseAssignment(page,'#scout-city',home);await chooseAssignment(page,'#scout-officer',who('夏侯恩'));
  await page.locator('[data-command-city="chenliu"]').press('Enter');
  await page.locator('.scout-finding button').click();
  const finding=page.locator('dialog.list-detail');
  assert.match(await finding.innerText(),/商税法/);assert.match(await finding.innerText(),/每份机会限用一次/);
  await shot('local-scout','点收获项数，查看商税法给本城商路增加的用途');
  await finding.getByRole('button',{name:'返回',exact:true}).click();
  assert.deepEqual(await save(),saved);
 },
 async technology(){
  const s=newCampaign(1),c=s.cities.find(c=>c.id==='xuchang');fundCities(s,100000);c.domestic.techs=['militaryRegistry'];
  const u=s.campaign.idle.find(o=>o.location===c.id).unit;assert.equal(assignDomestic(s,c.id,'technology',u.id),null);
  await load(s,'已委任一名技术负责人，查看进阶科技真实设施与人员条件的隔离演示');
  await page.locator('.faction-navigation [data-kind="city"]').click();await page.locator('.city-directory-item[data-id="xuchang"]').click();if(await a('map-object-close').isVisible())await closeMapCard();await page.locator('[data-action="map-quick-manage"][data-id="xuchang"]').click();
  await page.locator('[data-city-disclosure="xuchang:technology"]>summary').click();
  const node=page.locator('[data-technology="militarySupply"]');await node.locator('summary').click();
  assert.match(await node.innerText(),/本城技术负责人≥2人（当前1人）/);assert.match(await node.innerText(),/降低25%/);
  assert.doesNotMatch(await page.locator('.technology-tree').textContent(),/·/);
  await node.getByRole('button',{name:/研制条件/}).click();
  assert.match(await page.locator('dialog.list-detail').innerText(),/军籍法/);
  await page.locator('dialog.list-detail').getByRole('button',{name:'返回',exact:true}).click();
  await shot('technology-details','进阶科技的效果、复合设施及真实人员条件','[data-technology="militarySupply"]');
  await page.setViewportSize({width:390,height:844});await shot('technology-details-mobile','手机查看进阶科技效果与缺少条件','[data-technology="militarySupply"]');
 },
 async playtest(){
  const {openCouncil,conveneCouncil,answerCouncil,adoptCouncil}=await import('../council-plan.mjs');
  const {knownBanditCamps}=await import('../bandit-state.mjs');
  const s=newCampaign(521200,'guandu-200','force-2');
  const h=conveneCouncil(s,openCouncil(s));
  adoptCouncil(s,answerCouncil(s,h,'all'));
  assert.equal(beginExecution(s),null);
  for(let d=0;d<10;d++)assert.ok(advanceCampaignDay(s).dayEnded);
  await load(s,'官渡风云刘备，首旬批准原案后从任城讨伐夏丘贼寨');
  await waitForMap();
  await page.locator('.harvest-title').click();
  assert.match(await page.locator('.harvest-ledger').innerText(),/19,524/);
  await shot('harvest-turn','旬初至旬末，分别核对筹划、执行和入库金额');
  await page.keyboard.press('Escape');
  await page.locator('.harvest-reopen').waitFor();
  await shot('harvest-fold','收起后保留本旬收获入口，探报仍在原处');
  const directory=async kind=>page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="'+kind+'"]').click();
  await directory('city');
  await page.locator('[data-action="map-quick-select"][data-kind="city"]').filter({hasText:'任城'}).click();
  await waitForMap();
  await shot('post-stocks','任城是小沛所辖的府，查看驻军和粮仓');
  await closeMapCard();
  const camp=knownBanditCamps(s).find(c=>c.name==='夏丘贼寨'),from=s.cities.find(c=>c.name==='任城');
  await page.locator('[data-action="bandit-open"][data-camp="'+camp.id+'"]').press('Enter');
  await page.locator('[data-bandit-target][data-town="'+from.id+'"]').click();
  for(const u of from.units)await page.locator('[data-command-army-unit="'+u.id+'"]').check();
  const table=page.locator('.expedition-selection > .combat-comparison');
  assert.ok(await table.evaluate(el=>el.clientWidth>=el.scrollWidth-1));
  await shot('raid-bonds','选张飞与陈到，同屏比较战法、个人羁绊和交情');
  for(let i=0;i<3;i++)await click('campaign-command-next');
  await page.locator('.command-decree').waitFor();
  await shot('raid-review','确认目标是夏丘贼寨，只攻寨，不夺府');
  await click('campaign-pick-confirm');
  await directory('army');
  await page.locator('.map-quick-directory').getByText(/讨伐夏丘贼寨.*途经小沛/).waitFor();
  await shot('raid-route','军团列出最终目标、下一站及预计剩余天数');
  const scene=generateBattle(historicalBattleDraft('hefei')),b=scene.battle;
  assert.equal(deployUnit(b,'person-70',2,3),null);
  lockDeployment(b);
  while(b.tick<50&&!b.result)stepBattle(b);
  assert.equal(issueCommand(b,'fortify',{x:3,y:5}),null);
  await load(scene,'合肥第3天，李典在桥头施放金城汤池',true);
  await page.locator('.paused-unit-name').first().waitFor();
  await shot('paused-names','暂停看姓名，圆点为我军，菱形为敌军，叹号提示兵力低');
  while(!b.result)stepBattle(b);
  settleBattle(scene);
  await load(scene,'合肥守城结束后核对金城汤池',true);
  await page.locator('.result-breakdown>summary').click();
  await page.locator('.shield-report>summary').click();
  await page.locator('.shield-report').evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('shield-receipt','比较军略对全队的吸收量与施令者替友承伤');
 },
 async bandits(){
  const b=newCampaign(521200,'coalition-190','cao'),camp=b.campaign.bandits.camps.find(c=>c.nodeId==='junction:chenliu:xuchang');
  assert.equal(dispatchScout(b,'chenliu','person-610',camp.nodeId),null);
  assert.equal(beginExecution(b),null);
  for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(b).dayEnded);
  assert.ok(b.campaign.bandits.observations.cao?.[camp.id]);await load(b,'群雄讨董，李典探明尉氏贼寨，次旬由陈留出征');
  await waitForMap();
  await page.locator(`[data-action="bandit-open"][data-camp="${camp.id}"]`).press('Enter');
  await page.locator('.modal-body [data-art-portrait] img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();})));
  await shot('bandit','贼寨情报、随机武将通用头像与选择派出城');
  await page.locator(`[data-bandit-target="${camp.nodeId}"][data-town="chenliu"]`).click();await shot('bandit-expedition','讨伐沿用出征选队流程');
  await page.locator('[data-command-army-unit="yuanxia"]').check();
  await click('campaign-command-next');await shot('bandit-roles','核对讨伐军团的任命');
  await click('campaign-command-next');await waitForMap();
  await shot('bandit-target','核对从陈留到尉氏贼寨的路线与终点');
  await click('campaign-command-next');await shot('bandit-review','下令前核对尉氏贼寨与出兵所需的钱粮');
 },
 async playback(){
  const s=newCampaign(81,'coalition-190','cao');
  setDomesticAutoApprove(s,true);s.campaign.domestic.incidents.enabled=false;
  assert.equal(beginExecution(s),null);
  for(let i=0;i<4;i++)assert.ok(advanceCampaignDay(s).dayEnded);
  await load(s,'群雄讨董，曹操开局，自动审批后推进至第5日');
  await page.waitForFunction(()=>document.querySelector('.national-world')?.dataset.mapGPUReady==='true');
  await city('chenliu');await closeMapCard();
  await page.mouse.move(720,450);await page.mouse.wheel(0,-550);
  await page.waitForFunction(()=>document.querySelector('.national-world').dataset.mapCameraMoving!=='true');
  await click('campaign-run');
  assert.equal(await page.locator('.world-commands').isVisible(),false);
  await shot('map-running','推进时只能观看和暂停');
  await click('campaign-run');
  await page.locator('.national-world [data-city="chenliu"] .map-city-banner').click();
  assert.deepEqual(await page.locator('.map-object-menu nav button:enabled').allTextContents(),['详情']);
  await shot('map-watch','旬中暂停查看陈留');
 },
 async proposals(){
  const s=peacefulCities(newCampaign(7));fundCities(s,40000);const c=s.cities.find(c=>c.id==='xuchang'),people=s.campaign.idle.filter(o=>o.location===c.id);for(const [key,def]of Object.entries(ACTIONS))if(['technology','commerce'].includes(def.direction)&&!['research','build_commerce'].includes(key))c.domestic.cooldowns[key]=10000;assignDomestic(s,c.id,'technology',people[0].unit.id);assignDomestic(s,c.id,'commerce',people[1].unit.id);
  c.budget.goldReserve=c.gold;await load(s,'本城付费事务与明确保留预算冲突的机制演示');await click('campaign-begin');await page.locator('.domestic-alert-list,.domestic-proposal').first().waitFor();await dismiss();await page.locator('.domestic-proposal').first().waitFor();await shot('proposals','资源冲突、人员、费用与耗时');await page.setViewportSize({width:844,height:390});await shot('proposals-landscape','横屏资源冲突操作');await page.setViewportSize({width:1440,height:900});
  await page.locator('.domestic-proposal [data-action="campaign-info-detail"]').first().click();await page.locator('[data-city-budget-key="goldReserve"]').fill('0');await click('city-budget-save');await page.locator('#modal-panel-root [data-action="close"]').last().click();await page.locator('.domestic-proposal').first().waitFor();await click('domestic-proposal-approve-page');await page.locator('.domestic-proposals').waitFor({state:'hidden'});
  // Domestic management reopens in planning. Keep the paid jobs from the actual approval.
  const next=validateCampaign(await save());
  assert.equal(next.campaign.domestic.assignments.filter(a=>a.proposal).length,0);
  for(let i=0;i<10&&next.campaign.phase!=='planning';i++)assert.ok(advanceCampaignDay(next).dayEnded);
  assert.equal(next.campaign.phase,'planning');
  await load(next,'许昌审批结束后，下一旬核对在办事项与太守督办');
  await click('faction-domestic');await page.locator('.domestic-work-overview').scrollIntoViewIfNeeded();await shot('proposals-approved','下一旬从内政查看已开办的事务');await shot('affairs','人员事务费用时间与城市审批');await page.locator('[data-action="domestic-governor-approval"][data-city="xuchang"]').click();await shot('proposals-policy','按城委托太守审批');
  // Repeat the same opening to verify a single defer and a single approval
  // independently of the preceding batch operation.
  await load(s,'逐项处理许昌的两项资源冲突');
  await click('campaign-begin');await page.locator('.domestic-proposal').first().waitFor();await dismiss();
  const pending=await save(),cash=state=>state.cities.find(t=>t.id===c.id).gold;
  await click('domestic-proposal-reject');
  const deferred=await save();
  assert.equal(cash(deferred),cash(pending));
  assert.equal(deferred.campaign.domestic.assignments.filter(a=>a.proposal).length,1);
  assert.equal(deferred.campaign.domestic.assignments.length,pending.campaign.domestic.assignments.length);
  await page.locator('.domestic-proposal [data-action="campaign-info-detail"]').first().click();
  await page.locator('[data-city-budget-key="goldReserve"]').fill('0');await click('city-budget-save');
  await page.locator('#modal-panel-root [data-action="close"]').last().click();
  await shot('proposal-single','暂缓一项，调整预算后核对余下提案与费用');
  await click('domestic-proposal-approve');
  const paid=validateCampaign(await save()),accepted=deferred.campaign.domestic.assignments.find(a=>a.proposal);
  assert.equal(cash(paid),cash(deferred)-assignmentFor(paid,accepted.officerId).action.cost);
  assert.ok(!paid.campaign.domestic.assignments.some(a=>a.proposal));
  await groups.bandits();
 },
 async officerEditor(){
  await load(null,'武将编辑与自建人物的隔离演示');await click('officer-editor');
  const edit=x=>page.locator(`[data-officer-edit-action="${x}"]`),field=x=>page.locator(`[data-officer-edit-field="${x}"]`);
  await page.locator('[data-officer-search]').fill('曹操');await edit('load').click();
  assert.ok(await edit('auto-strategy').isDisabled());
  await shot('officer-editor','查找曹操，查看自动推算的性情、志向和情义');
  await edit('new').click();await field('name').fill('云台将军');await field('courtesy').fill('子衡');await field('force').fill('88');await field('charm').fill('93');await field('aptitude:spear').selectOption('3');
  await field('strategyTraits:initiative').selectOption('雄心');await field('strategyTraits:temperament').selectOption('沉稳');await field('strategyTraits:attachment').selectOption('至情');
  await edit('save').click();await page.waitForFunction(()=>document.querySelector('[data-officer-save-status]')?.textContent==='已保存');
  await page.locator('[data-officer-filter]').selectOption('custom');await page.locator('[data-officer-search]').fill('');
  await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('show'));
  assert.ok(await edit('auto-strategy').isEnabled());
  await shot('officer-editor-custom','为云台将军手动设定三项性格并保存');
  await page.setViewportSize({width:844,height:390});await shot('officer-editor-landscape','横屏查看已保存的档位与“恢复自动”按钮');
 },
 async observer(){
  await load(null,'官渡风云观战');await click('strategy');
  await page.locator('[data-scenario="guandu-200"]').click();await page.locator('.ruler-strip [data-faction="cao"]').click();
  await page.locator('#national-observer').check();
  assert.ok(await page.locator('#national-observer').isChecked());await shot('observer-faction','勾选观战');
  await click('national-strategies');await page.locator('[data-mode="mix"][data-action="strategy-distribute"]').click();
  const choices=page.locator('[data-faction-strategy]');
  const cycle=['balanced','rush','guard','link'];
  assert.deepEqual(await choices.evaluateAll(items=>items.map(i=>i.value)),nationalScenario('guandu-200').factions.map((_,i)=>cycle[i%cycle.length]));
  await shot('observer-strategies','为各势力交替分配四种策略');await click('strategy-confirm');
  await click('launch-national');await page.locator('.national-world').waitFor();const before=await save();assert.equal(before.campaign.allAI,true);
  assert.equal(before.campaign.ai.factions.yuan.approach,'rush');
  await click('observer-next');const after=await save();assert.equal(after.campaign.allAI,true);assert.notEqual(after.campaign.playerFaction,before.campaign.playerFaction);assert.equal(after.campaign.day,before.campaign.day);
  assert.equal(after.campaign.playerFaction,'yuan');assert.match(await page.locator('.sovereign-identity').innerText(),/观战 · 抢攻/);
  await shot('observer-map','观战时切换视角，查看袁绍的抢攻策略');
 },
 async setup(){
  await captureNationalSelection();
  await captureCustomReview();await click('battle-map-editor');await shot('map-editor','地图分类地形绘制与工具');await page.locator('[data-map-editor-field="name"]').fill('流程演示地图');await page.locator('[data-ground="forest"]').click();await page.locator('[data-map-cell="6:3"]').click();await page.locator('[data-map-editor-action="save"]').click();await page.waitForFunction(()=>document.querySelector('[data-map-save-status]')?.textContent==='已保存');await shot('map-library','已保存地图与导入导出');await page.locator('[data-map-editor-action="preview"]').click();await shot('map-preview','真实战场地图预览');
 },
 async civic(){
  const s=await load();await shot('map','天下地图与进行按钮');await city();await shot('city-menu','城市一级命令');
  await click('city-domestic');await shot('domestic','城市委任的六个方向与岗位');await a('domestic-direction-open').first().click();await shot('direction','方向岗位与当前负责人');await a('campaign-pick').filter({visible:true}).first().click();await shot('appointment','按能力与特性选择内政负责人');
  const choice=page.locator('[data-personnel-choice]:not(:disabled)').first();await choice.check();await shot('appointment-selected','选择后直接确认任命');await click('campaign-pick-confirm');await dismiss();
  await load();await command('governor');await page.locator('[data-personnel-choice]:not(:disabled)').first().check();await shot('governor','太守人选与确认');await click('campaign-command-cancel');
  await info('city','xuchang');await page.locator('[data-action="campaign-info-page"][data-page="收支预算"]').click();await shot('budget','城市钱粮预算');
  const original=await save(),gold=page.locator('[data-city-budget-key="goldReserve"]');await gold.fill('900');await gold.press('Tab');assert.deepEqual(await save(),original);await shot('budget-draft','保留金粮修改后显示未保存','[data-action="city-budget-save"]');
  const grain=page.locator('[data-city-budget-key="grainReserve"]');await grain.fill('1.5');await click('city-budget-save');assert.deepEqual(await save(),original);await grain.fill(String(original.cities.find(c=>c.id==='xuchang').budget.grainReserve));await click('city-budget-save');assert.equal((await save()).cities.find(c=>c.id==='xuchang').budget.goldReserve,900);await shot('budget-saved','点击保存预算后统一生效','[data-action="city-budget-save"]');
  await load();await click('faction-domestic');await shot('affairs','全势力优先级与补齐委任');await groups.personnel();
  await load();await page.locator('.faction-navigation [data-action="map-quick-open"][data-kind="city"]').click();await shot('city-directory','自辖城市与空闲人员');await load();await click('journal');await shot('journal','按类别查阅日志');
 },
 async assignment(){
  const s=newCampaign(7);for(const o of treasureOfficerRows(s))if(o.unit.treasureId==='brightArmor')delete o.unit.treasureId;Object.assign(treasureRecord(s,'brightArmor'),{state:'treasury',cityId:null,factionId:'cao',holderId:null});
  await load(s,'宝物授予表格选择');await click('treasure-open');await shot('treasures','势力国库与已授予宝物');await page.locator('[data-action="treasure-select"][data-id="brightArmor"]').click();await shot('treasure-recipients','宝物接收武将表');
  const receiver=s.cities.find(c=>c.id==='chenliu').units[0].id;await page.locator('[data-assignment-choice="'+receiver+'"]').check();await shot('treasure-grant','立即授予并装备');await click('treasure-confirm');await shot('treasure-equipped','已装备宝物与收回国库入口');
 },
 async logistics(){
  const s=await load();await click('scout-open');await shot('scout-source','侦察先确定派出城市');await page.locator('#scout-city').click();await shot('scout-cities','侦察派出城市表');await page.locator('[data-assignment-choice="town-8"]').check();await click('assignment-picker-confirm');await page.locator('#scout-officer').click();await shot('scout-officers','侦察执行人表');await page.locator('[data-assignment-choice="'+scoutCandidates(s,'town-8')[0].unit.id+'"]').check();await click('assignment-picker-confirm');await chooseAssignment(page,'#scout-target','town-5');await shot('scout-route','侦察终点路线及视野期限');await page.setViewportSize({width:844,height:390});await shot('scout-landscape','手机横屏侦察与固定派遣按钮');await page.setViewportSize({width:1440,height:900});await click('scout-dispatch');await shot('scout-running','侦察任务与停止入口');
  const transport=newCampaign(203,'guandu-200'),carrier=availableCarrier(transport);
  await load(transport);await command('transfer',carrier.location);await page.locator('[data-personnel-choice="'+carrier.unit.id+'"]').check();await shot('transfer-person','调任选择来源城执行人');await click('campaign-command-next');await chooseCommandTarget(page,'chenliu');await shot('transfer-empty','人员调任终点与物资');await page.locator('[data-transfer-cargo="grain"]').fill('47');await page.locator('[data-transfer-cargo="gold"]').fill('23');await shot('transport','运输物资与真实预计抵达');await page.locator('.transport-options summary').click();await shot('transport-options','接力运输选项');await chooseMapTarget(page,'[data-action="map-target-open"][data-kind="relay"]',carrier.location==='xuchang'?'luoyang':'xuchang');await shot('transport-relay','地图选择接力城后的预览');await click('campaign-command-next');await shot('transport-review','运输核阅与最终下令');await page.setViewportSize({width:844,height:390});await click('campaign-command-back');await shot('transport-landscape','横屏运输参数与常驻摘要');
 },
 async waitingPeople(){
  const {requestFactionOrder}=await import('../strategic-orders.mjs');
  const s=newCampaign(203,'guandu-200'),ids=['cao','dun'];
  setDomesticAutoApprove(s,true);
  assert.equal(assignDomestic(s,'xuchang','commerce','cao'),null);
  assert.equal(assignDomestic(s,'xuchang','technology','dun'),null);
  beginDomesticTurn(s);
  assert.ok(requestFactionOrder(s,'cao',{kind:'expedition',cityId:'xuchang',officerIds:ids,
   leader:'cao',advisor:'dun',target:'chenliu',policy:'auto'},'after').queued);
  await load(validateCampaign(s),'官渡许昌同一条军令等待两名武将办完事务');
  const before=await save();
  await click('journal');await page.locator('[data-action="journal-tab"][data-tab="orders"]').click();
  const faces=page.locator('.pending-orders .decision-item'),tip=page.locator('.decision-preview:visible');
  assert.equal(await faces.count(),2);
  await faces.first().hover();
  assert.match(await tip.innerText(),/曹操.*扩建市场.*剩余\s*30 天/s);
  await faces.last().hover();
  assert.match(await tip.innerText(),/夏侯惇.*农垦法.*剩余\s*10 天/s);
  await shot('waiting-people','指向任一头像查看这名武将正在办理的事务',null,{keepPointer:true});
  await page.mouse.move(1,1);
  assert.equal(await tip.count(),0);
  await faces.first().focus();
  await page.keyboard.press('Tab');
  assert.match(await page.locator(':focus').getAttribute('aria-label'),/中止曹操的扩建市场/);
  await page.keyboard.press('Tab');
  assert.match(await tip.innerText(),/夏侯惇.*农垦法/s);
  await page.keyboard.press('Enter');
  assert.match(await page.locator('dialog.list-detail[open]').innerText(),/夏侯惇.*农垦法/s);
  await page.keyboard.press('Escape');
  await page.locator('dialog.list-detail').waitFor({state:'hidden'});
  for(const [width,height] of [[844,390],[390,844]]){
   await page.setViewportSize({width,height});
   await faces.first().tap();
   const dialog=page.locator('dialog.list-detail[open]');
   assert.match(await dialog.innerText(),/曹操.*扩建市场/s);
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight+1));
   await dialog.getByRole('button',{name:'返回'}).tap();
   assert.deepEqual(await save(),before);
   assert.ok(await page.locator('.pending-orders').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  const stop=page.locator('.pending-orders .order-stop');
  assert.equal(await stop.count(),2);
  await stop.first().tap();
  const partial=await save(),order=partial.campaign.domestic.orders[0];
  assert.deepEqual(order.officerIds,ids);
  assert.deepEqual(order.waits.map(w=>w.officerId),['dun']);
  assert.equal(partial.campaign.domestic.workHistory.cao[0].status,'interrupted');
  await page.reload();await page.locator('.world-turn').waitFor();await dismiss();
  await click('journal');await page.locator('[data-action="journal-tab"][data-tab="orders"]').click();
  assert.equal(await faces.count(),1);
  assert.equal(await stop.getAttribute('data-officer'),'dun');
  await page.locator('[data-action="campaign-order-now"]').tap();
  const done=await save();
  assert.equal(done.campaign.domestic.orders.length,0);
  assert.equal(done.campaign.domestic.workHistory.dun[0].status,'interrupted');
  assert.ok(done.armies.some(a=>a.target==='chenliu'&&ids.every(id=>a.units.some(u=>u.id===id))));
 },
 async timing(){
  const busy=busyFixture();await load(busy.s,'有实际在办工程的演示存档');await city();await click('city-domestic');await page.locator('[data-action="domestic-direction-open"][data-direction="commerce"]').click();await a('campaign-pick').filter({visible:true}).first().click();await page.locator(`[data-personnel-choice="${busy.id}"]`).check();await click('campaign-pick-confirm');await shot('timing','冲突事务的立即或完成后执行');await page.locator('[data-action="campaign-order-choice"][data-choice="after"]').click();
  await page.reload();await page.locator('.world-turn').waitFor();
  await click('journal');await page.locator('[data-action="journal-tab"][data-tab="orders"]').click();
  const face=page.locator('.pending-orders [data-art-portrait="'+busy.id+'"]');
  await face.hover();
  await page.locator('.decision-preview:visible').filter({hasText:'工坊'}).waitFor();
  await shot('waiting','移到等待武将头像上核对事务、状态和剩余天数',null,{keepPointer:true});
 },
 async garrisonReview(){
  await load();await command('draft');
  const edit=async(id,men)=>{const field=page.locator('[data-command-troops="'+id+'"]');await field.fill(String(men));await field.press('Tab');await click('campaign-command-next');};
  await edit('cao',5500);
  assert.match(await page.locator('.command-decree').innerText(),/曹操\s+2,000 → 5,500 人/);
  assert.match(await page.locator('.command-decree').innerText(),/2 队 · 7,000 人/);
  await shot('troop-review','许昌给曹操补入三千五百人，全城两队七千人');
  await click('campaign-pick-confirm');await dismiss();await command('draft');await edit('dun',5500);
  assert.match(await page.locator('.command-decree').innerText(),/2 队 · 11,000 人/);
  await click('campaign-pick-confirm');
  const cityAfter=(await save()).cities.find(c=>c.id==='xuchang');
  assert.equal(cityAfter.manpower,10500);assert.equal(cityAfter.units.reduce((n,u)=>n+u.troops,0),11000);
  await groups.disband();
  const defense=siegeMobilizationFixture({allAI:false,zeroPrepared:true});advanceCampaignStep(defense.s);
  await load(defense.s,'许昌接敌后临时整补一队守军');await page.setViewportSize({width:1440,height:900});
  await click('campaign-prepare');await click('campaign-defense-prepare');
  const guard=defense.c.units[0].id;
  await page.locator('[data-action="campaign-unit-edit"][data-id="'+guard+'"]').click();
  const field=page.locator('[data-command-troops="'+guard+'"]');await field.fill('1000');await field.press('Enter');
  await shot('defense-edit','临时守城的兵种、舰船适性和兵力编制');
  await click('campaign-command-next');await click('campaign-command-next');
  assert.match(await page.locator('.command-decree').innerText(),/1 队 · 1,000 人/);
  await shot('defense-roster-review','临时编制核对：本场守军一队一千人');
  const s=newCampaign(33,'guandu-200');fieldFromCity(s,'xuchang');
  await load(s,'官渡许昌驻军使用本城兵源整补');await military('recruit');
  const candidates=page.locator('[data-military-unit]:enabled');await candidates.nth(0).check();await candidates.nth(1).check();
  await shot('army-recruit','选队时核对可用预备兵、编制缺额和本次补员');
  await click('military-next');await shot('army-recruit-review','核对逐队补员人数与实际用金');
 },
 async supplyRecovery(){
  const s=newCampaign(203,'guandu-200'),home=s.cities.find(c=>c.id==='xuchang');
  home.hunger=4.58;
  const sample='许昌补粮后的机制示例，预置尚未恢复的缺粮程度';
  await load(s,sample);
  await info('city',home.id);
  await page.locator('[data-action="campaign-info-page"][data-page="收支预算"]').click();
  const warning=page.locator('.city-budget [role="alert"]').filter({hasText:'缺粮'});
  assert.match(await warning.innerText(),/已满 4 天/);
  await warning.scrollIntoViewIfNeeded();await shot('budget-recovery','本旬预算够用，守军仍在恢复');
  await load(s,sample);await command('expedition');
  await page.locator('[data-command-army-unit="dun"]').check();
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'chenliu');await click('campaign-command-next');
  assert.match(await page.locator('.command-decree [role="alert"]').innerText(),/减员/);
  await shot('expedition-shortage','即使能带足粮，出征时仍会继承驻地的缺粮程度');
  home.hunger=.209;
  assert.equal(launchExpedition(s,{cityId:home.id,officerIds:['dun'],leader:'dun',advisor:'dun',target:'chenliu',policy:'auto'}),null);
  const army=s.armies.find(a=>a.leader==='dun');assert.equal(army.hunger,.209);
  army.travel={from:army.location,to:army.route[0],road:'main',progress:roadDistance(s,army.location,army.route[0])/3};
  recordOfficerActivities(s);updateVision(s);
  await load(s,'行军时口粮没吃足一天的机制示例，预置少量缺粮');
  await city(army.location);await closeMapCard();
  await page.locator(`[data-campaign-army="${army.id}"]`).press('Enter');await click('map-object-manage');
  const panel=page.locator('.strategy-panel .supply-status');
  assert.match(await panel.innerText(),/不足 1 天.*10%/);
  await panel.scrollIntoViewIfNeeded();await shot('army-shortage','军团缺粮不足一天，攻击和三类威力已降低一成');
 },
 async guardReview(){
  await load();await command('expedition');await click('campaign-unit-list');
  for(const [id,troops] of [['cao',1000],['dun',2500]]){
   const input=page.locator(`[data-command-troops="${id}"]`);
   await input.fill(String(troops));await input.press('Enter');
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  }
  await click('campaign-command-next');await page.locator('[data-command-army-unit="dun"]').check();
  await click('campaign-command-next');await click('campaign-command-next');
  await chooseCommandTarget(page,'chenliu');await click('campaign-command-next');
  const changes=page.locator('.command-decree details').filter({hasText:'留守调整'});
  await changes.locator('summary').click();assert.match(await changes.innerText(),/曹操/);
  await shot('expedition-guards','只派夏侯惇出征，展开留守调整核对曹操的兵力');
  const info=page.locator('.command-decree details').filter({hasText:'部队与属性'});
  await info.locator('summary').first().click();
  await info.locator('[data-action="combat-page"][data-page="tactics"]').click();
  const abilities=info.locator('.combat-page[aria-label="战法"] table');
  assert.ok(await abilities.isVisible());await abilities.scrollIntoViewIfNeeded();
  await shot('expedition-details','展开部队与属性，切到战法核对出征将领的招式');
 },
 async formation(){
  await load();await command('draft');await shot('troop-list','城内部队管理与新增解散');await click('campaign-unit-new');await click('campaign-unit-choose');await shot('troop-officer','单队编制内选择主将');await page.setViewportSize({width:844,height:390});await shot('troop-officer-landscape','横屏比较主将能力适性任职与事务');await page.setViewportSize({width:1440,height:900});await page.locator('[data-personnel-choice]:not(:disabled)').first().click();await shot('troop-edit','兵种兵力与装备配置');await click('campaign-command-next');await shot('troop-configured','单队确认后返回部队列表');await click('campaign-command-next');await shot('troop-review','城内编制最终核阅');
  await load();await command('expedition');await page.locator('[data-command-army-unit]:not(:disabled)').first().check();await page.locator('[data-command-army-unit]:not(:disabled)').nth(1).check();await shot('expedition-select','出征选队与已选移除');await page.setViewportSize({width:844,height:390});await shot('expedition-landscape','横屏选队与对照');await page.setViewportSize({width:1440,height:900});await click('campaign-command-next');await shot('expedition-roles','军团长与军师任命');await click('campaign-command-next');await chooseCommandTarget(page,'chenliu');await shot('expedition-route','出征目标与路线预览');await click('campaign-command-next');await shot('expedition-review','出征最终费用与路线核阅');
 },
};

try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});browser=await chromium.launch({channel:'msedge',headless:true});
 assert.equal((await (await fetch(origin+'/local-art/manifest.json')).json()).id,'builtin','Playtest overlays must be off for screenshots');
 assert.equal((await (await fetch(origin+'/assets/manifest.json')).json()).id,'original-sango','Missing public art catalog');
 assert.ok(groups[group],'Unknown capture group '+group);await groups[group]();assert.deepEqual(errors,[]);console.log('PASS capture group '+group);
}catch(error){if(errors.length)console.error('Browser errors:',errors);if(page&&!page.isClosed()){await page.screenshot({path:`outputs/action-guide/${group}-failure.png`});await writeFile(`outputs/action-guide/${group}-failure.txt`,(await page.locator('body').innerText()).slice(0,16000));}throw error;}
finally{await context?.close();await browser?.close();server.kill();}
