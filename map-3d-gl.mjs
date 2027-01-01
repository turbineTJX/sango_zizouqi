function link(gl,vs,fs){
 const handle=gl.createProgram();
 try{
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(handle,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  return handle;
 }catch(e){gl.deleteProgram(handle);throw e;}
}
// Submit the independent passes together. Querying COMPILE_STATUS after
// each shader otherwise blocks the input thread on every driver round trip.
export async function linkPrograms(gl,pairs,build){
 const extension=gl.getExtension('KHR_parallel_shader_compile'),pending=[];
 try{
  for(const [vs,fs] of pairs)pending.push({vs,fs,handle:link(gl,vs,fs)});
  if(extension){
   while(pending.some(p=>!gl.getProgramParameter(p.handle,extension.COMPLETION_STATUS_KHR))){
    if(gl.isContextLost())throw Error('Map graphics context lost during compilation');
    await new Promise(requestAnimationFrame);
   }
  }
  return await build(pending);
 }finally{
  for(const p of pending)gl.deleteProgram(p.handle);
 }
}
export function program(gl,vs,fs,pending){
 const index=pending?.findIndex(p=>p.vs===vs&&p.fs===fs)??-1;
 const handle=index<0?link(gl,vs,fs):pending.splice(index,1)[0].handle;
 try{
  if(!gl.getProgramParameter(handle,gl.LINK_STATUS)){
   const errors=(gl.getAttachedShaders(handle)||[]).map(shader=>gl.getShaderInfoLog(shader)).filter(Boolean);
   throw Error([...errors,gl.getProgramInfoLog(handle)].join(' '));
  }
  const result={handle};
  for(let i=0;i<gl.getProgramParameter(handle,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(handle,i).name;
   result[name]=gl.getUniformLocation(handle,name);
  }
  return result;
 }catch(e){gl.deleteProgram(handle);throw e;}
}
// Keep the full vertex precision for the closest buildings and all terrain.
// A distant town is only a few dozen pixels wide. Its largest half-float
// rounding error is well below a pixel. Align both attributes to 8 bytes.
export function townBuffer(geometry){
 const {vertices}=geometry;
 if(typeof Float16Array==='undefined')return geometry;
 const packed=new Float16Array(vertices.length/7*8);
 for(let i=0,j=0;i<vertices.length;i+=7,j+=8){
  packed[j]=vertices[i];packed[j+1]=vertices[i+1];packed[j+2]=vertices[i+2];
  for(let k=0;k<4;k++)packed[j+4+k]=vertices[i+3+k];
 }
 return {...geometry,vertices:packed};
}
// All detail levels of a tree species draw the same visible positions.
// A single stream owns the storage and outlives its vertex arrays.
export function instanceStream(gl,bytes){
 const handle=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,handle);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.DYNAMIC_DRAW);
 return {handle,bytes,
  update(data,length){
   gl.bindBuffer(gl.ARRAY_BUFFER,handle);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,length);
  },
  destroy(){gl.deleteBuffer(handle);}
 };
}
export function upload(gl,{vertices,indices,solidCount=indices.length},stride,instances=null){
 const half=vertices.BYTES_PER_ELEMENT===2;
 const bytes=half?16:stride*4,type=half?gl.HALF_FLOAT:gl.FLOAT;
 if(vertices.byteLength/bytes<65536)indices=new Uint16Array(indices);
 const elementBytes=indices.BYTES_PER_ELEMENT,indexType=elementBytes===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
 const vao=gl.createVertexArray(),v=gl.createBuffer(),i=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,stride===7?3:stride,type,false,bytes,0);
 if(stride===7){gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,type,false,bytes,half?8:12);}
 const total=indices.length;
 if(instances){
  gl.bindBuffer(gl.ARRAY_BUFFER,instances.handle);
  gl.vertexAttribPointer(2,4,gl.FLOAT,false,16,0);gl.enableVertexAttribArray(2);gl.vertexAttribDivisor(2,1);
 }
 gl.bindVertexArray(null);
 return {bytes:vertices.byteLength+indices.byteLength,triangles:indices.length/3,
  shadow(count){gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);},
  repeat(count){gl.bindVertexArray(vao);gl.drawElementsInstanced(gl.TRIANGLES,solidCount,indexType,0,count);},
  render(){gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,solidCount,indexType,0);},
  // Earthen approaches overlap. Blend them behind the houses without
  // writing invisible edges into the depth buffer or the shadow maps.
  ground(){
   if(total===solidCount)return;
   gl.depthMask(false);
   gl.drawElements(gl.TRIANGLES,total-solidCount,indexType,solidCount*elementBytes);
   gl.depthMask(true);
  },
  destroy(){gl.deleteVertexArray(vao);gl.deleteBuffer(v);gl.deleteBuffer(i);}
 };
}
export function bind(gl,unit,texture){
 gl.activeTexture(gl.TEXTURE0+unit);gl.bindSampler(unit,null);gl.bindTexture(gl.TEXTURE_2D,texture);
}
