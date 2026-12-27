import {COMBAT_TACTICS as TACTIC_DESIGNS} from './data/design/s11-signatures.mjs';
import {hidden} from './battle-status-rules.mjs';
import {tacticMotion} from './battle-tactic-motion.mjs';

const byName=new Map(Object.values(TACTIC_DESIGNS).map(s=>[s.name,s]));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// All inputs are completed, observable engine events. No target prediction,
// random draws or writes to battle state belong in the presentation layer.
export const missedTacticArea=e=>!!(e?.skill&&e.missed&&e.tacticGeometry);
export const interruptedTacticArea=e=>missedTacticArea(e)&&e.text==='蓄势中断';

export function battleActionKind(e){
 const motion=tacticMotion(e);
 if(motion)return motion.kind;
 const s=byName.get(e.label);
 if(e.healing>0)return 'heal';
 if((e.targetSide!==undefined&&e.targetSide===e.side)||e.from===e.to){
  if(/护盾|免伤|无敌/.test(e.text||'')||s?.effect==='protect')return 'shield';
  return 'support';
 }
 if(['charge','volley','fire'].includes(e.visual))return e.visual;
 if(e.resolution||s?.control||['undermine','harass','suppress','confuse','seal','taunt','status'].includes(s?.effect))return 'control';
 return 'strike';
}

export function battleOutcomeTags(events){
 const rows=events.find(e=>e.outcome)?.outcome||[];
 return new Map(rows.map(row=>[row.id,{...row,tags:[...new Set((row.changes||[])
  .filter(s=>!/^未?暴击|^冷却|^位移/.test(s)).map(s=>s.split(/[（：]/u)[0]))].slice(0,2)}]));
}

export function groupBattleActions(events){
 const groups=[],keys=new Map();
 for(const e of events){
  const key=[e.from,e.label,!!e.skill,e.abilityKind||'',!!e.ongoing,!!e.combo].join(':');
  let group=keys.get(key);
  if(!group){group={events:[],kind:battleActionKind(e)};keys.set(key,group);groups.push(group);}
  group.events.push(e);
 }
 // A genuine link accompanies its originating skill, including every hit.
 for(const group of [...groups])if(group.events[0].combo){
  const e=group.events[0],origin=groups.find(g=>g!==group&&g.events[0].from===e.from&&g.events[0].skill&&!g.events[0].ongoing&&!g.events[0].combo);
  if(origin){origin.events.push(...group.events);groups.splice(groups.indexOf(group),1);}
 }
 return groups;
}

// One cast can produce many packets. Its outcome already contains totals,
// including absorbed damage. Never add the packets to those totals again.
export function tacticHighlights(events){
 const rows=events.find(e=>e.outcome)?.outcome||[];
 const hits=events.filter(e=>!e.combo&&e.to&&!e.concealedTarget);
 const results=[];
 for(const id of new Set(hits.map(e=>e.to))){
  const own=hits.filter(e=>e.to===id),first=own[0],row=rows.find(r=>r.id===id);
  const total=k=>own.reduce((n,e)=>n+(e[k]||0),0);
  const damage=row?.damage??total('damage'),healing=row?.healing??total('healing'),absorbed=row?.absorbed??total('shieldAbsorbed');
  const fallen=row?.defeated||own.some(e=>e.defeated);
  const changes=row?.changes||[];
  // Match applied statuses, never the chance roll, immunity or overflow.
  const control=changes.find(s=>/^(混乱|眩晕|封技|定身|灼烧|破甲)( |（|$)/u.test(s));
  const buff=changes.find(s=>/^(护盾 |方阵（|突进（|坚定（|减伤（|无敌（|解除|削去护盾 |扣减战意 )/u.test(s));
  const intent=changes.find(s=>/^战意(?: [−+]\d+$|净[增减] |不变（)/.test(s));
  const effect=(control||buff||intent||'').split(/[（：]/u)[0];
  const amount=damage?(first.structure?'耐久 −':'损兵 ')+damage:healing?'恢复 '+healing:absorbed?'吸收 '+absorbed:'';
  const detail=fallen?(first.structure?'摧毁':'溃败'):effect;
  if(!amount&&!detail)continue;
  const rank=fallen?4:control?3:damage||healing?2:1;
  results.push({id,name:first.targetName||row?.name||'',amount,detail,rank,value:damage||healing||absorbed});
 }
 return results.sort((a,b)=>b.rank-a.rank||b.value-a.value);
}

export function scheduleBattleActions(events,{clock=0,speed=1,isMajor=()=>false,selectHighlight}={}){
 let cursor=clock,end=clock;
 const groups=groupBattleActions(events);
 const highlight=selectHighlight?.(groups);
 return groups.map(group=>{
  const featured=highlight===group;
  const major=featured||isMajor(group.events),important=major;
  // Routine actions share a beat, with their hits still in recorded order.
  // Only a featured cast separates the preceding and following exchanges.
  if(important)cursor=Math.max(cursor,end);
  const duration=featured?clamp(2450/Math.sqrt(speed),1650,2750):major?clamp(1900/Math.sqrt(speed),1400,2300):480/speed;
  const action={...group,major,important,featured,start:cursor,duration,end:cursor+duration};
  if(major)action.results=tacticHighlights(group.events);
  end=Math.max(end,action.end);
  cursor=important?action.end:cursor+16/speed;
  return action;
 });
}

export function observedUnitAction(b,u){
 const visible=b.sides.flatMap(s=>s.units).filter(t=>t.status==='active'&&(t.side===0||!hidden(b,t)));
 const events=(b.effects||[]).filter(e=>e.from===u.id&&!e.ongoing&&e.damageKind!=='dot'&&e.phase!=='cast');
 const event=events.find(e=>e.skill)||events.find(e=>e.damage>0||e.healing>0||e.shieldAbsorbed>0);
 if(missedTacticArea(event))return {text:event.label+' · '+event.text};
 const target=visible.find(t=>t.id===event?.to);
 if(event)return {text:event.skill?event.label:event.healing?'救治':'攻击',targetId:target?.id,targetName:target?.name};
 const moving=visible.find(t=>u.action===`接近${t.name}`);
 if(moving)return {text:'接近',targetId:moving.id,targetName:moving.name};
 return {text:({候命:'候命','重整攻势':'交战','调整阵线':'调整','策应队友':'策应','脱战准备':'脱战','迟滞行军':'行军','眩晕':'眩晕','混乱 · 阵位失序':'混乱','避战 · 无敌':'避战'})[u.action]||(u.withdrawing?'撤离':u.action?.startsWith('攻击')?'交战':'待机')};
}

// Place compact identity flags inside the board. Stable ID order and a small
// preference for the previous position prevent labels swapping on every hit.
export function placeBattleCaptions(entries,width,height,previous=new Map(),{top=2,left=2}={}){
 const placed=[],placedFaces=[],result=new Map(),padding=3;
 const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.width+padding,b.x+b.width+padding)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height+padding,b.y+b.height+padding)-Math.max(a.y,b.y));
 // Give the top ranks first choice. They have the least space between
 // their helmets and the fixed toolbar, especially on landscape phones.
 for(const entry of [...entries].sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id))){
  const {id,x,y}=entry,w=Math.min(entry.width,width-4),h=Math.min(entry.height,height-4);
  const minY=Math.min(height-h-2,Math.max(2,top));
  const hex=width/14.5,maxDistance=hex*(entry.portraitWidth?1.15:.85);
  const head=entry.headY??y-hex*.27;
  const minX=clamp(left,2,width-w-2);
  const anchor={x:clamp(x-w/2,minX,width-w-2),y:clamp(head-h-2,minY,height-h-2)};
  if(entry.portraitWidth===w&&h>w){
   // In tight ranks the header may clamp several rows to the same point.
   // Try the space immediately below the model and the edges of nearby
   // captions as well. Prefer the same column over covering another face.
   const below=clamp(y+hex*.24,minY,height-h-2),old=previous.get(id);
   const xs=new Set([anchor.x,minX,width-w-2]),ys=new Set([anchor.y,below,minY,height-h-2]);
   for(const q of placed){
    if(Math.abs(q.x-anchor.x)>w*3)continue;
    xs.add(q.x+q.width+padding);xs.add(q.x-w-padding);
    ys.add(q.y+q.height+padding);ys.add(q.y-h-padding);
   }
   let best,lowest=Infinity;
   for(const px of xs)for(const py of ys){
    if(px<minX||px+w>width-2||py<minY||py+h>height-2)continue;
    if(Math.abs(px-anchor.x)>w*1.5||Math.min(Math.abs(py-anchor.y),Math.abs(py-below))>h)continue;
    const p={x:px,y:py,width:w,height:h};
    const covered=placed.reduce((sum,q)=>sum+overlap(p,q),0);
    const bodies=entries.reduce((sum,e)=>sum+overlap(p,{x:e.x-5,y:e.y-6,width:10,height:10}),0);
    const score=covered*4+bodies*.4+Math.abs(px-anchor.x)*2+Math.min(Math.abs(py-anchor.y),Math.abs(py-below)+20)
     +(old?Math.hypot(px-old.x,py-old.y)*.25:0);
    if(score<lowest){best=p;lowest=score;}
   }
   placed.push(best);result.set(id,best);continue;
  }
  const offsets=[[0,0],[-hex*.18,0],[hex*.18,0],[0,-h-3],[-hex*.45,0],[hex*.45,0],[-hex*.75,0],[hex*.75,0],[-hex,0],[hex,0],[0,hex],[-hex*.4,-hex*.45],[hex*.4,-hex*.45],[0,hex*.8],[-hex*.2,hex*.65],[hex*.2,hex*.65]];
  // A crowded label may overlap locally, but must not become another unit's
  // apparent nameplate. Focus raises the actual unit and its own caption.
  for(let dy=-1;dy<=0;dy++)for(let dx=-1;dx<=1;dx++)offsets.push([dx*hex*.22,dy*hex*.22]);
  let candidates=offsets.map(([dx,dy])=>({x:clamp(anchor.x+dx,minX,width-w-2),y:clamp(anchor.y+dy,minY,height-h-2),width:w,height:h})).filter(p=>entry.headY===undefined?Math.hypot(p.x+w/2-x,p.y+h/2-y)<=maxDistance:Math.hypot(p.x-anchor.x,p.y-anchor.y)<=maxDistance);
  if(!candidates.length)candidates=[entry.headY===undefined?{x:clamp(x-w/2,minX,width-w-2),y:clamp(y-h/2,minY,height-h-2),width:w,height:h}:{...anchor,width:w,height:h}];
  if(entry.portraitWidth&&entry.headY!==undefined){
   const above=candidates.filter(p=>p.y+h<=y-2);
   if(above.length)candidates=above;
  }
  const old=previous.get(id);
  const cost=p=>{
   const size=entry.portraitWidth||0,face={...p,width:size,height:size},protectedSize=hex*.22;
   const bodyOverlap=size?entries.filter(e=>e.id!==id).reduce((n,e)=>n+overlap(face,{x:e.x-protectedSize/2,y:e.y-protectedSize/2,width:protectedSize,height:protectedSize}),0):0;
   const faceOverlap=size?placed.reduce((n,q)=>n+overlap(face,q),0)+placedFaces.reduce((n,q)=>n+overlap(p,q),0):0;
   return placed.reduce((n,q)=>n+overlap(p,q),0)+faceOverlap*12+bodyOverlap*2+Math.hypot(p.x-anchor.x,p.y-anchor.y)*2+(old?Math.hypot(p.x-old.x,p.y-old.y)*.12:0);
  };
  candidates.sort((a,b)=>cost(a)-cost(b));let best=candidates[0];
  placed.push(best);if(entry.portraitWidth)placedFaces.push({...best,width:entry.portraitWidth,height:entry.portraitWidth});result.set(id,best);
 }
 return result;
}
