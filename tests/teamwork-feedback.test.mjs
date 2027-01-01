import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {appendActivityNode} from '../activity-nodes.mjs';
import {TeamworkReader,teamworkFacts,teamworkCard,teamworkReview,harvestTeamwork} from '../teamwork-feedback.mjs';
import {harvestStripMarkup} from '../reward-presentation.mjs';
import {assignDomestic,ACTIONS,setDomesticAutoApprove} from '../domestic.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {peacefulCities} from './helpers/field-campaign.mjs';
const world=()=>newCampaign(37,'guandu-200');
const node=(result,extra={})=>({id:'x',sequence:1,faction:'cao',day:1,cityId:'xuchang',category:'domestic',phase:'complete',officerId:'jia',key:'research',result,...extra});
const survey={cityId:'xuchang',faction:'cao',kind:'survey',day:1,usedDay:11,people:['dun'],amountUsed:12.5,unit:'research'};
const role={officerId:'jia',helperId:'dun',actionKey:'fair',success:true,applied:true,actual:40,mode:'quantity',relationGain:2,productive:true};
const coop=(data={})=>node({...role,...data},{key:'fair',phase:'cooperation'});
const fresh=(s,t)=>appendActivityNode(s,{...t,sourceId:'test:'+s.campaign.activity.nextSequence});

test('实际获益才高亮。协作落空、仓满、未改变结果的把握、纯预估与外方事件不报喜',()=>{
 const s=world();
 assert.deepEqual(teamworkFacts(s,[coop({success:false}),coop({actual:0}),coop({productive:false,mode:'chance'}),
  {...coop(),faction:'sunce'},node({opportunity:'market'}),node({supervision:{points:12,supervisors:[{officerId:'cao'}]}}),
  node({supervision:{grade:{before:'失败',after:'成功'},supervisors:[{officerId:'cao'}]},actual:0,changed:false})]),[]);
 const [r]=teamworkFacts(s,[coop(),coop()]);
 assert.equal(r.gain,'增收 40 金');assert.equal(r.rapport,'渐深');
 assert.match(teamworkCard(r),/夏侯惇.*郭嘉.*举办集市.*增收 40 金/s);
 const pop=teamworkCard(r,{scene:true});
 assert.equal((pop.match(/data-art-portrait=/g)||[]).length,2);
 assert.match(pop,/许昌/);assert.doesNotMatch(pop,/[·→！!]/);
 const [shield]=teamworkFacts(s,[coop({actionKey:'fortify',actual:.003,before:.135,after:.138})]);
 assert.equal(shield.gain,'防护 增加不足1%');
 assert.doesNotMatch(teamworkReview({rows:[shield]}),/\d+\.\d+|\+0%/);
 assert.equal(teamworkFacts(s,[coop({actionKey:'research',actual:.25})])[0].gain,'研究 增加不足1 点');
 assert.equal(teamworkFacts(s,[coop({mode:'chance',actual:7.5})])[0].gain,'把握 +8 个百分点');
});
test('纪事按实际承办人显示相助方向，交情按实增显示，损失不报喜',()=>{
 const s=world();
 const incident=(code,officerIds,gold,delta)=>node({incident:{code,sourceOfficerId:'jia',otherOfficerId:'dun',
  officerIds,resources:{delta:{gold}},relationship:{before:50,after:50+delta,delta}}},{phase:'incident'});
 const [help]=teamworkFacts(s,[incident('volunteers',['dun'],0,3)]);
 assert.match(teamworkCard(help),/郭嘉.*夏侯惇.*借力助工.*交情渐深（仍为泛泛）/s);
 const [story]=teamworkFacts(s,[incident('marketPeace',[],2000,6)]);
 assert.match(teamworkCard(story),/夏侯惇.*郭嘉.*市肆解纷.*金 \+2,000/s);
 assert.equal(story.rapport,'渐深（仍为泛泛）');
 assert.deepEqual(teamworkFacts(s,[incident('rivalry',['jia','dun'],0,-6),incident('volunteers',['dun'],0,0)]),[]);
});
test('连携应答只简述当事人经手的事，城名随记录，复看不换词',()=>{
 const s=world();
 const line=row=>teamworkCard(row,{scene:true}).match(/“(.*?)”/s)[1].replace(/<[^>]*>/g,'');
 const jobs=[coop(),node({supervision:{gain:12,supervisors:[{officerId:'cao'}]}},{key:'fair'}),
  node({assistance:survey}),node({assistance:{...survey,kind:'grain',unit:'days'}},{key:'heal'}),
  node({assistance:{...survey,kind:'grain',unit:'days'}},{key:'recruit'})];
 const lines=jobs.map(n=>{
  const [row]=teamworkFacts(s,[n]),text=line(row);
  assert.equal(line(structuredClone(row)),text);
  assert.match(text,/许昌/);
  assert.doesNotMatch(text,/[！!·→]/);
  return text;
 });
 assert.equal(new Set(lines).size,lines.length);
 assert.match(lines[1],/太守/);assert.match(lines[2],/图志/);assert.match(lines[3],/伤兵/);
});
test('新局、重绘、切换视角或读档不重播。计算线程接续，奏报关闭后只显示一次',()=>{
 const s=world(),ui=new TeamworkReader();fresh(s,coop());
 assert.equal(ui.read(s),null);
 const w=structuredClone(s);ui.continueWithState(s,w);fresh(w,coop());
 assert.equal(ui.read(w,{blocked:true}),null);assert.equal(ui.read(w,{blocked:true}),null);
 assert.equal(ui.read(w).gain,'增收 40 金');assert.equal(ui.read(w),null);
 fresh(w,coop());assert.equal(ui.read(w,{active:false}),null);assert.equal(ui.read(w),null);
 fresh(w,coop());assert.equal(ui.read(structuredClone(w)),null);
 w.campaign.playerFaction='sunce';assert.equal(ui.read(w),null);
 fresh(w,coop());assert.equal(ui.read(w),null);
});
test('长工第一天实际用了图志就亮起。换日、存读、完工引用同一份图志都不重播',()=>{
 const s=world(),ui=new TeamworkReader();s.campaign.day=11;ui.read(s);
 const work={key:'research',assistance:structuredClone(survey)};
 s.campaign.domestic.assignments.push({officerId:'jia',cityId:'xuchang',action:work});
 s.campaign.day=12;
 assert.equal(ui.read(s).gain,'研究 +13 点');
 assert.equal(ui.read(s),null);
 const after=new TeamworkReader();assert.equal(after.read(s),null);
 s.campaign.domestic.assignments.pop();
 fresh(s,node({assistance:work.assistance}));s.campaign.day++;
 assert.equal(ui.read(s),null);assert.equal(after.read(s),null);
});
test('本城技术、举荐、太守和同岗协作分项展示，按真实出处回看，不重复加奖',()=>{
 const s=world();
 const road={...survey,kind:'market',people:['person-80'],unit:'gold',amountUsed:50,viaTech:'taxation'};
 const entries=[node({introduction:road,ownEnvoy:true},{category:'diplomacy',phase:'departure',officerId:'person-301',key:null,day:11}),
  node({supervision:{gain:11.8,supervisors:[{officerId:'cao'}] }},{id:'b'}),
  node({referredBy:'dun',reward:{kind:'officer'},signing:'夏侯惇举荐，曹操经办'},{id:'c',category:'talent',phase:'signed',officerIds:['jia','cao']})];
 const rows=teamworkFacts(s,entries);
 assert.deepEqual(rows.map(r=>r.gain),['签约成功','省 50 金','研究 +12 点']);
 assert.match(teamworkCard(rows[1],{scene:true}),/夏侯恩.*甄氏.*商税法.*许昌出使.*商路/s);
 assert.equal(rows[1].opportunity,'沿途商路');
 assert.equal(rows[1].action,'出使');
 assert.doesNotMatch(teamworkReview({rows}),/[·→]/);
 const same=structuredClone(entries[2]);same.result.referredBy='cao';assert.equal(teamworkFacts(s,[same]).length,0);
 s.campaign.activity.nodes.push(...entries);
 const receipt={result:{appointmentIds:['x','b'],nodeIds:['c']}};
 const before=structuredClone(s.campaign.activity);
 const {preview,details}=harvestTeamwork(s,receipt);
 assert.match(preview,/签约成功/);assert.match(details,/3 次/);assert.match(details,/省 50 金/);
 assert.deepEqual(s.campaign.activity,before);
});
test('真实开市协作经收获及存档核对后仍能查看，结果和资源均不因查看而变',()=>{
 const s=peacefulCities(newCampaign(16)),c=s.cities.find(c=>c.id==='xuchang');
 setDomesticAutoApprove(s,true);s.campaign.domestic.incidents.enabled=false;fundCities(s,40000);
 setBuildingLevel(c,'commerce',6);
 for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='commerce'&&key!=='fair')c.domestic.cooldowns[key]=10000;
 for(const o of s.campaign.idle.filter(o=>o.location===c.id&&o.faction===c.owner).slice(0,2))assert.equal(assignDomestic(s,c.id,'commerce',o.unit.id),null);
 assert.equal(beginExecution(s),null);
 for(let d=0;d<10;d++)assert.ok(advanceCampaignDay(s).dayEnded);
 const n=s.campaign.activity.nodes.find(e=>e.faction==='cao'&&e.phase==='cooperation'&&e.key==='fair'&&e.result.success&&e.result.actual>0);
 assert.ok(n);assert.ok(n.result.before>0&&n.result.after>n.result.before);
 const before=serializeCampaign(s),copy=validateCampaign(JSON.parse(before)),html=harvestStripMarkup(copy);
 assert.equal(n.result.productive,true);assert.equal(n.result.after-n.result.before,n.result.actual);
 assert.ok(html.includes('增收 '+n.result.actual.toLocaleString('zh-CN')+' 金'));assert.ok(html.includes('teamwork-review'));
 assert.equal(serializeCampaign(copy),before);
 const harvest=copy.campaign.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction==='cao');
 const review=teamworkReview({rows:teamworkFacts(copy,copy.campaign.activity.nodes.filter(n=>harvest.result.appointmentIds.includes(n.id)))});
 assert.ok(review.includes('<dt>原有</dt><dd>'+n.result.before.toLocaleString('zh-CN')+'</dd>'));
 assert.ok(review.includes('<dt>合力后</dt><dd>'+n.result.after.toLocaleString('zh-CN')+'</dd>'));
 assert.match(review,/<dt>交情<\/dt><dd>渐深<\/dd>/);
 assert.doesNotMatch(html.match(/class="teamwork-card"[\s\S]*?<\/summary>/)[0]+review,/·/);
});
