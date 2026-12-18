import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {atlasRooms,makeAtlasDistricts,searchAtlas,updateAtlas,blankAtlas} from '../src/learning-atlas-model.js';
const rooms=atlasRooms(FIELD_STUDIES);
test('the three related practice entrances are directly available in the stage district',()=>{
 const names=['rehearsal-annex','reed-breath-bridge','choir-tuning-loft'];
 const stage=makeAtlasDistricts(rooms).find(x=>x.id==='stage').pages.flat();
 for(const id of names){
  const r=stage.find(x=>x.id===id);
  assert.ok(r?.focus?.length>15,id);
  assert.equal(r.rank,rooms.findIndex(x=>x.id===id)+1);
 }
});
test('each station task discovers the walkable annex, independently of the full lessons',()=>{
 for(const [query,other] of [['木管换气','reed-breath-bridge'],['合唱试听','choir-tuning-loft']]){
  assert.ok(searchAtlas(rooms,query).some(x=>x.id==='rehearsal-annex'),query);
  const row=rooms.find(x=>x.id===other);
  assert.ok(row&&row.before.length===0);
 }
});
test('only opening marks the annex, and repeated atlas entry does not duplicate it',()=>{
 const initial=blankAtlas(),picked=searchAtlas(rooms,'隔音门').find(x=>x.id==='rehearsal-annex');
 assert.equal(picked.id,'rehearsal-annex');assert.deepEqual(initial.visits,[]);
 const state=updateAtlas(initial,'opened',picked.id,rooms);
 assert.deepEqual(state.visits,['rehearsal-annex']);
 const repeat=updateAtlas(state,'opened',picked.id,rooms);
 assert.deepEqual(repeat.visits,['rehearsal-annex']);assert.equal(repeat.last,'rehearsal-annex');
});
