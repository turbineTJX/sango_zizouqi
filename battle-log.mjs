import {MOMENT_BY_OFFICER} from './data/design/officer-moments.mjs';

export const BATTLE_LOG_LIMIT=300;
export const ROUT_INTENT_LABEL='友军溃败';
export const BATTLE_LOG_KINDS={all:'全部',trait:'特性',tactic:'战法',attack:'普攻',command:'军略',event:'战况',ongoing:'持续效果'};
export function validBattleLogs(logs,tick){
 return Array.isArray(logs)&&logs.length<=BATTLE_LOG_LIMIT&&logs.every(l=>l&&Number.isSafeInteger(l.tick)&&l.tick>=0&&l.tick<=tick&&typeof l.text==='string'&&l.text.length<1000&&(l.kind===undefined||Object.hasOwn(BATTLE_LOG_KINDS,l.kind))&&(l.side===undefined||[0,1].includes(l.side)));
}
const momentKinds=['rout0','rout1','arrival','command','event','officer'];
const officerLimit=Object.keys(MOMENT_BY_OFFICER).length;
const momentLimit=key=>key==='officer'?officerLimit:key.startsWith('rout')?2:1;
const maxMoments=momentKinds.reduce((n,key)=>n+momentLimit(key),0);
export function validBattleMoments(moments,tick){
 return moments===undefined||Array.isArray(moments)&&moments.length<=maxMoments&&
  moments.every(m=>momentKinds.includes(m?.moment))&&validBattleLogs(moments,tick)&&
  momentKinds.every(key=>moments.filter(m=>m.moment===key).length<=momentLimit(key));
}
export function appendBattleLog(b,text,kind='event',side=null,moment=null,summary=null){
 const entry={tick:b.tick,text:String(text).slice(0,999),kind,...(side===0||side===1?{side}:{})};
 b.logs||=[];b.logs.unshift(entry);
 b.logs.length=Math.min(b.logs.length,BATTLE_LOG_LIMIT);
 if(moment){
  b.moments??=[];
  const limit=momentLimit(moment);
  if(b.moments.filter(m=>m.moment===moment).length<limit)b.moments.push({...entry,moment,text:summary||entry.text});
 }
}
