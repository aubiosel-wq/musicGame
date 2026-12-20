import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,pitchAt,slidePitch,emptyDraft,update,grade,auditionPlan} from '../src/trombone-clef-seam-model.js';

const staffMap={
  bass:[40,41,43,45,47,48,50,52,53,55,57,59,60,62,64],
  tenor:[47,48,50,52,53,55,57,59,60,62,64,65,67,69,71],
};
const tube={
  4:[58,57,56,55,54,53,52],
  5:[62,61,60,59,58,57,56],
  6:[65,64,63,62,61,60,59],
};
const signed={
  guide:{midi:62,clefs:['bass','tenor'],rows:[11,7],choices:[[1,5],[4,6]],join:'tie',
    clock:[1440,1920,2400,3360],shared:[[0,480,50],[480,960,57],[2400,2880,65],[2880,3360,57]]},
  transfer:{midi:60,clefs:['tenor','bass'],rows:[6,10],choices:[[3,5],[6,6]],join:'attack',
    clock:[1100,1650,2200,3300],shared:[[0,550,64],[550,825,55],[2200,2750,55],[2750,3300,60]]},
};
const ids=['guide','transfer'];
const tone=e=>[e.startMs,e.endMs,e.midi];
const middle=p=>p.events.filter(n=>n.role===p.scope);
function write(id,{
  notation=signed[id].rows.map(n=>[n,0]), pipe=[signed[id].choices[0],signed[id].choices[0]],
  join=signed[id].join,
}={}){
  let d=emptyDraft(id);
  for(const [slot,[staff,alter]] of notation.entries())d=update(id,d,{type:'staff',slot,staff,alter});
  for(const [slot,[position,partial]] of pipe.entries())d=update(id,d,{type:'slide',slot,position,partial});
  return update(id,d,{type:'join',value:join});
}

test('independent natural clef maps and nominal open p4–p6 chart, without B-flat transposition',()=>{
  for(const key of ['bass','tenor'])for(let i=0;i<=14;i++){
    for(const a of [-1,0,1])assert.equal(pitchAt(key,i-2,a).midi,staffMap[key][i]+a);
  }
  for(const p of [4,5,6])for(let pos=1;pos<=7;pos++)assert.equal(slidePitch(pos,p),tube[p][pos-1]);
  assert.deepEqual([pitchAt('bass',6).name,pitchAt('tenor',6).name],['F3','C4']);
  assert.deepEqual([pitchAt('bass',11).name,pitchAt('tenor',7).name],['D4','D4']);
  assert.deepEqual([pitchAt('tenor',11).name,pitchAt('bass',9,1).name],['A4','B♯3']);
  assert.equal(pitchAt('treble',6),null);
  assert.equal(pitchAt('tenor',13),null);
  assert.equal(pitchAt('bass',9,2),null);
  assert.equal(slidePitch(0,5),null);
  assert.equal(slidePitch(4,7),null);
});

test('exhaustive exact placement versus concert sound, and only two stable documented setups',()=>{
  const range=Array.from({length:15},(_,i)=>i-2).flatMap(i=>[-1,0,1].map(a=>[i,a]));
  const configs=[4,5,6].flatMap(p=>Array.from({length:7},(_,i)=>[i+1,p]));
  for(const id of ids){
    const expected=signed[id];
    let glyphs=0, settings=0;
    for(const a of range)for(const b of range){
      const r=grade(id,write(id,{notation:[a,b]}));
      const reading=[a,b].map(([step,alter],i)=>staffMap[expected.clefs[i]][step+2]+alter);
      assert.equal(r.writtenPitch,reading.every(n=>n===expected.midi));
      assert.equal(r.notation,a[0]===expected.rows[0]&&a[1]===0&&b[0]===expected.rows[1]&&b[1]===0);
      assert.equal(r.passed,r.notation);
      if(r.passed)glyphs++;
    }
    for(const a of configs)for(const b of configs){
      const r=grade(id,write(id,{pipe:[a,b]}));
      const sounding=[a,b].map(([pos,p])=>tube[p][pos-1]);
      assert.equal(r.instrumentPitch,sounding.every(n=>n===expected.midi));
      assert.equal(r.stable,a[0]===b[0]&&a[1]===b[1]);
      assert.equal(r.passed,r.instrumentPitch&&r.stable);
      if(r.passed)settings++;
    }
    assert.equal(glyphs,1);
    assert.equal(settings,2);
  }
});

test('signed reference and both modes preserve real pitches, shared clocks and fixed contextual material',()=>{
  for(const id of ids){
    const s=getStudy(id), {midi,clefs,choices,join,clock:[start,seam,end,total],shared}=signed[id];
    assert.deepEqual([s.slots[0].clef,s.slots[1].clef],clefs);
    assert.equal(s.seamTick*s.tickMs,seam);
    assert.equal(s.durationMs,total);
    assert.equal(s.sourceJoin,join);
    assert.ok(s.slots.every(slot=>!Object.hasOwn(slot,'staff')&&!Object.hasOwn(slot,'position')));
    assert.deepEqual(auditionPlan(id).endpoints.map(e=>[e.staff,e.alter,e.position,e.partial]),[[null,null,null,null],[null,null,null,null]]);
    const expected=join==='tie'?[[start,end,midi]]:[[start,seam,midi],[seam,end,midi]];
    for(const config of choices){
      const draft=write(id,{pipe:[config,config]});
      assert.equal(grade(id,draft).passed,true);
      for(const scope of ['reference','written','instrument']){
        const p=auditionPlan(id,draft,scope);
        assert.equal(p.seamMs,seam);
        assert.equal(p.durationMs,total);
        assert.equal(p.state,join);
        assert.equal(p.joined,join==='tie');
        assert.deepEqual(middle(p).map(tone),expected);
        assert.deepEqual(middle(p).map(e=>e.slots),join==='tie'?[[0,1]]:[[0],[1]]);
        assert.deepEqual(p.events.filter(n=>n.role!==scope).map(tone),shared);
      }
    }
  }
});

test('copied clef height changes only written audition; enharmonic same sound still fails placement',()=>{
  const g=write('guide'), f=write('guide',{notation:[[11,0],[11,0]]});
  const result=grade('guide',f);
  assert.deepEqual([result.writtenPitch,result.notation,result.instrumentPitch,result.stable,result.join],
    [false,false,true,true,true]);
  const written=auditionPlan('guide',f,'written');
  assert.equal(written.state,'invalid-tie');
  assert.deepEqual(middle(written).map(tone),[[1440,1920,62],[1920,2400,69]]);
  assert.deepEqual(auditionPlan('guide',g,'instrument'),auditionPlan('guide',f,'instrument'));
  const copy=write('transfer',{notation:[[6,0],[6,0]]});
  assert.deepEqual(middle(auditionPlan('transfer',copy,'written')).map(tone),[[1100,1650,60],[1650,2200,53]]);
  const c=write('transfer'), bsharp=write('transfer',{notation:[[6,0],[9,1]]});
  const en=grade('transfer',bsharp);
  assert.deepEqual([en.writtenPitch,en.notation,en.instrumentPitch,en.stable,en.join,en.passed],
    [true,false,true,true,true,false]);
  assert.deepEqual(auditionPlan('transfer',bsharp,'written').events,auditionPlan('transfer',c,'written').events);
  assert.deepEqual(auditionPlan('transfer',bsharp,'instrument'),auditionPlan('transfer',c,'instrument'));
});

function proxy(events,lengthMs) {
  const signal=new Float64Array(lengthMs*48);
  for(const e of events){
    const a=e.startMs*48,b=e.endMs*48;
    for(let i=a;i<b;i++){
      const dt=i-a,remain=b-i;
      const s=Math.sin(2*Math.PI*e.hz*dt/48000);
      const carrier=e.wave==='triangle'?2*Math.asin(s)/Math.PI:s;
      signal[i]+=e.gain*carrier*Math.min(1,dt/(48*e.attackMs),remain/(48*e.releaseMs));
    }
  }
  return signal;
}
test('same-pitch physical foil sounds separate at the seam, no invented continuous carrier',()=>{
  const good=write('guide'), cross=write('guide',{pipe:[[1,5],[4,6]]}), extra=write('guide',{join:'attack'});
  const base=auditionPlan('guide',good,'instrument');
  const wrong=auditionPlan('guide',cross,'instrument');
  assert.deepEqual([wrong.state,wrong.joined],['invalid-tie',false]);
  assert.deepEqual(middle(wrong).map(tone),[[1440,1920,62],[1920,2400,62]]);
  const foil=grade('guide',cross);
  assert.deepEqual([foil.instrumentPitch,foil.notation,foil.join,foil.stable,foil.passed],[true,true,true,false,false]);
  const one=proxy(middle(base),base.durationMs), two=proxy(middle(wrong),wrong.durationMs);
  assert.ok(Math.abs(one[1920*48])>.003);
  assert.equal(two[1920*48],0);
  assert.deepEqual(auditionPlan('guide',extra,'instrument').events,wrong.events);
  assert.equal(grade('guide',extra).join,false);
  const erased=write('transfer',{join:'tie'}), valid=write('transfer');
  const fake=auditionPlan('transfer',erased,'instrument'), actual=auditionPlan('transfer',valid,'instrument');
  assert.deepEqual(middle(fake).map(tone),[[1100,2200,60]]);
  assert.deepEqual(middle(actual).map(tone),[[1100,1650,60],[1650,2200,60]]);
  assert.equal(grade('transfer',erased).join,false);
  assert.notDeepEqual(proxy(middle(fake),fake.durationMs),proxy(middle(actual),actual.durationMs));
});

test('strict edits, draft isolation, and blanks do not imply attacks or correct evidence',()=>{
  const d=emptyDraft('guide');
  assert.equal(grade('guide',d).passed,false);
  assert.deepEqual(middle(auditionPlan('guide',d,'written')),[]);
  assert.deepEqual(middle(auditionPlan('guide',d,'instrument')),[]);
  assert.equal(update('guide',d,{type:'staff',slot:0,staff:13,alter:0}),null);
  assert.equal(update('guide',d,{type:'slide',slot:0,position:7,partial:7}),null);
  assert.equal(update('guide',d,{type:'join',value:'glide'}),null);
  assert.equal(update('guide',d,{type:'staff',slot:0,staff:11,alter:0,passed:true}),null);
  assert.equal(grade('guide',{...d,score:true}),null);
  const p=update('guide',d,{type:'staff',slot:0,staff:11,alter:0});
  assert.deepEqual(middle(auditionPlan('guide',p,'written')).map(tone),[[1440,1920,62]]);
  assert.equal(d.slots[0].staff,null);
  assert.throws(()=>{p.slots[0].staff=0;},TypeError);
});
