import {mapNode} from './map-node-data.mjs';
import {playerFaction} from './player-faction.mjs';
import {cityVisible,intelligenceWorld} from './strategic-vision.mjs';
import {citySceneState,cityCompactMarkup,cityLocationModelMarkup} from './city-scene.mjs';
import {townLayout} from './town-layout.mjs';
import {TOWN_TERRAINS} from './town-art.mjs';
import {centeredMapView,MIN_MAP_SIZE} from './strategic-map-camera.mjs';
import {townBuildingBaseline,townBuildingWidth} from './town-geometry.mjs';
import {domesticWorkplace} from './officer-activity.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {battleMapArtwork} from './battle-map-view.mjs';
import {ENVIRONMENT_WIDTH,ENVIRONMENT_HEIGHT} from './battle-environment-art.mjs';
import {activeUnits} from './engine.mjs';
import {hexCenter} from './hex-grid.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Use the recorded location, never the officer's current posting or a later project.
function workplace(e){
 const {reward,opportunity}=e.result;
 if(reward?.kind==='building')return reward.buildingKey;
 if(reward?.kind==='technology')return 'workshop';
 if(e.category!=='domestic')return null;
 if(e.phase==='event')return {mold:'granary',disaster:'farm'}[opportunity];
 const task=ACTIONS[e.key];
 if(!task||task.kind==='repair'||e.phase==='merit')return null;
 return domesticWorkplace(task);
}

function buildingCenter(layout,key,level){
 const site=layout.sites[key],width=townBuildingWidth(site,level);
 return {x:site.x,y:site.y-width*(townBuildingBaseline(key)-.5),width};
}

// Leave space for the facility card below the target on narrow screens.
export function reportBuildingView(place,reward,{width,height}){
 const layout=townLayout(place),scale=layout.mapScale;
 const center=buildingCenter(layout,reward.buildingKey,reward.afterLevel);
 const ratio=width/height,short=Math.max(MIN_MAP_SIZE,center.width*scale*3.6);
 const w=short*Math.max(1,ratio),h=short*Math.max(1,1/ratio);
 return centeredMapView({x:place.x+center.x*scale,y:place.y+center.y*scale+(ratio<1?h*.18:0)},w,h);
}

function townScene(s,e,place){
 // Keep SVG definition IDs distinct from the map underneath the dialog.
 const id='report-'+place.id;
 if(!cityVisible(s,place.id)){
  const plate=cityLocationModelMarkup({id,kind:place.kind,layout:townLayout(place),gateCondition:1,districts:[]});
  return {plate,caption:'仅显示地貌',zoom:1};
 }
 const world=intelligenceWorld(s);
 const model=citySceneState(world,mapNode(world,place.id),{activities:new Map()});
 const key=workplace(e),district=model.districts.find(d=>d.key===key&&(d.level||d.project));
 const terrain=TOWN_TERRAINS[model.layout.region];
 const backdrop=terrain?`<image href="${esc(terrain)}" x="-480" y="-320" width="960" height="640" preserveAspectRatio="none"/>`:'';
 const plate=backdrop+cityCompactMarkup({...model,id});
 if(!district)return {plate,caption:'当前全景',zoom:1};
 const {x,y,width}=buildingCenter(model.layout,key,district.level);
 const status=district.project?(district.project.paused?'停工':district.project.label):district.level+'级';
 return {plate,key,x,y,zoom:Math.min(4.5,205/width),caption:district.name+'（现为'+status+'）'};
}

function fieldScene(record,faction){
 const b=record.battle;
 const markers=b.sides.map((side,i)=>activeUnits(b,i).map(u=>{
  const p=hexCenter(u.x,u.y);
  return `<g transform="translate(${p.x*ENVIRONMENT_WIDTH} ${p.y*ENVIRONMENT_HEIGHT})"><title>${esc(u.name)}</title><circle r="35" fill="${side.faction===faction?'#205670':'#953e31'}" stroke="#fbe4af" stroke-width="4"/><text y="13" text-anchor="middle" fill="#fff9db" font-size="40">${esc(u.name.slice(0,1))}</text></g>`;
 }).join('')).join('');
 return `<figure class="report-scene report-field"><svg role="img" aria-label="战斗结束时的在场部队" viewBox="0 0 ${ENVIRONMENT_WIDTH} ${ENVIRONMENT_HEIGHT}">${battleMapArtwork(b,{prefix:'report-field'})}${markers}</svg><figcaption>${esc(record.name)}<small>终局阵位</small></figcaption></figure>`;
}

export function reportSceneMarkup(s,e){
 if(!e||e.faction!==playerFaction(s))return '';
 const {reward,battleId,banditLoot}=e.result;
 const battle=e.category==='battle'&&s.campaign.battles.find(r=>r.id===(battleId||banditLoot?.battleId)&&r.settled);
 if(battle?.battle)return fieldScene(battle,e.faction);
 const place=mapNode(s,reward?.siteId||reward?.location||e.siteId||e.cityId);
 if(!place)return '';
 const {plate,key,x=0,y=0,zoom,caption}=townScene(s,e,place);
 const person=!key&&OFFICER_BY_ID[e.officerId];
 const portrait=person?`<span class="report-witness" data-art-portrait="${esc(e.officerId)}" data-art-scene="detail"><span>${esc(person.name)}</span></span>`:'';
 const focus=key?`<path class="report-brackets" d="M-108 -66v-26h26M82 -92h26v26M108 66v26H82M-82 92h-26V66"/>`:'';
 return `<figure class="report-scene" data-report-place="${esc(place.id)}" ${key?`data-report-building="${esc(key)}"`:''}>
  <svg inert aria-hidden="true" viewBox="-270 -180 540 360">
   <g class="report-camera" style="--focus:scale(${zoom}) translate(${-x}px,${-y}px)">${plate}</g>${focus}
  </svg>${portrait}
  <figcaption><strong>${esc(place.name)}</strong><span>${esc(caption)}</span>${key?'<label><input type="checkbox" aria-label="查看全景"><span>看全景</span><span>看近景</span></label>':''}</figcaption>
 </figure>`;
}
