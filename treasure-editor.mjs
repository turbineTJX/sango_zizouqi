import {treasureDays} from './skill-time.mjs';
import {toolFace} from './page-visuals.mjs';
import {treatiseNote,TREASURE_BOND_IDS,TREASURE_DESIGNS,TREASURE_IDS,WEAPON_ATTRIBUTES} from './data/design/treasures.mjs';
import {treasureClass,TREASURE_INITIAL_HOLDERS} from './data/design/treasure-origins.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';
import {TREASURE_SLOTS,treasureSlot} from './treasure-equipment.mjs';
import {TREASURE_EFFECTS,changeTreasureEffect,validateTreasurePack,defaultTreasurePack} from './treasure-catalog.mjs';
import {treasureImageMarkup} from './treasure-art.mjs';
import {exportSaveFile} from './runtime-platform.mjs';
import {openEditorLibrary} from './editor-library-storage.mjs';
const provenance=id=>{
 const spec=TREASURE_INITIAL_HOLDERS[id];
 if(!spec)return id==='burntZither'?'三国至宝 · 未发现':treasureClass(id)==='古代珍宝'?'古代珍宝 · 未发现':'未发现';
 const names=[...new Set(Object.values(spec).map(key=>OFFICER_DESIGNS[key]?.name).filter(Boolean))];
 return treasureClass(id)+' · '+names.join(' / ');
};
const sameItem=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function openTreasureLibrary({indexedDB:factory=globalThis.indexedDB,database='sango-treasures'}={}){
 return openEditorLibrary({factory,database,storeName:'config',key:'catalog',validate:validateTreasurePack,empty:defaultTreasurePack,
  unavailable:'本机宝物存储不可用，请导出配置保留修改',blocked:'请关闭其它宝物编辑窗口后重试',failed:'宝物配置保存失败，原配置已保留'});
}
export class TreasureEditor{
 constructor({pack=defaultTreasurePack(),storage=null,warning='',onRender=()=>{},onBack=()=>{},onMessage=()=>{},onDecorate=()=>{}}={}){
  Object.assign(this,{pack,storage,warning,onRender,onBack,onMessage,onDecorate});this.draft=structuredClone(pack);this.selected=TREASURE_IDS[0];this.category='all';this.query='';this.history=[];this.future=[];this.busy=false;
 }
 get saved(){return JSON.stringify(this.draft)===JSON.stringify(this.pack);}
 remember(){this.history.push(structuredClone(this.draft));if(this.history.length>60)this.history.shift();this.future=[];this.warning='';}
 change(field,value){
  if(field==='query'||field==='category'){this[field]=value;return;}
  this.remember();const d=this.draft.treasures[this.selected];
  if(field==='name')d.name=value;
  else if(field==='kind')this.draft.treasures[this.selected]=changeTreasureEffect(d,value,{bond:TREASURE_BOND_IDS[0],attribute:'attack',entry:'ward'}[value],value==='bond'?1:value==='attribute'?8:4);
  else if(field==='effect')this.draft.treasures[this.selected]=changeTreasureEffect(d,d.kind,value,d.kind==='bond'?d.bonus:d.kind==='attribute'?d.percent:Math.min(d.steps||4,8));
  else if(field==='bonus')this.draft.treasures[this.selected]=changeTreasureEffect(d,'bond',d.bondId,Number(value));
  else if(field==='percent')this.draft.treasures[this.selected]=changeTreasureEffect(d,'attribute',d.attribute,value===''?NaN:Number(value));
  else if(field==='steps')this.draft.treasures[this.selected]=changeTreasureEffect(d,'entry',d.status,value===''?NaN:Number(value)*4);
 }
 async save(){
  const next=validateTreasurePack(this.draft);if(!this.storage)throw Error(this.warning||'本机宝物存储不可用，请导出配置保留修改');
  const base=this.pack;
  const merge=current=>{
   const treasures={...current.treasures};let changed=false;
   for(const id of TREASURE_IDS){
    const before=base.treasures[id],edit=next.treasures[id],latest=treasures[id];
    if(sameItem(before,edit)||sameItem(edit,latest))continue;
    if(!sameItem(before,latest))throw Error('「'+before.name+'」已在其他窗口更改。可导出当前草稿，刷新后查看已保存的配置。');
    treasures[id]=edit;changed=true;
   }
   return changed?{...current,treasures}:current;
  };
  let saved;
  if(this.storage.update)saved=await this.storage.update(merge);
  else{await this.storage.write(next);saved=next;}
  for(const id of TREASURE_IDS){
   if(sameItem(next.treasures[id],saved.treasures[id]))continue;
   for(const history of [...this.history,...this.future]){
    if(sameItem(history.treasures[id],base.treasures[id]))history.treasures[id]=structuredClone(saved.treasures[id]);
   }
  }
  this.pack=saved;this.draft=structuredClone(saved);this.warning='';this.onMessage('宝物配置已保存，新开局生效');
 }
 async action(action,el,root){
  if(this.busy)return;
  try{
   if(action==='back'){this.onBack();return;}
   if(action==='select')this.selected=el.dataset.id;
   if(action==='save'){this.busy=true;if(root)root.inert=true;await this.save();}
   if(action==='reset'){this.remember();this.draft.treasures[this.selected]=structuredClone(TREASURE_DESIGNS[this.selected]);}
   if(action==='reset-all'){this.remember();this.draft=defaultTreasurePack();}
   if(action==='undo'&&this.history.length){this.future.push(structuredClone(this.draft));this.draft=this.history.pop();this.warning='';}
   if(action==='redo'&&this.future.length){this.history.push(structuredClone(this.draft));this.draft=this.future.pop();this.warning='';}
   if(action==='import'){root.querySelector('[data-treasure-editor-import]').click();return;}
   if(action==='export')await exportSaveFile('宝物配置.json',JSON.stringify(validateTreasurePack(this.draft),null,2));
  }catch(e){this.warning=e.message;this.onMessage(e.message);}
  finally{if(root)root.inert=false;this.busy=false;}
  this.onRender();
 }
 async importFile(file){
  if(!file||this.busy)return;
  try{if(file.size>256*1024)throw Error('宝物配置不能超过256 KiB');const next=validateTreasurePack(JSON.parse(await file.text()));this.remember();this.draft=next;this.onMessage('已导入宝物配置，保存后新开局生效');}
  catch(e){this.warning=e.message;this.onMessage(e.message);}this.onRender();
 }
 unmount(){this.cleanup?.();this.cleanup=null;}
 mount(container){
  this.unmount();const root=container?.querySelector('.treasure-editor');if(!root)return;
  const click=e=>{const el=e.target.closest('[data-treasure-editor-action]');if(!el)return;e.preventDefault();e.stopPropagation();void this.action(el.dataset.treasureEditorAction,el,root);};
  const input=e=>{const f=e.target.dataset.treasureEditorField;if(!['name','query'].includes(f))return;this.change(f,e.target.value);root.querySelector('.treasure-editor-error')?.remove();if(f==='query')this.refreshList(root);else{root.querySelector('[data-treasure-editor-heading]').textContent=e.target.value;this.refreshList(root);}root.querySelector('[data-treasure-editor-status]').textContent=this.saved?'已保存':'未保存';root.querySelector('[data-treasure-editor-action="undo"]').disabled=!this.history.length;root.querySelector('[data-treasure-editor-action="redo"]').disabled=!this.future.length;};
  const change=e=>{if(e.target.matches('[data-treasure-editor-import]')){void this.importFile(e.target.files[0]);e.target.value='';return;}const f=e.target.dataset.treasureEditorField;if(f&&!['name','query'].includes(f)){this.change(f,e.target.value);this.onRender();}};
  root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('change',change);this.cleanup=()=>{root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('change',change);};
 }
 refreshList(root){root.querySelector('[data-treasure-editor-list]').innerHTML=this.listMarkup();this.onDecorate(root);}
 listMarkup(){
  const ids=TREASURE_IDS.filter(id=>(this.category==='all'||treasureSlot(id)===this.category)&&(!this.query||this.draft.treasures[id].name.includes(this.query)||TREASURE_DESIGNS[id].name.includes(this.query)||provenance(id).includes(this.query)||FIELD_BONDS[this.draft.treasures[id].bondId]?.name.includes(this.query)));
  return ids.length?ids.map(id=>{const d=this.draft.treasures[id];return `<button type="button" class="button secondary" data-treasure-editor-action="select" data-id="${id}" aria-pressed="${this.selected===id}">${treasureImageMarkup(id,{treasureDesigns:this.draft.treasures})}<span>${esc(d.name)}<small>${TREASURE_SLOTS[treasureSlot(id)]} · ${d.kind==='bond'?esc(FIELD_BONDS[d.bondId]?.name)+' +'+d.bonus:d.kind==='attribute'?WEAPON_ATTRIBUTES[d.attribute]:TREASURE_EFFECTS[d.status||d.effect]}</small></span></button>`;}).join(''):'<p>没有符合条件的宝物</p>';
 }
 markup(){
  const d=this.draft.treasures[this.selected],button=(a,t,attrs='')=>`<button type="button" class="button ${a==='save'?'primary':'secondary'}" data-treasure-editor-action="${a}" ${attrs}>${toolFace(t)}</button>`;
  const note=treatiseNote(this.selected,d);
  const effects=d.kind==='bond'?Object.fromEntries(TREASURE_BOND_IDS.map(id=>[id,FIELD_BONDS[id].name])):d.kind==='attribute'?WEAPON_ATTRIBUTES:TREASURE_EFFECTS;
  const alternate=d.category==='weapon'?['attribute','常驻属性']:['entry','装备效果'];
  return `<main class="campaign-lobby treasure-editor"><header class="lobby-nav"><h1>宝物编辑器</h1>${button('back','返回')}</header><div class="treasure-editor-toolbar">${button('save','保存配置')}${button('undo','撤销',this.history.length?'':'disabled')}${button('redo','重做',this.future.length?'':'disabled')}${button('import','导入')}${button('export','导出')}${button('reset-all','恢复全部默认')}<span data-treasure-editor-status role="status">${this.saved?'已保存':'未保存'}</span><input type="file" accept=".json,application/json" data-treasure-editor-import hidden></div><p class="treasure-editor-notice">仅用于新局</p>${this.warning?`<p class="treasure-editor-error" role="alert">${esc(this.warning)}</p>`:''}<div class="treasure-editor-workspace"><aside class="treasure-editor-library"><div class="treasure-editor-filters"><label>查找<input data-treasure-editor-field="query" value="${esc(this.query)}" placeholder="名/原主/羁绊" type="search"></label><label>类别<select data-treasure-editor-field="category">${Object.entries({all:'全部（'+TREASURE_IDS.length+'）',...TREASURE_SLOTS}).map(([id,name])=>`<option value="${id}" ${this.category===id?'selected':''}>${name}</option>`).join('')}</select></label></div><div class="treasure-editor-list ui-tabs" data-treasure-editor-list>${this.listMarkup()}</div></aside><section class="treasure-editor-detail ui-panel"><div class="treasure-editor-preview">${treasureImageMarkup(this.selected,{treasureDesigns:this.draft.treasures})}<div><h2 data-treasure-editor-heading>${esc(d.name)}</h2><p>${TREASURE_SLOTS[treasureSlot(this.selected)]} · ${esc(provenance(this.selected))}</p></div></div><div class="treasure-editor-form"><label>名称<input maxlength="30" data-treasure-editor-field="name" value="${esc(d.name)}"></label><label>效果类型<select data-treasure-editor-field="kind"><option value="bond" ${d.kind==='bond'?'selected':''}>羁绊</option><option value="${alternate[0]}" ${(d.kind==='gear'||d.kind===alternate[0])?'selected':''}>${alternate[1]}</option></select></label><label>${d.kind==='bond'?'羁绊':d.kind==='attribute'?'属性':'增益'}<select data-treasure-editor-field="effect">${Object.entries(effects).map(([id,name])=>`<option value="${id}" ${(d.bondId||d.attribute||d.status||d.effect)===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>${d.kind==='entry'?`<label>持续天数<input type="number" min="1" max="2" step="1" data-treasure-editor-field="steps" value="${Number.isFinite(d.steps)?treasureDays(d.steps):''}"></label>`:d.kind==='attribute'?`<label>增幅（%）<input type="number" min="1" max="15" step="1" data-treasure-editor-field="percent" value="${Number.isFinite(d.percent)?d.percent:''}"></label>`:d.kind==='gear'?'<p>装备期间生效</p>':`<label>羁绊点数<select data-treasure-editor-field="bonus">${[1,2,3].map(n=>`<option value="${n}" ${n===d.bonus?'selected':''}>+${n} 点</option>`).join('')}</select></label>`}</div><section class="treasure-editor-effect">${note?`<p>${esc(note)}</p>`:''}<p>${esc(d.description)}</p></section>${button('reset','恢复本件默认')}</section></div></main>`;
 }
}
export async function createTreasureEditor(options={}){
 let storage=null,pack=defaultTreasurePack(),warning='';try{storage=await openTreasureLibrary();pack=await storage.read();}catch(e){storage?.close();storage=null;warning=e.message;}
 return new TreasureEditor({...options,storage,pack,warning});
}
