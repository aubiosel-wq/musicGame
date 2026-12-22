import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { ATLAS_ROOMS_PER_PAGE, atlasRooms, blankAtlas, makeAtlasDistricts, placeRooms, readAtlas, searchAtlas, updateAtlas } from '../src/learning-atlas-model.js';

import { atlasPortalTargets } from '../src/learning-atlas-scene.js';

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

test('25 and 60 registered routes remain searchable and paginated even in a single district',()=>{
  for(const n of [25,60]){
    const fixture=Array.from({length:n},(_,i)=>entry('fixture-'+i));
    const catalog=atlasRooms(fixture);
    const districts=makeAtlasDistricts(catalog);
    assert.equal(districts.length,1);
    assert.equal(districts[0].count,n);
    assert.equal(districts[0].pages.length,Math.ceil(n/ATLAS_ROOMS_PER_PAGE));
    assert.deepEqual(districts[0].pages.flat().map(({id})=>id),catalog.map(({id})=>id));
    for(const [index,spread] of districts[0].pages.entries()){
      assert.ok(spread.length>0&&spread.length<=ATLAS_ROOMS_PER_PAGE);
      assert.ok(spread.every(({page,rank})=>page===index&&Number.isInteger(rank)));
    }
  }
});
test('manifest-defined districts must be recognized, known metadata wins, and existing numbers survive appends',()=>{
  const fixture=[entry('first'),{...entry('second'),area:'stage'},
    {...entry('third'),area:'unverified-area'},{...entry('concert-hall'),area:'sound'}];
  const snapshot=fixture=>Object.fromEntries(placeRooms(atlasRooms(fixture)).map(({id,rank,area})=>[id,{rank,area}]));
  assert.deepEqual(snapshot(fixture),{
    first:{rank:1,area:'field'}, second:{rank:2,area:'stage'},
    third:{rank:3,area:'field'}, 'concert-hall':{rank:4,area:'pulse'},
  });
  const appended=snapshot([...fixture,{...entry('another'),area:'pulse'}]);
  delete appended.another;
  assert.deepEqual(snapshot(fixture),appended);
});
test('every portal on any full or partial spread has an on-screen non-overlapping 44px CSS target',()=>{
  const rooms=atlasRooms(Array.from({length:21},(_,i)=>entry(i<6?'portal-'+i:'ward-'+i)));
  const first=makeAtlasDistricts(rooms)[0].pages[0];
  for(const [w,h] of [[294,179],[364,222],[480,231],[582,280],[840,403]]){
    for(let n=1;n<=6;n++){
      const spread=makeAtlasDistricts(first.slice(0,n))[0].pages[0],targets=atlasPortalTargets(w,h,spread);
      assert.equal(targets.length,n);
      for(const [i,a] of targets.entries()){
        assert.ok(a.width>=44&&a.height>=44&&a.left>=0&&a.top>=0&&a.left+a.width<=w&&a.top+a.height<=h);
        for(const b of targets.slice(i+1)){
          assert.ok(a.left+a.width<=b.left||b.left+b.width<=a.left||a.top+a.height<=b.top||b.top+b.height<=a.top);
        }
      }
    }
  }
});

test('atlas search matches teaching descriptions, stable IDs, districts and normalized terms without adding routes',()=>{
  const catalog=placeRooms(atlasRooms([entry('spelling-studio','分谱拼写工坊'),entry('guide-tone-chamber','导向音室'),
    entry('accent-study','Éveil F♯'),entry('not-a-route','Invisible','https://invalid/x')]));
  assert.deepEqual(searchAtlas(catalog,'等音 单簧管').map(x=>x.id),['spelling-studio']);
  assert.deepEqual(searchAtlas(catalog,'ＩＩ－Ｖ－Ｉ 谱作廊').map(x=>x.id),['guide-tone-chamber']);
  assert.deepEqual(searchAtlas(catalog,'eveil f#').map(x=>x.id),['accent-study']);
  assert.deepEqual(searchAtlas(catalog,'01').map(x=>x.id),['spelling-studio']);
  assert.deepEqual(searchAtlas(catalog,'invisible'),[]);
  assert.deepEqual(searchAtlas(catalog,'  '),[]);
});
test('title matches rank above description-only matches, with stable order among ties',()=>{
  const catalog=placeRooms(atlasRooms([
    entry('spelling-studio','分谱拼写工坊'),entry('enharmonic-1','等音演练'),entry('enharmonic-2','等音作业'),
  ]));
  assert.deepEqual(searchAtlas(catalog,'等音').map(x=>x.id),['enharmonic-1','enharmonic-2','spelling-studio']);
});

test('German lyric bridge is discoverable in S02 without a completion or mastery prerequisite',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='german-lyric-bridge');
  assert.equal(room.file,'german-lyric-bridge.html');
  assert.equal(room.area,'stage');
  assert.equal(room.specialist?.id,'S02');
  assert.deepEqual(room.before,['lyric-prosody-stage','french-word-boundary-route']);
  assert.equal(searchAtlas(catalog,'德语 艺术歌曲 IPA')[0]?.id,room.id);
  const visited=updateAtlas(blankAtlas(),'opened',room.id,catalog);
  assert.deepEqual(visited.visits,[room.id]);
  assert.equal(Object.hasOwn(visited,'mastery'),false);
});

test('Lied score theatre is discoverable as a distinct voice practice route',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='german-lied-underlay');
  assert.equal(room.file,'german-lied-underlay.html');
  assert.equal(room.area,'stage');
  assert.equal(room.specialist?.id,'S02');
  assert.deepEqual(room.before,['german-lyric-bridge','lyric-prosody-stage']);
  assert.equal(searchAtlas(catalog,'艺术歌曲 唱词 对谱')[0]?.id,room.id);
  assert.notEqual(room.id,catalog.find(row=>row.id==='german-lyric-bridge').id);
});

test('programme loudness delivery booth is a registered S06 follow-on to basic meters',()=>{
  const atlas=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=atlas.find(row=>row.id==='loudness-delivery-booth');
  assert.equal(room.file,'loudness-delivery-booth.html');
  assert.equal(room.area,'sound');
  assert.equal(room.specialist?.id,'S06');
  assert.deepEqual(room.before,['soundcheck-observatory','compressor-studio']);
  assert.equal(searchAtlas(atlas,'响度 LUFS 返工')[0]?.id,room.id);
});

test('intersample peak lab is distinct from the sample-only delivery booth',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='intersample-peak-lab');
  assert.equal(room.file,'intersample-peak-lab.html');
  assert.equal(room.area,'sound');
  assert.equal(room.specialist?.id,'S06');
  assert.deepEqual(room.before,['loudness-delivery-booth','soundcheck-observatory']);
  assert.equal(searchAtlas(catalog,'峰间 dBTP 过采样')[0]?.id,room.id);
});

test('printed part page-turn lab has its own navigable score-route and S03 search focus',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='part-page-turn-studio');
  assert.equal(room.area,'score');
  assert.equal(room.specialist?.id,'S03');
  assert.equal(room.file,'part-page-turn-studio.html');
  assert.deepEqual(room.before,['orchestral-part-prep','score-roadmap-promenade']);
  assert.equal(searchAtlas(catalog,'分谱 翻页 排版')[0]?.id,room.id);
});

test('Ādi cycle lesson appears as its own catalogued world-music practice',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='adi-tala-entry-court');
  assert.equal(room.area,'culture');
  assert.equal(room.specialist?.id,'S04');
  assert.equal(room.file,'adi-tala-entry-court.html');
  assert.deepEqual(room.before,['rhythm-crossroads','balinese-three-tone-interlock']);
  assert.equal(searchAtlas(catalog,'卡纳提克 塔拉 入拍')[0]?.id,room.id);
});

test('Ādi court is a separately sourced cultural route, not renamed Western meter',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=catalog.find(row=>row.id==='adi-tala-entry-court');
  assert.equal(room.area,'culture');
  assert.equal(room.file,'adi-tala-entry-court.html');
  assert.equal(room.specialist?.id,'S04');
  assert.deepEqual(room.before,['rhythm-crossroads','balinese-three-tone-interlock']);
  assert.equal(searchAtlas(catalog,'卡纳提克 阿迪 入拍')[0]?.id,room.id);
});

test('Javanese gong-cycle room stays distinct from Balinese interlock and does not gate entry',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const result=searchAtlas(catalog,'爪哇 终锣')[0];
  assert.equal(result?.id,'javanese-gong-cycle');
  assert.equal(result.file,'javanese-gong-cycle.html');
  assert.equal(result.area,'culture');
  assert.equal(result.specialist?.id,'S04');
  assert.deepEqual(result.before,['adi-tala-entry-court','balinese-three-tone-interlock']);
  assert.equal(catalog.find(row=>row.id==='balinese-three-tone-interlock').file,'balinese-three-tone-interlock.html');
});

test('hemiola is searchable as a distinct cross-bar grouping practice without a prerequisite lock',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=searchAtlas(catalog,'重音跨线桥')[0];
  assert.equal(room?.id,'hemiola-bridge');
  assert.equal(room.file,'hemiola-bridge.html');
  assert.equal(room.area,'pulse');
  assert.deepEqual(room.before,['compound-tide','rhythm-crossroads']);
  assert.notEqual(room.file,catalog.find(x=>x.id==='compound-tide').file);
});

test('pedal point links to harmonic listening, not the piano pedal control room',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=searchAtlas(catalog,'持续低音桥')[0];
  assert.equal(room?.id,'bass-pedal-point');
  assert.equal(room.file,'bass-pedal-point.html');
  assert.equal(room.area,'score');
  assert.deepEqual(room.before,['functional-keyboard','cadence-workshop']);
  assert.notEqual(room.file,catalog.find(x=>x.id==='damper-pedal-rail').file);
});

test('time-scaling studio advertises the fixed-grid lesson without gating its route',()=>{
  const route=atlasRooms(FIELD_STUDIES).find(({id})=>id==='rhythmic-scaling');
  assert.equal(route.file,'rhythmic-scaling.html');
  assert.equal(route.area,'score');
  assert.match(route.focus,/拍线/);
  assert.deepEqual(route.before,['motif-studio','rhythm-crossroads']);
  assert.equal(atlasRooms(FIELD_STUDIES.filter(({id})=>id==='rhythmic-scaling'))[0].before.length,0);
});

test('same-fingering flute study routes to the stage and cross-links register contrast without gating',()=>{
  const route=atlasRooms(FIELD_STUDIES).find(({id})=>id==='flute-octave');
  assert.equal(route.area,'stage');
  assert.equal(route.file,'flute-octave.html');
  assert.match(route.focus,/固定|锁定/);
  assert.deepEqual(route.before,['acoustics-lab','clarinet-register-bridge']);
  assert.equal(atlasRooms(FIELD_STUDIES.filter(({id})=>id==='flute-octave'))[0].before.length,0);
});

test('compound interval folds link score examples without making another room a gate',()=>{
  const route=atlasRooms(FIELD_STUDIES).find(({id})=>id==='compound-interval');
  assert.equal(route.area,'score');
  assert.equal(route.file,'compound-interval.html');
  assert.match(route.focus,/书写音程/);
  assert.deepEqual(route.before,['score-pavilion','transposition-theatre']);
  assert.equal(atlasRooms(FIELD_STUDIES.filter(({id})=>id==='compound-interval'))[0].before.length,0);
});

test('cross-lesson evidence transfer is discoverable from its registered preparation routes without a mastery gate',()=>{
  const route=atlasRooms(FIELD_STUDIES).find(({id})=>id==='evidence-transfer');
  assert.equal(route.area,'score');
  assert.equal(route.file,'evidence-transfer.html');
  assert.deepEqual(route.before,['rhythmic-scaling','flute-octave','compound-interval']);
  assert.equal(atlasRooms(FIELD_STUDIES.filter(({id})=>id==='evidence-transfer'))[0].before.length,0);
});

test('Neapolitan sixth is searchable by localized and English names without a prior-room gate',()=>{
  const rooms=atlasRooms(FIELD_STUDIES),id='neapolitan-bridge',route=rooms.find(r=>r.id===id);
  assert.equal(route.file,'neapolitan-bridge.html');
  assert.equal(route.area,'score');
  assert.deepEqual(route.before,['six-four-fork','phrygian-half']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(r=>r.id===id))[0].before,[]);
  for(const query of ['那不勒斯六和弦','拿坡里六和弦','Neapolitan sixth'])
    assert.ok(searchAtlas(rooms,query).some(r=>r.id===id),query);
});

test('F horn stopping is discoverable in S01 without blocking direct access behind other rooms',()=>{
  const rooms=atlasRooms(FIELD_STUDIES),id='horn-stop-studio',route=rooms.find(r=>r.id===id);
  assert.equal(route.file,'horn-stop-studio.html');
  assert.equal(route.area,'stage');
  assert.equal(route.specialist?.id,'S01');
  assert.deepEqual(route.before,['transposition-theatre','trumpet-lip-slur-atelier']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(r=>r.id===id))[0].before,[]);
  for(const query of ['F 圆号','圆号闭塞','stopped horn'])assert.ok(searchAtlas(rooms,query).some(r=>r.id===id),query);
});

test('relative shamisen tuning is separately discoverable in S04 without gating by other Japanese rooms',()=>{
  const rooms=atlasRooms(FIELD_STUDIES),id='shamisen-tuning-studio',route=rooms.find(r=>r.id===id);
  assert.equal(route.file,'shamisen-tuning-studio.html');
  assert.equal(route.area,'culture');
  assert.equal(route.specialist?.id,'S04');
  assert.deepEqual(route.before,['shamisen-resonance-witness','japanese-genre-cue-archive']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(r=>r.id===id))[0].before,[]);
  for(const q of ['二上り','三下り','niagari'])assert.ok(searchAtlas(rooms,q).some(r=>r.id===id),q);
});

test('enharmonic pivot is discoverable by Mandarin and English without gating by prior rooms',()=>{
  const rooms=atlasRooms(FIELD_STUDIES),id='enharmonic-pivot',route=rooms.find(r=>r.id===id);
  assert.equal(route.file,'enharmonic-pivot.html');
  assert.equal(route.area,'score');
  assert.deepEqual(route.before,['neapolitan-bridge','augmented-sixth-junction']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(r=>r.id===id))[0].before,[]);
  for(const query of ['同音异名转调','德国增六转调','Enharmonic modulation'])
    assert.ok(searchAtlas(rooms,query).some(r=>r.id===id),query);
});

test('movement-to-percussion handoff has an S07 route and no locked prerequisites',()=>{
  const id='movement-percussion-handoff',rooms=atlasRooms(FIELD_STUDIES),route=rooms.find(r=>r.id===id);
  assert.equal(route.file,id+'.html');
  assert.equal(route.area,'stage');
  assert.equal(route.specialist.id,'S07');
  assert.deepEqual(route.before,['rote-to-note-classroom','response-design']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(x=>x.id===id))[0].before,[]);
  for(const q of ['步点换奏','ME-212','movement percussion handoff'])
    assert.ok(searchAtlas(rooms,q).some(x=>x.id===id),q);
});

test('Bunraku cue evidence is in S04, reachable in Chinese and English without room gates',()=>{
  const id='bunraku-cue-evidence',rooms=atlasRooms(FIELD_STUDIES),route=rooms.find(r=>r.id===id);
  assert.equal(route.file,id+'.html');
  assert.equal(route.area,'culture');
  assert.equal(route.specialist.id,'S04');
  assert.deepEqual(route.before,['shamisen-tuning-studio','japanese-genre-cue-archive']);
  assert.deepEqual(atlasRooms(FIELD_STUDIES.filter(x=>x.id===id))[0].before,[]);
  for(const q of ['文乐接场','ソナエ','Bunraku cue'])assert.ok(searchAtlas(rooms,q).some(x=>x.id===id),q);
});

test('masking control links controlled spectral separation without a prerequisite lock',()=>{
  const catalog=placeRooms(atlasRooms(FIELD_STUDIES));
  const room=searchAtlas(catalog,'掩蔽控制舱')[0];
  assert.equal(room?.id,'masking-control');
  assert.equal(room.file,'masking-control.html');
  assert.equal(room.area,'sound');
  assert.deepEqual(room.before,['acoustics-lab','listening-experiment']);
  assert.match(room.focus,/数字电平/);
  assert.notEqual(room.file,catalog.find(row=>row.id==='listening-experiment').file);
});
