import {icon} from './ui-icons.mjs';

// Only exact, unambiguous labels get a shared symbol. Values remain with their caller.
const symbols=new Map(Object.entries({
 日期:'calendar',地点:'pin',金:'coin',本城金:'coin',金钱:'coin',金收支:'coin',金缺口:'alert',
 粮:'grain',粮草:'grain',存粮:'grain',携粮:'grain',粮收支:'grain',粮缺口:'alert',
 现役兵:'troops',兵力:'troops',城内士兵:'troops',现役:'troops',预备兵:'reserve',
 伤兵:'wounded',城内伤兵:'wounded',部队数:'formation',士气:'morale',战意:'intent',
 城防耐久:'wall',城门耐久:'wall',城墙等级:'wall',粮仓等级:'warehouse',
 每日耗粮:'ration',无补给续航:'time',粮道:'supply',去程粮需:'grain',
 港口:'port',关卡:'gate',行动力:'route',视野半径:'scout',剩余:'time',
 编制金:'coin',编制粮:'grain',拟携粮:'grain',可用守军:'defend',剩余预备兵:'reserve',
 派出:'city',终点:'target',预计用时:'time',出发地:'city',行程:'route',耗时:'time',兵力上限:'troops'
}));
// A short qualification stays visible when a glyph could denote several different costs.
const compact=new Set(['日期','地点','金','本城金','金钱','粮','粮草','存粮','携粮','现役兵','兵力','城内士兵','现役','预备兵','伤兵','城内伤兵','部队数','士气','战意','城防耐久','城门耐久','每日耗粮','预计用时','港口','关卡']);
export function metricLabel(label,text=label){
 const symbol=symbols.get(label);
 if(symbol&&text===label&&compact.has(label)){
  return `<span class="metric-key" tabindex="0" role="img" aria-label="${label}">${icon(symbol)}<span class="metric-name" aria-hidden="true">${label}</span></span>`;
 }
 return symbol ? `<span class="metric-mark">${icon(symbol)}</span>${text}` : text;
}

// Use the same displayed precision as the adjacent numbers. Missing capacity has no gauge.
export function capacityLine(current,limit){
 if(!Number.isFinite(current)||!Number.isFinite(limit)||limit<=0)return '';
 const amount=Math.max(0,Math.min(100,100*current/limit));
 return `<span class="capacity-line" aria-hidden="true" style="--level:${amount.toFixed(2)}%"></span>`;
}

// Keep the faction name beside the flag. Never derive allegiance from an unseen owner.
export function factionFlag(faction){
 const color=faction?.color;
 if(!color||!/^#[a-f0-9]{3,8}$/i.test(color))return '';
 return `<span class="force-emblem" aria-hidden="true" style="--force-color:${color}">${icon('flag')}</span>`;
}
export function trend(amount){
 if(!Number.isFinite(amount)||amount===0)return '';
 return `<span class="metric-trend" aria-hidden="true">${amount>0?'↗':'↘'}</span>`;
}
