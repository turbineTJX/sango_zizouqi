import * as T from './vendor/three/three.module.js';
import {part,profileGeometry} from './art-model-parts.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {unitStatusMotion} from './battle-unit-motion.mjs';
import {sampleTroopPose,sampleFacing,easePose} from './troop-animation.mjs';
import {treasureAppearance} from './treasure-appearance.mjs';

const TAU=Math.PI*2;
const steel='#68787d',edge='#d0bc8b',dark='#303a3e',leather='#58402d',wood='#785034',skin='#c5916a';
let contactShadowMaterial;
function contactShadow(){
 if(!contactShadowMaterial){
  const size=32,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const r=Math.hypot((x-size/2)/(size/2),(y-size/2)/(size/2));pixels[(y*size+x)*4+3]=Math.round(Math.max(0,1-r)**1.4*145);
  }
  const map=new T.DataTexture(pixels,size,size);map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;
  contactShadowMaterial=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
 }
 return contactShadowMaterial;
}

const joint=(root,name,x,y,z,mesh)=>{const group=new T.Group();group.name=name;group.position.set(x,y,z);if(mesh)group.add(mesh);root.add(group);return group;};
function bladeGeometry(length=.4,width=.075){
 const shape=new T.Shape();shape.moveTo(0,length);shape.lineTo(width,length*.3);shape.lineTo(width*.55,0);shape.lineTo(-width*.55,0);shape.lineTo(-width,length*.3);shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:.025,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:1,steps:1});g.translate(0,0,-.0125);return g;
}

// Each row wraps around the body. Dark recesses at the laces and a bright
// rolled lower edge keep the overlapping plates readable from above.
function lamellae(add,color,count,top,bottom,rx,rz,flare=0){
 const positions=[],indices=[],light=[];
 for(let i=0;i<count;i++){
  const angle=i*TAU/count,start=positions.length/3,drop=flare*.24*Math.cos(angle*2);
  for(const [y,r,shade] of [[bottom-drop,flare,.54],[bottom+.014-drop,flare+.005,1.45],[top-.013,.005,1],[top,0,.52]]){
   for(const [u,facet] of [[-.48,.6],[-.37,1],[.37,1],[.48,.65]]){
    const a=angle+u*TAU/count;
    positions.push((rx+r)*Math.sin(a),y,(rz+r)*Math.cos(a));
    light.push(shade*facet*(1+.1*Math.sin(i*7.1)));
   }
  }
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
   const k=start+row*4+col;
   indices.push(k,k+1,k+4,k+1,k+5,k+4);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('shade',new T.Float32BufferAttribute(light,1));
 g.setIndex(indices);g.computeVertexNormals();add(g,color);
}

function torso(cloth,style){
 const {heavy,rattan,ranged,trim,metal}=style;
 return part('torso-mesh',({add,profile,box,curve})=>{
  profile(cloth,[[-.28,.286,.21,0,0,.58],[-.246,.304,.222],[-.11,.274,.2],[.02,.218,.155],
   [.1,.21,.15],[.38,.263,.189],[.55,.29,.2],[.61,.286,.19],[.675,.172,.136],[.69,.11,.11]],16);
  profile(dark,[[.073,.225,.171],[.31,.263,.198],[.53,.288,.212],[.59,.279,.205],[.65,.18,.144]],16);
  for(let i=0;i<(ranged?3:5);i++){
   const y=.099+i*.097;
   lamellae(add,i%2&&rattan?'#987142':metal,16,y+.105,y,.248+i*.013,.195+i*.008,.009);
  }
  // Straps turn over the shoulders. The crossed collar and scarf stay visible
  // behind the neck guards when the camera looks down on the rear ranks.
  for(const sign of [-1,1]){
   curve(leather,[[sign*.137,.085,.173],[sign*.17,.43,.199],[sign*.19,.588,.172],[sign*.155,.672,0],[sign*.185,.58,-.175],[sign*.15,.35,-.197],[sign*.128,.07,-.17]],.022);
   for(const face of [-1,1])box(trim,sign*.17,.47,face*.209,.052,.048,.024,sign*-.09);
   curve(cloth,[[sign*.23,.617,-.075],[sign*.16,.679,.105],[0,.574,.212],[-sign*.065,.52,.236]],.033);
  }
  profile(cloth,[[.639,.156,.132],[.67,.182,.153],[.714,.158,.147],[.73,.139,.128]]);
  profile(leather,[[.004,.249,.201],[.02,.256,.204],[.086,.253,.2],[.101,.242,.196]]);
  for(const y of [.017,.085])profile('#93693c',[[y,.258,.207],[y+.009,.258,.207]]);
  box(trim,0,.055,.207,.112,.078,.03);box(dark,0,.055,.225,.072,.043,.012);
  box(trim,0,.055,.236,.032,.032,.012,Math.PI/4);
  lamellae(add,metal,heavy?16:12,.01,ranged?-.155:-.226,.259,.199,.078);
  profile(cloth,[[.099,.255,.204],[.111,.259,.208],[.141,.257,.203]]);
 });
}
function head(cloth,index,style){
 const {trim,plume,heavy,metal,ranged}=style;
 const leader=index===0,hair='#2d2420',tuft=leader||heavy?.042:0;
 return part('head-mesh',({profile,box,beam,sphere,curve,add})=>{
  profile(skin,[[-.155,.054,.067,.04],[-.119,.088,.092,.034],[-.061,.112,.107,.028],
   [.004,.122,.12,.019],[.045,.12,.117,.012,0,.68],[.113,.116,.111,.009,0,.48]]);
  profile('#c3906e',[[-.042,.022,.016,.149],[-.024,.025,.022,.147],[.037,.011,.009,.13]],8);
  for(const sign of [-1,1]){
   box('#34201a',sign*.047,.011,.13,.046,.011,.012,sign*.11);
   beam(hair,[sign*.014,.029,.141],[sign*.084,.05,.11],.012,.006);
   if(leader)beam(hair,[sign*.003,-.058,.14],[sign*.072,-.09,.114],.014,.006);
  }
  box('#783f32',0,-.077,.128,.065,.01,.012);
  if(leader)profile(hair,[[-.207,.017,.018,.107],[-.143,.074,.043,.084],[-.109,.087,.035,.084],[-.096,.077,.026,.095]],10);
  // Flared neck guard with a cut-out for the face.
  for(let row=0;row<3;row++){
   const r=.185-row*.014,y=-.15+row*.074;
   add(new T.LatheGeometry([[r,y],[r+.004,y+.011],[r-.024,y+.09]].map(p=>new T.Vector2(...p)),16,.87,TAU-1.74),row===0?dark:metal,0,0,-.008,1,1,1.06);
  }
  for(const sign of [-1,1]){
   curve(trim,[[sign*.117,.083,.095],[sign*.127,-.027,.105],[sign*.142,-.138,.11]],.009);
   curve(leather,[[sign*.119,.045,.084],[sign*.086,-.086,.074],[sign*.028,-.146,.049]],.012);
  }
  profile(heavy?'#414f54':steel,[[.063,.154,.159],[.081,.155,.164],[.16,.147,.151],
   [.225,.118,.126],[.266,.075,.081],[.287,.027,.03]],16);
  profile(dark,[[.055,.164,.176,.009],[.077,.172,.183,.009],[.102,.153,.164]]);
  profile(trim,[[.066,.172,.186,.011],[.079,.173,.187,.011]]);
  for(const sign of [-1,1]){
   curve('#929786',[[sign*.16,.096,0],[sign*.146,.175,0],[sign*.1,.245,0],[0,.288,0]],.009);
   sphere(trim,sign*.092,.091,.145,.01);
  }
  curve(trim,[[0,.073,.196],[0,.172,.153],[0,.255,.104],[0,.292,0],[0,.239,-.119],[0,.099,-.165]],.012);
  box(trim,0,.098,.181,.051,.051,.017,Math.PI/4);
  profile(trim,[[.272,.058,.058],[.305,.051,.051],[.32,.034,.034]],10);
  // Swept horsehair plume, pale for the white-tassel and white-horse units.
  const length=ranged?.113:heavy?.247:.179;
  profile(plume||cloth,[[.307,.028,.031],[.345,.054,.061,-.019],[.379+tuft,.047,.084,-length*.48],[.391+tuft,.028,.069,-length*.86],[.401+tuft,.006,.01,-length*1.32]],9);
 });
}

function upperArm(cloth,style){
 return part('upper-arm-mesh',({profile})=>{
  profile(cloth,[[-.34,.055,.064],[-.276,.095,.098],[-.24,.086,.088],[-.18,.102,.102],[-.13,.092,.102],[0,.091,.096],[.05,.082,.08]]);
  const layers=style.heavy?3:2;
  for(let i=layers-1;i>=0;i--){
   const y=-.051-i*.066,r=(style.heavy?.134:.116)-i*.005;
   profile(style.metal,[[y,r-.009,r+.018],[y+.01,r,r+.023,0,0,1.4],[y+.062,r-.018,r+.004],
    [y+.107,r-.046,r-.023],[y+.124,.023,.036]]);
   profile(i===layers-1?style.trim:dark,[[y,r,r+.022],[y+.012,r+.002,r+.025]]);
  }
 });
}
function forearm(sign,style){
 return part('forearm-mesh',({profile,sphere,box})=>{
  profile(leather,[[-.233,.058,.057],[-.194,.069,.066],[-.062,.084,.08],[.015,.066,.059]]);
  profile(style.metal,[[-.191,.071,.071],[-.174,.074,.073],[-.056,.087,.084],[-.017,.073,.071]],9);
  for(const [y,r] of [[-.19,.075],[-.06,.089]])profile(y<-.1?style.trim:leather,[[y,r,r],[y+.02,r,r]]);
  sphere(skin,0,-.247,.021,.066,.071,.061);
  sphere(skin,-sign*.049,-.231,.052,.034,.045,.039);
  for(const y of [-.244,-.266])box('#91573d',0,y,.078,.065,.006,.006);
 });
}
function leg(cloth,style){
 const root=new T.Group();
 root.add(part('thigh-mesh',({profile})=>{
  profile(cloth,[[-.38,.074,.075],[-.31,.099,.104],[-.286,.088,.099],[-.24,.108,.108],[-.187,.101,.106],[-.092,.119,.121],[.022,.106,.112]]);
 }));
 const knee=joint(root,'knee',0,-.35,0,part('shin-mesh',({profile,sphere,beam})=>{
  profile(leather,[[-.341,.065,.067],[-.267,.07,.075],[-.139,.088,.09,-.01],[-.058,.087,.084],[.027,.074,.07]]);
  profile(style.metal,[[-.245,.076,.076],[-.23,.078,.078],[-.127,.092,.097,-.01],[-.073,.09,.09]]);
  sphere(style.metal,0,0,.042,.098,.092,.071);
  beam(style.trim,[0,-.077,.092],[0,-.232,.078],.011,.006);
  for(const [y,r] of [[-.253,.08],[-.103,.095]])profile(leather,[[y,r,r,-.006],[y+.024,r,r,-.006]]);
 }));
 joint(knee,'ankle',0,-.31,0,part('boot-mesh',({profile})=>{
  profile('#302b26',[[-.065,.083,.143,.062],[-.047,.085,.149,.063],[-.034,.082,.146,.063]]);
  profile('#493a30',[[-.037,.084,.142,.062],[.002,.083,.14,.062],[.029,.076,.105,.035],[.059,.071,.079],[.096,.078,.078]]);
 }));
 return root;
}
function bowWeapon(type){
 const root=new T.Group();root.name='bow-weapon';const length=type==='longbow'?.73:.6;root.userData.bowLength=length;
 root.position.z=-.192;
 root.add(part('bow-limbs',({curve})=>curve(wood,[[0,-length,0],[0,-length*.45,.17],[0,0,.2],[0,length*.45,.17],[0,length,0]],.027)));
 for(const name of ['bow-string-upper','bow-string-lower']){const string=part(name,({add})=>add(new T.CylinderGeometry(.008,.008,1,6),'#b6a686'));root.add(string);}
 root.add(part('nocked-arrow',({add,beam})=>{beam(wood,[0,0,0],[0,0,.56],.012);add(bladeGeometry(.12,.025),edge,0,0,.58,1,1,1,Math.PI/2,0,0);}));return root;
}
function weapon(type,cloth){
 if(type==='archer'||type==='longbow')return bowWeapon(type);
 return part('weapon-mesh',({add,beam,curve,box,sphere})=>{
  if(type==='crossbow'){
   box(wood,0,0,.15,.09,.1,.6);curve(steel,[[-.4,0,.35],[-.2,0,.45],[0,0,.47],[.2,0,.45],[.4,0,.35]],.028);
   beam('#b6a686',[-.4,0,.35],[0,0,.05],.008);beam('#b6a686',[0,0,.05],[.4,0,.35],.008);box(dark,0,.06,.05,.07,.04,.2);
  }else{
   beam(wood,[0,-.65,0],[0,1.15,0],.024);add(bladeGeometry(type==='halberd'?.37:.43,.075),edge,0,1.12,0);
   sphere('#a18b56',0,1.08,0,.038,.05,.038);
   if(type==='halberd'){
    const s=new T.Shape();s.moveTo(.025,1.12);s.quadraticCurveTo(.34,1.12,.26,1.43);s.quadraticCurveTo(.18,1.29,.025,1.28);s.closePath();
    add(new T.ExtrudeGeometry(s,{depth:.026,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:1}),steel);
   }
   curve(cloth,[[0,1.06,0],[-.08,.91,-.02],[-.13,.81,-.05]],.018);
  }
 });
}
function shield(cloth,style){
 return part('shield-mesh',({add,box,sphere,beam})=>{
  if(style.rattan){
   add(new T.CylinderGeometry(.31,.325,.066,24),'#996532',0,0,.055,1,1,1,Math.PI/2);
   for(let i=0;i<6;i++)add(new T.TorusGeometry(.31-i*.043,.022,5,24),i%2?'#a87d44':'#cea367',0,0,.08);
   for(let i=0;i<8;i++)beam(leather,[0,0,.105],[.312*Math.cos(i*TAU/8),.312*Math.sin(i*TAU/8),.098],.011);
  }else{
   const panel=(color,w,h,z)=>{
    const s=new T.Shape();s.moveTo(0,.385);s.lineTo(.211,.31);s.lineTo(.211,-.211);
    s.quadraticCurveTo(.14,-.314,0,-.367);s.quadraticCurveTo(-.14,-.314,-.211,-.211);
    s.lineTo(-.211,.31);s.closePath();
    add(new T.ExtrudeGeometry(s,{depth:.026,bevelEnabled:true,bevelSize:.012,bevelThickness:.009,bevelSegments:1,curveSegments:4}),color,0,0,z,w,h,1);
   };
   panel(dark,1.06,1,0);panel(style.trim,.98,.95,.027);panel(cloth,.89,.9,.055);
   for(const sign of [-1,1]){
    for(const y of [-.214,.037,.277])sphere(style.trim,sign*.172,y,.093,.012);
    beam(style.trim,[0,sign*.255,.097],[sign*.127,0,.097],.008);
    beam(style.trim,[0,sign*.255,.097],[-sign*.127,0,.097],.008);
   }
   box(dark,0,0,.092,.037,.613,.012);
  }
  add(new T.TorusGeometry(.083,.012,5,16),style.trim,0,0,.115);
  sphere(style.metal,0,0,.118,.077,.077,.046);sphere(style.trim,0,0,.163,.023);
 });
}
function quiver(){
 return part('quiver-mesh',({profile,beam,sphere})=>{
  profile(leather,[[-.26,.06,.057],[-.215,.084,.072],[.214,.099,.086]],10);
  for(const y of [-.219,.154,.202])profile('#b99560',[[y,.103,.088],[y+.018,.103,.088]],10);
  for(let i=0;i<5;i++){
   const x=(i-2)*.035,y=.46+(i%2)*.045;
   beam(wood,[x,.2,0],[x*1.42,y,0],.009);
   sphere('#ded4b7',x*1.36,y-.053,0,.018,.056,.014);
  }
 });
}
function treasureWeapon(a){
 if(a.shape==='fan')return part('treasure-weapon',({sphere,beam,curve})=>{beam(a.trim,[0,-.4,0],[0,.2,0],.035);for(let i=-3;i<=3;i++){const x=i*.11;sphere(a.metal,x,.35-Math.abs(i)*.026,0,.1,.36,.025);curve('#b1a47d',[[0,.02,.025],[x,.58-Math.abs(i)*.026,.025]],.009);}});
 if(a.shape==='hammer')return part('treasure-weapon',({sphere,curve,add})=>{curve(a.trim,[[0,-.35,0],[.12,.1,0],[.3,.28,0]],.025);sphere(a.metal,.34,.36,0,.17,.17,.17);for(let i=0;i<6;i++){const angle=i*Math.PI/3;add(new T.ConeGeometry(.035,.13,6),a.metal,.34+Math.cos(angle)*.16,.36+Math.sin(angle)*.16,0,1,1,1,0,0,angle-Math.PI/2);}});
 if(a.shape==='hook')return part('treasure-weapon',({beam,curve,box})=>{beam(a.trim,[0,-.45,0],[0,0,0],.04);curve(a.metal,[[0,0,0],[.1,.5,0],[.32,.88,0],[.46,.8,0],[.39,.64,0]],.045);box('#b4a069',0,-.01,0,.3,.05,.07);});
 if(a.shape==='bow'){const root=bowWeapon('longbow');root.add(part('treasure-bow-trim',({curve})=>curve(a.metal,[[0,-.73,0],[0,-.3,.18],[0,.3,.18],[0,.73,0]],.045)));return root;}
 return part('treasure-weapon',({add,beam,curve,box,sphere})=>{
  const long=['halberd','guandao','serpent','trident','lance','doubleHalberd'].includes(a.shape);
  beam(a.trim,[0,long?-.85:-.45,0],[0,long?1.3:-.04,0],long?.035:.045);
  if(long){
   if(a.shape==='serpent'){const shape=new T.Shape();shape.moveTo(-.045,1.25);for(let i=0;i<=12;i++)shape.lineTo(Math.sin(i*.85)*.075-.035,1.25+i*.04);shape.lineTo(0,1.85);for(let i=12;i>=0;i--)shape.lineTo(Math.sin(i*.85)*.075+.035,1.25+i*.04);shape.closePath();add(new T.ExtrudeGeometry(shape,{depth:.03,bevelEnabled:false}),a.metal);}
   else{add(bladeGeometry(.47,.11),a.metal,0,1.28,0);if(a.shape==='trident')for(const sign of [-1,1]){beam(a.trim,[0,1.2,0],[sign*.2,1.42,0],.025);add(bladeGeometry(.32,.08),a.metal,sign*.2,1.41,0);}for(const sign of a.shape==='halberd'?[-1,1]:['lance','trident'].includes(a.shape)?[]:[1]){const shape=new T.Shape();shape.moveTo(sign*.04,1.27);shape.quadraticCurveTo(sign*.56,1.16,sign*.36,1.82);shape.quadraticCurveTo(sign*.19,1.53,sign*.04,1.51);shape.closePath();add(new T.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:true,bevelThickness:.01,bevelSize:.01,bevelSegments:1}),a.metal);}}
   sphere(a.trim,0,1.25,0,.085,.14,.085);curve('#ab3b30',[[0,1.23,0],[-.13,1.02,-.03],[-.23,.89,-.08]],.035);
  }else{
   add(bladeGeometry(a.shape==='dao'?1.08:1.18,a.shape==='dao'?.19:.11),a.metal,0,-.02,0);box('#c6a864',0,-.06,0,.38,.065,.09);sphere(a.trim,0,-.5,0,.08,.07,.06);if(a.stars)for(let i=0;i<a.stars;i++)sphere('#cbb56e',.02,.08+i*.12,.025,.018);if(a.serrated)for(let i=0;i<6;i++)add(bladeGeometry(.09,.05),a.metal,-.07,.13+i*.13,0,1,1,1,0,0,Math.PI/2);
  }
 });
}
function soldier(type,cloth,index,{mounted=false,style,treasure=null,armor=null}={}){
 const root=new T.Group();root.name='soldier-'+index;root.scale.set(.86,1,.87);
 const body=joint(root,'body',0,mounted?1.32:.76,mounted?-.08:0,torso(cloth,style));
 if(armor?.shape==='robe')body.add(part('treasure-robe',({box,curve})=>{box(armor.trim,0,.2,-.23,.65,.75,.06);for(const x of [-.25,-.12,0,.12,.25])curve(armor.metal,[[x,.54,-.27],[x*.7,.2,-.28],[x*1.1,-.14,-.29]],.014);}));
 else if(armor)body.add(part('treasure-mirror-armor',({sphere,box})=>{if(!armor.armorStyle||armor.armorStyle==='mirror'){for(const x of armor.armorStyle? [0]:[-.15,.15])sphere(armor.metal,x,.46,.24,armor.armorStyle ? .21 : .15,.17,.055);}else{for(let row=0;row<4;row++)for(let col=0;col<5;col++){const x=(col-2)*.105,y=.19+row*.12;if(armor.armorStyle==='chain')sphere(armor.metal,x,y,.24,.065,.07,.025);else box(armor.metal,x,y,.245,.095,.105,.035);} }box(armor.trim,0,.12,.24,.56,.08,.06);}));
 joint(body,'head',0,.85,0,head(cloth,index,style));
 for(const sign of [-1,1]){
  const arm=joint(body,sign<0?'arm-l':'arm-r',sign*.327,.58,0,upperArm(cloth,style));
  const fore=joint(arm,sign<0?'fore-l':'fore-r',0,-.29,0,forearm(sign,style));fore.rotation.x=-.28;
  if(sign===(['archer','longbow'].includes(type)?-1:1)){const held=joint(fore,'weapon',0,-.23,.04,treasure&&!['armor','horse','wagon','robe'].includes(treasure.shape)?treasureWeapon(treasure):weapon(type,cloth));held.rotation.z=-.12;}
  else if(['twins','doubleHalberd'].includes(treasure?.shape))joint(fore,'second-sword',0,-.23,.04,treasureWeapon(treasure));
  else if(!style.ranged){
   const held=joint(fore,'shield',-.06,-.25,.055,shield(cloth,style));
   held.rotation.set(.91,-.17,0);
   if(mounted)held.scale.setScalar(.72);
  }
  const hip=joint(root,sign<0?'leg-l':'leg-r',sign*(mounted?.258:.13),mounted?1.33:.73,mounted?-.095:0,leg(cloth,style));
  if(mounted){hip.rotation.z=sign*.28;hip.rotation.x=-.15;}
 }
 if(style.ranged)joint(body,'quiver',-.2,.47,-.218,quiver()).rotation.z=.26;
 return root;
}
function horse(cloth,index,white=false,treasure=null,heavy=false){
 const root=new T.Group();root.name='horse-'+index;
 const coat=treasure?.coat||(white?'#cfcabb':heavy?'#503c34':index%2?'#76503b':'#915d3c');
 const mane=white?'#83796a':'#382a25',muzzle=white?'#938578':'#583f31',brass='#c69b5c';
 root.add(part('horse-body',({add,profile,sphere,curve})=>{
  // Cross sections run from the haunches to the chest along local +Z.
  add(profileGeometry([[-.705,.067,.09,-.905],[-.65,.204,.228,-.881],
   [-.47,.301,.332,-.86],[-.25,.302,.311,-.83],[.014,.316,.328,-.807],
   [.235,.287,.348,-.837],[.397,.264,.298,-.863],[.52,.171,.213,-.914],[.568,.066,.113,-.963]],16),coat,0,0,0,1,1,1,Math.PI/2);
  // Padded seat with raised pommel, curved cloth and a bordered lower hem.
  profile(leather,[[1.09,.233,.317,-.118],[1.162,.243,.307,-.118],[1.211,.201,.263,-.113]]);
  for(const sign of [-1,1]){
   const drape=(z,y)=>[sign*(.337-Math.pow((y-.84)*.98,2)-Math.max(0,-z-.29)*.15),y,z];
   const hem=z=>.615+.105*Math.abs(z+.17)+.042*Math.cos(z*12);
   const g=new T.PlaneGeometry(1,1,12,9),p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const z=-.17-sign*p.getX(i)*.81,t=p.getY(i)+.5;
    p.setXYZ(i,...drape(z,hem(z)+(1.186-hem(z))*t));
   }
   g.computeVertexNormals();add(g,cloth);
   for(const y of [.018,.052])curve(y<.04?brass:leather,Array.from({length:9},(_,i)=>{
    const z=-.57+i*.1;return drape(z,hem(z)+y);
   }),.013);
   for(const z of [-.568,.227])curve(brass,[drape(z,hem(z)),drape(z,.9),drape(z,1.165)],.013);
   curve(leather,[[sign*.13,1.19,-.14],[sign*.34,.914,-.134],[sign*.345,.648,-.12],[sign*.17,.519,-.12]],.029);
   curve(leather,[[sign*.192,1.136,.22],[sign*.288,.996,.337],[sign*.206,.834,.493],[0,.767,.6]],.029);
   for(const [y,z] of [[.815,.515],[.87,.464],[.946,.398]])sphere(brass,sign*(.205+(y-.815)*.59),y,z,.021);
   if(heavy)for(let i=0;i<4;i++){
    const z=-.51+i*.187;
    curve(steel,[drape(z,.782),drape(z,.926),drape(z,1.087)],.046);
   }
  }
  sphere(brass,0,.773,.6,.068,.077,.029);
  for(const z of [-.365,.139])curve('#6e4930',[[-.223,1.135,z],[0,1.272,z],[.223,1.135,z]],.044);
 }));
 const neck=part('horse-head-mesh',({profile,sphere,curve,beam})=>{
  profile(coat,[[.623,.134,.154,.289],[.743,.204,.215,.323],[.878,.253,.289,.301],
   [1.018,.245,.288,.318],[1.197,.202,.251,.371],[1.394,.167,.211,.45],
   [1.536,.139,.166,.526],[1.592,.118,.116,.582]],14);
  profile(mane,[[1.057,.05,.111,.063],[1.228,.084,.093,.144],[1.435,.073,.1,.271],
   [1.561,.063,.129,.396],[1.632,.041,.153,.491],[1.655,.019,.074,.541]],10);
  profile(coat,[[1.17,.083,.102,.947],[1.24,.111,.139,.91],[1.326,.113,.182,.826],
   [1.416,.152,.194,.756],[1.506,.145,.177,.702],[1.579,.117,.138,.648],[1.617,.079,.106,.603]],14);
  profile(muzzle,[[1.118,.067,.083,.965],[1.156,.107,.12,.972],[1.222,.116,.124,.963],[1.267,.098,.116,.929]]);
  profile(leather,[[1.248,.12,.151,.911],[1.287,.126,.166,.885]]);
  for(const sign of [-1,1]){
   profile(coat,[[1.549,.052,.054,.602,sign*.086],[1.661,.052,.05,.572,sign*.112],[1.765,.008,.017,.554,sign*.133]],8);
   beam(muzzle,[sign*.11,1.625,.622],[sign*.13,1.735,.579],.026,.006);
   sphere('#221d19',sign*.139,1.482,.767,.019,.024,.026);
   sphere('#f8d897',sign*.155,1.49,.776,.005);
   sphere('#332922',sign*.081,1.212,1.046,.02,.023,.027);
   curve(leather,[[sign*.112,1.607,.608],[sign*.155,1.461,.691],[sign*.133,1.325,.835],[sign*.115,1.245,.941]],.017);
   curve(brass,[[sign*.145,1.534,.716],[sign*.099,1.547,.817],[0,1.542,.861]],.013);
   sphere(brass,sign*.144,1.357,.811,.031);
   curve(leather,[[sign*.124,1.262,.934],[sign*.236,1.188,.568],[sign*.284,1.314,.289],[sign*.278,1.529,.149]],.012);
   curve(mane,[[sign*.025,1.592,.57],[sign*.069,1.631,.679],[sign*.05,1.559,.844]],.026);
  }
  curve(white?edge:'#e1cba7',[[0,1.535,.859],[0,1.395,.969],[0,1.292,1.042]],.022);
 });
 neck.position.set(0,-1.02,-.3);joint(root,'horse-neck',0,1.02,.3,neck);
 joint(root,'horse-tail',0,.99,-.6,part('horse-tail-mesh',({profile,curve})=>{
  profile(mane,[[-.716,.014,.015,-.373,.06],[-.628,.073,.054,-.315,.034],[-.456,.085,.078,-.259],
   [-.272,.081,.07,-.232],[-.09,.062,.077,-.157],[.042,.051,.092,-.063]]);
  for(const sign of [-1,1])curve(mane,[[0,-.066,-.173],[sign*.064,-.326,-.272],[sign*.08,-.524,-.284],[sign*.066,-.67,-.36]],.021);
 }));
 for(const x of [-.188,.188])for(const z of [-.434,.353]){
  const rear=z<0;
  const hip=joint(root,'horse-leg',x,.82,z,part('horse-thigh',({profile})=>{
   profile(coat,[[-.412,.051,.05],[-.357,.066,.072],[-.269,.062,.074,rear?-.028:.008],
    [-.185,.089,.107,rear?.013:.018],[-.078,rear?.128:.111,rear?.158:.129],[.035,.116,.14],[.165,.077,.082]],10);
  }));
  joint(hip,'horse-knee',0,-.36,0,part('horse-shin',({profile})=>{
   profile(coat,[[-.344,.043,.052,.016],[-.294,.056,.064,-.007],[-.202,.039,.047,-.018],
    [-.084,.046,.052,-.015],[.006,.062,.069],[.048,.05,.048]],10);
   profile(white?'#847667':mane,[[-.394,.06,.074,.026],[-.345,.05,.06,.018],[-.283,.057,.063,-.005]],10);
   profile('#36302c',[[-.459,.071,.097,.042],[-.443,.074,.096,.043],[-.376,.064,.071,.026]],10);
  }));
 }
 return root;
}
function treasureWagon(a){
 const cart=new T.Group();cart.name='treasure-wagon';cart.add(part('treasure-wagon-body',({box,beam})=>{box(wood,0,.44,0,.68,.12,.88);box(a.trim,0,.8,-.32,.68,.6,.06);box(a.trim,0,.7,0,.68,.1,.55);for(const x of [-.31,.31])for(const z of [-.35,.35])beam(wood,[x,.48,z],[x,1.55,z],.022);box(a.trim,0,1.56,0,.8,.09,1.02);}));
 for(const x of [-.4,.4])for(const z of [-.3,.3]){const wheel=new T.Group();wheel.name='wagon-wheel';wheel.position.set(x,.26,z);wheel.add(part('wagon-wheel-mesh',({add,beam})=>{add(new T.TorusGeometry(.23,.035,6,12),a.metal,0,0,0,1,1,1,0,Math.PI/2,0);for(let i=0;i<6;i++){const angle=i*Math.PI/3;beam(wood,[0,0,0],[0,Math.sin(angle)*.23,Math.cos(angle)*.23],.014);}}));cart.add(wheel);}return cart;
}
function pennant(cloth){
 const root=new T.Group(),gold='#e1b865',silk='#f5dca0';
 root.add(part('standard-pole',({beam,sphere})=>{
  beam('#573a28',[0,0,0],[0,2.66,0],.022);
  for(const y of [2.08,2.56,2.636])beam(gold,[0,y,0],[0,y+.038,0],.034);
  sphere(gold,0,2.707,0,.046,.064,.046);
 }));
 let seam=joint(root,'standard-cloth',0,2.6,0);
 // Continuous top and bottom hems and a diamond insignia, cut at the five
 // hinge lines. Front and back share the same outline even while billowing.
 for(let i=0;i<5;i++){
  const stripe=part('silk-'+i,({add})=>{
   const strip=(color,top,bottom,depth=0)=>{
    for(const side of [-1,1]){
     const g=new T.PlaneGeometry(.15,1,4,1),p=g.attributes.position;
     for(let k=0;k<p.count;k++){
      const u=side*p.getX(k)+.075,t=i+u/.15;
      const y=p.getY(k)>0?top(t):bottom(t);
      const drift=.027*Math.sin(t*1.46)-t*.009;
      p.setXYZ(k,u,y+drift,side*(.005+depth)+.009*Math.sin(t*Math.PI));
     }
     g.computeVertexNormals();add(g,color);
    }
   };
   strip(cloth,()=>0,()=>-.495);
   for(const y of [-.019,-.454])strip(gold,()=>y,()=>y-.022,.002);
   if(i===4)strip(gold,t=>-.052-.19*(5-t),t=>-.446+.19*(5-t),.002);
   if(i<4){
    const diamond=(color,h,z)=>strip(color,t=>-.247+h*(1-Math.abs(t-2)*.5),t=>-.247-h*(1-Math.abs(t-2)*.5),z);
    diamond(silk,.184,.003);diamond(cloth,.121,.005);diamond(gold,.067,.007);
   }
  });
  seam=joint(seam,'flag-panel-'+i,i?.15:0,0,0,stripe);
 }
 return root;
}
export function createTroopModel(type,side=0,treasureId=null){
 const family=TROOP_DESIGNS[type]?.family;if(!['spear','halberd','cavalry','archer'].includes(family))return null;
 const root=new T.Group();root.name='troop-'+type;root.userData.nativeTroop=true;root.userData.type=type;root.userData.side=side;
 const ids=(Array.isArray(treasureId)?treasureId:String(treasureId||'').split('+')).filter(treasureAppearance),looks=ids.map(treasureAppearance),treasure=looks.find(a=>!['armor','horse','wagon','robe'].includes(a.shape)),armor=looks.find(a=>['armor','robe'].includes(a.shape)),wagon=looks.find(a=>a.shape==='wagon'),mount=looks.find(a=>a.shape==='horse');root.userData.treasureIds=ids;
 const cloth=side?'#973f32':'#396388',mounted=family==='cavalry',heavy=['greatHalberd','tigerCavalry'].includes(type);
 const style={
  heavy,ranged:family==='archer',rattan:type==='rattan',
  metal:type==='rattan'?'#ab824c':heavy?'#414a51':type==='qingzhou'?'#496359':family==='archer'?'#564a40':'#53636b',
  trim:heavy||type==='qingzhou'?'#daad65':type==='baier'?'#dfdfcc':'#bd9865',
  plume:['baier','whiteHorse'].includes(type)?'#e7dfc7':type==='tigerCavalry'?'#d69a43':null
 };
 const weaponType=type==='crossbow'?'crossbow':type==='longbow'?'longbow':family==='archer'?'archer':family==='halberd'?'halberd':'spear';
 // A unit is a small formation. Central files come first so compact views can
 // keep a balanced detachment without changing the unit's ground anchor.
 const layout=mounted?[[-.5,-.72],[.5,.72],[.5,-.72],[-.5,.72]]:
  [[0,0],[-.72,-.8],[.72,.8],[.72,-.8],[-.72,.8],[0,-.8],[0,.8],[-.72,0],[.72,0]];
 let follower;
 layout.forEach(([x,z],i)=>{
  const member=new T.Group();member.name='member-'+i;member.position.set(x,0,z);member.userData.rest=[x,0,z];member.userData.index=i;
  member.scale.setScalar([1,.96,1.025,.98,1.015][i%5]);
  if(i>1){
   for(const child of follower.children){
    const copy=child.clone(true);
    if(copy.name.startsWith('horse-'))copy.name='horse-'+i;
    if(copy.name.startsWith('soldier-'))copy.name='soldier-'+i;
    member.add(copy);
   }
  }else{
   if(mounted)member.add(horse(cloth,i,type==='whiteHorse',i===0?mount:null,heavy));
   member.add(soldier(weaponType,cloth,i,{mounted,style,treasure:i===0?treasure:null,armor:i===0?armor:null}));
   if(i===1)follower=member;
  }
  root.add(member);
 });
 const standard=pennant(cloth);standard.position.set(-.9,0,-.8);root.add(standard);
 if(wagon){const cart=treasureWagon(wagon);cart.position.set(.85,0,-.35);root.add(cart);}
 if(!mounted&&mount){const companion=horse(cloth,'treasure',false,mount);companion.position.set(.96,0,-.2);companion.scale.setScalar(.84);root.add(companion);}
 // Soft contact patches are flat ground shadows, not selection or status rings.
 const shadowMaterial=contactShadow();
 for(const member of root.children.filter(n=>n.name.startsWith('member-'))){const shadow=new T.Mesh(new T.PlaneGeometry(mounted?.7:.44,mounted?1.25:.45),shadowMaterial);shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.008,0);member.add(shadow);}
 return root;
}

function rigs(model){
 return model.children.filter(n=>n.name.startsWith('member-')).map(member=>{
  const legs=[member.getObjectByName('leg-l'),member.getObjectByName('leg-r')],horse=member.getObjectByName('horse-'+member.userData.index),horseLegs=horse?.children.filter(n=>n.name==='horse-leg')||[],bow=member.getObjectByName('bow-weapon');
  return {member,body:member.getObjectByName('body'),head:member.getObjectByName('head'),
  arms:[member.getObjectByName('arm-l'),member.getObjectByName('arm-r')],forearms:[member.getObjectByName('fore-l'),member.getObjectByName('fore-r')],
  legs,knees:legs.map(l=>l.getObjectByName('knee')),ankles:legs.map(l=>l.getObjectByName('ankle')),horse,horseLegs,horseKnees:horseLegs.map(l=>l.getObjectByName('horse-knee')),
  neck:member.getObjectByName('horse-neck'),tail:member.getObjectByName('horse-tail'),bow,strings:bow?['bow-string-upper','bow-string-lower'].map(name=>bow.getObjectByName(name)):[],arrow:bow?.getObjectByName('nocked-arrow'),weapon:member.getObjectByName('weapon')};
 });
}
export function animateTroopModel(obj,{time=0,progress=1,moving=false,moveProgress,kind='strike',tactic=null,statuses=[],reduced=false,facing=1,death=0,compact=false,maxMembers=compact?2:Infinity,reaction=0,guardImpact=0}={}){
 if(!obj.model?.userData.nativeTroop)return;
 obj.troopRig ||= rigs(obj.model);
 const type=obj.model.userData.type,family=TROOP_DESIGNS[type]?.family,mounted=family==='cavalry';
 for(const [i,rig]of obj.troopRig.entries()){
  rig.member.visible=i<maxMembers;
  if(!rig.member.visible)continue;
  const state=unitStatusMotion(statuses,time,i,reduced),rest=rig.member.userData.rest;
  const pose=sampleTroopPose({type,family,progress,time,index:i,moving,moveProgress,state,kind,tactic,reaction,guardImpact,reduced,death});
  rig.turn=sampleFacing(rig.turn,facing+(reduced?0:state.turn*Math.PI/2),time,reduced);
  rig.member.position.set(rest[0]*state.spread+state.x*.3+pose.advance*Math.sin(rig.turn.value),rest[1]-death*.08,
   rest[2]*state.spread+state.y*.3+pose.advance*Math.cos(rig.turn.value));
  if(mounted && tactic?.stroke==='charge' && tactic.up && !reduced && !death && !state.rooted && !state.blocked){
   // Draw the front files in and fan the rear files out around the same
   // ground anchor. Project onto the current direction, including diagonals.
   const x=Math.sin(rig.turn.value),z=Math.cos(rig.turn.value);
   const w=easePose((progress-.06)/.36)*(1-easePose((progress-.57)/.38));
   const forward=x*rest[0]+z*rest[2],lateral=z*rest[0]-x*rest[2];
   const leading=Math.max(-1,Math.min(1,forward*2));
   const shift=.24*leading*w,wing=-.37*leading*lateral*w;
   rig.member.position.x+=x*shift+z*wing;
   rig.member.position.z+=z*shift-x*wing;
  }
  rig.member.rotation.set(0,rig.turn.value,pose.fall);
  rig.body.rotation.set(pose.bodyX,pose.bodyY,pose.bodyZ);rig.body.position.y=(mounted?1.32:.76)+pose.bodyDrop;rig.body.position.z=pose.bodyForward-(mounted?.095:0);
  rig.head.rotation.set(pose.headX,pose.headY,pose.headZ);
  for(let j=0;j<2;j++){
   rig.arms[j].rotation.set(pose.arms[j].x,pose.arms[j].y,pose.arms[j].z);rig.forearms[j].rotation.x=pose.forearms[j];
   const leg=rig.legs[j],angles=pose.legs[j];leg.position.x=(j?1:-1)*(mounted?.258:.13+pose.legSpread);leg.position.y=mounted?1.33+pose.horseBob:.73+pose.bodyDrop;leg.rotation.x=angles.hip;
   rig.knees[j].rotation.x=angles.knee;rig.ankles[j].rotation.x=angles.ankle;
  }
  if(rig.weapon){const hand=rig.bow?0:1;rig.weapon.rotation.x=pose.weaponTilt-pose.arms[hand].x-pose.forearms[hand]-pose.bodyX;}
  if(rig.horse){rig.horse.position.y=pose.horseBob;rig.neck.rotation.x=pose.neck;rig.tail.rotation.z=pose.tail;}
  for(const [j,leg]of rig.horseLegs.entries()){leg.rotation.x=pose.horseLegs[j].hip;rig.horseKnees[j].rotation.x=pose.horseLegs[j].knee;}
  if(rig.bow){
   const length=rig.bow.userData.bowLength,pull=pose.bowDraw*.2,stretch=Math.hypot(length,pull),angle=Math.atan2(pull,length);
   for(const [j,string]of rig.strings.entries()){
    string.position.set(0,(j?-1:1)*length/2,-pull/2);string.scale.y=stretch;string.rotation.x=j?-angle:angle;
   }
   rig.arrow.visible=pose.arrowVisible;rig.arrow.position.z=-pull;
  }
  if(i===0){obj.flagPose=pose.flag;obj.flagDrop=pose.fall;}
 }
 const cart=obj.model.getObjectByName('treasure-wagon');if(cart){cart.rotation.y=obj.troopRig[0]?.member.rotation.y||0;if(moving)for(const wheel of cart.children.filter(n=>n.name==='wagon-wheel'))wheel.rotation.x=time*.006;}
 const companion=obj.model.getObjectByName('horse-treasure');if(companion){
  const pose=sampleTroopPose({type:'cavalry',family:'cavalry',progress,time,index:0,moving,moveProgress,kind,reaction,guardImpact,reduced,death});
  companion.position.y=pose.horseBob;companion.rotation.y=obj.troopRig[0]?.member.rotation.y||0;companion.rotation.z=pose.fall;
  companion.getObjectByName('horse-neck').rotation.x=pose.neck;companion.getObjectByName('horse-tail').rotation.z=pose.tail;
  companion.children.filter(n=>n.name==='horse-leg').forEach((leg,j)=>{leg.rotation.x=pose.horseLegs[j].hip;leg.getObjectByName('horse-knee').rotation.x=pose.horseLegs[j].knee;});
 }
 const flag=obj.troopFlag||=obj.model.getObjectByName('standard-cloth');if(flag){
  const seams=obj.flagSeams||=Array.from({length:5},(_,i)=>flag.getObjectByName('flag-panel-'+i));
  const phase=(reduced?0:time*5.3)+(obj.bannerOffset??0);
  flag.rotation.y=obj.flagPose*2;flag.rotation.z=obj.flagPose*.3;flag.parent.rotation.z=-obj.flagDrop;
  for(const [i,seam] of seams.entries()){
   seam.rotation.y=.36*Math.sin(phase-i*1.38);
  }
 }
}
export function troopModelAnchors(obj,height){
 if(!obj.troopRig?.length)return [];
 obj.root.updateMatrixWorld(true);
 const point=new T.Vector3(),up=new T.Vector3();
 return obj.troopRig.filter(rig=>rig.member.visible).map(rig=>{
  rig.member.getWorldPosition(point);up.copy(point);rig.body.localToWorld(up.set(0,.95,0));
  return {x:point.x,y:height-point.y,size:Math.max(15,Math.abs(up.y-point.y)),facing:Math.sin(rig.member.rotation.y)>=0?1:-1};
 });
}
