import {columnHeader,columnHeaders} from './column-help.mjs';
import {percentText} from './number-rules.mjs';
import {DIPLOMACY_RELATION_ACTIONS as ACTIONS} from './data/design/diplomacy-rules.mjs';
import {diplomaticRelation,diplomaticTradeMultiplier,diplomaticActionUnlocked} from './diplomatic-access.mjs';
import {factionsHostile,factionsAllied} from './diplomacy-relations.mjs';
import {playerFaction} from './player-faction.mjs';
import {FACTIONS} from './engine.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {submissionOutlook} from './diplomatic-submission.mjs';
import {context} from './diplomatic-proposals.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function diplomaticRelationsMarkup(s){
 const own=playerFaction(s),actions=Object.entries(ACTIONS),view=intelligenceWorld(s,own),ours=context(s,own);
 const rows=Object.keys(s.campaign.diplomacy.policies).filter(f=>f!==own&&s.cities.some(c=>c.owner===f)).map(f=>{
  const state=factionsAllied(s,own,f)?'同盟':factionsHostile(s,own,f)?'交战':'和平';
  const cells=actions.map(([key,def])=>{
   if(key==='submission'){
    const {error,amount}=submissionOutlook(s,view,ours,context(s,f,own));
    const label=esc(error||'可遣使劝降，预计安置费'+amount+'金，仍需双方批准');
    return `<td class="diplomatic-action-cell ${error?'locked':'unlocked'}" data-diplomatic-action="submission" data-unlocked="${!error}" title="${label}"><span role="img" aria-label="${label}">${error?'—':'可议'}</span></td>`;
   }
   const unlocked=diplomaticActionUnlocked(s,own,f,key),label=key==='border'?'换城按城池价值、地理得失与补偿议价，交情影响报价倍率':unlocked?`${def.name}已解锁`:`${def.name}需交情${def.minimum}`;
   return `<td class="diplomatic-action-cell ${unlocked?'unlocked':'locked'}" data-diplomatic-action="${key}" data-unlocked="${unlocked}" title="${label}"><span role="img" aria-label="${label}">${key==='border'?'议价':unlocked?'✓':def.minimum}</span></td>`;
  }).join('');
  return `<tr data-diplomatic-faction="${esc(f)}"><th scope="row">${esc(FACTIONS[f].name)}</th><td>${state}</td><td data-diplomatic-relation>${diplomaticRelation(s,own,f)}</td><td data-diplomatic-multiplier>${percentText(diplomaticTradeMultiplier(s,own,f))}</td>${cells}</tr>`;
 }).join('');
 return `<section class="diplomatic-relations"><h3>势力</h3><div class="personnel-table-wrap" tabindex="0" aria-label="势力交情与外交动作"><table class="personnel-table diplomatic-relations-table"><thead><tr>${columnHeaders([
  ['势力','与我方打交道的另一方。沿这一行比较可谈的事项和初始报价。'],
  ['状态','对方与我方目前是交战、和平还是同盟。签署新约时还要核对双方现有约定。'],
  ['交情','我方与对方的关系分数。达到相应门槛才能商谈部分事项，交情高也更有利于交易。'],
  ['倍率','初始交易报价倍率。120%表示付出120价值换取100价值。倍率越低越有利，供需和还价还会改变成交条件。']
 ])}${actions.map(([key,def])=>columnHeader(def.name,key==='submission'?'看守方君主性格、两方主城和兵力。进取心强或尊汉立场相悖者不降，部分君主仅在孤城告急时考虑。选择目标查看门槛，签署时复核实力。':key==='border'?'换城要按城池价值、地理得失和补偿议价，交情影响报价倍率。':def.name+'需要交情达到'+def.minimum+'。勾号表示交情已达标，数字表示所需交情。能否成交还要看双方条件。')).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${actions.length+4}">暂无其他势力</td></tr>`}</tbody></table></div></section>`;
}
