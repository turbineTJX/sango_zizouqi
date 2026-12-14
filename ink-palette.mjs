// Inputs and outputs are display-space pigments. Three applies its light,
// hit flash and output transform first. The map already samples sRGB tiles.
export const inkPalette = `
float inkValue(vec3 c){return dot(c,vec3(.26,.63,.11));}
vec3 inkWash(vec3 c,float chroma){
 float v=inkValue(c);
 vec3 soot=vec3(.064,.105,.111);
 vec3 paper=vec3(1.,.963,.851);
 vec3 tone=mix(soot,paper,smoothstep(-.035,1.06,v));
 // A cool half-tone keeps the mineral blues distinct from raw umber.
 tone+=vec3(-.024,.018,.021)*(1.-abs(2.*v-1.));
 return clamp(tone+(c-v)*chroma,0.,1.);
}
`;

// Installed on lit surfaces only. Leave transparent contact patches, effects
// and all health/identity overlays out of the pigment pass.
function shadeModel(shader){
 shader.fragmentShader=inkPalette+shader.fragmentShader.replace(
  '#include <colorspace_fragment>',`#include <colorspace_fragment>
  vec3 pigment=inkWash(gl_FragColor.rgb,.78);
  float contour=1.-smoothstep(.08,.46,abs(normal.z));
  gl_FragColor.rgb=mix(pigment,vec3(.051,.075,.076),.52*contour);
 `);
}

export function applyInkMaterial(material){
 if(!material.isMeshStandardMaterial && !material.isMeshPhongMaterial && !material.isMeshLambertMaterial)return;
 if(material.isMeshStandardMaterial){
  material.roughness=Math.max(.88,material.roughness);
  material.metalness=Math.min(.035,material.metalness);
 }
 material.onBeforeCompile=shadeModel;
}
