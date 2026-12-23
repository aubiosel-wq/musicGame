import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {ACADEMY_STUDY_DISTRICTS,createAcademyStudyMatcher} from '../src/academy-study-filter-model.js';
import {attachedPractices,searchAtlasWithAttachments,searchMatchedAnnex} from '../src/atlas-attached-practices.js';
import {createAtlasSearchReturnPolicy} from '../src/atlas-search-return-model.js';
import {
  atlasRooms,createAtlasSearchIndex,DISTRICTS,DUAL_CLOCK_ANNEX_ALIASES,exactAnnexSearchRoom,
  isDualClockAnnexQuery,placeRooms,
} from '../src/learning-atlas-model.js';

const id='s06-production-handoff';
const title='MIDI 与采样双时钟台';
const legacyTitle='原创制作三站';
const oldAliases=[
  legacyTitle,'加录交班台','推子前后派送台','同原点分轨交班','同原点分轨交班台',
  'overdub handoff','pre fader send','post fader send','pre post fader send','aligned stem delivery',
];
const ranked=placeRooms(atlasRooms(FIELD_STUDIES));
const room=ranked.find(candidate=>candidate.id===id);
const atlas=createAtlasSearchIndex(ranked,{lazy:true});
const academy=createAcademyStudyMatcher(FIELD_STUDIES);
const ids=results=>results.map(result=>result.id);

test('M455 exact dual-clock queries identify the same existing parent and precise caption in both catalogues',()=>{
  assert.equal(room.area,'field');
  assert.deepEqual(DUAL_CLOCK_ANNEX_ALIASES,[
    'midi 与采样双时钟台','midi与采样双时钟台','双时钟交班台','midi 與採樣雙時鐘台',
    'midi audio dual clock','midi sample dual clock','dual clock handoff',
  ]);
  for(const query of [
    ...DUAL_CLOCK_ANNEX_ALIASES,title,'ＭＩＤＩ　與採樣雙時鐘台',
    '  ＭＩＤＩ　ＡＵＤＩＯ／ＤＵＡＬ－ＣＬＯＣＫ  ','midi\t sample\n  dual—clock',
  ]){
    assert.equal(isDualClockAnnexQuery(query),true,query);
    assert.equal(exactAnnexSearchRoom(query),id,query);
    assert.deepEqual(searchMatchedAnnex(query),{roomId:id,title},query);
    assert.deepEqual(atlas(query),[room],query);
    assert.deepEqual(searchAtlasWithAttachments(ranked,query),[room],query);
    for(const {id:district} of DISTRICTS)
      assert.deepEqual(atlas(query,candidate=>candidate.area===district),district==='field'?[room]:[],query);
    for(const {id:district} of ACADEMY_STUDY_DISTRICTS)
      assert.deepEqual([...academy(query,district).ids],['all','field'].includes(district)?[id]:[],query);
  }
});

test('M455 leaves previous captions and ordinary search order intact outside whole new phrases',()=>{
  // Retain the exact M455 prefix; later whole-phrase branches extend this same room.
  assert.deepEqual(room.searchAliases.slice(0,oldAliases.length+DUAL_CLOCK_ANNEX_ALIASES.length),[...oldAliases,...DUAL_CLOCK_ANNEX_ALIASES]);
  for(const query of [...oldAliases,' pre/post-fader send ']){
    assert.equal(isDualClockAnnexQuery(query),false,query);
    assert.deepEqual(searchMatchedAnnex(query),{roomId:id,title:legacyTitle},query);
    assert.deepEqual(atlas(query),[room],query);
    assert.deepEqual([...academy(query).ids],[id],query);
  }
  const before=ranked.map(candidate=>candidate===room?{...candidate,searchAliases:oldAliases}:candidate);
  const priorAtlas=createAtlasSearchIndex(before,{lazy:true});
  const broad=['MIDI','PPQ','audio','采样','双时钟','双时钟交班','双时钟台','midi audio',
    'midi audio dual','dual clock','dual clock handoff extra','new midi audio dual clock',
    '双时钟交班台 加录交班台','档案 MIDI 与采样双时钟台','MIDI 与采样双时钟台 教室'];
  for(const query of broad){
    assert.equal(isDualClockAnnexQuery(query),false,query);
    assert.equal(exactAnnexSearchRoom(query),null,query);
    assert.equal(searchMatchedAnnex(query),null,query);
    assert.ok(!academy(query).ids.has(id),query);
  }
  for(const query of [...broad,...FIELD_STUDIES.flatMap(({id,title})=>[id,title])])
    assert.deepEqual(ids(atlas(query)),ids(priorAtlas(query)),query);
  assert.deepEqual(ids(atlas('MIDI')),['interpretation-studio','keyboard-voicelab']);
});

test('M455 adds a search caption, not a room, launch route or permission to restore a hidden gate',()=>{
  const matches=FIELD_STUDIES.filter(entry=>entry.id===id||entry.file==='s06-production-handoff.html');
  assert.equal(matches.length,1);
  assert.equal(matches[0].id,id);
  const practices=attachedPractices(room);
  assert.equal(practices.length,1);
  const [entry]=practices;
  assert.deepEqual([entry.title,entry.launcher,entry.href,entry.openDirect,entry.exactTerms],
    [legacyTitle,'odh-open','/s06-production-handoff.html#odh-open',undefined,true]);
  assert.ok(entry.summary.includes(title));
  assert.ok(entry.summary.includes('同一份当前交班单'));

  const policy=createAtlasSearchReturnPolicy(ranked,atlas,attachedPractices);
  const href='https://academy.example/learning-atlas.html';
  const preview={href,id,query:title,limit:6,selection:id};
  const launcher=entry.launcher,destination=new URL(entry.href,href).href;
  const state=policy.capturePracticeLaunch(null,policy.rememberPreview(preview),{...preview,destination,launcher});
  assert.deepEqual(policy.restore(JSON.parse(JSON.stringify(state)),href),
    {id,query:title,limit:6,selection:id,focus:'practice-link',launcher});
  for(const fragment of ['odh-dual-clock-open','odh-dual-clock-panel','odh-send-patch-open','sdp-mix-exchange-open']){
    assert.equal(policy.capturePracticeLaunch(null,policy.rememberPreview(preview),{
      ...preview,launcher:fragment,destination:new URL('/'+room.file+'#'+fragment,href).href,
    }),undefined);
  }
});
