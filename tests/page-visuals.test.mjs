import test from 'node:test';
import assert from 'node:assert/strict';
import {columnFace,toolFace,durability,strengthTrack} from '../page-visuals.mjs';
import {battleReportMarkup} from '../battle-report-view.mjs';

test('short and full attribute headers have identical symbols and unambiguous names',()=>{
 const labels=['统率','武力','智力','政治','魅力'];
 for(const label of labels){
  assert.equal(columnFace(label[0]),columnFace(label));
  assert.ok(columnFace(label).includes('title="'+label+'"'));
 }
 assert.equal(new Set(labels.map(label=>columnFace(label).match(/<svg.*<\/svg>/)[0])).size,5);
 assert.equal(toolFace('清空'),'清空');
 assert.equal(toolFace('<测试>'),'&lt;测试&gt;');
});
test('unknown and depleted structures remain distinguishable',()=>{
 assert.match(durability(0,100),/--level:0.00%/);
 assert.doesNotMatch(durability(null,100),/NaN|--level/);
 assert.equal(strengthTrack(0,0,0),'');
});
test('a third-party report uses faction names and a shared denominator even from the second side',()=>{
 const html=battleReportMarkup({winner:1,stats:[{initial:8000,remaining:4000},{initial:4000,remaining:1000}]},{side:1,labels:['甲军','乙军']});
 assert.ok(html.indexOf('乙军')<html.indexOf('甲军'));
 assert.match(html,/--left-strength:12.50%;--initial-strength:50.00%/);
 assert.match(html,/--left-strength:50.00%;--initial-strength:100.00%/);
 assert.doesNotMatch(html,/title="我军"/);
});
