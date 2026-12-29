// Read only the observed world. A territorial event identifies its ruler,
// never the physical position of the officer or a particular army.
const liu='person-636';
const south=['长沙','武陵','桂阳','零陵'];
const jing=['江陵','襄阳','江夏','武昌','巴陵',...south];
// 汉中 belongs to the map's 益州 province but is outside the 211–215
// western objective. A foothold there alone does not demonstrate 入蜀.
const yi=['永安','涪陵','江州','梓潼','成都'];
const goals=[
 ['刘备据新野',['新野'],1,'新野'],
 ['刘备立足荆州',jing,2,'新野以外的荆州要地至少两处（含主城）'],
 ['刘备据荆南',south,1,'长沙、武陵、桂阳、零陵中的一城'],
 ['刘备入益州',yi,1,'永安、涪陵、江州、梓潼、成都中的一处'],
 ['刘备据益州主城',yi.slice(1),1,'涪陵、江州、梓潼、成都中的一城'],
 ['刘备取成都',['成都'],1,'成都']
];

export function liuRouteEvents(report,saves,date,lordAt){
 const {start,startDay=1,snapshots,changes,rulerChanges=[]}=report;
 const nextMorning=startDay+report.elapsed;
 const owners=new Map((saves.get(start)?.cities??[]).map(c=>[c.name,c.owner]));
 const opening=snapshots.find(s=>!s.elapsed);
 // Sparse old reports can identify an owner from the first transfer, or
 // from a unique opening label. Never infer a faction by its surname.
 for(const c of changes)if(c.day>=startDay&&c.day<nextMorning&&!owners.has(c.city))owners.set(c.city,c.from);
 for(const [city,name] of Object.entries(opening?.cities??{})){
  const matches=opening.factions.filter(f=>f.name===name);
  if(!owners.has(city)&&matches.length===1)owners.set(city,matches[0].id);
 }
 const identities=new Map(),days=new Map([[0,[]]]);
 function identify(f,day,id){
  if(id===undefined)return;
  if(!identities.has(f))identities.set(f,[]);
  identities.get(f).push({day,id});
 }
 for(const snap of snapshots)for(const f of snap.factions)identify(f.id,snap.elapsed+startDay,f.lord);
 for(const r of rulerChanges){
  identify(r.faction,r.day-1,r.previousId);
  identify(r.faction,r.day,r.lord);
 }
 for(const list of identities.values())list.sort((a,b)=>a.day-b.day);
 function isLiu(f,morning){
  const id=identities.get(f)?.findLast(r=>r.day<=morning);
  return id?id.id===liu:lordAt(f,morning)==='刘备';
 }
 for(const c of changes){
  if(c.day<startDay||c.day>=nextMorning||c.from===c.to)continue;
  if(!days.has(c.day))days.set(c.day,[]);
  days.get(c.day).push(c);
 }
 const records=goals.map(([name,sites,min,condition])=>({name,sites,min,condition,
  meets:held=>held.length>=min&&(sites!==jing||held.some(c=>c!=='江夏'&&c!=='巴陵'))}));
 let hanzhong;
 // The observer samples ownership once per completed day. Apply the whole
 // batch before counting distinct cities so a swap never creates a foothold.
 for(const [day,batch] of [...days].sort(([a],[b])=>a-b)){
  const morning=day?day+1:startDay;
  const before=new Map(owners);
  for(const c of batch)if(owners.get(c.city)===c.from)owners.set(c.city,c.to);
  const han=owners.get('汉中');
  if(han&&(!day||before.get('汉中')!==han)&&isLiu(han,morning))hanzhong??=day;
  for(const g of records){
   const held=f=>g.sites.filter(c=>owners.get(c)===f);
   if(!g.first){
    for(const f of new Set(g.sites.map(c=>owners.get(c)))){
     if(!f||f==='neutral'||!isLiu(f,morning))continue;
     const sites=held(f),gains=sites.filter(c=>before.get(c)!==f);
     if(day&&!gains.length)continue;
     g.entry??={day,sites};
     if(!g.meets(sites))continue;
     g.first={day,f,sites};
     break;
    }
   }
   if(!g.first)continue;
   const sites=held(g.first.f);
   const lost=g.first.sites.filter(c=>!sites.includes(c));
   if(lost.length)g.loss??={day,lost};
   if(g.held&&g.meets(g.held)&&!g.meets(sites))g.reversal??=day;
   if(g.held&&!g.meets(g.held)&&g.meets(sites))g.regain={day,sites};
   g.held=sites;
  }
 }
 const end=date(nextMorning);
 return records.map(({name,condition,meets,entry,first,loss,reversal,regain,held,sites:region})=>{
  let prefix=entry&&entry.day!==first?.day?date(entry.day||startDay)+'刘备已据'+entry.sites.join('、')+'。':'';
  if(region===yi&&hanzhong<(first?.day??Infinity))prefix+=date(hanzhong||startDay)+'刘备据汉中，单据汉中不计入蜀。';
  if(!first)return {name,status:'未观测',detail:prefix+'截至'+end+'，未见刘备同时据有'+condition+'。'};
  const {day,f,sites}=first,retained=meets(held);
  const seat=lordAt(f,nextMorning);
  let detail=prefix+date(day||startDay)+(day?'刘备首次据有':'开局刘备已据')+sites.join('、')+'。';
  if(loss)detail+=date(loss.day)+loss.lost.join('、')+'失守。';
  if(reversal&&reversal!==loss?.day)detail+=date(reversal)+'已失去当地立足条件。';
  if(regain)detail+=date(regain.day)+'该势力重据'+regain.sites.join('、')+'。';
  const who=isLiu(f,nextMorning)||!seat?'该势力':'该势力（'+seat+(seat==='君主待立'?'':'继位')+'）';
  detail+='截至'+end+'，'+who+(retained?'仍据'+held.join('、'):held.length?'仅余'+held.join('、'):'已失守')+'。';
  return {name,status:day?'发生':'开局已有',detail};
 });
}
