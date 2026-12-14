// Rebuild the standalone library and playable scenario copies without touching
// the original templates, local browser storage or the art production queue.
import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {REGIONAL_BY_ID} from '../data/design/han-regional.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {regionalOfficerPack} from '../officer-library-data.mjs';
import {withOfficerLibrary} from '../officer-catalog.mjs';
import {NATIONAL_SCENARIOS, NATIONAL_FACTIONS, nationalWorld} from '../national-scenarios.mjs';
import {createScenarioDocument, validateScenarioDocument} from '../scenario-document.mjs';
import {preflightScenario} from '../scenario-preflight.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';

const dir=fileURLToPath(new URL('../expansions/han-regional/',import.meta.url));
const pack=regionalOfficerPack();
const leaders={C:['曹操'],B:['刘备'],Y:['袁绍'],L:['刘表'],Z:['刘焉','刘璋'],W:['孙坚','孙策','孙权'],P:['公孙度','公孙康','公孙恭'],K:['孔融'],F:['吕布']};
const jobs={文:'civil',军:'commander',武:'martial',谋:'strategist',工:'specialist',医:'specialist',术:'specialist',主:'ruler'};
const notes={张承:'河内人，字公先，张范弟。绝非吴国张承（字仲嗣）。',庞娥亲:'又称赵娥，庞淯之母。',步练师:'史籍称步夫人，以常用游戏名辨识。',施绩:'又称朱绩，不借朱然的脸。',陈修:'陈武之子，又作陈脩。',徐干:'亦作徐幹。',姜叙:'亦作姜敘。'};
const json=x=>JSON.stringify(x,null,2)+'\n';
const outputs=new Map();
const queue=Object.entries(REGIONAL_BY_ID).map(([id,r])=>({
 id,name:r.name,courtesy:r.courtesy,sex:r.sex,role:jobs[r.role],focus:r.role,biography:r.biography,
 source:'《三国志》卷'+r.volume+'（含裴注）',note:notes[r.name]
}));
outputs.set('portrait-briefs.json',json({collection:'汉末地方人物一',version:1,officers:queue}));
outputs.set('汉末地方人物-武将包.json',json(pack));
const roster=['姓名,字,编号,统率,武力,智力,政治,魅力,枪,戟,骑,弓,羁绊上限,内政特性,历史剧本最早登场年,末次可选开局年,活动地候选,史料含裴注,三国志14名录序号,生平'];
const placement=['剧本,姓名,字,编号,身份,势力,活动地,登场年'];
const csv=cells=>cells.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',');
for(const [id,r] of Object.entries(REGIONAL_BY_ID)){
 const [bond,n]=Object.entries(r.bonds)[0];
 roster.push(csv([r.name,r.courtesy,id,r.leadership,r.force,r.intellect,r.politics,r.charm,
 ...Object.values(r.aptitudes).map(v=>'CBAS'[v]),BOND_DESIGNS[bond].name+n,r.traits.map(t=>TRAIT_DESIGNS[t].name).join('、'),
 r.from,r.through,r.places.join('、'),'https://zh.wikisource.org/zh-hans/三國志/卷'+String(r.volume).padStart(2,'0'),r.san14,r.biography]));
}
const results=[];
for(const spec of NATIONAL_SCENARIOS){
 const doc=withOfficerLibrary(pack,()=>createScenarioDocument(spec.id));
 const cities=nationalWorld(spec.id).cities;
 const byName=new Map(cities.map(c=>[c.name,c]));
 const original=doc.officers.filter(o=>!REGIONAL_BY_ID[o.id]);
 const here=o=>o.state==='serving'&&o.debutDate.year<=spec.year;
 const before=original.filter(here);
 // Automatic muster otherwise counts the newly arrived civilians when
 // deciding how many *old* officers should start with troops.
 const originalRoster=servingPeople(newCampaign(521200,spec.id));
 for(const o of before){
  const {unit}=originalRoster.get(o.id);
  o.troops=unit.troops;
  o.wounded=unit.wounded;
 }
 const count=new Map(cities.map(c=>[c.id,before.filter(o=>o.cityId===c.id).length]));
 const beforeEmpty=cities.filter(c=>c.owner!=='neutral'&&!count.get(c.id)).length;
 const fictional=spec.kind==='fictional';
 const totals={serving:0,free:0,future:0,dead:0,excluded:0};
 for(const o of doc.officers){
  const r=REGIONAL_BY_ID[o.id];if(!r)continue;
  const towns=r.places.map(p=>byName.get(p));assert.ok(towns.every(Boolean),r.name);
  if(o.state==='free'){
   // Future debuts remain free. No invitation before a character's own time.
   const period=fictional?Infinity:spec.year;
   const allegiance=r.service.filter(([year])=>year<=period).at(-1)?.[1];
   const faction=spec.factions.find(k=>leaders[allegiance]?.includes(NATIONAL_FACTIONS[k].name));
   const choices=towns.filter(c=>c.owner===faction);
   const home=choices.sort((a,b)=>count.get(a.id)-count.get(b.id))[0];
   if(home&&o.debutDate.year<=spec.year){
    o.state='serving';o.cityId=home.id;o.faction=faction;
    // Do not create soldiers or reserves just for joining the roster.
    o.troops=0;o.wounded=0;o.level=1;delete o.freeDate;
    count.set(home.id,count.get(home.id)+1);
   }
  }
  const state=o.debutDate?.year>spec.year?'future':o.state;
  totals[state]++;
  placement.push(csv([spec.name,r.name,r.courtesy,o.id,
   {serving:'在仕',free:'在野',future:'待登场（在野）',dead:'已故',excluded:'超出适用年代'}[state],
   NATIONAL_FACTIONS[o.faction]?.name||'',o.debutDate?cities.find(c=>c.id===o.cityId).name:'',o.debutDate?.year]));
 }
 doc.name=spec.name+'·汉末地方人物';
 doc.id='scenario:han-regional-v1-'+spec.id;
 doc.description='原版人事保留。地方新人物在仕'+totals.serving+'人、在野'+totals.free+'人，后续登场'+totals.future+'人。新增在仕者一级、不预配兵。归属、驻地及登场年份按游戏地图和时代适配。';
 const d=validateScenarioDocument(doc),content=json(d);
 assert.ok(Buffer.byteLength(content)<=2*1024*1024);
 const id=preflightScenario(d);
 withOfficerLibrary(pack,()=>{
  const roster=servingPeople(newCampaign(521200,id));
  assert.equal(roster.size,originalRoster.size+totals.serving);
  for(const [key,{unit}] of roster){
   const prev=originalRoster.get(key)?.unit;
   assert.equal(unit.troops,prev?.troops??0,unit.name);
   assert.equal(unit.wounded,prev?.wounded??0,unit.name);
  }
 });
 outputs.set('剧本/'+d.name+'.json',content);
 const afterEmpty=cities.filter(c=>c.owner!=='neutral'&&!count.get(c.id)).length;
 results.push({name:spec.name,...totals,before:before.length,after:before.length+totals.serving,beforeEmpty,afterEmpty});
}
outputs.set('人物名册.csv','\uFEFF'+roster.join('\r\n')+'\r\n');
outputs.set('七剧本人事.csv','\uFEFF'+placement.join('\r\n')+'\r\n');
await mkdir(join(dir,'剧本'),{recursive:true});
for(const [file,data] of outputs)await writeFile(join(dir,file),data);
console.table(results);
