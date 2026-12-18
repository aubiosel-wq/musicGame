import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {atlasRooms,makeAtlasDistricts,searchAtlas} from '../src/learning-atlas-model.js';

test('the new portal is findable from either tradition without conferring course or completion credit',()=>{
 const rooms=atlasRooms(FIELD_STUDIES);
 const wing=rooms.find(x=>x.id==='transmission-stages');
 assert.ok(wing);assert.equal(wing.area,'culture');assert.deepEqual(wing.before,[]);
 const essays=makeAtlasDistricts(rooms).find(r=>r.id==='culture').pages.flat();
 assert.ok(essays.some(x=>x.id==='transmission-stages'));
 for(const [query,id] of [['雅乐','kangen-winds'],['能乐','noh-phrase-weave']]){
  const found=searchAtlas(rooms,query).map(x=>x.id);
  assert.ok(found.includes('transmission-stages'));assert.ok(found.includes(id));
 }
});
