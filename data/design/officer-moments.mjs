// A single opportunity per officer per battle, on their own learned upgrade.
// Keys are stable officer IDs, never a campaign, player side or translated name.
export const FURY_STEPS=8,CONTROL_STEPS=10,FIRE_POWER=12,FIRE_LIMIT=7;
export const FURY_PERCENT=90;
export const MOMENTS=[
 {kind:'fire',officers:['person-246','person-603'],move:'wildfire',bonds:['bondWind'],
  text:`东风 5，领弓弩或战船。燎原落点内至少有三支可受击的敌军时，引燃整个锁区，最多 ${FIRE_LIMIT} 队同时受到 ${FIRE_POWER*100}% 谋略伤害。`},
 {kind:'control',officers:['person-447','person-226','person-290'],move:'silencePlan',bonds:['bondAmbush','bondMinister'],
  text:`奇兵 4 或王佐 5，领弓弩或战船。锁谋同时命中至少两队，使其混乱 ${CONTROL_STEPS} 回合，随机走位，无法攻击、施法或拦截。坚定和明镜仍可克制。`},
 {kind:'fury',officers:['person-661'],move:'breakout',bonds:['bondMight'],requires:{bondRider:4},
  text:`猛将 5、骑将至少 4，领近战骑兵。横冲命中后发动无双 ${FURY_STEPS} 回合，普攻威力翻倍，间隔缩至 1 回合，直接减伤 ${FURY_PERCENT}%。仍会被控制。`},
 {kind:'cut',officers:['person-99'],move:'pursuitCut',bonds:['bondMight'],
  text:'猛将 5，领近战骑兵。用掩杀追击眩晕、混乱、破甲或封技的敌军。'},
 {kind:'charge',officers:['liao'],move:'rush',bonds:['bondAmbush'],
  text:'奇兵 4，率近战骑兵从首发最上或最下两行出击。破阵连续推进至少两格后击中弓弩。'},
 {kind:'arrow',officers:['person-186'],move:'snipe',bonds:['bondArcher'],
  text:'弓将 6，领长弓兵，身边无敌军。穿杨命中至少五格外的目标。'}
];
export const DUEL_KINDS=['cut','charge','arrow'];
export const STRIKE_TEXT='主目标现役不多于本队时，可一击溃敌。护盾、攻坚掩护、减伤状态、分担和保命仍有效。';
export const MOMENT_BY_OFFICER=Object.fromEntries(MOMENTS.flatMap(m=>m.officers.map(id=>[id,m])));
export const momentText=m=>m.text+(DUEL_KINDS.includes(m.kind)?STRIKE_TEXT:'')+'每战限一次。';
export const bondMoments=id=>MOMENTS.filter(m=>m.bonds.includes(id)||m.requires?.[id]);
