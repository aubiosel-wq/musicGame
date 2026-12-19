import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CASES,targetSegments} from '../src/tie-engraving-model.js';
import {JOURNEY_KEY,newShowcase,recordShowcase} from '../src/showcase-journey-model.js';
import {TIE_DRAFT_KEY,canUseTieDraft,belongsToTieDraft,emptyTieDraft,readTieDraft,updateTieDraft,encodeTieDraft}
  from '../src/showcase-tie-draft-model.js';
const token='0123456789abcdef01234567',other='76543210fedcba9876543210';
const start=newShowcase(token), route=recordShowcase(start,token,'contour-relay');
const complete=recordShowcase(route,token,'tie-engraving');
const rows0=targetSegments(CASES[0]), rows1=targetSegments(CASES[1]);
const save=(d,mode,rows)=>updateTieDraft(d,route,token,{kind:'rows',mode,rows});
const stage=(d,mode)=>updateTieDraft(d,route,token,{kind:'mode',mode});
const full=()=>save(stage(save(emptyTieDraft(route,token),'guide',rows0),'transfer'),'transfer',rows1);

test('only token-matching second stop can read/write a separate session draft',()=>{
  const d=full(), raw=encodeTieDraft(d,route,token);
  assert.notEqual(TIE_DRAFT_KEY,JOURNEY_KEY);
  for(const [state,key] of [[start,token],[complete,token],[route,other],[route,null],[route,'bad'],
    [{token,done:['tie-engraving']},token],[null,token],['{',token]]){
    assert.equal(canUseTieDraft(state,key),false);
    assert.equal(emptyTieDraft(state,key),null);
    assert.equal(readTieDraft(raw,state,key),null);
    assert.equal(encodeTieDraft(d,state,key),null);
    assert.equal(updateTieDraft(d,state,key,{kind:'rows',mode:'guide',rows:rows0}),null);
  }
  assert(canUseTieDraft(JSON.stringify(route),token));
  assert.deepEqual(route,{token,done:['contour-relay']});
});

test('round-trip preserves normalized guide and transfer material only, no progress, score or receipt',()=>{
  const d=full(), encoded=encodeTieDraft(d,route,token);
  assert.deepEqual(readTieDraft(encoded,route,token),d);
  assert.deepEqual(d.guideRows,rows0);
  assert.deepEqual(d.transferRows,rows1);
  assert.equal(d.mode,'transfer');
  assert.deepEqual(Object.keys(JSON.parse(encoded)).sort(),['guideRows','mode','room','token','transferRows','version']);
  assert(!encoded.includes('done')&&!encoded.includes('grade')&&!encoded.includes('audio')&&!encoded.includes('receipt'));
});

test('stored editor choice never unlocks transfer without recomputed guide qualification',()=>{
  const d=emptyTieDraft(route,token), partial=save(d,'guide',rows0.slice(0,1));
  assert.equal(stage(partial,'transfer').mode,'guide');
  const injected={...partial,mode:'transfer',transferRows:rows1};
  const safe=readTieDraft(injected,route,token);
  assert.equal(safe.mode,'guide');
  assert.deepEqual(safe.transferRows,rows1);
  assert.equal(save(partial,'transfer',rows1).transferRows.length,0);
  const resolved=stage(save(safe,'guide',rows0),'transfer');
  assert.equal(resolved.mode,'transfer');
  assert.deepEqual(resolved.transferRows,rows1);
});

test('guide timing alone does not qualify: wrong tie and visually wrong single symbol fail recheck',()=>{
  for(const guideRows of [
    rows0.map(r=>({...r,tie:false})), [{at:3,length:3,tie:false}],
  ]){
    assert.equal(readTieDraft({...full(),guideRows},route,token).mode,'guide');
  }
});

test('draft rejects malformed/versioned/foreign/oversize envelopes and invalid note rows',()=>{
  const d=full();
  for(const bad of ['{',null,'x'.repeat(4097),[],{...d,version:2},{...d,room:'contour-relay'},
    {...d,token:other},{...d,mode:'wrong'},{...d,claimedGrade:true},{...d,guideRows:Array(2)},
    {...d,guideRows:[{at:0,length:1,tie:'false'}]},
    {...d,guideRows:[{at:0,length:1,tie:false,source:'other'}]},
    {...d,guideRows:[{at:16,length:1,tie:false}]},
    {...d,transferRows:[{at:0,length:3,tie:false},{at:2,length:2,tie:false}]}]){
    assert.equal(readTieDraft(bad,route,token),null);
  }
});

test('row editing/removal is bounded and defensive, and can save wrong but valid work',()=>{
  const d=emptyTieDraft(route,token);
  const revised=save(d,'guide',[{at:5,length:1,tie:false},{at:3,length:1,tie:true}]);
  assert.deepEqual(revised.guideRows.map(r=>r.at),[3,5]);
  assert.equal(d.guideRows.length,0);
  const injected=save(revised,'guide',[{at:0,length:0,tie:false}]);
  assert.deepEqual(injected,revised);
  const erased=save(revised,'guide',[]);
  assert.deepEqual(erased.guideRows,[]);
  const view=readTieDraft(revised,route,token);
  view.guideRows[0].at=99;
  assert.equal(revised.guideRows[0].at,3);
});

test('post-award cleanup can target the same owner only, not a newly started route',()=>{
  const encoded=encodeTieDraft(full(),route,token);
  assert(belongsToTieDraft(encoded,token));
  assert(!belongsToTieDraft(encoded,other));
  assert(!belongsToTieDraft(encoded,null));
  assert(!belongsToTieDraft('{"token":"'+token+'"}',token));
  assert.equal(readTieDraft(encoded,complete,token),null);
  const fresh={token:other,done:['contour-relay']};
  assert.equal(readTieDraft(encoded,fresh,other),null);
});
