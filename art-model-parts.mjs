import * as T from './vendor/three/three.module.js';

export function animateModelParts(obj,progress,time,reduced=false,tactic=null){
 if(!obj.model)return;
 if(!obj.rig){obj.rig={ram:obj.model.getObjectByName('ram-striker'),arm:obj.model.getObjectByName('siege-arm'),wheels:[]};obj.model.traverse(n=>{if(n.name==='wheel')obj.rig.wheels.push(n);});}
 const p=Math.max(0,Math.min(1,progress)),windup=Math.min(1,p/.24),release=p>=.52?0:Math.sin(Math.max(0,Math.min(1,(p-.24)/.28))*Math.PI),settle=1-Math.max(0,Math.min(1,(p-.52)/.48));
 // Strike the gate at contact. The throwing arm, in contrast, reaches
 // its release angle when the stone leaves the sling.
 const ease=n=>{const v=Math.max(0,Math.min(1,n));return v*v*(3-2*v);};
 const force=tactic?.up?1.25:1;
 const ram=(-.11*windup+.39*ease((p-.24)/.28))*(1-ease((p-.56)/.38));
 const arm=(-.21*ease(p/.15)+.98*ease((p-.15)/.09))*(1-ease((p-.28)/.65));
 if(obj.rig.ram)obj.rig.ram.position.x=reduced?0:tactic?.stroke==='ram'?ram*force:-windup*settle*.08+release*.25;
 if(obj.rig.arm)obj.rig.arm.rotation.z=reduced?0:tactic?.stroke==='stone'?arm*force:-windup*settle*.18+release*.72;
 for(const wheel of obj.rig.wheels)wheel.rotation.z=reduced?0:time*4;
}

const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:.12});
const up=new T.Vector3(0,1,0);

// Team colour is applied to a separate mesh on the cloned actor. The cached
// vehicle can be used by both sides, including after switching form.
export function vehicleBanner(x,y,z){
 const flag=part('vehicle-banner',({add})=>{
  const g=new T.PlaneGeometry(.38,.23,8,2),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const u=.5-p.getX(i)/.38;
   p.setXYZ(i,-.38*u+.086*(u>.99&&p.getY(i)===0),p.getY(i)+Math.sin(u*5)*.02,Math.sin(u*7)*.043);
  }
  g.computeVertexNormals();add(g,'#ffffff');
 });
 flag.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide});
 flag.material.name='vehicle-livery';flag.position.set(x,y,z);return flag;
}

// Bake grain into the broad faces of planks. Finite geometry keeps the same
// weathering at rest, in motion and across all instances without a texture.
export function plank(w,h,d,seed){
 const g=new T.BoxGeometry(w,h,d,10,h>d?7:1,d>h?9:1);
 const p=g.attributes.position,shade=new Float32Array(p.count);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)/w,y=p.getY(i)/h,z=p.getZ(i)/d;
  const u=w>d?x:z,v=h>d?y:w>d?z:x;
  const grain=v*43+Math.sin(u*4+seed)*.74+seed*2;
  const bevel=Math.abs(v)>.48?.66:1;
  shade[i]=bevel*(.89+.14*Math.sin(grain)+.13*Math.cos(2.32*grain+seed));
 }
 g.setAttribute('shade',new T.BufferAttribute(shade,1));
 return g;
}

// Cross sections are ordered from bottom to top. Offsetting each centre lets a
// single skin follow a calf, a curved neck or a swept plume. Close the ends
// separately so their normals don't round off the edges of a cuff or a sole.
export function profileGeometry(rows,segments=12){
 const vertices=[],indices=[],shades=[];
 for(const [y,rx,rz,z=0,x=0,light=1] of rows){
  for(let i=0;i<segments;i++){
   const a=i*Math.PI*2/segments;
   vertices.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a));shades.push(light);
  }
 }
 const last=(rows.length-1)*segments;
 for(let i=0;i<last;i++){
  const j=(i+1)%segments?i+1:i+1-segments;
  indices.push(i,j,i+segments,j,j+segments,i+segments);
 }
 for(const start of [0,last]){
  const base=vertices.length/3;
  vertices.push(...vertices.slice(start*3,(start+segments)*3));
  shades.push(...shades.slice(start,start+segments));
  for(let i=1;i<segments-1;i++){
   if(start)indices.push(base,base+i,base+i+1);
   else indices.push(base,base+i+1,base+i);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('shade',new T.Float32BufferAttribute(shades,1));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

// Merge the surfaces on each joint once. Retain shared vertices, even when
// mixing indexed profiles with unindexed extrusions from the equipment set.
export function part(name,build){
 const surfaces=[];
 const add=(g,color,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{
  if(sx!==1||sy!==1||sz!==1)g.scale(sx,sy,sz);
  if(rx||ry||rz)g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)));
  if(x||y||z)g.translate(x,y,z);
  surfaces.push({g,color:new T.Color(color)});
 };
 const profile=(color,rows,segments)=>add(profileGeometry(rows,segments),color);
 const sphere=(color,x,y,z,sx,sy=sx,sz=sx)=>{
  const small=Math.max(sx,sy,sz)<.04;
  add(new T.SphereGeometry(1,small?6:8,small?4:6),color,x,y,z,sx,sy,sz);
 };
 const box=(color,x,y,z,w,h,d,rz=0)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,1,1,1,0,0,rz);
 const capsule=(color,x,y,z,r,length,rz=0,rx=0)=>add(new T.CapsuleGeometry(r,length,3,8),color,x,y,z,1,1,1,rx,0,rz);
 const beam=(color,a,b,r=.025,endRadius=r)=>{
  const from=new T.Vector3(...a),to=new T.Vector3(...b),v=to.clone().sub(from);
  const g=new T.CylinderGeometry(endRadius,r,v.length(),r<.04?5:8);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
  add(g,color,...from.lerp(to,.5).toArray());
 };
 const curve=(color,points,r=.025)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),points.length*2,r,5),color);
 build({add,sphere,box,capsule,beam,curve,profile});
 let count=0,total=0;
 for(const {g} of surfaces){
  count+=g.attributes.position.count;
  total+=g.index?.count??g.attributes.position.count;
 }
 const position=new Float32Array(count*3),normal=new Float32Array(count*3),colors=new Float32Array(count*3);
 const indices=count>=65535?new Uint32Array(total):new Uint16Array(total);
 let offset=0,next=0;
 for(const {g,color} of surfaces){
  const p=g.attributes.position,light=g.attributes.shade;
  position.set(p.array,offset*3);normal.set(g.attributes.normal.array,offset*3);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=(offset+i)*3;
   const grain=Math.sin(x*79+y*113+z*61)*Math.sin(x*43-y*57+z*101);
   const shade=(light?.getX(i)??1)*(.94+grain*.06+Math.sin(y*23+x*7)*.035);
   colors[k]=color.r*shade;colors[k+1]=color.g*shade;colors[k+2]=color.b*shade;
  }
  if(g.index)for(let i=0;i<g.index.count;i++)indices[next++]=offset+g.index.getX(i);
  else for(let i=0;i<p.count;i++)indices[next++]=offset+i;
  offset+=p.count;g.dispose();
 }
 const geometry=new T.BufferGeometry();
 for(const [key,array] of Object.entries({position,normal,color:colors}))geometry.setAttribute(key,new T.BufferAttribute(array,3));
 geometry.setIndex(new T.BufferAttribute(indices,1));
 const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;
 return mesh;
}
