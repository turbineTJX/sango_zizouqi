// node scripts/build-s11-roles.mjs [输出路径]
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {S11_ROLES} from '../data/design/s11-roles.mjs';
import {scenarioReport,reportPage} from './s11-report.mjs';

const file=resolve(process.argv[2]||'.local/血色衣冠全员事迹与用人.html');
const reports=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠')
 .map(s=>scenarioReport(nationalScenario(s.id).customDocument));
const names=new Set(reports.flatMap(d=>d.rows.map(r=>r.key)));
if(names.size!==S11_ROLES.size||[...names].some(key=>!S11_ROLES.has(key)))throw Error('开局人物与定位表不一致');
await mkdir(dirname(file),{recursive:true});
await writeFile(file,reportPage(reports));
console.log(file,reports.length+' 剧本',names.size+' 人');
