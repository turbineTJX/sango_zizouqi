export function compareValues(a,b){
 if(a==null||b==null)return a==null?(b==null?0:1):-1;
 return typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),'zh-CN',{numeric:true});
}
export function sortRows(rows,key,direction,value){
 return [...rows].sort((a,b)=>{const av=value(a,key),bv=value(b,key);return av==null||bv==null?compareValues(av,bv):compareValues(av,bv)*(direction==='asc'?1:-1);});
}
