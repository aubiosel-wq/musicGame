import test from 'node:test';
import assert from 'node:assert/strict';
import {ATLAS_STORAGE, blankAtlas} from '../src/learning-atlas-model.js';
import {loadAtlasRecords, writeAtlasRecord} from '../src/atlas-local-records-model.js';

const a='a-room',b='b-room';
const rooms=[{id:a},{id:b}];
const receipt='overtone-practice-receipt-v1:vowel-resonance-bridge:guide';
const Academy='overtone-academy-v1';
function store(){
  const map=new Map([[receipt,'practice-only'],[Academy,'academy-only']]);
  const calls=[];
  let blockedRead=false,blockedWrite=false;
  return {
    map,calls,
    block({read=false,write=false}={}){blockedRead=read;blockedWrite=write;},
    getItem(key){calls.push(['get',key]);if(blockedRead)throw Error('read blocked');return map.get(key)??null;},
    setItem(key,raw){calls.push(['set',key]);if(blockedWrite)throw Error('write blocked');map.set(key,raw);},
    removeItem(key){calls.push(['remove',key]);if(blockedWrite)throw Error('remove blocked');map.delete(key);},
  };
}
function checkKeys(storage){
  assert.ok(storage.calls.every(([,key])=>key===ATLAS_STORAGE));
  assert.equal(storage.map.get(receipt),'practice-only');
  assert.equal(storage.map.get(Academy),'academy-only');
}
function write(storage, previous, action, id){return writeAtlasRecord(storage,rooms,previous,action,id);}
function load(storage, previous){return loadAtlasRecords(storage,rooms,previous);}
const durable=storage=>JSON.parse(storage.map.get(ATLAS_STORAGE)??'null');

test('sequential actions in stale tabs retain the latest bookmark, rehearsal and visit independently',()=>{
  const storage=store(), x=load(storage), y=load(storage);
  assert.deepEqual(x,{state:blankAtlas(),storageFailed:false});
  write(storage,x.state,'bookmark',a);
  write(storage,y.state,'rehearsal',b);
  write(storage,x.state,'opened',a);
  assert.deepEqual(durable(storage),{last:a,visits:[a],bookmarks:[a],rehearsals:[b]});
  checkKeys(storage);
});

test('repeated stale add/remove requests honor the displayed action rather than blind-toggle the latest key',()=>{
  for(const [action,field] of [['bookmark','bookmarks'],['rehearsal','rehearsals']]){
    const storage=store(), absent=load(storage).state;
    const present=write(storage,absent,action,a).state;
    storage.calls.length=0;
    assert.deepEqual(present,{...blankAtlas(),[field]:[a]});
    assert.deepEqual(write(storage,absent,action,a).state,present,'stale add is idempotent');
    assert.deepEqual(storage.calls,[['get',ATLAS_STORAGE]],'no cross-tab write for redundant add');
    write(storage,present,action,a);
    storage.calls.length=0;
    assert.deepEqual(write(storage,present,action,a).state,absent,'stale remove is idempotent');
    assert.deepEqual(storage.calls,[['get',ATLAS_STORAGE]],'no cross-tab write for redundant remove');
    checkKeys(storage);
  }
});

test('an explicit clear followed by a stale tab action never brings back removed choices',()=>{
  const storage=store(), x=load(storage);
  const old=write(storage,x.state,'rehearsal',b).state;
  assert.deepEqual(write(storage,old,'clear'),{state:blankAtlas(),storageFailed:false});
  assert.equal(durable(storage),null);
  assert.deepEqual(write(storage,old,'bookmark',a).state,{...blankAtlas(),bookmarks:[a]});
  assert.deepEqual(durable(storage),{...blankAtlas(),bookmarks:[a]});
  checkKeys(storage);
});

test('passive refresh loads current state without writing or importing mastery from display data',()=>{
  const storage=store(), previous={...blankAtlas(),bookmarks:[a]};
  const next={...blankAtlas(),last:b,visits:[b,b],bookmarks:['unknown'],rehearsals:[b],mastery:100};
  const raw=JSON.stringify(next);
  storage.map.set(ATLAS_STORAGE,raw);
  assert.deepEqual(load(storage,previous),{
    state:{last:b,visits:[b],bookmarks:[],rehearsals:[b]},storageFailed:false,
  });
  assert.equal(storage.map.get(ATLAS_STORAGE),raw);
  assert.deepEqual(storage.calls,[['get',ATLAS_STORAGE]]);
  checkKeys(storage);
});

test('a replacement imported elsewhere, not the old tab or an event payload, is the authoritative base',()=>{
  const storage=store();
  const old=write(storage,undefined,'rehearsal',a).state;
  storage.map.set(ATLAS_STORAGE,JSON.stringify({last:b,visits:[b],bookmarks:[b],rehearsals:[b]}));
  const next={last:b,visits:[b],bookmarks:[a,b],rehearsals:[b]};
  assert.deepEqual(write(storage,old,'bookmark',a),{state:next,storageFailed:false});
  assert.deepEqual(durable(storage),next);
  checkKeys(storage);
});

test('blocked reads update page-only memory without writing over unknown state or clearing it',()=>{
  const storage=store();
  write(storage,undefined,'opened',b);
  storage.block({read:true});
  storage.calls.length=0;
  const first=write(storage,undefined,'bookmark',a), second=write(storage,first.state,'rehearsal',b);
  assert.deepEqual(second,{state:{...blankAtlas(),bookmarks:[a],rehearsals:[b]},storageFailed:true});
  assert.deepEqual(write(storage,second.state,'clear'),{state:blankAtlas(),storageFailed:true});
  assert.deepEqual(durable(storage),{last:b,visits:[b],bookmarks:[],rehearsals:[]});
  assert.deepEqual(storage.calls,[['get',ATLAS_STORAGE],['get',ATLAS_STORAGE],['get',ATLAS_STORAGE]]);
  checkKeys(storage);
});

test('a refused write or clear is only tentative; the next clean durable read never replays it',()=>{
  const storage=store();
  write(storage,undefined,'rehearsal',a);
  storage.block({write:true});
  const refused=write(storage,undefined,'bookmark',b), cleared=write(storage,refused.state,'clear');
  assert.deepEqual(refused,{state:{...blankAtlas(),bookmarks:[b],rehearsals:[a]},storageFailed:true});
  assert.deepEqual(cleared,{state:blankAtlas(),storageFailed:true});
  storage.map.delete(ATLAS_STORAGE);
  storage.block();
  assert.deepEqual(load(storage,refused.state),{state:blankAtlas(),storageFailed:false});
  assert.deepEqual(write(storage,refused.state,'opened',b).state,{...blankAtlas(),last:b,visits:[b]});
  checkKeys(storage);
});

test('unknown controls and removed rooms cannot perform a persistent write',()=>{
  const storage=store();
  write(storage,undefined,'mastery',a);
  write(storage,undefined,'opened','unknown');
  assert.deepEqual(storage.calls,[['get',ATLAS_STORAGE],['get',ATLAS_STORAGE]]);
  assert.equal(storage.map.has(ATLAS_STORAGE),false);
  assert.deepEqual(load(null),{state:blankAtlas(),storageFailed:true});
  checkKeys(storage);
});
