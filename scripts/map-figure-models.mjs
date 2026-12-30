// Source sculpts for the fixed oblique campaign camera. X is forward, Y is
// elevation, Z points to the near flank. All dimensions are in metres.
import * as T from '../vendor/three/three.module.js';
import {part,profileGeometry} from '../art-model-parts.mjs';

const brass='#f6bc58',gold='#ffe3a0',iron='#364757',edge='#93a5ac',ink='#19181f',
 red='#c33120',oxblood='#751d16',leather='#52291c',skin='#da9362',linen='#efdbab',
 harness='#3b211b',wood='#864326',team='#00ff00';
const {sin,cos,PI}=Math;
const circle=2*PI;
function group(root,x=0,y=0,z=0,angle=0){
 const g=new T.Group();g.position.set(x,y,z);g.rotation.z=angle;root.add(g);return g;
}
function sculpt(root,build){
 const mesh=part('sculpt',build);
 mesh.receiveShadow=true;
 root.add(mesh);
 return mesh;
}
// Elliptical cross sections following a curved spine in the sagittal plane.
// Each station holds centre, depth, half-width and an optional contact shade.
function sweep({add},color,rows){
 const g=profileGeometry(rows.map(([, ,r,w,shade])=>[0,r,w,0,0,shade]),16);
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const k=i>=rows.length*16?i<(rows.length+1)*16?0:rows.length-1:Math.floor(i/16);
  const [x,y]=rows[k],a=rows[Math.max(0,k-1)],b=rows[Math.min(rows.length-1,k+1)];
  const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
  p.setXYZ(i,x+p.getX(i)*sin(angle),y-p.getX(i)*cos(angle),p.getZ(i));
 }
 g.computeVertexNormals();add(g,color);
}
function drape({add},color,point){
 const g=new T.PlaneGeometry(1,1,32,12),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++)p.setXYZ(i,...point(uv.getX(i),uv.getY(i)));
 g.computeVertexNormals();add(g,color);
}
function hem(tools,point,trim=brass){
 for(const v of [.025,.975])tools.curve(trim,Array.from({length:16},(_,i)=>point(i/15,v)),.017);
}
function standard(root,phase){
 sculpt(root,t=>{
  const {beam,sphere,curve}=t;
  beam(wood,[0,.1,0],[0,3.29,0],.045,.031);
  beam(brass,[0,3.22,0],[0,3.4,0],.061,.038);
  sphere(gold,0,3.41,0,.072);
  beam(gold,[0,3.41,0],[0,3.64,0],.062,.002);
  const silk=(u,v)=>[-.015-1.38*u+Math.sin(v*PI)*.23*u**5,
   2.36+.88*v+.091*sin(7*u-phase)*u-.085*u*u,.16*sin(u*8-phase)*u+.128*sin(5*u)+.04*sin(v*5+u*6)];
  drape(t,team,silk);hem(t,silk,gold);
  for(const v of [.1,.9])curve(oxblood,Array.from({length:16},(_,i)=>silk(i/15,v)),.025);
  for(const u of [0,.96])curve(brass,[0,.25,.5,.75,1].map(v=>silk(u,v)),.025);
  // Three swept gold feathers around a sun disk. No mirrored lettering.
  const polar=(a,r)=>silk(.43+r*cos(a),.5+1.47*r*sin(a));
  sphere(gold,...silk(.43,.5),.101,.101,.061);
  for(let i=0;i<3;i++){
   const a=i*circle/3;
   curve(gold,Array.from({length:13},(_,j)=>polar(a+j*.143,.121+j*.009)),.036);
   beam(gold,polar(a+1.7,.219),polar(a+2.46,.261),.049,.003);
  }
  for(const sign of [-1,1])drape(t,red,(u,v)=>[-1.22*u,3.32-.12*u+v*.075+sign*.1*sin(u*7-phase),.1*sign*u]);
 });
}
function mantle(root,phase,officer){
 sculpt(root,t=>{
  const cape=(u,v)=>[-.13-u*(officer?1.02:.89)+.05*cos(v*11)*u,
   .67-u*(officer ? .51:.32)+.065*sin(phase-5*u)*u+.07*cos(14*v+u*3)*u-.22*(v-.5)**2,
   (v-.5)*(.49+u*.46)];
  drape(t,officer?red:team,cape);
  hem(t,cape,officer?brass:linen);
  t.curve(officer?brass:linen,Array.from({length:13},(_,i)=>cape(.96,i/12)),.017);
 });
}
function saddle(t,officer){
 const {profile,beam,curve,sphere}=t;
 profile(leather,[[1.36,.54,.34],[1.46,.52,.37],[1.53,.44,.31],[1.56,.42,.28]]);
 for(const sign of [-1,1]){
  const side=(u,v)=>[-.59+.96*u,.91+v*.57+.08*(2*u-1)**2,sign*(.37+.047*sin(v*PI)-.07*v**6)];
  drape(t,officer?team:oxblood,side);hem(t,side);
  for(const u of [0,1])curve(gold,[0,.3,.6,1].map(v=>side(u,v)),.022);
  beam(harness,[.22,1.44,.34*sign],[.24,.83,.29*sign],.055);
  curve(harness,[[-.48,1.35,.35*sign],[-.78,1.18,.32*sign],[-.96,1.11,.18*sign]],.03);
  curve(oxblood,[[.13,1.34,.37*sign],[.62,1.17,.372*sign],[.96,1.12,.18*sign],[1,1.14,0]],.055);
  for(let i=0;i<4;i++)sphere(brass,.22+i*.156,1.32-i*.047,sign*.411,.03);
  if(officer){
   sphere(brass,.71,1.15,sign*.362,.094,.094,.032);
   sphere(red,.71,1.15,sign*.39,.048,.048,.028);
   beam(red,[.71,1.1,sign*.36],[.68,.91,sign*.33],.023,.056);
  }
 }
}
function horseHead(root,coat,mane,officer,phase){
 const neck=group(root,.64,1.34,0,-.055*sin(phase*2));
 neck.name='neck';
 sculpt(neck,t=>{
  const {profile,curve,sphere,beam}=t;
  profile(coat,[[-.23,.272,.24],[-.08,.293,.252],[.15,.269,.224,0,.07],[.41,.205,.168,0,.19],[.65,.146,.14,0,.32],[.73,.074,.09,0,.38]],20);
  sweep(t,mane,[[.31,.73,.034,.063],[.19,.68,.087,.134],[.066,.54,.107,.14],[-.065,.27,.12,.174],[-.31,.028,.046,.19]]);
  for(let i=0;i<7;i++){
   const x=.21-.057*i,y=.72-.09*i;
   curve(mane,[[x,y,.034],[x-.06,y-.032,.124+i*.012],[x-.17,y-.16,.152+.013*i]],.038);
  }
  // Broad jaw, long nasal bridge and soft dark muzzle.
  sweep(t,coat,[[.23,.68,.065,.096],[.34,.63,.164,.158],[.44,.55,.191,.168],[.545,.456,.143,.109],[.66,.315,.102,.099],[.733,.25,.085,.085]]);
  sweep(t,'#49302b',[[.66,.31,.093,.103],[.732,.242,.105,.104],[.765,.187,.065,.075]]);
  for(const sign of [-1,1]){
   const z=sign*.091;
   profile(coat,[[.692,.068,.04,z,.356],[.81,.052,.039,z*1.3,.36],[.934,.008,.008,z*1.42,.402]]);
   beam(leather,[.409,.795,z*1.27],[.406,.909,z*1.36],.031,.004);
   sphere(ink,.742,.265,z,.029,.017,.014);
   sphere(ink,.479,.609,.159*sign,.043,.032,.022);
   sphere(linen,.49,.62,.177*sign,.011);
   curve(harness,[[.24,.715,.065*sign],[.37,.677,.166*sign],[.417,.49,.185*sign],[.62,.322,.117*sign]],.023);
   curve(oxblood,[[.74,.394,0],[.68,.357,.109*sign],[.598,.255,.088*sign]],.033);
   for(const [x,y,w] of [[.62,.305,.12],[.391,.54,.18],[.351,.67,.151]])sphere(brass,x,y,w*sign,.032);
   if(officer)curve(brass,[[.544,.645,0],[.484,.69,.126*sign],[.34,.67,.174*sign]],.025);
  }
  curve(officer?brass:linen,[[.382,.748,0],[.536,.657,0],[.729,.395,0]],.029);
  if(officer)sphere(red,.535,.655,0,.055);
  else sweep(t,mane,[[.275,.707,.034,.07],[.424,.764,.055,.115],[.544,.671,.027,.087]]);
 });
}
function horseLeg(root,coat,sign,front,phase,active,bob){
 const z=sign*.21,hip=front ? .612:-.604;
 // Diagonal pairs share stance. In swing the foreleg folds back under the
 // knee while the hind leg opens at the hock. Hooves stay level in stance.
 const a=phase+(sign===(front?1:-1)?0:PI),lift=active*Math.max(0,sin(a)),reach=-.395*cos(a)*active;
 const step=active?reach:sign*(front?-.134:-.098);
 const foot=hip+step+(front ? .048:-.056),ankleY=.127+.268*lift-bob;
 const jointX=hip+step*.46+(front ? .056+.19*lift:-.116-.09*lift);
 const kneeY=.5+lift*(front ? .133:.05);
 const leg=group(root,0,0,z);
 sculpt(leg,t=>{
  const {beam,sphere,profile}=t;
  sweep(t,coat,[[hip,1.21,.115,.086],[hip,1.07,.22,.151],[hip,.88,.177,.138],
   [hip+(front?-.015:.146)+step*.21,.705,.109,.098],[jointX,kneeY+.03,.064,.063],[jointX,kneeY,.055,.052]]);
  sphere(coat,jointX,kneeY,0,.077,.091,.067);
  beam(harness,[jointX,kneeY,0],[foot-.022,ankleY,0],.062,.048);
  sphere(harness,foot-.022,ankleY,0,.062);
  profile(ink,[[ankleY-.127,.091,.068,0,foot+.028],[ankleY-.111,.099,.07,0,foot+.026],[ankleY-.049,.068,.058,0,foot+.016]]);
  beam(linen,[foot+.012,ankleY-.051,0],[foot-.02,ankleY+.027,0],.065,.047);
  beam(oxblood,[jointX,kneeY,0],[jointX*.8+foot*.2,kneeY*.8+ankleY*.2,0],.072,.068);
 });
}
function horse(root,kind,phase,active){
 const officer=kind==='army',coat=officer?'#e9dfc9':kind==='scout'?'#bd5c29':'#894228',mane=officer?'#544333':'#23191b';
 const bob=.067*active*sin(phase)**2;
 const body=group(root,0,bob);
 sculpt(body,t=>{
  sweep(t,coat,[[-.974,1.127,.111,.145],[-.898,1.148,.267,.275],[-.68,1.165,.385,.359],[-.49,1.172,.351,.317],[-.245,1.14,.314,.302],[.05,1.086,.35,.336],[.398,1.09,.384,.376],[.638,1.139,.392,.343],[.843,1.198,.333,.286],[.962,1.256,.203,.186],[.995,1.28,.109,.104]]);
  saddle(t,officer);
 });
 horseHead(body,coat,mane,officer,phase);
 for(const sign of [-1,1])for(const front of [true,false])horseLeg(body,coat,sign,front,phase,active,bob);
 const tail=group(body,-.796,1.356,0,-.14*active*cos(phase*2));
 tail.rotation.x=.19*sin(phase);
 sculpt(tail,t=>{
  const length=.26*active;
  sweep(t,mane,[[0,0,.089,.096],[-.17,-.005,.104,.098],[-.304,-.13,.132,.103],
   [-.343-length*.47,-.387,.115,.096],[-.42-length,-.589+.17*active,.087,.083],[-.6-length,-.667+.21*active,.009,.013]]);
  t.curve(mane,[[-.18,-.04,.046],[-.25,-.25,.05],[-.36-length,-.67+.21*active,.04],[-.52-length,-.782+.25*active,.045]],.032);
 });
 return body;
}

function helmet(root,officer){
 sculpt(root,t=>{
  const {profile,curve,beam,sphere}=t;
  profile(iron,[[-.176,.182,.189,0,-.094],[-.144,.196,.195,0,-.092],[.09,.148,.178,0,-.071]]);
  profile(brass,[[-.175,.185,.202,0,-.093],[-.15,.19,.203,0,-.093]]);
  profile(iron,[[.019,.236,.209],[.069,.218,.204],[.183,.167,.163],[.26,.058,.067]],20);
  profile(brass,[[.017,.255,.223,0,.024],[.056,.252,.219,0,.024]]);
  for(let i=0;i<6;i++){
   const a=circle*i/6;
   curve(officer?gold:edge,[[.218*cos(a),.061,.19*sin(a)],[.171*cos(a),.185,.162*sin(a)],[0,.267,0]],.014);
  }
  sphere(brass,.253,.051,0,.034,.066,.062);sphere(red,.279,.063,0,.026);
  beam(brass,[0,.234,0],[0,.33,0],.084,.045);
  const s=officer?1:.54;
  const plumage=[[-.008,.309,.038,.036],[-.05*s,.381,.058,.075],[-.147*s,.435,.088,.094],[-.274*s,.433,.095,.1],[-.431*s,.353,.079,.079],[-.584*s,.305,.037,.049],[-.717*s,.291,.009,.012]];
  sweep(t,officer?red:team,plumage);
  if(officer)for(let i=0;i<4;i++)curve(i%2?oxblood:'#f6622e',[[0,.336,.035],[-.263,.49-.037*i,.089],[-.435,.389-.037*i,.075],[-.78+i*.04,.349-.067*i,.034]],.014);
 });
}
function face(root,kind){
 const armored=kind==='army'||kind==='guard';
 sculpt(root,t=>{
  const {profile,beam,sphere,curve}=t;
  profile(skin,[[-.19,.061,.08,0,.078],[-.133,.124,.121,0,.039],[-.03,.174,.149],[.119,.15,.131],[.157,.098,.081]],16);
  sphere(skin,.16,-.061,0,.045,.042,.033);
  for(const s of [-1,1]){
   beam(ink,[.174,-.021,.023*s],[.117,.004,.129*s],.019,.011);
   sphere(ink,.151,-.047,.071*s,.016);
   if(kind==='army'||kind==='envoy')beam(ink,[.183,-.094,0],[.127,-.131,.103*s],.021,.015);
  }
  if(kind==='army'||kind==='envoy')profile(ink,[[-.326,.03,.027,0,.132],[-.217,.074,.079,0,.112],[-.135,.065,.113,0,.086]]);
  if(armored)return;
  profile(ink,[[-.14,.114,.124,0,-.083],[0,.188,.177,0,-.027],[.114,.186,.163,0,-.015],[.197,.106,.103]]);
  if(kind==='envoy'){
   profile(ink,[[.031,.218,.197],[.094,.212,.181],[.287,.116,.093,0,-.058],[.306,.107,.084,0,-.06]]);
   profile(brass,[[.051,.219,.205],[.082,.219,.21]]);
   beam(brass,[0,.124,-.263],[0,.124,.263],.019);
  }else{
   profile(team,[[.004,.196,.18],[.053,.214,.198],[.1,.202,.19]]);
   sphere(ink,-.107,.208,0,.09,.112,.094);
   curve(red,[[-.22,.064,0],[-.384,.084,.034],[-.543,.014,.135]],.035);
   profile(iron,[[-.23,.175,.17],[-.145,.189,.18],[-.082,.195,.166]]);
  }
 });
 if(armored)helmet(root,kind==='army');
}
function torso(root,kind){
 const armored=kind==='army'||kind==='guard';
 sculpt(root,t=>{
  const {profile,curve,beam,sphere}=t;
  profile(armored?iron:kind==='envoy'?red:leather,[[0,.198,.212],[.08,.187,.2],[.46,.195,.289],[.579,.185,.287],[.676,.11,.135]],18);
  if(armored){
   for(let i=0;i<4;i++){
    const y=.131+.1*i,r=.246+i*.015;
    profile(i%2?'#253443':iron,[[y,.218,r],[y+.025,.22,r,0,0,1.75],[y+.109,.199,r-.018]]);
    for(let k=0;k<7;k++){
     const a=k*.43;
     beam(edge,[.215*cos(a),y,.998*r*sin(a)],[.207*cos(a),y+.078,(r-.009)*sin(a)],.005);
     sphere(brass,.218*cos(a+.19),y+.035,r*sin(a+.19),.008);
    }
   }
   for(const sign of [-1,1]){
    curve(brass,[[.178,.133,.118*sign],[.181,.46,.165*sign],[.128,.592,.19*sign],[-.12,.604,.175*sign]],.021);
    sphere(brass,.138,.544,sign*.217,.049);
   }
  }else{
   beam(linen,[.114,.598,-.19],[.192,.34,.136],.045);
   curve(harness,[[.107,.599,.21],[.139,.45,.246],[.12,.08,.179]],.033);
  }
  profile(harness,[[.043,.221,.246],[.121,.217,.24]]);
  profile(brass,[[.052,.222,.249],[.066,.222,.249]]);
  profile(armored?red:team,[[.577,.212,.232],[.666,.212,.22],[.721,.163,.177]]);
 });
}
function sleeve(root,kind,sign,elbow,hand){
 const shoulder=[0,.504,.254*sign],armored=kind==='army'||kind==='guard',cuff=hand.map((n,i)=>n*.74+elbow[i]*.26);
 sculpt(root,t=>{
  const {sphere,beam,profile}=t;
  const cloth=kind==='army'?oxblood:kind==='guard'?team:linen;
  beam(cloth,shoulder,elbow,.127,.097);
  sphere(cloth,...elbow,.103);
  beam(cloth,elbow,cuff,.103,kind==='envoy'?.142:.079);
  beam(leather,elbow,hand,.085,.059);
  beam(brass,cuff,cuff.map((n,i)=>n*.91+hand[i]*.09),.085,.085);
  sphere(skin,...hand,.074,.079,.068);
  sphere(skin,hand[0]+.016,hand[1]+.051,hand[2]+.036*sign,.056,.04,.033);
  if(armored){
   for(let i=0;i<3;i++){
    const y=.336+i*.084,r=.182-i*.013,z=(.326-i*.019)*sign;
    profile(iron,[[y,r,.134,z],[y+.018,r,.131,z,0,1.8],[y+.111,r-.024,.1,z],[y+.159,.07,.04,z]]);
    profile(i?edge:brass,[[y,r+.007,.144,z],[y+.022,r+.009,.143,z]]);
   }
  }
 });
}
function boots(t,knee,foot,sign){
 const {beam,sphere}=t;
 beam(harness,knee,foot,.094,.065);
 beam(iron,knee,knee.map((n,i)=>n*.41+foot[i]*.59),.102,.076);
 sphere(harness,foot[0]+.06,foot[1],foot[2],.149,.076,.081);
 beam(brass,[foot[0]-.024,foot[1]-.046,foot[2]+sign*.075],[foot[0]+.152,foot[1]-.046,foot[2]+sign*.075],.014);
}
function rider(body,kind,phase,active){
 const officer=kind==='army',scout=kind==='scout';
 const torsoRoot=group(body,-.14,1.516+.022*active*cos(phase*2),0,-(scout ? .27:.039)-active*(scout ? .17:.072)+.037*sin(phase*2));
 torso(torsoRoot,kind);
 face(group(torsoRoot,0,.837,0,scout ? .25:0),kind);
 if(kind!=='envoy')mantle(torsoRoot,phase,officer);
 if(scout)sculpt(torsoRoot,t=>{
  const {beam,curve}=t;
  // Stowed recurved bow, string, leather case and fletchings.
  curve(brass,[[-.888,.142,.207],[-.667,.224,.24],[-.49,.608,.24],[-.514,.951,.24],[-.47,1.139,.241]],.032);
  beam(linen,[-.888,.142,.207],[-.47,1.139,.24],.008);
  beam(leather,[-.135,.136,.244],[-.543,.875,.198],.104,.098);
  beam(brass,[-.525,.827,.198],[-.547,.876,.198],.113);
  for(let i=0;i<4;i++){
   const x=-.719-.058*i,y=1.125-.04*i,z=.125+.065*i;
   beam(wood,[-.511,.863,z],[x,y,z],.014);
   beam(linen,[x+.077,y-.082,z],[x,y,z],.036,.024);
  }
 });
 for(const sign of [-1,1]){
  const z=.37*sign;
  const hand=[scout ? .457:.514,sign<0 ? .31:.255,.221*sign];
  const bit=torsoRoot.worldToLocal(body.getObjectByName('neck').localToWorld(new T.Vector3(.604,.304,.125*sign)));
  sculpt(torsoRoot,t=>t.curve(harness,[bit.toArray(),[hand[0]*.35+bit.x*.65,.109,sign*.348],[hand[0]*.7+bit.x*.3,.139,sign*.382],hand],.019));
  sleeve(torsoRoot,kind,sign,[.182,.221,z],hand);
  sculpt(body,t=>{
   const knee=[.197,1.327,.435*sign],foot=[.107,.92,.471*sign];
   t.beam(officer?iron:leather,[-.129,1.531,z*.79],knee,.144,.113);
   t.sphere(officer?brass:iron,...knee,.116,.122,.111);
   boots(t,knee,foot,sign);
   t.curve(brass,[[.018,1.407,z],[.099,.889,.544*sign],[.244,.847,.451*sign],[.238,1.225,z]],.019);
   if(officer)for(let i=0;i<3;i++){
    const y=1.268+.103*i;
    t.profile(iron,[[y,.27,.082,z,-.21],[y+.104,.25,.081,z,-.21]]);
    t.beam(brass,[-.454,y,.403*sign],[.047,y,.428*sign],.019);
   }
  });
 }
}
function pikeman(root,phase,active,bearer=false){
 const swing=active*cos(phase),height=.804-.046*swing**2;
 sculpt(root,t=>{
  for(const sign of [-1,1]){
   const lift=Math.max(0,sign*sin(phase))*active;
   const foot=[sign*(active?-.332*swing:-.091),.08+.188*lift,sign*.127];
   const knee=[.11+foot[0]*.46+.174*lift,.418+.071*lift,.143*sign];
   t.beam(iron,[0,height,sign*.12],knee,.125,.091);
   boots(t,knee,foot,sign);
  }
  t.profile(iron,[[height-.247,.29,.317],[height-.224,.288,.307,0,0,1.8],[height+.094,.199,.226]]);
 });
 const upper=group(root,0,height,0,-.093);
 torso(upper,'guard');
 face(group(upper,0,.819,0),'guard');
 sleeve(upper,'guard',1,[.062,.237,.37],[.243,.29,.422]);
 sleeve(upper,'guard',-1,[.165,.276,-.32],[.353,.393,-.238]);
 const shield=group(upper,.169,.286,.438,.06*swing);
 shield.rotation.y=.366;
 sculpt(shield,t=>{
  const {sphere,beam}=t;
  sphere(harness,0,0,0,.342,.431,.078);
  sphere(brass,0,0,.036,.337,.422,.062);
  sphere(team,0,0,.057,.307,.388,.064);
  for(let i=0;i<8;i++){
   const a=i*PI/4;
   sphere(gold,.259*cos(a),.332*sin(a),.098,.026);
   if(i%2===0)beam(brass,[0,0,.125],[.212*cos(a),.266*sin(a),.122],.053,.001);
  }
  sphere(brass,0,0,.129,.108,.114,.088);
 });
 const tilt=(bearer?0:root.position.z<0 ? .096:-.14)+.029*swing;
 const pole=group(root,.389+1.174*sin(tilt),0,-.234,tilt);
 if(bearer)standard(pole,phase);
 else sculpt(pole,t=>{
  t.beam(wood,[0,.044,0],[0,2.516,0],.037,.03);
  t.beam(brass,[0,2.264,0],[0,2.46,0],.051,.037);
  t.beam(red,[0,2.401,0],[-.14-.055*swing,2.11,0],.05,.081);
  t.profile('#d7e6eb',[[2.428,.03,.041],[2.532,.085,.069],[2.881,.002,.004]]);
  t.beam(gold,[0,2.486,0],[.209,2.493,0],.056,.008);
 });
}
function pack(body){
 sculpt(body,t=>{
  for(const sign of [-1,1]){
   const z=sign*.408;
   t.box(wood,-.037,1.218,z,.891,.537,.34);
   for(const x of [-.364,.26])t.box(harness,x,1.218,z,.067,.556,.365);
   for(const y of [.99,1.437])t.box(brass,-.037,y,z,.915,.045,.354);
   t.box(team,-.049,1.297,z*1.43,.391,.396,.027,PI/4);
   t.sphere(brass,-.048,1.296,z*1.48,.083,.083,.03);
   t.sphere('#d3ab67',-.064,1.656,.211*sign,.551,.172,.285);
  }
  t.sphere(linen,-.117,1.868,0,.469,.168,.228);
  for(const x of [-.308,.096])t.curve(leather,[[x,1.491,-.52],[x,1.872,-.279],[x,2.03,0],[x,1.872,.279],[x,1.491,.52]],.028);
 });
}

function vessel(model,warship,phase,active){
 const hull=group(model,0,.034*sin(phase)*active,0,.027*sin(phase)*active);
 sculpt(hull,t=>{
  const {profile,beam,curve,box,sphere}=t;
  profile(harness,[[0,1.103,.261],[.331,1.54,.423],[.466,1.619,.451]],32);
  profile(wood,[[.447,1.623,.46],[.527,1.587,.444]],32);
  for(const sign of [-1,1]){
   for(const y of [.178,.434,.61])curve(y===.434?brass:oxblood,Array.from({length:15},(_,i)=>{
    const u=i/7-1;
    return [(1.286+y*.62)*u,y+.167*u**6,.457*sign*Math.sqrt(1-u*u)];
   }),.036);
   for(let i=0;i<6;i++){
    const x=i*.422-1.03,z=sign*.452*Math.sqrt(1-(x/1.56)**2);
    beam(wood,[x,.425,z],[x,.661,z],.035);
    if(warship){
     sphere(brass,x,.534,z,.161,.179,.044);
     sphere(team,x,.534,z+sign*.018,.135,.147,.046);
     sphere(gold,x,.534,z+sign*.064,.049);
    }
    const dx=.374*active*cos(phase);
    beam(wood,[x,.456,z],[x+dx,.061,z*1.81],.022,.045);
    beam('#d79f60',[x+dx,.061,z*1.81],[x+1.31*dx,-.06,z*2.09],.043,.066);
   }
  }
  box(oxblood,-.693,.776,0,.849,.478,.622);
  for(const z of [-.318,.318])for(let i=0;i<4;i++)box(linen,-.996+.194*i,.799,z,.134,.194,.032);
  for(const x of [-1.109,-.283])for(const z of [-.32,.32])beam(brass,[x,.593,z],[x,1.018,z],.036);
  const roof=(u,v)=>[-1.297+1.208*u,.983+.272*sin(PI*v)+.162*(2*u-1)**6,(v-.5)*.934];
  drape(t,iron,roof);hem(t,roof);
  beam(harness,[.241,.443,0],[.241,2.304,0],.05,.034);
  const sail=(u,v)=>[.325+(u-.5)*(1.51-.474*v)+.135*sin(v*PI),.851+1.103*v+.152*u*v,.079+.114*sin(u*PI)+.068*sin(v*PI+phase)*active];
  drape(t,warship?team:linen,sail);hem(t,sail);
  for(let i=0;i<=5;i++)curve(wood,[0,.33,.66,1].map(u=>sail(u,i/5)),.015);
  drape(t,warship?red:team,(u,v)=>[.239-1.026*u,.094*sin(6*u-phase)*u+2.058+v*.261,.105*sin(5*u-phase)*u]);
  sphere(brass,.241,2.323,0,.061);
  if(warship){
   beam(wood,[-1.042,1.077,0],[-1.042,1.937,0],.033);
   drape(t,red,(u,v)=>[-1.049-.591*u,1.623+.262*v+.054*sin(4*u-phase),.1*u]);
  }
 });
}

export function mapFigure(kind,frame){
 const active=Number(frame>=0),phase=active?circle*frame:0;
 const model=new T.Group();
 if(kind==='ship'||kind==='boat'){
  vessel(model,kind==='ship',phase,active);
  return model;
 }
 const army=kind==='army';
 if(army){
  pikeman(group(model,-1.685,0,.16),phase,active,true);
  pikeman(group(model,-1.065,0,-1.06),phase+.74*active,active);
  pikeman(group(model,-.367,0,1.021),phase+1.47*active,active);
 }
 const mount=group(model,army ? .749:0,0,army ? .103:0);
 if(army)mount.scale.setScalar(1.065);
 const body=horse(mount,kind,phase,active);
 if(kind==='transport')pack(body);
 else rider(body,kind,phase,active);
 return model;
}
