import {mapNode} from './map-node-data.mjs';
import {MOVEMENT_RULES as RULES} from './data/design/movement-rules.mjs';
const edge=(a,b)=>a<b?a+':'+b:b+':'+a;
const segment=(s,a,b)=>s.roadSegments?.[edge(a,b)];
const scopes=new WeakMap(),projections=new WeakMap();
// A projected view can query a route directly, without opening another
// search scope. Its public road geometry has the same lifetime as the origin.
const geometryScope=s=>scopes.get(s)||scopes.get(projections.get(s));
// Intelligence keeps public map geometry. Share only that geometry during the
// originating read scope; no ownership, permissions, stock or army is cached.
export function inheritRoadMetricQueries(origin,view){projections.set(view,origin);return view;}
// Geometry is immutable only for this synchronous read query. Nothing survives
// a return to game execution, where roads, ownership and blockades can change.
export function withRoadMetricQueries(s,evaluate){
 if(scopes.has(s))return evaluate();
 // Many personnel and budget checks never touch a road. Index geometry
 // only on first use, against the world that opened this read scope.
 scopes.set(s,scopes.get(projections.get(s))||{world:s,variants:new Map()});
 try{return evaluate();}finally{scopes.delete(s);}
}
// The map order breaks ties between equal-cost routes. Only physical adjacency
// is shared in a read scope; each search checks its own passage and blockade rules.
export function roadNeighborMap(s){
 const scope=geometryScope(s);
 if(scope?.neighbors)return scope.neighbors;
 const neighbors=new Map();
 for(const [from,to] of (scope?.world||s).roads){
  if(!neighbors.has(from))neighbors.set(from,[]);
  if(!neighbors.has(to))neighbors.set(to,[]);
  neighbors.get(from).push(to);neighbors.get(to).push(from);
 }
 if(scope)scope.neighbors=neighbors;
 return neighbors;
}
function variants(s,a,b){
 const scope=geometryScope(s),key=edge(a,b);if(scope?.variants.has(key))return scope.variants.get(key);
 const value=calculateRoads(s,a,b);scope?.variants.set(key,value);return value;
}
export const roadDistance=(s,a,b)=>segment(s,a,b)?.distance??Math.max(RULES.distance.minimum,Math.round(Math.hypot(mapNode(s,a).x-mapNode(s,b).x,mapNode(s,a).y-mapNode(s,b).y)*RULES.distance.coordinateScale));
function calculateRoads(s,a,b){
 const scope=geometryScope(s);
 if(scope){
  if(!roadNeighborMap(s).get(a)?.includes(b))return [];
  scope.nodes??=new Map([...scope.world.cities,...(scope.world.junctions||[])].map(n=>[n.id,n]));
 }else if(!s.roads.some(([x,y])=>x===a&&y===b||x===b&&y===a))return [];
 const x=scope?.nodes.get(a)||mapNode(s,a),y=scope?.nodes.get(b)||mapNode(s,b),distance=roadDistance(s,a,b),data=segment(s,a,b);
 const terrain=data?.terrain||(x.kind==='port'&&y.kind==='port'?'water':x.kind==='gate'||y.kind==='gate'?'mountain':'land');
 // Embarkation and landing are physical port nodes, never arbitrary banks.
 if(terrain==='water'&&(x.kind!=='port'||y.kind!=='port'))return [];
 const access=RULES.portCostFactors[edge(a,b)]??1;
 return Object.entries(RULES.roadVariants).map(([id,r])=>({id,name:data?.trail?'乡野小路':r.names[terrain],cost:Math.ceil(distance*r.costFactors[terrain]*(data?.costFactor||1)*access),terrain,offset:r.offset}));
}
export function campaignRoads(s,a,b){return variants(s,a,b).map(r=>({...r}));}
const selectRoad=(roads,policy)=>policy==='auto'?roads.reduce((best,r)=>!best||r.cost<best.cost?r:best,null):roads.find(r=>r.id===policy);
export function chosenRoad(s,a,b,policy='auto'){const value=selectRoad(variants(s,a,b),policy);return value?{...value}:value;}
export const roadCost=(s,a,b,policy='auto')=>selectRoad(variants(s,a,b),policy)?.cost??Infinity;
