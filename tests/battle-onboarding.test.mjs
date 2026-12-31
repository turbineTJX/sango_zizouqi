import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattleOnboarding,BATTLE_ONBOARDING_KEY} from '../battle-onboarding.mjs';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const battle={key:'first-battle',locked:false};
test('real actions advance first battle guidance without changing battle state',()=>{
 const storage=memory(),guide=createBattleOnboarding(storage);
 const original=Object.freeze({...battle});
 assert.equal(guide.cue(original)[0],'battle-intel');
 assert.equal(guide.cue({...battle,panel:'tools'}),undefined);
 assert.equal(guide.cue({...battle,panel:'intel'})[0],'battle-close');
 const restored=createBattleOnboarding(storage);
 assert.equal(restored.cue(original)[0],'battle-start');
 const combat={...battle,locked:true};
 assert.equal(restored.cue(combat)[0],'battle-events');
 assert.equal(restored.cue({...combat,panel:'events',paused:true})[0],'battle-close');
 assert.equal(restored.cue({...combat,paused:true})[0],'battle-resume');
 assert.equal(restored.cue(combat),undefined);
 assert.equal(createBattleOnboarding(storage).status,'complete');
});
test('skip persists even when entering straight into combat',()=>{
 const storage=memory(),guide=createBattleOnboarding(storage);
 assert.equal(guide.cue({...battle,locked:true})[0],'battle-events');
 guide.skip();assert.equal(createBattleOnboarding(storage).cue(battle),undefined);
 assert.equal(JSON.parse(storage.getItem(BATTLE_ONBOARDING_KEY)).status,'skipped');
});
test('results and other battles retire unfinished hints, even without storage',()=>{
 for(const target of [{key:'other'},{...battle,result:true}]){
  const guide=createBattleOnboarding({getItem(){throw Error();},setItem(){throw Error();}});
  guide.cue(battle);assert.equal(guide.cue(target),undefined);assert.equal(guide.status,'complete');
 }
});
