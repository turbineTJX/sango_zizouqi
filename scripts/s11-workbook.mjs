import {APTITUDE_LABELS} from '../data/design/troops.mjs';
// Optional Excel companion. Run from a directory with @oai/artifact-tool.
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {S11_GRADE_ROWS,S11_PLAYABLE,s11Rank,gameAptitude} from './s11-aptitudes.mjs';
import {s11Life,gameRoster} from './s11-life.mjs';

const [dir,preview] = process.argv.slice(2);
const input=join(dir,'JSON');
const data=await Promise.all((await fs.readdir(input)).filter(f=>f.endsWith('.json')).sort()
  .map(async f=>JSON.parse(await fs.readFile(join(input,f),'utf8'))));
const wb=Workbook.create(), summary=wb.worksheets.add('剧本');
const column=n=>n>26 ? column(Math.floor((n-1)/26))+column((n-1)%26+1) : String.fromCharCode(64+n);
const ink='#233651',cinnabar='#973F34';
const font={name:'Arial',size:10,color:'#24374C'};
const safe=v=>typeof v==='string'&&v.startsWith('=')?"'"+v:v;
function head(r,color=ink){
  r.format={fill:color,font:{...font,bold:true,color:'#FFFFFF'},rowHeight:24,
    verticalAlignment:'center',horizontalAlignment:'center'};
  r.format.borders={insideVertical:{style:'thin',color:'#FFFFFF'}};
}
function title(s,cell,text){
  const r=s.getRange(cell);
  r.values=[[text]];
  r.format={font:{...font,size:15,bold:true,color:ink},rowHeight:30,verticalAlignment:'center'};
}
const ranges=[];
async function table(name,id,keys,records,widths={},frozen=3){
  const s=wb.worksheets.add(name);
  s.showGridLines=false;
  const cols=keys.split(' '),last=column(cols.length),end=records.length+1;
  const address='A1:'+last+end;
  const body=s.getRange(address);
  const rows=[cols,...records.map(o=>cols.map(k=>safe(o[k]??null)))];
  body.values=rows;
  const t=s.tables.add(address,true,id);
  t.style='TableStyleLight9';
  t.showFilterButton=true;
  body.format.font=font;
  body.format.rowHeight=18;
  body.format.verticalAlignment='center';
  cols.forEach((key,j)=>{
    const r=s.getRangeByIndexes(0,j,1,1);
    r.format.columnWidthPx=widths[key]||Math.max(70,32+key.length*16);
    if(['钱','粮','士兵','市民','农民','最大士兵','功绩'].includes(key))
      s.getRangeByIndexes(1,j,end-1,1).setNumberFormat('#,##0');
  });
  if(name==='武将'){
    s.getRange('O2:O'+end).formulas=records.map((_,i)=>['=SUM(J'+(i+2)+':N'+(i+2)+')']);
    s.getRange('J2:N'+end).conditionalFormats.add('cellIs',{operator:'greaterThan',formula:100,
      format:{fill:'#FAE9D4',font:{bold:true,color:'#8E3A28'}}});
    s.getRange('C2:C'+end).format.font={...font,bold:true,color:ink};
  }
  if(name==='列传'){
    const text=s.getRange('D2:D'+end);
    text.format.wrapText=true;
    text.format.rowHeight=116;
  }
  if(name==='势力'){
    const cities=s.getRange('H2:H'+end);
    cities.format.wrapText=true;
    cities.format.rowHeight=36;
  }
  head(s.getRange('A1:'+last+'1'));
  if(name==='武将'){
    head(s.getRange('J1:O1'),cinnabar);
    head(s.getRange('W1:AB1'),'#176456');
    head(s.getRange('AX1:BE1'),'#176456');
    s.getRange('AY2:BB'+end).format.horizontalAlignment='center';
    for(const col of ['AY','BA'])s.getRange(col+'2:'+col+end).setNumberFormat('0;"前"0;0');
  }
  s.freezePanes.freezeRows(1);
  s.freezePanes.freezeColumns(frozen);
  ranges.push([name,name==='列传'?'A1:D3':name==='武将'?'A1:P7':'A1:J5']);
  console.log(name,records.length);
}
const rows=key=>data.flatMap(d=>d[key].map(row=>({剧本:d.概要.剧本,...row,文件:d.概要.文件})));
const common={剧本:110,文件:143,姓名:105,字:78,势力:104,军团:104,所属:95,所在:95,身份:95,分类:105,特技:100,名称:128,原名:112,忠诚:75,功绩:86};
const people=data.flatMap(d=>{
 const game=new Map(gameRoster(d).officers.map(o=>[o.编号,o]));
 const stories=new Map(d.列传.map(o=>[o.编号,o.列传]));
 return d.武将.map(o=>{
  const p={剧本:d.概要.剧本,...o,文件:d.概要.文件};
  const adapted=game.get(o.编号);
  if(!adapted)return {...p,本作身份:'NPC（移除）'};
  if(!S11_PLAYABLE.includes(o.分类))return p;
  const life=s11Life(o,stories.get(o.编号));
  return {...p,本作势力:adapted.势力,本作身份:adapted.身份,本作字:life.courtesy,本作生年:life.birthYear,生年来源:life.s11Dates[0],本作卒年:life.deathYear,卒年来源:life.s11Dates[1],推定依据:life.basis};
 });
});
await table('武将','Officers','剧本 编号 姓名 字 分类 身份 势力 国号 所属 统率 武力 智力 政治 魅力 五维和 特技 枪 戟 弩 骑 器 水 本作枪 本作戟 本作骑 本作弓 本作兵器 本作舰船 忠诚 功绩 所在 军团 性别 性格 义理值 相性 登场年 出生年 死亡年 头像编号 特技编号 特技名依据 原名 势力编号 军团编号 所属编号 所在编号 身份码 文件 本作字 本作生年 生年来源 本作卒年 卒年来源 推定依据 本作势力 本作身份',people,{...common,推定依据:310,本作身份:138,本作势力:110});
await table('势力','Forces','剧本 势力编号 君主 国号 军师 人数 城市数 城市 君主编号 军师编号 国号编号 势力色 科技系 文件',rows('势力'),{...common,君主:108,军师:110,城市:535});
await table('据点','Sites','剧本 地点编号 名称 类别 势力 国号 太守 在仕人数 在野人数 士兵 钱 粮 市民 农民 最大士兵 枪 戟 弩 马 冲车 井栏 投石 木兽 军团 军团编号 势力编号 文件',rows('据点'),
  {...common,士兵:95,钱:96,粮:108,市民:103,农民:106,最大士兵:105,太守:107});
await table('关系','Relations','剧本 编号 姓名 亲爱 厌恶 父亲 母亲 配偶 义兄弟 血缘编号 世代 父亲编号 母亲编号 配偶编号 义兄弟编号 亲爱编号 厌恶编号 文件',rows('关系'),
  {...common,亲爱:375,厌恶:300,父亲:106,配偶:105,亲爱编号:190,厌恶编号:190});
await table('宝物','Treasures','剧本 编号 名称 持有人 埋藏地 特技 价值 统 武 智 政 魅 适性加成 特技编号 持有人编号 种类编号 状态码 文件',rows('宝物'),{...common,持有人:110,埋藏地:100});
const bios=new Map();
for(const {编号,姓名,列传,剧本} of rows('列传')){
  const key=JSON.stringify([编号,姓名,列传]);
  if(!bios.has(key))bios.set(key,{编号,姓名,列传,适用剧本:[]});
  bios.get(key).适用剧本.push(剧本);
}
if(bios.size)await table('列传','Lives','编号 姓名 适用剧本 列传',[...bios.values()].sort((a,b)=>a.编号-b.编号)
  .map(o=>({...o,适用剧本:o.适用剧本.length===data.length?'全部':o.适用剧本.join('、')})),{姓名:108,适用剧本:124,列传:830},2);
summary.showGridLines=false;
summary.tabColor=cinnabar;
const n=data.length,end=4+n;
const w=[151,126,83,60,60,102,100,94,102,108,91,85];
w.forEach((v,i)=>{summary.getCell(0,i).format.columnWidthPx=v;});
const area=summary.getRange('A1:L'+(end+13+n));
area.format.font=font;
area.format.verticalAlignment='center';
area.format.rowHeight=20;
title(summary,'A2','血色衣冠 6.0 SP11　剧本资料');
summary.getRange('A3:L3').format.borders={top:{style:'thin',color:cinnabar}};
summary.getRange('A3').format.rowHeight=7;
const columns='文件 剧本 年 月 日 有城势力 在仕 在野 待登场 特殊势力 其他 栏位合计'.split(' ');
const headings=summary.getRange('A4:L4');
headings.values=[columns];head(headings);
summary.getRange('A5:E'+end).values=data.map(d=>columns.slice(0,5).map(k=>safe(d.概要[k])));
const last=people.length+1,fend=rows('势力').length+1;
summary.getRange('F5:L'+end).formulas=data.map((_,j)=>{
  const i=j+5;
  return [`=COUNTIFS('势力'!$N$2:$N$${fend},$A${i},'势力'!$G$2:$G$${fend},">0")`,
    ...'GHIJK'.split('').map(k=>`=COUNTIFS('武将'!$AW$2:$AW$${last},$A${i},'武将'!$E$2:$E$${last},${k}$4)`),
    '=SUM(G'+i+':K'+i+')'];
});
summary.getRange('B5:B'+end).format.font={...font,bold:true,color:cinnabar};
for(let i=5;i<=end;i+=2)summary.getRange('A'+i+':L'+i).format.fill='#EFF3F6';
const notes=[
 ['筛选','打开「武将」，用表头筛选剧本、分类、势力或特技。浅橙色标出超过 100 的能力。'],
 ['人物','编号仅在当前文件内唯一。在野含未发现，特殊势力为军团 42 至 46，其他含事件、无身份与特殊栏位。'],
 ['时间','负数表示公元前。生卒、登场年均取剧本设定，生平见列传。'],
 ['特技','保留原编号。部分扩展名按手册和持有人推定，见「特技名依据」。154 至 157 只列编号，255 表示无特技。'],
 ['适性','枪、戟、弩、骑、器、水保留原值。初和熟为生疏，精为熟练，极为精通，绝及以上为卓绝。弓兵对应原剧本的弩。'],
 ['生卒年','原表年份保留在出生年和死亡年。本作生卒年优先取列传，负数表示公元前。约年与推定单列来源，推定依据见表末。'],
 ['本作适性','绿色表头列只换算本作登场武将。筛选单个剧本，在相应列勾选卓绝可查该项顶尖人选。'],
 ['本作身份','原表保留 NPC。六世遗烈中三位占位君主由苻坚、孟知祥、刘备接任，见武将表末两列。'],
 ['来源','编号剧本提供开局数据，Scenario.s11 提供地名与基础特技，扩展特技参考 SP11 手册及 SIRE。'],
 ['列传','取自 S11MSG04.s11。相同列传合并展示，空白或不匹配的条目略去。刘隐、长孙皇后各一处未识别字以编码标明。'],
];
notes.forEach(([label,body],i)=>{
  const r=end+2+i;
  summary.getRange('A'+r+':B'+r).values=[[label,body]];
  summary.getRange('A'+r).format.font={...font,color:cinnabar,bold:true};
});
const intro=end+notes.length+3;
summary.getRange('A'+intro+':B'+intro).values=[['剧本','原文简介']];
head(summary.getRange('A'+intro+':L'+intro));
data.forEach(({概要:d},j)=>{
  const row=intro+1+j;
  summary.getRange('A'+row).values=[[d.剧本]];
  const r=summary.getRange('B'+row+':L'+row);
  r.merge();
  r.values=[[safe(d.简介.replace(/\s+/g,' '))]];
  r.format.wrapText=true;r.format.rowHeight=51;
});
// Keep the conversion visible and editable in the workbook. Columns Q–T
// follow the source order, W–AB the game's order (cavalry before archers).
const start=intro+n+2,limit=start+S11_GRADE_ROWS.length;
const lookup=summary.getRange('A'+start+':B'+limit);
lookup.values=[['原表适性','本作适性'],...S11_GRADE_ROWS];
lookup.format.font=font;lookup.format.rowHeight=20;
lookup.format.verticalAlignment='center';lookup.format.horizontalAlignment='center';
head(summary.getRange('A'+start+':B'+start),'#176456');
const officers=wb.worksheets.getItem('武将'),converted=officers.getRange('W2:AB'+last);
converted.formulas=people.map((_,i)=>{
  const r=i+2,active=S11_PLAYABLE.map(k=>'$E'+r+'="'+k+'"').join(',');
  return [...'QRTSUV'].map(c=>"=IF(AND($BE"+r+"<>\"NPC（移除）\",OR("+active+")),VLOOKUP("+c+r+",'剧本'!$A$"+(start+1)+":$B$"+limit+",2,FALSE),\"\")");
});
converted.format.horizontalAlignment='center';
converted.conditionalFormats.add('cellIs',{operator:'equal',formula:'"S"',
  format:{fill:'#FFEDC8',font:{bold:true,color:'#904109'}}});
wb.recalculate();
const cells=converted.values;
people.forEach((o,i)=>{
  const expected=o.本作身份!=='NPC（移除）'&&S11_PLAYABLE.includes(o.分类)?[...'枪戟骑弩器水'].map(k=>APTITUDE_LABELS[gameAptitude(s11Rank(o[k]))]):Array(6).fill('');
  if(String(cells[i])!==String(expected))throw Error('本作适性不一致 '+o.姓名+' '+cells[i]+' / '+expected);
});
console.log((await wb.inspect({kind:'region',sheetId:'剧本',range:'A4:L'+end,maxChars:1000})).ndjson);
for(let i=0;i<n;i++){
  const d=data[i],counts=summary.getRange('F'+(i+5)+':L'+(i+5)).values[0];
  const expected=[d.势力.filter(f=>f.城市数>0).length,...columns.slice(6,11).map(k=>d.武将.filter(o=>o.分类===k).length),d.武将.length];
  if(String(counts)!==String(expected))throw Error('汇总不一致 '+counts+' / '+expected);
}
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!',options:{useRegex:true,maxResults:3},maxChars:400})).ndjson);
if(preview)for(const [sheetName,range,name=sheetName] of [['剧本','A1:L'+(intro+1)],...ranges,
 ['武将','P1:AB8','适性'],['武将','AX1:BE9','生卒年'],['剧本','A'+start+':B'+limit,'换算']]){
  const img=await wb.render({sheetName,range,scale:1,format:'png'});
  await fs.writeFile(join(preview,name+'.png'),new Uint8Array(await img.arrayBuffer()));
}
const xlsx=await SpreadsheetFile.exportXlsx(wb);
await xlsx.save(join(dir,'血色衣冠-剧本资料.xlsx'));
