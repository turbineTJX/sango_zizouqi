import {SOUND_CUES} from './audio-score.mjs';

// Route existing effects by instrument. The flight and contact parts of the
// original cues are now triggered separately by the two animation beats.
const part=(key,instrument)=>SOUND_CUES[key].find(v=>v.instrument===instrument);
const swish=part('melee','swoosh'),flight=part('arrow','swoosh'),rush=part('tactic','swoosh');
const blade=part('melee','metal'),ring=part('critical','metal'),armor=part('impact','metal');
const knock=part('arrow','wood'),snap=part('order','wood'),hit=part('melee','drum');
const heavy=part('critical','drum'),boom=part('impact','drum'),flare=part('fire','swoosh');
const gong=part('retreat','gong'),horn=part('reinforcement','horn'),bell=part('confirm','bell');

// [existing part, relative gain, playback rate, delay after the beat].
// Keep the attack of each primary contact at zero, especially for arrows.
const contacts={
 thrust:[[hit,2.1,.91],[blade,1.43,1.06],[knock,1.18,.91,.008]],
 slash:[[heavy,.79,1.23],[ring,.8,.85],[swish,1.3,1.35]],
 charge:[[boom,.97,1.27],[armor,1.1,1.24],[knock,1.1,.83,.025]],
 arrow:[[knock,1.85],[hit,1.6,1.26],[flight,1.2,1.4]],
 bolt:[[snap,1.76],[knock,1.5,1.15,.009],[hit,1.65,1.08]],
 impact:[[boom,1.16],[armor,1.16],[knock,1.2,.7,.038]],
 block:[[armor,1.45,1.16],[snap,1.08],[hit,.78]],
 break:[[heavy,1.04],[ring,.86,1.28],[armor,.9,.84,.045],[snap,1.22,1.4,.075]],
 shield:[[armor,1.32],[gong,.81,1.35],[snap,1.1,1,.036]],
 guard:[[knock,1.15],[armor,.88,.75],[heavy,.85,.88,.04]],
 repair:[[knock,1.14],[snap,1.05,1,.065],[armor,.95,1.2,.12]],
 control:[[heavy,.9],[gong,.84,.79],[rush,1.5,.86]],
 resist:[[snap,1.26],[swish,1.32,1.18]],
 swift:[[flight,1.7,.86],[rush,1.6,1.26,.055],[snap,.9,1.12,.09]],
 ignite:[[snap,1.18],[flare,1.6,1.36],[hit,1.18]],
 drain:[[gong,.76,1.12],[rush,1.34,.86],[armor,.92,.74,.082]],
 rally:[[horn,.68],[bell,.92,1,.075]],
 reinforce:[[heavy,.94],[horn,.72,1,.05]],
 support:[[knock,1.25],[bell,1.12],[hit,1.42,1,.046]],
};
const releases={
 arrow:[[snap,.87],[flight,1.85]],
 bolt:[[snap,1.14,1.3],[flight,1.7,1.27]],
 charge:[[knock,.95,.78],[rush,1.25]],
 impact:[[knock,1.1,.7],[rush,1.55,.7]],
 fire:[[rush,1.8,.82]],
 slash:[[flight,1.6,.72]],
};
const statusAccents={
 shield:[armor,.76],ward:[armor,.62,.76],invincible:[gong,.63,1.28],phalanx:[knock,.91,.77],
 stun:[gong,.72,.85],confuse:[rush,1.28,.74],seal:[snap,1.28,.8],resolve:[bell,.75],
 burn:[flare,1.07,1.26],armorBreak:[ring,.65,1.31],burningAttack:[flare,.89],rapidAdvance:[flight,1.13],
};

export function battleMix(cue,variation=1){
 const {style,phase,critical,major,linked,orb,key,absorbed,status}=cue;
 if(phase!=='release'&&phase!=='impact')return SOUND_CUES[key];
 const layers=[];
 const mix=(v,gain=1,rate=1,offset=0)=>{
  const speed=rate*variation;
  layers.push({...v,level:v.level*gain,hz:v.hz*speed,length:v.length/speed,offset});
 };
 if(phase==='release'){
  for(const part of releases[style]||[[swish,1.65]])mix(...part);
  if(major||linked)mix(gong,.66);
  else if(key==='tactic')mix(rush,1.18,.87);
  return layers;
 }
 if(style==='heal'||style==='fire'){
  for(const v of SOUND_CUES[style])mix(v,1,1,v.instrument==='drum'?0:v.offset);
 }else{
  for(const part of contacts[style]||contacts.support)mix(...part);
 }
 if(critical&&style!=='break'){mix(ring,.8,1.25,.012);mix(heavy,.78,.87,.018);}
 if(absorbed&&style!=='break'&&style!=='block')mix(armor,.82,1.15,.021);
 const accent=statusAccents[status];
 if(accent&&style!=='break'&&style!=='fire'&&!contacts[style]?.some(([v])=>v===accent[0]))mix(accent[0],accent[1],accent[2],.027);
 else if(orb==='fire'&&status!=='burn')mix(flare,.95,1.25);
 else if(orb&&orb!=='fire')mix(snap,.9,1.3,.024);
 if(linked)mix(bell,.92,1,.058);
 if(major)mix(boom,.72,.94);
 return layers;
}
