import {header,camera,brush} from './map-3d-shaders.mjs';

// A height lattice, not a coloured surface. Pack a signed [-8,56] elevation
// into two linearly filterable bytes, including on GPUs without float targets.
export const screen=header+`
void main(){
 gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.,0.,1.);
}`;
const field=`
uniform highp sampler2D constraints;
uniform highp sampler2D offsets;
uniform highp sampler2D elevations;
uniform highp sampler2D slopes;
vec2 lightUV(vec2 p){return (p+.5)/1025.;}
vec2 at(vec2 p){return (p*2.+.5)/2049.;}
vec4 guide(vec2 p){return textureLod(constraints,(p+.5)/1025.,0.);}
float unpackHeight(vec2 pair){return dot(pair,vec2(64.,64./255.))-8.;}
float altitude(vec2 p){return unpackHeight(textureLod(elevations,at(p),0.).rg);}
`;
export const shape=header+brush+field+`
uniform highp sampler2D divides;
out vec4 result;
void main(){
 vec2 p=(gl_FragCoord.xy-.5)*.5;
 vec4 site=guide(p);
 // Separate broken spurs, narrow crests and deeply incised valleys.
 vec2 drift=vec2(bleed(p*.027+47.),bleed(p*.036+7.))-.5;
 float low=bleed(p*.021+drift*.52),mid=bleed(p*.087+drift*1.65);
 float fine=bleed(p*.24+mid*.54);
 vec2 warped=p+drift*16.+(mid-.5)*4.;
 float peak=textureLod(offsets,((p+drift*6.+(mid-.5)*2.4)*.5+.5)/513.,0.).a;
 vec4 relief=textureLod(divides,lightUV(p),0.);
 float pass=smoothstep(.01,.99,relief.g);
 float alpine=relief.b;
 vec2 shift=(drift*13.+vec2(mid-.5,fine-.5)*3.6)*(1.-.68*pass);
 float spine=textureLod(divides,lightUV(p+shift),0.).r;
 spine=mix(spine,relief.r,.31+.23*pass);
 float zone=.45*site.r+.55*guide(warped).r;
 // Keep a readable mass behind each group of crags. Open saddles
 // between individual summits so the range is not a continuous wall.
 zone*=.71+.17*low+.12*mid;
 zone=max(zone,peak*.89);
 float rib=1.-abs(2.*bleed(warped*vec2(.045,.037)+17.)-1.);
 float flute=1.-abs(2.*bleed(warped*vec2(.125,.093)+rib*.23)-1.);
 float grit=1.-abs(2.*bleed(warped*.332+flute*.37)-1.);
 float highland=1.-smoothstep(102.,415.,p.x+92.*drift.y);
 float hill=smoothstep(.35,.91,low+.24*mid)*(.26+.17*highland);
 float mass=max(hill,zone*(.65+.43*low+.17*mid));
 float crest=smoothstep(.04,1.12,mass*(.79+.29*rib+.14*mid));
 float height=pow(crest,1.28)*(5.+7.*low+8.8*rib+4.8*flute+2.6*grit+2.9*fine);
 height+=highland*max(0.,low-.28)*(6.+9.*mid)+hill*(2.+2.8*fine);
 height+=mass*mass*(1.5*bleed(p*.54)+1.65*bleed(p*.28+grit*.31));
 float crown=smoothstep(.04,.98,peak);
 height=mix(height,5.+12.*peak+6.*rib+5.*flute+1.65*grit,crown*.68);
 height+=peak*(5.+flute*3.6);
 // Uplift stays on the surveyed divide. The shorter rock faces in
 // the clefts are less displaced than the secondary crests behind them.
 float spur=1.-abs(2.*bleed(warped*vec2(.12,.064)+vec2(-.032*p.y,flute*.42))-1.);
 float ridge=.42+.35*rib+.27*flute+.14*grit+.11*fine+.25*spur;
 float ramp=spine*24.*ridge*(.82+.18*smoothstep(.12,.68,spur));
 height=max(height,ramp);
 height=min(47.,height);
 mass=max(mass,spine);
 // Roads cut a shallow saddle, not a ruler-straight trench. City plinths
 // and the approaches to the docks always meet the same ground plane.
 float pad=smoothstep(.04,.94,site.a);
 float path=smoothstep(.02,.99,site.b);
 float shore=(site.g*255.-128.)/7.9;
 // Keep the interior of even a narrow tributary submerged. Soil can
 // recede further on the outside bank than it can enter the channel.
 float erosion=(mid-.5)*2.65+(fine-.5)*1.67+(bleed(p*.55)-.5)*.7+drift.x*.91;
 shore+=clamp(erosion,-1.28,.42+.58*smoothstep(-.42,1.65,shore))*(1.-pad*.81);
 float bank=smoothstep(.02,mix(12.,1.8,max(pass,spine)),shore);
 // Preserve dry shoulders in open country. Narrow the valley in
 // mountain corridors and let the rock run right up to the wing walls.
 float cleft=max(pass,alpine*smoothstep(.14,.77,spine+.32*mass));
 float cut=smoothstep(1.29,mix(8.2,3.85+1.25*mid,cleft),8.*site.b);
 path=mix(path,cut,.55+.45*cleft);
 // Give lowland roads a shallow crown above the adjoining fields,
 // with a drainage hollow and irregular banks beyond the compacted edge.
 float margin=8.*site.b;
 float ditch=(1.-smoothstep(.04,.82,abs(margin-1.67)))*(.11+.13*fine);
 float causeway=.19*(1.-smoothstep(.65,1.67,margin))-ditch;
 float floorHeight=(.28+.42*low+.21*mid+.06*fine+causeway*(1.-alpine))*(1.-pad*.94);
 float z=(height*path*(.61+.39*path)*(1.-pad)*bank+floorHeight)*smoothstep(0.,mix(2.2,1.56,pass),shore);
 float limit=51.*relief.a;
 float soft=min(limit*mix(.52,.16,pass),4.);
 float compression=max(0.,z-limit+soft);
 // The limit restrains relief, never flattening the drainage profile
 // on the very road that generated it.
 z=max(min(z,floorHeight),z-compression*compression/(compression+soft+.001));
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
 // Sunlit gaps run diagonally across valleys, at fixed map positions.
 float band=bleed(vec2(.006*p.x,.012*p.y+.007*p.x)+.33*light);
 float shade=smoothstep(.29,.65,.63*tilt+.37*band);
 c=mix(c*vec3(.711,.844,.94)+vec3(.034,.063,.078),c*vec3(1.079,1.026,.97)+vec3(.065,.04,.015),shade);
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
 float valley=smoothstep(.12,.67,mass);
 float fog=(.045+.84*valley)*density*(1.-smoothstep(1.,15.,z));
 // A second, thinner ribbon crosses only the lower parts of the cliffs.
 float ribbon=smoothstep(.53,.82,plume*.48+drift*.23+silk*.15+edge*.14);
 fog+=.36*valley*ribbon*(1.-fog)*(1.-smoothstep(7.,21.,z));
 vec3 sky=mix(vec3(.771,.859,.837),vec3(1.,.976,.86),smoothstep(.48,.75,.48*plume+.52*edge));
 // Roll the brightest washes into the paper colour without clipping
 // the straw and field divisions on a south-facing bank.
 c-=.56*max(vec3(0.),c-vec3(.856,.83,.756));
  // Preserve the shape of the bottom of a defile through the mist.
 fog*=.25+.75*smoothstep(.08,.58,guide(p).b);
 return mix(c,sky,fog);
}
`;
export const terrainFrag=header+colour+`
in vec3 point;
out vec4 pixel;
uniform sampler2D painting;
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
 float strength=mix(.58,.74,hills)-near*mix(.52,.39,hills);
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
 float cliffs=smoothstep(.19,.64,slope+.18*high+.26*(b-.5));
 float moss=clamp(.19*n+.58*v+.21*b,0.,1.);
 // Pale cultivated basins, cool forested shoulders, broken mineral faces.
 vec3 straw=seasons(vec3(.946,.816,.588),vec3(.863,.801,.52),vec3(.953,.764,.469),vec3(.883,.842,.725));
 vec3 grass=seasons(vec3(.392,.602,.408),vec3(.295,.492,.312),vec3(.572,.54,.267),vec3(.52,.635,.606));
 vec3 meadow=mix(straw,grass,smoothstep(.22,.91,moss+.095*moisture));
 float dry=1.-smoothstep(141.,417.,p.x+p.y*.27+90.*v);
 meadow=mix(meadow,vec3(.792,.593,.357),dry*.69);
 // Small families of terraced, staggered strips, only in sheltered valleys.
 // On the plains a drained track threads fields and wet hollows.
 // Keep the verge tied to the real centreline, even around bends.
 float verge=8.*site.b;
 float plain=(1.-smoothstep(.08,.54,mass))*(1.-smoothstep(.024,.17,slope))*(1.-smoothstep(1.15,3.1,z));
 float settled=1.-smoothstep(3.,8.,verge);
 float farm=plain*smoothstep(.23,.61,n*.48+v*.52+.34*settled)*smoothstep(.87,1.67,verge);
 // Adjacent plots share a strip, while successive strips have different
 // widths, lengths and offsets. Feather the cultivated edge into rough grass.
 vec2 q=mat2(.91,.42,-.42,.91)*vec2(p.x,p.y*1.36)+3.2*vec2(v,n);
 q.y+=.32*b;
 float drift=bleed(p*.102+n*.2);
 float row=q.y*.61+.54*drift;
 float phase=noise2(vec2(floor(row),19.));
 vec2 lot=vec2(q.x*mix(.17,.49,phase)+phase*13.+drift*.64,row);
 float crop=noise2(floor(lot));
 vec2 rim=abs(fract(lot)-.5);
 float seam=smoothstep(.414,.5,max(rim.x,rim.y));
 float rows=smoothstep(.69,.97,cos(mix(q.y,q.x,step(.49,crop))*21.+drift*2.));
 float lightEdge=.22*smoothstep(.31,.49,fract(row)-.5);
 float fine=crop-.5-.48*seam+lightEdge-.29*rows*smoothstep(8.,25.,zoom);
 farm*=smoothstep(.3,.68,.54*drift+.22*b+.24*n)*(1.-smoothstep(.19,.91,site.a));
 meadow+=farm*(fine*vec3(.205,.172,.1)+vec3(.057,.035,.012))*(.4+.6*smoothstep(2.,9.,zoom));
 meadow+=.044*(drift-.5);
 float drainage=1.-smoothstep(.082,.44,abs(verge-1.39+.31*(b-.5)));
 float hedge=1.-smoothstep(.17,1.45,abs(verge-2.53+.82*(drift-.5)));
 float outer=plain*(1.-site.a)*smoothstep(.3,.7,.53*drift+.31*b+.16*v);
 // Waterlogged southern fields catch the sky behind the raised path.
 // The narrow dry grid and crop lines keep them distinct from open water.
 float paddy=smoothstep(.51,.94,moisture)*smoothstep(.29,.71,drift*.5+.5*crop);
 float gleamField=smoothstep(.28,.56,bleed(p*vec2(.65,3.9)));
 meadow=mix(meadow,vec3(.60,.738,.653)+.15*gleamField,farm*paddy*(1.-seam)*.57);
 meadow=mix(meadow,grass*.66,outer*(.69*drainage+.51*hedge));
 meadow+=vec3(.081,.05,.021)*plain*(1.-smoothstep(.5,1.32,verge));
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
 // Broken washes between canopies join groups of trees at a distance.
 // Preserve the dry road and shoreline all the way to street level.
 float grove=texture(offsets,(p*.5+.5)/513.).r;
 float cover=smoothstep(.12,.93,grove+.39*(needles-.5)+.22*(brush-.5));
 cover*=smoothstep(.025,.27,site.b)*smoothstep(.31,1.62,shore)*(1.-.88*site.a);
 vec3 under=mix(pine,vec3(.098,.214,.165),.46)+.125*(b-.48);
 c=mix(c,under,(.18+.17*brush)*cover);
 // Vertical rock fissures and pale dry-brush accents follow the ridge
 // silhouettes in projection, even where the ground is near vertical.
 float wallInk=high*smoothstep(.15,.81,slope)*(.45+.55*high);
 float split=smoothstep(.34,.74,groove+.41*(brush-.5)+.32*(needles-.55));
 float facing=smoothstep(.25,.76,sun)*a.b;
 c=mix(c,vec3(.04,.168,.177),wallInk*(.21+.38*(1.-split))*(1.-.71*facing));
 c+=vec3(.12,.1,.055)*wallInk*facing*split;
 // Draw shorter, broken strokes across elongated cliff faces. Sampling
 // in the same projection as the ink keeps their lengths well behaved.
 vec2 face=vec2(p.x,p.y-.76*z);
 float wash=bleed(face*vec2(.31,.48));
 float line=bleed(face*vec2(1.7,.49)+vec2(wash+.32*groove,needles));
 float chalk=smoothstep(.56,.82,.52*line+.48*wash);
 float score=1.-smoothstep(.28,.46,.55*line+.45*wash);
 c+=(vec3(.154,.14,.108)*chalk-vec3(.154,.12,.08)*score)*high*smoothstep(2.,10.,zoom);
 // Tilted strata break up the broad faces. Small ledges catch
 // warm light on one edge, cool ink gathers on the opposite edge.
 float layer=face.y*.56+face.x*.15+1.28*wash+.41*groove;
 float bedding=bleed(vec2(face.x*.39,layer*3.1));
 float notch=smoothstep(.51,.79,line+.25*(groove-.5));
 float block=smoothstep(.24,.41,abs(fract(layer)-.5));
 float rockLight=.32*(notch-.42)+.23*(bedding-.5)+.15*(block-.46);
 c+=(vec3(.82,.88,.85)*rockLight+vec3(-.033,.004,.014))*wallInk*smoothstep(1.4,7.,zoom);
 c+=vec3(.046,.043,.033)*(brush-.5)*smoothstep(.85,4.,zoom);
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
 // The signed distance is continuous across river, lake and ocean.
 // Broken contour strokes wrap point bars instead of crossing the flow.
 float shore=24.*(.5-f.a);
 float wind=bleed(p*vec2(.029,.067));
 float ripple=bleed(p*vec2(.177,2.15)+vec2(wind,wind*2.6));
 float swell=bleed(p*vec2(.063,.225)+.18*ripple);
 float current=bleed(p*vec2(.021,.037)+swell*.37);
 float run=bleed(p*vec2(.95,4.12)+ripple*.58);
 float margin=shore+.43*(run-.5)+.93*(swell-.5);
 float deepWater=smoothstep(.06,8.4,depth+.68*(swell-.5));
 vec3 shallows=seasons(vec3(.527,.755,.669),vec3(.428,.733,.611),vec3(.558,.738,.633),vec3(.741,.834,.804));
 vec3 deep=seasons(vec3(.065,.361,.412),vec3(.045,.337,.364),vec3(.106,.363,.4),vec3(.29,.492,.526));
 vec3 c=mix(shallows,deep,.81*deepWater);
 c=mix(c,vec3(.755,.801,.71),.09+.26*smoothstep(.38,.84,current));
 // Ripple the reflected silhouettes of the lee shore, with a thin warm
 // glaze in the shallows. No duplicated bank from the seasonal plate.
 vec2 mirror=p-vec2((ripple-.5)*1.44,2.+4.*swell+.8*run);
 float reflection=altitude(mirror);
 float grove=texture(offsets,(mirror*.5+.5)/513.).r;
 float high=smoothstep(.52,8.,reflection);
 float glade=grove*smoothstep(.17,1.2,reflection);
 c=mix(c,vec3(.077,.266,.263),(.38*high+.48*glade)*(.56+.44*ripple));
 c*=.71+.29*texture(slopes,lightUV(p)).b;
 c+=vec3(.056,.071,.058)*(swell+ripple-1.);
 float rim=1.-smoothstep(.08,.27+.46*run,margin);
 float eddy=1.-smoothstep(.024,.13,abs(margin-.95+.33*wind));
 float surf=(rim+.58*eddy)*smoothstep(.24,.68,.52*run+.48*swell);
 c=mix(c,vec3(.968,.939,.781),.67*surf);
 float streak=bleed(p*vec2(.62,5.12)+vec2(.52*run,1.54*swell+.24*margin));
 float light=smoothstep(.46,.8,.44*swell+.56*wind);
 c+=vec3(.408,.374,.247)*smoothstep(.652,.9,streak)*light;
 c+=vec3(.107,.113,.099)*(run-.5)*smoothstep(.97,5.,zoom);
 c+=vec3(.23,.183,.096)*light*smoothstep(.65,.96,ripple);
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
 float hills=smoothstep(.08,.6,texture(elevations,at(pos)).b);
 float width=.4+.22/(.4+zoom)-.073*hills;
 float alpha=(1.-smoothstep(width-.14,width+.22,u))*.73+.22*(1.-smoothstep(width,.98,u));
 vec3 c=mix(vec3(.924,.752,.47),vec3(.439,.283,.135),smoothstep(width-.19,width+.06,u));
 c+=.106*(grain-.5);
 // Drier ridges flank the two worn tracks. Their spacing stays in
 // road coordinates through turns, fading well before it aliases.
 float wear=smoothstep(6.,19.,zoom)*(1.-smoothstep(.027,.105,abs(u-.18)));
 c+=vec3(.113,.094,.064)*(grain-.5)-vec3(.093,.069,.048)*wear;
 c=mix(c,vec3(.853,.73,.55),.22*hills);
 c*=.76+.24*texture(slopes,lightUV(pos)).b;
 float a=clamp(strength*1.14+.15*hills,.40,.9)*alpha*(.88+.24*grain);
 // Existing land routes alone carry a deck where they cross water.
 // Keep the hit centreline, shade the sides and resolve boards up close.
 float bank=(texture(elevations,at(pos)).a-.5)*24.;
 float crossing=(1.-smoothstep(-.07,.75,bank))*(1.-smoothstep(.55,.97,guide(pos).a));
 float side=abs(path.x);
 float seam=smoothstep(.74,.99,fract(path.y*2.24))*smoothstep(5.,14.,zoom);
 vec3 timber=mix(vec3(.708,.55,.358),vec3(.192,.175,.143),smoothstep(.28,.39,side));
 timber+=vec3(.34,.292,.186)*(1.-smoothstep(.013,.066,abs(side-.36)));
 timber+=(grain-.5)*.125-.19*seam;
 float deck=1.-smoothstep(.418,.51,side);
 c=mix(c,timber*mix(.52,1.,deck),crossing);
 a=mix(a,.97*deck+.3*(1.-smoothstep(.51,.9,side))*(1.-deck),crossing);
 pixel=vec4(c*a,a);
}`;
export const woodVert=header+view+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 pigment;
layout(location=2) in vec4 instance;
uniform bool casting;
uniform bool outcrop;
out vec3 local;
out vec3 tint;
out float tone;
flat out float crown;
void main(){
 vec2 p=instance.xy;
 // Both the tree and its contact shadow use the very same rock normal.
 // Thin trees on steep scree and leave sheer faces bare.
 vec2 normal=textureLod(slopes,lightUV(p),0.).xy*2.-1.;
 float roots=1.-smoothstep(.19,.71,dot(normal,normal));
 float h=altitude(p);
 float foot=altitude(p+vec2(0.,.8));
 // A ridge can have a horizontal normal at its very tip. Test the
 // downhill lip too, so boulders and trunks never hang over the void.
 roots*=1.-smoothstep(.58,1.7,abs(h-foot));
 if(roots<.34){gl_Position=vec4(2.,2.,2.,1.);return;}
 h-=.24*(1.-roots);
 if(outcrop)h-=instance.z*12.;
 float side=instance.w<.5?-1.:1.;
 vec3 point=position*vec3(side,1.,1.)*(instance.z*roots);
 vec2 atTree=p+point.xy;
 // Project each crown along the same ray that lights the mountains.
 if(casting){
  vec2 quad=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  atTree=p+(quad*vec2(25.,14.)+vec2(10.,-3.))*(instance.z*roots);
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
  float a=.19*(1.-smoothstep(.06,1.,dot(local.xy,local.xy)));
  pixel=vec4(vec3(.047,.093,.076)*a,a);return;
 }
 vec4 f=texture(elevations,at(local.xy));
 float sun=texture(slopes,lightUV(local.xy)).b;
 vec2 foliage=local.xy-vec2(0.,.76*local.z);
 float spray=bleed(foliage*vec2(6.2,12.1));
 float dab=bleed(foliage*vec2(2.45,4.63)+spray*.64);
 float warmth=smoothstep(.28,.92,tone+.27*(dab-.5));
 vec3 cool=seasons(vec3(.039,.257,.214),vec3(.038,.19,.171),vec3(.156,.237,.148),vec3(.133,.246,.243));
 vec3 warm=seasons(vec3(.515,.65,.31),vec3(.286,.485,.172),vec3(.911,.371,.086),vec3(.666,.768,.704));
 vec3 leaf=mix(cool,warm,clamp(.17+.52*warmth+(inkValue(tint)-.26)*2.1+.36*(dab-.5),0.,1.));
 if(season==0&&tone>.835)leaf=mix(leaf,vec3(.98,.646,.525)+.42*(dab-.5),smoothstep(.835,.936,tone));
 // Cool shadows tie the modelled canopy to the inked groves.
 float glint=smoothstep(.49,.86,dab+.12*warmth);
 leaf=mix(leaf,inkWash(leaf,.67),.66);
 leaf=mix(leaf*vec3(.65,.79,.83)+vec3(.009,.024,.029),leaf,glint);
 leaf=mix(leaf,leaf*vec3(.51,.7,.74)+vec3(.005,.033,.047),.64*(1.-glint));
 leaf+=(spray-.5)*vec3(.23,.225,.15)*smoothstep(3.,17.,zoom);
 vec3 c=mix(tint*.95,leaf,crown);
 if(crown<.5)c=mix(c,vec3(.207,.355,.318)+.57*(dab-.5),.43);
 c+=vec3(.124,.107,.053)*smoothstep(.51,.86,dab)*crown;
 c*=.68+.37*sun;
 pixel=vec4(haze(c,local.xy,local.z,f.b),1.);
}`;
