// Playable examples. This module is never loaded by either army planner.
import guan from './lineups/guan.mjs';
import cao from './lineups/cao.mjs';
import kong from './lineups/kong.mjs';
import sima from './lineups/sima.mjs';
import {sideCell} from '../hex-grid.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {defaultCustomBattle,swapCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {planBattleCouncilsAI,deployUnit,reserveDeploymentUnit} from '../engine.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {chooseBattleFormation} from '../battle-formations.mjs';

const types={枪:'baier',戟:'greatHalberd',骑:'tigerCavalry',弩:'crossbow',弓:'longbow'};
const officers=new Map(OFFICER_CATALOG.map(u=>[u.name,u.id]));
// Six starters in deployment order, then two reserves. Last two digits of a
// starter are zero-based column and row, matching deployUnit.
export function parseLineupRoster(text){
 return text.split(' ').map((slot,i)=>{
  const [name,type,amount,cell]=slot.split('/');
  const id=officers.get(name);
  if(!id||!types[type]||!(Number(amount)>0)||(i<6?!/^[0-4][0-7]$/.test(cell):cell!==undefined))throw Error('阵容配置有误 '+slot);
  return {name,id,type:types[type],troops:Number(amount)*1000,...(cell?{x:+cell[0],y:+cell[1]}:{})};
 });
}
export const opponent=parseLineupRoster('袁绍/枪/4.5/43 颜良/骑/6/40 文丑/骑/5/41 张郃/枪/4.5/42 沮授/弩/3/32 田丰/弓/3/33 审配/弩/2 高览/戟/2');
const groups=[];
function group(id,name,core,idea,weakness,roster,form,roles,orders,focus){
 const line={id,name,core,idea,weakness,roster:parseLineupRoster(roster),form,roles,orders,focus};
 const variants=[];
 groups.push({id,name,core,idea,weakness,variants});
 return (key,title,tip,changes={})=>{
  const {replace={},cells,...extra}=changes;
  const roster=line.roster.map((u,i)=>{
   const [name=u.name,type,amount]=replace[u.name]?.split('/')||[];
   const xy=cells?.split(' ')[i];
   return {...u,name,id:officers.get(name),type:type?types[type]:u.type,troops:amount?Number(amount)*1000:u.troops,
    ...(xy?{x:+xy[0],y:+xy[1]}:{})};
  });
  variants.push({...line,...extra,roster,key,title,tip});
 };
}

const sworn=group('tao','桃园突阵','刘备、关羽、张飞','刘备与张飞各给关羽补一点猛将。关羽骑兵靠掩杀收割，张飞怒喝压住围上来的敌军，刘备从张飞正后方跟进抚军。','先逼退薄兵刘备，猛将会失去一档。把枪兵摆在关羽直冲的路线上。',
 '关羽/骑/8/43 张飞/枪/6/42 刘备/枪/1/32 赵云/枪/4/44 诸葛亮/弩/4/33 庞统/弓/3/34 王平/弩/2 吴懿/枪/2','wedge',[1,4],'fortify disrupt','张飞');
sworn('tao','关羽主攻','把仅一千人的刘备留在首发。张飞开盾护中路，关羽和张飞占锋矢前锋。');
sworn('tao-wall','张飞主扛','把两千兵从关羽移给张飞，让关羽从上翼切入。',{replace:{关羽:'关羽/骑/6',张飞:'张飞/枪/8'},cells:'41 43 33 44 32 34'});
sworn('tao-cheap','陈到代赵云','陈到也能护阵。保住三兄弟的猛将，失去满枪将和满血路，给关羽留上翼。',{replace:{赵云:'陈到'},cells:'41 43 33 44 32 34'});
sworn('tao-archer','黄忠代庞统','长弓穿杨压后排，黄忠还能补一点猛将。让关羽从上翼走，降低对刘备在场的依赖。',{replace:{庞统:'黄忠'},cells:'41 43 33 44 32 34'});
sworn('tao-music','跨势力斩将','关羽集中一万四千兵。张飞改大戟士用裂甲，蔡琰和二乔让首轮普通战法再奏。用攻心压关羽身旁的敌人。',{
 replace:{关羽:'关羽/骑/14',张飞:'张飞/戟/4',刘备:'刘备/枪/2',赵云:'蔡琰/弩/2',诸葛亮:'大乔/弩/2',庞统:'小乔/弩/2',王平:'宋宪',吴懿:'侯成'},
 cells:'43 42 44 33 32 34',roles:[0,1],orders:'disrupt fortify',focus:'关羽'
});

const family=group('family','关家枪阵','关羽、姜维、关平、关兴','关羽放弃骑兵掩杀，改领白毦兵。关羽和姜维各两点枪将，关平和关兴各一点。枪阵近身缴械，两格内自动齐刺。','不要挤进两格内。用远射打薄弱的一翼，让枪将掉点。',
 '关羽/枪/8/46 关平/枪/4/43 关兴/戟/1/44 关索/枪/4/47 姜维/枪/6/42 周仓/枪/3/41 关统/枪/2 关彝/弩/2','wedge',[0,4],'disrupt swift','关家');
family('family','六点齐刺','关兴只有一千兵，带戟仍能补足枪将。让关羽和关索并肩接战，攻心优先控他们身边的敌人。');
const junior={关兴:'关统',关统:'关兴'};
family('family-broken','照搬失手','关统与关兴互换首发和后备。开场只剩五点枪将，原站位容易被逐个击破。',{replace:junior});
family('family-wing','关统换翼','保留关统，把关羽移到中段，关索放最上翼，周仓退到姜维身后。无须强凑六点。',{replace:junior,cells:'42 41 43 40 44 34'});
family('family-restore','张苞补枪','同样让关统上阵，改用张苞接替周仓，补回第六点枪将。',{replace:{...junior,周仓:'张苞'}});

const dragon=group('dragon','卧龙护阵','诸葛亮、赵云','赵云白毦居中，护阵守住连弩诸葛亮。姜维和魏延在上下两侧，配合王平凑王佐。留住两支重兵等半兵恢复战法。','避免一窝蜂撞进枪阵，先集中火力清掉两侧的王佐同伴。',
 '赵云/枪/7/33 诸葛亮/弩/6/23 姜维/枪/4/32 魏延/枪/4/34 王平/弓/2/22 庞统/弓/3/24 关平/枪/2 马岱/骑/2','circle',[4,1],'disrupt heal');
dragon('dragon','后撤接敌','前排与后排都往后收一列，让敌方先走进阵前。诸葛亮锁谋，王平抚军安众。');
const forward='43 33 42 44 32 34';
dragon('dragon-rider','赵云转骑','前移一列，赵云带虎豹骑，改用驰援、突围，不再发动护阵。枪将点数保留，齐刺留给枪兵队友。',{cells:forward,replace:{赵云:'赵云/骑'}});
dragon('dragon-spear','诸葛亮转枪','把诸葛亮换成白毦，使用识破、整队、进军。放弃锁谋和火计，改由庞统接手火攻。',{cells:forward,replace:{诸葛亮:'诸葛亮/枪'}});
dragon('dragon-bolt','跨势力巧匠','黄月英、刘晔补足巧匠，配诸葛亮让全军穿盾射击。保留枪将，放弃满王佐。',{
 replace:{赵云:'赵云/枪/8',魏延:'关平/枪/3',王平:'黄月英/弩/2',庞统:'刘晔/弩/3',关平:'陈到',马岱:'王平/弓'},
 cells:forward,roles:[2,1],orders:'disrupt swift'
});

const bird=group('phoenix','翼德守火','张飞、庞统、法正','让敌人围住张飞的白毦兵，庞统在同排后面蓄燎原。张飞多目标怒喝有机会混乱，庞统保住兵力才能持续输出。','分开两翼，一侧牵住张飞，另一侧贴住庞统。金城能挡直伤，不能替你解除控制。',
 '张飞/枪/7/33 庞统/弩/9/23 赵云/枪/3/32 魏延/枪/3/34 诸葛亮/弩/2/22 法正/弩/2/24 关兴/枪/2 马良/弩/2','circle',[0,1],'fortify disrupt');
bird('phoenix','双枪护翼','赵云、魏延补满枪将。用金城汤池护住三枪和法师，烧完第一轮再看攻心落点。');
bird('phoenix-deep','退阵守火','遇夺招或双骑，把两列一起后撤两格。庞统守第一列，张飞、赵云、魏延在第二列接敌。等敌人压进来，用金城汤池护住接战的枪兵，再用攻心乱敌打断敌军蓄势。对付长弓时，退得太远会让前排白挨几轮箭。',{cells:'13 03 12 14 02 04'});
bird('phoenix-budget','平替守火','关平、陈到、马谡接替赵云、魏延、诸葛亮。仍由张飞和庞统分担前后排，枪将无法齐刺。',{replace:{赵云:'关平',魏延:'陈到',诸葛亮:'马谡'}});

const lu=group('lu','并州双骑','吕布、张辽、高顺','吕布和张辽放在上方两行，靠奇兵隐蔽接敌。高顺的攻坚护住中路。双骑贴住密集敌人后，猛将横扫、反扫和救伤才能一起发挥。','用枪兵方阵拦住吕布，让弓手在后面打。不要给他多队贴身反扫的机会。',
 '吕布/骑/10/41 张辽/骑/4/40 高顺/枪/5/43 陈宫/弩/3/33 貂蝉/弩/2/32 曹性/弩/2/31 侯成/枪/2 宋宪/弩/2','wings',[1,3],'swift disrupt','吕布');
lu('lu','吕布主攻','张辽在吕布外侧。疾风迅雷落在吕布身上，维持突进。中路用陈宫的攻心保护前排。');
lu('lu-center','吕布持戟守中','敌枪护中路时，吕布的一万兵改为大戟士接战，高顺护住后排。让张辽单骑走外侧。保留猛将近身反扫，放弃骑兵的横冲和绕后。',{replace:{吕布:'吕布/戟'},cells:'43 40 44 34 33 32'});
lu('lu-wall','高顺主扛','吕布让三千兵给高顺。贯甲得到两支弓弩掩护时，自己的盾量从六百提高到九百六十。',{replace:{吕布:'吕布/骑/7',高顺:'高顺/枪/8'}});
lu('lu-halberd','臧霸补线','曹性换成大戟士臧霸。保留四项满羁绊，用多一队近战换掉一队掩护弓弩。',{replace:{曹性:'臧霸/戟'}});

const fire=group('fire','周瑜再奏','周瑜、蔡琰、庞统','周瑜和蔡琰、乔氏凑音律，庞统和两位军师凑奇策。庞统带白毦扛线，给周瑜留出完整蓄势时间。普通战法首次再奏，奇策扩大打击区。','分散接敌，骑兵绕开庞统找周瑜。蓄势时打断他，或在落火前扑灭主目标身上的火。',
 '周瑜/弩/10/13 蔡琰/弩/2/12 大乔/弩/2/14 庞统/枪/4/23 陈宫/弩/4/22 郭嘉/弩/4/24 宋宪/弩/2 侯成/枪/2','circle',[0,5],'fireSignal reinforce');
fire('fire','奇策燎原','连弩周瑜居后，别把整队推到最前排。郭嘉振旅给周瑜补战意，留意开场第一发燎原。');
fire('fire-wait','留令再燃','保持原布阵，留住首令。周瑜开始燎原后，等两队敌军身上有火，点军略确认能重整燎原再下令。敌军分散、前排快守不住就提早铺火。',{waitForWind:true});
fire('fire-qiao','小乔代大乔','同一位置换小乔，音律仍满，不动其余五队。',{replace:{大乔:'小乔'}});
fire('fire-fa','法正代郭嘉','法正用振军，奇策、音律仍满。失去郭嘉的奇兵突入，改接攻心乱敌，东风也会掉点。',{replace:{郭嘉:'法正'},orders:'fireSignal disrupt'});

const charm=group('charm','倾国锁谋','貂蝉、陈宫、高顺','让貂蝉先策反重兵。等这一轮倒戈结束，陈宫控另一片，腾出两队给倾国。郭嘉叫张辽补位，奇兵满后锁谋还会破甲。','压住高顺或打断陈宫。已倒戈过的部队不会被重新选作新一轮的目标。',
 '貂蝉/弩/3/32 陈宫/弩/4/33 大乔/弓/6/40 高顺/枪/6/43 庞统/弓/4/31 郭嘉/弓/3/34 张辽/骑/3 侯成/枪/1','circle',[1,5],'disrupt reinforce','倾国');
charm('charm','大乔守中','用大乔的倾国点替代吕布的同阵点。高顺顶在第四行，等敌方重骑撞上来，陈宫争取一次锁住多队。');
charm('charm-lu','吕布冲翼','大乔换吕布，重新排弓弩。吕布补足倾国并切上翼，张辽入场后还能凑满猛将。',{replace:{大乔:'吕布/骑'},cells:'31 32 40 43 30 33'});
charm('charm-fire','倒戈接火','周瑜带连弩替庞统，收阵让高顺接敌。等首轮倒戈结束，郭嘉用奇兵突入叫张辽切后排。陈宫再用攻心压住一翼，留另一翼给貂蝉策反。',{replace:{庞统:'周瑜/弩'},cells:'12 13 14 23 22 24',orders:'reinforce disrupt'});

const wei=group('wei','魏武宿卫','典韦、许褚、曹操','典韦与许褚加上曹操同阵补点，开局获得全军共用大盾。荀彧、荀攸在后方凑王佐。护盾挡第一轮，金城接第二轮。','巧匠穿盾射击。集火最薄的王佐成员，别把火力平均分给即将回满战意的两支重兵。',
 '许褚/枪/7/43 典韦/戟/5/42 曹操/骑/4/40 夏侯惇/枪/5/32 荀彧/弩/2/33 荀攸/弩/3/34 曹仁/枪/2 李典/弩/2','circle',[2,4],'fortify heal','许褚');
wei('wei','双卫护军','先把荀彧排进首发，金城汤池以许褚为中心。夏侯惇用贯甲削盾，典韦在旁扫击。');
wei('wei-bow','夏侯渊远射','夏侯渊换下夏侯惇，长弓在典韦后面找穿杨机会。保留虎卫、王佐。',{replace:{夏侯惇:'夏侯渊/弓'}});
wei('wei-budget','曹洪补位','曹洪拿白毦替夏侯惇，保留虎卫与王佐，少一手贯甲。',{replace:{夏侯惇:'曹洪'}});
wei('wei-intercept','宿卫封翼','双骑压我方下翼时，许褚和夏侯惇守第七、八行，让夏侯惇先接马超，典韦守内侧，荀攸退到枪后。双骑改走上翼就跟着换边。两翼同时来敌时，后排容易失守。',{cells:'46 45 36 47 35 37'});

const arrows=group('arrows','老将远射','黄忠、严颜、王平','黄忠三点、严颜两点、王平一点弓将。满档弓兵能越过射程追射友军正贴身接战的目标，蔡琰和二乔让普通战法第一次再奏。给黄忠留出四格以上的狙击距离。','用侧翼骑兵贴住弓手，先拆薄兵音律。若敌军会倒戈，主力射手也可能掉头。',
 '黄忠/弓/14/13 严颜/弓/4/12 王平/弓/2/14 蔡琰/弩/2/23 大乔/弩/2/22 小乔/弩/2/24 关平/弩/2 陈到/枪/2','wings',[1,2],'fortify heal','黄忠');
arrows('arrows','后排齐射','三名长弓放在第二列，三名连弩在前。严颜用金城汤池罩黄忠，王平随后救伤。别一开始就让骑兵贴身。');
arrows('arrows-ward','明镜护射','辛宪英、李典、张春华换下音律三人。李典站中间持枪，多两支长弓，借明镜应对普通控制。倒戈仍需另行提防。',{
 replace:{蔡琰:'辛宪英/弓',大乔:'李典/枪',小乔:'张春华/弓'},cells:'03 02 04 12 13 14'
});

for(const register of [guan,cao,kong,sima])register(group);
export const lineups=groups;
export const plans=groups.flatMap(g=>g.variants);
const entry=({id,type,troops})=>({id,type,troops,level:10,retreatAt:null});
export function lineupDraft(plan,seed=198198,rival=null){
 return {...defaultCustomBattle(),seed,terrain:'land',mapId:'plain-open',battleKind:'field',limit:480,shieldPercent:0,events:[],
   ownTroopBudget:30000,ownTeam:plan.roster.map(entry),enemyTeam:(rival?.roster??opponent).map(entry)};
}
function check(error){if(error)throw Error(error);}
export const counterPlan={
 roster:[1,2,0,3,4,5,7,6].map(i=>opponent[i]),roles:[3,2],form:'wedge',orders:'reinforce fortify'
};
export function prepareLineup(plan,seed,reverse=false,rival=null){
 const draft=lineupDraft(plan,seed,rival);
 const auto=generateBattle(reverse?swapCustomBattle(draft):draft);
 if(reverse)plan=counterPlan;
 planBattleCouncilsAI(auto.battle,[0,1]);
 const player=structuredClone(auto);
 arrangeLineup(player.battle,plan);
 return {auto,player};
}
export function arrangeLineup(b,plan,side=0){
 const r=plan.roster,armyId=b.sides[side].units[0].armyId;
 check(appointBattleRoles(b,armyId,{leader:r[plan.roles[0]].id,advisor:r[plan.roles[1]].id},side));
 check(chooseBattleFormation(b,armyId,plan.form,side));
 for(const u of r)check(reserveDeploymentUnit(b,u.id,null,side));
 for(const u of r.slice(0,6)){
  const {x,y}=sideCell(u,side);
  check(deployUnit(b,u.id,x,y,side));
 }
}
