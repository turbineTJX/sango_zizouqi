import {campaignRoutesFrom} from '../campaign-routes.mjs';
import {isMainCity} from '../city-classification.mjs';
import {isJunction,mapNode} from '../road-network.mjs';
import {roadCost} from '../strategic-movement.mjs';

// Passing through another main city would silently replace the measured
// adjacent road and change which garrison must actually muster.
export function throughOwnPosts(view,faction,path,available=null){
 let found=false;
 for(const id of path.slice(0,-1)){
  if(isJunction(view,id))continue;
  const post=mapNode(view,id);
  if(post?.owner!==faction||isMainCity(post)||(available&&!available.has(id)))return false;
  found=true;
 }
 return found;
}

// Extend the first line of depots only for already admitted main-city
// targets. A post can carry the route without having to fund the assault.
export function addPostApproaches(view,faction,depots,pairs){
 const targets=new Map(),direct=new Map();
 for(const pair of pairs){
  if(!isMainCity(pair.target))continue;
  if(!isMainCity(pair.staging))targets.set(pair.target.id,pair.target);
  else{
   if(!direct.has(pair.staging.id))direct.set(pair.staging.id,new Map());
   direct.get(pair.staging.id).set(pair.target.id,pair);
  }
 }
 if(!targets.size)return;
 const posts=new Set(depots.filter(c=>!isMainCity(c)).map(c=>c.id));
 const nearest=new Map();
 for(const staging of depots.filter(isMainCity)){
  const routes=campaignRoutesFrom(view,staging.id,targets.keys(),faction);
  for(const [id,path] of routes){
   if(!throughOwnPosts(view,faction,path,posts))continue;
   const distance=path.reduce((sum,n,i)=>sum+roadCost(view,i?path[i-1]:staging.id,n),0);
   // A port chain may already connect this pair. Use the actual route once.
   const existing=direct.get(staging.id)?.get(id);
   if(existing){Object.assign(existing,{path,distance});continue;}
   if(!nearest.has(id)||distance<nearest.get(id).distance)nearest.set(id,{staging,target:targets.get(id),path,distance});
  }
 }
 pairs.push(...nearest.values());
}
