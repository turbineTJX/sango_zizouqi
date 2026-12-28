// Keep all troops, placements, military orders and seeds fixed. Only the
// choice of officer and the timing of 点将 change between branches.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {s11Lineups} from '../data/design/s11-lineups.mjs';
import {withOfficerLibrary,emptyRelations} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {prepareLineup} from './player-lineups.mjs';
import {playOrder} from './audit-player-lineups.mjs';
import {captureScenarioDeployment} from '../scenario-deployment.mjs';
import {recordScenarioFrame} from '../campaign-recording.mjs';
import {validateSave,lockDeployment,stepBattle,leadOptions,issueLead} from '../engine.mjs';

const source=nationalScenario(BUILTIN_SCENARIOS.find(s=>s.name==='血色衣冠').id).customDocument.officerLibrary;
const plans=s11Lineups(source.officers),out=process.argv[2]||'.local/field-leads',seed=Number(process.argv[3]??88103);
const samples=[['tao',5],['lu',9],['family',10],['fire',7],['halberds',13],['caoRide',8],['sima-veteran',14]];
const notes=['三国君临 · 点将试战','先另存原进度。游戏设置中导入一个 JSON，进入战场点「点将」，选将后确认。取消保持暂停。','每场最多两次，间隔 15 回合。每人只能领战一次，不消耗军略。重新导入同一份存档可以试另一条路。','下列可用人选按导出时的战局计算。继续战斗会改变位置、伤兵和可选目标。'];
mkdirSync(out,{recursive:true});
const available=b=>leadOptions(b).filter(p=>!p.reason);
for(const [i,[key,tick]] of samples.entries()){
 const p=plans.find(p=>p.key===key);
 const officers=source.officers.filter(o=>p.roster.some(u=>u.id===o.id)).map(o=>({...o,relations:emptyRelations()}));
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const s=prepareLineup(p,seed).player,b=s.battle;
  assert.equal(lockDeployment(b),null);
  s.testScenario.openingDeployment=captureScenarioDeployment(b);
  recordScenarioFrame(s);
  const advance=state=>{stepBattle(state.battle,{aiSides:[1]});playOrder(state.battle,p);recordScenarioFrame(state);};
  while(!b.result&&b.tick<tick)advance(s);
  validateSave(structuredClone(s));
  const file=String(i+1).padStart(2,'0')+' '+p.name+' 第'+tick+'回合.json';
  const options=available(b);
  writeFileSync(join(out,file),JSON.stringify(s));
  notes.push(file+'　'+options.map(o=>o.actor.name+'·'+o.d.name).join('、'));
  const branches=process.argv.includes('--saves-only')?[]:[null,...options];
  for(const branch of branches){
   const state=structuredClone(s),a=state.battle;
   if(branch){
    assert.equal(issueLead(a,branch.actor.id),null);
    recordScenarioFrame(state);
    validateSave(structuredClone(state));
   }
   while(!a.result)advance(state);
   validateSave(structuredClone(state));
   const remaining=a.sides.map(side=>side.units.filter(u=>!u.isDecoy).reduce((n,u)=>n+u.hp,0));
   console.log(key,tick,branch?.actor.name||'不点将',a.result.winner,a.tick,...remaining);
  }
 });
}
notes.splice(3,0,
 '先试 01 岳家突阵。点杨再兴让他自己抢攻，点岳飞看四队加盾，或等颜良蓄势后点孙膑打断。',
 '再试 04 岑彭再奏。对比岑彭放火、李隆基给最多四队补战意、范增夺走敌军战意。继续战斗前可先看每张卡最下方的实效。',
 '06 漠北绕阵可比较霍去病和灌婴。没有相邻友军的骑兵能从霍去病处额外得到短时护盾。',
 '导入后由你决定后续军略的时机、落点和第二次点将。重复试验时尽量保持这些选择一致。');
writeFileSync(join(out,'说明.txt'),notes.join('\r\n'));
