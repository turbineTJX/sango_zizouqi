import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OFFICER_CATALOG as base} from '../officer-catalog.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,REGIONAL_ART_CATALOG,artCoverage,regionalDelivery} from '../scripts/officer-art-roster.mjs';
import {OFFICER_ART_SOURCE_KEYS} from '../officer-art-scenes.mjs';

test('regional IDs are in the offline roster without modifying the live officer library',()=>{
 const briefs=JSON.parse(readFileSync(new URL('../expansions/han-regional/portrait-briefs.json',import.meta.url))).officers;
 assert.equal(base.length,832);
 assert.equal(OFFICER_CATALOG.length,960);
 assert.equal(REGIONAL_ART_CATALOG.length,128);
 for(const {id,name,courtesy} of briefs){
  assert.equal(OFFICER_BY_ID[id].name,name);
  assert.equal(OFFICER_BY_ID[id].courtesy,courtesy);
 }
 assert.equal(artCoverage({}).jobs,2880);
 const unrelated={neutral:{url:'n'},work:{url:'w'},command:{url:'c'}};
 assert.equal(artCoverage({'s11-100':unrelated,'generic-2000':unrelated},REGIONAL_ART_CATALOG).remaining,384);
});

test('regional delivery rejects duplicate images, fallback poses and detached portraits',()=>{
 let seq=0;
 const hash=()=>(++seq).toString(16).padStart(64,'0');
 const manifest={},faces=[];
 for(const {id} of REGIONAL_ART_CATALOG){
  const item=manifest[id]={};
  for(const scene of OFFICER_ART_SOURCE_KEYS)item[scene]={url:'./assets/officers/generated/v4/'+id+'/'+scene+'.png',sha256:hash(),transparent:true};
  faces.push({id,sha256:item.neutral.portraitSha256=hash()});
 }
 assert.deepEqual(regionalDelivery(manifest,faces),{total:128,approved:384,portraits:128,complete:128,missing:[]});
 const [a,b,c,d]=Object.values(manifest);
 b.work.sha256=a.work.sha256;
 c.command.derivedFrom='neutral';
 d.neutral.portraitSha256=hash();
 faces.shift();
 const report=regionalDelivery(manifest,faces);
 assert.equal(report.complete,124);
 assert.deepEqual(report.missing.map(row=>row.absent),[['portrait'],['work'],['command'],['portrait']]);
});
