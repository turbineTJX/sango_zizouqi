import {TREASURE_DESIGNS} from '../data/design/treasures.mjs';
import {treasureOrigin} from '../data/design/treasure-origins.mjs';
import {FIELD_BONDS,FIELD_PARTNERS,fieldBondGrade} from '../data/design/field-bonds.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spearMoves,disarmMoves,currentEffects,branchTeams} from './bond-proposal-rules.mjs';
import {COMBAT_TACTICS} from '../data/design/s11-signatures.mjs';
import {MOVES} from '../data/design/battle-branches.mjs';
import {EXPANDED_TACTICS} from '../expanded-tactics.mjs';
import {OFFICER_CATALOG,REGIONAL_ART_CATALOG} from './officer-art-roster.mjs';
import {BUILTIN_SCENARIOS,NATIONAL_FACTIONS,nationalPersonnel,nationalRoster,nationalWorld} from '../national-scenarios.mjs';

const file=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(file(name),'utf8').replaceAll('\r','');
const doc=read('../docs/战场羁绊与武将收集.md');
function rows(heading){
  return doc.split(heading+'\n')[1].split(/\n#{1,6} /)[0].split('\n').filter(l=>l.startsWith('| ')&&!l.startsWith('| ---')).slice(1)
    .map(l=>l.slice(1,-1).split('|').map(t=>t.trim()));
}
const lists=rows('## 名单怎样分');
const forms={骑将:'骑兵',水将:'舰船',弓将:'弓弩',枪将:'枪兵',戟将:'戟兵',攻坚:'器械'};
const defaults={spear:'枪兵',cavalry:'骑兵',archer:'弓弩',halberd:'戟兵'};
// Reserve all tactic titles, including unassigned library entries. Check
// names only: a description is free to name a tactic that receives the bonus.
const tacticNames=new Set([
  ...Object.values(COMBAT_TACTICS).map(t=>t.name),
  ...Object.values(EXPANDED_TACTICS).map(t=>t.name),
  ...Object.values(MOVES).flatMap(t=>[t.name,t.advanced]),
].map(name=>name.normalize('NFKC').trim()));
const categories=rows('## 羁绊怎么选').map(([link,names])=>{
  const category=link.match(/^\[([^\]]+)\]/)[1];
  const entries=rows('### '+category);
  assert(entries.length>0,category);
  assert.deepEqual(entries.map(r=>r[0]),names.split('、'),category+' 索引不一致');
  return entries.map(([name,two,three,four,five,six,plan,counter])=>{
    assert(/^\p{Script=Han}{2}$/u.test(name),name+' 须用两个汉字');
    assert(!tacticNames.has(name.normalize('NFKC')),name+' 与战法同名');
    const [,limit,,,,hint]=lists.find(r=>r[0]===name);
    const cap=Number(limit);
    assert([4,5,6].includes(cap)&&plan&&counter&&hint,name);
    const actions=[two,three,four,five,six];
    assert(two!==three&&[two,three].every(s=>/[0-9]/.test(s)),name+' 低档应有可比较的直接收益');
    assert(actions.every((v,j)=>j+2<=cap ? v && v!=='—' : v==='—'),name+' 档位不全');
    return {category,name,plan,cap,actions:actions.slice(0,cap-1),counter,hint,form:forms[name]};
  });
});
assert.deepEqual(categories.map(c=>c[0].category),['支援','兵科','谋略','武技','统御','风水','协力']);
const groups=categories.flat();
assert.deepEqual(groups.filter(g=>g.category==='兵科').map(g=>g.name),Object.keys(forms));
assert.deepEqual(lists.map(l=>l[0]),groups.map(g=>g.name));
assert.equal(new Set(groups.map(g=>g.name)).size,46);
const scenarios=BUILTIN_SCENARIOS.filter(s=>!s.series).map(({id,name,year,kind,factions})=>{
  const {cities}=nationalWorld(id),roster=nationalRoster(id,cities);
  const serving=new Map(roster.map(o=>[o.id,o.faction]));
  assert.deepEqual(new Set(serving.values()),new Set(factions),name+' 需逐一统计可选势力');
  const opening=Object.fromEntries(nationalPersonnel(id,cities).map(o=>[o.id,
    serving.has(o.id)?NATIONAL_FACTIONS[serving.get(o.id)].name:o.state==='free'&&o.freeDate.year<=year?'在野':
      ['free','serving'].includes(o.state)?'待登场':'缺席']));
  return {name,year,kind,opening,factions:factions.map(f=>NATIONAL_FACTIONS[f].name)};
});
const live=Object.entries(FIELD_BONDS);
assert.deepEqual(groups.map(g=>[g.name,g.category,g.actions]),live.map(([,d])=>[d.name,d.group,d.actions]));
const portraits=JSON.parse(read('../art/playtest/manifest.json')).public.portraits;
const originalArt=JSON.parse(read('../assets/officers/manifest.json')).officers;
const assignments=new Map([...Object.entries(BOND_ASSIGNMENTS),...REGIONAL_ART_CATALOG.map(o=>[o.id,o.bonds])]);
const namesById=new Map(OFFICER_CATALOG.map(o=>[o.id,o.name+(OFFICER_CATALOG.some(other=>other!==o&&other.name===o.name)?'（'+(o.serial?'地方':o.sourceId)+'）':'')]));
const people={};
for(const [key,,threes,twos,ones] of lists)for(const [names,points] of [[threes,3],[twos,2],[ones,1]])for(const name of names.split('、')){
  if(name==='—')continue;
  const matches=OFFICER_CATALOG.filter(o=>namesById.get(o.id)===name);
  assert.equal(matches.length,1,name);
  const [o]=matches;
  const portrait=portraits[o.id]?.replace('/local-art/','art/playtest/')??originalArt[o.id]?.neutral?.url;
  assert(portrait&&existsSync(file('../'+portrait)),name);
  const grade={枪将:o.aptitudes.spear,戟将:o.aptitudes.halberd,骑将:o.aptitudes.cavalry,弓将:o.aptitudes.archer,
    水将:o.aptitudes.ship,攻坚:o.source?.machineLv}[key];
  if(name==='太史慈'&&key==='戟将')assert.equal(grade,1,'太史慈的戟兵适性与图谱不符');
  else if(forms[key])assert(grade>=2,name+' '+key+' 适性须与表内说明相符');
  const alias=({甄氏:'甄宓 甄姬',蔡琰:'蔡文姬',马云𫘧:'马云騄',曲义:'麴义 鞠义',田予:'田豫',朱俊:'朱儁'})[name];
  const p=people[name]??={id:o.id,name,portrait,standard:defaults[o.type],spear:spearMoves(o.id),search:[name,o.courtesy,alias,...(o.aliases||[])].filter(Boolean).join(' '),
    opening:scenarios.map(s=>s.opening[o.id]),points:{}};
  assert(p.standard,name+' 默认兵种');
  assert(p.opening.every(Boolean)&&p.opening.some(label=>label!=='缺席'),name);
  assert(!p.points[key],name+' 重复分配 '+key);
  p.points[key]=points;
  const values=Object.values(p.points);
  assert(values.length<=4&&values.filter(v=>v>=2).length<=2&&values.filter(v=>v===3).length<=1,name+' 兼长数量或点数不符');
}
for(const [key,points] of assignments){
 const name=namesById.get(key);
 assert.deepEqual(people[name]?.id===key?people[name].points:{},Object.fromEntries(Object.entries(points).map(([id,n])=>[FIELD_BONDS[id].name,n])),name+' 试搭与战斗点数不一致');
}
const holderIds=new Set(Object.values(people).map(p=>p.id));
assert.equal(holderIds.size,Object.keys(people).length);
for(const s of scenarios)for(const [id,place] of Object.entries(s.opening)){
 if(place!=='缺席')assert(holderIds.has(id),s.name+' 可登场人物缺少羁绊 '+id);
}
for(const [name,points] of Object.entries({貂蝉:{倾国:2},大乔:{倾国:1,音律:1},小乔:{倾国:1,音律:1},甄氏:{倾国:1},蔡琰:{音律:2}}))
  assert.deepEqual(people[name].points,points,name);

for(const person of Object.values(people)){
  person.points=Object.fromEntries(Object.entries(person.points).sort(([,a],[,b])=>b-a));
}
for(const [name,points,source,play] of rows('### 代表武将')){
  const p=people[name];
  assert(p&&source&&play&&!p.source,name+' 取材说明');
  const labels=points.split('、');
  assert.deepEqual(Object.entries(p.points).map(([k,v])=>k+' '+v).sort(),labels.slice().sort(),name+' 点数表与名单不符');
  p.points=Object.fromEntries(labels.map(t=>[t.split(' ')[0],Number(t.split(' ')[1])]));
  Object.assign(p,{source,play});
}
// Shared by the offline diagram and the checks below. Only the selected field
// units count. A carried siege weapon does not replace a land unit’s branch.
function fieldOfficer(person,form=person.standard){
  return {name:person.name,form,points:person.points};
}
function beneficiaries(group,team){
  if(!group.form)return [];
  return team.filter(u=>group.form==='器械'?u.form.endsWith('携械'):u.form.startsWith(group.form)).map(u=>u.name);
}
// Recruitment statistics describe the native roster. The interactive lineup
// also includes partner points, once for each distinct ally on the field.
function measure(key,team){
  const {cap,partners:links}=groups.find(g=>g.name===key);
  const holders=new Map(team.filter(u=>u.points[key]).map(u=>[u.name,u.points[key]]));
  const peers=new Set();
  for(const [lead,partners] of Object.entries(links||{})){
    if(holders.has(lead))for(const n of partners)if(team.some(u=>u.name===n))peers.add(n);
  }
  const total=Array.from(holders.values()).reduce((a,b)=>a+b,0)+peers.size;
  const rank=total<2?0:Math.min(cap,total);
  return {total,rank,size:holders.size,cap,full:rank===cap};
}
const landForms=Object.values(forms).filter(f=>!['舰船','器械'].includes(f));
const options=[...landForms,'舰船',...landForms.map(f=>f+'携械')];
const result=(key,names)=>measure(key,names.map(n=>people[n]));
function minTeams(key,cap){
  const candidates=Object.values(people).filter(p=>p.points[key]);
  const choices=[];
  function visit(chosen,start,sum){
    if(sum>=cap){
      if(chosen.every(p=>sum-p.points[key]<cap))choices.push(chosen.map(p=>p.name));
      return;
    }
    for(let i=start;i<candidates.length;i++)visit([...chosen,candidates[i]],i+1,sum+candidates[i].points[key]);
  }
  visit([],0,0);return choices;
}
// Enumerate the small exclusive groups. The larger groups only need examples
// with a specialist, without the lead, and with one-point officers alone.
function tryLineup(name,pool){
  const chosen=[];
  for(const p of pool){
    chosen.push(p);
    if(measure(name,chosen).full||chosen.length===6)break;
  }
  return chosen.map(p=>p.name);
}
const exclusive={倾国:'貂蝉',音律:'蔡琰',巾帼:'吕玲绮',仁心:'吴国太',巧匠:'黄月英',奇策:'庞统',毒士:'贾诩',明镜:'辛宪英'};
for(const group of groups){
  const {name,cap,actions}=group;
  assert.deepEqual(currentEffects(actions,0),[]);
  for(let rank=2;rank<=cap;rank++){
    const active=currentEffects(actions,rank);
    assert.deepEqual(active,rank<4?[actions[rank-2]]:[actions[1],actions[rank-2]]);
    assert(active.every(Boolean));
  }
  const all=Object.values(people).filter(p=>p.points[name]).sort((a,b)=>b.points[name]-a.points[name]);
  group.holders=lists.find(row=>row[0]===name).slice(2,5).flatMap(v=>v==='—'?[]:v.split('、'));
  const best=all[0],single=all.at(-1);
  group.lead=best.name;
  if(exclusive[name]){
    group.required=exclusive[name];
    assert.deepEqual(all.map(p=>p.points[name]),[2,1,1,1],name);
    assert.equal(best.name,group.required);
    assert.equal(measure(name,all.slice(1)).rank,3);
    group.teams=minTeams(name,cap);
    assert.equal(group.teams.length,3);
    assert(group.teams.every(ns=>ns.includes(group.required)));
  }else if(all.filter(p=>p.points[name]===1).length<cap){
    group.teams=minTeams(name,cap);
    assert(group.teams.length>0&&group.teams.every(ns=>ns.some(n=>people[n].points[name]>=2)),name);
  }else{
    group.teams=[all,all.slice(1),all.filter(p=>p.points[name]===1)].map(pool=>tryLineup(name,pool));
  }
  const indispensable=all.filter(p=>!measure(name,all.filter(q=>q!==p)).full).map(p=>p.name);
  assert.deepEqual(indispensable,group.required?[group.required]:[],name+' 非预期的唯一关键人');
  group.openings=scenarios.map((_,i)=>{
    const available=all.filter(p=>!['缺席','待登场'].includes(p.opening[i]));
    const lineup=tryLineup(name,available);
    assert.equal(result(name,lineup).rank,measure(name,available).rank);
    return lineup;
  });
  for(const names of group.teams){
    assert(names.length<=6&&result(name,names).full,name);
    for(const removed of names)assert(!result(name,names.filter(n=>n!==removed)).full,name);
    const units=names.map(n=>fieldOfficer(people[n]));
    assert(measure(name,units).full,name);
    for(const form of options){
      const changed=names.map(n=>fieldOfficer(people[n],form));
      assert.deepEqual(measure(name,changed),measure(name,units),name+' 不受换兵影响');
      const matching=form===group.form||form.endsWith('携械')&&[form.slice(0,2),'器械'].includes(group.form);
      assert.deepEqual(beneficiaries(group,changed),matching?names:[]);
    }
  }
  for(const p of all)assert.equal(result(name,[p.name,p.name]).rank,p.points[name]>=2?p.points[name]:0,'同一人不能重复计点');
  for(let i=2;i<=3;i++)assert.equal(measure(name,all.slice(-i)).rank,i);
  assert.equal(measure(name,[best,single]).rank,best.points[name]+1);
  if(cap===6)assert.equal(measure(name,all.slice(0,2)).full,false);
  // Retain one actual lineup per attainable score and size, including solo ranks.
  const scores=Array.from({length:7},()=>new Map());
  scores[0].set(0,[]);
  for(const p of all)for(let count=6;count>0;count--){
    for(const [sum,ns] of scores[count-1]){
      const next=sum+p.points[name];
      if(next<=cap)scores[count].set(next,[...ns,p.name]);
    }
  }
  for(let i=2;i<=cap;i++)assert(scores.slice(1).some(s=>s.has(i)&&result(name,s.get(i)).rank===i),name+' 缺少 '+i+' 点阵容');
}
assert.equal(result('猛将',['吕布','张飞']).rank,4);
assert(result('猛将',['吕布','关羽']).full);
assert(result('猛将',['关羽','张飞','黄忠','典韦']).full);
assert.equal(result('倾国',['貂蝉']).rank,2);
assert.equal(result('倾国',['小乔','大乔','甄氏']).rank,3);
const both=['貂蝉','小乔','大乔','蔡琰'];
assert.equal(result('倾国',both).rank,4);
assert.equal(result('音律',both).rank,4);
for(const row of rows('## 先试这几手')){
  const names=row[0].split('、').map(n=>n==='甄宓'?'甄氏':n);
  for(const [i,k] of ['倾国','音律'].entries())assert.equal(result(k,names).total,Number(row[i+1]),row[0]);
}
for(const [names,expected] of [
  [['貂蝉','大乔','小乔','蔡琰','吕布','关羽'],{倾国:4,音律:4,猛将:5}],
  [['吕玲绮','孙尚香','马云𫘧','黄忠','严颜'],{巾帼:4,弓将:6,骑将:3,宿将:2}],
  [['吕玲绮','孙尚香','马云𫘧','黄忠','赵云'],{巾帼:4,弓将:5,骑将:4}],
  [['诸葛亮','庞统','郭嘉','法正'],{谋主:5,奇策:4,东风:2}],
  [['诸葛亮','庞统','贾诩','法正','李儒','程昱'],{谋主:5,奇策:3,毒士:4}],
  [['黄忠','孙尚香','曹性'],{弓将:6}],
  [['张飞','赵云','关平'],{枪将:6}],
  [['庞统','郭嘉','司马懿'],{谋主:5}],
  [['庞统','郭嘉','法正'],{奇策:4}],
  [['庞统','皇甫嵩','周瑜'],{东风:5}],
  [['黄月英','诸葛亮','刘晔','高顺','马钧'],{巧匠:4,攻坚:5}],
  [['黄月英','诸葛亮','刘晔','高顺','荀彧'],{巧匠:4,攻坚:4,王佐:5}],
  [['曹操','刘备'],{枭雄:5}],
  [['曹操','袁绍','孙权'],{枭雄:5}],
  [['周瑜','陆逊','甘宁','蔡琰','小乔'],{水将:6,东风:5,音律:4}],
  [['曹操','诸葛亮'],{谋主:5,枭雄:3,王佐:2}],
  [['张辽','甘宁'],{奇兵:4,先锋:2}],
  [['赵云','关羽','张飞'],{枪将:6,猛将:3,斗将:3,血路:2}]
]){
  const units=names.map(n=>fieldOfficer(people[n]));
  for(const [key,rank] of Object.entries(expected))assert.equal(measure(key,units).rank,rank,names+' '+key);
}
// All ranks must remain stable when the unit doing the work and the officers
// contributing points are disjoint. An empty target list is not a downgrade.
for(const g of groups.filter(g=>g.form)){
  const providers=g.teams[0].map(n=>fieldOfficer(people[n],g.form==='枪兵'?'骑兵':'枪兵'));
  const other=Object.values(people).find(p=>!p.points[g.name]);
  const field=[...providers,fieldOfficer(other,g.name==='攻坚'?'枪兵携械':g.form)];
  assert.deepEqual(beneficiaries(g,field),[other.name]);
  assert.deepEqual(beneficiaries(g,providers),[]);
  assert.deepEqual(measure(g.name,providers),measure(g.name,field));
}
const spears=groups.find(g=>g.name==='枪将');
const flank=[fieldOfficer(people.赵云,'骑兵'),fieldOfficer(people.关平,'骑兵')];
assert.equal(result('枪将',['陈到','关平','许褚']).rank,2);
assert.equal(result('枪将',['张飞','关平','许褚']).rank,3);
assert.equal(measure('枪将',flank).rank,4);
assert.deepEqual(beneficiaries(spears,flank),[]);
const guard=[...flank,fieldOfficer(people.许褚,'枪兵')];
assert.equal(measure('枪将',guard).rank,4);
assert.deepEqual(beneficiaries(spears,guard),['许褚']);
assert.equal(measure('枪将',guard.slice(1)).rank,0);
const equipped=guard.map(u=>u.name==='许褚'?{...u,form:'枪兵携械'}:u);
for(const name of ['枪将','攻坚'])assert.deepEqual(beneficiaries(groups.find(g=>g.name===name),equipped),['许褚']);
// At four points a single non-holder commanding spearmen already benefits.
for(const [names,expected] of [
  [['赵云','关平','许褚'],['震喝']],
  [['赵云','张飞','许褚'],['震喝','突刺']],
  [['赵云','张飞','许褚','关平'],['震喝','突刺','护阵']]
]){
  const {rank}=result('枪将',names);
  assert.equal(rank,expected.length+3);
  const enabled=disarmMoves(people.许褚.spear,rank);
  assert.deepEqual(enabled.map(t=>t.name),expected);
  const row=rows('## 枪将从承伤到控场').find(([level])=>Number(level)===rank);
  assert.deepEqual(row[3].replace(/（.*?）/gu,'').split('、'),expected);
}
assert.deepEqual(disarmMoves(people.张飞.spear,4).map(m=>m.name),['怒喝']);
assert.deepEqual(disarmMoves(people.赵云.spear,4),[]);
assert.deepEqual(disarmMoves(people.赵云.spear,6).map(m=>m.name).sort(),['整队','护阵','突刺','进军'].sort());
assert(spears.actions.slice(2).every(t=>t.includes('一次缴械')));
assert.deepEqual([4,5,6].map(limit=>groups.filter(g=>g.cap===limit).length),[29,11,6]);
for(const p of Object.values(people)){
  assert(p.spear.length>0&&p.spear.every(m=>[1,2,3].includes(m.tier)));
  assert.deepEqual(disarmMoves(p.spear,3),[]);
  assert.deepEqual(disarmMoves(p.spear,6),p.spear);
}
const beauty=groups.find(g=>g.name==='倾国');
assert(!beauty.form&&beauty.actions.every(s=>!/[弓弩箭]|射程|射界|相邻|接力/.test(s)));
for(const form of options){
  const team=['貂蝉','大乔','小乔'].map(n=>fieldOfficer(people[n],form));
  assert.equal(measure('倾国',team).rank,4);
  assert.equal(measure('音律',team).rank,2);
}
// Check opening availability before optional partner points are added. Each of
// these relics fits on a separate field unit, including a non-native wearer.
for(const [name,base,boosted,names] of rows('### 宝物能补多少缺口')){
 const group=groups.find(g=>g.name===name);
 const items=Object.entries(TREASURE_DESIGNS).filter(([,d])=>d.kind==='bond'&&FIELD_BONDS[d.bondId].name===name);
 assert.deepEqual(items.map(([,d])=>d.name).sort(),names.split('、').sort(),name);
 assert(items.length<=6&&items.every(([,d])=>d.bonus===1));
 let natural=0,equipped=0;
 for(const [i,s] of scenarios.entries()){
  if(s.kind==='fictional')continue;
  const team=group.holders.map(n=>people[n]).filter(p=>!['缺席','待登场'].includes(p.opening[i]));
  if(group.required&&!team.some(p=>p.name===group.required))continue;
  const points=team.map(p=>p.points[name]).sort((a,b)=>b-a).slice(0,6).reduce((a,b)=>a+b,0);
  if(points>=group.cap)natural++;
  if(points+items.filter(([id])=>!treasureOrigin(id,s).absent).length>=group.cap)equipped++;
 }
 assert.deepEqual([natural,equipped],[Number(base),Number(boosted)],name+' 宝物补点可达性');
}
const stats=scenarios.map(({name,year,factions},i)=>{
  const openings=factions.map(f=>Object.values(people).filter(p=>p.opening[i]===f));
  const available=Object.values(people).filter(p=>!['缺席','待登场'].includes(p.opening[i]));
  const count=check=>openings.filter(team=>groups.some(g=>check(measure(g.name,team)))).length;
  return {name,year,factions:factions.length,basic:count(m=>m.rank>=2),full:count(m=>m.full),
    beauty:measure('倾国',available).rank,music:measure('音律',available).rank,
    both:both.every(n=>available.includes(people[n]))};
});
function missingHolders(key,i,rank){
  const {holders,cap}=groups.find(g=>g.name===key);
  if(rank===cap)return '能';
  const missing=holders.filter(n=>people[n].opening[i]==='缺席');
  const future=holders.filter(n=>people[n].opening[i]==='待登场');
  if(missing.length===holders.length)return '全员缺席';
  if(future.length===holders.length)return '全员待登场';
  const names=ns=>ns.join('、').replace(/小乔、大乔|大乔、小乔/,'两乔');
  return [missing.length?'缺'+names(missing):'',future.length?names(future)+'待登场':''].filter(Boolean).join('，');
}
assert.deepEqual(rows('### 收集可达性'),
  stats.map((s,i)=>[s.year+' 年 '+s.name,s.basic+' / '+s.factions,s.full+' / '+s.factions,
    missingHolders('倾国',i,s.beauty),missingHolders('音律',i,s.music)]),'剧本覆盖表需要核对');
for(const s of stats)assert.equal(s.basic,s.factions,s.name+' 有势力缺少基础羁绊');
const roster=Object.values(people),pairs=roster.filter(p=>Object.keys(p.points).length===2).length;
const counts=[1,2,3,4].map(count=>roster.filter(p=>Object.keys(p.points).length===count).length);
const leads=roster.filter(p=>Object.values(p.points).includes(3)).length;
const sum=k=>stats.reduce((t,s)=>t+s[k],0);
assert(doc.includes(`${roster.length} 名持有者中，${pairs} 人各带两项，${counts[2]} 人各带三项，${counts[3]} 人各带四项，${leads} 人各持一项 3 点`),'人选统计需要核对');
assert(doc.includes(`${sum('factions')} 个势力开局中，${sum('basic')} 个能凑出基础档，${sum('full')} 个`),'开局统计需要核对');
// Cost estimates use a six-person field, not all officers owned by a faction.
// The shortest teams are unordered and include over-cap teams. Keep the
// internal tier in these checks, never in the player-facing preview.
const branches=rows('## 五种兵科放在同一档');
const branchesByName=new Map(branches.map(r=>[r[0],r]));
assert.deepEqual([...branchesByName.keys()],['骑将','水将','弓将','枪将','戟将']);
const classifications=rows('### 内部分级');
const classOf=new Map(classifications.flatMap(([grade,count,,,names])=>{
  const members=names.split('、');
  assert.equal(members.length,+count,grade);
  return members.map(name=>[name,grade]);
}));
assert.deepEqual(classifications.map(r=>[r[0],r[1]]),[['B','16'],['A','6'],['S','8'],['C','16']]);
assert.equal(classOf.size,46);
function recruitment(name,cap){
  const ranked=Object.values(people).filter(p=>p.points[name]).sort((a,b)=>b.points[name]-a.points[name]);
  const needed=tryLineup(name,ranked).length;
  function count(start,left,total){
    if(!left)return Number(total>=cap);
    let amount=0;
    for(let j=start;j<=ranked.length-left;j++)amount+=count(j+1,left-1,total+ranked[j].points[name]);
    return amount;
  }
  const ways=count(0,needed,0),costs=[0,0,0,0];
  // Holding the number of recruits fixed, taking the strongest own and
  // outside officers is an upper bound and a realizable choice.
  for(const [i,s] of scenarios.entries()){
    const present=ranked.filter(p=>!['缺席','待登场'].includes(p.opening[i]));
    for(const f of s.factions){
      const own=present.filter(p=>p.opening[i]===f);
      const other=present.filter(p=>p.opening[i]!==f);
      let found=false;
      for(let n=0;n<=Math.min(6,other.length);n++){
        if(measure(name,[...own.slice(0,6-n),...other.slice(0,n)]).full){
          costs[Math.min(n,2)]++;found=true;break;
        }
      }
      if(!found)costs[3]++;
    }
  }
  return {needed,ways,costs};
}
const checks=groups.map(group=>{
  const {name,cap,required}=group;
  const {needed,ways,costs}=recruitment(name,cap);
  const [ready]=costs;
  const gaps=scenarios.filter((s,i)=>!result(name,group.openings[i]).full);
  assert(gaps.every(s=>s.kind==='historical'),name+' 跨年代剧本应可凑满');
  assert.equal(gaps.reduce((n,s)=>n+s.factions.length,0),costs[3],name+' 全图不足的势力数');
  assert.equal(costs.reduce((total,n)=>total+n,0),sum('factions'),name+' 收集门槛应覆盖所有势力');
  const branch=branchesByName.get(name);
  if(branch){
    const points=Object.values(people).map(p=>p.points[name]);
    assert.deepEqual([cap,...[3,2,1].map(v=>points.filter(p=>p===v).length),needed,ways],[6,1,5,22,3,130],name);
    const row=lists.find(r=>r[0]===name);
    assert.deepEqual(branch.slice(1,4),[row[2],row[3].replace('马云𫘧','马云騄'),ready+' / '+sum('factions')],name);
    assert.equal(branch[5],gaps.map(s=>s.name).join('、')||'无',name+' 需要核对全图不足的剧本');
    assert.deepEqual(branchTeams[name].map(n=>people[n].points[name]),[3,2,1],name+' 三人示例');
    group.special=branch[4];
  }
  const grade=group.category==='协力'?'C':required?'S':branch||ready<=4?'A':'B';
  assert.equal(fieldBondGrade(live.find(([,d])=>d.name===name)[0]),grade,name);
  assert.equal(classOf.get(name),grade,name+' 需要重新评估收集成本');
  return [name,grade,needed,ways,...costs].map(String);
});
assert.deepEqual(rows('### 各项收集门槛'),checks,'请重新核对最少席位、搭法和 '+sum('factions')+' 个开局');
const personName=id=>namesById.get(id);
for(const [key,links] of Object.entries(FIELD_PARTNERS)){
  const group=groups.find(g=>g.name===FIELD_BONDS[key].name);
  group.partners=Object.fromEntries(Object.entries(links).map(([id,names])=>[personName(id),names.map(personName)]));
  for(const [lead,others] of Object.entries(group.partners)){
    assert(people[lead].points[group.name]&&others.every(n=>people[n]),lead);
    group.holders.push(...others.filter(n=>!group.holders.includes(n)));
  }
}
assert.equal(result('倾国',['吕布','陈宫','貂蝉']).full,false);
assert.equal(result('倾国',['吕布','陈宫','貂蝉','甄氏']).rank,3);
assert(result('倾国',['大乔','小乔','貂蝉']).full);
for(const [key,n] of Object.entries({猛将:5,奇兵:3,攻坚:4,倾国:2}))assert.equal(result(key,['吕布','张辽','貂蝉','高顺','陈宫']).rank,n,key);
const data={groups,people,branchTeams,forms:options,scenarios:scenarios.map(({name,year,factions})=>({name,year,factions}))};
const html=read('bond-scenes.template.html')
  .replace('/*BOND_SCENES*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('/*MEASURE*/',()=>[fieldOfficer,beneficiaries,measure,disarmMoves,currentEffects].map(f=>f.toString().replaceAll('\r','')).join('\n'));
const output='../docs/战场羁绊图谱.html';
if(process.argv.includes('--check'))assert(read(output)===html,'羁绊图谱需重新生成');
else writeFileSync(file(output),html);
console.log(JSON.stringify({people:roster.length,pairs,leads,counts,tacticNames:tacticNames.size,
  collection:checks,groups:groups.map(g=>[g.name,Object.values(people).filter(p=>p.points[g.name]).length,g.cap,g.teams?.length]),stats},null,2));
