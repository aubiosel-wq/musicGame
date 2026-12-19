import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,recordingPlan,recordAudition,update} from '../src/aria-prosody-studio-model.js';

const cases={
 guide:{
  meter:'4/4',tick:150,total:4950,stress:['cre','n5'],join:['n7','mi','al','i','a'],next:'n8',allowed:[60,90],all:[35,60,90,115],
  notes:[[74,0,4],[73,4,7],[71,7,8],[69,8,16],[71,16,20],[69,20,23],[67,23,24],[66,24,32]],
  piano:[[50,0,2],[57,4,6],[54,8,11],[57,14,16],[55,16,18],[57,20,22],[50,24,27],[54,28,30]],
 },
 transfer:{
  meter:'3/4',tick:105,total:2040,stress:['can','x1'],join:['x2','ta','o','a','o'],next:'x3',allowed:[100,160],all:[40,100,160,245,280],
  notes:[[65,0,2],[67,2,5],[64,5,9],[62,9,12],[65,12,17]],
  piano:[[53,0,1],[60,4,5],[58,8,9],[53,12,14],[57,15,17]],
 },
};
const write=(id,d,kind,value)=>update(id,d,{kind,value});
function start(id,{split=cases[id].allowed[0],withReference=true}={}){
 const s=cases[id],values={'stress-syllable':s.stress[0],'stress-note':s.stress[1],
  'join-note':s.join[0],first:s.join[1],second:s.join[2],mode:'continuous',split};
 if(id==='guide'&&withReference)Object.assign(values,{'reference-contour':'same-relative-contour','reference-scope':'not-vowel-boundaries'});
 let d=emptyDraft(id);
 for(const [kind,value] of Object.entries(values))d=write(id,d,kind,value);
 return d;
}
const played=(id,d)=>recordAudition(auditionPlan(id,d),true);
const listened=(id,d)=>recordAudition(recordingPlan(id,d),true);
const voice=(p)=>p.events.filter(e=>e.voice==='vowel');
const piano=(p)=>p.events.filter(e=>e.voice==='piano');
const note=(p,id)=>p.events.find(e=>e.noteId===id);
const selectNote=(p,id)=>p.events.filter(e=>e.noteId===id);
const coordinates=e=>[e.midi,e.atMs,e.durationMs];

test('independent signed Mutopia pitches and durations remain exact across tail of m5 to first half of m7',()=>{
 const s=getStudy('guide');
 assert.equal(s.source.kind,'public-domain-vocal-score');
 assert.match(s.source.edition,/Boosey.*1903.*Mutopia-2009\/08\/05-22/);
 assert.match(s.source.attribution,/不据此裁决/);
 assert.deepEqual(s.notes.map(n=>n.scoreTick),[8,12,15,16,24,28,31,32]);
 assert.deepEqual(s.notes.map(n=>[n.midi,n.startTick,n.endTick]),cases.guide.notes);
 assert.deepEqual(s.notes.map(n=>n.text),['Ca','ro','mio','ben','cre','di','mi ~ al','men']);
 assert.equal(s.words.stressWord,'credimi');
 assert.equal(s.syntheticOnly,true);assert.equal(s.pronunciationAssessed,false);
 const x=getStudy('transfer');
 assert.equal(x.source.kind,'original-transfer');
 assert.deepEqual(x.notes.map(n=>[n.midi,n.startTick,n.endTick]),cases.transfer.notes);
 assert.equal(x.words.phrase,'Canta ora piano');
});

test('each allowed in-note switch changes the audible segment while preserving one attack, immutable pitch/next clock and piano',()=>{
 for(const [id,s] of Object.entries(cases)){
  const fixed=auditionPlan(id,emptyDraft(id),'fixed');
  assert.deepEqual(fixed.events.map(coordinates),s.piano.map(([m,a,b])=>[m,a*s.tick,(b-a)*s.tick]));
  assert.equal(fixed.events.every(e=>e.voice==='piano'&&e.gain===.09),true);
  const candidates=s.allowed.map(split=>start(id,{split}));
  for(const [i,d] of candidates.entries()){
   const result=grade(id,d,played(id,d),listened(id,d)),p=auditionPlan(id,d),n=getStudy(id).notes.find(n=>n.id===s.join[0]);
   assert.equal(result.pass,true);assert.equal(p.durationMs,s.total);assert.equal(p.events.length,s.piano.length+s.notes.length);
   assert.deepEqual(voice(p).map(coordinates),s.notes.map(([m,a,b])=>[m,a*s.tick,(b-a)*s.tick]));
   assert.deepEqual(piano(p),fixed.events);assert.equal(selectNote(p,s.join[0]).length,1);
   assert.deepEqual(note(p,s.join[0]).segments,[
    {token:s.join[1],vowel:s.join[3],atMs:n.atMs,durationMs:s.allowed[i]},
    {token:s.join[2],vowel:s.join[4],atMs:n.atMs+s.allowed[i],durationMs:n.durationMs-s.allowed[i]},
   ]);
   assert.equal(result.switchAtMs,n.atMs+s.allowed[i]);assert.equal(result.attackCount,1);
   assert.equal(note(p,s.next).atMs,result.nextAtMs);
   assert.equal(note(p,s.stress[1]).gain,.18);
   assert.ok(voice(p).filter(e=>e.noteId!==s.stress[1]).every(e=>e.gain===.12));
  }
  assert.notDeepEqual(note(auditionPlan(id,candidates[0]),s.join[0]).segments,note(auditionPlan(id,candidates[1]),s.join[0]).segments);
 }
});

test('stress choice, its actual anchored gain, and its lexical validity are independent',()=>{
 const id='guide',d=start(id),p=auditionPlan(id,d),wrongSyllable=write(id,d,'stress-syllable','di');
 assert.deepEqual(auditionPlan(id,wrongSyllable).events,p.events);
 const x=grade(id,wrongSyllable,played(id,wrongSyllable),listened(id,wrongSyllable));
 assert.equal(x.lexicalPass,false);assert.equal(x.anchorPass,true);assert.equal(x.continuityPass,true);assert.equal(x.pass,false);
 const wrongSlot=write(id,d,'stress-note','n6'),other=auditionPlan(id,wrongSlot);
 assert.deepEqual(voice(p).map(coordinates),voice(other).map(coordinates));
 assert.equal(note(other,'n5').gain,.12);assert.equal(note(other,'n6').gain,.18);
 const g=grade(id,wrongSlot,played(id,wrongSlot),listened(id,wrongSlot));
 assert.equal(g.lexicalPass,true);assert.equal(g.anchorPass,false);assert.equal(g.nextPass,true);assert.equal(g.pass,false);
});

test('an actual reattack has two nonoverlapping same-MIDI notes, matching switch and following onset but fails the continuous evidence',()=>{
 for(const [id,s] of Object.entries(cases)){
  const d=start(id),wrong=write(id,d,'mode','reattack'),base=auditionPlan(id,d),p=auditionPlan(id,wrong);
  const [a,b]=selectNote(p,s.join[0]);
  assert.equal(a.midi,b.midi);assert.equal(a.atMs+a.durationMs,b.atMs);
  assert.equal(a.durationMs+b.durationMs,note(base,s.join[0]).durationMs);
  assert.deepEqual([a.segments[0],b.segments[0]],note(base,s.join[0]).segments);
  assert.deepEqual(note(p,s.next),note(base,s.next));assert.deepEqual(piano(p),piano(base));
  const g=grade(id,wrong,played(id,wrong),listened(id,wrong));
  assert.equal(g.splitPass,true);assert.equal(g.pairPass,true);assert.equal(g.nextPass,true);
  assert.equal(g.attackCount,2);assert.equal(g.continuityPass,false);assert.equal(g.pass,false);
 }
});

test('ordered vowels, correct note slot, and locally enough time on each vowel all need separate evidence',()=>{
 for(const [id,s] of Object.entries(cases)){
  const d=start(id),other=write(id,write(id,d,'first',s.join[2]),'second',s.join[1]);
  assert.deepEqual(note(auditionPlan(id,other),s.join[0]).segments.map(e=>e.vowel),[s.join[4],s.join[3]]);
  const reversed=grade(id,other,played(id,other),listened(id,other));
  assert.equal(reversed.pairPass,false);assert.equal(reversed.slotPass,true);assert.equal(reversed.continuityPass,true);
  const placed=write(id,d,'join-note',id==='guide'?'n6':'x3'),g=grade(id,placed,played(id,placed),listened(id,placed));
  assert.equal(g.pairPass,true);assert.equal(g.slotPass,false);assert.equal(g.nextPass,true);
  const checks=s.all.map(split=>{
   const x=write(id,d,'split',split);
   return [split,grade(id,x,played(id,x),listened(id,x)).splitPass];
  });
  assert.deepEqual(checks.filter(v=>v[1]).map(v=>v[0]),s.allowed);
  const unsplit=write(id,d,'mode','unsplit'),proof=grade(id,unsplit,played(id,unsplit),listened(id,unsplit));
  assert.equal(proof.attackCount,1);assert.equal(proof.continuityPass,false);assert.equal(proof.switchAtMs,null);
 }
});

test('byte-pinned professionally recorded guide scope offers only a relative opening contour, not exact pitches or vowel boundaries',()=>{
 const id='guide',d=start(id),r=recordingPlan(id,d),m=r.recording;
 assert.equal(r.kind,'recording');assert.equal(r.scope,'recording');assert.equal(r.durationMs,8550);
 assert.equal(m.path,'/assets/aria-prosody-oneill-reference.mp3');
 assert.equal(m.sha256,'120a3780c2d8d3e8891de732946745d79a3f1e9fce2648a7a79efc4413081ed7');
 assert.deepEqual([m.bytes,m.sourceStartMs,m.sourceEndMs],[103724,21450,30000]);
 const steps=a=>a.slice(1).map((p,i)=>p-a[i]);
 assert.deepEqual(m.writtenMidi,[74,73,71,69]);assert.deepEqual(m.observedPitchCentresMidi,[64,63,61,59]);
 assert.deepEqual(steps(m.writtenMidi),[-1,-2,-2]);assert.deepEqual(steps(m.observedPitchCentresMidi),[-1,-2,-2]);
 assert.equal(m.exactSyllableBoundaries,false);assert.equal(m.miAlEvidence,false);
 assert.equal(recordingPlan('transfer',start('transfer')),null);
 assert.equal(getStudy('transfer').reference,null);
});

test('guide requires both distinct real/audio proofs and bounded source choices; a correct rehearsal alone remains useful',()=>{
 const id='guide',d=start(id),a=played(id,d),r=listened(id,d);
 assert.equal(grade(id,d,a).rehearsalPass,true);assert.equal(grade(id,d,a).referencePass,false);assert.equal(grade(id,d,a).pass,false);
 assert.equal(grade(id,d,null,r).rehearsalPass,false);assert.equal(grade(id,d,null,r).referencePass,true);
 assert.equal(grade(id,d,r,a).pass,false);assert.equal(grade(id,d,a,a).referenceHeard,false);
 const reserved=start(id,{withReference:false});
 assert.equal(grade(id,reserved,played(id,reserved),listened(id,reserved)).referenceComplete,false);
 for(const [kind,value,field] of [['reference-contour','exact-pitches','referenceContourPass'],
  ['reference-scope','confirms-mi-al','referenceScopePass'],['reference-scope','exact-syllable-clock','referenceScopePass']]){
  const changed=write(id,d,kind,value),rpt=grade(id,changed,a,r);
  assert.equal(rpt.rehearsalPass,true);assert.equal(rpt.referenceHeard,true);assert.equal(rpt[field],false);assert.equal(rpt.pass,false);
 }
 assert.equal(grade(id,d,a,r).pass,true);
 const transfer=start('transfer');assert.equal(grade('transfer',transfer,played('transfer',transfer)).pass,true);
});

test('draft version edits, true undo and case resets do not allow stale completed plans, while recording persists independently',()=>{
 const id='guide',d=start(id),s=played(id,d),record=listened(id,d),flight=auditionPlan(id,d);
 const move=write(id,d,'split',90),back=write(id,move,'split',60);
 assert.deepEqual(back,d);
 for(const next of [move,back]){
  const check=grade(id,next,s,record);assert.equal(check.heard,false);assert.equal(check.referenceHeard,true);
 }
 assert.equal(grade(id,back,recordAudition(flight,true),record).heard,false);
 assert.equal(grade(id,back,played(id,back),record).pass,true);
 const fresh=start(id);assert.equal(grade(id,fresh,played(id,fresh),record).referenceHeard,false);
 assert.equal(grade(id,fresh,played(id,fresh),listened(id,fresh)).pass,true);
});

test('incomplete/fixed/forged plans never admit as auditions and public editing cannot alter source',()=>{
 const id='guide',draft=emptyDraft(id),full=start(id);
 assert.equal(recordAudition(auditionPlan(id,draft),true),null);
 assert.equal(recordAudition(auditionPlan(id,full,'fixed'),true),null);
 assert.equal(recordAudition(auditionPlan(id,full),false),null);
 assert.equal(recordAudition(structuredClone(auditionPlan(id,full)),true),null);
 assert.equal(recordAudition(recordingPlan(id,full),'true'),null);
 const view=getStudy(id);view.notes[0].midi=0;view.reference.writtenMidi[0]=0;
 assert.equal(getStudy(id).notes[0].midi,74);assert.equal(getStudy(id).reference.writtenMidi[0],74);
 const run=auditionPlan(id,full);
 assert.ok(Object.isFrozen(run)&&Object.isFrozen(run.events[0])&&Object.isFrozen(run.events[1].segments));
 assert.deepEqual(write(id,draft,'split',150),draft);
 assert.equal(auditionPlan('other',draft),null);assert.equal(grade('other',null),null);
});
