import test from 'node:test';
import assert from 'node:assert/strict';
import {nameList,rosterSummary} from '../roster-view.mjs';
import {listDetailTable} from '../ui-detail-table.mjs';
import {armyRoster,battleSideNames} from '../battle-briefing.mjs';
import {defaultCustomBattle,swapCustomBattle} from '../custom-battle.mjs';
import {HISTORICAL_BATTLES,historicalBattleDraft} from '../historical-battle-library.mjs';
import {participationMarkup} from '../battle-experience-view.mjs';

test('large summaries start folded and preserve every escaped name in order',()=>{
 const names=['甲','乙','丙','丁','自建、戊','<己>'];
 assert.equal(rosterSummary(names.slice(0,1)),nameList(names.slice(0,1)));
 const html=rosterSummary(names,'城');
 assert.match(html,/>6 城<\/button>$/);
 const data=JSON.parse(html.match(/data-list-detail="([^"]+)"/)[1].replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>'));
 assert.deepEqual(data.rows.map(r=>r[1]),names);
 assert.doesNotMatch(html+listDetailTable(data),/<己>/);
});

test('army labels track the historical roster across swaps, never the map alone',()=>{
 for(const h of HISTORICAL_BATTLES){
  const draft=historicalBattleDraft(h.id);
  assert.deepEqual(battleSideNames(draft),[h.ownName,h.enemyName]);
  assert.deepEqual(battleSideNames(swapCustomBattle(draft)),[h.enemyName,h.ownName]);
 }
 const custom=defaultCustomBattle();
 custom.mapId='xiapi';custom.terrain=historicalBattleDraft('xiapi').terrain;
 assert.deepEqual(battleSideNames(custom),['曹操军','袁绍军']);
 assert.deepEqual(battleSideNames(swapCustomBattle(custom)),['袁绍军','曹操军']);
});

test('each portrait has a separate name even before artwork loads',()=>{
 const draft=historicalBattleDraft('guandu');
 const html=armyRoster(draft.ownTeam,'<先遣>');
 assert.match(html,/aria-label="&lt;先遣&gt;"/);
 assert.deepEqual([...html.matchAll(/data-art-portrait="([^"]+)"/g)].map(m=>m[1]),draft.ownTeam.map(u=>u.id));
 assert.equal((html.match(/class="roster-name"/g)||[]).length,draft.ownTeam.length);
 assert.doesNotMatch(html,/、/);
});

test('report groups use saved names and preserve punctuation within a single name',()=>{
 const waiting={id:'cao',name:'自建、甲',entered:false,arrived:true},late={id:'shao',name:'<乙>',entered:false,arrived:false};
 const html=participationMarkup({participation:[[waiting,late],[]]});
 assert.ok(html.includes(nameList(['自建、甲'])));
 assert.match(html,/已到未上阵[\s\S]*自建、甲[\s\S]*未抵达[\s\S]*&lt;乙&gt;/);
 assert.doesNotMatch(html,/曹操|袁绍|<乙>/);
 assert.equal((html.match(/role="listitem"/g)||[]).length,2);
});
