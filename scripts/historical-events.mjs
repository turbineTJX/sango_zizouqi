import {liuRouteEvents} from './liu-route.mjs';
import {coalitionEvents} from './coalition-events.mjs';
// Read-only evidence from one observed campaign. No scenario targets or game imports.
const sun=name=>['孙坚','孙策','孙权'].includes(name);
const cao=name=>name==='曹操',yuan=name=>name==='袁绍';
const central=['陈留','许昌','濮阳','汝南','谯'];
const north=['邺','南皮','平原','中山','蓟'];
const east=['建业','吴','会稽'];
const jing=['新野','襄阳','江陵','江夏','长沙','武昌','武陵','桂阳','零陵'];
const unseen=(name,detail)=>({name,status:'未观测',detail});
const observed=(name,opening,detail)=>({name,status:opening?'开局已有':'发生',detail});

// A faction ID can outlive many successive rulers. Version 1 reports from
// before court succession still contain dated snapshots and transfers.
function rulerHistory({startDay=1,snapshots,changes,rulerChanges}){
 const history=new Map();
 function record(faction,day,name){
  if(!history.has(faction))history.set(faction,[]);
  history.get(faction).push({day,name});
 }
 for(const c of changes){
  record(c.from,c.day,c.previous);
  record(c.to,c.day+1,c.owner);
 }
 for(const snap of snapshots)for(const f of snap.factions)record(f.id,snap.elapsed+startDay,f.name);
 for(const r of rulerChanges??[])record(r.faction,r.day,r.name);
 for(const list of history.values())list.sort((a,b)=>a.day-b.day);
 return (f,day)=>f==='neutral'?'中立':history.get(f)?.findLast(r=>r.day<=day)?.name;
}

function cooperation(saves,lordAt,date,battles,startDay){
 const name='孙刘军事合作',years=[...saves].map(([y,s])=>
  startDay>1&&s.campaign.day===startDay?date(startDay):typeof y==='number'?y+'年':y).join('、');
 const scope=years?'仅核对'+years+'存档时点及留档契约。':'未提供外交存档。';
 const candidates=[],treaties=[];
 const party=(id,day)=>sun(lordAt(id,day))?'孙':lordAt(id,day)==='刘备'?'刘':null;
 for(const s of saves.values()){
  const {day,diplomacy}=s.campaign;
  const cities=new Map(s.cities.map(c=>[c.id,c.name]));
  const aid=[];
  for(const pact of diplomacy?.contracts??[]){
   const {status,signedDay,factions}=pact;
   if(!['signed','completed'].includes(status)||!Number.isInteger(signedDay)||signedDay<startDay||signedDay>day)continue;
   const [a,b]=factions;
   const ruler=id=>lordAt(id,signedDay);
   const direct=party(a,signedDay)&&party(b,signedDay)&&party(a,signedDay)!==party(b,signedDay);
   const sites=factions.map(id=>cities.get(pact.sites?.[id])).filter(Boolean);
   for(const c of pact.clauses){
    if(!['alliance','deploy'].includes(c.kind)||!['active','done','expired','waiting'].includes(c.status))continue;
    if(c.from===c.to||!factions.includes(c.from)||!factions.includes(c.to))continue;
    if(c.kind==='alliance'&&[a,b].some(id=>cao(ruler(id)))&&[a,b].some(id=>yuan(ruler(id)))){
     const enemy=c.enemy&&ruler(c.enemy);
     const against=enemy?'，约定共同应对'+enemy:'';
     const until=c.status==='waiting'?'，待生效':c.untilDay?'，约期至'+date(c.untilDay):'';
     treaties.push({day:signedDay,asOf:day,opening:signedDay===startDay&&(day===startDay||pact.initial),
      text:date(signedDay)+'曹操与袁绍签订同盟'+against+until+'。'});
    }
    if(direct){
     const at=cities.get(c.targetId);
     const action=c.kind==='alliance'?'签订同盟'+(c.status==='waiting'?'（待生效）':''):
      '签订军援约定，由'+ruler(c.from)+'支援'+ruler(c.to)+(at?'，目标为'+at:'')+
      (c.arrivedDay?'，'+date(c.arrivedDay)+'援军抵达':'');
     const sides=ruler(a)+'与'+ruler(b);
     const place=sites.length?'（约定城池为'+sites.join('、')+'）':'';
     let evidence='';
     if(c.kind==='alliance'&&c.enemy&&cao(ruler(c.enemy))){
      evidence='约定共同应对曹操。';
      // A promise is not a battle. Require actual encounters with the
      // named enemy by both signatories while the agreement was in force.
      if(['active','expired'].includes(c.status)&&c.effectiveDay<day){
       const engagements=factions.map(id=>battles.find(b=>b.day>=c.effectiveDay&&b.day<=c.untilDay&&b.day<day&&
        b.sides?.includes(id)&&b.sides.includes(c.enemy)&&b.lords[b.sides.indexOf(id)]===ruler(id)&&
        cao(b.lords[b.sides.indexOf(c.enemy)])));
       if(engagements.every(Boolean))evidence+='生效后双方分别对曹接战，'+engagements.map((b,i)=>
        date(b.day)+ruler(factions[i])+'参加'+(b.name||'战斗')).join('，')+'。分开统计，不能据此认定联军会战。';
      }
     }
     candidates.push({day:signedDay,asOf:day,opening:signedDay===startDay&&(day===startDay||pact.initial),
      text:date(signedDay)+sides+action+place+'。'+evidence});
    }else if(c.kind==='deploy'&&party(c.from,day)&&!party(c.to,day)&&c.enemy&&status==='signed'&&
     c.status==='active'&&c.arrivedDay<=day&&c.effectiveDay<=day&&c.untilDay>=day){
     aid.push(c);
    }
   }
  }
  // Separate aid contracts only demonstrate joint support if both forces
  // are actually on station in the same save, for the same ally and enemy.
  for(const a of aid.filter(c=>party(c.from,day)==='孙')){
   const b=aid.find(c=>party(c.from,day)==='刘'&&c.to===a.to&&c.enemy===a.enemy);
   if(!b)continue;
   const who=c=>lordAt(c.from,day)+'（'+(cities.get(c.targetId)??c.targetId)+'）';
   candidates.push({day,opening:day===startDay,text:date(day)+who(a)+'与'+who(b)+'均在援助'+
    (lordAt(a.to,day)??a.to)+'，共同应对'+(lordAt(a.enemy,day)??a.enemy)+'。未据此认定结盟。'});
  }
 }
 function earliest(label,rows,missing){
  const first=rows.sort((a,b)=>a.day-b.day||(b.asOf??b.day)-(a.asOf??a.day))[0];
  return first?observed(label,first.opening,first.text+scope):unseen(label,missing+scope);
 }
 return [earliest(name,candidates,'未见孙氏与刘备签订同盟、军援约定，或同期援助同一方抵御同一敌手。'),
  earliest('曹袁同盟',treaties,'未见曹操与袁绍签订同盟的契约。')];
}

export function historicalEvents(report,saves){
 const {start,startDay=1,elapsed,snapshots,changes,battles}=report;
 // Campaign days count from January 1. Elapsed days count from the opening.
 const date=day=>{
  const n=day-1;
  return (start+Math.floor(n/360))+'年'+(1+Math.floor(n%360/30))+'月'+(1+n%30)+'日';
 };
 const lordAt=rulerHistory(report);
 const owners=new Map((saves.get(start)?.cities??[]).map(c=>[c.name,c.owner]));
 const opening=Object.fromEntries([...owners].map(([name,id])=>[name,lordAt(id,startDay)]));
 Object.assign(opening,snapshots[0].cities);
 const places={...opening},checks=[];
 let next=0;
 for(const snap of snapshots){
  const day=startDay+snap.elapsed;
  if(snap.elapsed&&(day-1)%180)continue;
  // The compact snapshot omits some cities, e.g. 谯 and 中山.
  while(next<changes.length&&changes[next].day<day){
   const c=changes[next++];
   owners.set(c.city,c.to);
  }
  for(const [city,id] of owners)places[city]=lordAt(id,day);
  Object.assign(places,snap.cities);
  const owned=(list,who)=>list.filter(city=>who(places[city]));
  const south=owned(central,cao),hebei=owned(north,yuan);
  const base=south.length>=2&&(south.includes('陈留')||south.includes('许昌'));
  const divided=base&&hebei.length>=2&&hebei.includes('邺');
  // Different rival Sun rulers cannot pool their territories into one seat.
  const ruler=east.map(c=>places[c]).find(n=>sun(n)&&east.filter(c=>places[c]===n).length>=2);
  checks.push({day,base,divided,south,hebei,ruler,east:ruler?owned(east,n=>n===ruler):[]});
 }
 const last=checks.at(-1);
 function foothold(name,key,describe,condition){
  const check=checks.find(c=>c[key]);
  return check?observed(name,check.day===startDay,date(check.day)+'观测到'+describe(check)+'。'):
   unseen(name,'截至'+date(last.day)+'的半年观测中，未见'+condition+'。');
 }
 function takeover(name,sites,who){
  const initial=sites.filter(c=>who(opening[c]));
  const first=changes.find(c=>sites.includes(c.city)&&who(c.owner)&&!who(c.previous));
  if(!initial.length&&!first)return unseen(name,'截至'+date(elapsed+startDay)+'，未见'+(who===cao?'曹操取得':'袁绍取得')+sites.join('、')+'。');
  const city=initial[0]??first.city;
  const evidence=initial.length?date(startDay)+initial.join('、')+'归'+opening[city]:
   date(first.day)+city+'由'+first.previous+'转归'+first.owner;
  const latest=changes.findLast(c=>c.city===city);
  const after=latest&&latest.day>(initial.length?0:first.day)?'。'+date(latest.day)+city+'由'+latest.previous+'转归'+latest.owner:'';
  return observed(name,initial.length>0,evidence+after+'。');
 }
 function combat(pair,other){
  const name=pair+'接战';
  const fights=battles.filter(b=>b.pair===pair&&b.lords.some(cao)&&b.lords.some(other));
  if(!fights.length)return unseen(name,'截至'+date(elapsed+startDay)+'，未见双方接战的战报。');
  const describe=b=>{
   const result=!b.end?'交战中':date(b.end)+(b.winner?b.winner+'胜':'无胜方')+(b.reason?'（'+b.reason+'）':'');
   return date(b.day)+(b.name||'地点未记')+'，'+b.lords.join('与')+'交战，'+b.attacker+'主攻，'+result+'。';
  };
  const results=new Map();
  for(const b of fights){
   const outcome=!b.end?'交战中':b.winner?b.winner+'胜':'无胜方';
   results.set(outcome,(results.get(outcome)??0)+1);
  }
  const tally=fights.length>2?'，'+[...results].map(([result,n])=>result+' '+n+' 场').join('，'):'';
  return observed(name,false,'共 '+fights.length+' 场'+tally+'。'+describe(fights[0])+(fights.length>1?'最近一场为'+describe(fights.at(-1)):''));
 }
 return [
  foothold('曹操立足中原','base',c=>'曹操据'+c.south.join('、'),'曹操在陈留、许昌、濮阳、汝南、谯中占两城且有陈留或许昌'),
  takeover('袁绍取邺',['邺'],yuan),
  foothold('曹袁分据中原河北','divided',c=>'曹操据'+c.south.join('、')+'，袁绍据'+c.hebei.join('、'),
   '曹操立足中原且袁绍同时据邺及另一座河北主城'),
  combat('曹袁',yuan),
  foothold('孙氏据江东','ruler',c=>c.ruler+'据'+c.east.join('、'),'孙氏同一主君在建业、吴、会稽中占两城'),
  takeover('曹军南下荆州',jing,cao),
  ...cooperation(saves,lordAt,date,battles,startDay),
  combat('曹孙',sun),
  combat('曹刘',name=>name==='刘备'),
  ...liuRouteEvents(report,saves,date,lordAt),
  ...(report.rulerChanges?.length?[observed('主君更替',false,'按首次观测的清晨记录。'+
   report.rulerChanges.map(r=>date(r.day)+'，'+r.previous+' → '+r.name+'。').join(''))]:[]),
  ...coalitionEvents(report,date)
 ];
}
