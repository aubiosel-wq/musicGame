import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/harmony-planing-studio-model.js';

const cases={
  guide:{meter:'4/4', step:220, barTicks:8, starts:[0,3,8,11], gates:[2,3,2,4], pedal:43,
    anchor:[60,64,67], collection:[0,2,4,5,7,9,11], top:[69,71,72,74], direction:1,
    strict:[[62,66,69],[64,68,71],[65,69,72]],
    scale:[[62,65,69],[64,67,71],[65,69,72]], witness:{index:1,voice:'middle',value:1}},
  transfer:{meter:'3/4', step:265, barTicks:6, starts:[0,2,6,9], gates:[2,3,2,3], pedal:39,
    anchor:[53,60,68], collection:[5,7,8,10,0,2,3], top:[67,65,63,62], direction:-1,
    strict:[[52,59,67],[50,57,65],[48,55,63]],
    scale:[[51,58,67],[50,56,65],[48,55,63]], witness:{index:1,voice:'low',value:1}},
};
const takes=['strict','scale'], voices=['low','middle','top'];

function authored(id,recipe,comparison=recipe.witness) {
  let draft=emptyDraft(id);
  const write=(action)=>{const next=update(id,draft,action); assert.ok(next&&next!==draft,JSON.stringify(action)); draft=next;};
  for (let i=0;i<3;i++) {
    write({type:'top',index:i+1,value:recipe.strict[i][2]});
    for (const take of takes) for (let j=0;j<2;j++) {
      write({type:'voice',take,voice:voices[j],index:i+1,value:recipe[take][i][j]});
    }
  }
  if (comparison) write({type:'witness',...comparison});
  return draft;
}

// Independent collection oracle: enumerate actual in-scale MIDI notes in linear
// order; never reuse the production modulo/degree formula or stored answer.
function oracle(recipe, peaks) {
  const notes=Array.from({length:128},(_,i)=>i).filter((i)=>recipe.collection.includes(i%12));
  const from=recipe.anchor[2];
  const strict=peaks.map((midi)=>recipe.anchor.map((p)=>p+midi-from));
  const scale=peaks.map((midi)=>recipe.anchor.map((p)=>notes[notes.indexOf(p)+notes.indexOf(midi)-notes.indexOf(from)]));
  let witness;
  for (let i=0;i<3&&!witness;i++) for (let j=0;j<2&&!witness;j++) {
    if (strict[i][j]!==scale[i][j]) witness={index:i+1,voice:voices[j],value:strict[i][j]-scale[i][j]};
  }
  return {strict,scale,witness};
}

function semitones(a,b) {return b.map((p,i)=>p-a[i]);}

test('two genuinely different guides match immutable clocks and permit four different upper paths each',()=>{
  for (const [id,recipe] of Object.entries(cases)) {
    const spec=getStudy(id);
    assert.deepEqual([spec.meter,spec.tickMs,spec.barTicks,spec.tickCount,spec.direction],
      [recipe.meter,recipe.step,recipe.barTicks,recipe.barTicks*2,recipe.direction===1?'up':'down']);
    assert.deepEqual([spec.anchor,spec.startTicks,spec.lengthTicks,spec.pedalMidi],[recipe.anchor,recipe.starts,recipe.gates,recipe.pedal]);
    assert.deepEqual(spec.scale.pitchClasses,recipe.collection);
    assert.ok(Object.isFrozen(spec.anchor)&&Object.isFrozen(spec.scale.pitchClasses));
    const result=grade(id,authored(id,recipe));
    assert.ok(result.complete&&result.path&&result.range&&result.order&&result.strictMotion&&result.scaleMotion&&result.witness&&result.passed);
    assert.deepEqual(result.stops.map((s)=>s.semitones),[[0,0,0],...recipe.strict.map((chord)=>semitones(recipe.anchor,chord))]);
    const independentlyPassing=new Set();
    const grid=recipe.top;
    for (const p of grid) for (const q of grid) for (const r of grid) {
      const path=[p,q,r];
      const expected=recipe.direction===1?p<q&&q<r:p>q&&q>r;
      const target=oracle(recipe,path);
      const g=grade(id,authored(id,target));
      assert.ok(g.strictMotion&&g.scaleMotion&&g.range&&g.order);
      assert.equal(g.path,expected,JSON.stringify([id,path]));
      assert.equal(g.passed,expected,JSON.stringify([id,path]));
      if(g.passed)independentlyPassing.add(JSON.stringify(path));
    }
    assert.equal(independentlyPassing.size,4);
  }
});

test('same clock and same upper pitches fail if either version copies its different rule instead',()=>{
  for (const [id,recipe] of Object.entries(cases)) {
    const chosen=recipe.witness;
    const a=authored(id,{...recipe,scale:recipe.strict}), b=authored(id,{...recipe,strict:recipe.scale});
    const wrongScale=grade(id,a),wrongStrict=grade(id,b);
    assert.ok(wrongScale.strictMotion&&!wrongScale.scaleMotion);
    assert.ok(wrongStrict.scaleMotion&&!wrongStrict.strictMotion);
    for (const bad of [wrongScale,wrongStrict]) {
      assert.ok(bad.complete&&bad.order&&bad.range&&bad.path);
      assert.ok(!bad.witness&&!bad.passed);
    }
    assert.ok(chosen.value!==0);
    assert.deepEqual(auditionPlan(id,a,'scale','middle').events.slice(1).map((e)=>e.midi),recipe.strict.map((v)=>v[1]));
    assert.deepEqual(auditionPlan(id,b,'strict','low').events.slice(1).map((e)=>e.midi),recipe.scale.map((v)=>v[0]));
  }
});

test('a chord pitch set out of lane order and a wrong octaved identity are heard unchanged',()=>{
  const id='guide', base=cases[id];
  const crossed=authored(id,{...base,strict:[base.strict[0],base.strict[1],[69,65,72]]});
  const g=grade(id,crossed);
  assert.ok(g.complete&&g.range&&g.path&&g.scaleMotion&&g.witness);
  assert.ok(!g.order&&!g.strictMotion&&!g.passed);
  const sounds=auditionPlan(id,crossed,'strict').events.filter((e)=>e.index===3);
  assert.deepEqual(sounds.map(({voice,midi})=>[voice,midi]),[['low',69],['middle',65],['top',72]]);
  const octaved=authored(id,{...base,scale:[[50,65,69],...base.scale.slice(1)]});
  const h=grade(id,octaved);
  assert.ok(h.order&&h.path&&h.strictMotion);
  assert.ok(!h.range&&!h.scaleMotion&&!h.passed);
  assert.equal(auditionPlan(id,octaved,'scale','low').events.find((e)=>e.index===1).midi,50);
});

test('stationary or out-of-collection upper motion is not accepted just because lower structures fit',()=>{
  const id='guide', recipe=cases[id];
  const stationary=authored(id,oracle(recipe,[67,71,72]));
  const g=grade(id,stationary);
  assert.ok(g.complete&&g.strictMotion&&g.scaleMotion&&g.range&&g.order&&g.witness);
  assert.ok(!g.path&&!g.passed);
  const outsider=update(id,authored(id,recipe),{type:'top',index:1,value:70});
  const h=grade(id,outsider);
  assert.ok(h.complete&&!h.path&&!h.strictMotion&&!h.scaleMotion&&!h.passed);
  assert.equal(auditionPlan(id,outsider,'scale','top').events[1].midi,70);
});

test('witness must identify a current actual difference, direction and size on the chosen rail',()=>{
  const id='guide',recipe=cases[id];
  const fresh=authored(id,recipe,null);
  assert.ok(grade(id,fresh).scaleMotion&&grade(id,fresh).strictMotion&&!grade(id,fresh).passed);
  for(const foil of [{index:3,voice:'middle',value:0},{index:1,voice:'middle',value:-1},{index:1,voice:'middle',value:2},{index:1,voice:'low',value:1}]){
    const draft=update(id,fresh,{type:'witness',...foil});
    assert.ok(grade(id,draft).strictMotion&&grade(id,draft).scaleMotion&&!grade(id,draft).witness);
    assert.equal(grade(id,draft).passed,false);
  }
  const exact=update(id,fresh,{type:'witness',...recipe.witness});
  assert.equal(grade(id,exact).passed,true);
  const other=update(id,exact,{type:'witness',index:2,voice:'middle',value:1});
  assert.equal(grade(id,other).passed,true);
  assert.equal(update(id,other,{type:'voice',index:2,take:'scale',voice:'middle',value:67}),other);
  assert.equal(update(id,other,{type:'top',index:0,value:60}),other);
  let change=update(id,other,{type:'voice',index:2,take:'scale',voice:'middle',value:66});
  assert.equal(change.witness,null);
  change=update(id,change,{type:'voice',index:2,take:'scale',voice:'middle',value:67});
  assert.ok(grade(id,change).strictMotion&&grade(id,change).scaleMotion&&!grade(id,change).passed);
});

test('authoritative 48 k-compatible event clocks are invariant across scopes, not derived from a take label',()=>{
  const roles={low:['warm',.14,-.23],middle:['air',.13,.10],top:['edge',.12,.23],pedal:['floor',.071,0]};
  for (const [id,recipe] of Object.entries(cases)) {
    const draft=authored(id,recipe), T=2*recipe.barTicks*recipe.step;
    const noTake=({take,...event})=>event;
    for (const take of takes) {
      const all=auditionPlan(id,draft,take);
      assert.equal(all.durationMs,T);
      assert.equal(all.events.length,13);
      assert.ok(Object.isFrozen(all.events[0]));
      assert.equal(all.events[0].voice,'pedal');
      assert.equal(all.events[0].index,null);
      assert.equal(all.events[0].durationMs,T);
      assert.equal(all.events[0].midi,recipe.pedal);
      const expected=[recipe.anchor,...recipe[take]];
      for (const [j,voice] of voices.entries()) {
        const e=auditionPlan(id,draft,take,voice);
        assert.equal(e.durationMs,T);
        assert.deepEqual(e.events,all.events.filter((n)=>n.voice===voice));
        const [instrument,gain,pan]=roles[voice];
        assert.deepEqual(e.events.map((n)=>[n.id,n.index,n.startTick,n.endTick,n.atMs,n.durationMs,n.midi,n.instrument,n.gain,n.pan]),
          expected.map((chord,i)=>[voice+'-'+i,i,recipe.starts[i],recipe.starts[i]+recipe.gates[i],
            recipe.starts[i]*recipe.step,recipe.gates[i]*recipe.step,chord[j],instrument,gain,pan]));
      }
    }
    for(const voice of ['top','pedal'])assert.deepEqual(auditionPlan(id,draft,'strict',voice).events.map(noTake),auditionPlan(id,draft,'scale',voice).events.map(noTake));
  }
});

test('fresh draft can hear only the public anchor and pedal, and stale/malformed inputs fail closed',()=>{
  const id='transfer', draft=emptyDraft(id), empty=auditionPlan(id,draft,'scale');
  assert.deepEqual(empty.events.map(({id,midi})=>[id,midi]),[['pedal',39],['low-0',53],['middle-0',60],['top-0',68]]);
  assert.ok(!grade(id,draft).complete&&!grade(id,draft).witness&&!grade(id,draft).passed);
  assert.equal(update(id,draft,{type:'top',index:1,value:'67'}),draft);
  assert.equal(update(id,draft,{type:'voice',take:'scale',voice:'top',index:1,value:64}),draft);
  assert.equal(update(id,draft,{type:'voice',take:'scale',voice:'middle',index:1,value:59,secret:true}),draft);
  const partial=update(id,draft,{type:'voice',take:'strict',voice:'middle',index:2,value:59});
  assert.deepEqual(auditionPlan(id,partial,'strict').events.map(({id,midi})=>[id,midi]),[
    ['pedal',39],['low-0',53],['middle-0',60],['top-0',68],['middle-2',59]
  ]);
  assert.equal(auditionPlan(id,draft,'both'),null);
  assert.equal(auditionPlan(id,draft,'strict','unknown'),null);
  assert.equal(auditionPlan(id,{...draft,top:Array(3)},'strict'),null);
  assert.equal(grade(id,{...draft,hidden:true}),null);
  assert.equal(getStudy('unknown'),null);
});
