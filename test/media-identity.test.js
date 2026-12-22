import test from 'node:test';
import assert from 'node:assert/strict';
import {MEDIA_CASES,MEDIA_PREVIEW_SECONDS,createMediaDraft,gradeMediaIdentity,renderMediaPreview}
  from '../src/media-identity-model.js';

const ids=['audio','video','reencode','unknown'];
const answers=Object.freeze({
  audio:['link-work','audio','use-a'],
  video:['link-work','video','use-v'],
  reencode:['link-work','video','use-v'],
  unknown:['link-work','hold','hold'],
});
const keys=['work','media','identity'];
const row=(work,media,identity)=>({work,media,identity});
const expectedFor=(c,id)=>c==='transfer'&&id==='reencode'?['hold','video','use-v']:answers[id];
const correct=(c='guide')=>Object.fromEntries(ids.map(id=>[id,row(...expectedFor(c,id))]));
const offered=[];
for(const work of ['link-work','hold'])
  for(const media of ['audio','video','hold'])
    for(const identity of ['use-a','use-v','hold'])offered.push(row(work,media,identity));

test('dossiers share their preview source while changing order and file-system cues',()=>{
  assert.deepEqual(Object.keys(MEDIA_CASES),['guide','transfer']);
  assert.deepEqual(MEDIA_CASES.guide.items.map(x=>x.id),ids);
  assert.deepEqual(MEDIA_CASES.transfer.items.map(x=>x.id),['reencode','unknown','video','audio']);
  for(const [c,study] of Object.entries(MEDIA_CASES)){
    assert.ok(Object.isFrozen(study)&&Object.isFrozen(study.items));
    for(const item of study.items){
      assert.ok(Object.isFrozen(item));
      assert.deepEqual(keys.map(k=>item[k]),expectedFor(c,item.id));
      for(const k of ['title','file','workEvidence','mediaEvidence','identityEvidence']){
        assert.equal(typeof item[k],'string');
        assert.ok(item[k].trim().length>0);
      }
    }
  }
  assert.equal(new Set(MEDIA_CASES.transfer.items.map(x=>x.title)).size,1);
  assert.equal(new Set(MEDIA_CASES.transfer.items.map(x=>x.file.match(/\.[^.]+$/)?.[0])).size,1);
  assert.notEqual(MEDIA_CASES.guide.items.find(x=>x.id==='video').file.split('.').at(-1),
    MEDIA_CASES.guide.items.find(x=>x.id==='reencode').file.split('.').at(-1));
});

test('audio-only, initial video, and unchanged video each route by media provenance, not the waveform or container',()=>{
  for(const c of ['guide','transfer']){
    const d=correct(c);
    assert.equal(gradeMediaIdentity(c,d).passed,true);
    d.video.identity='use-a'; // deceptively identical audio does not make it the sound record
    let r=gradeMediaIdentity(c,d);
    assert.deepEqual([r.work,r.media,r.identity,r.passed],[true,true,false,false]);
    assert.equal(r.items.find(x=>x.id==='video').identity,false);
    d.video.identity='use-v';
    d.reencode.identity='hold'; // known video conversion does not need to be reclassified
    r=gradeMediaIdentity(c,d);
    assert.deepEqual([r.work,r.media,r.identity,r.passed],[true,true,false,false]);
    assert.equal(r.items.find(x=>x.id==='reencode').identity,false);
    d.reencode.identity='use-v';
    d.audio.media='video'; // equal suffix in transfer does not imply a picture track
    r=gradeMediaIdentity(c,d);
    assert.deepEqual([r.work,r.media,r.identity,r.passed],[true,false,true,false]);
  }
});

test('unknown delivery and unreconciled work declaration hold on different rails',()=>{
  const d=correct('transfer');
  let r=gradeMediaIdentity('transfer',d);
  assert.equal(r.passed,true);
  d.reencode.work='link-work';
  r=gradeMediaIdentity('transfer',d);
  assert.deepEqual(r.items.find(x=>x.id==='reencode'),{id:'reencode',work:false,media:true,identity:true});
  assert.deepEqual([r.work,r.media,r.identity,r.passed],[false,true,true,false]);
  d.reencode.work='hold';
  d.unknown.media='video';d.unknown.identity='use-v';
  r=gradeMediaIdentity('transfer',d);
  assert.deepEqual(r.items.find(x=>x.id==='unknown'),{id:'unknown',work:true,media:false,identity:false});
  d.unknown.media='hold';d.unknown.identity='hold';d.unknown.work='hold';
  r=gradeMediaIdentity('transfer',d);
  assert.deepEqual([r.work,r.media,r.identity,r.passed],[false,true,true,false]);
  assert.deepEqual(r.items.find(x=>x.id==='unknown'),{id:'unknown',work:false,media:true,identity:true});
});

test('exhaustively grades all 18^4 offered drafts per case; three axes remain independent',()=>{
  assert.equal(offered.length,18);
  for(const c of ['guide','transfer']){
    let tested=0,passed=0;
    for(const audio of offered)for(const video of offered)
      for(const reencode of offered)for(const unknown of offered){
        const draft={audio,video,reencode,unknown};
        const expected=keys.map((k,i)=>ids.every(id=>expectedFor(c,id)[i]===draft[id][k]));
        const r=gradeMediaIdentity(c,draft);
        for(const [i,k] of keys.entries())assert.equal(r[k],expected[i]);
        assert.equal(r.passed,expected.every(Boolean));
        if(r.passed)passed++;
        tested++;
      }
    assert.equal(tested,104976);
    assert.equal(passed,1);
  }
});

test('mutable drafts are independent; null, missing, inherited, or unoffered choices do not silently pass',()=>{
  const blank=createMediaDraft('guide'),second=createMediaDraft('guide');
  assert.deepEqual(Object.keys(blank),ids);
  for(const id of ids)assert.deepEqual(blank[id],row(null,null,null));
  blank.audio.media='video';
  assert.deepEqual(second.audio,row(null,null,null));
  assert.deepEqual(blank.video,row(null,null,null));
  let d=correct();delete d.unknown.identity;
  assert.equal(gradeMediaIdentity('guide',d).identity,false);
  d=correct();d.unknown=Object.create(row('link-work','hold','hold'));
  assert.deepEqual(gradeMediaIdentity('guide',d).items.find(x=>x.id==='unknown'),
    {id:'unknown',work:false,media:false,identity:false});
  d=Object.create(correct());
  assert.deepEqual(Object.entries(gradeMediaIdentity('guide',d))
    .filter(([k])=>k!=='items').map(([,x])=>x),[false,false,false,false]);
  d=correct();d.video.identity='new-id';
  assert.equal(gradeMediaIdentity('guide',d).identity,false);
  assert.deepEqual(createMediaDraft('__proto__'),{});
  assert.deepEqual(gradeMediaIdentity('constructor',correct()),
    {passed:false,work:false,media:false,identity:false,items:[]});
  assert.equal(gradeMediaIdentity('transfer',[]).passed,false);
});

function checkedPCM(pcm,sampleRate){
  assert.ok(pcm instanceof Float32Array);
  assert.equal(pcm.length,Math.round(MEDIA_PREVIEW_SECONDS*sampleRate));
  let peak=0,squares=0;
  for(const x of pcm){
    assert.ok(Number.isFinite(x));
    peak=Math.max(peak,Math.abs(x));
    squares+=x*x;
  }
  assert.ok(peak>.1&&peak<.4,'audible but bounded signal required');
  assert.ok(Math.sqrt(squares/pcm.length)>.025,'not a silent placeholder');
  const gap=Math.round(.05*sampleRate);
  assert.ok(pcm.subarray(0,gap).every(x=>x===0)&&pcm.subarray(-gap).every(x=>x===0));
  return Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength);
}

test('the real preview is bit-identical across all four packets at each rate but new in transfer',()=>{
  for(const sampleRate of [8000,44100,48000,96000,192000]){
    const cases=[];
    for(const c of ['guide','transfer']){
      const canon=checkedPCM(renderMediaPreview(c,'audio',sampleRate),sampleRate);
      for(const id of ids)
        assert.equal(Buffer.compare(canon,checkedPCM(renderMediaPreview(c,id,sampleRate),sampleRate)),0);
      cases.push(canon);
    }
    assert.notEqual(Buffer.compare(...cases),0);
  }
  assert.deepEqual(renderMediaPreview('guide','audio'),renderMediaPreview('guide','audio',48000));
});

test('preview rejects unknown or invalid inputs and returns a new mutable Float32 buffer per call',()=>{
  for(const bad of [0,Infinity,7999,8000.5,192001,'48000']){
    assert.equal(renderMediaPreview('guide','audio',bad).length,0);
  }
  assert.equal(renderMediaPreview('guide','missing').length,0);
  assert.equal(renderMediaPreview('constructor','audio').length,0);
  const one=renderMediaPreview('guide','audio');
  one[0]=.5;
  const two=renderMediaPreview('guide','video');
  assert.equal(two[0],0);
  assert.notEqual(one.buffer,two.buffer);
});
