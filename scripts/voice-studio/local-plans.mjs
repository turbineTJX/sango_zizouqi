import {cast,defaults,events,packPlan} from './engine.mjs';
import {leadPlans} from './lead-roles.mjs';
import {roles} from './roles.mjs';

// Each row runs from measured to forceful delivery. The six signature cues
// (including near and battle) come from the individual script in roles.mjs.
const cues={
 order:'依次而进，勿乱阵势！|先听号令，再行动！|诸位，依计行事！|听令行事，切勿冒进！|各归其位，听我指挥！|号令既出，不得迟疑！|将士们，听令！|列好阵势，跟上！|看我的手势，进！|齐步向前，不许掉队！|全军听令，动手！|都跟我上！',
 heal:'先把伤者安顿好。|快去照料伤卒！|救人要紧！|将伤兵带去歇息。|让伤者先退！|诸位搭把手，救人！|照应伤员，动作快！|护住受伤的弟兄！|扶好同袍，再整队！|伤了的，先歇口气！|抬下去，快救人！|快，救咱们的弟兄！',
 rout:'稳住，尚有余地。|莫慌，先收拢兵力！|心不可乱，听我号令！|守住阵势，还有机会！|诸位，沉住气！|拢住队伍，莫要走散！|众军莫乱，靠过来！|阵脚稳住，听我调度！|别慌，我在这里！|散开的，快归队！|谁都不许乱跑！|慌什么，站住！',
 retreat:'暂退一步，再寻良机。|见好便收，退！|徐徐而退，勿相践踏！|不可恋战，退下！|依次撤回，留心身后！|鸣金收兵！|彼此照应，撤离！|护住同袍，退兵！|各队后撤，快！|跟我撤，别回头！|先撤，改日再战！|走，别在这里耗着！',
 victory:'诸位用心，方有此胜。|幸不辱命，此阵已胜。|今日之功，当归将士。|此番得胜，不可自满。|取胜不易，辛苦了。|胜负已分，整队！|这一仗，诸军有功！|胜了！好好犒劳将士。|打得好，诸位辛苦！|好！赢得痛快！|这一阵，咱们赢了！|哈哈，痛快！',
 defeat:'此败当记，下次再争。|是我思虑不周。|败在何处，须仔细想想。|谋有疏漏，来日再战。|我自领过，先收拢人马。|胜败有时，不能气馁。|这一仗，我有责任。|今日失利，他日再争。|败了，整军再来！|输了这阵，没输胆气！|可惜，差了一步！|这笔账，往后再算！',
 draw:'一时难分高下。|胜负未决，再作打算。|彼此相持，先罢兵吧。|此局未分胜负。|暂且收兵，容后再议。|今日未分高下，整队。|势均力敌，收兵！|未见胜负，先歇息。|难得对手，改日再战！|这仗打平了，走！|今日平手，来日见！|没分出高下，再会！',
 march:'按原定路程出发。|依序开拔。|时候已到，启程。|传令，全军开拔！|各部依次出发！|整军上路！|诸位，动身！|结队而行，出发！|前队引路，走！|跟上脚步，快！|说走就走，动身！|弟兄们，跟我走！',
 complete:'受托之事，已办妥当。|诸事已毕，前来复命。|幸不负所托。|事情已经办好，请过目。|所命之事，现已办妥。|任务已毕，特来复命。|大事已成，敬请查验。|已如期办妥。|办好了，请主公查验。|妥了，一切顺当。|我回来了，差事办完了！|办妥了，放心吧！',
 discovered:'访得一位贤才，可否一见？|有才之人，当以礼相待。|此人颇有才干，请主公留意。|新访得一人，有可用之才。|遇到一位能人，特来举荐。|发现一位贤士，请主公定夺。|此人才干不俗，值得一见。|有人可荐，请主公过目。|寻到人才了，请看！|我遇上一位有本事的！|这回有位能人，值得一请！|好消息，找着人才了！',
 recruit:'蒙此厚待，愿效微劳。|愿尽所学，略助一臂。|承蒙赏识，愿与诸君共事。|愿献所长，听候差遣。|今日起，愿为主公效力。|愿竭尽心力。|得此知遇，自当尽力。|愿与诸位共赴艰难。|从今往后，并肩作战！|好，从此同心协力！|算我一个，绝不含糊！|好，咱们一起干！',
 scout:'所探虚实，已写在这里。|敌情已明，容我细禀。|此行所见，请主公过目。|探得军情，特来回报。|探报在此，请看。|敌军动向已有眉目。|前方消息，已核实了。|军情探明，前来复命。|前方有信，主公请看！|我看清了，军报在此。|敌情摸清了，全在这里！|探过了，听我说！',
 'ruler-acknowledge':'此事可行，照议办理。|准了，妥善安排。|依此议办吧。|此议甚好，就这样办。|传令，依计而行。|我意已定，立即施行。|准，速去办理。|便照此策行事。|好，就这么定了！|动身吧，别误了事。|依你，快去！|说定了，马上办！',
 'ruler-complete':'辛苦诸位，且去歇息。|有劳了，做得妥当。|此事办得周全。|不负所望，多谢诸位。|诸位有功，我记下了。|办得好，记功。|好，功不可没。|辛苦了，此功当赏！|果然办得漂亮！|利索！我没看错人。|好样的，辛苦了！|干得好，重赏！',
 'ruler-discovered':'贤才难得，当诚心相请。|备好礼数，容我相迎。|此人可用，请来一叙。|既有贤才，不可怠慢。|把此人的事迹说给我听。|请这位贤士来见我。|备礼相邀，不可轻慢。|有此人才，快请来。|快去请，我要亲自见见。|好，带我去见他。|有能人？快快有请！|我去会会这位高人！',
 'ruler-scout':'取军报来，我细看。|把所见所闻细细道来。|召诸位来，共议军情。|这份军情，还须细察。|呈上军报，我来定夺。|军报留下，召诸将来。|把最新的消息报上来。|传诸将，军议！|军情如何，快讲！|给我看看前方的消息。|探到什么了？说！|快把军报拿来！',
 'acknowledge-alt':'此事我会仔细斟酌。|承命，容我前去。|敬领此命。|此行定当尽心。|即刻照办。|不敢怠慢，谨领命。|末将遵令。|这一趟，必尽全力。|领命，我去去就回！|我去，尽管放心！|好，马上就去！|得令，看我的！',
 'ruler-acknowledge-alt':'此事就托付诸位了。|就按方才所议去办。|这番安排正合我意。|好，有劳诸君了。|发下令去，按期办妥。|此事由我做主。|照令执行，不得有误。|不用再议，去办。|说得好，照办！|这事我准了。|别等了，就这么办！|好，干脆些！',
 'complete-alt':'所嘱之事，已一一办完。|此行已毕，谨来回禀。|事情了结，请放心。|差事办妥，请主公过目。|已依吩咐办妥。|事情顺利，特来交令。|今来交令，幸不辱命。|主公，事情办完了。|回禀主公，办成了！|这一趟，没白跑！|主公请看，妥了！|成了，没误事！',
 'ruler-complete-alt':'此事既成，诸位暂歇。|辛劳之处，我都知晓。|甚好，有劳诸君。|诸位果然不负所托。|办得稳妥，退下歇息吧。|记下此功，论功行赏。|很好，回去歇息吧。|这份功劳，决不会忘。|辛苦了，办得漂亮！|好，这就对了！|这事办得干脆！|漂亮！当赏！',
 'start-alt':'看准时机，方可交锋。|诸位务必沉着应战。|计议已定，进军！|全军戒备，迎敌！|听我指挥，准备交锋！|结阵，迎战！|诸军奋勇，向前！|合力迎敌，进！|随我一同杀过去！|打起精神，出战！|都跟紧我，冲啊！|来，痛快打一场！',
 'tactic-alt':'机不可失，出手！|此时正合，进击！|依计而行，就在此刻！|攻其无备！|合力一击，进！|看准了，动手！|全力出击！|一鼓作气，破！|快，莫让他躲开！|来，接招！|就是现在，打！|看我这一手！',
 'ruler-acknowledge-rare':'此事若成，先给诸位记一功。|案上的笔墨，总算派上用场了。|诸位想到一处去了。|此事议到这里，茶也该凉了。|不必多写，记下要紧的。|说到就要做到，从我开始。|办妥之后，我要听个仔细。|一言既出，谁也不许反悔。|我倒想看看，谁办得最快。|这件事，办好了咱们再喝一杯。|就这么定，省得我再说一遍。|还站着做什么，出发！'
};
const options=Object.fromEntries(Object.entries(cues).map(([k,v])=>[k,v.split('|')]));

function rolePlan(row){
 const [id,name,age,pitch,texture,pace,notes,near,battle,tactic,reply,challenge,flourish]=row;
 const person=cast.find(o=>o.id===id);
 if(!person||person.name!==name||row.length!==13)throw Error('Invalid role '+id);
 const c={...defaults(id),source:'design',age:Number(age),pitch,texture,pace,notes:notes+'。',near,battle};
 const lines={acknowledge:near,start:battle,tactic,'acknowledge-rare':reply,'start-rare':challenge,'tactic-rare':flourish};
 const used=new Set(Object.values(lines).map(canonical));
 const offset=({1:0,2:1,3:5,4:8})[person.personality];
 for(const [key,phrases] of Object.entries(options)){
  let hash=0;
  for(const ch of id+':'+key)hash=(Math.imul(hash,31)+ch.charCodeAt(0))>>>0;
  const n=offset+hash%4;
  for(let i=0;i<phrases.length;i++){
   const text=phrases[(n+i)%phrases.length];
   if(used.has(canonical(text)))continue;
   lines[key]=text;used.add(canonical(text));break;
  }
 }
 return packPlan(c,lines);
}
function canonical(text){return text.replace(/[\s，。！？、…,.!?]/g,'');}
export function productionPlans(sun){
 if(sun?.config.id!=='person-371'||sun.format!=='sango.pack/1')throw Error('Missing selected Sun Ce package');
 const plans=[packPlan(sun.config,sun.lines,sun.directions),...leadPlans(),...roles.map(rolePlan)];
 if(plans[0].key!==sun.key||new Set(plans.map(p=>p.config.id)).size!==cast.length||plans.length!==cast.length)throw Error('Roster mismatch');
 const clips=plans.flatMap(p=>p.clips);
 if(new Set(clips.map(c=>c.ref)).size!==events.length*cast.length||new Set(clips.map(c=>c.id)).size!==clips.length)throw Error('Duplicate clip');
 return plans;
}
