import {icon} from './ui-icons.mjs';
import {capacityLine} from './visual-metrics.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Controls already supply a focus target. Never nest another interactive target in a button.
export function glyph(name,label){
 return `<span class="ui-glyph" role="img" aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}</span>`;
}
const tools=new Map(Object.entries({
 返回:'back',上一页:'prev',下一页:'chevron',新增:'add',新建:'add',保存:'save',撤销:'undo',重做:'redo',
 导入:'import',导出:'export',左右翻转:'mirror',设置:'gear',重置:'reset'
}));
export function toolFace(label){
 const name=tools.get(label);
 return name?glyph(name,label):esc(label);
}
const fullNames=new Map(Object.entries({统:'统率',武:'武力',智:'智力',政:'政治',魅:'魅力'}));
const stats={统率:'leadership',武力:'force',智力:'intellect',政治:'politics',魅力:'charm'};
const columns=new Map([['金','coin'],['粮','grain'],['粮草','grain'],['预备兵','reserve'],['现役','troops'],['兵力','troops'],['伤兵','wounded'],['携粮','grain']]);
export function columnFace(label){
 const full=fullNames.get(label)??label;
 const key=Object.hasOwn(stats,full)?stats[full]:columns.get(full);
 return key?glyph(key,full):esc(label);
}
export function attributeValue(value){
 return `<span class="attribute-value">${esc(value)}${capacityLine(value,100)}</span>`;
}
export function durability(hp,maxHp){
 if(!Number.isFinite(hp)||!Number.isFinite(maxHp)||maxHp<=0)return glyph('wall','耐久未知')+' —';
 return `<span class="structure-health">${glyph('wall','耐久')}${Math.round(hp).toLocaleString('zh-CN')} / ${Math.round(maxHp).toLocaleString('zh-CN')}${capacityLine(Math.round(hp),Math.round(maxHp))}</span>`;
}
// A shared denominator keeps both sides comparable, including when reinforcements join.
export function strengthTrack(initial,remaining,scale){
 if(![initial,remaining,scale].every(Number.isFinite)||scale<=0)return '';
 const pct=n=>Math.max(0,Math.min(100,n/scale*100)).toFixed(2)+'%';
 return `<span class="strength-track" aria-hidden="true" style="--left-strength:${pct(remaining)};--initial-strength:${pct(initial)}"></span>`;
}

// A named fallback remains until the portrait has loaded, including custom officers.
export function officerFace(id,name,withName=false){
 return `<span class="officer-face${withName?' with-name':''}" title="${esc(name)}"><span class="officer-crop" data-art-portrait="${esc(id)}" aria-hidden="true"></span><span class="officer-caption">${esc(name)}</span></span>`;
}
