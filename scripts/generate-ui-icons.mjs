import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {icon,iconNames} from '../ui-icons.mjs';
import {BOND_VISUALS,bondIcon} from '../bond-icons.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {STATUS_DISPLAY,statusIcon,statusIconNames} from '../status-display.mjs';

import {STATUS_LIBRARY,ARMY_STATUS_DEFINITIONS} from '../data/design/battle-statuses.mjs';

const groups={
 '兵种、兵器与舰船':'spear=枪兵 halberd=戟兵 qingzhou=青州兵 baier=白毦兵 rattan=藤甲兵 greatHalberd=大戟士 tigerCavalry=虎豹骑 whiteHorse=白马骑 crossbow=连弩兵 longbow=长弓兵 ram=冲车 heavyRam=重型冲车 siege=投石车 tower=井栏 ship=走舸 mengchong=艨艟 louShip=楼船 fightingShip=斗舰',
 '武将与战意':'leadership=统率 force=武力 intellect=智力 politics=政治 charm=魅力 intent=战意',
 '钱粮与内政':'coin=金钱 grain=粮草 warehouse=仓储 farm=农田 build=建设 research=研究 decree=政令 seal=任命 letter=书信 treasure=宝物 people=人才 crown=君主 bond=羁绊',
 '地图与行军':'city=城市 wall=城防 gate=关隘 port=港口 camp=营寨 map=地图 pin=定位 route=路线 scout=侦察 supply=运输 transfer=调动 flag=军旗 pennant=据点 wind=风向',
 '军务与布阵':'troops=兵力 reserve=预备兵 wounded=伤兵 morale=士气 ration=每日耗粮 sword=交战 defend=防守 formation=布阵 target=目标 archer=弓兵 horse=骑兵',
 '时间与提示':'calendar=日期 time=时长 hourglass=待命 play=进行 pause=暂停 alert=警示 info=情报 help=帮助 scroll=日志',
 '查找与操作':'search=查找 filter=筛选 sort=排序 prev=上一页 undo=撤销 redo=重做 mirror=左右翻转 edit=编辑 lock=锁定 add=增加 remove=减少 check=确认 close=关闭 back=返回 chevron=展开 reset=重置',
 '系统与文件':'home=首页 gear=设置 exit=退出 save=保存 upload=上传 download=下载 import=导入 export=导出'
};
const keys=[],sections=[];
function section(title,fn,entries){
 const rows=entries.map(([key,label])=>{
  const svg=fn(key);
  assert.ok(label && svg.startsWith('<svg') && !svg.includes('undefined'),key);
  const call=fn.name+"('"+key+"')";
  return `<button data-call="${call}" title="${call}">${svg}<span>${label}</span><small>${key}</small></button>`;
 });
 sections.push(`<section><h2>${title} <small>${rows.length}</small></h2><div class="grid">${rows.join('\n')}</div></section>`);
}
for(const [title,list] of Object.entries(groups)){
 const entries=list.split(' ').map(pair=>pair.split('='));
 keys.push(...entries.map(([key])=>key));
 section(title,icon,entries);
}
assert.deepEqual(keys.sort(),[...iconNames].sort(),'通用图标需逐项登记且不重复');
assert.deepEqual([...statusIconNames].sort(),Object.keys({...STATUS_LIBRARY,...ARMY_STATUS_DEFINITIONS}).sort());
assert.equal(new Set(statusIconNames.map(statusIcon)).size,statusIconNames.length,'战斗状态图形重复');
section('战斗状态',statusIcon,Object.entries(STATUS_DISPLAY).map(([k,v])=>[k,v.name]));
section('全军状态',statusIcon,Object.entries(ARMY_STATUS_DEFINITIONS).map(([k,v])=>[k,v.name]));
section('备用状态 · 当前未启用',statusIcon,Object.entries(STATUS_LIBRARY).filter(([k])=>!STATUS_DISPLAY[k]).map(([k,v])=>[k,v.name]));
section('在场羁绊 · 同形须配短词',bondIcon,Object.keys(BOND_VISUALS).map(k=>[k,BOND_DESIGNS[k].name]));
const file=new URL('../docs/ui-icons.html',import.meta.url);
const template=readFileSync(new URL('./ui-icons.template.html',import.meta.url),'utf8');
const html=template.replace('<!--gallery-->',sections.join('\n')).replace(/@([a-z]+)@/g,(_,key)=>{
 assert.ok(iconNames.includes(key));return icon(key);
});
if(process.argv.includes('--check'))assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n')===html.replaceAll('\r\n','\n'),true,'请重新生成图标目录');
else writeFileSync(file,html);
console.log('图标目录',keys.length,statusIconNames.length,Object.keys(BOND_VISUALS).length);
