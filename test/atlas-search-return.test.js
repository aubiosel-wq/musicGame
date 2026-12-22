import assert from 'node:assert/strict';
import test from 'node:test';
import { createAtlasSearchReturnPolicy, sameTabAtlasActivation, ATLAS_SEARCH_RETURN_KEY as key } from '../src/atlas-search-return-model.js';

const rooms=Array.from({length:14},(_,i)=>({id:'room-'+i,file:'room-'+i+'.html'}));
const find=q=>q==='合奏'?rooms:q==='演奏'?rooms.slice(0,7):[];
const policy=createAtlasSearchReturnPolicy(rooms,find);
const href='https://academy.test/learning-atlas.html?local=1#room-0';
const draft={href,destination:'https://academy.test/room-7.html',id:'room-7',query:' 合奏 ',limit:12,selection:'room-0'};
const capture=(next={},state=null)=>policy.capture(state,{...draft,...next});

test('Atlas Back retains the exact query, more-page budget, map selection and activated search result',()=>{
  const saved=capture();
  assert.deepEqual(policy.restore(saved,href),{id:'room-7',query:' 合奏 ',limit:12,selection:'room-0'});
  assert.deepEqual(policy.restore(saved,href),policy.restore(saved,href),'Forward then Back to the same entry is reversible');
  assert.equal(policy.clear(saved),null);
});

test('Atlas Back data is bound to the exact address and related map selection',()=>{
  const saved=capture();
  for(const other of [href.replace('?local=1',''),href.replace('#room-0','#room-1'),href.replace('academy.test','elsewhere.test')]){
    assert.equal(policy.restore(saved,other),null);
  }
  for(const selection of ['room-1','unknown'])assert.equal(capture({selection}),undefined);
  const skipHref=href.replace('#room-0','#atlas-jump');
  assert.equal(policy.restore(capture({href:skipHref}),skipHref)?.selection,'room-0');
});

test('Map selection is separate from the result opened and requires a registered room',()=>{
  const noHash=href.split('#')[0];
  const saved=capture({href:noHash,selection:'room-4'});
  assert.deepEqual(policy.restore(saved,noHash),{id:'room-7',query:' 合奏 ',limit:12,selection:'room-4'});
});

test('Atlas candidate must be a visible result at its exact same-origin room URL',()=>{
  for(const bad of [{limit:6},{limit:7},{limit:24},{query:'演奏'},
    {id:'unknown'},{destination:'https://academy.test/room-7.html?other=1'},
    {destination:'https://academy.test/room-7.html#room'}, {destination:'https://elsewhere.test/room-7.html'}]){
    assert.equal(capture(bad),undefined);
  }
});

test('Atlas rejects oversized or malformed queries, versions and history markers',()=>{
  for(const query of ['',' ','x'.repeat(121),'合奏\n'])assert.equal(capture({query}),undefined);
  for(const corrupt of [null,['合奏'],{...capture()[key],version:3},{...capture()[key],unrelated:true},
    {...capture()[key],limit:6}]){
    assert.equal(policy.restore({[key]:corrupt},href),null);
  }
});

test('Atlas cleans up only its own history key and respects non-record state',()=>{
  const original={other:{kept:true}};
  const saved=capture({},original);
  assert.deepEqual(policy.clear(saved),original);
  assert.deepEqual(original,{other:{kept:true}});
  assert.equal(policy.clear(original),undefined);
  assert.deepEqual(policy.clear(capture({},{})),{});
  assert.equal(policy.clear(capture({},capture())),null);
  for(const state of [0,'existing',['existing'],new Date(0)]){
    assert.equal(capture({},state),undefined);
    assert.equal(policy.clear(state),undefined);
  }
});

test('Only genuine same-tab, non-download anchor activations capture Back context',()=>{
  const event={isTrusted:true,defaultPrevented:false,button:0,detail:0};
  const link={target:'',ownerDocument:{querySelector:()=>null},hasAttribute:()=>false};
  assert.equal(sameTabAtlasActivation(event,link),true);
  assert.equal(sameTabAtlasActivation({...event,detail:1},link),true);
  assert.equal(sameTabAtlasActivation(event,{...link,target:'_SELF'}),true);
  for(const rejected of [{isTrusted:false},{defaultPrevented:true},{button:1},
    {metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true}]){
    assert.equal(sameTabAtlasActivation({...event,...rejected},link),false);
  }
  for(const rejected of [{target:'_blank'},{hasAttribute:()=>true},
    {ownerDocument:{querySelector:()=>({target:'_blank'})}}]){
    assert.equal(sameTabAtlasActivation(event,{...link,...rejected}),false);
  }
});
