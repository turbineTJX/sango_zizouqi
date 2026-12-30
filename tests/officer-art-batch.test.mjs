import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {selectOfficers,batchJobStatus,updateBatchStatus} from '../scripts/officer-art-batch.mjs';
import {OFFICER_ART_SOURCE_KEYS as OFFICER_ART_KEYS} from '../officer-art-scenes.mjs';
const full=()=>Object.fromEntries(OFFICER_ART_KEYS.map(s=>[s,{url:s+'.png'}]));
const catalog=[{id:'first'},{id:'partial'},{id:'complete'},{id:'last'}];
test('missing art role blocks new work and candidates without discarding already imported images',()=>{
 const job={officerId:'first',scene:'neutral',roleNeedsReview:true,referenceSha256:'face'};
 assert.equal(batchJobStatus(job,{}),'blocked-role');
 job.candidate={referenceSha256:'face'};assert.equal(batchJobStatus(job,{}),'blocked-role');
 assert.equal(batchJobStatus(job,{first:{neutral:{}}}),'complete');
 job.roleNeedsReview=false;assert.equal(batchJobStatus(job,{}),'candidate');
});
test('a changed identity invalidates old scene candidates instead of approving their old face',()=>{
 const j={officerId:'cao',scene:'battle',referenceSha256:'new-face',candidate:{referenceSha256:'old-face'}};
 assert.equal(batchJobStatus(j,{cao:{neutral:{}}}),'stale-identity');
 j.candidate.referenceSha256='new-face';assert.equal(batchJobStatus(j,{cao:{neutral:{}}}),'candidate');
 delete j.candidate;assert.equal(batchJobStatus(j,{}),'blocked-master');
 assert.equal(batchJobStatus(j,{cao:{neutral:{}}}),'pending');
});
test('queue resumes a partial officer and skips complete officers without duplicating priority entries',()=>{
 const manifest={partial:{neutral:{url:'neutral.png'}},complete:full()};
 assert.deepEqual(selectOfficers(manifest,['complete','partial','partial','unknown'],catalog,2),['partial','first']);
});
test('full-roster continuation follows remaining catalogue order and ends only when all scenes exist',()=>{
 const manifest={first:full(),partial:full(),complete:full()};assert.deepEqual(selectOfficers(manifest,[],catalog,3),['last']);
 manifest.last=full();assert.deepEqual(selectOfficers(manifest,[],catalog,3),[]);
 delete manifest.partial.work;assert.deepEqual(selectOfficers(manifest,[],catalog,3),['partial']);
});
test('invalid batch sizes are rejected rather than creating empty or unbounded batches',()=>{
 for(const limit of [0,-1,13,1.5,NaN])assert.throws(()=>selectOfficers({},[],catalog,limit),/1至12/);
});
test('an isolated failure preserves approved poses, candidates and unrelated work',()=>{
 const jobs=OFFICER_ART_KEYS.map(scene=>({officerId:'first',scene}));
 const byScene=Object.fromEntries(jobs.map(j=>[j.scene,j]));
 const b={jobs};
 byScene.neutral.hold={reason:'moderation'};
 byScene.command.candidate={referenceSha256:'master'};
 byScene.command.referenceSha256='master';
 updateBatchStatus(b,{first:{work:{}}});
 assert.equal(b.status,'deferred');
 assert.equal(byScene.neutral.status,'deferred');
 assert.equal(byScene.command.status,'deferred-master');
 assert.equal(byScene.work.status,'complete');
 delete byScene.neutral.hold;
 byScene.work.hold={reason:'quality'};
 updateBatchStatus(b,{first:{neutral:{}}});
 assert.equal(b.status,'active');
 assert.equal(byScene.command.status,'candidate');
 assert.equal(byScene.work.status,'deferred');
 assert.equal(updateBatchStatus(b,{first:full()}).status,'complete');
});

test('the CLI parks incomplete batches across restarts and never accepts or reissues a held job',t=>{
 const root=mkdtempSync(join(tmpdir(),'sango-art-queue-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const dir=join(root,'officers');
 mkdirSync(dir);
 const role={primary:'civil',secondary:[],evidence:'audit-only fact',bearing:'仪态端正'};
 const priority=['person-1','person-2','person-3'];
 writeFileSync(join(dir,'art-direction.json'),JSON.stringify({styleVersion:'test',priority,
  profiles:Object.fromEntries(priority.map(id=>[id,{identity:'衣冠',signature:'印绶',role}]))}));
 const call=(name,...args)=>JSON.parse(execFileSync(process.execPath,[
  fileURLToPath(new URL('../scripts/'+name+'.mjs',import.meta.url)),...args
 ],{env:{...process.env,SANGO_ASSET_ROOT:root},encoding:'utf8',stdio:'pipe'}));
 const batch=(...args)=>call('officer-art-batch',...args);
 const read=id=>JSON.parse(readFileSync(join(dir,'batches',id+'.json'),'utf8'));
 const region=call('officer-art','status','--regional');
 assert.equal(region.jobs,384);
 assert.equal(region.counts['blocked-role'],384);
 assert.equal(call('officer-art','status','--all').officers,960);
 assert.equal(batch('status').regional.remaining,384);
 const {id}=batch('plan','--limit','2');
 const first=read(id).jobs[0];
 assert.equal(first.role.evidence,role.evidence);
 assert.ok(first.prompt.includes(role.bearing)&&!first.prompt.includes(role.evidence));
 assert.throws(()=>batch('defer',id,priority[0],'neutral','quota'),/只允许暂缓/);
 assert.throws(()=>batch('defer',id,priority[2],'neutral','quality'),/批次内/);
 const held=batch('defer',id,priority[0],'neutral','moderation');
 assert.equal(held.counts['deferred-master'],2);
 assert.equal(batch('plan').id,id);
 assert.equal(call('officer-art','next').officerId,priority[1]);
 const candidate=join(root,'candidate.json');
 writeFileSync(candidate,JSON.stringify({officerId:priority[0],scene:'work'}));
 assert.throws(()=>batch('record',id,candidate),/暂缓项/);
 assert.throws(()=>call('officer-art','import',priority[0],'neutral','missing','--approve'),/暂缓项/);
 assert.equal(batch('defer',id,priority[1],'neutral','reference').status,'deferred');
 assert.equal(call('officer-art','next','--officers',priority.slice(0,2).join(',')).status,'needs-review');
 assert.throws(()=>batch('finish',id),/未完成/);
 const next=batch('plan','--limit','1');
 assert.deepEqual(next.officerIds,[priority[2]]);
 const report=batch('status');
 assert.equal(report.holds.length,2);
 assert.equal(report.remaining,report.jobs);
 assert.throws(()=>batch('release',id,priority[1],'neutral'),/复核/);
 batch('release',id,priority[1],'neutral','--reviewed');
 assert.equal(batch('plan').id,next.id);
 batch('defer',next.id,priority[2],'neutral','quality');
 assert.equal(batch('plan').id,id);
 assert.equal(read(id).jobs.find(j=>j.officerId===priority[1]&&j.scene==='neutral').holdHistory.length,1);
 assert.equal(batch('status').holds.length,2);
});
