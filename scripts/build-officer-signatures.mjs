// Offline companion to the design document. Nothing in the game imports this file.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {tacticMotion} from '../battle-tactic-motion.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {makeOfficer} from '../engine.mjs';
import {unitTactics} from '../tactics.mjs';
import {OFFICER_CATALOG,withOfficerLibrary} from '../officer-catalog.mjs';
import {NATIONAL_SCENARIOS,nationalPersonnel,nationalRoster,nationalWorld,hanOfficerLibrary} from '../national-scenarios.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {TACTIC_DESIGNS} from '../data/design/tactics.mjs';
import {STRATAGEM_DESIGNS} from '../data/design/stratagems.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {OFFICER_ASSIGNMENTS,SHIP_TACTICS} from '../data/design/assignments.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {skills,people as featured,groupNames as featuredGroups,forms,slots,rules,sources,commands,activeSlots,slotNames,treeFor} from './officer-signatures.mjs';
import {officerTrees,branchOrder} from './officer-trees.mjs';
import {officerStratagems} from '../stratagems.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
import {RULES_VERSION} from '../combat-rules.mjs';

const file = name => new URL(name,import.meta.url);
const read = name => readFileSync(file(name),'utf8').replaceAll('\r','');
const output = '../docs/兵种六战法与名将特性.html';
const types = {spear:'枪兵',halberd:'戟兵',cavalry:'骑兵',archer:'弓兵'};
const scenarios = NATIONAL_SCENARIOS.map(({id,name,year}) => {
  const {cities} = nationalWorld(id);
  const current = new Set(nationalRoster(id,cities).map(u=>u.id));
  const status = new Map(nationalPersonnel(id,cities).map(o => [o.id,
    current.has(o.id) ? '在仕' : o.state==='free' && o.freeDate?.year<=year ? '在野' :
      ['serving','free'].includes(o.state) ? '待登场' : '不登场']));
  return {name,status};
});
// The unused dispel in the effect library also bears the name 破阵. It is
// unrelated to the cavalry upgrade, which retains 冲阵 as its base key.
const catalogNames = new Set([STRATAGEM_DESIGNS,BOND_DESIGNS,TRAIT_DESIGNS]
  .flatMap(book=>Object.values(book).map(d=>d.name)));
for(const [id,tactic] of Object.entries(TACTIC_DESIGNS)) if(id!=='breakFormation') catalogNames.add(tactic.name);
for(const s of skills) {
  assert(!catalogNames.has(s.trait) && !catalogNames.has(s.advanced),s.advanced+' 重名');
  if(s.advanced==='破阵') assert.equal(s.skill,'冲阵');
  for(const label of [s.skill,s.advanced]) {
    const motion=tacticMotion({skill:true,label});
    assert(motion && motion.base===s.skill && motion.advanced===s.advanced,'动画与战法不符 '+label);
  }
}
for(const p of featured.filter(p=>p.signature)){
 const motion=tacticMotion({skill:true,label:p.advanced});
 assert(motion?.base===p.skill&&motion.advanced===p.advanced,p.name+' 专属进阶与基础战法不符');
}
const formsByName=new Map(forms.map(f=>[f.name,f]));
assert.deepEqual([...formsByName.keys()].sort(),Object.values(TROOP_DESIGNS).map(o=>o.name).sort());
for(const [id,troop] of Object.entries(TROOP_DESIGNS)) {
  const form=formsByName.get(troop.name);
  form.id=id;
  form.family=troop.family;
  if(troop.equipmentSlot==='ship')form.innate=TACTIC_DESIGNS[SHIP_TACTICS[id]].name;
}
const changes=new Map(commands.flatMap(c=>c.changes.map(n=>[n,c.name])));
assert.equal(changes.size,24);
for(const name of changes.keys())assert(featured.some(p=>p.name===name),name);
const people=[],groupNames=[...featuredGroups,'其他武将','汉末补录','其他人物','古代武将'];
const distinctions={
  'person-429':'袁熙部将','person-430':'蜀将文进','person-514':'吴将','person-515':'蜀将德信',
  'person-612':'李严之子','person-613':'魏臣安国','person-614':'袁术部将',
  'person-423':'吴将仲嗣','custom-53414e474f2026121300000000000008':'张范之弟',
};
assert.deepEqual(new Set(forms.map(f=>f.branch)),new Set(branchOrder));
const layouts=new Set();
let combinations=0;
withOfficerLibrary(hanOfficerLibrary(),()=>{
  const catalog=new Map(OFFICER_CATALOG.map(o=>[o.id,o]));
  const special=new Map(featured.map(p=>{
    const matches=OFFICER_CATALOG.filter(o=>o.name===p.name);
    assert.equal(matches.length,1,p.name);
    return [matches[0].id,p];
  }));
  for(const id of Object.keys(officerTrees)){
    const p=treeFor(id),o=catalog.get(id),entry=special.get(id),name=p.name;
    assert(o&&name===o.name,'人物编号不符 '+id+' '+name);
    const unit=makeOfficer(id,1000,0,1,521200,o.type),equipped=unitTactics(unit);
    p.existing=equipped.find(t=>t.special)?.name||'';
    p.current=equipped.filter(t=>!t.special).map(t=>t.name).join('、');
    p.defaultForm=types[o.type];
    p.gradeByForm=Object.fromEntries(forms.map(f=>[f.name,'CBAS'[troopAptitude(unit,f.id)]]));
    p.opening=scenarios.map(s=>s.status.get(o.id));
    assert(p.opening.every(Boolean),name);
    p.unavailable=p.opening.every(s=>s==='不登场');
    p.currentCommand=officerStratagems(id).map(k=>STRATAGEM_DESIGNS[k].name).join('')||'—';
    if(entry){
      assert.equal(entry.style,p.style,name+' 战场定位');
      assert.equal(entry.grade,p.gradeByForm[entry.pick],name+' 参考适性');
      Object.assign(p,entry);
      assert.equal(p.unavailable,p.group==='方技名士',name);
    }else{
      p.group=o.sourceKind==='custom'?'汉末补录':o.sourceId>=801?'古代武将':p.unavailable?'其他人物':'其他武将';
      p.pick=p.defaultForm;
      p.grade=p.gradeByForm[p.pick];
      p.command=p.currentCommand;
    }
    assert.equal(p.command,changes.get(name)||p.currentCommand,name+' 军略');
    assert(p.command==='—'||commands.some(c=>c.name===p.command),name+' 军略无说明');
    for(const form of forms){
      const open=activeSlots(p,form),display=slotNames(form,p,open);
      assert(open.length>=1&&open.length<=4&&new Set(open).size===open.length&&open.every(i=>i>=0&&i<6),name+' '+form.name);
      const live=unitTactics({...unit,formType:form.id});
      assert.deepEqual(live.map(s=>s.name),open.map(i=>display[i]),name+' '+form.name+' 正式配置不符');
      const target=form.names.indexOf(p.skill);
      const count=display.filter((label,i)=>label!==form.names[i]).length;
      assert.equal(count,Number(open.includes(target)),name);
      if(count)assert.equal(display[target],p.advanced,name);
      if(form.name===p.pick){
        const learned=open.map(i=>display[i]).join('、');
        if(entry){assert.equal(count,1,name+' 建议形态无法进阶');assert.equal(learned,p.learned,name+' 已掌握战法');}
        else p.learned=learned;
      }
      combinations++;
    }
    p.tags=officerTraits(unit).map(key=>TRAIT_DESIGNS[key].name);
    p.aliases=[...(o.aliases||[]),...({田予:['田豫'],朱俊:['朱儁'],马云𫘧:['马云騄']}[name]||[])];
    p.courtesy=o.courtesy||'';p.identity=distinctions[id]||'';
    p.force=o.force;p.intellect=o.intellect;
    layouts.add(JSON.stringify(p.tree));
    people.push(p);
  }
  // Keep future entrants and namesakes, without adding event placeholders.
  for(const scenario of scenarios)for(const [id,status] of scenario.status){
    if(status!=='不登场')assert(Object.hasOwn(officerTrees,id),'缺少剧本武将 '+id);
  }
});
assert.equal(people.filter(p=>p.trait).length,featured.length);
assert.equal(people.filter(p=>p.existing).length,Object.values(OFFICER_ASSIGNMENTS).filter(r=>r.specialTactic).length);
assert.equal(people.filter(p=>p.trait&&p.defaultForm===p.pick).length,156);
assert.equal(people.filter(p=>p.command!==p.currentCommand && p.currentCommand!=='—').length,0);
assert.equal(sources.length,16);
const available=people.filter(p=>!p.unavailable).length;
assert.equal(available,798);
assert.equal(people.length,847);
const data={people,available,branchOrder,skills,forms,slots,commands,scenarios:scenarios.map(s=>s.name),groupNames,rules,sources,version:RULES_VERSION};
const bundle=await build({entryPoints:[fileURLToPath(file('officer-motion-preview.mjs'))],bundle:true,write:false,
  platform:'browser',format:'iife',globalName:'OfficerAnimation',minify:true,legalComments:'inline',target:'es2022'});
const html=read('officer-signatures.template.html').replace('/*CATALOG*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('/*MOTION*/',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('/*THREE_LICENSE*/',()=>read('../vendor/three/LICENSE.txt').trim())
  .replace('/*SLOTS*/',()=>[activeSlots,slotNames].map(fn=>fn.toString().replaceAll('\r','')).join('\n'))
  .replace(/[ \t]+$/gm,'');
if(process.argv.includes('--check')) assert(read(output)===html,'请运行 node scripts/build-officer-signatures.mjs 同步查阅版');
else writeFileSync(file(output),html,'utf8');
console.log('核对武将',people.length,'战法与特性',skills.length,'种战法树',layouts.size,'形态',forms.length,'组合',combinations,'军略',commands.length,'剧本',scenarios.length);
