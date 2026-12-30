// Logical pixels, with the coordinate origin at the formation's ground contact.
export const MAP_FIGURES={
 army:{width:64,height:50,ground:42},
 scout:{width:35,height:34,ground:30},
 transport:{width:37,height:30,ground:26},
 envoy:{width:35,height:34,ground:30},
 ship:{width:53,height:42,ground:35},
 boat:{width:35,height:28,ground:23}
};
export const MARCH_FRAMES=16;

// Form a compact rank for parties sharing a road position. A lone party
// always stands on its own coordinate. Keep this independent of which party
// is selected, which city captions are visible and where its card ends up.
export function mapFigurePositions(markers,scale,zoom){
 const groups=[],positions=new Map();
 for(const marker of markers){
  const group=groups.find(([first])=>Math.abs(first.x-marker.x)<scale*zoom*(first.figure.width+marker.figure.width)*.38&&
   Math.abs(first.y-marker.y)<scale*zoom*Math.min(first.figure.height,marker.figure.height)*.79);
  if(group)group.push(marker);
  else groups.push([marker]);
 }
 for(const group of groups){
  const size=zoom*(group.length===1 ? 1 : group.length===2 ? .89 : .78);
  group.sort((a,b)=>a.facing-b.facing||a.key.localeCompare(b.key));
  const centre=group.reduce((sum,m)=>sum+m.x,0)/group.length;
  // Extra ranks stay close to the same base instead of spilling into
  // neighbouring towns. The visible dot is still on the actual road.
  const columns=Math.ceil(Math.sqrt(group.length*2));
  for(let i=0;i<group.length;i+=columns){
   const row=group.slice(i,i+columns),gap=3;
   const total=row.reduce((sum,m)=>sum+m.figure.width*size+gap,-gap);
   let left=centre-total*scale/2;
   for(const m of row){
    const w=m.figure.width*size,h=m.figure.height*size,top=m.figure.ground*size;
    const dy=i===0?0:-(i/columns)*(MAP_FIGURES.army.height*size+gap);
    const dx=group.length===1?0:(left-m.x)/scale+w/2;
    positions.set(m,{dx,dy,size,top,bottom:h-top,x:left,y:m.y+(dy-top)*scale,w:w*scale,h:h*scale});
    left+=(w+gap)*scale;
   }
  }
 }
 return markers.map(m=>positions.get(m));
}
