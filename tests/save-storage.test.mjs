import test from 'node:test';
import assert from 'node:assert/strict';
import {openSaveStorage} from '../save-storage.mjs';
test('unavailable storage allows startup and reports the failed read or write',async()=>{
 const store=await openSaveStorage({indexedDB:{open(){throw Error('disabled');}}});
 const key='sango-sovereign-v2';
 assert.equal(store.available,false);
 await assert.rejects(store.getItem(key),/disabled/);
 await assert.rejects(store.setItem(key,'unsaved bytes'),/disabled/);
 await assert.rejects(store.removeItem(key),/disabled/);
 await assert.rejects(store.keys(),/disabled/);
 await assert.rejects(store.setItem('sango-audio-v1','changed'),/无效存档/);
});
