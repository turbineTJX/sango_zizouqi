import {FIELD_PARTNERS} from '../data/design/field-bonds.mjs';
// Internal design audit generated from the actual roster, never a second allocation source.
export function bondRosterAudit(d){
 const partners=Object.entries(FIELD_PARTNERS).flatMap(([key,leads])=>Object.entries(leads).map(([lead,peers])=>
  '| '+d.bonds[key].name+' | '+d.officers[lead].name+' | '+peers.map(k=>d.officers[k].name).join('、')+' |'));
 const rows=Object.entries(d.bonds).map(([key,b])=>{
  const all=Object.entries(d.bondAssignments).filter(([,a])=>a[key]).sort((a,c)=>c[1][key]-a[1][key]||a[0].localeCompare(c[0]));let sum=0,n=0;while(sum<b.thresholds.at(-1)&&n<all.length)sum+=all[n++][1][key];
  const names=cap=>all.filter(([,a])=>a[key]===cap).map(([id])=>d.officers[id].name).join('、')||'—';
  const minimum=b.thresholds.map(target=>{let points=0,count=0;while(points<target&&count<all.length)points+=all[count++][1][key];return points>=target?count:'不可达';});
  return `| ${b.name} | ${b.thresholds.join('／')} | ${all.length} | ${names(3)} | ${names(2)} | ${minimum.join('／')} | ${all.slice(0,n).map(([id,a])=>d.officers[id].name+' '+a[key]).join('、')} |`;
 });
 return '## 固定点数与各档难度\n\n在场合计满 2 点即激活，单将也可。原生点数与等级和兵种无关。下表只计原生点数，不计同阵和装备加点。\n\n| 羁绊 | 档位 | 持有人数 | 3点代表 | 2点名单 | 各档至少人数 | 满档理论示例 |\n| --- | --- | --- | --- | --- | --- | --- |\n'+rows.join('\n')+'\n\n## 名将同阵\n\n核心与同伴同时在场，每位同伴另给该项团队合计加 1 点。每人同项最多加一次。\n\n| 羁绊 | 原生持有人 | 同阵同伴 |\n| --- | --- | --- |\n'+partners.join('\n')+'\n\n';
}
