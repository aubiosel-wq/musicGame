import test from 'node:test';
import assert from 'node:assert/strict';
import {DOSSIERS,gradeDossier,normalizeCursor,archiveAudio} from '../src/evidence-vault-model.js';

const valid=(p,support=p.rightSupport[0],limit=p.limits[0])=>({
 audio:p.rightAudio,markSource:p.rightAudio,mark:(p.marks[0]+p.marks[1])/2,
 detail:p.rightDetail,support,role:p.rightRole,limit,
});
const decision=(res,key)=>res.checks.find(c=>c.id===key).pass;

test('both fictional packets admit independent corroboration and scope alternatives',()=>{
 for(const p of Object.values(DOSSIERS)){
  for(const support of p.rightSupport)for(const limit of p.limits)assert.equal(gradeDossier(p,valid(p,support,limit)).pass,true);
  assert.ok(new Set(p.candidates.map(c=>c.date)).size>=4);
  assert.equal(p.candidates.filter(c=>c.type==='audio').length,2);
 }
});
test('a date-appropriate program or facsimile alone cannot corroborate what happened',()=>{
 for(const [p,plan] of [[DOSSIERS.harbor,'h-program'],[DOSSIERS.glass,'g-facsimile']]){
  assert.equal(decision(gradeDossier(p,{...valid(p),support:plan,role:'plan'}),'independent'),false);
  assert.equal(decision(gradeDossier(p,{...valid(p),role:'derivative'}),'independent'),false);
 }
});
test('a timestamp is tied to its own recording and cannot support a retrospective re-recording',()=>{
 const p=DOSSIERS.harbor,a=valid(p);
 assert.equal(decision(gradeDossier(p,{...a,markSource:'h-rebuild'}),'mark'),false);
 assert.equal(decision(gradeDossier(p,{...a,audio:'h-rebuild',markSource:'h-rebuild'}),'trace'),false);
 assert.equal(decision(gradeDossier(p,{...a,mark:.9}),'mark'),false);
 assert.equal(decision(gradeDossier(p,{...a,mark:p.marks[0]}),'mark'),true);
});
test('open interpretation cannot change objective evidence grading',()=>{
 const p=DOSSIERS.glass,a=valid(p);
 assert.deepEqual(gradeDossier(p,{...a,reflection:'an open reading'}),gradeDossier(p,a));
 const result=gradeDossier(p,{...a,limit:'all'});
 assert.equal(decision(result,'limitation'),false);
 assert.equal(decision(result,'trace'),true);
});
test('audible evidence is original calculated samples and practice/transfer vary different attributes',()=>{
 const harbor=DOSSIERS.harbor,glass=DOSSIERS.glass,rate=12000;
 const source=harbor.music[harbor.rightAudio],level=harbor.music['h-rebuild'];
 const gaps=glass.music[glass.rightAudio],continuous=glass.music['g-demo'];
 assert.ok(source.starts[7]-source.starts[6]>2*(source.starts[1]-source.starts[0]));
 assert.ok(Math.abs(level.starts[7]-level.starts[6]-(level.starts[1]-level.starts[0]))<1e-10);
 assert.deepEqual(gaps.starts,continuous.starts);
 assert.ok(gaps.span[4]<continuous.span[4]/2);
 const wave=archiveAudio(glass,glass.rightAudio,rate);
 assert.equal(wave.length,Math.ceil(glass.duration*rate));
 assert.ok(wave.some(s=>Math.abs(s)>.25));
 assert.equal(archiveAudio(glass,'missing-source',rate),null);
 assert.equal(normalizeCursor(-1,4.1),0);
 assert.equal(normalizeCursor(2.063,4.1),2.05);
});
