import {skillDays,cooldownSteps} from '../../skill-time.mjs';
// Signature commands reuse the normal area selection, command gauge, effect
// snapshots and fixed AI trigger order. Each row lists real SP11 identities.
import {STATUS_LIBRARY as STATUS_DEFINITIONS} from './battle-statuses.mjs';
import {STRATAGEM_DESIGNS} from './stratagems.mjs';
export const S11_COMMANDS={};
export const S11_COMMANDERS=new Map();
const shield=(fraction,steps)=>({status:'shield',fraction,steps});
const ward=(percent,steps)=>({status:'ward',percent,steps});
const valor=(fraction,steps)=>({status:'valor',fraction,steps});
const speed=(fraction,steps)=>({status:'attackHaste',fraction,steps});
const mind=(fraction,steps)=>({status:'nexus',fraction,steps});
const resolve=steps=>({status:'resolve',steps});
const haste=steps=>({status:'haste',steps});
const stealth=steps=>({status:'stealth',steps});
const breakArmor=(fraction,steps)=>({status:'armorBreak',fraction,steps});
const slow=steps=>({status:'slow',fraction:.5,steps});
const pct=f=>Math.round(f*100)+'%';
function describe(e){
 const magnitude={shield:'兵力上限的'+pct(e.fraction),ward:'直接减伤'+e.percent+'%',valor:'攻击提高'+pct(e.fraction),
  attackHaste:'普攻间隔缩短'+pct(e.fraction),nexus:'谋略威力与军纪提高'+pct(e.fraction),armorBreak:'防御降低'+pct(e.fraction),
  resolve:'免疫控制',haste:'移速提高25个百分点',stealth:'隐蔽接敌，首击混乱',slow:'移动减半'}[e.status];
 return STATUS_DEFINITIONS[e.status].name+'（'+magnitude+'）'+skillDays(e.steps)+'天';
}
function command(id,name,holders,trigger,cooldown,benefits,{penalties=[],cost=0,radius=2,also={}}={}){
 const key='sp11-'+id,who=holders.split(' '),base=STRATAGEM_DESIGNS[trigger];
 const roster=who.map(identity=>'s11-'+identity.match(/^\d+/)[0].padStart(3,'0'));
 const combination={benefits,penalties,...(cost?{intentCost:cost}:{})};
 const description='半径'+radius+'格内友军获得'+benefits.map(describe).join('、')+'。'+
  (cost?'每队消耗'+cost+'战意，战意不足者跳过。':'')+(penalties.length?'受益部队同时承受'+penalties.map(describe).join('、')+'。':'')+
  '持续时间和护盾量按施放者统智折算。';
 const weights=trigger==='focused-plan'?{leadership:.3,intellect:.7}:{leadership:.7,intellect:.3};
 S11_COMMANDS[key]={name,description,roster,group:base.group,icon:base.icon,cost:1,side:0,scope:{shape:'circle',radius},
  effect:base.effect,ai:base.ai,cooldown:cooldownSteps(cooldown,3),weights,scaling:'duration',duration:Math.max(...benefits.map(e=>e.steps)),combination};
 for(const person of who){
  if(S11_COMMANDERS.has(person))throw Error('剧本军略重复分配 '+person);
  S11_COMMANDERS.set(person,[key,...(also[person]?[also[person]]:[])]);
 }
}

// Masters retain a complementary order when it is integral to their role.
command('sunwu','兵无常势','113孙武','morale-bulwark',64,[mind(.3,12),resolve(7),shield(.25,14)],{radius:3,also:{'113孙武':'ambush'}});
command('wuqi','武卒齐进','50吴起','morale-bulwark',52,[shield(.38,15),haste(12),valor(.24,11)],{also:{'50吴起':'cleanse'}});
command('hanxin','韩信点兵','132韩信','all-out',54,[ward(30,10),valor(.34,12),speed(.22,10)],{also:{'132韩信':'reinforce'}});
command('baiqi','围歼破阵','71白起','seize-opening',56,[speed(.32,12),valor(.32,12),resolve(6)],{also:{'71白起':'blockade'}});
command('lijing','奇正相生','485李靖','morale-bulwark',52,[stealth(10),haste(12),mind(.24,12)],{also:{'485李靖':'swift'}});
command('yue','岳军铁壁','653岳飞','morale-bulwark',60,[shield(.42,16),ward(32,10),resolve(7)],{also:{'653岳飞':'seize-opening'}});
command('xiang','力拔山河','660项籍','all-out',48,[valor(.4,12),speed(.32,10),ward(25,5)],{penalties:[breakArmor(.2,10)]});
command('huo','长驱绝漠','164霍去病','seize-opening',44,[haste(14),speed(.35,12),valor(.28,10)],{also:{'164霍去病':'swift'}});
command('limu','雁门拒骑','40李牧','hold-relief',46,[speed(.3,12),ward(30,10),resolve(6)]);
command('taizong','天策上将','475李世民','seize-opening',60,[valor(.28,12),mind(.25,12),resolve(7)],{radius:3,also:{'475李世民':'reinforce'}});
command('zhangliang','运筹帷幄','289张良','focused-plan',54,[mind(.32,14),ward(24,10),resolve(6)],{radius:3});
command('qi','鸳鸯合阵','681戚继光','morale-bulwark',48,[shield(.32,14),speed(.2,10),ward(24,9)],{cost:10});
command('sunbin','围魏救赵','12孙膑','focused-plan',46,[mind(.3,14),stealth(9),haste(10)]);

// Shared disciplines: explicit rosters, never a threshold-based grant.
command('defense','坚垒待机','36廉颇 72王翦 151周亚夫 358韦叡 427段韶 507李光弼 526张巡 671孟珙','hold-relief',46,[shield(.58,16),ward(28,10)],{penalties:[slow(6)]});
command('advance','万骑卷尘','162卫青 180拓跋珪 269慕容恪 377拓跋焘 492苏定方 553李存勖 700冒顿单于','seize-opening',42,[haste(14),valor(.3,10),resolve(5)]);
command('ruse','出奇制胜','23先轸 163刘基 256张宾 266姚广孝 270慕容垂 390崔浩 486李绩 513李泌','focused-plan',44,[mind(.28,13),haste(10),shield(.18,12)]);
command('surge','乘胜长驱','182徐达 198常遇春 231谢玄 248朱棣 319刘裕 359陈庆之 481刘秀','all-out',44,[valor(.34,10),speed(.24,10),haste(8)],{cost:10});
command('navy','水陆并进','454杨素 655韩世忠 692郑成功','all-out',46,[speed(.26,12),mind(.2,10),ward(22,9)]);
command('rally','众志成城','119乐毅 225赵匡胤 306王猛 365朱元璋 404宇文泰 455高熲 506郭子仪 635刘邦 664完颜旻','morale-bulwark',54,[shield(.32,14),resolve(6),valor(.21,10)],{radius:3});
