import {paintStatusAnimations} from './battle-status-animation.mjs';
// Read-only body choreography, shared by soldier atlases and native models.
// Offsets are fractions of a soldier's body, never new battlefield positions.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export function casualtyFrame(progress,{reduced=false,defeated=true}={}){
 const p=clamp(progress),ease=n=>{const q=clamp(n);return q*q*(3-2*q);};
 return {opacity:defeated?1-ease((p-.62)/.38):1-p,fall:reduced||!defeated?0:ease(p/.7)};
}
// Poses may share a stance. The painted effects each have a distinct renderer.
const groups={
 protection:['shield','invincible','ward','resolve'],brace:['phalanx'],swift:['rapidAdvance'],
 weapon:['burningAttack'],stagger:['armorBreak'],stun:['stun'],confuse:['confuse'],burn:['burn'],seal:['seal'],
};
export const STATUS_BODY_CHANNELS=Object.freeze(Object.fromEntries(Object.entries(groups).flatMap(([channel,keys])=>keys.map(key=>[key,channel]))));
export function unitStatusMotion(statuses=[],time=0,index=0,reduced=false){
 const channels=new Set(statuses.map(s=>STATUS_BODY_CHANNELS[s.key]).filter(Boolean));
 const has=k=>channels.has(k),phase=index*1.73,t=reduced?0:time;
 const body={x:0,y:0,lean:0,turn:0,spread:1,stance:0,gait:1,opacity:1,tint:null,tintAmount:0,
  blocked:has('stun')||has('confuse'),rooted:has('stun')||has('brace'),channels:[...channels]};
 const tint=(color,amount)=>{body.tint=color;body.tintAmount=amount;};
 if(has('protection')){body.stance=.055;tint('#9bc6d2',.12);}
 if(has('brace')){body.spread=.83;body.stance=.09;body.lean=-.035;tint('#adbba8',.09);}
 if(has('swift')){body.gait=1.35;body.lean=.035;tint('#d6c99a',.08);}
 if(has('weapon'))tint('#eea164',.1);
 if(has('stagger')){body.spread=1.14;body.x=Math.sin(phase)*.045;body.y=Math.cos(phase)*.025;tint('#ba9686',.13);}
 if(has('seal')){body.stance=.03;tint('#b39fb7',.12);}
 if(has('burn')){body.lean+=Math.sin(t*9+phase)*.018;tint('#e7a06d',.15);}
 if(has('stun')){body.stance=.09;body.lean=Math.sin(t*3+phase)*.075;body.gait=0;}
 if(has('confuse')){body.spread=1.12;body.turn=Math.floor(t*.9+index*.7)%4;body.x+=Math.sin(t*2+phase)*.055;body.y+=Math.cos(t*1.6+phase)*.025;body.lean=Math.sin(t*2+phase)*.065;}
 if(reduced){body.x=0;body.y=0;body.lean=0;body.turn=0;body.stance=0;body.spread=1;body.gait=0;}
 return body;
}
export const troopFormation=type=>type==='cavalry'?[[-.23,-.12],[.22,-.12],[0,.08]]:[[-.27,-.16],[0,-.16],[.27,-.16],[-.27,.08],[0,.08],[.27,.08]];
export function troopAttackFrame(progress,index=0){
 // Each rank readies separately and reaches the striking frame at .52.
 const delay=(index%3)*.018,p=clamp(progress);
 return p<.52?clamp((p-delay)/(.52-delay))*.65:.65+(p-.52)/.48*.35;
}
export function troopBodyAnchors(fx,id,p,cell,type){
 const anchors=id&&fx.bodyAnchors?.(id);
 return anchors?.length?anchors:troopFormation(type).map(([x,y])=>({x:p.x+x*cell,y:p.y+(y+.03)*cell,size:cell*.5,facing:0}));
}
export function drawArmorProtection(fx,p,cell,{id,alpha=.6,color='#9bcbd7',pulse=0}={}){
 const c=fx.ctx;c.save();
 for(const b of troopBodyAnchors(fx,id,p,cell)){
  const s=b.size,x=b.x+s*.17*(b.facing||1),y=b.y-s*.37;
  c.globalAlpha=alpha*(.45+pulse*.4);c.strokeStyle=color;c.fillStyle=color;c.lineWidth=1.2+pulse;
  c.beginPath();c.moveTo(x-s*.11,y-s*.14);c.lineTo(x+s*.11,y-s*.14);c.lineTo(x+s*.095,y+s*.04);c.lineTo(x,y+s*.14);c.lineTo(x-s*.095,y+s*.04);c.closePath();c.stroke();
  c.globalAlpha=alpha*.1;c.fill();
 }
 c.restore();
}

export function drawTroopStatuses(fx,u,p,cell,time){
 const anchors=troopBodyAnchors(fx,u.id,p,cell,u.type);
 paintStatusAnimations(fx,u,anchors,cell,time);
}
