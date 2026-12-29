// Only these historical rulers count. A faction key or a display name can
// survive a succession, a vacancy, or refer to an unrelated officer.
const sun=x=>['person-366','person-371','person-368'].includes(x.lord);
const liu=x=>x.lord==='person-636';
const cao=x=>x.lord==='cao';
const label=e=>e.name||e.site||e.id;

// Jing and the middle/lower Yangtze form one observation area. Include the
// river approaches explicitly, rather than every inland city in Yangzhou.
const yangtze=new Set('柴桑 寻阳 庐江 建业 京口 广陵 九江港 皖口港 芜湖港 陆口港 虎林港 曲阿港 江都港 濡须港 鄱阳港'.split(' '));
const inTheater=e=>['荆北','荆南'].includes(e.province)||yangtze.has(e.site);

// The map assigns river terrain to a port or a water route. A land
// approach to the same port is still a land battle. Never infer terrain
// from the title, a ship, a city near water or an alliance.
const riverBattle=e=>e.kind==='field'&&e.terrain==='river'&&!!e.site&&inTheater(e);

function tacticalResult({battle:e,sun,liu,enemy},b,through){
 const unknown={outcome:'unknown',end:null,reason:null};
 // The primary battle report names a tactical side. Match the actual flags
 // before applying its result to the contingents observed in the replay.
 const side=e.sides.findIndex(group=>group.includes(sun));
 if(!b||b.day!==e.startedDay||b.sides?.[1-side]!==enemy.faction||
    ![sun.faction,liu.faction].includes(b.sides[side]))return unknown;
 if(b.end==null||b.end>through)return {...unknown,outcome:'ongoing'};
 if(!Number.isInteger(b.end)||b.end<e.day)return unknown;
 const result={end:b.end,reason:b.reason??null};
 if(b.winner===null)return {...result,outcome:'draw'};
 if(!b.winner||!b.lords||b.lords[0]===b.lords[1]||!b.lords.includes(b.winner))return {...result,outcome:'unknown'};
 return {...result,outcome:b.lords[side]===b.winner?'allies':'cao'};
}

export function coalitionEvidence(report){
 const startDay=report.startDay??1,end=report.elapsed+startDay-1;
 const joint=[],parallel=[],together=new Set();
 for(const e of report.coalitions??[]){
  if(e.day<startDay||e.day>end||together.has(e.id))continue;
  const side=e.sides.findIndex(group=>group.some(sun)&&group.some(liu));
  if(side<0)continue;
  const a=e.sides[side].find(sun),b=e.sides[side].find(liu),enemy=e.sides[1-side].find(cao);
  if(!enemy||new Set([a.faction,b.faction,enemy.faction]).size!==3)continue;
  const aid=[a,b].find(x=>x.aid?.enemy===enemy.faction&&x.aid.recipient===(x===a?b:a).faction);
  joint.push({battle:e,sun:a,liu:b,enemy,aid});
  together.add(e.id);
 }
 // Independent contacts count only when the same live agreement covered
 // both. No distant fronts, unrelated wars or reusing a joint battle.
 const contacts=(report.fronts??[]).filter(e=>e.day>=startDay&&e.day<=end&&!together.has(e.id)&&
  inTheater(e)&&cao(e.enemy)&&e.enemy.faction===e.term.enemy&&(sun(e.actor)||liu(e.actor)))
  .sort((a,b)=>a.day-b.day);
 const used=new Set();
 for(const a of contacts){
  if(used.has(a.id))continue;
  const b=contacts.find(b=>!used.has(b.id)&&b.id!==a.id&&b.day>=a.day&&b.day-a.day<=90&&
   sun(a.actor)!==sun(b.actor)&&a.enemy.faction===b.enemy.faction&&a.term.contract===b.term.contract&&
   a.term.clause===b.term.clause&&a.term.kind===b.term.kind&&
   (a.term.from===a.actor.faction&&a.term.to===b.actor.faction||a.term.from===b.actor.faction&&a.term.to===a.actor.faction));
  if(!b)continue;
  used.add(a.id);used.add(b.id);
  parallel.push([a,b]);
 }
 const battles=new Map((report.battles??[]).map(b=>[b.id,b]));
 const river=joint.filter(x=>riverBattle(x.battle)).map(x=>({...x,...tacticalResult(x,battles.get(x.battle.id),end)}));
 return {joint,parallel,river};
}

export function coalitionEvents(report,date){
 // Earlier recordings did not retain army-level evidence. Do not label
 // missing observation as a negative result.
 if(!report.coalitions||!report.fronts)return [];
 const {joint,parallel,river}=coalitionEvidence(report);
 const describe=({battle:e,sun,liu,aid})=>{
  const support=aid?'，'+aid.ruler+'出援'+(aid===sun?liu:sun).ruler:'';
  return date(e.day)+label(e)+'，'+sun.ruler+'与刘备同侧投入战斗，共抗曹操'+support+'。';
 };
 const contact=e=>date(e.day)+e.actor.ruler+'参加'+label(e);
 const separate=([a,b])=>contact(a)+'，'+contact(b)+'。双方在同一份对曹'+
  (a.term.kind==='deploy'?'出援任务':'同盟')+'有效期内分别接战，相隔'+(b.day-a.day)+'天。';
 const water=({battle:e,sun,enemy,outcome,end,reason})=>{
  const result={allies:'孙刘联军战术胜利',cao:'曹军战术胜利',draw:'双方无胜负',ongoing:'仍在交战',unknown:'未留可核实的战果'};
  return date(e.day)+e.site+'水战，'+sun.ruler+'与刘备同侧对抗'+enemy.ruler+'。'+
   (end?date(end):'')+result[outcome]+(reason?'（'+reason+'）':'')+'。';
 };
 const event=(name,rows,describe,missing)=>({name,status:rows.length?'发生':'未观测',
  detail:rows.length?rows.map(describe).join(''):missing});
 return [
  event('孙刘共同对曹作战',joint,describe,'未见孙氏和刘备的实际部队在同一场战斗、同一时刻同侧对抗曹操。'),
  event('孙刘同期协同抗曹',parallel,separate,'未见双方在同一份有效对曹同盟或出援任务下，90 天内分别在荆州及长江沿线对曹接战。'),
  event('孙刘水战抗曹',river,water,'未见孙刘同侧对曹作战中，战场为荆州及长江沿线港口或水道的水战。')
 ];
}
