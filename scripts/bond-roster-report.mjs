// Internal design audit generated from the actual roster, never a second allocation source.
export function bondRosterAudit(d){
 const rows=Object.entries(d.bonds).map(([key,b])=>{
  const all=Object.entries(d.bondAssignments).filter(([,a])=>a[key]).sort((a,c)=>c[1][key]-a[1][key]||a[0].localeCompare(c[0]));let sum=0,n=0;while(sum<b.thresholds.at(-1)&&n<all.length)sum+=all[n++][1][key];
  const names=cap=>all.filter(([,a])=>a[key]===cap).map(([id])=>d.officers[id].name).join('、')||'—';
  const minimum=b.thresholds.map(target=>{let points=0,count=0;while(points<target&&count<all.length)points+=all[count++][1][key];return points>=target?Math.max(2,count):'不可达';});
  return `| ${b.name} | ${b.thresholds.join('／')} | ${all.length} | ${names(3)} | ${names(2)} | ${minimum.join('／')} | ${all.slice(0,n).map(([id,a])=>d.officers[id].name+' '+a[key]).join('、')} |`;
 });
 return '## 固定点数与各档难度\n\n至少两名不同持有者实际在场。原生点数与等级和兵种无关。下表按完整武将库计算，不计装备带来的个人加点。\n\n| 羁绊 | 档位 | 持有人数 | 3点代表 | 2点名单 | 各档至少人数 | 满档理论示例 |\n| --- | --- | --- | --- | --- | --- | --- |\n'+rows.join('\n')+'\n\n';
}
