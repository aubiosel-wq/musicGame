import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,PLACEMENTS,publicMeta,newDraft,put,clear,draftScore,auditionPlan,grade,midiHz} from '../src/octave-exchange-atelier-model.js';

const fixtures={
  guide:{step:250,ticks:16,meter:4,stop:4000,lower:[0,1,2,4,6,8,10,12,14],
    originalB:[[0,4,64],[4,8,65],[8,12,64],[12,16,65]],
    a:[[55,57,55,57,62,60,55,57,62],[55,57,55,57,62,60,55,62,57]],
    native:[[9,7,9,8,3,4,9,8,3],[9,7,9,8,3,4,9,3,8]],witness:1,kind:'weak-neighbor',foilSlot:4,foilPitch:58},
  transfer:{step:300,ticks:12,meter:3,stop:3600,lower:[0,2,4,6,7,10],
    originalB:[[0,2,64],[2,4,66],[4,6,59],[6,10,62],[10,12,64]],
    a:[[55,57,55,55,54,55],[60,57,55,55,54,55]],
    native:[[9,9,4,7,8,9],[4,9,4,7,8,9]],witness:6,kind:'tied-resolution',foilSlot:1,foilPitch:59},
};
const editions=Object.keys(fixtures);
const pitch=(caseId,d,slot,midi)=>put(caseId,d,{kind:'pitch',slot,midi});
const tie=(caseId,d,slot,tieOut)=>put(caseId,d,{kind:'tie',slot,tieOut});
const placement=(caseId,d,p)=>put(caseId,d,{kind:'placement',placement:p});
const witness=(caseId,d,tick)=>put(caseId,d,{kind:'witness',tick});
function write(caseId,i=0,{move='lower-up',join=true,marker=fixtures[caseId].witness}={}) {
  let d=newDraft(caseId);
  fixtures[caseId].a[i].forEach((p,slot)=>{d=pitch(caseId,d,slot,p);});
  if(caseId==='transfer'&&join)d=tie(caseId,d,2,true);
  return witness(caseId,placement(caseId,d,move),marker);
}
const times=event=>[event.at,event.endTick??event.end,event.midi];
const via=(d,tick)=>d.windows.find(w=>w.tick===tick);
const events=(which,d,edition,part='both')=>auditionPlan(which,d,{edition,part}).events;

test('signed public material is real score/meter and contains no hidden answer, required tick or lower pitches',()=>{
  for(const id of editions){
    const f=fixtures[id],p=publicMeta(id);
    assert.equal(p,CASES[id]);
    assert.deepEqual([p.meter,p.barCount,p.tickCount,p.stepMs,p.durationMs],[f.meter,2,f.ticks,f.step,f.stop]);
    assert.deepEqual(p.upper.map(times),f.originalB);
    assert.deepEqual(p.lowerSlots.map(n=>n.at),f.lower);
    assert.ok(p.lowerSlots.every(n=>!Object.hasOwn(n,'midi')&&!Object.hasOwn(n,'tieOut')));
    assert.equal(Object.hasOwn(p,'witnessTick'),false);
    assert.equal(Object.hasOwn(p,'expected'),false);
    assert.equal(p.witnessKind,f.kind);
    assert.equal(Object.isFrozen(p.upper),true);
    assert.equal(draftScore(id,newDraft(id)).a.every(row=>row.midi===null),true);
  }
  assert.notDeepEqual(CASES.guide.allowedPitches.map(p=>p%12),CASES.transfer.allowedPitches.map(p=>p%12));
});

test('both independently authored pitch lines per edition pass actual octave exchange in either registral direction',()=>{
  for(const id of editions)for(const index of [0,1]){
    const f=fixtures[id];
    for(const move of ['lower-up','upper-down']){
      const d=write(id,index,{move}),report=grade(id,d);
      assert.equal(report.pass,true,JSON.stringify(report));
      assert.deepEqual(report.checks,{integrity:true,complete:true,exchange:true,witness:true});
      assert.equal(report.original.pass,true);
      assert.equal(report.exchanged.pass,true);
      assert.equal(report.hearingVerified,false);
      assert.equal(report.performanceMeasured,false);
      assert.deepEqual(report.original.windows.map(w=>w.semitones),f.native[index]);
      assert.deepEqual(report.exchanged.windows.map(w=>w.semitones),f.native[index].map(n=>12-n));
      assert.equal(via(report.original,f.witness).interval,'P5');
      assert.equal(via(report.exchanged,f.witness).interval,'P4');
      assert.equal(via(report.exchanged,f.witness).bassLine,'b');
      assert.equal(via(report.exchanged,f.witness).aboveLine,'a');
    }
    assert.notDeepEqual(fixtures[id].a[0],fixtures[id].a[1]);
  }
});

test('source identity, complete gate timing, and event matches are preserved by both real octave placements',()=>{
  for(const id of editions)for(const index of [0,1]){
    const unshifted=events(id,write(id,index),'original');
    for(const p of PLACEMENTS){
      const x=write(id,index,{move:p.id}),changed=events(id,x,'exchanged'),good=['lower-up','upper-down'].includes(p.id);
      assert.equal(changed.length,unshifted.length);
      assert.equal(changed.map(e=>e.id).join(),unshifted.map(e=>e.id).join());
      for(const [i,n] of changed.entries()){
        const o=unshifted[i],m=o.midi+(o.line===p.line?p.delta:0);
        assert.equal(n.midi,m);
        assert.equal(n.hz,midiHz(m));
        assert.equal(n.role,good?(o.role==='lower'?'upper':'lower'):o.role);
        assert.equal(n.gain,o.gain);
        assert.deepEqual(n.segments,o.segments);
        assert.deepEqual([n.at,n.endTick,n.startMs,n.endMs],[o.at,o.endTick,o.startMs,o.endMs]);
      }
      assert.deepEqual(changed.filter(e=>e.line==='a'),events(id,x,'exchanged','a'));
      assert.deepEqual(changed.filter(e=>e.line==='b'),events(id,x,'exchanged','b'));
    }
  }
});

test('lower-up and upper-down are exact octave-register equivalents, not a name-only flip or a melodic mirror',()=>{
  for(const id of editions){
    const up=events(id,write(id,0,{move:'lower-up'}),'exchanged'),down=events(id,write(id,0,{move:'upper-down'}),'exchanged');
    assert.equal(up.length,down.length);
    assert.ok(up.every((n,i)=>n.id===down[i].id&&n.midi-down[i].midi===12&&n.hz===2*down[i].hz));
    const station=write(id,0,{move:'upper-up'}),wrong=grade(id,station);
    assert.equal(wrong.original.pass,true);
    assert.equal(wrong.exchanged.pass,false);
    assert.equal(wrong.checks.exchange,false);
    const idle=grade(id,write(id,0,{move:null}));
    assert.equal(idle.checks.exchange,false);
    assert.equal(idle.pass,false);
  }
});

test('legal weak upper neighbor is literally a P4 over the new held bass, safely stepwise in and out',()=>{
  const d=write('guide'),g=grade('guide',d),rows=[0,1,2].map(t=>via(g.exchanged,t));
  assert.deepEqual(rows.map(w=>[w.tick,w.bassMidi,w.aboveMidi,w.interval,w.strong]),
    [[0,64,67,'m3',true],[1,64,69,'P4',false],[2,64,67,'m3',true]]);
  assert.equal(rows[0].bassEvent,rows[2].bassEvent);
  assert.equal(rows[1].kind,'weak-neighbor');
  assert.ok(rows[1].bassEvent.startsWith('b'));
  assert.equal(g.witness.ok,true);
  assert.equal(grade('guide',witness('guide',d,2)).pass,false);
  assert.equal(grade('guide',witness('guide',d,null)).witness.ok,false);
});

test('accented original P5 becomes a prepared 4–3 above the actual swapped bass with a continuous tied sound',()=>{
  const d=write('transfer'),report=grade('transfer',d),rows=[4,6,7].map(t=>via(report.exchanged,t));
  assert.deepEqual(rows.map(w=>[w.tick,w.bassMidi,w.aboveMidi,w.interval,w.strong]),
    [[4,59,67,'m6',true],[6,62,67,'P4',true],[7,62,66,'M3',false]]);
  assert.equal(rows[0].aboveEvent,rows[1].aboveEvent);
  assert.equal(rows[1].bassEvent,rows[2].bassEvent);
  assert.equal(rows[1].kind,'tied-resolution');
  assert.deepEqual(report.witness,{tick:6,kind:'tied-resolution',ok:true,required:'tied-resolution'});
  const played=events('transfer',d,'exchanged','a');
  assert.equal(played.length,5);
  assert.deepEqual(played.find(n=>n.at===4),{
    id:'a2',line:'a',role:'upper',midi:67,note:'G4',hz:midiHz(67),at:4,endTick:7,length:3,
    segments:['a2','a3'],startMs:1200,endMs:2100,start:1.2,end:2.1,gain:.085,
  });
  assert.equal(played.some(n=>n.startMs===1800),false);
});

test('same attack count, same timings, original-consonant strong fifth fails only after actual exchange in both editions',()=>{
  for(const id of editions){
    const f=fixtures[id],d=write(id,1),bad=pitch(id,d,f.foilSlot,f.foilPitch),r=grade(id,bad);
    const tick=f.lower[f.foilSlot];
    assert.equal(r.original.pass,true);
    assert.equal(r.exchanged.pass,false);
    assert.equal(r.checks.witness,true); // other legitimate witness does not excuse this new unprepared location.
    assert.deepEqual(r.exchanged.issues,[{code:'unhandled-fourth',tick,line:null}]);
    assert.equal(via(r.original,tick).interval,'P5');
    const wrong=via(r.exchanged,tick);
    assert.equal(wrong.interval,'P4');
    assert.equal(wrong.strong,true);
    const valid=events(id,d,'exchanged'),invalid=events(id,bad,'exchanged');
    assert.deepEqual(invalid.map(n=>[n.startMs,n.endMs,n.line]),valid.map(n=>[n.startMs,n.endMs,n.line]));
    assert.notDeepEqual(invalid,valid);
    assert.deepEqual(events(id,bad,'exchanged','b'),events(id,d,'exchanged','b'));
  }
});

test('identical written pitches and slots with a reattack do not pass as a prepared suspended fourth',()=>{
  const d=write('transfer'),breakTie=tie('transfer',d,2,false),r=grade('transfer',breakTie);
  assert.equal(r.original.pass,true);
  assert.equal(r.exchanged.pass,false);
  assert.equal(r.witness.ok,false);
  assert.deepEqual(r.exchanged.issues,[{code:'unhandled-fourth',tick:6,line:null}]);
  const safe=events('transfer',d,'exchanged','a'),foil=events('transfer',breakTie,'exchanged','a');
  assert.equal(foil.length,safe.length+1);
  assert.deepEqual(foil.filter(n=>n.midi===67&&n.at>=4&&n.at<7).map(n=>[n.startMs,n.endMs]),
    [[1200,1800],[1800,2100]]);
  assert.deepEqual(draftScore('transfer',d).a.map(times),draftScore('transfer',breakTie).a.map(times));
  assert.deepEqual(events('transfer',d,'exchanged','b'),events('transfer',breakTie,'exchanged','b'));
});

test('actual original dissonance, parallel perfect motion and an out-of-order rail cannot be masked by a valid witness',()=>{
  const d=write('guide');
  const dissonance=grade('guide',pitch('guide',d,4,60)); // C4-F4, P4 in the ORIGINAL.
  assert.ok(dissonance.original.issues.some(x=>x.code==='original-local-dissonance'&&x.tick===6));
  const d5=pitch('guide',pitch('guide',d,2,57),3,58); // A3-E4 to Bb3-F4, two ascending P5s.
  const parallel=grade('guide',d5);
  assert.ok(parallel.original.issues.some(x=>x.code==='parallel-fifths'&&x.tick===4));
  const order=grade('guide',pitch('guide',d,0,65));
  assert.equal(order.original.checks.texture,false);
  assert.equal(order.checks.exchange,false);
  assert.equal(order.pass,false);
  const wrongWindow=via(order.original,0);
  assert.equal(wrongWindow.bassLine,'b'); // geometry's nominated A rail is not the sounding bass.
  assert.equal(wrongWindow.semitones,1);
  const book=grade('guide',pitch('guide',d,0,64));
  assert.equal(via(book.original,0).interval,'P1');
  assert.equal(via(book.original,0).bassLine,null);
});

test('malformed ties are explicitly rejected and never merge differently pitched segments into one event',()=>{
  const d=write('transfer'),broken=pitch('transfer',d,3,57),g=grade('transfer',broken);
  assert.equal(g.original.checks.ties,false);
  assert.ok(g.original.issues.some(x=>x.code==='broken-tie'&&x.tick===4));
  assert.deepEqual(events('transfer',broken,'exchanged','a').filter(x=>x.at>=4&&x.at<7).map(times),
    [[4,6,67],[6,7,69]]);
  assert.equal(tie('transfer',d,5,true),d);
  assert.equal(pitch('transfer',d,2,999),d);
});

test('invalid or cross-edition draft cannot supply new notes, switch metadata or award witness; explicit silent classification is labeled',()=>{
  const bad=write('guide');
  assert.equal(grade('transfer',bad).checks.integrity,false);
  assert.equal(grade('transfer',bad).pass,false);
  assert.equal(auditionPlan('transfer',bad,{edition:'exchanged',part:'a'}).events.length,0);
  assert.deepEqual(auditionPlan('transfer',bad,{edition:'original',part:'b'}).events.map(times),fixtures.transfer.originalB);
  assert.equal(grade('guide',clear('guide')).checks.complete,false);
  assert.equal(grade('guide',bad,{evidence:'notated'}).evidence,'notated');
  assert.equal(grade('guide',bad,{evidence:'notated'}).hearingVerified,false);
  assert.throws(()=>auditionPlan('guide',bad,{part:'wrong'}),TypeError);
  assert.throws(()=>grade('guide',bad,{evidence:'verified-hearing'}),TypeError);
});
