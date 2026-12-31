// Destructive test inputs exist only inside a private scratch copy. Never
// register this demonstration as evidence about the actual game.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {snapshot,readJSON} from './ai-validation/storage.mjs';

const scratch=resolve('.local');
await mkdir(scratch,{recursive:true});
const dir=await mkdtemp(join(scratch,'agent-e2e-'));
const root=join(dir,'game'),file='ai-policy/departure.mjs';
const invoke=(...args)=>{
  const r=spawnSync(process.execPath,['scripts/ai-validation/cli.mjs','agent','--name=exercise',...args],
    {cwd:root,windowsHide:true,stdio:['ignore','pipe','inherit'],encoding:'utf8',maxBuffer:8*1024*1024});
  assert.equal(r.status,0,r.error?.message||'Agent invocation failed');
  const result=JSON.parse(r.stdout);
  console.log(result.state,result.next);
  return result;
};
try{
  await snapshot(process.cwd(),root);
  const original=await readFile(join(root,file),'utf8');
  const faulty=original.replace('field+gateDurability(c).hp/6>=required','Math.round(field+gateDurability(c).hp/6)>=Math.round(required)');
  assert.notEqual(original,faulty);
  await writeFile(join(root,file),faulty);
  const paused=invoke('--seconds=1');
  assert.equal(paused.state,'paused');
  const inspect=invoke();
  assert.equal(inspect.state,'needs-hypothesis',JSON.stringify(inspect.blockers));
  assert.equal(inspect.target,'captured-city-defense');
  assert.equal(inspect.deadline,paused.deadline);
  const edit=invoke('--hypothesis=测试夹具将两边防力量化为整数，可能过早宣布接防完成');
  assert.equal(edit.state,'edit');
  assert.ok(edit.expectedFailures.includes('marginalMannedWallWaits'));
  assert.equal(await readFile(join(edit.editRoot,file),'utf8'),faulty);
  // A cosmetic change must be rejected and leave both the workspace and the registered inputs intact.
  await writeFile(join(edit.editRoot,file),faulty+'\n// no behavioral change\n');
  const rejected=invoke('--review=对照组只加注释，守城错误仍应被拦下');
  assert.equal(rejected.state,'rejected');
  assert.equal(rejected.rejections,1);
  assert.ok(rejected.validation.find(j=>j.id==='reproduction-candidate').details.failures.includes('marginalMannedWallWaits'));
  assert.equal(await readFile(join(root,file),'utf8'),faulty);
  const retry=invoke('--hypothesis=防力差小于一时仍须比较精确值，才能同时满足接防门槛的两侧');
  assert.equal(retry.state,'edit');
  assert.notEqual(retry.editRoot,edit.editRoot);
  assert.equal(retry.history[0].status,'not-passed');
  assert.deepEqual(retry.jobs.map(j=>j.saveHash),edit.jobs.map(j=>j.saveHash));
  await writeFile(join(retry.editRoot,file),original);
  const result=invoke('--review=仅恢复未取整的防力比较，保留己方实际守备、共同结算与合法视野');
  assert.equal(result.state,'adopted',JSON.stringify(result.decision?.reasons));
  assert.equal(result.decision.status,'behavior-repaired');
  assert.equal(result.decision.globalImprovement,'not-assessed');
  assert.equal(result.decision.windows.length,2);
  assert.ok(result.decision.windows.every(w=>w.candidate.metrics.completedDay-w.candidate.metrics.startDay===20));
  assert.equal(await readFile(join(root,file),'utf8'),original);
  const session=await readJSON(join(result.session,'session.json'));
  assert.equal(session.adoptions.length,1);
  assert.equal(session.round.candidates,2);
  assert.equal(session.round.rejections,0);
  assert.equal((await readJSON(join(result.session,'agent.json'))).state,'adopted');
  console.log('Isolated repair passed with both independent windows. This was an injected test defect only.');
  assert.equal(dirname(dir),scratch);
  await rm(dir,{recursive:true,force:true,maxRetries:3});
}catch(error){
  console.error('Evidence retained in',dir);
  throw error;
}
