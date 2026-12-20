import {OFFICER_BY_ID,BASE_OFFICER_CATALOG} from './officer-catalog.mjs';
import {OFFICER_CHARACTER_VOICES} from './officer-character-voices.mjs';
import {NAMED_VOICE_ROSTER,namedVoiceId} from './officer-voice-roster.mjs';

// Presentation only. Gender and the recorded personality determine delivery,
// independently of force, intellect, faction and game randomness.
export const VOICE_PROFILES={
 "male-timid": {
  "gender": "male",
  "personality": "timid",
  "rate": 1.04,
  "pitch": 1,
  "preferredVoices": [
   "Yunxi",
   "Yunyang",
   "Kangkang"
  ]
 },
 "male-calm": {
  "gender": "male",
  "personality": "calm",
  "rate": 1.06,
  "pitch": 1,
  "preferredVoices": [
   "Yunxi",
   "Yunyang",
   "Yunjian",
   "Kangkang"
  ]
 },
 "male-bold": {
  "gender": "male",
  "personality": "bold",
  "rate": 1.08,
  "pitch": 1,
  "preferredVoices": [
   "Yunyang",
   "Yunjian",
   "Yunxi",
   "Kangkang"
  ]
 },
 "male-rash": {
  "gender": "male",
  "personality": "rash",
  "rate": 1.12,
  "pitch": 1,
  "preferredVoices": [
   "Yunjian",
   "Yunfeng",
   "Yunxi",
   "Kangkang"
  ]
 },
 "female-timid": {
  "gender": "female",
  "personality": "timid",
  "rate": 1.04,
  "pitch": 1,
  "preferredVoices": [
   "Xiaoxiao",
   "Xiaoyi",
   "Yaoyao",
   "Huihui"
  ]
 },
 "female-calm": {
  "gender": "female",
  "personality": "calm",
  "rate": 1.06,
  "pitch": 1,
  "preferredVoices": [
   "Xiaoxiao",
   "Xiaoyi",
   "Yaoyao",
   "Huihui"
  ]
 },
 "female-bold": {
  "gender": "female",
  "personality": "bold",
  "rate": 1.08,
  "pitch": 1,
  "preferredVoices": [
   "Xiaoyi",
   "Xiaoxiao",
   "Yaoyao",
   "Huihui"
  ]
 },
 "female-rash": {
  "gender": "female",
  "personality": "rash",
  "rate": 1.12,
  "pitch": 1,
  "preferredVoices": [
   "Xiaoyi",
   "Xiaoxiao",
   "Yaoyao",
   "Huihui"
  ]
 }
};
const LINES={
 "timid": {
  "start": [
   "诸军谨慎，进兵！",
   "切勿冒进，守住阵脚。"
  ],
  "tactic": [
   "看准破绽，再出手！",
   "就是此时，出手！"
  ],
  "order": [
   "按计行事，切莫冒进。",
   "相互照应，稳住阵脚。"
  ],
  "heal": [
   "先护住伤卒，莫要慌乱。"
  ],
  "rout": [
   "稳住，别乱了阵脚！"
  ],
  "retreat": [
   "不要恋战，快撤！"
  ],
  "victory": [
   "总算得胜了，诸位辛苦。"
  ],
  "defeat": [
   "先撤回去，再作打算。"
  ],
  "draw": [
   "先收兵吧。"
  ],
  "acknowledge": [
   "谨领命。",
   "遵命，即刻筹备。"
  ],
  "march": [
   "一路警戒，出发。"
  ],
  "complete": [
   "主公，所托已毕。"
  ],
  "discovered": [
   "主公，访得贤才。"
  ],
  "recruit": [
   "愿为主公效命。"
  ],
  "scout": [
   "探报已至，请主公过目。"
  ]
 },
 "calm": {
  "start": [
   "依计进军。",
   "阵势已定，进军。"
  ],
  "tactic": [
   "此计可破敌。",
   "时机已至。"
  ],
  "order": [
   "诸军听令，依计而行。",
   "攻其不备，就在此时。"
  ],
  "heal": [
   "休整伤卒，重振军心。"
  ],
  "rout": [
   "稳守阵线，勿乱方寸。"
  ],
  "retreat": [
   "暂避锋芒，有序退兵。"
  ],
  "victory": [
   "诸军用命，方有此胜。"
  ],
  "defeat": [
   "此番失利，当另谋良策。"
  ],
  "draw": [
   "胜负未分，暂且收兵。"
  ],
  "acknowledge": [
   "谨遵主命。",
   "遵命。"
  ],
  "march": [
   "粮秣齐备，可以进军。"
  ],
  "complete": [
   "主公，此事已成。"
  ],
  "discovered": [
   "访得贤士，或可招揽。"
  ],
  "recruit": [
   "愿尽绵薄之力。"
  ],
  "scout": [
   "探报已至，请主公过目。"
  ]
 },
 "bold": {
  "start": [
   "全军听令，进军！",
   "诸将随我，迎敌！"
  ],
  "tactic": [
   "一鼓作气，破敌！",
   "趁势而进！"
  ],
  "order": [
   "号令已下，诸军协力！",
   "依计行事！"
  ],
  "heal": [
   "整顿队伍，再战！"
  ],
  "rout": [
   "稳住阵脚！"
  ],
  "retreat": [
   "我来断后，收拢兵马！"
  ],
  "victory": [
   "此战告捷，犒赏三军！"
  ],
  "defeat": [
   "保存实力，来日再战。"
  ],
  "draw": [
   "鸣金收兵。"
  ],
  "acknowledge": [
   "得令，必不辱命！",
   "交予我便是。"
  ],
  "march": [
   "兵马已备，即刻启程！"
  ],
  "complete": [
   "主公，幸不辱命！"
  ],
  "discovered": [
   "主公，访得一位贤才！"
  ],
  "recruit": [
   "愿随主公，共成大业！"
  ],
  "scout": [
   "前方军情，已探明。"
  ]
 },
 "rash": {
  "start": [
   "众将随我杀！",
   "众将，冲阵！"
  ],
  "tactic": [
   "看我破阵！",
   "吃我一击！"
  ],
  "order": [
   "众将听令，奋勇向前！",
   "随我杀出一条路！"
  ],
  "heal": [
   "打起精神，再来！"
  ],
  "rout": [
   "都别退，跟紧我！"
  ],
  "retreat": [
   "快走！我来断后！"
  ],
  "victory": [
   "痛快！此战大胜！"
  ],
  "defeat": [
   "今日且退，定要再战！"
  ],
  "draw": [
   "先收兵，再分高下！"
  ],
  "acknowledge": [
   "得令，看我的！",
   "领命，即刻办！"
  ],
  "march": [
   "整军出发！"
  ],
  "complete": [
   "主公，办妥了！"
  ],
  "discovered": [
   "访得人才，请主公过目！"
  ],
  "recruit": [
   "愿随主公征战！"
  ],
  "scout": [
   "军情已明，请主公定夺。"
  ]
 }
};
const PERSONALITY_KEYS={1:'timid',2:'calm',3:'bold',4:'rash'};
export const OFFICER_SIGNATURES={
 cao:'诸军随我，共定天下！',jia:'胜机已现，正当用计。',liao:'将士用命，随我破敌！',
 'person-99':'关某在此，谁敢阻挡！','person-186':'老将尚能破敌！','person-226':'沉住气，胜机就在眼前。',
 'person-246':'诸军协力，一举破敌！','person-290':'依计行事，自可制敌。','person-371':'江东儿郎，随我出战！',
 'person-396':'云在此，诸位勿忧！','person-425':'愿以此计，助诸军破敌。','person-433':'燕人张飞在此！',
 'person-516':'西凉铁骑，随我冲锋！','person-558':'且看此计，如何破敌。','person-603':'静待其变，乘隙而击。',
 'person-636':'诸位同心，护佑百姓！','person-661':'谁能挡我！'
};
const RULER_LINES={
 "timid": {
  "acknowledge": "此事小心办理。",
  "complete": "诸事已毕，诸位辛苦。",
  "discovered": "访得贤才，请来一见。",
  "scout": "探报已至，容我斟酌。"
 },
 "calm": {
  "acknowledge": "此事即刻办理。",
  "complete": "此事已成，诸位辛苦。",
  "discovered": "访得贤才，当以礼相待。",
  "scout": "军情已明，可以定夺。"
 },
 "bold": {
  "acknowledge": "即刻着手，务必办妥！",
  "complete": "诸事已成，有劳诸位！",
  "discovered": "访得贤才，速速相迎！",
  "scout": "军情已明，即刻议事！"
 },
 "rash": {
  "acknowledge": "事不宜迟，这就去办！",
  "complete": "诸事已成！",
  "discovered": "好！快请贤才来见！",
  "scout": "军情已明，莫要耽搁！"
 }
};
export function officerVoiceProfile(officer){
 const o={...OFFICER_BY_ID[officer?.id],...officer};
 return (o.sex===1?'female':'male')+'-'+(PERSONALITY_KEYS[o.personality]||'calm');
}
// Signature recordings belong to their published base personality. An edited
// officer with another voice uses the matching general line, including offline.
const SIGNATURE_PROFILES=Object.fromEntries(BASE_OFFICER_CATALOG.filter(o=>OFFICER_SIGNATURES[o.id]).map(o=>[o.id,officerVoiceProfile(o)]));
const CHARACTER_PROFILES=Object.fromEntries(BASE_OFFICER_CATALOG.filter(o=>OFFICER_CHARACTER_VOICES[o.id]).map(o=>[o.id,officerVoiceProfile(o)]));
export function officerVoiceLine(officer,event,{variant=0,signature=false,sovereign=false}={}){
 if(!officer?.id||!officer.name)return null;
 const profile=officerVoiceProfile(officer),personality=VOICE_PROFILES[profile].personality;
 const speaker=namedVoiceId({...OFFICER_BY_ID[officer.id],...officer});
 const character=OFFICER_CHARACTER_VOICES[speaker];
 const characterText=character&&(sovereign?character.ruler[event]:null)||character?.lines[event];
 const cue={profile,officerId:officer.id,name:officer.name,event};
 if(characterText)return {...cue,id:'character-'+speaker+'-'+(sovereign&&character.ruler[event]?'ruler-':'')+event,text:characterText,character:speaker};
 // Preserve the playable generic line until the player has a complete, approved pack.
 if(speaker)cue.voicePack=speaker;
 if(sovereign&&RULER_LINES[personality][event])return {...cue,id:'ruler-'+profile+'-'+event,text:RULER_LINES[personality][event]};
 const special=signature&&profile===SIGNATURE_PROFILES[officer.id]&&OFFICER_SIGNATURES[officer.id],lines=LINES[personality][event];
 if(!lines)return null;
 const index=Math.abs(Math.trunc(variant)||0)%lines.length;
 return {...cue,id:special?'signature-'+officer.id:profile+'-'+event+'-'+index,text:special||lines[index]};
}

export function resolveNamedRecording(line,packs,library){
 if(!line.voicePack||!packs.has(line.voicePack))return line;
 const id='character-'+line.voicePack+'-'+(line.id.startsWith('ruler-')?'ruler-':'')+line.event;
 const entry=library[id];
 return entry?{...line,id,character:line.voicePack,text:entry.text}:line;
}

// Only these takes also fit a second situation. Never borrow another speaker,
// address a ruler as a subordinate, or announce a result before it happens.
const CHARACTER_ALTERNATES={
 cao:{start:'order',march:'order',rare:{start:'tactic'}},
 'person-636':{start:'order',acknowledge:'recruit',rare:{start:'tactic'}},
 'person-99':{start:'order',rare:{start:'march',tactic:'start'}},
 'person-433':{start:'order',rare:{start:'rout',tactic:'start'}},
 'person-396':{start:'order',rare:{start:'tactic',tactic:'start'}},
 'person-290':{start:'order',march:'order'},
 'person-246':{start:'order',rare:{start:'march'}},
 'person-226':{start:'order',rare:{start:'tactic'}},
 'person-368':{start:'march'},
 'person-661':{start:'order',rare:{start:'march',tactic:'start'}},
 'person-425':{start:'order',acknowledge:'recruit',rare:{start:'march'}},
 'person-376':{start:'order',rare:{start:'march'}}
};
export function officerVoiceOptions(line,library={}){
 const {character,profile,event,id}=line;
 const regular=[{id,text:line.text}],rare=[];
 if(character&&character===line.voicePack){
  for(const [suffix,list] of [['-alt',regular],['-rare',rare]]){
   const take=id+suffix;
   if(library[take])list.push({id:take,text:library[take].text});
  }
 }else if(character&&id==='character-'+character+'-'+event){
  const add=(list,key)=>{
   const text=OFFICER_CHARACTER_VOICES[character]?.lines[key];
   if(text)list.push({id:'character-'+character+'-'+key,text});
  };
  const options=CHARACTER_ALTERNATES[character];
  add(regular,options?.[event]);
  add(rare,options?.rare?.[event]);
 }else if(!character&&id.startsWith(profile+'-'+event+'-')&&LINES[VOICE_PROFILES[profile]?.personality]?.[event]){
  const personality=VOICE_PROFILES[profile].personality;
  const take=(key,i)=>({id:profile+'-'+key+'-'+i,text:LINES[personality][key][i]});
  for(const [i] of LINES[personality][event].entries()){
   const other=take(event,i);
   if(other.id!==id)regular.push(other);
  }
  if(event==='start')rare.push(take('order',0));
 }
 return {regular,rare};
}

// Settings can audition the ensemble without consuming in-game cooldowns.
export function createOfficerVoiceSampler(packs=new Set()){
 const cast=new Map(NAMED_VOICE_ROSTER.filter(o=>OFFICER_CHARACTER_VOICES[o.id]||packs.has(o.id)).map(o=>[o.id,o]));
 const ids=[...cast.keys()],events=['start','acknowledge','tactic','complete','victory'];
 let remaining=ids.filter(id=>id!=='cao'),last=null;
 return random=>{
  let id='cao',event='start';
  if(last){
   if(!remaining.length)remaining=ids.slice();
   const pool=remaining.filter(key=>key!==last);
   id=pool[Math.floor(random()*pool.length)];
   remaining.splice(remaining.indexOf(id),1);
   event=events[Math.floor(random()*events.length)];
  }
  last=id;
  return officerVoiceLine(OFFICER_BY_ID[id]||cast.get(id),event);
 };
}
export function allOfficerVoiceLines(){
 const lines=[];
 for(const [profile,settings] of Object.entries(VOICE_PROFILES)){
  for(const [event,texts] of Object.entries(LINES[settings.personality]))texts.forEach((text,i)=>lines.push({id:profile+'-'+event+'-'+i,text,profile,event}));
  for(const [event,text] of Object.entries(RULER_LINES[settings.personality]))lines.push({id:'ruler-'+profile+'-'+event,text,profile,event});
 }
 for(const [id,text] of Object.entries(OFFICER_SIGNATURES))lines.push({id:'signature-'+id,text,profile:SIGNATURE_PROFILES[id],event:'start'});
 for(const [character,pack] of Object.entries(OFFICER_CHARACTER_VOICES)){
  for(const [event,text] of Object.entries(pack.lines))lines.push({id:'character-'+character+'-'+event,text,profile:CHARACTER_PROFILES[character],character,event});
  for(const [event,text] of Object.entries(pack.ruler))lines.push({id:'character-'+character+'-ruler-'+event,text,profile:CHARACTER_PROFILES[character],character,event});
 }
 return lines;
}
