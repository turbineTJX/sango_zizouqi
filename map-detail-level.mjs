export const METROPOLITAN_DETAIL_THRESHOLD=420;
export const SETTLEMENT_DETAIL_THRESHOLD=170;
export const MAP_DETAIL_NAMES={metropolis:'都市圈',settlements:'圈内据点',interior:'城内'};
export function mapDetailLevel(view){
 const size=Math.min(view.width,view.height);
 return size>METROPOLITAN_DETAIL_THRESHOLD?'metropolis':size>SETTLEMENT_DETAIL_THRESHOLD?'settlements':'interior';
}
// Overlapping visual bands keep geometry on the map while semantic controls retain three levels.
export function mapDetailBlend(view){
 const size=Math.min(view.width,view.height),smooth=(a,b)=>{const t=Math.max(0,Math.min(1,(a-size)/(a-b)));return t*t*(3-2*t);};
 const settlements=smooth(490,350),interior=smooth(240,110);
 return {metropolis:1-settlements,settlements,interior};
}
export function overviewSymbolBlend(view){
 const t=Math.max(0,Math.min(1,(Math.min(view.width,view.height)-720)/180));
 return t*t*(3-2*t);
}

// Keep the road, political wash and close relief continuous across the
// interaction thresholds. All widths are in the same world units as the camera.
export function mapLandscapeBlend(view){
 const size=Math.min(view.width,view.height);
 const ramp=(lo,hi)=>{
  const t=Math.max(0,Math.min(1,(size-lo)/(hi-lo)));
  return t*t*(3-2*t);
 };
 return {
  detail:1-ramp(48,330),
  roads:(.26+.49*ramp(48,150))*(1-.35*ramp(340,690)),
  territory:.028+.042*ramp(320,530)+.115*ramp(590,900)
 };
}
