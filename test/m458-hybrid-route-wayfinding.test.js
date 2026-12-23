import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {ACADEMY_STUDY_DISTRICTS,createAcademyStudyMatcher} from '../src/academy-study-filter-model.js';
import {attachedPractices,searchAtlasWithAttachments,searchMatchedAnnex} from '../src/atlas-attached-practices.js';
import {createAtlasSearchReturnPolicy} from '../src/atlas-search-return-model.js';
import {
  atlasRooms,createAtlasSearchIndex,DISTRICTS,DUAL_CLOCK_ANNEX_ALIASES,exactAnnexSearchRoom,
  isDualClockAnnexQuery,placeRooms,productionAnnexSearchCaption,
} from '../src/learning-atlas-model.js';

const id='s06-production-handoff',file=id+'.html';
const oldTitle='原创制作三站',dualTitle='MIDI 与采样双时钟台';
const packageTitle='MIDI＋PCM 同源交班包',receivingTitle='同源交班包收件核验';
const oldAliases=[
  oldTitle,'加录交班台','推子前后派送台','同原点分轨交班','同原点分轨交班台',
  'overdub handoff','pre fader send','post fader send','pre post fader send','aligned stem delivery',
];
const packageAliases=[
  'midi+pcm 同源交班包','midi+pcm同源交班包','midi 与 pcm 同源交班包','同源 midi+pcm 交班台',
  'midi pcm hybrid delivery','hybrid midi pcm handoff',
];
const receivingAliases=[receivingTitle,'交班包收件核验','hybrid receiving desk','hybrid package receiving'];
const broad=[
  'MIDI','PCM','R2','ZIP','接收','交班','同源','交班包','同源交班包','收件核验','midi+pcm',
  'hybrid','receiving','hybrid receiving','hybrid package','midi pcm','midi pcm hybrid','midi pcm 同源交班包',
  `${packageTitle} 附室`,`${receivingTitle} 附室`,`原创制作 ${receivingTitle}`,
  'hybrid receiving desk extra','midi pcm hybrid delivery extra',
];
const roster=atlasRooms(FIELD_STUDIES),rooms=placeRooms(roster),room=rooms.find(r=>r.id===id);
const atlas=createAtlasSearchIndex(rooms,{lazy:true}),academy=createAcademyStudyMatcher(FIELD_STUDIES);
const ids=results=>results.map(r=>r.id);
const districts=ACADEMY_STUDY_DISTRICTS.map(d=>d.id);
const accepts=d=>d==='all'?undefined:r=>r.area===d;
const knownDistricts=new Set(DISTRICTS.map(d=>d.id));

test('M458 canonical whole phrases and fullwidth plus locate one existing room with the right caption',()=>{
  assert.deepEqual(room.searchAliases,[...oldAliases,...DUAL_CLOCK_ANNEX_ALIASES,...packageAliases,...receivingAliases]);
  for(const [title,queries] of [
    [packageTitle,[...packageAliases,packageTitle,'MIDI+PCM 同源交班包','ＭＩＤＩ＋ＰＣＭ　同源交班包',
      '  MiDi＋pCm\t同源交班包  ','ＭＩＤＩ　ＰＣＭ／ＨＹＢＲＩＤ－ＤＥＬＩＶＥＲＹ']],
    [receivingTitle,[...receivingAliases,'  ＨＹＢＲＩＤ　ＲＥＣＥＩＶＩＮＧ／ＤＥＳＫ  ','\t同源交班包收件核验\n']],
  ]) for(const query of queries){
    assert.equal(isDualClockAnnexQuery(query),false,query);
    assert.equal(productionAnnexSearchCaption(query),title,query);
    assert.equal(exactAnnexSearchRoom(query),id,query);
    assert.deepEqual(searchMatchedAnnex(query),{roomId:id,title},query);
    assert.deepEqual(searchAtlasWithAttachments(rooms,query),[room],query);
    assert.deepEqual(searchAtlasWithAttachments(rooms.filter(r=>r!==room),query),[],query);
    for(const district of districts){
      const expected=['all','field'].includes(district)?[id]:[];
      assert.deepEqual(ids(atlas(query,accepts(district))),expected,`${query} · Atlas ${district}`);
      assert.deepEqual([...academy(query,district).ids],expected,`${query} · Academy ${district}`);
    }
  }
});

test('M458 preserves M444 and M455 captions, with no subset or mixed new alias matching',()=>{
  for(const [title,queries] of [
    [oldTitle,[...oldAliases,' pre/post-fader send ']],
    [dualTitle,[...DUAL_CLOCK_ANNEX_ALIASES,'ＭＩＤＩ 與採樣雙時鐘台','DUAL–CLOCK / HANDOFF']],
  ]) for(const query of queries){
    assert.deepEqual(searchMatchedAnnex(query),{roomId:id,title},query);
    assert.deepEqual(searchAtlasWithAttachments(rooms,query),[room],query);
    assert.deepEqual([...academy(query).ids],[id],query);
  }
  for(const query of broad){
    assert.equal(productionAnnexSearchCaption(query),null,query);
    assert.equal(exactAnnexSearchRoom(query),null,query);
    assert.equal(searchMatchedAnnex(query),null,query);
  }
});

test('M458 all old catalogue queries stay ordered like the M457 alias inventory in every district',()=>{
  const previous=roster.map(r=>r.id===id?{...r,searchAliases:[...oldAliases,...DUAL_CLOCK_ANNEX_ALIASES]}:r);
  const priorAtlas=createAtlasSearchIndex(placeRooms(previous),{lazy:true});
  const priorById=new Map(previous.map(r=>[r.id,r]));
  const priorAcademy=createAtlasSearchIndex(FIELD_STUDIES.map(entry=>({
    ...(priorById.get(entry.id)??entry),rank:'  ',
  })),{ranked:false,lazy:true});
  const queries=new Set([
    ...broad,...FIELD_STUDIES.flatMap(entry=>[entry.id,entry.title]),
    ...previous.flatMap(r=>[r.focus,r.area,...r.searchAliases??[]]),
  ]);
  for(const query of queries) for(const district of districts){
    // Academy retains legacy room metadata in its text index while filing
    // any unrecognized district under New Studios (the Atlas places it there).
    const academyAccepts=district==='all'?undefined:r=>
      r.id!=='learning-atlas'&&(knownDistricts.has(r.area)?r.area:'field')===district;
    assert.deepEqual(ids(atlas(query,accepts(district))),ids(priorAtlas(query,accepts(district))),`${query} · Atlas ${district}`);
    assert.deepEqual([...academy(query,district).ids],ids(priorAcademy(query,academyAccepts)),`${query} · Academy ${district}`);
  }
});

test('M458 captions do not introduce any extra door or regularize a hidden fragment as return history',()=>{
  assert.equal(FIELD_STUDIES.filter(r=>r.id===id||r.file===file).length,1);
  const practices=attachedPractices(room);
  assert.equal(practices.length,1);
  const [{title,launcher,href,openDirect,exactTerms,summary}]=practices;
  assert.deepEqual([title,launcher,href,openDirect,exactTerms],[oldTitle,'odh-open','/'+file+'#odh-open',undefined,true]);
  assert.ok(summary.startsWith('门牌只定位加录交班台。'));
  assert.ok(summary.includes(`${dualTitle}、${packageTitle}、${receivingTitle}`));
  assert.ok(summary.includes('当前封包核对通过')&&summary.includes('不必先下载 ZIP'));
  const policy=createAtlasSearchReturnPolicy(rooms,atlas,attachedPractices);
  const base='https://academy.example/learning-atlas.html';
  for(const query of [oldTitle,dualTitle,packageTitle,receivingTitle]){
    const preview={href:base,id,query,limit:6,selection:id},remembered=policy.rememberPreview(preview);
    const state=policy.capturePracticeLaunch(null,remembered,{...preview,launcher,destination:new URL(href,base).href});
    assert.deepEqual(policy.restore(JSON.parse(JSON.stringify(state)),base),{id,query,limit:6,selection:id,focus:'practice-link',launcher});
    for(const fragment of ['odh-dual-clock-open','odc-hybrid-delivery-open','hbd-hybrid-receiving-open']){
      const destination=new URL('/'+file+'#'+fragment,base).href;
      assert.equal(policy.capturePracticeLaunch(null,remembered,{...preview,launcher:fragment,destination}),undefined,fragment);
      assert.equal(policy.capturePracticeLaunch(null,remembered,{...preview,launcher,destination}),undefined,fragment);
    }
  }
});
