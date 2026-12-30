import {loyaltyText} from './officer-bands.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {playerFaction} from './player-faction.mjs';
import {prisonerTerms} from './captive-affairs.mjs';
import {mapNode} from './road-network.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const portrait=(id,name)=>`<span class="court-portrait" data-art-portrait="${esc(id)}"><span>${esc(name.slice(-1))}</span></span>`;
export function courtDialog(s,q,confirm){
 const name=esc(q.name),own=q.faction===playerFaction(s);
 const choose=(value,label,style='secondary',disabled=false)=>`<button class="button ${style}" data-action="court-decide" data-id="${esc(q.key)}" data-kind="${q.kind}" data-choice="${esc(value)}" ${disabled?'disabled':''}>${label}</button>`;
 const title=q.kind==='ransom'?'君主被俘':'推举新君';
 if(q.kind==='ransom'){
  const other=esc(FACTIONS[own?q.captor:q.faction].name);
  const offer=own?`${other}索取赎金 ${q.cost} 金。付清后，${name}从被俘处启程返城。`:
   `${other}愿付 ${q.cost} 金赎回${name}。收款后立即放人。`;
  const refusal=own?'拒付后君主将被处决，由本方推举继任者。':'处决后无法收取赎金，敌方将推举新君。';
  const decision=own?'拒付并接受处决':'处决敌君';
  const footer=confirm?choose('back','返回')+choose('confirm','确认处决','court-danger'):
    choose('execute',decision,'court-danger')+choose('ransom',own?'支付 '+q.cost+' 金赎回':'收取 '+q.cost+' 金放人','primary',!q.funded);
  return {title,subtitle:'外交 · 赎回',body:`<div class="court-offer">${portrait(q.id,q.name)}<div><h3>${own?'我方':'敌方'}君主 · ${name}</h3><p>${q.funded?offer:(own?'我方':'对方')+'无力支付 '+q.cost+' 金赎金。'}</p><p class="court-warning">${confirm?'此决定无法撤销。':''}${refusal}</p></div></div>`,footer};
 }
 const blood=q.candidates[0].blood;
 const reason=q.candidates[0].son?'亲生儿子在仕，只能从诸子中推举。':blood?'没有在仕亲生儿子，请从其他在仕血亲中推举。':'没有在仕血亲，仅可从累计功绩前五名中选择。';
 const rows=q.candidates.map((o,i)=>{
  const u=OFFICER_BY_ID[o.id];
  return `<li>${portrait(o.id,o.name)}<div><strong>${esc(o.name)}</strong> · ${blood?o.relation:'第 '+(i+1)+' 名'}<p>累计功绩 ${o.merit}　统 ${u.leadership}　智 ${u.intellect}　政 ${u.politics}</p></div>${choose(o.id,'拥立','primary')}</li>`;
 }).join('');
 return {title,subtitle:esc(FACTIONS[q.faction].name)+' · 继位',body:`<p>${name}已故。${reason}</p><ol class="court-list">${rows}</ol>`,footer:''};
}
export function prisonerLink(s){
 const f=playerFaction(s);
 const count=s.campaign.domestic.people.filter(p=>p.status==='CAPTIVE'&&p.fate&&[p.fate.originalFaction,p.fate.captor].includes(f)).length;
 return `<button type="button" class="button secondary prisoner-link" data-action="prisoner-list">俘虏处置 · ${count} 人</button>`;
}
export function prisonerPanel(s){
 const groups=[[],[]];
 for(const p of s.campaign.domestic.people){
  if(p.status!=='CAPTIVE')continue;
  const q=prisonerTerms(s,p);if(!q)continue;
  const {own}=q,other=FACTIONS[own?p.fate.captor:p.fate.originalFaction];
  const place=mapNode(s,p.custody?.destination||p.cityId)?.name||'途中';
  const action=(key,label,style='secondary',reason=q.blocked)=>`<button class="button ${style}" data-action="prisoner-order" data-id="${esc(p.id)}" data-order="${key}" ${reason||s.campaign.allAI?'disabled':''}>${label}</button>`;
  const buttons=own?action('ransom','赎回 '+q.cost+' 金','primary'):
    action('recruit','招降 '+q.chance+'%','primary',q.reason)+action('release','释放')+action('execute','处决','court-danger');
  const hint=q.blocked||q.reason||'';
  groups[Number(own)].push(`<li>${portrait(p.id,p.unit.name)}<div><strong>${esc(p.unit.name)}</strong> · ${esc(other?.name)}<p>${p.custody?'押往':'关押于'}${esc(place)}${own?'':'　忠诚 '+loyaltyText(q.loyalty)}${hint?' · '+esc(hint):''}</p></div><div class="prisoner-orders">${buttons}</div></li>`);
 }
 const body=groups.map((rows,i)=>rows.length?`<h3>${i?'我方被俘':'我方关押'} · ${rows.length} 人</h3><ul class="court-list">${rows.join('')}</ul>`:'').join('');
 return body?'<p>筹划时可处置已到押的俘虏。每人每旬可招降一次。暂不处置则继续关押，可通过外交交换。</p>'+body:'<p>我方暂无关押或被俘的武将。</p>';
}
export function prisonerConfirmation(s,id,order){
 const p=s.campaign.domestic.people.find(t=>t.id===id),q=prisonerTerms(s,p);
 if(!q||q.blocked||order==='recruit'&&q.reason)return null;
 const text={
  ransom:['赎回',`支付 ${q.cost} 金，获释后沿路返城。`],
  recruit:['招降',`${q.city?.name}支出 ${q.fee} 金，成功率 ${q.chance}%。归降后留在本城，保留两成功绩。若拒绝，本旬不能再劝。`],
  release:['释放','放归原势力。原势力已经灭亡时转为在野。'],
  execute:['处决','此人将永久死亡，无法撤销。']
 }[order];
 return text&&{title:text[0]+' · '+p.unit.name,consequence:text[1]};
}
