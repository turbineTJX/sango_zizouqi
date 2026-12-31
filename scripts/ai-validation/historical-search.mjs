// Only this small, value-only surface is visible to a synthesized program.
// No date, lord/city ID, future ownership, RNG, raw utility or battle result.
export const cues=['theatre','region','ties','temperament','province','links','seat'];
const conditions=['ambitious','cautious','loyal','smallDomain'];

export function eligible(input){
  const {historical,committed,choices,current,allowance}=input;
  const origin=choices[current];
  if(!historical || committed || !origin || !origin.safe)return [];
  // Observe from the same staffed post. A different city could consume a
  // worker needed for its own immediate defence or relief shipment.
  const local=choices.map((c,i)=>({...c,i})).filter(c=>c.safe && c.base===origin.base);
  const fastest=Math.min(...local.map(c=>c.days));
  return local.filter(c=>c.days<=fastest+allowance);
}

export function chooseDirection(input,program){
  const legal=eligible(input);
  if(legal.length<2||!legal.some(c=>c.i===input.current))return input.current;
  if(program.when && !conditions.includes(program.when))throw Error('Unknown branch');
  const order=program.when?(input.traits[program.when]?program.yes:program.no):program.order;
  if(!Array.isArray(order)||order.length<1||order.length>3||order.some(c=>!cues.includes(c)))throw Error('Unknown cue');
  // Preserve the normal choice when there is no grounded preference.
  let remaining=legal;
  for(const key of order){
    const best=Math.max(...remaining.map(c=>c.signals[key]));
    if(!Number.isFinite(best))throw Error('Invalid observation');
    if(best>0)remaining=remaining.filter(c=>c.signals[key]===best);
    if(remaining.length===1)return remaining[0].i;
  }
  if(remaining.length===legal.length||remaining.some(c=>c.i===input.current))return input.current;
  return remaining[0].i;
}

export function evaluateDirections(cases,program){
  const rows=cases.map(({year,ruler,input,labels})=>{
    const index=chooseDirection(input,program),prior=input.current;
    const possible=eligible(input).map(c=>c.i);
    const relevant=possible.some(i=>labels.includes(i)) &&
      possible.some(i=>!labels.includes(i)) && possible.includes(prior);
    return {year,ruler,prior,index,relevant,changed:prior!==index,
      valid:index===prior||possible.includes(index),before:labels.includes(prior),after:labels.includes(index)};
  });
  const count=f=>rows.filter(f).length;
  return {total:rows.length,informative:count(r=>r.relevant),unsafe:count(r=>!r.valid),
    current:count(r=>r.relevant&&r.before),matched:count(r=>r.relevant&&r.after),
    gained:count(r=>r.relevant&&!r.before&&r.after),lost:count(r=>r.relevant&&r.before&&!r.after),
    changed:count(r=>r.changed),rows};
}

// Historical agreement is only compared AFTER the independent safety veto.
// No points for a faster trip, a larger army or winning the war.
export const compare=(a,b)=>a.unsafe-b.unsafe||b.matched-a.matched||a.changed-b.changed;
export function synthesizeDirections(cases){
  const orders=cues.filter(a=>a!=='links'&&a!=='seat').flatMap(a=>[[a],...cues.filter(b=>a!==b).map(b=>[a,b])]);
  const best=part=>orders.map(order=>({order,...evaluateDirections(part,{order})})).sort(compare)[0].order;
  const common={order:best(cases)};
  const branches=[];
  for(const when of conditions){
    const yes=cases.filter(c=>c.input.traits[when]),no=cases.filter(c=>!c.input.traits[when]);
    if(Math.min(yes.length,no.length)<3)continue;
    const program={when,yes:best(yes),no:best(no)};
    if(JSON.stringify(program.yes)!==JSON.stringify(program.no))
      branches.push({program,...evaluateDirections(cases,program)});
  }
  const conditional=branches.sort(compare)[0]?.program;
  return [{id:'common',program:common},...(conditional?[{id:'conditional',program:conditional}]:[])];
}
