import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/bass-pedal-point-model.js';

const ids=['guide','transfer'];
const expected={
  guide:{held:'a',foil:'b',pitch:48,length:560,ends:[640,1200,1760],total:1860,
    chords:['C','G7','F'],upper:[[60,64,67],[59,62,65,67],[60,65,69]]},
  transfer:{held:'b',foil:'a',pitch:40,length:460,ends:[540,1000,1460],total:1560,
    chords:['E','B7','C♯m'],upper:[[64,68,71],[63,66,69,71],[61,64,68]]},
};
function submit(id,take,relations,basis){
  let d=update(id,emptyDraft(id),{type:'take',value:take});
  for(const [index,value] of relations.entries())d=update(id,d,{type:'relation',index,value});
  return update(id,d,{type:'basis',value:basis});
}
const row=e=>[e.atMs,e.endMs,e.startSample,e.endSample,e.pitch,e.span];
test('three original labelled harmonies independently determine chord membership by pitch class',()=>{
  for(const id of ids){
    const s=getStudy(id),w=expected[id];
    assert.deepEqual(s.spans.map(x=>x.chord),w.chords);
    assert.deepEqual(s.spans.map(x=>x.pitches),w.upper);
    assert.deepEqual(s.spans.map(x=>x.endMs),w.ends);
    assert.deepEqual(s.spans.map(x=>x.atMs),[80,...w.ends.slice(0,2)]);
    assert.equal(s.leadMs,80);assert.equal(s.spanMs,w.length);assert.equal(s.pedalPitch,w.pitch);
    assert.deepEqual(s.spans.map(x=>x.pitches.some(n=>(n-w.pitch)%12===0)),[true,false,true]);
    assert.ok(s.spans.every(x=>x.pitches.every(n=>n>s.pedalPitch)));
    assert.ok(s.spans.every(x=>Object.isFrozen(x)&&Object.isFrozen(x.pitches)));
    assert.ok(s.takes.every(x=>!('answer' in x)&&!('correct' in x)));
  }
});
test('upper voices preserve the exact same order, pitch, envelope and 48 kHz sample ranges in all versions',()=>{
  for(const id of ids){
    const w=expected[id],u=auditionPlan(id,'upper'),a=auditionPlan(id,'a'),b=auditionPlan(id,'b');
    assert.equal(u.events.length,10);
    assert.ok(u.events.every(e=>e.role==='upper'));
    assert.deepEqual(a.events.filter(e=>e.role==='upper'),u.events);
    assert.deepEqual(b.events.filter(e=>e.role==='upper'),u.events);
    for(const p of [u,a,b]){
      assert.equal(p.caseId,id);
      assert.equal(p.sampleRate,48000);assert.equal(p.spanMs,w.length);assert.equal(p.durationMs,w.total);
      assert.equal(p.durationSamples,w.total*48);
      assert.equal(new Set(p.events.map(e=>e.id)).size,p.events.length);
      assert.ok(p.events.every((e,i)=>i===0||p.events[i-1].atMs<e.atMs||
        p.events[i-1].atMs===e.atMs&&p.events[i-1].pitch<e.pitch));
      assert.ok(p.events.every(e=>e.startSample===48*e.atMs&&e.endSample===48*e.endMs&&e.endMs<=w.total-100));
      assert.ok(p.events.every(e=>e.wave==='sine'&&e.hz===440*2**((e.pitch-69)/12)));
      assert.ok(p.events.every(e=>Object.isFrozen(e)));
    }
    for(const [i,pitches] of w.upper.entries()){
      const start=i===0?80:w.ends[i-1],end=w.ends[i];
      assert.deepEqual(u.events.filter(e=>e.span===i).map(row),pitches.map(p=>[start,end,start*48,end*48,p,i]));
    }
    assert.ok(u.events.every(e=>e.gain===.045&&e.attackMs===8&&e.releaseMs===32));
  }
});
test('same pedal pitch and absolute coverage do not conceal real extra note onsets at each seam',()=>{
  for(const id of ids){
    const w=expected[id];
    const held=auditionPlan(id,w.held).events.filter(e=>e.role==='pedal');
    const foil=auditionPlan(id,w.foil).events.filter(e=>e.role==='pedal');
    assert.deepEqual(held.map(row),[[80,w.ends[2],3840,w.ends[2]*48,w.pitch,null]]);
    assert.deepEqual(held.map(e=>e.id),['pedal-sustain']);
    assert.deepEqual(foil.map(e=>e.id),['pedal-0','pedal-1','pedal-2']);
    assert.deepEqual(foil.map(row),w.ends.map((end,i)=>{
      const start=i===0?80:w.ends[i-1];
      return [start,end,start*48,end*48,w.pitch,i];
    }));
    assert.equal(foil.reduce((n,e)=>n+e.endSample-e.startSample,0),held[0].endSample-held[0].startSample);
    for(const seam of w.ends.slice(0,2)){
      assert.ok(held.some(e=>e.atMs<seam&&e.endMs>seam));
      assert.ok(!foil.some(e=>e.atMs<seam&&e.endMs>seam));
      assert.equal(foil.filter(e=>e.atMs===seam).length,1);
    }
    assert.ok([...held,...foil].every(e=>e.gain===.16&&e.attackMs===14&&e.releaseMs===34));
  }
});
test('continuity, membership, and reasoning are independently graded, and omissions cannot pass',()=>{
  for(const id of ids){
    const w=expected[id],exact=['member','foreign','member'],basis='held-through-foreign';
    const good=grade(id,submit(id,w.held,exact,basis));
    assert.deepEqual(good,{complete:true,continuity:true,membership:[true,true,true],basis:true,passed:true});
    assert.deepEqual(grade(id,submit(id,w.foil,exact,basis)),
      {...good,continuity:false,passed:false});
    assert.deepEqual(grade(id,submit(id,w.held,['member','member','member'],basis)),
      {...good,membership:[true,false,true],passed:false});
    assert.deepEqual(grade(id,submit(id,w.held,exact,'same-pitch-only')),{...good,basis:false,passed:false});
    assert.deepEqual(grade(id,submit(id,w.held,['member',null,'member'],basis)),
      {...good,complete:false,membership:[true,false,true],passed:false});
    assert.deepEqual(grade(id,emptyDraft(id)),{complete:false,continuity:false,membership:[false,false,false],basis:false,passed:false});
  }
});
test('each case has exactly one passing combination across all 324 accepted answer vectors',()=>{
  for(const id of ids){
    const w=expected[id],passes=[],choice=[null,'member','foreign'];
    const bases=[null,'held-through-foreign','same-pitch-only','chord-tone-throughout'];
    let attempted=0;
    for(const take of [null,'a','b'])for(const i of choice)for(const j of choice)for(const k of choice)for(const basis of bases){
      const d=submit(id,take,[i,j,k],basis);
      const g=grade(id,d);
      assert.ok(g);
      if(g.passed)passes.push(d);
      attempted++;
    }
    assert.equal(attempted,324);
    assert.deepEqual(passes,[{caseId:id,take:w.held,relations:['member','foreign','member'],basis:'held-through-foreign'}]);
  }
});
test('strict immutable model rejects wrong cases, shape tricks or accidental extra writes',()=>{
  const a=emptyDraft('guide');
  const b=update('guide',a,{type:'relation',index:0,value:'member'});
  assert.notEqual(a,b);assert.deepEqual(a.relations,[null,null,null]);
  assert.ok(Object.isFrozen(b)&&Object.isFrozen(b.relations));
  assert.deepEqual(update('guide',b,{type:'relation',index:0,value:null}),a);
  for(const action of [
    {type:'relation',index:'0',value:'member'},{type:'relation',index:3,value:'foreign'},
    {type:'relation',index:1,value:'passing'},{type:'take',value:'upper'},
    {type:'take',value:'a',index:0},{type:'basis',value:'proved-heard'},
  ])assert.equal(update('guide',b,action),null);
  assert.equal(update('transfer',b,{type:'take',value:'b'}),null);
  assert.equal(grade('guide',{...b,relations:['member',,'foreign']}),null);
  assert.equal(grade('guide',{...b,relations:['member','foreign','member'],extra:true}),null);
  const poison={...b};Object.defineProperty(poison,'basis',{get(){throw Error('getter not accepted');}});
  assert.equal(grade('guide',poison),null);
  assert.equal(auditionPlan('guide','draft'),null);assert.equal(auditionPlan('missing','a'),null);
  assert.equal(getStudy('__proto__'),null);assert.equal(emptyDraft('missing'),null);
});
