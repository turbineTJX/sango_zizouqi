import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname,relative,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RULES_VERSION} from '../combat-rules.mjs';
import {readRuntimeVersions} from './rule-source-contract.mjs';
import {readManualState,renderManual,formatManualStatus} from './player-manual-sync.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(readFileSync(join(root,'docs/current-docs.json'),'utf8'));
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);
const actual=walk(join(root,'docs')).filter(p=>p.endsWith('.md')).map(p=>relative(root,p).replaceAll('\\','/'));
const errors=[];
const versions=readRuntimeVersions(root);
if(JSON.stringify(manifest.runtimeVersions)!==JSON.stringify(versions))errors.push('运行时版本已变化，请复核文档并同步 current-docs.json 的 runtimeVersions。');
const overview=readFileSync(join(root,'docs/当前版本验收与体验目标.md'),'utf8');
const versionLine=`游戏规则${versions.rules}、AI结构${versions.ai}、战略结构${versions.strategy}、战略存档${versions.campaign}、内政结构${versions.domestic}`;
if(!overview.slice(0,500).includes(versionLine))errors.push('验收总览的当前版本行与运行时不一致。');
if(manifest.rulesVersion!==RULES_VERSION)errors.push('规则版本已变化，请复核文档并更新 docs/current-docs.json。');
for(const p of actual)if(!manifest.files.includes(p))errors.push('未纳入当前文档清单：'+p+'；请确认不是旧报告重新生成。');
for(const p of manifest.files)if(!existsSync(join(root,p)))errors.push('文档清单引用不存在文件：'+p);
const stale=[/历史(?:实现|资料|说明|设计|验证记录|版本)[:：]/,/以下保留为历史/,/当前规则(?:版本)?(?:为)?\s*(?:19|28|31|49)(?:[，。：；])/,
 /每级25%，5级必得/,/S适性5级保底/,/B适性8级保底/,/可随机学习的普通战法/,/进入骑兵谋略学习池/,/通过正常学习成为/,/迟滞／衰咒/,/一层衰咒/,/奸雄：邻接敌军概率混乱/,/战法随机学习-规则40\.md/,/辅兵\s*\|\s*200/,/辅兵(?:继续|暂)?按政治/,/当前.*?835名/,/抛锚.*?减伤 25%/,/锦帆.*?首次入场获得10日伏兵/,/疑兵和雾隐通过正常学习/,/玩家开战前只能调整施放顺序/,/每组相邻据点有两条独立道路/];
const skills=walk(join(root,'.agents/skills')).filter(p=>p.endsWith('SKILL.md')).map(p=>relative(root,p));
const files=[...actual,'README.md','技能设计表.md','AGENTS.md',...skills];
for(const p of files){
 const text=readFileSync(join(root,p),'utf8');
 for(const m of text.matchAll(/当前(?:组合|战斗)?规则(?:版本)?(?:为)?\s*(\d+)/g))if(Number(m[1])!==RULES_VERSION)errors.push('当前规则版本标注失效：'+p+' '+m[0]);
 for(const m of text.matchAll(/当前战略存档(?:版本)?\s*(\d+)/g))if(Number(m[1])!==versions.campaign)errors.push('当前战略存档标注失效：'+p+' '+m[0]);
 for(const pattern of stale)if(pattern.test(text))errors.push('发现失效条文：'+p+' '+pattern);
 for(const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)){
  let target=m[1].split('#')[0];
  if(!target||/^[a-z][a-z\d+.-]*:/i.test(target))continue;
  try{target=decodeURIComponent(target);}catch{}
  if(!existsSync(resolve(root,dirname(p),target)))errors.push('失效链接：'+p+' → '+target);
 }
}
try{
 const state=await readManualState(root),result=await renderManual(state,{check:true});
 if(state.status.pending)errors.push(formatManualStatus(state.status));
 if(result.outdated.length)errors.push('HTML 手册生成物需刷新：'+result.outdated.join('、')+'；运行 npm run docs:manual。');
 if(result.valid)console.log(formatManualStatus(state.status));
}catch(error){errors.push('HTML 手册代码关联检查失败：'+error.message);}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log(`当前规则${RULES_VERSION}：${actual.length}份文档清单、${files.length}份Markdown链接及失效条文检查通过。`);
