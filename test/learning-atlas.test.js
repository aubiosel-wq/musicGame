import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { atlasRooms, blankAtlas, placeRooms, readAtlas, updateAtlas } from '../src/learning-atlas-model.js';

const entry=(id,title=id,file=id+'.html')=>({id,title,file});
test('only registered, local, unique play routes are listed; atlas filters itself',()=>{
  const rooms=atlasRooms([entry('learning-atlas'),entry('alias','alias','learning-atlas.html'),entry('a-room','A'),
    entry('a-room','dup'),entry('bad','bad','https://example.org/room.html'),entry('dot','dot','../outside.html'),null]);
  assert.deepEqual(rooms.map(({id})=>id),['a-room']);
});
test('prerequisites depend on available registered routes and never gate the list',()=>{
  const a=[entry('harmony-forge'),entry('score-pavilion')];
  assert.deepEqual(atlasRooms(a)[0].before,['score-pavilion']);
  assert.deepEqual(atlasRooms(a.slice(0,1))[0].before,[]);
  assert.equal(placeRooms(atlasRooms(a)).length,2);
});
test('known manifest and generic future registered routes share the same map and native navigation set',()=>{
  const rooms=atlasRooms([...FIELD_STUDIES,entry('learning-atlas'),entry('test-future-field')]);
  const expected=new Set(FIELD_STUDIES.map(({id})=>id).filter((id)=>id!=='learning-atlas').concat('test-future-field'));
  assert.deepEqual(new Set(placeRooms(rooms).map(({id})=>id)),expected);
  assert.equal(rooms.find(({id})=>id==='test-future-field').area,'field');
});
test('local opens, bookmarks and voluntary rehearsal are separate from observation or mastery',()=>{
  const rooms=atlasRooms([entry('a-room'),entry('b-room')]);
  let state=updateAtlas(blankAtlas(),'rehearsal','a-room',rooms);
  assert.deepEqual(state.rehearsals,['a-room']);assert.deepEqual(state.visits,[]);assert.equal(state.last,null);
  state=updateAtlas(state,'bookmark','b-room',rooms);
  state=updateAtlas(state,'opened','a-room',rooms);
  state=updateAtlas(state,'opened','b-room',rooms);
  assert.deepEqual(state,{last:'b-room',visits:['b-room','a-room'],bookmarks:['b-room'],rehearsals:['a-room']});
  assert.deepEqual(updateAtlas(state,'clear','a-room',rooms),blankAtlas());
});
test('malformed or obsolete saved state and bogus mastery fields cannot appear as current records',()=>{
  const rooms=atlasRooms([entry('a-room')]);
  assert.deepEqual(readAtlas('{',rooms),blankAtlas());
  assert.deepEqual(readAtlas({last:'retired',visits:['retired','a-room','a-room'],
    bookmarks:['retired'],rehearsals:['a-room'],mastery:100},rooms),
    {last:'a-room',visits:['a-room'],bookmarks:[],rehearsals:['a-room']});
});
