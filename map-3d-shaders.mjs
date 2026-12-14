const header=`#version 300 es
precision highp float;
`;
const camera=`
uniform vec4 camera;
vec2 project(vec2 p){return p*camera.xy+camera.zw;}
`;
export const terrainVertex=header+camera+`
layout(location=0) in vec2 position;
uniform vec3 tile;
uniform vec4 region;
uniform sampler2D relief;
uniform float rise;
out vec2 uv;
out float light;
float height(vec2 pos){return textureLod(relief,(pos*.5+.5)/513.,0.).r;}
void main(){
 vec2 p=tile.xy+position*tile.z;
 float z=height(p);
 float dx=height(p+vec2(2,0))-height(p-vec2(2,0));
 float dy=height(p+vec2(0,2))-height(p-vec2(0,2));
 light=clamp(1.+dx*.57-dy*.39+z*.04,.73,1.24);
 gl_Position=vec4(project(p-vec2(0,z*rise)),-z*.6,1.);
 uv=region.xy+region.zw*position;
}`;
export const terrainFragment=header+`
in vec2 uv;
in float light;
uniform sampler2D ground;
uniform float opacity;
out vec4 pixel;
void main(){
 vec4 tile=texture(ground,uv);
 pixel=vec4(tile.rgb*light,tile.a)*opacity;
}`;

const sun=`
vec3 sunSpace(vec3 p){
 return vec3((p.xy+vec2(.68,-.28)*p.z)/vec2(360.,260.),.75-p.z/148.);
}`;
export const castVertex=header+sun+`
layout(location=0) in vec3 position;
void main(){gl_Position=vec4(sunSpace(position),1.);}`;
export const castFragment=header+'void main(){}';
export const townVertex=header+camera+sun+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 pigment;
uniform vec3 site;
uniform mat2 toLocal;
uniform bool floorOnly;
out vec3 point;
out vec3 shadow;
out vec3 base;
flat out int material;
void main(){
 vec3 p=position;
 if(floorOnly)p=vec3((gl_VertexID%2==0?-355.:355.),(gl_VertexID<2?-255.:255.),-.05);
 gl_Position=vec4(project(site.xy+site.z*vec2(p.x,p.y-p.z*.76)),-(p.y+p.z*.8)/800.,1.);
 point=vec3(toLocal*p.xy,p.z);
 shadow=sunSpace(p)*.5+.5;
 base=pigment.rgb;
 material=int(pigment.w+.5);
}`;
export const townFragment=header+`
precision highp sampler2DShadow;
uniform sampler2DShadow sunDepth;
uniform bool floorOnly;
uniform bool detailed;
uniform bool shadows;
uniform float opacity;
in vec3 point;
in vec3 shadow;
in vec3 base;
flat in int material;
out vec4 pixel;
float noise2(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float sunLight(){
 if(!shadows)return 1.;
 vec3 t=shadow;
 t.z-=.0022;
 // A wider contact filter on the terrain softens the transition from
 // projected shadows to the painted ground without washing out joinery.
 vec2 d=vec2(floorOnly?.0018:.00085);
 vec2 e=vec2(d.x,-d.y);
 return .2*(texture(sunDepth,t)+texture(sunDepth,t+vec3(d,0))+texture(sunDepth,t-vec3(d,0))
  +texture(sunDepth,t+vec3(e,0))+texture(sunDepth,t-vec3(e,0)));
}
void main(){
 float light=sunLight();
 if(floorOnly){
  float a=opacity*.34*(1.-light);
  pixel=vec4(vec3(.067,.051,.028)*a,a);return;
 }
 vec3 rgb=base;
 if(detailed){
  vec3 n=abs(normalize(cross(dFdx(point),dFdy(point))));
  vec2 uv=n.z>max(n.x,n.y)?point.xy:vec2(n.x>n.y?point.y:point.x,point.z);
  // Fade detail below its pixel footprint. A hard noise sample or a
  // single subpixel tile flashing on and off looks like gravel at map zoom.
  vec2 span=fwidth(uv);
  float footprint=max(span.x,span.y);
  float tex=mix(noise2(floor(uv*2.8)),.5,smoothstep(.12,.48,footprint));
  float grain=mix(noise2(floor(uv*.65)),.5,smoothstep(.5,1.8,footprint));
  float k=.91+tex*.12+grain*.065;
  if(material==1||material==5){
   vec2 brick=uv/(material==1?vec2(5.6,2.7):vec2(6.,4.));
   brick.x+=mod(floor(brick.y),2.)*.5;
   vec2 edge=abs(fract(brick)-.5);
   float joint=smoothstep(.38,.5,max(edge.x,edge.y));
   float stone=.96+.10*noise2(floor(brick))-.145*joint;
   k*=mix(stone,.98,smoothstep(.6,2.4,footprint));
  }else if(material==2){
   float u=n.x>n.y?point.y:point.x;
   float rib=fract(u*.65);
   float tile=.84+.26*smoothstep(.1,.6,rib)-.17*smoothstep(.75,.95,rib)+.09*step(.86,fract(point.z*.87));
   k*=mix(tile,.99,smoothstep(.18,.93,fwidth(u)));
  }else if(material==3){
   k*=mix(.97+.065*sin(uv.y*5.+grain)-.12*step(.91,fract(uv.y*.45)),.96,smoothstep(.2,1.1,span.y));
  }else if(material==4){
   k*=.73+.32*tex+.22*grain;
  }else if(material==6){
   k*=mix(.9+.14*step(.2,fract(uv.x*.72))-.17*step(.89,fract(uv.y*.32)),.99,smoothstep(.25,1.4,footprint));
  }else if(material==7){
   k*=.81+.21*noise2(floor(uv/vec2(2.,4.)))+.16*grain;
  }
  // Keep the foot of a wall darker than its sunlit parapet, including
  // when the camera is too far away to resolve the individual courses.
  float contact=(1.-smoothstep(0.,13.,point.z))*(1.-n.z);
  rgb*=k*(1.-contact*.22);
 }
 rgb*=mix(vec3(.63,.67,.73),vec3(1.01,1.,.98),light);
 pixel=vec4(rgb*opacity,opacity);
}`;
