import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {openSpecialistPaths,SPECIALIST_PATHS} from '../src/atlas-specialist-paths.js';
import {atlasRooms,searchAtlas,readAtlas} from '../src/learning-atlas-model.js';

test('asks only about opened specialist rooms and does not republish not-yet-registered content',()=>{
 const ids=['suspension-workshop','phrase-gallery'];
 const profile=openSpecialistPaths(ids.map(id=>({id})));
 assert.deepEqual(profile.map(x=>x.id),['S02','S03']);
 assert.deepEqual(profile.flatMap(x=>x.rooms.map(y=>y.id)),ids.slice().reverse());
 const every=SPECIALIST_PATHS.flatMap(x=>x.rooms.map(y=>y.id));
 assert.equal(every.length,new Set(every).size);
 assert.deepEqual(openSpecialistPaths([]),[]);
});
test('names the actual pilot actions in Atlas search without granting a visit or changing counts/ranks',()=>{
 const all=atlasRooms(FIELD_STUDIES);
 const rooms=all.filter(x=>x.specialist?.id==='S03');
 assert.ok(rooms.some(x=>x.id==='suspension-workshop'));
 const before=readAtlas(null,all);
 assert.equal(searchAtlas(all,'S03 延留')[0].id,'suspension-workshop');
 assert.equal(searchAtlas(all,'声乐 句末')[0].id,'phrase-gallery');
 assert.deepEqual(readAtlas(null,all),before);
 assert.equal(all.length,FIELD_STUDIES.length-1);
});
