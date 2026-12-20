// The casting pilots have dedicated 29-line scripts. The first two slots of
// the editor are shared with the full package (acknowledge and start).
import {defaults,events,packPlan,dialogue,plan} from './engine.mjs';
export function sunCePlan(){
 const c={...defaults('person-371'),battle:'将士们，随我冲！',
  battleDirection:'用激动、豪迈而急切的语气大声喊叫！二十四岁的青年男将军，战马已经冲出阵前，正向身后的军队高声呼喊，最后一个字铿锵有力，绝不轻声说话。标准普通话。'};
 const lines={...dialogue(plan(c)),order:'将士们，听我号令！',scout:'敌情已经探明，请主公过目。',draw:'这回未分胜负，收兵！','tactic-alt':'机会来了，动手！','ruler-acknowledge-alt':'我意已决，照办！'};
 const field='急切、激昂地大声喊出战场号令！二十四岁，爽朗年轻的男将军，向远处的士兵发令，声音坚定有爆发力，音量大，气息足，最后一个字有力收住。标准普通话。';
 return packPlan(c,lines,{order:field,'start-alt':field,'tactic-alt':field,tactic:field,draw:'年轻将领遗憾地叹一声，随后向远处大声喊出收兵二字。普通话，吐字清晰。'});
}
const leads=[
 ['person-186','Uncle_Fu',61,'低沉','沙砾','稳健','老将久历征战，嗓音浑厚略带沙感，脊背挺直，气力十足。笑意一闪便收。',[
  '老将还在，诸军随我！','可别眨眼，看准了！','听老夫号令，进！','先搭把手，救人！','小伙子们，站稳了！','慢慢退，别乱了阵！','哈哈，宝刀还利着呢！','这一阵，老夫记下了。','打得痛快，暂且收兵。','老夫领命。','跟上，可别叫我等！','事情办妥，不负所托。','瞧这后生，是块好料。','有用得着老夫的地方，只管说。','敌情都探清了，请看。','好，就依此议。','办得利索，辛苦了。','如此人才，得好生相待。','叫诸将来，听听军报。','这一趟，我去。','定了，趁早去办。','老夫跑这一趟，值了。','有功当赏，记上一笔。','谁说老将不能争先！','看准时机，出手！','别扶我，马呢？','就这么定，免得凉了这盏茶。','老夫在此，谁敢来战！','这一手，还没生疏！']],
 ['s11-505','Vivian',37,'中音','清亮','利落','女将沉稳英武，字头清亮，咬字紧实，不娇嗲，不拖长尾音。',[
  '众将士，随我迎敌！','抓住空隙，合力一击！','各队听令，齐进！','把伤员护下来！','稳住阵脚，我在这里！','护好同袍，撤！','此胜，当记在将士名下。','是我失算，再整旗鼓。','两军相持，先收兵吧。','领命，这就动身。','整队，出发！','所托之事，已办妥了。','访得一位贤才，请主公过目。','愿尽所能，与你并肩。','敌军动静，已查清楚。','就照此议行事。','诸位尽心了。','既是贤才，我当亲迎。','把军情说清，众将同听。','此事，请交由我。','传下去，务必办妥。','此行顺利，前来复命。','此事有功，理当嘉奖。','军令如山，向前！','听我一声，出击！','战袍未卸，正好再走一程。','要紧的事，我亲自过问。','这一阵，随我打个漂亮仗！','此刻不进，更待何时！']],
 ['jia','design',32,'中音','清朗','舒缓','清瘦青年谋士，音色透亮偏薄，尾音轻而有锋芒，常带看穿对手后的浅笑。',[
  '机不可失，此刻出兵！','正中下怀，动手！','听令，依计而行！','先保住人，再论胜负。','莫慌，还有转机！','不必恋战，撤！','果然，一如所料。','漏算了一步啊。','胜负未分，来日再看。','此事，我有把握。','动身，莫误了时机！','事情办成了，不出所料。','此人有些意思，值得一见。','承蒙知遇，愿献绵薄之力。','军情已明，请容我细说。','此议可行，去办吧。','做得好，省去不少周折。','有才之人，我倒想见见。','把军报展开，容我一观。','我正想走这一趟。','照此行事，不可声张。','交代的事，已经有了结果。','辛苦了，且去歇息。','时机到了，进兵！','破绽已现，出击！','酒且温着，我去去就回。','这一步，倒和我想到一处了。','诸君，且看这局如何收场！','这一着，可猜到了？']]
];
export function leadPlans(){
 return leads.map(([id,source,age,pitch,texture,pace,notes,texts])=>{
  if(texts.length!==events.length)throw Error('Incomplete script '+id);
  const lines=Object.fromEntries(events.map((e,i)=>[e.key,texts[i]]));
  const c={...defaults(id),source,age,pitch,texture,pace,notes,near:lines.acknowledge,battle:lines.start};
  const changes={};
  if(source!=='design'){
   const field=notes+'面向远处全军大声喊出命令，声音洪亮，动作词重读，气息有力贯穿到句尾！标准普通话。';
   c.battleDirection=field;
   for(const e of events)if(['order','tactic','march','rout','retreat','heal','start'].includes(e.event)&&e.key!=='start')changes[e.key]=field;
  }
  return packPlan(c,lines,changes);
 });
}
