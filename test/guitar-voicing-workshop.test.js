import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  getStudy,emptyDraft,update,grade,fretToMidi,majorTriadInversion,auditionPlan
} from '../src/guitar-voicing-workshop-model.js';

const tuning={6:40,5:45,4:50,3:55,2:59,1:64};
const valid={
  guide:{pitches:[48,52,55],low:[[5,3],[4,2],[3,0]],high:[[6,8],[5,7],[4,5]],inversion:'root'},
  transfer:{pitches:[55,58,63],low:[[4,5],[3,3],[2,4]],high:[[5,10],[4,8],[3,8]],inversion:'first'},
};
const alternate=[[6,15],[5,13],[4,13]];
const ids=['guide','transfer'];
function from(id, overrides={}){
  const {low,high,inversion}={...valid[id],...overrides};
  let d=emptyDraft(id);
  for(const [window,list] of Object.entries({low,high})){
    for(const [note,[string,fret]] of list.entries()){
      d=update(id,d,{kind:'string',window,note,value:string});
      d=update(id,d,{kind:'fret',window,note,value:fret});
    }
  }
  return update(id,d,{kind:'inversion',value:inversion});
}
const sounds=plan=>plan.events.map(e=>[e.midi,e.atMs,e.durationMs]);

test('standard tuning orders physical strings 6 to 1; each fret adds one semitone, not a pitch-class alias',()=>{
  const s=getStudy('guide');
  assert.deepEqual(s.strings.map(x=>[x.id,x.openMidi,x.pitch]),[
    [6,40,'E2'],[5,45,'A2'],[4,50,'D3'],[3,55,'G3'],[2,59,'B3'],[1,64,'E4']
  ]);
  for (const [n,open] of Object.entries(tuning)) for(let f=0;f<=15;f++) assert.equal(fretToMidi(Number(n),f),open+f);
  assert.equal(fretToMidi('6',0),null);
  assert.equal(fretToMidi(6,'8'),null);
  assert.equal(fretToMidi(6,16),null);
  assert.equal(fretToMidi(0,5),null);
});

test('public target score and physical rules contain no solved string locations or inversion labels for a case',()=>{
  for(const id of ids){
    const s=getStudy(id);
    assert.deepEqual(s.notes.map(n=>n.midi),valid[id].pitches);
    assert.deepEqual(s.windows.map(w=>[w.id,w.minFret,w.maxFret,w.maxSpan]),[['low',0,5,4],['high',5,15,4]]);
    assert(s.notes.every(n=>n.atMs===0&&n.durationMs===1250&&!Object.hasOwn(n,'fret')&&!Object.hasOwn(n,'string')));
    assert.equal(s.openFretCountsTowardSpan,false);
    assert.equal(s.physicalTechniqueAssessed,false);
    for(const key of ['inversion','expectedInversion','answer','rootClass','positions'])assert(!Object.hasOwn(s,key));
  }
});

test('guide and both held-out high voicings preserve exact pitches and original sounding durations',()=>{
  for(const [id,extra] of [['guide',{}],['transfer',{}],['transfer',{high:alternate}]]){
    const d=from(id,extra), r=grade(id,d);
    assert(r.pass&&r.complete&&r.inversionPass&&r.voicingPass);
    assert.equal(r.targetBassMidi,valid[id].pitches[0]);
    assert(r.voicings.every(v=>v.windowPass&&v.pitchPass&&v.spanPass&&v.noDoubleString&&v.pass));
    const fixed=auditionPlan(id,'fixed',d);
    assert.deepEqual(sounds(fixed),valid[id].pitches.map(midi=>[midi,0,1250]));
    assert(fixed.events.every(n=>n.voice==='reference'&&n.string===null&&n.fret===null));
    for(const window of ['low','high']){
      const p=auditionPlan(id,window,d);
      assert.deepEqual(sounds(p),sounds(fixed));
      assert.equal(p.durationMs,1450);
      assert(p.events.every(e=>e.voice==='guitar'));
      assert.equal(new Set(p.events.map(e=>e.string)).size,3);
      assert.deepEqual(p.events.map(e=>[e.string,e.fret]),extra[window]??valid[id][window]);
    }
  }
  const a=auditionPlan('transfer','high',from('transfer'));
  const b=auditionPlan('transfer','high',from('transfer',{high:alternate}));
  assert.notDeepEqual(a.events.map(e=>e.string),b.events.map(e=>e.string));
  assert.deepEqual(sounds(a),sounds(b));
  assert.equal(grade('guide',from('guide')).voicings[0].span,1,'open G string is not a fretted reach');
});

test('independent finite search finds exactly the signed placements in each local window',()=>{
  function candidates(midi,lo,hi){
    return Object.entries(tuning).flatMap(([s,m])=>midi-m>=lo&&midi-m<=hi?[[Number(s),midi-m]]:[]);
  }
  const order=xs=>xs.map(x=>JSON.stringify(x)).sort();
  for(const id of ids){
    for(const {id:window,minFret,maxFret} of getStudy(id).windows){
      const [a,b,c]=valid[id].pitches.map(m=>candidates(m,minFret,maxFret));
      const expected=[];
      for(const A of a)for(const B of b)for(const C of c){
        const chain=[A,B,C],positive=chain.map(x=>x[1]).filter(x=>x>0);
        if(new Set(chain.map(x=>x[0])).size===3&&Math.max(...positive)-Math.min(...positive)<=4)expected.push(chain);
      }
      const wanted=id==='transfer'&&window==='high'?[valid[id][window],alternate]:[valid[id][window]];
      assert.deepEqual(order(expected),order(wanted));
      assert(expected.every(entries=>grade(id,from(id,{[window]:entries})).pass));
    }
  }
});

test('same physical string cannot represent a chord even when every row says the correct pitch and span',()=>{
  const d=from('guide',{high:[[6,8],[6,12],[5,10]]});
  const high=grade('guide',d).voicings[1];
  assert(high.complete&&high.pitchPass&&high.windowPass&&high.spanPass);
  assert(!high.noDoubleString&&!high.pass&&high.renderedInversion===null);
  assert.deepEqual(high.conflicts,[6]);
  assert.deepEqual(high.notes.map(n=>n.conflicting),[true,true,false]);
  const p=auditionPlan('guide','high',d);
  assert.deepEqual(p.conflicts,[6]);
  assert.deepEqual(p.events,[]);

  const transfer=from('transfer',{low:[[3,0],[3,3],[2,4]]});
  const low=grade('transfer',transfer).voicings[0];
  assert(low.pitchPass&&low.spanPass&&low.windowPass&&!low.noDoubleString);
  assert.deepEqual(auditionPlan('transfer','low',transfer).events,[]);
});

test('inversion is independent: correct placement with wrong written inversion; same inversion or pitch classes with wrong octave',()=>{
  const d=from('transfer',{inversion:'root'});
  const r=grade('transfer',d);
  assert(r.voicingPass&&!r.inversionPass&&!r.pass);
  assert.equal(r.expectedInversion,'first');
  const sameInversion=from('transfer',{high:[[5,10],[4,8],[1,11]]});
  const high=grade('transfer',sameInversion).voicings[1];
  assert(high.windowPass&&high.spanPass&&high.noDoubleString&&!high.pitchPass&&!high.pass);
  assert.equal(high.renderedInversion,'first');
  assert.deepEqual(auditionPlan('transfer','high',sameInversion).events.map(e=>e.midi),[55,58,75]);
  assert(grade('transfer',sameInversion).inversionPass&&!grade('transfer',sameInversion).pass);
  const swappedBass=from('transfer',{high:[[2,8],[4,8],[3,8]]});
  const shifted=grade('transfer',swappedBass).voicings[1];
  assert.equal(shifted.bassMidi,58);
  assert.equal(shifted.renderedInversion,'second');
  assert(shifted.windowPass&&shifted.spanPass&&shifted.noDoubleString&&!shifted.pitchPass);
  assert.equal(majorTriadInversion(3,[63,55,58]),'first');
  assert.equal(majorTriadInversion(3,[67,58,63]),'second');
  assert.equal(majorTriadInversion(3,[63,70,79]),'root');
  assert.equal(majorTriadInversion(3,[63,55,55]),null);
  assert.equal(majorTriadInversion(3,[48,52,55]),null);
});

test('window membership and local fretted reach remain independently meaningful even for exact pitch rows',()=>{
  const remapped=grade('guide',from('guide',{low:valid.guide.high}));
  const low=remapped.voicings[0];
  assert(low.pitchPass&&low.spanPass&&low.noDoubleString&&!low.windowPass&&!low.pass);
  const reach=grade('transfer',from('transfer',{high:[[6,15],[4,8],[3,8]]})).voicings[1];
  assert(reach.pitchPass&&reach.windowPass&&reach.noDoubleString&&!reach.spanPass&&!reach.pass);
  assert.equal(reach.span,7);
});

test('partial and malformed writes cannot fabricate completion, time, or reference score changes',()=>{
  const base=emptyDraft('guide');
  for(const action of [
    {kind:'string',window:'low',note:0,value:'5'},{kind:'fret',window:'low',note:0,value:-1},
    {kind:'string',window:'low',note:9,value:5},{kind:'fret',window:'unknown',note:0,value:5},
    {kind:'inversion',value:'third'}
  ])assert.deepEqual(update('guide',base,action),base);
  assert(!grade('guide',base).complete);
  const d=update('guide',from('guide'),{kind:'fret',window:'low',note:0,value:null});
  assert(!grade('guide',d).complete);
  assert.deepEqual(sounds(auditionPlan('guide','low',d)),[[52,0,1250],[55,0,1250]]);
  assert.deepEqual(auditionPlan('guide','fixed',d),auditionPlan('guide','fixed',base));
  assert(!grade('transfer',d).complete);
  assert.equal(auditionPlan('guide','reference',d),null);
  for(const bad of [undefined,null,'__proto__','constructor','missing']){
    assert.equal(getStudy(bad),null);
    assert.equal(grade(bad,d),null);
    assert.equal(emptyDraft(bad),null);
    assert.equal(auditionPlan(bad),null);
  }
  const s=getStudy('transfer');s.strings[0].openMidi=0;s.notes[0].midi=0;s.windows[0].maxFret=0;
  assert.deepEqual(sounds(auditionPlan('transfer')),[[55,0,1250],[58,0,1250],[63,0,1250]]);
  assert.equal(getStudy('transfer').strings[0].openMidi,40);
  assert.equal(getStudy('transfer').windows[0].maxFret,5);
});
