import {inkPalette} from './ink-palette.mjs';

export const header=`#version 300 es
precision highp float;
`;
// Texture coordinates here are fixed to the world or the local building.
// Moving the camera should not move brush marks across a roof or tile seam.
export const brush=inkPalette+`
float noise2(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float bleed(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(noise2(i),noise2(i+vec2(1,0)),f.x),
            mix(noise2(i+vec2(0,1)),noise2(i+1.),f.x),f.y);
}
`;
export const camera=`
uniform vec4 camera;
vec2 project(vec2 p){return p*camera.xy+camera.zw;}
`;
export const terrainVertex=header+camera+brush+`
layout(location=0) in vec2 position;
uniform vec3 tile;
uniform vec4 region;
uniform sampler2D relief;
uniform float rise;
out vec2 uv;
out float light;
out vec3 landscape;
out float mist;
float height(vec2 pos){return textureLod(relief,(pos*.5+.5)/513.,0.).r;}
void main(){
 vec2 p=tile.xy+position*tile.z;
 float z=height(p);
 landscape=vec3(p,z);
 mist=bleed(p*vec2(.021,.065)+z*1.5);
 float dx=height(p+vec2(2,0))-height(p-vec2(2,0));
 float dy=height(p+vec2(0,2))-height(p-vec2(0,2));
 light=clamp(1.+dx*.57-dy*.39+z*.04,.73,1.24);
 gl_Position=vec4(project(p-vec2(0,z*rise)),-z*.6,1.);
 uv=region.xy+region.zw*position;
}`;
export const terrainFragment=header+brush+`
in vec2 uv;
in float light;
in vec3 landscape;
in float mist;
uniform sampler2D ground;
uniform sampler2D relief;
uniform sampler2D painting;
uniform bool painted;
uniform bool registerPlate;
uniform float detail;
uniform float opacity;
out vec4 pixel;
// One registered image owns the shoreline, tree lines and mountain silhouettes.
// The relief pyramid contributes small differences in value, never a second
// bank. The one-texel neighbours stay inside the streamed tile's gutter.
vec3 panorama(){
 vec2 p=landscape.xy;
 vec4 field=texture(relief,(p*.5+.5)/513.);
 vec2 at=p/1024.;
 if(registerPlate)at+=(field.gb*255.-128.)/(4.*1024.);
 vec2 texel=1./vec2(textureSize(painting,0));
 float span=max(fwidth(p.x),fwidth(p.y));
 float near=1.-smoothstep(.065,.32,span);
 float close=1.-smoothstep(.024,.1,span);
 // Break up a magnified texel along the brush direction, not in screen space.
 float dry=.5,fibre=.5;
 if(near>0.){
  dry=bleed(p*vec2(2.4,5.1)+mist);
  fibre=bleed(p*vec2(.73,2.4)+dry*.35);
  at+=texel*vec2(dry-.5,fibre-.5)*near*(.44+.51*close);
 }
 vec3 c=texture(painting,at).rgb;
 vec2 d=texel*mix(.56,1.15,near),e=vec2(d.x,-d.y);
 vec3 average=.25*(texture(painting,at+d).rgb+texture(painting,at-d).rgb+
                   texture(painting,at+e).rgb+texture(painting,at-e).rgb);
 // Average fine strokes at national scale. Pick up dry edges as they resolve.
 float value=inkValue(c);
 float water=smoothstep(.018,.138,c.b-c.r)*smoothstep(.025,.105,c.g-c.r);
 float ink=clamp(value-inkValue(average),-.15,.12);
 c=mix(c,average,.55*smoothstep(.5,1.1,span));
 c+=ink*(.09+.38*near);
 if(detail>0.){
  vec2 stepUV=1./vec2(textureSize(ground,0));
  vec3 local=texture(ground,uv).rgb;
  vec3 surround=.25*(texture(ground,uv+stepUV).rgb+texture(ground,uv-stepUV).rgb+
   texture(ground,uv+vec2(stepUV.x,-stepUV.y)).rgb+texture(ground,uv-vec2(stepUV.x,-stepUV.y)).rgb);
  float tooth=clamp(inkValue(local-surround),-.058,.058);
  float channel=smoothstep(.105,.20,local.b-local.r);
  float inlet=field.a*channel*smoothstep(0.,.21,detail);
  // The georeferenced plate predates the small mooring basins. Continue
  // its mineral blue only into the water cut out by the real harbour tile.
  c=mix(c,vec3(.29,.55,.55)+.52*(inkValue(local)-.42),inlet*(1.-water));
  water=max(water,inlet);
  // Large painted tree masses recede into local fields at city scale.
  // Suppress unrelated relief edges wherever the two water masks differ.
  float land=(1.-water)*(1.-channel);
  c=mix(c,inkWash(local,.62),.33*close*land);
  c+=tooth*detail*land*.84;
 }
 // Mineral greens in the half tones, warm dry paper in the high lights.
 float pale=smoothstep(.48,.91,value);
 c+=(c-.56)*.045+mix(vec3(-.012,.003,.013),vec3(.032,.015,.022),pale);
 c+=near*(.052*(dry-.5)+.04*(fibre-.5))*(1.-water*.6);
 // Short, broken horizontal reflections follow the inked water itself.
 c+=water*vec3(-.021,.009,.019);
 if(near*water>0.){
  float glint=bleed(p*vec2(.43,4.7)+fibre*.7);
  c+=water*vec3(.13,.11,.08)*near*smoothstep(.67,.92,glint);
 }
 return mix(c*mix(1.,light,.28),vec3(.96,.93,.82),mist*(.054+.11*near));
}
void main(){
 if(painted){
  pixel=vec4(panorama(),1.)*opacity;
  return;
 }
 vec4 tile=texture(ground,uv);
 // Preserve the tile's premultiplied coverage on transparent coastlines.
 vec3 c=tile.rgb/max(.001,tile.a);
 float v=inkValue(c);
 float water=smoothstep(.01,.14,c.b-c.r);
 float ridge=smoothstep(.08,.62,landscape.z);
 float wood=smoothstep(.005,.09,c.g-c.r)*(1.-water);
 vec3 paint=inkWash(c*light,.51);
 paint=mix(paint,vec3(.19,.29,.26)+.57*v,.52*wood);
 paint=mix(paint,vec3(.07,.256,.274)+.65*v,.85*water);
 vec2 p=landscape.xy;
 float stroke=bleed(p*vec2(.23,.64)+mist*1.7);
 // Broken contours pick up changes of value in the actual relief, without
 // tracing artificial lines around the raster tiles.
 float edge=smoothstep(.036,.19,fwidth(v));
 float shade=(.12+.15*ridge)*edge*(.62+stroke);
 paint-=vec3(.038,.008,-.022)*ridge;
 paint+=vec3(.06,.047,.021)*(1.-water);
 paint+=.055*(stroke-.5)-shade;
 float veil=.075+.19*mist+.12*ridge*mist;
 paint=mix(paint,vec3(.967,.94,.816),veil);
 pixel=vec4(paint,1.)*(tile.a*opacity);
}`;

// The mask is built only from the current public projection. Sample the
// completed union, so neighbouring fields of view have no internal borders.
export const washVertex=header+camera+`
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID%2,gl_VertexID/2);
 gl_Position=vec4(project(uv*1024.),0.,1.);
}`;
export const washFragment=header+brush+`
in vec2 uv;
uniform sampler2D maskMap;
uniform bool fog;
uniform float opacity;
out vec4 pixel;
void main(){
 vec2 p=uv*1024.;
 float wind=bleed(p*vec2(.031,.076));
 float wisp=bleed(p*vec2(.083,.32)+wind);
 vec2 offset=vec2(wisp-.5,wind-.5)*(fog?7.:3.);
 vec2 at=uv+offset/1024.;
 if(fog){
  float cover=mix(textureLod(maskMap,at,3.8).a,textureLod(maskMap,at,5.).a,.5);
  float a=opacity*cover*(.9+.13*wind+.07*wisp);
  pixel=vec4(vec3(.092,.17,.19)*a,a);
 }else{
  vec4 tint=textureLod(maskMap,at,3.2);
  // Keep the dry-land cutout accurate at river mouths.
  pixel=tint*(opacity*textureLod(maskMap,uv,0.).a);
 }
}`;

const sun=`
vec3 sunSpace(vec3 p){
 return vec3((p.xy+vec2(.68,-.28)*p.z)/vec2(360.,260.),.75-p.z/148.);
}
vec3 viewSpace(vec3 p){
 return vec3(p.x,p.y-p.z*.76,-(p.y+p.z*.8)/800.);
}
vec3 inkSpace(vec3 p){
 return viewSpace(p)/vec3(360.,260.,1.);
}`;
export const castVertex=header+sun+`
layout(location=0) in vec3 position;
uniform bool fromCamera;
void main(){gl_Position=vec4(fromCamera?inkSpace(position):sunSpace(position),1.);}`;
export const castFragment=header+'void main(){}';
export const townVertex=header+camera+sun+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 pigment;
uniform vec3 site;
uniform mat2 toLocal;
uniform mat2 bearing;
uniform float rise;
uniform bool floorOnly;
out vec3 point;
out vec3 shadow;
out vec3 outline;
out vec3 base;
out float inward;
flat out int material;
void main(){
 vec3 p=vec3(bearing*position.xy,position.z);
 if(floorOnly)p=vec3((gl_VertexID%2==0?-355.:355.),(gl_VertexID<2?-255.:255.),-.05);
 vec3 view=viewSpace(vec3(p.xy,p.z*rise));
 gl_Position=vec4(project(site.xy+site.z*view.xy),view.z,1.);
 point=vec3(toLocal*p.xy,p.z);
 shadow=sunSpace(p)*.5+.5;
 outline=inkSpace(p)*.5+.5;
 base=pigment.rgb;
 material=int(abs(pigment.w)+.5);
 inward=pigment.w<0.?1.:0.;
}`;
export const townFragment=header+brush+`
precision highp sampler2DShadow;
uniform sampler2DShadow sunDepth;
uniform sampler2DShadow viewDepth;
uniform float lineWidth;
uniform float harbour;
uniform bool floorOnly;
uniform bool detailed;
uniform bool shadows;
uniform bool winter;
uniform float opacity;
in vec3 point;
in vec3 shadow;
in vec3 outline;
in vec3 base;
in float inward;
flat in int material;
out vec4 pixel;
float sunLight(){
 if(!shadows)return 1.;
 vec3 t=shadow;
 t.z-=.0022;
 // A wider contact filter on the terrain softens the transition from
 // projected shadows to the painted ground without washing out joinery.
 vec2 d=vec2(floorOnly?.0032:.0013);
 vec2 e=vec2(d.x,-d.y);
 return .2*(texture(sunDepth,t)+texture(sunDepth,t+vec3(d,0))+texture(sunDepth,t-vec3(d,0))
  +texture(sunDepth,t+vec3(e,0))+texture(sunDepth,t-vec3(e,0)));
}
// Compare neighbouring visible surfaces instead of drawing triangle edges.
// Small depth changes within a sloping roof stay below the ink threshold.
float contour(){
 vec3 p=outline+vec3(0.,0.,.0027);
 vec2 d=lineWidth/vec2(720.,520.);
 vec2 e=vec2(d.x,-d.y);
 return min(1.,.58*(texture(viewDepth,p+vec3(d,0))+texture(viewDepth,p-vec3(d,0))
                  +texture(viewDepth,p+vec3(e,0))+texture(viewDepth,p-vec3(e,0))));
}
void main(){
 float light=sunLight();
 if(floorOnly){
  if(!shadows){
   if(harbour!=0.){
    // The two hulls and their landing stages follow the mirrored quay.
    // Pin the keel to the water even outside the focus shadow map.
    vec2 p=point.xy*vec2(harbour,1.);
    vec2 a=p-vec2(-218.,-38.),b=p-vec2(-159.,79.);
    mat2 along=mat2(.82,-.57,.57,.82);
    vec2 u=(along*a)/vec2(86.,29.),v=(along*b)/vec2(83.,29.);
    float keel=1.-smoothstep(.11,1.,min(dot(u,u),dot(v,v)));
    vec2 dock=(p-vec2(-48.,2.))/vec2(224.,172.);
    float pier=1.-smoothstep(.04,1.,dot(dock,dock));
    float alpha=opacity*(.47*keel+.38*pier);
    pixel=vec4(vec3(.049,.156,.152)*alpha,alpha);return;
   }
   vec2 offset=(point.xy-vec2(14.,-9.))/vec2(279.,199.);
   float a=opacity*.48*(1.-smoothstep(.27,1.,dot(offset,offset)));
   pixel=vec4(vec3(.072,.103,.081)*a,a);return;
  }
  vec3 p=outline-vec3(0.,0.,.003);
  // Let the wall foot bleed just beyond the model, even on the unlit side.
  vec2 d=vec2(.0027,.0037);
  float contact=1.-.25*(texture(viewDepth,p+vec3(d,0))+texture(viewDepth,p-vec3(d,0))
                      +texture(viewDepth,p+vec3(d.x,-d.y,0))+texture(viewDepth,p-vec3(d.x,-d.y,0)));
  float a=opacity*(.32*(1.-light)+.48*contact);
  pixel=vec4(vec3(.086,.14,.135)*a,a);return;
 }
 vec3 rgb=base;
 float coverage=opacity;
 // Thin earth washes sit between the road layer and the plaster walls.
 // Let the grass and paths underneath show through, especially at the rim.
 bool soil=material>=11;
 if(soil){
  float grain=bleed(point.xy*vec2(.093,.157));
  float rim=material==12?.26:.44;
  coverage*=smoothstep(0.,rim,inward*(.66+.72*grain))*(.36+.34*grain);
 }
 if(detailed){
  vec3 n=abs(normalize(cross(dFdx(point),dFdy(point))));
  vec2 uv=n.z>max(n.x,n.y)?point.xy:vec2(n.x>n.y?point.y:point.x,point.z);
  // Fade detail below its pixel footprint. A hard noise sample or a
  // single subpixel tile flashing on and off looks like gravel at map zoom.
  vec2 span=fwidth(uv);
  float footprint=max(span.x,span.y);
  float tex=mix(noise2(floor(uv*2.8)),.5,smoothstep(.12,.48,footprint));
  float grain=mix(noise2(floor(uv*.65)),.5,smoothstep(.5,1.8,footprint));
  float pool=bleed(uv*vec2(.08,.18));
  float k=.835+tex*.09+grain*.07+pool*.16;
  if(soil){
   k+=.16*(bleed(uv*vec2(.17,.42))-.5);
   // The compacted lane and the broad earth yard share an apron.
   // Resolve just the fine, staggered paving at the closest zoom.
   vec2 course=uv/vec2(8.,4.);
   course.x+=mod(floor(course.y),2.)*.5;
   vec2 seam=abs(fract(course)-.5);
   float joint=smoothstep(.36,.5,max(seam.x,seam.y));
   float stones=.18*(noise2(floor(course))-.5)-.135*joint;
   k+=stones*(material==12?1.:.61)*(1.-smoothstep(.65,2.45,footprint));
   if(material==12)coverage=min(1.,coverage*1.43);
  }else if(material==1||material==5){
   vec2 brick=uv/(material==1?vec2(5.6,2.7):vec2(6.,4.));
   brick.x+=mod(floor(brick.y),2.)*.5;
   vec2 edge=abs(fract(brick)-.5);
   float joint=smoothstep(.38,.5,max(edge.x,edge.y));
   float stone=.965+.09*noise2(floor(brick))-.104*joint;
   k*=mix(stone,.98,smoothstep(.6,2.4,footprint));
  }else if(material==2){
   float u=n.x>n.y?point.y:point.x;
   float rib=fract(u*.65);
   float tile=.84+.26*smoothstep(.1,.6,rib)-.17*smoothstep(.75,.95,rib)+.09*step(.86,fract(point.z*.87));
   k*=mix(tile,.99,smoothstep(.18,.93,fwidth(u)));
   rgb*=vec3(.92,.94,1.02);
   // Broken horizontal washes across the rows of tiles.
   k+=.27*(bleed(vec2(u*.14,point.z*1.12))-.5);
   // Lighter washed ridges and dark seams between courses of pan tiles.
   float course=fract(point.z*.48);
   k+=(.12*smoothstep(.62,.9,course)-.16*(1.-smoothstep(.0,.22,course)))*(1.-smoothstep(.42,1.6,fwidth(point.z)));
   if(winter)rgb=mix(rgb,vec3(.91,.91,.84),smoothstep(.22,.85,pool)*n.z*.74);
  }else if(material==3){
   k*=mix(.97+.065*sin(uv.y*5.+grain)-.12*step(.91,fract(uv.y*.45)),.96,smoothstep(.2,1.1,span.y));
  }else if(material==4){
   k*=.73+.32*tex+.22*grain;
  }else if(material==6){
   k*=mix(.9+.14*step(.2,fract(uv.x*.72))-.17*step(.89,fract(uv.y*.32)),.99,smoothstep(.25,1.4,footprint));
  }else if(material==7){
   k*=.81+.21*noise2(floor(uv/vec2(2.,4.)))+.16*grain;
  }else if(material==10){
   vec2 crown=point.xy+vec2(.17,-.8)*point.z;
   float leaves=bleed(crown*vec2(.62,1.24));
   float clump=bleed(crown*vec2(.21,.37)+leaves*.47);
   float dab=smoothstep(.52,.68,clump*.58+leaves*.42);
   rgb*=vec3(.84,.91,1.12);
   k*=mix(.69+.44*clump+.24*dab,1.,smoothstep(.65,2.4,footprint));
   rgb+=vec3(.056,.054,.023)*dab*(1.-smoothstep(.5,1.6,footprint));
  }
  // Keep the foot of a wall darker than its sunlit parapet, including
  // when the camera is too far away to resolve the individual courses.
  float contact=(1.-smoothstep(0.,13.,point.z))*(1.-n.z);
  rgb*=k*(1.-contact*.28);
 }
 // A modest change in value over each roof is more legible from a
 // distance than a row of subpixel tiles. Ground floor timber stays dark.
 if(!detailed){
  float height=smoothstep(1.,32.,point.z);
  float pooled=bleed(point.xy*vec2(.055,.105));
  rgb*=mix(.84,1.08,height)+.18*(pooled-.5);
  if(material==2)rgb*=vec3(.68,.872,.966);
  if(material==1)rgb+=vec3(.187,.152,.083)*height;
  if(winter&&material==2)rgb=mix(rgb,vec3(.87,.86,.79),height*pooled*.68);
 }
 rgb=inkWash(rgb,.84);
 // Keep tiles and limewashed faces distinct at map scale. Interior
 // thresholds and timber recede into cooler shadow below the eaves.
 if(material==2){
  float lip=smoothstep(.1,.86,bleed(point.xy*vec2(.028,.074)+.07*point.z));
  rgb=rgb*vec3(.755,.893,.916)+vec3(.061,.096,.091)*lip;
  rgb+=vec3(.074,.063,.039)*smoothstep(48.,81.,point.z);
 }
 if(material==3||material==6)rgb=rgb*vec3(1.16,.916,.862)+vec3(.02,.009,.003);
 if(material==1)rgb=mix(rgb*vec3(.68,.767,.81),rgb*1.092+vec3(.037,.025,.012),smoothstep(0.,26.,point.z));

 if(material==1)rgb+=vec3(.055,.033,.008)*smoothstep(4.,24.,point.z);
 rgb=mix(rgb*vec3(.59,.69,.74)+vec3(.03,.043,.048),rgb,light);
 if(shadows&&!soil){
  float ink=contour()*(.53+.25*noise2(floor(point.xy*1.5)));
  rgb=mix(rgb,vec3(.054,.074,.071),ink);
 }
 rgb=mix(rgb,vec3(.965,.921,.795),.034+.108*smoothstep(10.,190.,-point.y));
 pixel=vec4(rgb*coverage,coverage);
}`;
