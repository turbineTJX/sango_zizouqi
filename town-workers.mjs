// Foot positions in unmirrored town coordinates, on the plank decks,
// flagstones and the open approach in front of the arch. No garrison data.
const routes={
 port:[
  [-150,-30,0,0,'lift','#76614b'],
  [-213,-133,39,12,'crate','#506665'],
  [-82,13,85,-35,'sack','#735239'],
  [-52,19,99,66,'pole','#43565a'],
  [102,11,104,56,'crate','#806348'],
  [-85,92,0,0,'lift','#4c5756'],
  [56,-13,56,28,'walk','#755048']
 ],
 gate:[
  [-1,112,-22,-38,'sack','#64503a'],
  [-9,69,8,-36,'walk','#435659'],
  [13,42,0,0,'stand','#664036']
 ],
 pineGorge:[
  [-33,124,-8,-42,'sack','#64503a'],
  [-26,71,19,-38,'walk','#435659'],
  [12,41,0,0,'stand','#664036']
 ]
};

// If a real facility occupies any part of a route, remove that piece of
// ambient activity instead of letting a porter slide over the roof.
function occupied(layout,districts,[x,y,dx,dy]){
 return districts.some(d=>{
  if(!d.level&&!d.project)return false;
  const site=layout.sites[d.key],sx=site.x*(layout.flip?-1:1),sy=site.y;
  const t=Math.min(1,Math.max(0,((sx-x)*dx+(sy-y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x+t*dx-sx,y+t*dy-sy)<site.width*(.43+.04*d.level);
 });
}

function cargo(role){
 if(role==='crate')return `<path fill="#765331" d="M1-10L5-10.6 6-10 6-6.5 2-6 1-7Z"/>
 <path fill="#ae8751" d="M1-10L4.7-10.6 5.9-10 2.4-9.4Z"/>
 <path fill="none" stroke="#453220" stroke-width=".48" d="M2.5-9.5V-6M5-10V-6.5M2-7L6-7.5"/>`;
 if(role==='sack')return `<path fill="#695132" d="M-3-14.6Q1-15.5 2-12L.1-10 -4-8Q-7-11-3-14.6"/>
 <path fill="#b59763" d="M-5-11Q-5-14-2-14.6L.5-13.6 -2-11 -3-9Z"/>
 <path stroke="#d3b780" stroke-width=".6" d="M-4-12L-2-14"/>`;
 if(role==='pole')return `<path fill="none" stroke="#4a341d" stroke-width=".72" d="M-8-11Q-1-13.8 8-11"/>
 ${[-7,7].map(x=>`<g transform="translate(${x} 0)"><path d="M-2-6L0-11 2-6" fill="none" stroke="#55432b" stroke-width=".41"/><path fill="#71502f" d="M-2.4-6H2.4L1.6-3H-1.7Z"/><path d="M-2-5.5H2M-1.6-4.3H1.6" stroke="#b28d56" stroke-width=".57"/></g>`).join('')}`;
 return '';
}

function worker([x,y,dx,dy,role,cloth],i){
 const walk=dx||dy,dir=dx<0?-1:1,step=.32+i%3*.045;
 const stride=Math.hypot(dx,dy*1.4);
 const pace=Math.max(2,Math.round(stride/4.5))*step*2;
 // A path keeps the topknot independent of the map's hoverable circle style.
 const headgear=i%3===1||role==='pole'
  ?'<path d="M-2.6-14.7L.7-16.8 4.2-14.3Q1-12.9-2.6-14.7" fill="#78502d"/><path d="M-2.6-14.7L.7-16.8 3.8-14.4Z" fill="#cda66a"/><path d="M-2-14.7L.7-16.6 .2-14.6Z" fill="#e5ce93"/>'
  :'<path d="M-.8-13Q-1.4-16 1.6-15.6L2.1-14.6 .4-14.5 .1-13Z M-1-15L-1.2-16.4 .2-16.6 .3-15Z" fill="#28231c"/><path d="M-.8-15L1.6-15.1" stroke="#81613b" stroke-width=".36"/>';
 const arm={crate:'M-1-11L.4-7 4-6.6',sack:'M-1-11L1-9 1-12',pole:'M-1-11L2-9 4-12',lift:'M-1-11L2-8 3-5'}[role]||'M-1-11L-1.6-8 -.9-6';
 const scale=.97+i%3*.045;
 return `<g transform="translate(${x} ${y})" data-town-worker="${role}" stroke="none">
 <g class="${walk?'town-walker':role==='lift'?'town-loader':'town-bystander'}" style="--dx:${dx}px;--dy:${dy}px;--trip:${pace}s;--step:${step}s;--start:-${1+i*2.51}s">
  <ellipse cx="2" cy=".2" rx="4.3" ry="1.2" fill="#312615" opacity=".34" transform="rotate(9)"/>
  <ellipse rx="2.2" ry=".77" fill="#1e190f" opacity=".5"/>
  <g transform="scale(${dir*scale} ${scale})"><g class="town-facing">
   <g class="town-leg town-leg-back"><path fill="#332c25" d="M-1-6H1L-.9-1 .2-.4 -2.3-.2Z"/></g>
   <g class="town-leg"><path fill="#51483b" d="M-1-6H1L1.9-3 1.4 0H.1L.2-2.8Z"/><path fill="#28221b" d="M0-1H1.5L2.9.1H0Z"/></g>
   <g class="town-torso"><g transform="rotate(${role==='lift'?22:role==='sack'?13:6} 0 -6)">
    <path fill="#382d22" d="M-2-11L-.3-13 1.8-12 2-9 2.6-5.3 .8-4 -2.7-4.7Z"/>
    <path fill="${cloth}" d="M-2-11.7L0-13 1.9-12 1.4-8.5 2.6-5.5 -.4-4.5 -2.5-5.2 -1.4-8.6Z"/>
    <path fill="#25190f" opacity=".42" d="M.8-12.5L1.9-12 1.4-8.5 2.6-5.5 -.1-4.5 .6-7.6Z"/>
    <path fill="#d3b990" opacity=".35" d="M-1.4-8L-2.2-5.6 -.9-5Z"/>
    <path fill="#d9c3a0" opacity=".73" d="M-1-12.5L1.5-10 0-12.9Z M-1.9-8.9L1.6-8.6 1.7-8-2-8.2Z"/>
    <path fill="#b78458" d="M0-15H1.8L2.2-13.3 1.6-12.6 .1-13Z"/>${headgear}
    ${cargo(role)}
    <g class="${role==='walk'?'town-free-arm':''}" fill="none" stroke-linecap="round">
     <path d="${arm}" stroke="#3c3025" stroke-width="1.8"/>
     <path d="${arm}" stroke="#bd9169" stroke-width="1.05"/>
     <path d="${arm}" stroke="${cloth}" stroke-width="2" stroke-dasharray="3.8 10"/>
     <path d="M-1.55-11l.2 1.8" stroke="#ead1ab" stroke-width=".54" opacity=".55"/>
    </g>
   </g></g>
  </g></g>
 </g></g>`;
}
export function approachWorkers(layout,districts){
 const path=layout.region==='pineGorge'?routes.pineGorge:routes[layout.kind];
 return path.map((route,i)=>occupied(layout,districts,route)?'':worker(route,i)).join('');
}
