// Short-lived weapon, dust, water and cloth marks. All coordinates below
// are fractions of the current cell, projected onto receipt positions only.
const pi=Math.PI,clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const ink='#362c27',steel='#9be1ef',glint='#fff8cd',gold='#ffc363',rust='#b43e25',jade='#6bdabd';
function path(c,points,fill,alpha,edge,width=.012){
  c.beginPath(); c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.globalAlpha=clamp(alpha);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
}
function mark(c,x,y,dx,dy,width,color,a){
  const length=Math.hypot(dx,dy)||1,nx=dy*width/length,ny=-dx*width/length;
  path(c,[x,y,x+dx*.7+nx,y+dy*.7+ny,x+dx,y+dy,x+dx*.7-nx,y+dy*.7-ny],color,a);
}
function flecks(c,t,count,a,color,force=1,wood=false){
  for(let i=0;i<count;i++){
    const angle=2.4*i+.6, speed=(.19+.033*(i%7))*force;
    const x=Math.cos(angle)*speed,y=-.19+Math.sin(angle)*speed*.76;
    const px=x*t,py=y*t+.31*t*t;
    mark(c,px,py,x*.25,(y+.62*t)*.25,wood?.019:.011,i%3?color:glint,a*(1-t));
  }
}
function dust(c,t,a,count=6,foam=false){
  for(let i=0;i<count;i++){
    const side=i%2?1:-1, f=clamp(t*1.28-(i%3)*.1), size=(.027+.015*(i%4))*(.54+f);
    c.globalAlpha=clamp(a*(1-f)*.73);
    c.fillStyle=foam?(i%3?'#bcf4ef':'#f3fff3'):(i%2?'#d2ac75':'#f6d496');
    c.beginPath();
    c.ellipse(side*(.05+(.13+i*.044)*f),.04-.06*f+.025*Math.sin(i*3),size,size*.64,side*.3,0,2*pi);
    c.fill();
  }
}
// A tapered blade trace, always local to the weapon or point of contact.
function edge(c,x,y,angle,rise,length,a,color,width=.04){
  c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(-length*.5,0);
  c.quadraticCurveTo(0,rise,length*.5,0);
  c.quadraticCurveTo(0,rise+width*2,-length*.5,0);
  c.globalAlpha=clamp(a);c.fillStyle=color;c.fill();c.restore();
}
function gleam(c,x,y,size,a){
  mark(c,x-size,y,size*2,0,size*.09,glint,a);
  mark(c,x,y-size*.65,0,size*1.3,size*.095,'#fff',a);
}
function shield(c,x,y,s,tilt,a,up){
  c.save();c.translate(x,y);c.rotate(tilt);c.scale(s,s);
  const rim=up?gold:steel;
  path(c,[-.098,-.102,0,-.14,.098,-.102,.084,.056,0,.134,-.084,.056],up?'#862f21':'#20445a',a,rim,.016);
  path(c,[0,-.126,.08,-.094,.064,.048,0,.108],rim,a*.42);
  mark(c,0,-.12,0,.22,.015,glint,a);mark(c,-.08,-.028,.16,0,.013,rim,a);
  c.restore();
}
function standard(c,x,y,s,theta,a,up,fold){
  c.save();c.translate(x,y);c.rotate(theta);c.scale(s,s);
  const rim=up?gold:glint;
  path(c,[0,.06,0,-.24],null,a,rim,.016);
  const f=.04*Math.sin(fold);
  path(c,[0,-.22,.09,-.23+f*.45,.22,-.18+f,.145,-.14+f,.19,-.082+f,.072,-.115,0,-.1],
    up?rust:'#176d69',a,rim,.012);
  mark(c,.025,-.15,.123,-.007+f,.012,rim,a);c.restore();
}
function spear(c,x,y,r,s,a,up){
  c.save();c.translate(x,y);c.rotate(r);
  mark(c,-s,0,s,0,.018,ink,a);mark(c,-s,0,s,0,.009,up?gold:steel,a);
  path(c,[-.145,-.036,0,0,-.145,.036,-.117,0],up?gold:steel,a,glint,.006);
  path(c,[-.16,-.02,-.25,.056,-.16,.016],rust,a);c.restore();
}
function flame(c,x,y,h,t,a,up){
  c.save();c.translate(x,y);c.scale(h,h);
  const bend=.25*Math.sin(t*9+x*27);
  for(let i=0;i<3;i++){
    const w=.27-i*.065,tip=1-i*.23;
    c.globalAlpha=clamp(a*(i===0?.79:.98));c.fillStyle=['#bb3317','#ff9425','#fff3a0'][i];
    c.beginPath();c.moveTo(-w,0);
    c.bezierCurveTo(-w*1.28,-.38,bend-.19,-tip*.61,bend,-tip);
    c.quadraticCurveTo(bend+.01,-tip*.52,w*.76,-tip*.35);
    c.quadraticCurveTo(w*1.45,.07,0,.04);
    c.fill();
  }
  if(up)mark(c,-.2,-.82,.05,-.17,.032,glint,a);
  c.restore();
}
const arrows=new Set(['rain','aim','low','bolts','broadside','stone','fire']);
function missiles(c,s,t,dx,dy,a,full,pairedShot){
  const {stroke:k,up}=s,rock=k==='stone',lit=k==='fire';
  const count=k==='bolts'?(pairedShot?2:1):!full?(up&&k==='rain'?3:1):k==='rain'?(up?7:4):k==='broadside'?(up?6:3):k==='low'?(up?3:2):1;
  const height=rock?.81:k==='rain'?.62:k==='low'?.06:k==='aim'?.1:k==='bolts'?.15:.36;
  for(let i=0;i<count;i++){
    const lane=i-(count-1)/2, q=t-(k==='bolts'?i*.13:(i%4)*.042)*Math.sin(pi*t);
    const arc=height+Math.abs(lane)*(k==='rain'?.075:.024);
    const fan=k==='broadside'?lane*.075*(up?1-2*q:1):lane*.048*q;
    const width=k==='rain'?.091:.046;
    const x=dx*q+lane*width*q, y=dy*q-4*arc*q*(1-q)+fan;
    const angle=Math.atan2(dy-4*arc*(1-2*q),dx+lane*width);
    c.save();c.translate(x,y);c.rotate(angle);
    if(rock){
      if(up)for(let j=0;j<5;j++)mark(c,-.32+j*.042,.045*Math.sin(j*3+t*5),.048,-.01,.019,'#dbb383',a);
      c.rotate(t*7);
      path(c,[-.085,-.055,-.015,-.105,.084,-.06,.098,.032,.02,.104,-.084,.058],'#62594e',a,up?gold:'#cabca2',.014);
      path(c,[-.08,-.05,-.014,-.096,.06,-.05,-.012,.006],'#b1a28c',a);
    }else{
      if(lit){
        c.save();c.rotate(-pi/2);flame(c,0,-.02,up?.37:.25,t,a,up);c.restore();
      }
      if(up && full){
        if(k==='aim')for(const sign of [-1,1])edge(c,-.14,sign*.033,0,sign*.075,.27,a,gold,.014);
        if(k==='bolts')edge(c,-.15,0,0,Math.sin(i*pi+q*pi*3)*.105,.3,a,gold,.023);
      }
      const len=k==='aim'?.36:k==='bolts'?.25:.225;
      mark(c,-len,0,len,0,.024,ink,a);mark(c,-len,0,len,0,.012,up?gold:glint,a);
      path(c,[-.066,-.026,.026,0,-.066,.026,-.045,0],up?gold:steel,a,glint,.006);
      path(c,[-len,.03,-len+.065,0,-len,-.03,-len+.014,0],up?rust:steel,a);
    }
    c.restore();
  }
}

export function paintTacticSource(fx,s,p,from,cell,anchors,side){
  if(fx.reduced || p<=0 || p>=.52)return;
  const c=fx.ctx,rise=ease(p/.24),release=ease((p-.24)/.28);
  const a=rise*(1-release),up=s.up,dir=side===1?-1:1;
  c.save();c.translate(from.x,from.y);c.scale(cell*dir,cell);
  if(s.kind==='support'||s.kind==='control'){
    standard(c,.025,-.2-.13*rise,.93,.32*release-.21*rise,a,up,p*13);
  }else if(s.kind==='shield'){
    for(const j of [-1,0,1])spear(c,.22+.12*rise,-.17+j*.092,-.32+.3*rise,.26,a,up);
  }else if(s.kind==='charge'){
    if(s.stroke==='wake')dust(c,release,a,6,true);
    else if(s.stroke!=='ram')dust(c,release,a);
  }
  c.restore();
  for(const [i,b] of anchors.slice(0,fx.mode==='clear'?1:up?4:2).entries()){
    const size=b.size||cell*.45, facing=b.facing||dir;
    c.save();c.translate(b.x+size*.22*facing,b.y-size*.56);c.scale(size,size);
    gleam(c,0,0,(up?.24:.15)*rise,a*(1-i*.12));c.restore();
  }
}

// Bearings are local to the hit. Never extend a line back to the attacker.
function closeContact(c,s,t,a,theta,full,pairedShot){
  const {up,stroke:k}=s, rim=up?gold:steel;
  const reach=ease(t*2.9),swing=(1-reach)*.32;
  c.save(); c.rotate(theta);
  switch(k){
    case 'charge':
      for(const sign of [-1,1]){
        mark(c,-.43,sign*.13,.5+reach*.1,-sign*.13,.025,rim,a);
        if(up)edge(c,.04+reach*.12,sign*(.075+.15*reach),sign*.57,sign*.15,.5,a,glint,.033);
      }
      if(full)flecks(c,t,up?16:6,a,rim,up?1.87:1.22);
      break;
    case 'thrust':
      spear(c,.08+.13*reach,0,0,.53,a,up);
      if(up)for(const sign of [-1,1])for(let i=0;i<3;i++){
        const x=.085+i*.078;mark(c,x,sign*(.03+.1*reach),.072,sign*.095,.013,glint,a);
      }
      break;
    case 'sweep':case 'breakout':case 'pursuit':case 'chop':{
      const blade=k==='chop'?-1.22:k==='pursuit'?-.66:k==='breakout'?.26:.05;
      edge(c,0,-.08+reach*.09,blade-swing,-.32,.8,a,rim,.067);
      edge(c,0,-.09+reach*.09,blade-swing,-.335,.8,a,glint,.017);
      if(up){
        if(k==='chop'){
          for(const sign of [-1,1])path(c,[0,0,.13,sign*.05,.09,sign*.1,.23,sign*(.1+.12*reach)],null,a,gold,.024);
        }else{
          edge(c,-.04,.04+reach*.05,k==='sweep'?-.13:-blade+.1,.24,k==='pursuit'?.52:.79,a,glint,.045);
          if(k==='breakout')edge(c,.14,.09,1.12,-.21,.6,a,gold,.035);
        }
      }
      if(full)flecks(c,t,up?10:5,a,rim);
      break;
    }
    case 'roar':
      for(let n=0;n<(up?3:1);n++){
        const q=clamp(t*1.5-n*.16);
        edge(c,q*.37-n*.042,0,pi/2,-.28,.46+.38*q,a*(1-q),n===1?glint:rim,.038);
        if(up)for(const sign of [-1,1])mark(c,.06,sign*.16,.19,sign*.14,.018,gold,a*.85);
      }
      break;
    case 'ram':
      for(let j=-1;j<=1;j++)mark(c,-.32,.09*j,.36,0,.03,j===0?glint:rim,a);
      if(up)for(const sign of [-1,1])path(c,[0,0,.045,.08*sign,.13,.12*sign,.11,.29*sign],null,a,glint,.02);
      if(full)flecks(c,t,up?19:7,a,'#e9b775',1.4,true);
      break;
    case 'wake':case 'broadside':
      for(const sign of [-1,1]){
        edge(c,.08+reach*.12,sign*.17,-sign*.72,.22*sign,.55,a,'#93e4ec',.068);
        if(up)edge(c,-.09,sign*.24,-sign*.92,.21*sign,.58,a,glint,.045);
      }
      if(full)flecks(c,t,up?17:8,a,'#bff7fa',up?1.42:1);
      break;
    default:
      if(full)flecks(c,t,up?12:5,a,rim,k==='stone'?1.4:.86);
      if(up && k==='aim')for(let j=0;j<3;j++)mark(c,-.27,(j-1)*.11,.54,-(j-1)*.15,.018,glint,a);
      if(k==='bolts')for(const sign of pairedShot?[-1,1]:[0])mark(c,-.18,.04*sign,.31,0,up?.03:.017,rim,a);
  }
  c.restore();
  if(full && ['sweep','breakout','ram','charge','low','stone','wake','broadside'].includes(k)){
    c.save();c.translate(0,.14);dust(c,t,a,up?11:5,k==='wake'||k==='broadside');c.restore();
  }
  gleam(c,0,0,(up?.21:.12)*(1-t),a);
}
function fieldSign(c,s,t,a,dir){
  const {up,stroke:k}=s,accent=up?gold:jade;
  const open=ease(t*3), lift=Math.sin(pi*clamp(t*1.35));
  c.save();c.scale(dir,1);
  switch(k){
    case 'ranks':case 'shield':case 'relief':
      for(let j=-1;j<=1;j++){
        if(!up && k==='shield' && j!==0)continue;
        const x=j*(.18+(1-open)*(up?.12:.04));
        shield(c,x,.02-.065*lift+Math.abs(j)*.04,k==='ranks'?.88:1.15,j*(.18-.12*open),a,up);
      }
      if(k==='ranks')for(const j of [-1,0,1])spear(c,j*.175+.08,-.14,-1.22,.29,a*.8,up);
      if(up && k!=='shield')for(const j of [-1,1])
        shield(c,j*.27,-.11*open,.72,j*-.72,a*.9,true);
      break;
    case 'rally':case 'drum':case 'march':case 'disorder':case 'raid':{
      const sign=k==='disorder'?-1:1, flags=k==='rally'?3:k==='march'?(up?3:2):k==='disorder'?2:1;
      for(let i=0;i<flags;i++){
        const j=i-(flags-1)*.5;
        const tilt=k==='disorder'?j*(1.1+open):k==='march'?.54:k==='raid'?-.96*open:j*(1-open)*.6;
        const x=j*(.18+(1-open)*.085)+(k==='march'?t*.21:0)-.075;
        standard(c,x,.045-lift*.14*sign+i*(k==='march'?-.04:0),flags===1?1.45:1,tilt,a,up,t*10+i);
      }
      if(up)for(const j of [-1,1]){
        const y=k==='raid'?0:k==='march'?.1:-.04;
        edge(c,j*(.17+.15*open),y-lift*.06,j*(k==='drum'?-.95:.42),j*.15,.32,a,accent,.035);
        if(k==='rally'||k==='drum')standard(c,j*.205,-.06-.1*lift, .78,j*.42,a*.92,true,t*8+j);
      }
      break;
    }
    case 'palisade':case 'stakes':{
      for(let i=-2;i<=2;i++){
        const y=.11-.165*ease(t*5-Math.abs(i)*.25);
        if(k==='stakes'){
          spear(c,i*.11,y-.11,-1.05,.32,a,up);
          if(up)spear(c,i*.11+.055,y-.13,-2.05,.31,a,true);
        }else{
          const x=i*.093;
          path(c,[x-.038,.14,x-.038,y-.13,x,y-.23,x+.038,y-.13,x+.038,.14],'#72472c',a,up?gold:glint,.012);
        }
      }
      if(up && k==='palisade')for(const y of [-.035,.069])
        path(c,[-.27,y,.27,y],null,a,gold,.036);
      break;
    }
    case 'pincer':
      for(const j of [-1,1]){
        spear(c,j*(.21-.18*open),0,j>0?pi:0,.32,a,up);
        if(up)spear(c,0,j*(.21-.18*open),-j*pi/2,.3,a,true);
      }
      break;
    case 'seal':case 'read':{
      const q=k==='read'?open:1-open;
      for(let i=-2;i<=2;i++){
        c.save();c.translate(i*(.045+.055*q),-.04+.042*Math.abs(i)*q);c.rotate(i*q*.33);
        path(c,[-.021,-.125,.021,-.125,.021,.125,-.021,.125],i%2?'#925634':'#c88e4c',a,glint,.007);
        for(const y of [-.07,-.025,.025])mark(c,-.015,y,.029,0,.009,ink,a);
        c.restore();
      }
      if(up)for(const j of [-1,1])mark(c,-.175,j*.16,.35,-j*.32,.029,j===1?gold:rust,a);
      break;
    }
  }
  c.restore();
}

const signs=new Set(['ranks','shield','relief','rally','drum','march','disorder','raid','palisade','stakes','pincer','seal','read']);
export function paintTacticTarget(fx,s,e,p,from,to,cell){
  const {up,stroke:k}=s,c=fx.ctx, dir=e.side===1?-1:1;
  if(p<.24 || p>=1 || (e.from===e.to && !signs.has(k)))return;
  const full=!fx.reduced && fx.mode!=='clear',x=from.x,y=from.y-cell*.25;
  const dx=(to.x-x)/cell,dy=(to.y-cell*.1-y)/cell,theta=Math.atan2(dy,dx);
  if(p<.52){
    if(fx.reduced || e.from===e.to || e.splash)return;
    const t=(p-.24)/.28;
    c.save();c.translate(x,y);c.scale(cell,cell);
    if(arrows.has(k)) missiles(c,s,t,dx,dy,.98,full,e.pairedShot);
    else if(['charge','wake','ram','thrust'].includes(k)){
      c.translate(dx*t,dy*t);c.rotate(theta);
      const spread=k==='ram'?.065:.115;
      if(k==='thrust')spear(c,.055,0,0,.44,1,up);
      else for(const j of [-1,1]){
        const color=k==='wake'?'#ceffff':up?gold:'#f7d89b';
        edge(c,-.15,j*spread,-j*.4,-j*.09,.33,.94,color,.025);
        if(up)edge(c,-.24,j*spread*1.64,-j*.5,-j*.1,.25,.95,glint,.028);
      }
    }
    c.restore();
    return;
  }
  const failed=e.resolution?.success===false || /免疫|未命中|未生效|无效|未触发|未成功/.test(e.text||'');
  if(e.missed || (failed && !e.damage && !e.shieldAbsorbed))return;
  const t=fx.reduced?.24:(p-.52)/.48;
  const a=fx.reduced?.75:clamp((1-t)*1.6);
  c.save();c.translate(to.x,to.y-cell*.115);c.scale(cell,cell);c.lineJoin='round';
  if(e.shieldAbsorbed>0 && !e.damage){
    shield(c,0,0,1.22,-dir*.18,a,up);
    if(full)flecks(c,t,5,a,steel);
  }else if(failed){
    // A real hit may have a resisted secondary status.
    gleam(c,0,0,.11*(1-t),a);
  }else if(e.splash && k==='stone'){
    if(full)dust(c,t,a,up?8:4);
    gleam(c,0,0,(up?.14:.09)*(1-t),a);
  }else if(signs.has(k)){
    fieldSign(c,s,t,a,dir);
  }else if(k==='fire'){
    const count=full?(up?7:3):1;
    for(let i=0;i<count;i++){
      const j=i-(count-1)*.5, q=clamp(t*1.22-Math.abs(j)*.07);
      const h=(up?.53:.36)*(1-Math.abs(j)*.075)*(.34+.66*Math.sin(q*pi));
      flame(c,j*(.08+.054*t),.08+.033*Math.sin(j*4),h,q,a,up);
    }
    if(full)flecks(c,t,up?11:5,a,'#ff9a2b');
  }else if(e.damage>0 || e.shieldAbsorbed>0 || k==='roar'){
    // Let the shafts settle in the same footprint as the incoming fan.
    // No new arrows or victims appear at contact.
    if(full && t<.66 && arrows.has(k) && k!=='stone'){
      c.save();c.translate(-dx,.015-dy);
      missiles(c,s,1,dx,dy,1-ease(t/.66),true,e.pairedShot);c.restore();
    }
    closeContact(c,s,t,a,theta,full,e.pairedShot);
  }
  c.restore();
}
