import test from 'node:test';import assert from 'node:assert/strict';
import {ROOMS} from '../src/restoration-bench-model.js';
import {restorationManifest} from '../src/restoration-bench-manifest.js';
const sha256='b'.repeat(64),rawBytes=720044;
const proof=room=>({room,options:{frequency:room.hum,intensity:'balanced',patch:'precise',windows:[2,5],lowpass:false},
  patches:[{window:2,frame:32000}],rawBytes,sha256,score:{passed:true,hum:45,click:19,music:29,attack:20}});
test('a portable restoration sidecar distinguishes original take, clean excerpt, and exact exported bytes',()=>{
  const a=restorationManifest(proof(ROOMS.guided)),b=restorationManifest(proof(ROOMS.transfer));
  assert.equal(a.audio.sha256,sha256);assert.equal(a.audio.bytes,rawBytes);assert.equal(a.audio.sampleRateHz,24000);
  assert.equal(a.origin.performer,'Kimiko Ishizaka');assert.equal(a.origin.license.id,'CC0-1.0');
  assert.notEqual(a.origin.archiveOggSha256,a.origin.cleanExcerptWavSha256);
  assert.notEqual(a.origin.archivalFileRecord,b.origin.archivalFileRecord);
  assert.equal(a.alterations.originalRecordingFaultsAsserted,false);
  assert.deepEqual(a.alterations.actualClickPatchFrames,[32000]);
});
test('a stale, failed, or malformed export cannot be packaged as a verified result',()=>{
  const p=proof(ROOMS.guided);
  assert.throws(()=>restorationManifest({...p,score:{passed:false}}));
  assert.throws(()=>restorationManifest({...p,sha256:'not-a-hash'}));
  assert.throws(()=>restorationManifest({...p,room:{...ROOMS.guided}}));
});
