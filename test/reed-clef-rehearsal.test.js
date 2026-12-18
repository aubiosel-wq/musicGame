import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,CLEFS,midi,parse,name,nominal,stepFor,ledgerCount,ledgerSteps,partOf,draftFor,copy,inspect,playPlan} from '../src/reed-clef-rehearsal-model.js';
const {guide,transfer}=CASES;
test('bass, tenor and treble anchors; same pitch moves different number of positions; ledger line count/render agree',()=>{
 for(const [clef,n] of [['bass','F3'],['tenor','C4'],['treble','G4']])assert.equal(name({d:CLEFS[clef].base+CLEFS[clef].anchorStep,a:0}),n);
 assert.equal(stepFor('bass',parse('C4')),10);assert.equal(stepFor('tenor',parse('C4')),6);
 for(let step=-7;step<=14;step++)assert.equal(ledgerCount(step),ledgerSteps(step).length);
 assert.deepEqual(ledgerSteps(11),[10]);assert.deepEqual(ledgerSteps(12),[10,12]);
});
test('clarinet transposes a major second, oboe and bassoon read concert; sound-equal false spelling remains separate',()=>{
 assert.equal(name(nominal(parse('E4'),'clarinet')),'F♯4');
 assert.equal(name(nominal(parse('Bb4'),'clarinet')),'C5');
 assert.equal(name(nominal(parse('Eb4'),'oboe')),'E♭4');
 assert.equal(name(nominal(parse('Eb4'),'bassoon')),'E♭4');
 const x=draftFor(guide,['bass','tenor'],true),g=parse('Gb4');
 x.notes.clarinet[3]={step:stepFor('treble',g),acc:g.a};
 const r=inspect(guide,x);assert.equal(r.sound,true);assert.equal(r.written,false);assert.equal(r.reading,true);
 assert.equal(partOf(guide,x,'clarinet',3).sound,midi(parse('E4').d));
});
test('correct sounding over-ledger part, stale noteheads, true repair and both independent held-out clef plans',()=>{
 const baseline=draftFor(guide,['bass','bass'],true);
 assert.deepEqual(((r)=>[r.sound,r.written,r.reading])(inspect(guide,baseline)),[true,true,false]);
 assert.deepEqual(inspect(guide,baseline).issues.map(i=>i.i),[5,6]);
 const stale=copy(baseline);stale.clefs[1]='tenor';
 const r=inspect(guide,stale);assert.equal(r.sound,false);assert.ok(r.crossings.length>0);
 assert.equal(partOf(guide,stale,'bassoon',4).sound,69);
 const plans=[draftFor(transfer,['bass','tenor','tenor'],true),draftFor(transfer,['bass','bass','tenor'],true)];
 for(const plan of plans)assert.equal(inspect(transfer,plan).pass,true);
 assert.notDeepEqual(plans[0].notes.bassoon,plans[1].notes.bassoon);
 assert.deepEqual(playPlan(transfer,plans[0],plans[0],'all',['draft']),playPlan(transfer,plans[1],plans[1],'all',['draft']));
 assert.equal(inspect(transfer,draftFor(transfer,['bass','tenor','bass'],true)).reading,false);
});
test('original reference, different lead families/meters and each Web Audio stem maintain exact onsets, duration and pitch',()=>{
 for(const c of [guide,transfer]){
  const corrected=draftFor(c,['bass',...Array(c.bars-1).fill('tenor')],true),orig=draftFor(c);
  for(const stem of ['all','oboe','clarinet','bassoon']){
   const want=playPlan(c,corrected,orig,stem,['reference']),actual=playPlan(c,corrected,orig,stem,['draft']);
   assert.deepEqual(actual.events.map(({take,...t})=>t),want.events.map(({take,...t})=>t));
   for(const row of actual.events)assert.ok(Math.abs(row.end-row.at-(c.score[row.part][row.i].len*c.on))<1e-10);
  }
  const a=playPlan(c,corrected,orig,'all',['incoming']),b=playPlan(c,corrected,orig,'all',['draft']);
  assert.deepEqual(a.events.map(({at,end})=>[at,end]),b.events.map(({at,end})=>[at,end]));
  assert.notDeepEqual(a.events.map(n=>n.pitch),b.events.map(n=>n.pitch));
 }
 assert.deepEqual([guide.lead,transfer.lead],['oboe','clarinet']);assert.deepEqual([guide.beats,transfer.beats],[4,3]);
});
