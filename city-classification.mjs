import {ECONOMY_RULES} from './data/design/economy-rules.mjs';

// Public, permanent city identity. A change of faction seat never resizes a town.
export function cityMapSize(city){
 if(city.citySize==='small')return .72;
 if(city.id==='town-18'||city.id==='luoyang')return 1.65;
 return ECONOMY_RULES.development.richCities.includes(city.id)?1.3:1;
}

// The compact demonstration map predates citySize; its cities are main cities.
export const isMainCity=city=>!!city&&(!city.kind||city.kind==='city')&&city.citySize!=='small';
// Only main cities decide victory. A neutral field post may precede them in map order.
export function unifyingFaction(s){
 const winner=s.cities.find(isMainCity)?.owner;
 return winner&&winner!=='neutral'&&s.cities.every(c=>!isMainCity(c)||c.owner===winner)?winner:null;
}
export const factionHasMainCity=(s,faction)=>s.cities.some(c=>c.owner===faction&&isMainCity(c));
export const citySizeName=city=>({large:'大城',small:'府'})[city.citySize]||'城池';
export const metropolitanSiteName=(node,center)=>node.id===center.id?'主城':({city:'府',junction:'府',port:'港口',gate:'关卡'})[node.kind]||'府';
// The caller supplies a translated group and controlled SVG attributes.
export function cityMarkerShape(city,radius,attributes=''){
 return city.citySize==='large'
  ? `<rect x="${-radius}" y="${-radius}" width="${radius*2}" height="${radius*2}" ${attributes}/>`
  : `<circle r="${radius}" ${attributes}/>`;
}
