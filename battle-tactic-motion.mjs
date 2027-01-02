import {MOVES,UPGRADES,PERSONAL_UPGRADES} from './data/design/battle-branches.mjs';
// Visual vocabulary only. Both ranks share the movement, missile and contact
// clock. Only the label actually present on a receipt can request a flourish.
const groups = [
 // Ordinary, advanced, stroke, gesture, visible distinction for the design viewer.
 ['列阵','护阵','ranks','shield','枪盾收拢顶住正面，护阵时两翼的盾沿向内扣合。'],
 ['突刺','贯甲','thrust','strike','压枪直刺，贯甲时枪锋收成一点，溅出两列金属碎屑。'],
 ['震喝','怒喝','roar','control','抬身发力，短弧向前推出。怒喝有第二重分叉的声浪。'],
 ['整队','抚军','rally','support','散开的短旗重新对齐，抚军时青色旗带从两边收向中军。'],
 ['进军','奋进','march','support','军旗前倾，奋进时前后两列旗锋接续推进。'],
 ['识破','破计','read','control','两片军简揭开，破计时简片向两侧折开，露出斜切金痕。'],
 ['横扫','荡军','sweep','strike','戟刃从侧面横扫。荡军的回刃贴地卷起一扇尘土。'],
 ['架盾','盾墙','shield','shield','单盾上举迎敌，盾墙时两面侧盾从左右并入。'],
 ['裂甲','摧坚','chop','strike','举戟下劈，摧坚时刃口压出分叉的金属裂纹。'],
 ['立垒','坚垒','palisade','shield','木桩依次竖起，坚垒再横架两道加固木梁。'],
 ['乱阵','乱军','disorder','control','短旗向两侧倾倒，乱军时旗影交错，断带四散。'],
 ['合围','围歼','pincer','control','两路锋刃从两侧收合，围歼时另一对斜锋同时封口。'],
 ['冲阵','破阵','charge','charge','战马压低枪尖，蹄下扬尘。破阵时骑列收成楔形，撞点向两侧分开。'],
 ['追斩','掩杀','pursuit','strike','俯身顺势斜斩，掩杀时刀背拖出一长一短两道交错刃光。'],
 ['突围','横冲','breakout','strike','骑手扭腰向外横劈，横冲时刃光反向分开，扫出两侧空隙。'],
 ['驰援','解危','relief','support','蓝色护板由外向内合拢，解危时再架起斜向的第二层护板。'],
 ['扰后','断援','raid','control','短旗侧掠，断援时旗绳在中间崩开，两截向外弹走。'],
 ['截道','伏击','stakes','control','斜桩挡路，伏击时两排枪尖从地面交叉挑起。'],
 ['乱射','箭雨','rain','volley','弓兵仰射，箭簇走高弧。箭雨展开更宽的扇面，同一时刻落地。'],
 ['狙击','穿杨','aim','volley','弓手稳住单箭低弧直射，穿杨时箭尖亮起，破风线在落点收束。'],
 ['伏射','射马','low','volley','伏低贴地放箭，射马时低飞箭簇交错，蹄边扬起窄尘。'],
 ['火计','燎原','fire','fire','火矢引燃命中处，燎原时火舌沿地面往两侧铺开。'],
 ['振旅','振军','drum','support','一面令旗向上挑起，振军时两侧旗带随鼓点一同扬起。'],
 ['封谋','锁谋','seal','control','木简合拢，锁谋时两条封带交叉扣在简上。'],
 ['冲车','撞关','ram','charge','槌头后拉撞向城门，撞关时撞点沿木纹迸出长短木屑。'],
 ['投石','飞石','stone','volley','抛臂甩出一枚石弹，飞石拖出碎砾，落地掀起双侧尘浪。'],
 ['攒射','连珠','bolts','volley','两枚弩矢循窄线射出，连珠时双矢带着两股螺旋风痕合向一点。'],
 ['舷射','联射','broadside','volley','从船舷一线齐发，联射时前后两列弩矢交叉落水。'],
 ['艨冲','撞舰','wake','charge','船首切开水面，撞舰时两片船艏浪翻起白沫，撞点水花向外抛散。'],
];
const lookup=new Map();
for(const [base,advanced,stroke,kind,hint] of groups) {
  for(const label of [base,advanced]) lookup.set(label,Object.freeze({base,advanced,stroke,kind,hint,up:label===advanced}));
}
for(const [id,variant] of Object.entries(PERSONAL_UPGRADES)){
 const shared=lookup.get(MOVES[UPGRADES[id]].advanced);
 lookup.set(variant.advanced,Object.freeze({...shared,advanced:variant.advanced,hint:variant.bonus}));
}
// Diao Chan keeps the existing seal gesture and the timing of her base slot.
export function tacticMotion(event) {
  if(!event?.skill || event.ongoing || event.militaryOrder || event.combo || event.enchantment ||
     event.damageKind==='dot' || event.abilityKind==='trait' || event.phase==='cast') return null;
  // The library-only dispel called 破阵 uses a banner and has no cavalry route.
  if(event.label==='破阵' && event.visual==='banner') return null;
  return lookup.get(event.label)??null;
}

// Apply on top of the normal hand / weapon rig, before the foot solver.
// No root translation, hit reaction, status or additional attack is created.
export function articulateTactic(pose,motion,{ready,strike,weight,index,mounted,ranged}) {
  const {stroke,kind,up}=motion;
  const strength=up?1.22:1;
  const press=strength*strike, prepare=strength*ready;
  if(kind==='shield'){
    pose.bodyDrop-=.064*prepare; pose.bodyX+=.13*prepare;
    pose.arms[0].x-=.53*prepare; pose.forearms[0]-=.22*prepare;
    pose.weaponTilt+=.94*ready;pose.headX-=.08*ready;
  }else if(stroke==='charge' || stroke==='thrust'){
    pose.bodyX+=.12*prepare;pose.arms[1].x-=.28*prepare;
    pose.weaponTilt+=.43*(ready-strike)+.08*press;
    pose.bodyForward+=.09*press;
    if(mounted)pose.bodyDrop-=.055*weight;
    if(up && stroke==='charge')pose.bodyForward+=(index===0?.095:-.06)*strike;
  }else if(stroke==='sweep'||stroke==='breakout'||stroke==='pursuit'){
    pose.bodyY+=.37*press-.18*prepare;
    pose.arms[1].y+=.43*press;pose.arms[1].z+=(stroke==='pursuit'?-.42:.2)*press;
  }else if(stroke==='chop'){
    pose.arms[1].x-=.68*(prepare-press);pose.bodyX+=.18*press;
  }else if(ranged && (kind==='volley'||kind==='fire')){
    const angle=stroke==='rain'?-.34:stroke==='low'?.18:stroke==='fire'?-.2:-.03;
    pose.weaponTilt+=angle*prepare;pose.headX+=angle*.4*ready;
    pose.arms[0].x+=angle*prepare;
    if(stroke==='low')pose.bodyDrop-=.11*prepare;
    if(stroke==='aim')pose.bodyY-=.18*prepare;
  }else if(kind==='support' || kind==='control'){
    pose.arms[1].x-=.55*prepare-.68*press;
    pose.weaponTilt+=.48*press;pose.flag+=.15*press;
    pose.bodyX+=(stroke==='roar'?-.19:.12)*press;
    pose.headX-=.1*press;
  }
}
