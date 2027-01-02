import {skillDays} from '../../skill-time.mjs';
// Both SP11 editions. Each entry is tied to the original slot AND name. The last
// part of the identity records the exported 特技 used as the design brief.
import {STATUS_LIBRARY as STATUS_DEFINITIONS} from './battle-statuses.mjs';
import {TACTIC_DESIGNS} from './tactics.mjs';

export const S11_TACTICS={};
export const S11_SPECIALISTS=new Map();
const percent=n=>Math.round(n*100)+'%';
const label=k=>STATUS_DEFINITIONS[k].name;
const conditions={last:'自身兵力不高于上限六成',outnumbered:'目标兵力高于自身',cavalry:'目标为骑兵',rear:'目标位于后排',ship:'目标为舰船'};
const burst=(targets=3,delay=2)=>({targets,geometry:{kind:'burst',radius:1,maxTargets:targets,delay}});
const fan=(targets=3)=>({targets,geometry:{kind:'fan',reach:1,maxTargets:targets,delay:1}});
const line=(reach=3)=>({targets:reach,geometry:{kind:'line',reach,maxTargets:reach,delay:1}});
const exploit=(scale,...statuses)=>({exploit:statuses.length?{scale,statuses}:{scale,anyNegative:true}});
const counter=(threshold,scale,drain)=>({highIntent:{threshold,scale,drain}});
const moment=(when,scale)=>({moment:{when,scale}});
const inspire=(allyIntent,allyTargets=2)=>({allyIntent,allyTargets,allyRange:3});
const cover=(selfWard,selfWardSteps)=>({selfWard,selfWardSteps});
const guard=(shield,ward)=>({shield,ward});
const rally=(intent,cooldownReduction)=>({intent,cooldownReduction});
const camp=(attack,defense,buffSteps)=>({buffs:{valor:attack/.25,camp:defense/.25},buffSteps});

// Descriptions are derived from combat parameters so the in-game reference
// and exported roster agree on timing, ranges, triggers and target caps.
function explain(s){
 const list=[],atk=s.mode==='attack',g=s.geometry;
 const shape=g?({burst:'目标周围1格',fan:'前方扇面',line:'沿直线'})[g.kind]:'';
 const ally=s.excludeSelf?'其他友军':'友军';
 list.push(s.range+'格内'+shape+'最多'+s.targets+'队'+(atk?'敌军':ally));
 if(s.scale)list.push((s.hits?s.hits+'次各':'')+percent(s.scale)+(s.powerSource==='combined'?'合成':s.category==='force'?'武技':'谋略')+'伤害');
 if(s.targetRear)list.push('优先后排');
 if(s.moment)list.push(conditions[s.moment.when]+'时倍率增加'+Math.round(s.moment.scale*100)+'个百分点');
 if(s.exploit)list.push('目标已有'+(s.exploit.anyNegative?'负面状态':s.exploit.statuses.map(label).join('或'))+'时倍率增加'+Math.round(s.exploit.scale*100)+'个百分点');
 if(s.execute)list.push('目标兵力低于四成时倍率增加'+Math.round(s.execute*100)+'个百分点');
 if(s.highIntent)list.push('目标战意达到'+s.highIntent.threshold+'时倍率增加'+Math.round(s.highIntent.scale*100)+'个百分点'+'，额外削减'+s.highIntent.drain+'战意');
 if(s.debuff)list.push((s.debuff==='seal'?'尝试':'施加')+label(s.debuff)+skillDays(s.steps)+'天');
 if(s.control)list.push('尝试'+label(s.control)+skillDays(s.steps)+'天');
 if(s.drain)list.push('削减'+s.drain+'战意');
 if(s.burn)list.push('灼烧'+skillDays(s.steps)+'天，基础火势'+s.burn);
 if(s.link)list.push('至少两队命中后连环'+skillDays(s.link.steps)+'天，传导后续伤害的'+percent(s.link.fraction));
 if(s.selfCleanse)list.push('自身镇静并坚定1天');
 if(s.selfWard)list.push('自身减伤'+s.selfWard+'%，持续'+skillDays(s.selfWardSteps)+'天');
 if(s.holdLine)list.push('命中时扇面内仍有至少'+s.holdLine.targets+'队敌军，基础倍率升为'+percent(s.holdLine.scale)+'，自身减伤升为'+s.holdLine.ward+'%，持续'+skillDays(s.holdLine.steps)+'天');
 if(s.selfRiposte)list.push('自身反击'+skillDays(s.selfRiposte)+'天');
 if(s.allyIntent)list.push('鼓舞3格内最多'+s.allyTargets+'队其他友军，增加'+s.allyIntent+'战意');
 if(s.cleanse)list.push('解除镇静类异常并坚定1天');
 if(s.heal)list.push('按兵力上限的'+percent(s.heal)+'救治已有伤兵');
 if(s.shield)list.push('获得兵力上限'+percent(s.shield)+'的护盾1天');
 if(s.ward)list.push('减伤'+s.ward+'%，持续1天');
 if(s.buffs)list.push('攻防分别提高'+percent(.25*s.buffs.valor)+'、'+percent(.25*s.buffs.camp)+'，持续'+skillDays(s.buffSteps)+'天');
 if(s.intent)list.push('其他友军增加'+s.intent+'战意');
 if(s.cooldownReduction)list.push('其他友军战法冷却缩短1天');
 return list.join('，')+'。以上为基础效果';
}
function define(identity,name,category,threshold,uses,range,params){
 const [key,sourceSkill]=identity.split('/'),slot=key.match(/^\d+/)[0];
 const id='sp11-art-'+slot;
 if(S11_TACTICS[id]||!sourceSkill)throw Error('剧本战法身份错误 '+identity);
 const s={id,name,category,special:true,effect:'famous',learningTier:'special',tempoRole:uses===1?'决胜专属':'交锋专属',
  intentCost:0,maxUses:uses,threshold,cooldown:uses===1?36:24,range,targets:1,...params};
 s.description='【'+sourceSkill+'】'+explain(s);
 S11_TACTICS[id]=s;
 S11_SPECIALISTS.set(key,{sourceSkill,specialTactic:id});
}
function attack(identity,name,category,threshold,uses,range,scale,extra){
 define(identity,name,category,threshold,uses,range,{mode:'attack',visual:extra.burn?'fire':category==='force'?'slash':'shockwave',scale,...extra});
}
const force=(who,name,t,n,r,p,x)=>attack(who,name,'force',t,n,r,p,x);
const plan=(who,name,t,n,r,p,x)=>attack(who,name,'intellect',t,n,r,p,x);
const combined=(who,name,t,n,r,p,x)=>force(who,name,t,n,r,p,{powerSource:'combined',...x});
function aid(who,name,t,n,targets,params){
 define(who,name,'politics',t,n,4,{mode:'support',visual:'banner',targets,supportPosition:'front',...params});
}

// 统军与兵法。用武智合成威力承接统帅，军略另按统智计算。
plan('113孙武/兵圣','伐谋制胜',38,2,4,1.15,{...burst(3),debuff:'seal',steps:4,drain:24,...counter(60,.6,16)});
combined('50吴起/兵神','武卒争先',32,2,2,1.95,{...line(2),debuff:'armorBreak',steps:8,...cover(28,8),...inspire(12)});
combined('132韩信/兵仙','背水一战',48,1,3,1.95,{...burst(3,1),...moment('last',1.4),control:'confuse',steps:3,...inspire(26,3)});
combined('71白起/战神','长平合围',55,1,3,2.1,{...burst(3),debuff:'armorBreak',steps:8,execute:1.5,...exploit(.65,'stun','confuse')});
combined('485李靖/奇正','定襄奇袭',34,2,4,2.25,{targetRear:true,...moment('rear',.95),debuff:'seal',steps:4,...cover(20,6)});
force('653岳飞/神将','撼山难移',34,2,2,1.95,{...line(2),...moment('cavalry',1.2),selfCleanse:true,...cover(36,8),...inspire(14)});
combined('475李世民/天命','玄甲决胜',50,1,3,2.45,{...line(),debuff:'armorBreak',steps:9,...exploit(.85),...inspire(24,3)});
combined('481刘秀/枪神','昆阳突阵',42,2,3,1.75,{...line(),...moment('outnumbered',.95),...inspire(18),...cover(18,6)});
// 冯异限制已攒足战意的追兵，给侧翼留出反击的时间。分散站位可减少波及。
combined('192冯异/攻心','回谿再战',44,2,3,1.35,{...burst(2,1),...counter(55,.7,16),drain:14,...inspire(12,2)});
combined('72王翦/工神','蓄锐平楚',50,1,3,2.25,{...burst(3),debuff:'armorBreak',steps:10,...exploit(1,'armorBreak','stun'),...cover(32,10)});
combined('119乐毅/攻心','连城归心',55,2,4,1.25,{...burst(),debuff:'weaken',steps:8,drain:18,...inspire(16)});
combined('23先轸/奇正','城濮设伏',68,1,3,1.8,{...burst(),debuff:'slow',steps:7,...counter(55,1,18),drain:16});
combined('231谢玄/戟神','北府渡淝',36,2,1,1.8,{...fan(),...moment('outnumbered',.85),control:'confuse',steps:2});
combined('182徐达/驱逐','北伐逐敌',65,2,3,1.7,{...line(),debuff:'weaken',steps:7,execute:1,...cover(24,6)});
combined('319刘裕/驱逐','金戈北伐',70,1,3,2.15,{...burst(),...moment('cavalry',1.1),control:'root',steps:3,...inspire(16)});
combined('270慕容垂/奇正','燕骑迂回',54,2,3,2.25,{targetRear:true,...exploit(1),drain:26,selfCleanse:true});
plan('486李绩/积蓄','厚积待发',62,2,4,1.4,{...burst(2),...counter(55,.8,14),drain:18,...inspire(15)});
combined('359陈庆之/破竹','白袍破阵',36,2,3,1.8,{...line(),...moment('outnumbered',1.15),debuff:'armorBreak',steps:6});
combined('114伍员/看破','洞察追击',62,2,3,2.2,{...counter(55,.7,18),drain:18,debuff:'seal',steps:4});
combined('248朱棣/遁走','靖难转进',55,2,3,1.95,{selfCleanse:true,...cover(32,7),targetRear:true,execute:1.15});
combined('454杨素/水神','楼船破浪',68,1,4,2,{...burst(),...moment('ship',1.25),debuff:'armorBreak',steps:7,burn:34});
force('655韩世忠/水将','黄天荡潮',34,2,3,1.5,{...burst(2),...moment('ship',1.35),control:'stun',steps:2});
combined('692郑成功/强渡','渡海复土',40,1,3,2.2,{...line(),...moment('ship',1),...inspire(20),...cover(25,7)});

// 猛将、骑军与神射。后排、兵力差及兵种条件取实际命中时的目标。
force('660项籍/霸王','破釜沉舟',46,1,1,2.55,{...fan(),...moment('last',1.6),execute:1.1,selfCleanse:true,...cover(30,6),
 holdLine:{threshold:25,targets:2,scale:3.35,ward:45,steps:9}});
force('560李存孝/勇将','独骑拔寨',34,2,2,1.35,{hits:2,...moment('outnumbered',.55),debuff:'armorBreak',steps:6});
force('663杨再兴/金刚','小商河战',42,2,2,2.3,{...moment('last',1.35),...cover(45,6),selfCleanse:true});
force('491薛仁贵/神将','天山三箭',48,1,5,1.2,{hits:3,drain:32,...exploit(.35),targetRear:true});
force('164霍去病/疾驰','封狼居胥',32,2,4,2.4,{targetRear:true,...moment('rear',1.05),execute:.85,...cover(20,5)});
force('162卫青/驱逐','漠北合击',34,2,2,1.95,{...line(2),debuff:'armorBreak',steps:8,...inspire(20),...moment('cavalry',.75)});
force('40李牧/弓神','雁门伏弩',34,2,5,1.65,{...burst(3,1),...moment('cavalry',1.45),drain:20});
force('92养由基/狙击','穿杨一矢',58,2,6,2.8,{execute:1.1,...exploit(.65,'slow','root')});
force('170李广/飞将','龙城飞骑',32,2,5,2.1,{targetRear:true,control:'stun',steps:2,...moment('rear',.75)});
force('377拓跋焘/骑神','魏骑横绝',70,1,3,2.4,{...line(),...moment('rear',1.2),debuff:'weaken',steps:8});
force('180拓跋珪/疾驰','代北驰袭',50,2,3,2.1,{targetRear:true,drain:28,...inspire(16,1)});
force('700冒顿单于/疾驰','鸣镝齐发',65,1,4,1.85,{...burst(3,1),debuff:'armorBreak',steps:8,...inspire(24,3)});
force('553李存勖/百战','晋阳反击',56,2,2,2.1,{...moment('last',.95),selfRiposte:8,...inspire(15)});
force('492苏定方/捕缚','擒王定远',65,2,3,2.25,{control:'root',steps:4,drain:22,targetRear:true});
force('198常遇春/勇将','摧锋先登',68,1,2,2.6,{...line(2),...exploit(1),debuff:'armorBreak',steps:9});
force('258冉闵/陷阵','双锋陷阵',70,1,1,1.25,{...fan(),hits:2,...moment('last',.5)});
force('417高敖曹/勇将','横槊争先',60,2,2,1.9,{...line(2),...moment('outnumbered',.85),...cover(20,5)});
force('349萧摩诃/恫吓','临阵夺魄',68,1,1,2.1,{...fan(),control:'confuse',steps:3,drain:28});
force('571夏鲁奇/护卫','力战护驾',52,2,1,2,{...cover(35,7),selfRiposte:7,...inspire(24,1)});
force('269慕容恪/重甲','连骑铁阵',60,2,2,1.65,{...line(2),...cover(40,8),debuff:'slow',steps:8});
force('131彭越/游侠','绝其粮道',55,2,3,1.85,{targetRear:true,debuff:'despair',steps:8,drain:33});
force('36廉颇/百战','老将当关',48,2,1,1.75,{...fan(2),...cover(42,9),selfRiposte:8});
force('11田单/火攻','即墨火阵',66,1,3,1.85,{...burst(),burn:42,steps:7,...moment('last',1.05)});

// 谋略和反制。低武谋士依靠谋略威力，支援型文臣使用营务威力。
plan('289张良/神算','帷幄决胜',36,2,5,1.45,{...burst(),drain:30,...counter(55,.75,20),...inspire(18)});
plan('12孙膑/虚实','减灶诱敌',36,2,5,1.25,{...burst(),control:'confuse',steps:3,...exploit(1.1,'armorBreak','burn')});
plan('137陈平/反计','离间解围',55,2,4,1.1,{...burst(2),control:'confuse',steps:4,...counter(50,.8,20),drain:16});
plan('163刘基/奇谋','决机破局',40,2,4,1.65,{...burst(2),debuff:'seal',steps:4,...exploit(.95)});
plan('513李泌/鬼谋','避实捣虚',60,2,5,2.35,{targetRear:true,...moment('rear',.9),debuff:'weaken',steps:8});
plan('266姚广孝/鬼谋','黑衣定计',70,1,4,1.9,{...burst(),drain:30,link:{steps:6,fraction:.26}});
plan('390崔浩/鬼谋','洞见先机',52,2,4,1.75,{...counter(50,1,25),drain:23,debuff:'seal',steps:4});
plan('256张宾/百出','机变百出',45,2,4,1.4,{...burst(2,1),...inspire(24),drain:20});
plan('55韩非/贤哲','法术势治',55,2,4,1.15,{...burst(),debuff:'seal',steps:4,drain:16});
plan('73嬴政/威压','六合一统',78,1,4,1.5,{...burst(4),debuff:'weaken',steps:10,drain:38});
plan('141刘彻/威压','雄略震远',64,1,4,1.6,{...burst(),control:'confuse',steps:3,...inspire(26,3)});
plan('365朱元璋/威压','洪武振威',65,2,4,1.45,{...burst(),drain:26,...inspire(18)});
plan('103老聃/仙君','以柔克刚',54,2,4,1.15,{...burst(2),...counter(45,1,20),debuff:'weaken',steps:8,drain:20});
plan('38蔺相如/反计','完璧折冲',50,2,4,1.6,{...counter(55,.8,22),drain:22,...inspire(16)});
aid('1管夷吾/王佐','九合诸侯',50,2,3,{...rally(24,4),shield:.13});
aid('143萧何/后勤','关中转饷',34,2,3,{heal:.14,shield:.1,cooldownReduction:5});
aid('62商鞅/变法','军功授爵',52,2,3,{...camp(.25,.18,10),intent:18});
aid('678张居正/变法','考成督办',50,2,3,{...rally(16,8),cleanse:true});
aid('17孔丘/圣人','仁者安众',48,2,3,{cleanse:true,heal:.12,intent:16});
aid('20墨翟/贤哲','墨守兼爱',48,2,3,{...guard(.2,25),cleanse:true});
aid('106范蠡/商才','转输济军',48,2,3,{...rally(18,5),heal:.1});
aid('306王猛/王佐','经纬秦川',54,2,3,{...camp(.22,.25,10),cleanse:true,shield:.12});
aid('455高熲/王佐','筹边定策',52,2,3,{shield:.17,cleanse:true,cooldownReduction:5});
aid('635刘邦/天命','汉王驭将',56,2,4,{...camp(.25,.2,10),...rally(26,3),excludeSelf:true});
aid('225赵匡胤/仁政','抚军定邦',54,2,3,{heal:.13,...camp(.18,.25,10),intent:12});
aid('404宇文泰/激励','府兵同心',55,2,3,{...camp(.22,.24,9),intent:25});
aid('664完颜旻/激励','金军奋起',50,2,3,{...camp(.25,.14,9),...rally(21,3)});
aid('506郭子仪/攻心','单骑定盟',36,2,3,{cleanse:true,...guard(.13,22),intent:18});
aid('507李光弼/治军','整旅守御',48,2,3,{cleanse:true,...camp(.14,.25,10)});
aid('151周亚夫/治军','细柳严军',54,2,3,{...guard(.16,28),intent:12});
aid('358韦叡/拱戍','韦公持节',48,2,3,{shield:.22,heal:.1,cleanse:true});
aid('427段韶/拱戍','临机固守',50,2,3,{...guard(.14,24),cooldownReduction:5});
aid('671孟珙/拱戍','联城互援',54,2,4,{shield:.16,heal:.09});
aid('526张巡/坚城','睢阳死守',32,2,3,{...guard(.23,30),requiresWounded:true});
aid('681戚继光/布阵','鸳鸯成阵',32,2,3,{...guard(.14,24),cleanse:true,intent:14});

export const COMBAT_TACTICS={...TACTIC_DESIGNS,...S11_TACTICS};
