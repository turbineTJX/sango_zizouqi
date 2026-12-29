// A repeatable draw for a specific event, independent of the order of
// other events. The same world seed and event key give the same draw.
export function fateRoll(s,key){
 let h=s.seed>>>0;
 for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 h^=h>>>16;
 return (Math.imul(h,0x45d9f3b)>>>0)/4294967296;
}
