let scope=null;
export function withReadQueries(evaluate){
 if(scope)return evaluate();scope=new WeakMap();
 try{return evaluate();}finally{scope=null;}
}
// Each namespace belongs to one query implementation. Its working maps may contain
// internal lookup tables and must never escape the read-only evaluation.
export function readQueryCache(world,namespace){
 if(!scope)return null;
 let all=scope.get(world);
 if(!all){all=new Map();scope.set(world,all);}
 if(!all.has(namespace))all.set(namespace,new Map());
 return all.get(namespace);
}
// Results must be plain data. Detach them so a caller cannot change another
// candidate's cached result. The world and query inputs remain read-only.
export function cachedRead(world,kind,key,evaluate){
 const values=readQueryCache(world,kind);
 if(!values)return evaluate();
 if(!values.has(key))values.set(key,evaluate());
 return structuredClone(values.get(key));
}
