import {toolFace} from './page-visuals.mjs';
import {columnFace,attributeValue} from './page-visuals.mjs';
import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {RANDOM_OFFICER_TEMPLATES as templates} from './data/design/random-officers.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {PERSONALITY_NAMES} from './data/officer-traits.mjs';
import {OFFICER_FAMILIES,OFFICER_STATS,officerOrigins} from './officer-library-data.mjs';

const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const places=new Map(officerOrigins.map(c=>[c.id,c.name]));
function action(key,label,id='',style='secondary'){
 return `<button type="button" class="button ${style}" data-officer-edit-action="${key}" data-id="${id}">${toolFace(label)}</button>`;
}
function field(key,label,value,entries){
 return `<label>${label}<select data-roll-field="${key}">${entries.map(([id,name])=>`<option value="${id}" ${String(value)===String(id)?'selected':''}>${name}</option>`).join('')}</select></label>`;
}
function picture(o){
 return `<span class="roll-face" data-art-portrait="${o.id}" role="img" aria-label="${text(o.name)}的通用头像">${text(o.name.slice(0,1))}</span>`;
}
function roleLine(o){
 const role=templates[o.randomProfile.template];
 return `${role.name} · ${TRAIT_DESIGNS[role.traits[0]].name}`;
}
const voice=o=>(o.sex?'女声':'男声')+' · '+PERSONALITY_NAMES[o.personality];
function mediaActions(o){
 return action('draw-face','换头像',o.id)+action('draw-voice','换声线',o.id)+action('listen','试听',o.id);
}
export function randomProfileMarkup(o){
 if(!o.randomProfile)return '';
 return `<section class="roll-profile">
  ${picture(o)}
  <div><strong>${roleLine(o)}</strong><p>${voice(o)} · ${places.get(o.randomProfile.cityId)}在野</p></div>
  <div class="roll-actions">${mediaActions(o)}<small>可试听或更换声线</small></div>
 </section>`;
}
function candidate(o){
 const type=OFFICER_FAMILIES.find(([key])=>key===o.type)[1];
 return `<article class="ui-panel roll-candidate" data-candidate="${o.id}">
  <header>${picture(o)}<div><h3>${text(o.name)} <small>字${text(o.courtesy)}</small></h3>
   <p>${places.get(o.randomProfile.cityId)} · ${voice(o)}</p><p>${roleLine(o)}</p></div></header>
  <div class="roll-stats">${OFFICER_STATS.map(([k,n])=>`<span>${columnFace(n)}<b>${attributeValue(o[k])}</b></span>`).join('')}<span>${type}<b>${APTITUDE_LABELS[o.aptitudes[o.type]]}</b></span></div>
  <div class="roll-actions">${mediaActions(o)}${action('discard-candidate','移除',o.id,'secondary roll-remove')}</div>
 </article>`;
}
export function randomRosterMarkup(editor){
 const {drawOptions:options,candidates,warning}=editor;
 const total=candidates.length;
 return `<main class="campaign-lobby officer-editor roll-editor">
  <header class="lobby-nav"><h1>随机武将</h1>${action('cancel-draw','返回编辑器')}</header>
  <section class="roll-controls ui-panel" aria-label="生成条件">
   ${field('template','人物模板',options.template,[['mixed','各类混合'],...Object.entries(templates).map(([k,r])=>[k,r.name])])}
   ${field('sex','性别',options.sex,[['mixed','随机'],[0,'男'],[1,'女']])}
   ${field('cityId','在野登场地',options.cityId,[['mixed','分散到各地'],...places])}
   <label>人数<input type="number" min="1" max="${editor.vacancies}" step="1" data-roll-field="count" value="${text(options.count)}"></label>
   ${action('roll','重新生成')}
  </section>
  <section class="roll-review"><div><h2>候选 ${total} 人</h2><span class="ui-muted">自建名额剩余 ${editor.vacancies}</span></div>
   <button type="button" class="button primary" data-officer-edit-action="save-draw" ${!total||editor.needsRoll?'disabled':''}>收录 ${total} 人</button></section>
  ${warning?`<p class="officer-editor-error" role="alert">${text(warning)}</p>`:''}
  <p class="roll-notice" role="status">${editor.needsRoll?'条件已变更，重新生成后可收录。':total?'收录后可在新局使用。':'暂无候选，请重新生成。'}</p>
  <div class="roll-cards">${candidates.map(candidate).join('')}</div>
 </main>`;
}
