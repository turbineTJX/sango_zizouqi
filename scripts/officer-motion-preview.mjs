// The design reader uses the game's own model rig and effect strokes.
// Two synchronized specimens, no AI, orders, combat resolution or save data.
import * as T from '../vendor/three/three.module.js';
import {createTroopModel,animateTroopModel,troopModelAnchors} from '../art-troop-models.mjs';
import {createSiegeModel} from '../art-siege-models.mjs';
import {createShipModel} from '../art-ship-models.mjs';
import {animateModelParts} from '../art-model-parts.mjs';
import {paintTacticSource,paintTacticTarget} from '../battle-tactic-strokes.mjs';
import {tacticMotion} from '../battle-tactic-motion.mjs';

const W=400,H=200,CELL=105;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const distanceShots=new Set(['rain','aim','low','bolts','broadside','fire','stone','seal','read','raid','stakes','pincer','disorder']);
const mobileStrike=new Set(['charge','wake','ram']);
function lighting(scene){
  const light=new T.DirectionalLight(0xffe9c2,2.65);
  light.position.set(-210,310,155);
  const back=new T.DirectionalLight(0xc7e6ff,1.12);
  back.position.set(170,55,-170);
  scene.add(new T.HemisphereLight(0xfff5e1,0xa3b4ae,2.28),light,back);
}

function stage(){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true});
  if(!context)return null;
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
  const height=2*H;
  renderer.setSize(W*1.5,height*1.5,false);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(0,W,height,0,.1,1000);
  camera.position.z=500;lighting(scene);
  const actors=new Map();
  function get(form,side,row,role){
    const key=[form.id,side,row,role].join('/');
    if(actors.has(key))return actors.get(key);
    const model=form.family==='ship'?createShipModel(form.id):form.family==='siege'?createSiegeModel(form.id):createTroopModel(form.id,side);
    const root=new T.Group(),tilt=new T.Group();root.add(tilt);tilt.add(model);scene.add(root);
    tilt.rotation.x=model.userData.nativeTroop?.72:.63;
    if(model.userData.nativeVehicle){
      if(side)model.rotation.y=Math.PI;
      model.traverse(n=>{
        if(n.material?.name==='vehicle-livery'){
          n.material=n.material.clone();n.material.color.set(side?'#9c442a':'#355e87');
        }
      });
    }
    root.scale.setScalar(form.family==='cavalry'?32:model.userData.nativeTroop?37:33);
    const actor={root,model};actors.set(key,actor);return actor;
  }
  return {
    begin(){for(const actor of actors.values())actor.root.visible=false;},
    actor(form,side,row,p,point,s,hit){
      const obj=get(form,side,row,s?'caster':'recipient'),moving=s&&mobileStrike.has(s.stroke);
      obj.root.visible=true;obj.root.position.set(point.x,height-point.y-row*H,0);
      const time=p*1.52;
      if(obj.model.userData.nativeTroop){
        animateTroopModel(obj,{tactic:s,kind:s?.kind||'strike',time,facing:side?-1.43:1.43,progress:s?p:1,
          moving:moving&&p<.52,moveProgress:ease((p-.08)/.44),reaction:hit,maxMembers:form.family==='cavalry'?4:6});
        return troopModelAnchors(obj,height-row*H);
      }
      animateModelParts(obj,s?p:1,moving?time:0,false,s);
      return [{x:point.x,y:point.y,size:CELL*.7,facing:side?-1:1}];
    },
    finish(){renderer.render(scene,camera);return canvas;}
  };
}

function field(water){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d');
  const g=c.createLinearGradient(0,0,0,H);
  g.addColorStop(0,water?'#355966':'#656645');g.addColorStop(.44,water?'#56818a':'#a29a62');g.addColorStop(1,water?'#254e58':'#63633d');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  for(let i=0;i<1350;i++){
    const x=(i*197.91)%W,y=(i*93.7+Math.sin(i)*50+H)%H;
    c.fillStyle=i%3?'#1d2b2620':'#f8efad24';
    c.beginPath();c.ellipse(x,y,water?i%13+2:i%6+1,water?.44:.8,water?-.11:i*.53,0,Math.PI*2);c.fill();
  }
  const shade=c.createRadialGradient(196,110,50,198,95,241);
  shade.addColorStop(0,'#1b282100');shade.addColorStop(1,'#08191581');
  c.fillStyle=shade;c.fillRect(0,0,W,H);
  return canvas;
}
const ground=field(false),river=field(true);
function base(c,point,water,side,fallback){
  c.save();c.translate(point.x,point.y);
  c.fillStyle='#110e085c';c.beginPath();c.ellipse(5,4,47,water?12:23,-.04,0,Math.PI*2);c.fill();
  if(water){
    c.strokeStyle='#c3e2dd63';c.lineWidth=1.6;
    for(let j=0;j<3;j++){c.beginPath();c.moveTo(-48,j*4);c.quadraticCurveTo(0,23+j*3,44,j*4);c.stroke();}
  }
  if(fallback)for(const i of [-1,0,1])for(const j of [-1,0,1]){
    c.fillStyle=side?'#8a3a26':'#265370';c.strokeStyle='#e7d8ad';
    c.fillRect(i*21-7,j*14-19,14,16);c.strokeRect(i*21-7,j*14-19,14,16);
  }
  c.restore();
}
function sample(form,tactic,progress){
  const k=tactic.stroke, self=['shield','ranks'].includes(k);
  const friendly=tactic.kind==='support'||tactic.kind==='shield';
  const rush=mobileStrike.has(k);
  const start=self?200:distanceShots.has(k)||friendly||rush?78:137;
  const end=self?200:rush?309:start===78?316:264;
  const y=135;
  const move=rush?(end-start-111)*ease((progress-.08)/.44):0;
  const from={x:start,y},to={x:end,y},actor={x:start+move,y};
  const event={skill:true,from:'unit',to:self?'unit':'target',side:0,damage:friendly?0:1,pairedShot:k==='bolts'};
  const target= form.family==='ship'?{id:'ship',family:'ship'}:
    k==='low'?{id:'cavalry',family:'cavalry'}:
    k==='charge'||k==='aim'?{id:'archer',family:'archer'}:
    {id:'spear',family:'spear'};
  return {from,to,actor,self,target,event,side:friendly?0:1};
}

export function createComparison(panel,skills,forms) {
  const el=selector=>panel.querySelector(selector);
  const views=[...panel.querySelectorAll('canvas')].map(canvas=>{
    canvas.width=600;canvas.height=300;
    const c=canvas.getContext('2d');c.scale(1.5,1.5);return c;
  });
  const slider=el('input'),pause=el('[data-pause]'),expand=el('[data-expand]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const modal=document.getElementById('motion-focus');
  let models,form,actions,frame,host,visible=false,last=0,speed=1;
  let time=reduced.matches?.62:.16,playing=!reduced.matches,dirty=true;
  function draw(){
    if(!form || !panel.isConnected)return;
    if(models===undefined) {
      try{models=stage();}catch{models=null;}
      if(!models)el('[data-warning]').hidden=false;
    }
    const p=clamp(time),water=form.family==='ship';
    models?.begin();
    const scenes=views.map((c,row)=>{
      const s=actions[row],scene=sample(form,s,p);
      const {actor,self,to,target,side}=scene;
      c.drawImage(water?river:ground,0,0);
      base(c,actor,water,0,!models);
      const anchors=models?.actor(form,0,row,p,actor,s,0)||[{...actor,size:55}];
      if(!self){
        base(c,to,water,side,!models);
        const recoil=side?.18*Math.sin(Math.PI*clamp((p-.52)/.24)):0;
        models?.actor(target,side,row,p,to,null,recoil);
      }
      return {...scene,anchors};
    });
    const layer=models?.finish();
    views.forEach((c,row)=>{
      if(layer)c.drawImage(layer,0,row*300,600,300,0,0,W,H);
      const s=actions[row],{event,from,to,actor,anchors}=scenes[row];
      paintTacticSource({ctx:c},s,p,actor,CELL,anchors,0);
      paintTacticTarget({ctx:c},s,event,p,from,to,CELL);
    });
    slider.value=Math.round(p*100);
    el('output').textContent=p<.24?'起手':p<.52?'出手':p<.8?'命中':'收势';
    dirty=false;
  }
  function tick(now){
    frame=0;
    if(document.hidden || !visible || !panel.isConnected){last=0;return;}
    if(playing && last)time=(time+Math.min(now-last,90)*speed/1650)%1.18;
    if(dirty || playing)draw();
    last=now;
    if(playing)frame=requestAnimationFrame(tick);
  }
  function refresh(){
    dirty=true;last=0;
    if(!frame)frame=requestAnimationFrame(tick);
    pause.textContent=playing?'暂停':'播放';
  }
  pause.onclick=()=>{playing=!playing;refresh();};
  slider.oninput=()=>{time=Number(slider.value)/100;playing=false;refresh();};
  el('[data-replay]').onclick=()=>{time=0;playing=true;refresh();};
  el('[data-slow]').onclick=e=>{
    speed=speed===1?.5:1;e.currentTarget.setAttribute('aria-pressed',speed!==1);refresh();
  };
  reduced.onchange=()=>{if(reduced.matches){time=.62;playing=false;refresh();}};
  const visibility=new IntersectionObserver(entries=>{
    visible=entries.at(-1).isIntersecting;refresh();
  });
  visibility.observe(panel);
  document.addEventListener('visibilitychange',refresh);
  function show(skill,unitForm){
    const next=[skill.skill,skill.advanced].map(label=>tacticMotion({label,skill:true}));
    if(playing&&(form?.id!==unitForm.id||actions?.[0]!==next[0]))time=.06;
    actions=next;form=unitForm;
    panel.querySelectorAll('figcaption strong').forEach((n,i)=>n.textContent=i?skill.advanced:skill.skill);
    el('[data-hint]').textContent=actions[1].hint;
    refresh();
  }
  // The enlarged view can browse every pair without changing the selected
  // officer, filters, aptitude or loadout in the page underneath it.
  const picker=modal.querySelector('select');
  let original,selected;
  const examples=skills.map(skill=>forms.find(f=>f.name===skill.role&&f.names.includes(skill.skill))||
    forms.find(f=>f.names.includes(skill.skill)));
  skills.forEach((s,i)=>picker.add(new Option(examples[i].name+'　'+s.skill+' / '+s.advanced,s.skill)));
  function browse(index){
    picker.selectedIndex=(index+skills.length)%skills.length;
    const i=picker.selectedIndex;
    if(i===original.index)show(selected,original.form);
    else show(skills[i],examples[i]);
  }
  modal.querySelector('[data-prev]').onclick=()=>browse(picker.selectedIndex-1);
  modal.querySelector('[data-next]').onclick=()=>browse(picker.selectedIndex+1);
  picker.onchange=()=>browse(picker.selectedIndex);
  expand.onclick=document.getElementById('motion-gallery').onclick=()=>{
    if(modal.open){modal.close();return;}
    picker.value=actions[0].base;
    original={form,index:picker.selectedIndex};
    picker.selectedOptions[0].text=form.name+'　'+actions[0].base+' / '+actions[1].advanced;
    modal.append(panel);expand.textContent='收起';modal.showModal();refresh();
  };
  modal.onclose=()=>{
    const {index}=original,skill=skills[index];
    picker.options[index].text=examples[index].name+'　'+skill.skill+' / '+skill.advanced;
    host.append(panel);expand.textContent='放大';show(selected,original.form);
  };
  return function compare(parent,skill,unitForm){
    selected=skill;
    host=parent;
    host.append(panel);
    show(skill,unitForm);
  };
}
