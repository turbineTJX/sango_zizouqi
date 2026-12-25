// Supplemental divides in the game's atlas projection. A station is
// [east, south, crest height], not a latitude/longitude or an obstacle in
// the simulation. Keep both the long divides and their shorter spurs: the
// roads occupy the gaps, rather than every road getting two parallel banks.
const divides=[
 // Hexi between Qilian and the northern desert. Loess country ends at the Wei.
 [32,[54,215,4],[111,225,13],[190,261,20],[232,275,18],[274,311,12],[298,358,6]],
 [25,[71,139,4],[160,170,8],[217,183,5],[286,211,9],[341,255,4]],
 [34,[344,341,6],[385,358,14],[404,389,9],[431,402,13],[444,431,5]],
 [38,[441,362,9],[472,371,6],[519,353,10],[552,365,7],[575,389,4]],
 [17,[494,371,5],[513,392,9],[548,405,5],[565,409,2]],
 // The northern basin rims, the Taihang scarp and the passes of the Yan range.
 [24,[605,211,3],[626,210,12],[646,225,18],[663,229,15],[680,219,20],[707,203,8]],
 [21,[602,244,4],[620,252,11],[622,284,7],[617,316,17],[606,346,8]],
 [20,[661,168,4],[680,180,12],[704,170,15],[738,163,14],[756,150,18],[777,120,8]],
 [22,[683,211,15],[685,250,18],[698,273,15],[692,319,16],[674,349,12],[690,366,4]],
 [16,[670,233,6],[660,263,12],[669,300,14],[662,322,5]],
 [20,[785,142,13],[817,143,9],[838,131,15],[865,114,16],[891,105,7]],
 [23,[849,96,6],[872,83,12],[909,57,7],[938,38,10]],
 [21,[980,54,6],[972,113,12],[948,158,7],[956,187,4]],
 // West and east Qinling, the high ground south of the Wei and the
 // broken Xiao / Song ridges that separate the Luo and Nanyang basins.
 [28,[328,444,5],[373,434,16],[405,459,18],[440,467,22],[477,461,20],[511,469,22],[548,471,17],[575,484,21],[596,509,10]],
 [21,[543,450,5],[564,442,15],[594,442,16],[610,423,14],[631,424,8],[645,440,4]],
 [16,[579,406,3],[601,395,12],[624,389,8],[655,389,11],[681,384,5]],
 [16,[586,457,9],[607,474,14],[620,459,17],[641,454,9],[659,461,11],[681,453,7]],
 [15,[676,395,6],[688,397,13],[697,381,10],[710,384,4]],
 [16,[645,432,3],[669,433,9],[685,427,13],[696,434,6],[713,422,3]],
 [20,[666,459,6],[690,467,9],[695,485,6],[708,491,3]],
 // Longmen, Micang and Daba encircle the Sichuan basin. Between the
 // Qin and Ba ranges leave the Han valley and Hanzhong open.
 [33,[282,473,13],[324,475,20],[362,468,16],[392,481,25],[405,496,20],[424,508,13],[451,517,18],[490,527,16]],
 [25,[298,527,11],[344,511,23],[369,528,22],[397,518,20],[408,536,18],[433,545,15],[457,544,12],[495,533,11],[535,541,18],[557,551,21],[606,563,8]],
 [18,[315,589,5],[335,559,14],[369,551,15],[392,539,13],[425,559,6]],
 [20,[331,641,6],[337,608,9],[353,585,8],[350,563,14],[373,537,7]],
 [18,[473,544,11],[487,565,7],[493,591,11],[519,606,9],[534,606,4]],
 [19,[529,554,9],[551,565,14],[570,576,18],[607,586,15],[624,596,6]],
 [24,[503,675,6],[528,647,16],[566,629,18],[587,618,15],[624,622,6]],
 // Eastern hill islands leave the North China Plain and lower Yangtze
 // broad. The south has shorter, staggered divides between river valleys.
 // The lower alluvial plains have low breaks between cultivated
 // hollows. No long wall spans the Wei, the Huai or the river delta.
 [13,[742,211,1],[757,222,3],[771,227,4],[795,218,2]],
 [12,[712,284,2],[733,294,4],[744,315,3],[761,326,1]],
 [18,[733,402,2],[714,396,4],[705,391,3]],
 [12,[736,456,1],[718,463,3],[721,473,2]],
 [17,[770,401,3],[784,423,4],[801,435,1]],
 [19,[802,346,3],[829,334,9],[852,341,15],[875,327,9],[894,318,3]],
 [22,[733,548,4],[747,530,11],[769,534,13],[790,545,9],[818,557,7]],
 [16,[835,591,5],[855,573,12],[879,577,11],[892,602,9],[924,587,5]],
 [22,[725,696,5],[752,701,12],[761,733,17],[739,787,11],[765,815,8]],
 [22,[812,850,6],[841,787,16],[855,759,13],[889,692,17],[899,658,8],[930,606,6]],
 [25,[932,609,7],[912,669,12],[934,715,10],[914,765,8],[880,818,5]],
 [27,[537,861,5],[579,829,13],[613,838,16],[654,830,12],[678,811,10],[712,838,15],[757,827,11],[791,845,5]],
 [19,[571,639,8],[604,680,18],[615,706,15],[611,763,17],[578,824,10]],
 [24,[443,701,7],[481,724,17],[516,701,13],[551,730,18],[581,775,9]],
 [40,[293,632,12],[332,685,19],[351,730,16],[395,748,13],[448,724,9]],
 [30,[272,856,10],[344,871,14],[388,843,17],[433,854,12],[501,836,16],[551,864,7]],
 [27,[393,948,6],[421,906,15],[449,951,9],[510,946,14],[552,920,6]]
];

// Spines that run out to a river, a neighbouring ridge or a basin rim.
// Use the actual gate as the saddle, so moving the site within the atlas
// cannot leave a second pass behind. A three-way fork has three spurs.
const spurs={
 'town-43':[[[676,349,17],[680,337,14]],[[685,362,17],[687,368,15]]], // 壶关
 'town-44':[[[691,403,16],[686,395,12],[694,372,5]],[[690,416,13],[685,424,15],[673,436,8]],[[700,415,13],[711,422,7],[715,433,3]]], // 虎牢
 'town-45':[[[573,418,14],[579,410,13],[585,406,8]],[[584,428,20],[586,432,19],[581,447,16],[597,458,7]]], // 潼关
 'town-46':[[[614,397,17],[601,388,9]],[[625,417,14],[620,431,10],[632,437,6]]], // 函谷
 'town-47':[[[609,477,20],[613,462,15]],[[596,496,17],[602,512,9]]], // 武关
 'town-48':[[[415,488,21],[403,477,17]],[[431,478,12],[446,468,16]],[[435,495,17],[461,513,11]]], // 阳平
 'town-49':[[[405,536,23],[396,537,15],[379,525,15]],[[425,544,22],[436,540,13],[447,546,11]]], // 剑阁
 'town-50':[[[413,523,16],[402,515,21],[388,521,12]],[[433,525,19],[440,518,10]]], // 葭萌
 'town-51':[[[384,560,12],[374,557,13],[365,545,12]],[[394,574,11],[406,577,8],[420,569,6]]], // 涪水
 'town-52':[[[355,566,15],[346,572,13],[331,560,9]],[[376,580,11],[390,582,6]]], // 绵竹
 'atlas-yanmen':[[[642,225,23],[629,215,15],[613,219,11]],[[665,230,19],[680,220,17]]],
 'atlas-jundu':[[[739,165,18],[728,185,10]],[[753,149,20],[768,145,16]]]
};

const clamp=v=>Math.max(0,Math.min(1,v));
function spine(field,n,width,points){
 for(let k=1;k<points.length;k++){
  const [a,b,h]=points[k-1],[u,v,j]=points[k],dx=u-a,dy=v-b,length=dx*dx+dy*dy||1;
  const left=Math.max(0,Math.ceil(Math.min(u,a)-width)),right=Math.min(n-1,Math.floor(Math.max(u,a)+width));
  const top=Math.max(0,Math.ceil(Math.min(v,b)-width)),bottom=Math.min(n-1,Math.floor(Math.max(v,b)+width));
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const t=clamp(((x-a)*dx+(y-b)*dy)/length);
   const s=Math.hypot(x-a-t*dx,y-b-t*dy)/width;
   if(s>=1)continue;
   const i=4*(y*n+x);
   field[i]=Math.max(field[i],Math.round(10*(h+(j-h)*t)*(1-s)*(1-s*s)));
  }
 }
}

// This temporary texture is overwritten with the lighting result in the
// next pass. At rest the terrain uses the same four textures as before.
export function landforms(n,places){
 const field=new Uint8Array(4*n*n);
 for(const [width,...points] of divides)spine(field,n,width,points);
 for(const p of places){
  if(p.kind!=='gate')continue;
  for(const arm of spurs[p.id]||[])spine(field,n,10,[[p.x,p.y,.51*arm[0][2]],...arm]);
  for(let y=Math.max(0,Math.floor(p.y-24));y<n&&y<=p.y+24;y++){
   for(let x=Math.max(0,Math.floor(p.x-24));x<n&&x<=p.x+24;x++){
    const i=4*(y*n+x)+1;
    field[i]=Math.max(field[i],Math.round(255*clamp((24-Math.hypot(x-p.x,y-p.y))/15)));
   }
  }
 }
 return field;
}

// In the fixed projection every raised vertex moves north by .76 times
// its height. Carry the nearest line of sight down each column. A single
// scan also catches thin roads missed by sparse shader look-ahead taps.
export function protectSightLines(n,field,route,bank,pad){
 for(let i=0;i<n*n;i++){
  const k=4*i+3;
  // A raised gate curtain can meet a higher shoulder than an open
  // courtyard. The actual road and water still take precedence there.
  const curtain=field[k-2]/255;
  const free=Math.min((route[i]-1.13)*8,(bank[i]-.6+.23*curtain)*5,(.93-pad[i])*68+7*curtain);
  const ceiling=i<n?255:field[k-4*n]+6;
  const clearance=Math.round(5*(.55+Math.max(0,free)));
  field[k]=Math.min(255,ceiling,route[i]<=1.13?1:clearance);
 }
}
