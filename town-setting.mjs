// Painted in town model units. The SVG fallback and the two offline GPU
// resolutions use the same shoreline, arch, road and contact silhouettes.
import {TOWN_FRAME} from './town-art.mjs';

export const SETTING_FRAME={x:-432,y:-287,width:864,height:576};
const PASS_FRAME={x:-522,y:-348,width:1044,height:696};
export const settingFrame=kind=>kind==='gate'?PASS_FRAME:SETTING_FRAME;
export const hasSetting=kind=>kind==='port'||kind==='gate';
export const settingKey=layout=>layout.region==='pineGorge'?'gate-pine':layout.inlet?'port-'+layout.inlet:layout.kind;
export const foundationFrame=kind=>kind==='gate'?{x:-315,y:-196,width:630,height:420}:TOWN_FRAME;
const box=({x,y,width,height})=>'x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'"';
const image=(url,rect,attrs='')=>'<image href="'+url+'" '+box(rect)+' preserveAspectRatio="none" pointer-events="none" '+attrs+'/>';
const mask=(id,content)=>'<mask id="'+id+'" maskUnits="userSpaceOnUse" '+box(PASS_FRAME)+'>'+content+'</mask>';
const fade=(id,start,end)=>`<radialGradient id="${id}"><stop offset="${start}" stop-color="white"/><stop offset="${end}" stop-color="white" stop-opacity=".55"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>`;
const blur=(id,r)=>`<filter id="${id}" x="-40%" y="-80%" width="180%" height="260%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${r}"/></filter>`;
const shadow=(id,d,width,opacity)=>`<path d="${d}" fill="none" stroke="#211e13" stroke-linecap="round" stroke-linejoin="round" stroke-width="${width}" opacity="${opacity}" filter="url(#${id})"/>`;

// A narrow worn track with two interrupted wheel marks. Feather the chalk
// and disturb both edges together, letting the actual grass show through.
function track(id,d,width){
 return `<g fill="none" opacity=".84" stroke-linecap="round" filter="url(#${id}-grit)">
  <path d="${d}" stroke="#836442" stroke-width="${width+10}" opacity=".52" filter="url(#${id}-soft)"/>
  <path d="${d}" stroke="#d1af7c" stroke-width="${width}" opacity=".82" filter="url(#${id}-soft)"/>
  <path d="${d}" stroke="#e1c08b" stroke-width="${width*.73}" opacity=".27" filter="url(#${id}-contact)"/>
  ${[-1,1].map(side=>`<path d="${d}" transform="translate(${side*width*.22} 0)" stroke="#765637" stroke-width="1.5" opacity=".32" stroke-dasharray="34 4 8 1 20 3"/>`).join('')}
 </g>`;
}

function pass(id,terrain){
 // Follow the path already painted through the cleft. Keep the ridgelines
 // opaque past the towers, breaking up the transition at the outer foothills.
 const frame=PASS_FRAME;
 return `<g class="town-setting town-pass" pointer-events="none"><defs>
  ${fade(id+'-fade',.52,.76)}
  ${blur(id+'-contact',2)+blur(id+'-soft',8)}
  <filter id="${id}-rim" x="-.1" y="-.1" width="1.2" height="1.2" color-interpolation-filters="sRGB">
   <feTurbulence type="fractalNoise" baseFrequency=".012 .017" numOctaves="4" result="rock"/>
   <feDisplacementMap in="SourceGraphic" in2="rock" xChannelSelector="R" yChannelSelector="G" scale="64"/>
  </filter>
  ${mask(id+'-outer',`<rect x="-501" y="-329" width="1002" height="658" fill="url(#${id}-fade)" filter="url(#${id}-rim)"/>`)}
 </defs>
 <g mask="url(#${id}-outer)">${image(terrain,frame,'class="town-background"')}</g>
 <path d="M-210 -12L-147 -44 -41 -42 7 -72 60 -41 193 11 182 55 81 40 -51 24 -182 -2Z" fill="#201e16" opacity=".5" filter="url(#${id}-soft)"/>
 <path d="M-31 28L-17 -3 33 -2 29 40 3 30Z" fill="#2a2014" opacity=".51" filter="url(#${id}-contact)"/>
 ${['M-194 9 L-154 49 -89 47 -36 43 -12 11','M20 20 L25 41 70 64 136 91 186 65'].map(d=>shadow(id+'-soft',d,31,.7)+shadow(id+'-contact',d,6,.56)).join('')}
 </g>`;
}

// The stone lip turns inward between the two wharves. The rest of the
// basin fades out into the inlet baked into the national relief.
function waterfront(id){
 const bank='M-181 -114 L-148 -91 -119 -75 -42 -25 -70 -12 -130 12 -94 39 -52 71 13 110 66 156';
 const water='M-340 -149 Q-224 -198 -177 -119 L-41 -28 -111 17 -58 55 67 124 Q108 233 -103 245 Q-326 242 -351 81 Q-388 -35 -340 -149Z';
 const hulls='M-254 -57 Q-239 -8 -190 -4 L-171 -11 M-211 39 Q-192 95 -138 114 L-110 109';
 const piers='M-224 -125 L-191 -105 -179 -115 M-137 -72 L-113 -51 M-185 -26 L-130 9 M-187 52 L-115 27 M-116 100 L-66 144 19 110';
 return `<defs>
  <linearGradient id="${id}-depth" x1="0" y1=".8" x2=".8" y2=".25"><stop stop-color="#3b7b7e"/><stop offset=".55" stop-color="#386f70"/><stop offset=".86" stop-color="#54847b"/><stop offset="1" stop-color="#80957c"/></linearGradient>
  <filter id="${id}-current" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".046 .52" numOctaves="3" seed="31"/>
    <feColorMatrix values="0 0 0 0 .83  0 0 0 0 .93  0 0 0 0 .86  0 0 1.45 0 -.7"/>
  </filter>
  ${mask(id+'-basin',`<path d="${water}" fill="white" filter="url(#${id}-edge)"/>`)}
 </defs>
 <g mask="url(#${id}-basin)">
  <rect x="-410" y="-235" width="524" height="511" fill="url(#${id}-depth)"/>
  <path d="${bank}" stroke="#2b453f" stroke-width="44" fill="none" opacity=".76" filter="url(#${id}-soft)"/>
  <rect x="-410" y="-235" width="524" height="511" filter="url(#${id}-current)" opacity=".63"/>
  ${shadow(id+'-soft',piers,26,.55)+shadow(id+'-contact',piers,6,.5)}
  <path d="${piers}" stroke="#1f352d" stroke-width="7" stroke-dasharray="4 9" transform="translate(1 4)" opacity=".55" filter="url(#${id}-contact)" fill="none"/>
  ${shadow(id+'-soft',hulls,17,.76)+shadow(id+'-contact',hulls,6,.72)}
  <g fill="none" stroke="#c5d8bc" stroke-linecap="round" filter="url(#${id}-grit)">
   <path d="${hulls}" stroke-width="1.2" stroke-dasharray="6 3 2 1" transform="translate(-2 3)" opacity=".54"/>
   <path d="${hulls}" stroke-width=".8" stroke-dasharray="12 5 3 8" transform="translate(-6 7)" opacity=".65"/>
   <path d="${piers}" stroke-width="1" stroke-dasharray="5 7" transform="translate(0 3)" opacity=".58"/>
  </g>
 </g>
 ${shadow(id+'-contact',bank,6,.55)}
 ${shadow(id+'-soft','M-181 -141 L-136 -154 -28 -96 23 -59 180 26 249 57',14,.45)}
 ${track(id,'M117 17 C190 55 271 68 332 151 Q392 225 410 232',39)}
 ${track(id,'M55 69 Q109 116 141 173 T215 270',32)}`;
}

// On north/south inlets only, the facing bank curves round the closed
// side of the basin. Fade the river portion of the landscape into the water.
function oppositeBank(inlet,terrain,id){
 if(!inlet)return '';
 const transform=inlet==='north'?'translate(-319 8) rotate(-33) scale(-1 1) translate(-133 -222)':'translate(-327 0) rotate(19) scale(-1 1) translate(-130 -269)';
 return `<defs>
  <linearGradient id="${id}-shore"><stop offset=".083" stop-color="white" stop-opacity="0"/><stop offset=".176" stop-color="white"/></linearGradient>
  <linearGradient id="${id}-ends" x2="0" y2="1"><stop offset=".32" stop-color="white" stop-opacity="0"/><stop offset=".45" stop-color="white"/><stop offset=".8" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="${id}-length"><rect width="768" height="512" fill="url(#${id}-ends)"/></mask>
  <mask id="${id}-strip"><rect width="768" height="512" fill="url(#${id}-shore)" mask="url(#${id}-length)"/></mask>
 </defs><g transform="${transform}">${image(terrain,{x:0,y:0,width:768,height:512},'class="town-background" mask="url(#'+id+'-strip)"')}</g>`;
}

export function townSetting({kind,inlet},terrain,id){
 if(kind==='gate')return pass(id,terrain);
 const frame=SETTING_FRAME;
 const grass='<path d="M-177 -264 Q-257 -180 -112 -120 L-30 -32 -100 23 44 107 56 213 14 287 H438 V-287Z" fill="white"/>';
 return `<g class="town-setting" pointer-events="none"><defs>
  ${fade(id+'-fade',.49,.77)}
  ${blur(id+'-contact',2.1)+blur(id+'-soft',7)+blur(id+'-edge',14)}
  <filter id="${id}-grit" x="-55%" y="-20%" width="210%" height="140%" color-interpolation-filters="sRGB">
   <feTurbulence type="fractalNoise" baseFrequency=".13" numOctaves="3" seed="27" result="rough"/>
   <feDisplacementMap in="SourceGraphic" in2="rough" scale="8" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  ${mask(id+'-outer',`<rect ${box(frame)} fill="url(#${id}-fade)"/>`)}
  ${mask(id+'-land',`<g filter="url(#${id}-edge)">${grass}</g>`)}
 </defs>
 <g mask="url(#${id}-outer)">
  <g mask="url(#${id}-land)">${image(terrain,frame,'class="town-background"')}</g>
  ${waterfront(id)+oppositeBank(inlet,terrain,id)}
 </g></g>`;
}

export function townStructure(kind,url,id,damaged){
 const attrs=`class="town-foundation ${damaged?'town-damaged':''}" data-town-space="${kind}"`;
 if(kind==='port'){
  // Fade only the two open road ends, never the fences, boats or masonry.
  return `<defs>${blur(id+'-feather',6)}${mask(id+'-quay',`<path d="M-280 -200H280V85L230 81 211 69 171 79 171 112 123 131 115 111 88 120 75 167H-280Z" fill="white" filter="url(#${id}-feather)"/>`)}</defs>`+
   image(url,TOWN_FRAME,attrs+' mask="url(#'+id+'-quay)"');
 }
 if(kind==='gate'){
  // The arch stays above the notch. Soften just the outcrops beneath the
  // parapets so their broken rock strata merge into the underlying ridges.
  const edge='M-229 -161H228L225 4 208 56 175 86 133 111 99 81 57 59 29 61 0 48 -45 51 -78 71 -114 58 -152 72 -190 41 -215 12Z';
  return `<defs>${blur(id+'-slope',11)}${mask(id+'-crags',`<path fill="white" d="${edge}" filter="url(#${id}-slope)"/>`)}</defs>`+
   '<g style="filter:brightness(.91) saturate(.8)">'+image(url,{x:-222,y:-153,width:444,height:296},attrs+' mask="url(#'+id+'-crags)"')+'</g>';
 }
 return image(url,TOWN_FRAME,attrs);
}
