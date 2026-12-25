// A single opportunity per officer per battle, on their own learned upgrade.
// Keys are stable officer IDs, never a campaign, player side or translated name.
// The first benefit comes from the formation. The other two depend on
// conditions already present at impact, before this move applies any effects.
export const FIRE_LIMIT=7;
export const GRADES=[
 {name:'一档',fire:180,control:2,troops:100,strike:15,fury:{steps:3,percent:25,attack:15,interval:80}},
 {name:'二档',fire:320,control:4,troops:150,strike:40,fury:{steps:4,percent:45,attack:35,interval:60}},
 {name:'三档',fire:600,control:7,troops:200,strike:100,fury:{steps:6,percent:80,attack:60,interval:null}},
];
const series=pick=>GRADES.map(pick).join('／');
export const furyProfile=ward=>ward?.sourceTactic==='breakout'?GRADES.find(g=>g.fury.percent===ward.percent)?.fury:undefined;
export const furyText=f=>'普攻威力 +'+f.attack+'%，间隔'+(f.interval?'缩短 '+(100-f.interval)+'%':'缩至 1 回合');
export const MOMENTS=[
 {kind:'fire',officers:['person-246','person-603'],move:'wildfire',bonds:['bondWind'],
  text:`东风 5，领弓弩或战船。燎原落点内至少三队可受击时，最多 ${FIRE_LIMIT} 队各受 ${series(g=>g.fire+'%')} 谋略伤害。命中前已有两队灼烧升二档，至少三队灼烧且其中一队已叠两层升三档。`},
 {kind:'control',officers:['person-447','person-226','person-290'],move:'silencePlan',bonds:['bondAmbush','bondMinister'],
  text:`奇兵 4 或王佐 5，领弓弩或战船。锁谋同时命中至少两队，混乱 ${series(g=>g.control)} 回合。至少两队被我方近战贴住升二档，其中已有破甲者升三档。混乱时随机走位，无法攻击、施法或拦截。坚定和明镜仍可克制。`},
 {kind:'fury',officers:['person-661'],move:'breakout',bonds:['bondMight'],requires:{bondRider:4},
  text:`猛将 5、骑将至少 4，领近战骑兵。横冲命中后发动无双。命中前每满足一项升一档。① 自身已有疾风迅雷的突进。② 同时命中至少两队，或命中已眩晕、混乱、破甲、封技的敌军。仍会被控制。\n${GRADES.map(({name,fury:f})=>name+'　'+f.steps+' 回合，直接减伤 '+f.percent+'%，'+furyText(f)).join('。\n')}。`},
 {kind:'cut',officers:['person-99'],move:'pursuitCut',bonds:['bondMight'],
  text:'猛将 5，领近战骑兵。用掩杀追击眩晕、混乱、破甲或封技的敌军。三档另需目标已有至少两种上述异常。'},
 {kind:'charge',officers:['liao'],move:'rush',bonds:['bondAmbush'],
  text:'奇兵 4，率近战骑兵从首发最上或最下两行出击。破阵连续推进至少两格后击中弓弩。三档另需推进满三格。'},
 {kind:'arrow',officers:['person-186'],move:'snipe',bonds:['bondArcher'],
  text:'弓将 6，领长弓兵，身边无敌军。穿杨命中至少五格外的目标。三档另需相距至少六格。'}
];
export const DUEL_KINDS=['cut','charge','arrow'];
export const STRIKE_TEXT=`本队现役达到主目标的 ${series(g=>g.troops+'%')} 时，对主目标的战法伤害分别提高 ${series(g=>g.strike+'%')}。三档须同时满足额外条件。伤害足够才会一击溃敌，护盾、减伤和分担仍有效。`;
export const MOMENT_BY_OFFICER=Object.fromEntries(MOMENTS.flatMap(m=>m.officers.map(id=>[id,m])));
export const momentText=m=>m.text+(DUEL_KINDS.includes(m.kind)?STRIKE_TEXT:'')+'每战限一次。';
export const bondMoments=id=>MOMENTS.filter(m=>m.bonds.includes(id)||m.requires?.[id]);
