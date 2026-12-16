// node scripts/audit-battle-rush.mjs [--validation] [--json]
// Replay each locked opening with identical armies, deployments and RNG.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {historicalBattleDraft,HISTORICAL_BATTLES} from '../historical-battle-library.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave,TACTICS_BOOK,unitTactics} from '../engine.mjs';
import {isRear} from '../unit-stats.mjs';
import {BATTLE_MAPS} from '../data/design/battle-maps.mjs';
import {newCampaign,beginExecution,advanceCampaignStep,advanceCampaignDay,launchExpedition,activeBattles,chooseEncounter,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {setDomesticAutoApprove} from '../domestic.mjs';
import {fieldFromCity,approachFieldContact} from '../tests/helpers/field-campaign.mjs';

const parameters=()=>({threshold:TACTICS_BOOK.rush.threshold,scale:TACTICS_BOOK.cleave.scale});
const current=parameters(),base={threshold:0,scale:.95};
const validation=isMainThread?process.argv.includes('--validation'):workerData.validation;
const arms=validation?{base,current}:{base,timing:{...base,threshold:current.threshold},current};
const cases=[];
if(validation) {
  for(const mapId of ['plain-crossroads','forest-ravine','hill-plateau','marsh-dykes'])
    for(const seed of [811231,834761]) for(const side of [0,1])
      for(const group of ['equal','weighted']) for(const stronger of [false,true])
        for(const alternate of [false,true])cases.push({group,seed,side,mapId,stronger,alternate});
} else {
  cases.push(...HISTORICAL_BATTLES.map(({id})=>({group:'history',id})));
  for(const seed of [361713,389239,403237]) for(const side of [0,1]) for(const group of ['equal','weighted'])
    cases.push({group,seed,side});
  for(const seed of [521207,521213,521219]) cases.push({group:'campaign',seed});
  cases.push({group:'march',seed:521207});
}

function fieldDraft({group,seed,side,mapId='plain-open',stronger=false,alternate=false}) {
  // Also test a different cavalry leader and a second mounted opponent.
  const a=[[alternate?513:661,'cavalry'],[547,'halberd'],[610,'spear'],[295,'halberd'],[343,'archer'],[34,'archer']];
  const b=[[416,'cavalry'],[424,'halberd'],[456,'spear'],alternate?[415,'cavalry']:[347,'spear'],[117,'archer'],[269,'archer']];
  const team=(spec,factor)=>spec.map(([id,type],i)=>({id:'person-'+id,type,level:10,retreatAt:null,
    troops:(group==='equal'?3000:i===0?5000:2600)*factor}));
  const teams=[team(a,1),team(b,stronger?1.2:1)];
  return {...defaultCustomBattle(),seed,limit:480,mapId,terrain:BATTLE_MAPS[mapId].terrain,shieldPercent:0,
    events:[],ownTroopBudget:side&&stronger?21600:18000,ownTeam:teams[side],enemyTeam:teams[1-side]};
}

function marchOpening(seed) {
  const state=newCampaign(seed,'guandu-200');
  setDomesticAutoApprove(state,true);
  // Both expedition orders use city troops and pay actual supply. No teleport.
  for(const [cityId,target] of [['wan','town-29'],['town-29','wan']]) {
    const city=state.cities.find(c=>c.id===cityId),officerIds=city.units.map(u=>u.id);
    const order={kind:'expedition',cityId,target,officerIds,leader:officerIds[cityId==='wan'?2:0],
      advisor:officerIds[cityId==='wan'?0:1],policy:'auto'};
    assert.equal(launchExpedition(state,order,{faction:city.owner}),null);
  }
  const columns=state.armies.map(a=>a.id);
  assert.equal(columns.length,2);
  for(let i=0;i<60;i++) {
    if(state.campaign.phase==='planning') assert.equal(beginExecution(state),null);
    advanceCampaignDay(state);
    for(const r of activeBattles(state).filter(r=>r.awaiting)) {
      assert.equal(chooseEncounter(state,r.id,false),null);
      if(columns.every(id=>r.armyIds.includes(id))) {
        validateCampaign(JSON.parse(serializeCampaign(state)));
        return r.battle;
      }
    }
  }
  assert.fail('宛、新野双方未在行军观察期内接敌');
}

function opening(spec) {
  if(spec.group==='march')return marchOpening(spec.seed);
  if(spec.group==='campaign') {
    // Real city detachments, positioned for a road encounter. Isolate the
    // resulting battle from subsequent strategic days and reinforcements.
    const state=newCampaign(spec.seed,'guandu-200');
    const a=fieldFromCity(state,'chenliu',{target:'ye'}), b=fieldFromCity(state,'ye',{target:'xuchang'});
    assert.equal(beginExecution(state),null);
    a.location='baima';
    a.route=['ye'];
    approachFieldContact(state,a,b);
    assert.ok(advanceCampaignStep(state).encounter);
    const record=state.campaign.battles.find(r=>r.armyIds.includes(a.id)&&r.armyIds.includes(b.id));
    assert.equal(chooseEncounter(state,record.id,false),null);
    validateCampaign(JSON.parse(serializeCampaign(state)));
    return record.battle;
  }
  const draft=spec.group==='history'?historicalBattleDraft(spec.id):fieldDraft(spec);
  const state=generateBattle(draft);
  planBattleCouncilsAI(state.battle,[0,1]);
  assert.equal(lockDeployment(state.battle),null);
  if(spec.group!=='history') {
    for(const [i,team] of [draft.ownTeam,draft.enemyTeam].entries()) {
      const units=state.battle.sides[i].units;
      assert.equal(units.length,team.length);
      for(const {id,type,troops} of team) {
        const unit=units.find(u=>u.id===id);
        assert.equal(unit.type,type);
        assert.equal(unit.initial,troops);
      }
    }
  }
  validateSave(state);
  return state.battle;
}

const totals=()=>({riders:0,casts:0,interrupted:0,missed:0,shieldOnly:0,hits:0,rearHits:0,other:0,damage:0,
  sweeps:0,sweepHits:0,sweepDamage:0,sweepHealing:0});
const digest=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
function fight(b) {
  const units=b.sides.flatMap(s=>s.units), stats=totals(),byId=new Map(units.map(u=>[u.id,u]));
  const riders=new Map();
  while(!b.result) {
    const tick=b.tick;
    // advanceMovementAim increments the index in place, then clears the
    // unit's aim. A miss at the end of its path differs from an interruption.
    const paths=new Map();
    for(const u of units) {
      const aim=u.movementAim;
      if(aim?.skillId==='rush') {
        const next=aim.path[aim.index];
        // Snapshot only. A blocker may move before the rider acts this step.
        const occupant=units.find(v=>v.status==='active'&&v.x===next.x&&v.y===next.y);
        paths.set(u.id,{aim,occupant:occupant?.id});
      }
      if(u.status==='active'&&!riders.has(u.id)&&unitTactics(u).some(s=>s.id==='rush'))
        riders.set(u.id,{id:u.id,side:u.side,name:u.name,troops:u.initial,entered:tick});
    }
    stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
    assert.ok(b.tick>tick||b.result);
    for(const e of b.effects) {
      const rider=riders.get(e.from);
      if(rider&&!e.skill&&!e.ongoing&&e.phase==='impact'&&e.damageKind)rider.firstAttack??=b.tick;
      if(e.skill&&e.phase==='impact'&&e.label===TACTICS_BOOK.cleave.name) {
        if(e.damage>0){stats.sweepHits++;stats.sweepDamage+=e.damage;}
        stats.sweepHealing+=e.healing||0;
      }
      if(rider&&e.skill&&e.label===TACTICS_BOOK.rush.name&&e.phase==='cast'){
        const aim=byId.get(e.from).movementAim;
        Object.assign(rider,{cast:b.tick,target:e.to,intent:e.intentPayment.before,path:aim?.path});
      }
      // Effect records carry the book name, not the ID. Ignore the successful
      // rider's own follow-up signal and use ID-based cast counts below.
      if(!e.skill||e.label!==TACTICS_BOOK.rush.name||e.phase!=='impact'||e.from===e.to) continue;
      if(rider)Object.assign(rider,{impact:b.tick,outcome:e.text,damage:e.damage,absorbed:e.shieldAbsorbed||0});
      if(e.missed) {
        const {aim,occupant}=paths.get(e.from)||{};
        if(rider&&occupant)rider.nextCellOccupantBeforeStep=occupant;
        if(aim && aim.index===aim.path.length) stats.missed++;
        else stats.interrupted++;
      } else if(e.damage>0) {
        stats.hits++;
        if(isRear(byId.get(e.to)))stats.rearHits++;
        stats.damage+=e.damage;
      } else if(e.shieldAbsorbed>0) stats.shieldOnly++;
    }
  }
  stats.riders=riders.size;
  stats.sweeps=units.reduce((n,u)=>n+(u.tacticCasts.cleave||0),0);
  stats.casts=units.reduce((n,u)=>n+(u.tacticCasts.rush||0),0);
  stats.other=stats.casts-stats.interrupted-stats.missed-stats.shieldOnly-stats.hits;
  assert.ok(stats.other>=0);
  const remaining=b.sides.map(s=>s.units.reduce((n,u)=>n+(
    u.arrivalConfirmed!==false && ['active','reserve'].includes(u.status)?u.hp:0),0));
  return {...stats,ticks:b.tick,...b.result,remaining,charges:[...riders.values()]};
}

function configure({threshold,scale}) {
  TACTICS_BOOK.rush.threshold=threshold;
  TACTICS_BOOK.cleave.scale=scale;
}
function compare(spec) {
  assert.ok(!isMainThread);
  const original=parameters();
  try {
    assert.deepEqual(original,current);
    const initial=opening(spec), hash=digest(initial), results={};
    assert.ok(initial.deploymentLocked);
    for(const [id,arm] of Object.entries(arms)) {
      configure(arm);
      const copy=structuredClone(initial);
      assert.equal(digest(copy),hash);
      results[id]=fight(copy);
    }
    return {...spec,map:initial.mapId,opening:hash,results};
  } finally {
    configure(original);
  }
}

function summarize(rows) {
  const summary=[];
  for(const [group,list] of Object.entries(Object.groupBy(rows,r=>r.group))) for(const arm of Object.keys(arms)) {
    const row={group,arm,battles:list.length,...totals(),winnerChanges:0};
    for(const {results} of list) {
      for(const k of Object.keys(totals())) row[k]+=results[arm][k];
      if(results[arm].winner!==results.base.winner) row.winnerChanges++;
    }
    summary.push(row);
  }
  return summary;
}

if(!isMainThread) parentPort.postMessage(workerData.batch.map(compare));
else {
  const jobs=6;
  const batches=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{validation,batch:cases.filter((_,j)=>j%jobs===i)}});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(new Error('audit worker exited '+code));});
  })));
  const rows=cases.map((_,i)=>batches[i%jobs][Math.floor(i/jobs)]);
  for(const row of rows)assert.deepEqual(Object.keys(row.results),Object.keys(arms));
  const summary=summarize(rows);
  if(process.argv.includes('--json')) console.log(JSON.stringify({rules:RULES_VERSION,arms,summary,rows}));
  else console.table(summary);
}
