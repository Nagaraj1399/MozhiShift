import test from 'node:test';
import assert from 'node:assert/strict';
import {inputs,verifyOverlay} from './overlay.mjs';

const {source,candidate} = await inputs();
const change = {from:'mix',to:'max'};
test('the shipped Spanish overlay renders 4096 and preserves the original sentence',()=>{
  const proof = verifyOverlay(source,candidate,change);
  assert.equal(proof.renderedAfter,source.before.replace('{{mix}}','4096'));
  assert.ok(proof.renderedBefore.includes('{{mix}}'));
});
test('reject unrelated edits, extra keys and omitted variables',()=>{
  const changed = {chat:{errors:{promptTooLong:'other {{max}}'}}};
  for (const value of [changed,{...candidate,extra:true},null,{}]) {
    assert.throws(()=>verifyOverlay(source,value,change));
  }
  assert.throws(()=>verifyOverlay(source,candidate,{from:'mix',to:'other'}));
  assert.throws(()=>verifyOverlay({...source,actual:[]},candidate,change));
});
