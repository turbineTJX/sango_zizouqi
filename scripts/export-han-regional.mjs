import {APTITUDE_LABELS} from '../data/design/troops.mjs';
// Export the editable regional library and its assignments in the official Han openings.
import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {REGIONAL_BY_ID} from '../data/design/han-regional.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {regionalOfficerPack} from '../officer-library-data.mjs';
import {NATIONAL_SCENARIOS, NATIONAL_FACTIONS, nationalWorld} from '../national-scenarios.mjs';
import {createScenarioDocument, validateScenarioDocument} from '../scenario-document.mjs';

const dir=fileURLToPath(new URL('../expansions/han-regional/',import.meta.url));
const pack=regionalOfficerPack();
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
const roster=['姓名,字,编号,统率,武力,智力,政治,魅力,枪,戟,骑,弓,舰船,羁绊上限,内政特性,历史剧本最早登场年,末次可选开局年,活动地候选,史料含裴注,三国志14名录序号,生平'];
const placement=['剧本,姓名,字,编号,身份,势力,活动地,登场年'];
const csv=cells=>cells.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',');
for(const [id,r] of Object.entries(REGIONAL_BY_ID)){
 const bonds=Object.entries(r.bonds).map(([bond,n])=>BOND_DESIGNS[bond].name+n);
 roster.push(csv([r.name,r.courtesy,id,r.leadership,r.force,r.intellect,r.politics,r.charm,
 ...Object.values(r.aptitudes).map(v=>APTITUDE_LABELS[v]),bonds.join('、'),r.traits.map(t=>TRAIT_DESIGNS[t].name).join('、'),
 r.from,r.through,r.places.join('、'),'https://zh.wikisource.org/zh-hans/三國志/卷'+String(r.volume).padStart(2,'0'),r.san14,r.biography]));
}
for(const spec of NATIONAL_SCENARIOS){
 const doc=validateScenarioDocument(createScenarioDocument(spec.id));
 const cities=nationalWorld(spec.id).cities;
 for(const o of doc.officers){
  const r=REGIONAL_BY_ID[o.id];if(!r)continue;
  const state=o.debutDate?.year>spec.year?'future':o.state;
  placement.push(csv([spec.name,r.name,r.courtesy,o.id,
   {serving:'在仕',free:'在野',future:o.state==='serving'?'待登场（在仕）':'待登场（在野）',dead:'已故',excluded:'超出适用年代'}[state],
   NATIONAL_FACTIONS[o.faction]?.name||'',o.debutDate?cities.find(c=>c.id===o.cityId).name:'',o.debutDate?.year]));
 }
}
outputs.set('人物名册.csv','\uFEFF'+roster.join('\r\n')+'\r\n');
outputs.set('剧本人事.csv','\uFEFF'+placement.join('\r\n')+'\r\n');
await mkdir(dir,{recursive:true});
for(const [file,data] of outputs)await writeFile(join(dir,file),data);
