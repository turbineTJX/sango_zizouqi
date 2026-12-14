// Bake a shaded relief from the same projected rivers, coastline and ranges as
// the game. The scalar fields only exist in the offline compiler. One pass
// builds the landforms for all four seasons so snow never moves the ridges.
import sharp from 'sharp';
import {LAND_PATH,LAND_POLYGON,RIVERS,LAKES,MOUNTAINS,nearestWaterPoint} from '../national-geography.mjs';
import {CITY_DESIGNS} from '../data/design/cities.mjs';
import {ATLAS_PORT_WATERS} from '../data/design/atlas-cities.mjs';
import {townLayout} from '../town-layout.mjs';

const sat=v=>Math.min(1,Math.max(0,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const ramp=(a,b,v)=>ease(sat((v-a)/(b-a)));
const table=new Float32Array(65536);
let seed=841827;
for(let i=0;i<table.length;i++){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 table[i]=seed/2147483648-1;
}
function noise(x,y){
 const a=Math.floor(x),b=Math.floor(y),u=ease(x-a),v=ease(y-b),p=(a+257*b)&65535;
 return mix(mix(table[p],table[p+1&65535],u),mix(table[p+257&65535],table[p+258&65535],u),v);
}
// Signed distance in world units. Limit the calculation to the neighbourhood
// of each segment. Keep confluences seamless by taking the union before shading.
function distances(n,lines,radius){
 const field=new Float32Array(n*n).fill(radius),scale=n/1024;
 for(const {points,width=0} of lines)for(let k=1;k<points.length;k++){
  const [x,y]=points[k-1],[u,v]=points[k],dx=u-x,dy=v-y,d2=dx*dx+dy*dy||1,margin=radius+width;
  const left=Math.max(0,Math.floor((Math.min(x,u)-margin)*scale)),right=Math.min(n,(Math.max(x,u)+margin)*scale);
  const top=Math.max(0,Math.floor((Math.min(y,v)-margin)*scale)),bottom=Math.min(n,(Math.max(y,v)+margin)*scale);
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
   const a=(i+.5)/scale-x,b=(j+.5)/scale-y,t=sat((a*dx+b*dy)/d2);
   const d=Math.sqrt((a-t*dx)**2+(b-t*dy)**2)-width/2;
   const p=j*n+i;if(d<field[p])field[p]=d;
  }
 }
 return field;
}
const forestColors={
 summer:[[161,166,101],[53,91,61],[173,165,137],[202,174,118]],
 spring:[[175,182,112],[72,110,66],[175,168,138],[204,180,126]],
 autumn:[[195,152,81],[126,83,41],[179,158,123],[209,172,116]],
 winter:[[181,183,157],[70,94,86],[172,176,162],[198,186,155]]
};

// Cut the mooring basin into the rendered bank, in the same local coordinates
// as the hulls. Only the shoreline shader sees these distances. Navigation,
// sight, and water crossings continue to use the authored river network.
export function portBasins(){
 return CITY_DESIGNS.filter(c=>c.kind==='port').flatMap(c=>{
  const {mapScale:s,flip}=townLayout(c),water=nearestWaterPoint(c,ATLAS_PORT_WATERS[c.id]);
  const at=(x,y)=>[c.x+x*s*(flip?-1:1),c.y+y*s];
  const upper=at(-218,-52),lower=at(-145,85);
  const mouth=water.y<c.y?upper:lower;
  return [
   {points:[upper,at(-192,12),lower,at(-64,119)],width:174*s},
   {points:[mouth,[water.x,water.y]],width:Math.max(1.6,146*s)}
  ];
 });
}

export function passLandforms(){
 return CITY_DESIGNS.filter(c=>c.kind==='gate').map(c=>{
  const {mapScale,flip}=townLayout(c);
  return {x:c.x,y:c.y,scale:mapScale,sign:flip?-1:1};
 });
}

// Raise a pair of broken ridges extending beyond the detailed gorge. Work
// locally, before hill shading, so the slope and its shadow cross tile edges.
function raisePasses(n,shore,heights,groves,peaks,towns){
 const resolution=n/1024;
 for(const {x,y,scale,sign} of passLandforms()){
  const radius=scale*850;
  const left=Math.max(0,Math.floor((x-radius)*resolution)),right=Math.min(n,(x+radius)*resolution);
  const top=Math.max(0,Math.floor((y-radius)*resolution)),bottom=Math.min(n,(y+radius)*resolution);
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
   const p=j*n+i;
   if(shore[p]<=0)continue;
   const wx=(i+.5)/resolution,wy=(j+.5)/resolution;
   const u=(wx-x)/scale*sign,v=(wy-y)/scale;
   const bend=noise(wx*.105,wy*.105),crack=noise(wx*.31,wy*.27);
   const side=Math.abs(u+Math.sin(v*.014)*24+bend*54+crack*17);
   const rim=Math.hypot(u*.96,v*1.19)+bend*78+crack*32;
   const blend=ramp(784,325,rim)*ramp(0,2.8,shore[p])*ramp(-7,-1,towns[p]);
   if(!blend)continue;
   const ridge=ramp(32,178,side)*ramp(780,353,side);
   const teeth=1-.38*Math.abs(bend)-.21*Math.abs(crack)-.08*Math.abs(noise(wx*.71,wy*.64));
   heights[p]+=scale*174*blend*ridge*teeth;
   peaks[p]=Math.max(peaks[p],171*blend*ridge*teeth);
   groves[p]=Math.max(groves[p],blend*ridge*(105+128*(1-teeth)));
   towns[p]=Math.max(towns[p],38*blend);
  }
 }
}

export async function reliefPainter(n=4096){
 const scale=n/1024,count=n*n;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+n+'" height="'+n+'" viewBox="0 0 1024 1024"><path fill="white" d="'+LAND_PATH+'"/>'+LAKES.map(l=>'<path fill="black" d="'+l.d+'"/>').join('')+'</svg>';
 const mask=await sharp(Buffer.from(svg)).flatten().greyscale().raw().toBuffer();
 const shore=distances(n,[{points:[...LAND_POLYGON,LAND_POLYGON[0]]},...LAKES.map(l=>({points:[...l.points,l.points[0]]}))],38);
 const rivers=distances(n,RIVERS,12);
 const basins=distances(n,portBasins(),12);
 const ranges=distances(n,MOUNTAINS,62);
 const towns=distances(n,CITY_DESIGNS.filter(c=>c.kind!=='gate').map(c=>({points:[[c.x,c.y],[c.x,c.y]],width:c.kind==='city'?16:6})),40);
 const heights=new Float32Array(count),groves=new Uint8Array(count),dryness=new Uint8Array(count),peaks=new Uint8Array(count);
 const at=(x,y)=>Math.min(n-1,Math.max(0,Math.floor(y*scale)))*n+Math.min(n-1,Math.max(0,Math.floor(x*scale)));
 for(let j=0,p=0;j<n;j++)for(let i=0;i<n;i++,p++){
  const x=(i+.5)/scale,y=(j+.5)/scale;
  const low=noise(x*.025,y*.025),mid=noise(x*.104,y*.104),high=noise(x*.39,y*.39),speck=noise(x*1.31,y*1.31);
  const bank=mid*.53+high*.35+speck*.17;
  const coast=(mask[p]>127?1:-1)*shore[p]+bank*2.6;
  // Bend the banks together and break up the margin with narrow sandbars.
  const offset=rivers[at(x+mid*.86+low*1.2,y+noise(y*.07,x*.07)*1.15+high*.32)];
  const river=offset+bank*.74+low*.44+Math.max(0,noise(x*.16,y*.21))*.54;
  const d=shore[p]=Math.min(coast,river,basins[p]+bank*.21);
  if(d<0)continue;
  const west=ramp(535,224,x+low*47)*ramp(120,410,y);
  const arid=ramp(400,54,y+low*60+mid*20)+ramp(630,225,x+low*45)*.52;
  const warpX=x+low*13+mid*3.8+high*.75,warpY=y+noise(y*.031,x*.031)*11+noise(y*.12,x*.12)*3;
  const range=ranges[at(warpX,warpY)],rise=ramp(48,-10,range),spine=ramp(18,-9,range);
  const hills=ramp(.05,.89,noise(warpX*.009+40,warpY*.01)+west*.55+ramp(560,700,y)*.12);
  const extent=sat(rise*.74+spine*.47+hills*.35+west*.82);
  const relief=extent*ramp(.1,10,d)*(.25+.75*ramp(0,11,towns[p]));
  const a=warpX*.033,b=warpY*.033;
  const crest=1-Math.abs(noise(a,b))*.58-Math.abs(noise(a*2.4,b*2.4))*.27-Math.abs(noise(a*5.7,b*5.7))*.14-Math.abs(noise(a*13,b*13))*.065;
  const mass=(.35+crest*crest*1.25)*(1+low*.22);
  const forest=sat(ramp(-.05,.45,noise(x*.047,y*.047)+mid*.43+high*.42+speck*.18+rise*.4-arid*.57)*ramp(.5,3,d)*ramp(-2,4,towns[p]));
  heights[p]=relief*mass*14+(low*.58+mid*.3+high*.09+speck*.03)*ramp(0,6,d)+forest*(.34+speck*.19);
  groves[p]=forest*255;dryness[p]=sat(arid)*255;peaks[p]=sat(relief*(.25+mass*.53))*255;
 }
 raisePasses(n,shore,heights,groves,peaks,towns);
 const light=new Int16Array(count),grain=new Int16Array(count);
 for(let j=0,p=0;j<n;j++)for(let i=0;i<n;i++,p++){
  const x=(i+.5)/scale,y=(j+.5)/scale;
  if(shore[p]<0){
   grain[p]=noise(x*.06,y*.08)*7+noise(x*.45,y*2.9)*6+noise(x*.13,y*1.3)*4;
   continue;
  }
  const dx=(heights[p+(i<n-1?1:0)]-heights[p-(i?1:0)])*scale*.5;
  const dy=(heights[p+(j<n-1?n:0)]-heights[p-(j?n:0)])*scale*.5;
  const diffuse=(.76+dx*.59+dy*.66)/Math.sqrt(1+dx*dx+dy*dy);
  let horizon=0;
  for(let r=2;r<=64&&i>=r&&j>=r;r*=2)horizon=Math.max(horizon,(heights[p-r*(n+1)]-heights[p])*scale/r);
  light[p]=(diffuse-.76)*65-30*ramp(.58,2.7,horizon);
  grain[p]=noise(x*.029,y*.029)*14+noise(x*.17,y*.17)*8+noise(x*1.4,y*1.4)*6+table[(p*117+j*971)&65535]*6;
 }
 return function paint(season){
  const winter=season==='winter',palette=forestColors[season],pixels=new Uint8ClampedArray(count*4);
  for(let j=0,p=0;j<n;j++)for(let i=0;i<n;i++,p++){
   const x=(i+.5)/scale,y=(j+.5)/scale,d=shore[p],k=p*4;
   pixels[k+3]=255;
   if(d<0){
    const shallow=Math.exp(d*.23),surf=ramp(-.67,0,d),glint=grain[p]+surf*55+8*Math.cos(d*3)*shallow;
    pixels[k]=32+shallow*74+glint;
    pixels[k+1]=83+shallow*88+glint;
    pixels[k+2]=96+shallow*62+glint;
    continue;
   }
   const forest=groves[p]/255,arid=dryness[p]/255,peak=peaks[p]/255;
   const rock=ramp(.21,.78,peak),snow=ramp(winter?.18:.81,winter?.55:1.1,peak+grain[p]*.003+ramp(380,250,x)*ramp(320,540,y)*.085);
   const farm=ramp(38,3,towns[p])*(1-forest)*(1-rock)*ramp(1,4,d);
   const u=x*.51+y*.21,v=y*.71-x*.16;
   const crop=table[(Math.floor(u)*2347+Math.floor(v)*83)&65535];
   const field=farm*(crop*18+(u%1<.06||v-Math.floor(v)<.08?-14:0)+Math.sin(v*29)*2);
   const sand=ramp(1.3,0,d),value=light[p]+grain[p]+field;
   for(let c=0;c<3;c++){
    let base=mix(mix(palette[0][c],palette[3][c],arid),palette[1][c],forest*.76);
    base=mix(base,palette[2][c],rock);
    base=mix(base,236,snow);
    base=mix(base,[219,193,139][c],sand*.88);
    pixels[k+c]=base+value*(c===2?.76:1)+Math.max(-value,0)*[0,.09,.25][c];
   }
  }
  return sharp(Buffer.from(pixels.buffer),{raw:{width:n,height:n,channels:4}});
 };
}

