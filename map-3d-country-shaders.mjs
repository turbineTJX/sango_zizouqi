import {header,camera,brush} from './map-3d-shaders.mjs';

// A height lattice, not a coloured surface. Pack a signed [-8,56] elevation
// into two linearly filterable bytes, including on GPUs without float targets.
export const screen=header+`
void main(){
 gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.,0.,1.);
}`;
const field=`
uniform highp sampler2D constraints;
uniform highp sampler2D elevations;
uniform highp sampler2D slopes;
vec2 lightUV(vec2 p){return (p+.5)/1025.;}
vec2 at(vec2 p){return (p*2.+.5)/2049.;}
vec4 guide(vec2 p){return textureLod(constraints,(p+.5)/1025.,0.);}
float unpackHeight(vec2 pair){return dot(pair,vec2(64.,64./255.))-8.;}
float altitude(vec2 p){return unpackHeight(textureLod(elevations,at(p),0.).rg);}
`;
export const shape=header+brush+field+`
out vec4 result;
void main(){
 vec2 p=(gl_FragCoord.xy-.5)*.5;
 vec4 site=guide(p);
 // Separate broken spurs, narrow crests and deeply incised valleys.
 vec2 drift=vec2(bleed(p*.027+47.),bleed(p*.036+7.))-.5;
 float low=bleed(p*.021+drift*.52),mid=bleed(p*.087+drift*1.65);
 float fine=bleed(p*.24+mid*.54);
 vec2 warped=p+drift*16.+(mid-.5)*4.;
 float zone=.32*site.r+.68*guide(warped).r;
 float rib=1.-abs(2.*bleed(warped*vec2(.045,.037)+17.)-1.);
 float flute=1.-abs(2.*bleed(warped*vec2(.125,.093)+rib*.23)-1.);
 float grit=1.-abs(2.*bleed(warped*.332+flute*.37)-1.);
 float highland=1.-smoothstep(102.,415.,p.x+92.*drift.y);
 float hill=smoothstep(.35,.91,low+.24*mid)*(.26+.17*highland);
 float mass=max(hill,zone*(.65+.43*low+.17*mid));
 float crest=smoothstep(.04,1.12,mass*(.79+.29*rib+.14*mid));
 float height=pow(crest,1.28)*(5.+7.*low+8.8*rib+4.8*flute+2.6*grit+2.9*fine);
 height+=highland*max(0.,low-.28)*(6.+9.*mid)+hill*(2.+2.8*fine);
 height+=mass*mass*(1.9*bleed(p*.54)+2.4*bleed(p*.28+grit*.31));
 // Roads cut a shallow saddle, not a ruler-straight trench. City plinths
 // and the approaches to the docks always meet the same ground plane.
 float pad=smoothstep(.04,.94,site.a);
 float path=smoothstep(.02,.99,site.b);
 float shore=(site.g*255.-128.)/7.9;
 shore+=((mid-.5)*2.65+(fine-.5)*1.67+(bleed(p*.55)-.5)*.7+drift.x*.91)*(1.-pad*.81);
 float bank=smoothstep(.02,12.,shore);
 float floorHeight=(.35+.82*low+.31*mid+.12*fine)*(1.-pad*.94);
 float z=(height*mix(.045,.79+.21*path,path)*(1.-pad)*bank+floorHeight)*smoothstep(0.,2.2,shore);
 z-=min(7.5,max(0.,-shore)*1.28);
 // Cross the water plane with the same gradient on both sides. A flat
 // dry shelf meeting a deep cut would snap the shore to mesh vertices.
 z=mix(.55*shore,z,smoothstep(.33,1.38,abs(shore)));
 float code=clamp((z+8.)/64.,0.,1.)*255.;
 result=vec4(floor(code)/255.,fract(code),clamp(mass,0.,1.),clamp(shore/24.+.5,0.,1.));
}`;

// Surface normals, ambient occlusion and cast light are shared across seasons.
// Evaluate on initialisation, never in the per-frame camera loop.
export const lighting=header+field+`
out vec4 result;
void main(){
 vec2 p=gl_FragCoord.xy-.5;
 float h=max(0.,altitude(p));
 vec2 delta=vec2(.5,0.);
 float l=altitude(p-delta),r=altitude(p+delta),u=altitude(p-delta.yx),d=altitude(p+delta.yx);
 vec3 N=normalize(vec3(l-r,(u-d)*.68,1.));
 float hollow=clamp((l+r+u+d-4.*h)*.59,-.3,1.);
 float horizon=-1.;
 for(int i=1;i<=16;i++){
  float t=float(i)*(.56+.141*float(i));
  float blocker=altitude(p+vec2(-.96,.29)*t);
  horizon=max(horizon,(blocker-h-.12)/t);
 }
 float sun=1.-smoothstep(.38,1.13,horizon);
 float sky=clamp(.89-.29*hollow-.29*smoothstep(.36,2.1,horizon),.12,1.);
 result=vec4(N.xy*.5+.5,sun,sky);
}`;
const view=camera+field+`
uniform float zoom;
uniform int season;
vec4 projectLand(vec2 p,float h){
 return vec4(project(p-vec2(0.,.76*h)),-(p.y+.8*h)/1250.,1.);
}
`;
export const terrainVert=header+view+`
layout(location=0) in vec2 grid;
uniform vec4 patchGrid;
uniform float morph;
out vec3 point;
void main(){
 vec2 cell=vec2(mod(float(gl_InstanceID),patchGrid.w),floor(float(gl_InstanceID)/patchGrid.w));
 vec2 p=patchGrid.xy+(grid+cell)*patchGrid.z;
 // Collapse odd rows continuously into the next coarser lattice.
 p-=fract(p)*morph;
 float h=altitude(p);
 point=vec3(p,h);
 gl_Position=projectLand(p,h);
}`;

const colour=brush+view+`
vec3 seasons(vec3 spring,vec3 summer,vec3 autumn,vec3 winter){
 return season==0?spring:season==1?summer:season==2?autumn:winter;
}
float broken(vec2 p){
 return .55*bleed(p)+.3*bleed(p*2.35)+.15*bleed(p*5.45);
}
// A band of light between cloud shadows, evaluated at world scale.
vec3 haze(vec3 c,vec2 p,float z,float hills){
 float light=bleed(p*vec2(.007,.009)+9.);
 float tilt=.56*light+.44*bleed(p*vec2(.013,.018)+light*.52);
 float shade=smoothstep(.32,.68,tilt);
 c=mix(c*vec3(.78,.89,.95)+vec3(.025,.046,.054),c*vec3(1.057,1.027,1.0)+vec3(.049,.031,.013),shade);
 // Integrate the low mist above each visible surface, with a continuous
 // vertical falloff. A cliff that cuts through the mist has no hard seam.
 vec2 q=vec2(p.x+p.y*.21,p.y+p.x*.118-.76*z);
 float drift=bleed(q*vec2(.016,.038));
 q.y+=12.*(drift-.5);
 float plume=bleed(q*vec2(.017,.103)+drift*.51);
 float edge=bleed(q*vec2(.044,.27)+plume*.53);
 float silk=bleed(q*vec2(.107,.535)+.27*edge);
 float density=smoothstep(.372,.819,.39*plume+.3*drift+.21*edge+.1*silk);
 float mass=max(guide(p+vec2(4.,8.)).r,hills);
 float fog=(.045+.78*smoothstep(.125,.63,mass))*density*(1.-smoothstep(1.,13.,z));
 vec3 sky=mix(vec3(.771,.859,.837),vec3(1.,.976,.86),smoothstep(.48,.75,.48*plume+.52*edge));
 return mix(c,sky,fog);
}
`;
export const terrainFrag=header+colour+`
in vec3 point;
out vec4 pixel;
uniform sampler2D painting;
uniform highp sampler2D offsets;
uniform bool painted;
uniform bool registerPlate;
// Read the drawn contours in an oblique view of the world. A brush stroke
// on the face of a steep escarpment must not stretch up its vertical wall.
vec3 landscapeWash(vec3 base,vec2 p,float z,float shore,float mass,float slope,float town,float sun){
 vec2 at=p-vec2(0.,.76*z);
 vec2 shift=registerPlate?(texture(offsets,(at*.5+.5)/513.).gb*255.-128.)*.25:vec2(0.);
 vec2 uv=(at+shift)/1024.;
 vec2 texel=1./vec2(textureSize(painting,0));
 float near=smoothstep(2.8,10.,zoom),close=smoothstep(8.,23.,zoom);
 float grain=bleed(at*vec2(2.9,5.1)+mass);
 float cloud=bleed(at*vec2(.61,1.9)+grain*.41);
 uv+=(vec2(grain,cloud)-.5)*texel*.67*near;
 vec3 ink=texture(painting,uv).rgb;
 vec2 d=texel*mix(.64,1.23,near),e=vec2(d.x,-d.y);
 vec3 mean=.25*(texture(painting,uv+d).rgb+texture(painting,uv-d).rgb+
                 texture(painting,uv+e).rgb+texture(painting,uv-e).rgb);
 // Drop any blue bands from the plate. Water and sand belong exclusively
 // to the cut channel, including new docks and the inside of each bend.
 float river=smoothstep(.014,.114,mean.b-mean.r)*smoothstep(.018,.091,mean.g-mean.r);
 // On high ridges a projected pixel can fall over a river on the
 // far side. Let the real cliff occlude the painted channel there.
 float bed=(guide(at).g*255.-128.)/7.9;
 float overlap=smoothstep(2.,9.,z)*(1.-smoothstep(-2.,4.,bed));
 float land=smoothstep(.12,2.65,shore)*(1.-river)*(1.-.92*town)*(1.-overlap);
 float dry=clamp(inkValue(ink-mean),-.18,.115);
 ink=mix(ink,mean,.55*(1.-smoothstep(.85,2.5,zoom)));
 ink+=(.28+.6*near)*dry+.105*near*(grain-.5);
 float hills=smoothstep(.07,.67,mass+.42*slope);
 float accent=smoothstep(.31,.7,inkValue(ink));
 ink+=mix(vec3(-.018,.005,.013),vec3(.059,.025,.013),accent);
 // Differentiate the shaded blue spurs from the sunlit plain. Keep
 // gaps between brush marks luminous and the darkest pigment cool.
 ink*=.864+.21*sun;
 float shadow=hills*(1.-sun);
 ink=mix(ink,ink*vec3(.66,.81,.88)+vec3(.008,.039,.047),shadow);
 float strength=mix(.65,.71,hills)-near*mix(.49,.32,hills);
 strength*=1.-close*.88;
 vec3 c=mix(base,ink,strength*land);
 c+=land*.31*dry*(1.-close)*(1.-.55*near);
 c+=land*vec3(.018,.009,.002)*accent;
 c+=vec3(-.024,.003,.011)*shadow;
 c+=vec3(.071,.058,.034)*pow(max(0.,sun),3.)*(.18+hills);
 return c;
}
void main(){
 vec2 p=point.xy;
 float z=point.z;
 vec4 f=texture(elevations,at(p));
 vec4 a=texture(slopes,lightUV(p));
 vec2 s=a.xy*2.-1.;
 vec3 N=vec3(s,sqrt(max(.0,1.-dot(s,s))));
 vec4 site=guide(p);
 float n=bleed(p*.073),v=bleed(p*.024+vec2(n*.28)),b=bleed(p*.35+v);
 float moisture=clamp((p.y-195.)/460.+.35*(n-.5),0.,1.);
 float slope=1.-N.z;
 float mass=smoothstep(.135,.62,f.b);
 float high=smoothstep(1.2,10.,z);
 float cliffs=smoothstep(.27,.78,slope+.16*high+.26*(b-.5));
 float moss=clamp(.19*n+.58*v+.21*b,0.,1.);
 // Pale cultivated basins, cool forested shoulders, broken mineral faces.
 vec3 straw=seasons(vec3(.946,.816,.588),vec3(.863,.801,.52),vec3(.953,.764,.469),vec3(.883,.842,.725));
 vec3 grass=seasons(vec3(.392,.602,.408),vec3(.295,.492,.312),vec3(.572,.54,.267),vec3(.52,.635,.606));
 vec3 meadow=mix(straw,grass,smoothstep(.22,.91,moss+.095*moisture));
 float dry=1.-smoothstep(141.,417.,p.x+p.y*.27+90.*v);
 meadow=mix(meadow,vec3(.792,.593,.357),dry*.69);
 // Small families of terraced, staggered strips, only in sheltered valleys.
 float farm=(1.-smoothstep(.005,.15,slope))*(1.-smoothstep(1.2,3.8,z))*smoothstep(.23,.61,n*.48+v*.52);
 vec2 q=mat2(.91,.42,-.42,.91)*vec2(p.x,p.y*1.36)+2.35*vec2(v,n);
 float drift=bleed(p*.102+n*.2);
 vec2 lot=vec2(q.x*.47,q.y*.86)+vec2(.4,.96)*drift;
 lot.x+=noise2(vec2(floor(lot.y),19.))*2.;
 float crop=noise2(floor(lot));
 vec2 rim=abs(fract(lot)-.5);
 float seam=smoothstep(.412,.5,max(rim.x,rim.y));
 float rows=smoothstep(.69,.97,cos(mix(q.y,q.x,step(.49,crop))*29.+drift*2.));
 float fine=crop-.5-.32*seam-.253*rows*smoothstep(9.,24.,zoom);
 meadow+=farm*(fine*vec3(.168,.129,.072)+vec3(.041,.032,.01))*(.51+.49*smoothstep(1.6,6.,zoom));
 meadow+=.044*(drift-.5);
 meadow=mix(meadow,meadow*vec3(.728,.905,.813),.67*smoothstep(.59,.83,.5*drift+.25*b+.25*n));
 vec3 pine=seasons(vec3(.018,.317,.302),vec3(.078,.352,.281),vec3(.327,.363,.217),vec3(.202,.372,.393));
 vec3 forest=mix(pine,vec3(.31,.515,.363),b*.49);
 vec3 c=mix(meadow,forest,smoothstep(.195,.78,.46*mass+.56*high+.24*slope+.36*(b-.5)));
 // Brush-like mineral strata run down each actual face, with their pitch
 // and value taken from the deformed surface rather than screen positions.
 vec2 wall=vec2(p.x-p.y*.6+z*.17+.68*b,p.y+.46*z);
 float groove=broken(wall*vec2(.86,.274)+v);
 float edge=clamp(a.a-.7,-.5,.3);
 vec3 rock=mix(vec3(.049,.21,.238),vec3(.957,.843,.634),smoothstep(.26,.83,.47*groove+.31*N.z+.22*n+.36*edge));
 rock+=.37*(groove-.5);
 rock=mix(rock,pine,.38*smoothstep(.39,.92,.56*b+.44*groove));
 c=mix(c,rock,cliffs);
 // Catch the upper edges with ochre, losing them again in the blue shadow.
 float edgeLight=smoothstep(.15,.295,edge)*smoothstep(.19,.62,slope);
 c+=vec3(.127,.109,.066)*edgeLight;
 float sun=max(0.,dot(N,normalize(vec3(-.88,.41,.69))));
 float snowLine=season==3?1.7:mix(15.,38.,smoothstep(170.,465.,p.x));
 float snow=smoothstep(snowLine-2.8,snowLine+4.,z+(b-.5)*6.)*smoothstep(.1,.76,N.z);
 c=mix(c,vec3(.964,.961,.894),snow*.93);
 float shore=24.*(f.a-.5);
 float sand=1.-smoothstep(.14,1.15+.81*n,shore);
 c=mix(c,vec3(.884,.781,.563)*(.76+.36*b),sand*.85);
 float town=smoothstep(.37,.99,site.a)*smoothstep(1.3,3.8,zoom);
 c=mix(c,vec3(.684,.56,.365),.48*town*(1.-sand));
 c*=1.-.12*town*smoothstep(.88,1.,site.a)*(1.-sand);
 float gleam=smoothstep(.51,.91,sun);
 vec3 shade=c*vec3(.38,.624,.762)+vec3(.018,.067,.088);
 vec3 warm=c*(.83+.31*sun)+vec3(.134,.101,.047)*gleam;
 c=mix(shade,warm,a.b*(.185+.815*smoothstep(.0,.71,sun)));
 c*=.663+.412*a.a;
 c+=.025*(b-.5)+.024*(n-.5);
 // A narrow, uneven dry edge above the softer sand. The width stays
 // in world units as the camera approaches.
 float sedge=bleed(p*vec2(1.26,2.8)+2.61*drift);
 float bank=1.-smoothstep(.06,.28+(b+n)*.46+.49*sedge,shore);
 c=mix(c,vec3(.094,.243,.189)+.33*(b-.5),bank*(.47+.29*n+.21*sedge));
 c-=vec3(.115,.133,.104)*sand*smoothstep(.42,.86,sedge);
 float brush=broken(p*vec2(1.65,3.8)+.32*n);
 c+=(brush-.5)*(.137+.146*cliffs)*smoothstep(3.,11.,zoom);
 float needles=bleed(p*vec2(.51,.89)+.62*v+.24*z);
 c+=vec3(.092,.091,.063)*(needles-.57);
 c-=vec3(.11,.107,.081)*smoothstep(.68,.88,needles)*mass;
 // Ink gathers in the valleys. The thin line is the differential of
 // actual elevation, so it remains attached to each occluding ridge.
 float cut=clamp(fwidth(z)*zoom*.45-.38,0.,1.);
 c=mix(c,vec3(.032,.159,.178),cut*(.17+.24*needles)*high);
 c=mix(c,vec3(.657,.822,.787),.068*high);
 c+=vec3(.162,.125,.043)*high*smoothstep(.33,.81,sun)*a.b;
 c+=vec3(.05,.037,.008)*(1.-high);
 if(painted)c=landscapeWash(c,p,z,shore,mass,slope,town,sun*a.b);
 c=haze(c,p,z,f.b);
 pixel=vec4(c,1.);
}`;
export const waterVert=header+view+`
out vec2 pos;
void main(){
 pos=vec2(gl_VertexID%2,gl_VertexID/2)*1024.;
 gl_Position=projectLand(pos,0.);
}`;
export const waterFrag=header+colour+`
in vec2 pos;
out vec4 pixel;
void main(){
 vec2 p=pos;
 vec4 f=texture(elevations,at(p));
 float depth=max(.0,-unpackHeight(f.rg));
 float ripple=bleed(p*vec2(.17,1.73));
 float swell=bleed(p*vec2(.045,.15)+.25*ripple);
 float current=bleed(p*vec2(.011,.045)+swell*.4);
 vec3 shallows=seasons(vec3(.451,.742,.692),vec3(.384,.745,.645),vec3(.48,.718,.644),vec3(.715,.832,.805));
 vec3 deep=seasons(vec3(.044,.358,.407),vec3(.042,.318,.351),vec3(.092,.358,.406),vec3(.237,.438,.505));
 vec3 c=mix(shallows,deep,.77*smoothstep(-.25,10.,depth));
 c=mix(c,vec3(.763,.775,.677),.16);
 c+=vec3(.097,.107,.099)*(current+swell-1.);
 // Reflections of the opposite ridge are strongest in the deeper channel.
 float reflection=altitude(p-vec2(0.,3.+9.*swell));
 c=mix(c,vec3(.052,.274,.305),.32*smoothstep(2.,11.,reflection)*smoothstep(.0,3.,depth));
 float shadow=texture(slopes,lightUV(p)).b;
 c*=.74+.26*shadow;
 c+=vec3(.071,.075,.056)*smoothstep(.61,.86,ripple)*(.4+swell);
 float light=bleed(p*vec2(.43,3.21)+swell*1.25);
 c+=vec3(.36,.32,.187)*smoothstep(.79,.94,light)*smoothstep(.52,.89,swell);
 float shore=24.*(.5-f.a);
 float run=bleed(p*vec2(.83,3.76)+ripple);
 float surf=(1.-smoothstep(.0,.22+.76*run,shore))*(.27+.35*swell);
 c+=vec3(.064,.07,.049)*smoothstep(.31,.89,run)*exp(-.16*depth);
 c=mix(c,vec3(.93,.921,.746),surf);
 c+=vec3(.18,.15,.07)*smoothstep(.55,.91,ripple)*smoothstep(.5,.8,current);
 float glint=bleed(p*vec2(.9,10.)+.6*ripple);
 c+=smoothstep(.7,.93,glint)*vec3(.21,.24,.17)*smoothstep(5.,13.,zoom);
 pixel=vec4(haze(c,p,0.,f.b),1.);
}`;

export const roadVert=header+view+`
layout(location=0) in vec4 route;
out vec2 path;
out vec2 pos;
void main(){
 pos=route.xy;
 path=route.zw;
 gl_Position=projectLand(pos,max(0.,altitude(pos))+.02);
 gl_Position.z-=.00059;
}`;
export const roadFrag=header+colour+`
in vec2 path;
in vec2 pos;
uniform float strength;
out vec4 pixel;
void main(){
 float grain=bleed(pos*vec2(1.33,2.1));
 float u=abs(path.x)+(grain-.5)*.084;
 float width=.38+.21/(.4+zoom);
 float alpha=(1.-smoothstep(width-.14,width+.22,u))*.73+.22*(1.-smoothstep(width,.98,u));
 vec3 c=mix(vec3(.924,.752,.47),vec3(.439,.283,.135),smoothstep(width-.19,width+.06,u));
 c+=.106*(grain-.5);
 c*=.81+.19*texture(slopes,lightUV(pos)).b;
 float a=clamp(strength*1.14,.36,.78)*alpha*(.84+.26*grain);
 pixel=vec4(c*a,a);
}`;
export const woodVert=header+view+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 pigment;
layout(location=2) in vec4 instance;
uniform bool casting;
out vec3 local;
out vec3 tint;
out float tone;
flat out float crown;
void main(){
 vec2 p=instance.xy;
 float h=altitude(p);
 float side=instance.w<.5?-1.:1.;
 vec3 point=position*vec3(side,1.,1.)*instance.z;
 vec2 atTree=p+point.xy;
 // Project each crown along the same ray that lights the mountains.
 if(casting){
  vec2 quad=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  atTree=p+(quad*vec2(36.,21.)+vec2(14.,-5.))*instance.z;
  gl_Position=projectLand(atTree,max(0.,altitude(atTree)));
  gl_Position.z-=.00031;
  local=vec3(quad,0.);
 }else{
  gl_Position=projectLand(atTree,h+point.z-.08);
 }
 if(!casting)local=vec3(atTree,h+point.z);
 tint=pigment.rgb;
 tone=instance.w;
 crown=pigment.w==10.?1.:0.;
}`;
export const woodFrag=header+colour+`
uniform bool casting;
in vec3 local;
in vec3 tint;
in float tone;
flat in float crown;
out vec4 pixel;
void main(){
 if(casting){
  float a=.265*(1.-smoothstep(.06,1.,dot(local.xy,local.xy)));
  pixel=vec4(vec3(.047,.093,.076)*a,a);return;
 }
 vec4 f=texture(elevations,at(local.xy));
 float sun=texture(slopes,lightUV(local.xy)).b;
 float dab=bleed(local.xy*vec2(3.1,5.3)+local.z);
 float warmth=smoothstep(.28,.92,tone+.27*(dab-.5));
 vec3 cool=seasons(vec3(.039,.257,.214),vec3(.038,.19,.171),vec3(.156,.237,.148),vec3(.133,.246,.243));
 vec3 warm=seasons(vec3(.515,.65,.31),vec3(.286,.485,.172),vec3(.911,.371,.086),vec3(.666,.768,.704));
 vec3 leaf=mix(cool,warm,clamp(.17+.52*warmth+(inkValue(tint)-.26)*2.1+.36*(dab-.5),0.,1.));
 if(season==0&&tone>.878)leaf=mix(leaf,vec3(.95,.621,.44)+.42*(dab-.5),smoothstep(.878,.981,tone));
 // Cool shadows tie the modelled canopy to the inked groves.
 float glint=smoothstep(.49,.86,dab+.12*warmth);
 leaf=mix(leaf,inkWash(leaf,.67),.66);
 leaf=mix(leaf*vec3(.65,.79,.83)+vec3(.009,.024,.029),leaf,glint);
 vec3 c=mix(tint*.95,leaf,crown);
 if(crown<.5)c=mix(c,vec3(.207,.355,.318)+.57*(dab-.5),.43);
 c+=vec3(.142,.118,.069)*smoothstep(.51,.86,dab)*crown;
 c*=.68+.37*sun;
 pixel=vec4(haze(c,local.xy,local.z,f.b),1.);
}`;
