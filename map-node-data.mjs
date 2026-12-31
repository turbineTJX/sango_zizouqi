// Shared map lookup without importing any rendering modules.
export function mapNode(s,id){return s.cities.find(c=>c.id===id)||s.junctions?.find(c=>c.id===id);}
export function mapNodes(s){return [...s.cities,...(s.junctions||[])];}
export const nodeKindName=n=>n?.citySize==='small'?'府':({port:'港口',gate:'关卡',junction:'府'}[n?.kind]||'城市');
