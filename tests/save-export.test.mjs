import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {writeSaveExport} from '../packaging/save-export.mjs';

async function destination(t){
 const root=resolve(tmpdir()),dir=await mkdtemp(join(root,'sango-save-export-'));
 t.after(async()=>{
  assert.equal(dirname(resolve(dir)),root);
  assert.ok(basename(dir).startsWith('sango-save-export-'));
  await rm(dir,{recursive:true,force:true});
 });
 return join(dir,'君临-备份.json');
}
test('桌面导出完整写入才替换同名档，损坏原件也按字节保留',async t=>{
 const path=await destination(t);
 for(const raw of ['{"day":31}','{"name":"残存进度","data":\r\n']){
  await writeSaveExport(path,raw);
  assert.deepEqual(await readFile(path),Buffer.from(raw));
  assert.deepEqual(await readdir(dirname(path)),[basename(path)]);
 }
});
test('桌面导出中途写入失败，保留上次备份并清理半截文件',async t=>{
 const path=await destination(t),original='{"day":31}';
 await writeFile(path,original);
 async function* interrupted(){
  yield Buffer.from('{"day":');
  assert.equal(await readFile(path,'utf8'),original);
  throw Error('interrupted');
 }
 await assert.rejects(writeSaveExport(path,interrupted()),/interrupted/);
 assert.equal(await readFile(path,'utf8'),original);
 assert.deepEqual(await readdir(dirname(path)),[basename(path)]);
});
test('桌面导出无法替换目标时报告失败并清理暂存文件',async t=>{
 const path=await destination(t);
 await mkdir(path);
 await assert.rejects(writeSaveExport(path,'{"day":32}'));
 assert.deepEqual(await readdir(path),[]);
 assert.deepEqual(await readdir(dirname(path)),[basename(path)]);
});
