import test from 'node:test';
import assert from 'node:assert/strict';
import {STOPS,readShowcase,newShowcase,recordShowcase,nextShowcase} from '../src/showcase-journey-model.js';
const nonce='0123456789abcdef01234567';
test('only exact active session and next room advance the route; direct or duplicate attempts do not',()=>{
  const first=newShowcase(nonce),id=STOPS[0].id;
  assert.deepEqual(recordShowcase(first,null,id),first);
  assert.deepEqual(recordShowcase(first,nonce,STOPS[1].id),first);
  const next=recordShowcase(first,nonce,id);
  assert.deepEqual(next.done,[id]);assert.deepEqual(recordShowcase(next,nonce,id),next);
});
test('a validated route assembles exactly three registered local route links and no fourth step',()=>{
  let trip=newShowcase(nonce);
  for(const room of STOPS){
    assert.equal(nextShowcase(trip).href,'/'+room.file+'?showcase='+nonce);
    trip=recordShowcase(trip,nonce,room.id);
  }
  assert.equal(nextShowcase(trip),null);assert.deepEqual(trip.done,STOPS.map(x=>x.id));
});
test('forged shape accidental stale data and malformed URL tokens do not create a score or a route step',()=>{
  for(const x of ['{',null,{token:nonce,done:[STOPS[2].id]}, {token:nonce,done:[STOPS[0].id,STOPS[0].id]}])assert.equal(readShowcase(x),null);
  assert.equal(newShowcase('../outside'),null);
  assert.deepEqual(readShowcase({token:nonce,done:[],certificate:'not allowed'}),{token:nonce,done:[]});
});
