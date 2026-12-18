import test from 'node:test';
import assert from 'node:assert/strict';
import {BRIEFS,blankDraft,setNote,gradeScore,audioPlan,demoDraft,exportComparison} from '../src/development-editor-model.js';

test('two coherent orders and alternate transpositions can pass each 8-bar commission',()=>{
 for(const brief of Object.values(BRIEFS)){
  for(const order of ['shift-first','stretch-first']) for(const alternate of [false,true]){
   const score=demoDraft(brief,order,alternate);
   assert.equal(gradeScore(brief,score,order).pass,true,brief.id+' '+order);
   assert.equal(gradeScore(brief,score,order==='shift-first'?'stretch-first':'shift-first').pass,false);
  }
  assert.equal(gradeScore(brief,blankDraft(),'shift-first').pass,false);
 }
});

test('actual note length, relative pitch and final time are checked and immutable opening cannot be overwritten',()=>{
 const brief=BRIEFS.transfer;
 const reference=demoDraft(brief),badIntervals=structuredClone(reference),badDuration=structuredClone(reference);
 assert.equal(setNote(reference,0,0,{at:0,pitch:65,length:2}),reference);
 badIntervals[2][1].pitch++;
 assert.equal(gradeScore(brief,badIntervals,'shift-first').first,false);
 badDuration[4][0].length=1;
 assert.equal(gradeScore(brief,badDuration,'shift-first').second,false);
 const wrongTail=structuredClone(reference);wrongTail[7][2].length=2;
 assert.equal(gradeScore(brief,wrongTail,'shift-first').finish,false);
 const wrongRecap=structuredClone(reference);wrongRecap[6][0].pitch--;
 assert.equal(gradeScore(brief,wrongRecap,'shift-first').return,false);
});

test('rejects overlapping notes, impossible insertions and missing bridge',()=>{
 const brief=BRIEFS.guide,score=demoDraft(brief);
 assert.equal(setNote(score,2,7,{at:7,pitch:62,length:4}),score);
 const overlap=setNote(score,2,1,{at:1,pitch:62,length:1});
 assert.equal(gradeScore(brief,overlap,'shift-first').legal,false);
 const noBridge=structuredClone(score);noBridge[3]=[];
 assert.equal(gradeScore(brief,noBridge,'shift-first').first,false);
 assert.equal(gradeScore(brief,{length:8},'shift-first').pass,false);
});

test('actual score transport uses event timing, retained before differs and export is independent',()=>{
 const brief=BRIEFS.guide,before=demoDraft(brief),after=demoDraft(brief,'shift-first',true);
 const tempo=60/brief.tempo;
 const plan=audioPlan(brief,after);
 const aug=plan.events.filter(e=>e.part==='upper1'&&e.at>=4*plan.unit&&e.at<6*plan.unit);
 assert.deepEqual(aug.map(e=>Math.round((e.at-4*plan.unit)/tempo)),brief.theme.map(e=>e.at));
 assert.deepEqual(aug.map(e=>Math.round(e.length/tempo)),brief.theme.map(e=>e.length));
 assert.notDeepEqual(audioPlan(brief,before).events,plan.events);
 assert.equal(audioPlan(brief,after,{fixed:true,count:2}).duration,plan.unit*2);
 const exported=exportComparison(brief,before,after,'shift-first');
 assert.equal(exported.checks.pass,true);
 const original=exported.draftAfter[7][0].pitch;
 after[7][0].pitch+=2;
 assert.equal(exported.draftAfter[7][0].pitch,original);
});

test('D-minor tertian closure with a rest and a one-note chord-tone bridge are legal alternatives',()=>{
 const brief=BRIEFS.transfer, score=demoDraft(brief);
 score[3]=[{at:3,length:2,pitch:77}]; // F5 is in the D-minor tonic chord.
 score[7]=[{at:0,length:1,pitch:69},{at:2,length:2,pitch:65},{at:4,length:4,pitch:62}];
 assert.equal(gradeScore(brief,score,'shift-first').pass,true);
 score[3][0].pitch=78;
 assert.equal(gradeScore(brief,score,'shift-first').first,false);
});
