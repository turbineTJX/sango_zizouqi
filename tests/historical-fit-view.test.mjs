import assert from 'node:assert/strict';
import test from 'node:test';
import {historicalFitView} from '../scripts/historical-fit-view.mjs';

const report=(...runs)=>({start:190,through:197,years:[190,194,197],runs});
const group=(name,missing=[])=>({
 name,target:4,held:4,hit:4-missing.length,land:100-25*missing.length,
 scale:100,score:100-15*missing.length,missing
});
const score=(value,...groups)=>({value,groups});
const first=score(100,group('曹氏'));
const run={
 seed:417,step:92.5,full:77.5,
 rows:[
  {from:190,year:194,step:first,full:first},
  {from:194,year:197,
   step:score(85,group('曹氏',['许昌','陈留']),group('孙氏')),
   full:score(77.5,group('孙氏',['吴']),group('曹氏',['邺','濮阳']))}
 ]
};
const words=html=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();

test('步进总分与完整终点分并列显示，两条路径按主家名对齐',()=>{
 const html=historicalFitView(report(run));
 assert.equal(html,historicalFitView(report(run)));
 const main=words(html.match(/<main>(.*?)<\/main>/s)[1]);
 assert.match(main,/步进符合率 .*前一剧本重开.*92\.5% 完整符合率 .*190 年连续推演.*197 年终点分.*77\.5%/);
 assert.match(main,/197 年 · 势力分项 步进 194 → 197 85\.0% 完整 190 → 197 77\.5%/);
 const houses=Array.from(html.matchAll(/<article>.*?<\/article>/gs),m=>words(m[0]));
 assert.equal(houses.length,3);
 assert.match(houses[1],/^曹氏 目标 4 座主城 .*步进 4 2 50\.0% 100\.0% 70\.0% .*步进 未占 许昌、陈留 完整 未占 邺、濮阳$/);
 assert.match(houses[2],/^孙氏 .*步进 目标主城全部占有 完整 未占 吴$/);
});

test('多个种子各自保留未测段、零分和有数据的终点',()=>{
 const zero=score(0,{name:'袁绍家',target:1,held:0,hit:0,land:0,scale:0,score:0,missing:['邺']});
 const partial={seed:418,step:null,full:0,rows:[run.rows[0],{from:194,year:197,step:null,full:zero}]};
 const html=historicalFitView(report(run,partial));
 const main=words(html.match(/<main>(.*?)<\/main>/s)[1]);
 assert.match(main,/种子 417 步进 92\.5% 完整 77\.5% 种子 418 步进 未测 完整 0\.0%/);
 assert.match(main,/步进 194 → 197 未测 完整 190 → 197 0\.0%/);
 assert.match(main,/袁绍家 .*步进 未测 完整 0 0 0\.0% 0\.0% 0\.0% 完整 未占 邺/);
 for(const [,id] of html.matchAll(/aria-controls="([^"]+)"/g))assert.equal(html.split('id="'+id+'"').length,2);
 assert.match(historicalFitView(report()),/未测，尚缺对照数据/);
});

test('离线报告将输入作为文字显示，禁止标签和脚本注入',()=>{
 const payload='</script><img src=x onerror=alert(1)>&';
 const bad=score(85,group(payload,[payload]));
 const html=historicalFitView(report({...run,seed:payload,rows:[{from:190,year:194,step:bad,full:null}]}));
 assert.ok(!html.includes(payload));
 assert.match(html,/&lt;\/script&gt;&lt;img src=x onerror=alert\(1\)&gt;&amp;/);
 assert.doesNotMatch(html,/<(?:img|link|iframe)|<script\s+src=|https?:\/\//i);
 assert.equal(html.match(/<\/script>/g).length,1);
});

test('事件先于版图并按对局分组，完整对局只显示实际观测范围',()=>{
 const full={start:190,through:195,events:[
  {name:'袁绍取邺',status:'发生',detail:'190年11月18日邺由韩馥转归袁绍。'},
  {name:'孙氏据江东',status:'未观测',detail:'未见同时占有两城。'}
 ]};
 const step={start:194,through:197,events:[{name:'袁绍取邺',status:'开局已有',detail:'194年1月1日邺归袁绍。'}]};
 const input=report({...run,origins:[step,full]},{...run,seed:643,origins:[step]});
 const copy=structuredClone(input),html=historicalFitView(input);
 assert.deepEqual(input,copy);
 const body=words(html.match(/<main>(.*?)<\/main>/s)[1]);
 assert.match(body,/重要事件 .*全程对局 · 190—195 年 发生 1 开局已有 0 未观测 1 .*袁绍取邺 190年11月18日邺由韩馥转归袁绍。.*分段重开 · 194—197 年 发生 0 开局已有 1 未观测 0 .*主城版图符合率/);
 assert.doesNotMatch(body,/全程对局 · 190—197 年/);
 assert.equal(html.match(/<details class="origin" open>/g).length,2);
 assert.equal(html.match(/194年1月1日邺归袁绍。/g).length,2);
 assert.equal(html.match(/190年11月18日邺由韩馥转归袁绍。/g).length,1);
 const follow={...step,start:197,elapsed:359};
 assert.match(words(historicalFitView(report({...run,origins:[follow]}))),/独立观战 · 197 年开局，另观测 359 天，不计分/);
});

test('无事件的旧报告沿用简表，事件名、状态与证据仅按文本显示',()=>{
 const html=historicalFitView(report(run));
 assert.equal(html,historicalFitView(report({...run,origins:[{start:190},{start:194,events:[]}]})));
 assert.doesNotMatch(html,/重要事件|<section class="events">/);
 const payload='</p><script>alert(1)</script>';
 const events=[{name:payload,status:payload,detail:payload}];
 const out=historicalFitView(report({...run,origins:[{start:190,through:197,events}]}));
 assert.equal(out.match(/&lt;script&gt;alert\(1\)&lt;\/script&gt;/g).length,3);
 assert.equal(out.match(/<\/script>/g).length,1);
});
