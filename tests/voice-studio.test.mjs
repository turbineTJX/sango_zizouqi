import test from 'node:test';
import assert from 'node:assert/strict';
import {cast,voices,defaults,plan,packPlan,dialogue,inspectWav,audioPath} from '../scripts/voice-studio/engine.mjs';
import {NAMED_VOICE_TAKES} from '../officer-voice-roster.mjs';
import {assessment,checks,workbench} from '../scripts/voice-studio/server.mjs';
import {zip} from '../scripts/voice-studio/zip.mjs';

const config=defaults('person-371'),demo=plan(config),lines=dialogue(demo);
test('presets and designed voices preserve both the officer and the scene',()=>{
 assert.equal(cast.length,88);
 assert.equal(new Set(cast.map(o=>plan(defaults(o.id)).key)).size,88);
 assert.equal(voices.filter(v=>v.id!=='design'&&v.lang.startsWith('中文')).length,5);
 for(const v of voices){
  const p=plan({...config,source:v.id});
  assert.deepEqual(p.clips.map(c=>c.id),['character-person-371-acknowledge','character-person-371-start']);
  if(v.id==='design')assert.ok(p.design.instruct);
  else assert.notEqual(p.clips[0].instruct,p.clips[1].instruct);
 }
 const b=plan({...config,battleDirection:'向远处投声。'});
 assert.equal(b.clips[0].ref,demo.clips[0].ref);
 assert.notEqual(b.clips[1].ref,demo.clips[1].ref);
 const a=plan({...config,source:'design'}),c=plan({...a.config,take:2});
 assert.equal(a.voice,c.voice);
 assert.notEqual(a.key,c.key);
});
test('29 event bundle reuses audition clips and isolates individual revisions',()=>{
 const p=packPlan(config,lines);
 assert.deepEqual(p.clips.map(c=>c.eventKey),NAMED_VOICE_TAKES);
 for(const c of demo.clips)assert.equal(p.clips.find(v=>v.id===c.id).ref,c.ref);
 assert.equal(new Set(p.clips.map(c=>c.ref)).size,29);
 const revised=packPlan(config,lines,{order:'收短尾音。'});
 assert.notEqual(revised.key,p.key);
 assert.deepEqual(p.clips.filter((c,i)=>revised.clips[i].ref!==c.ref).map(c=>c.eventKey),['order']);
 assert.throws(()=>packPlan(config,{...lines,order:lines.draw}));
 assert.throws(()=>packPlan(config,{...lines,start:'未经试听'}));
 assert.throws(()=>packPlan(config,lines,{acknowledge:'另一个版本'}));
 assert.throws(()=>packPlan(config,{}));
});
test('invalid fields, paths and unreviewed takes are rejected',()=>{
 for(const bad of [{id:'cao'},{source:'unknown'},{age:0},{take:-1},{battle:' '},{notes:'\n'}])assert.throws(()=>plan({...config,...bad}));
 assert.throws(()=>audioPath('../escape'));
 assert.throws(()=>assessment(demo,{result:'keep',checks:[]}));
 assert.throws(()=>assessment({clips:[{clipped:1}]},{result:'keep',checks}));
 assert.equal(assessment(demo,{result:'revise',checks:[],note:'偏轻'}).result,'revise');
});
test('audio analysis detects truncation, silence and clipping independently of hearing',()=>{
 const wav=Buffer.alloc(4844);
 wav.write('RIFF');wav.writeUInt32LE(4836,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);
 wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(4800,40);
 assert.throws(()=>inspectWav(wav));
 wav.writeInt16LE(32767,84);
 assert.equal(inspectWav(wav).clipped,1);
 assert.throws(()=>inspectWav(wav.subarray(0,-2)));
 const bytes=zip([['audition/test.wav',wav]]);
 assert.equal(bytes.readUInt32LE(0),0x04034b50);
 assert.equal(bytes.readUInt16LE(bytes.length-12),1);
});
test('loopback interface refuses cross-origin changes and arbitrary file paths',async t=>{
 const app=workbench();
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>{app.closeAllConnections();app.close();});
 const url='http://127.0.0.1:'+app.address().port;
 assert.equal((await fetch(url+'/')).status,200);
 assert.equal((await fetch(url+'/engine.mjs')).status,404);
 assert.equal((await fetch(url+'/api/draft',{method:'POST',headers:{origin:'https://invalid.example','content-type':'application/json'},body:'{}'})).status,403);
});
