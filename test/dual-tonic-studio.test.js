import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/dual-tonic-studio-model.js';

const guide = {
  a: [[48,0,2],[52,2,2],[55,5,2],[47,9,2],[48,11,4]],
  b: [[62,1,2],[69,3,3],[66,6,2],[64,10,2],[62,13,3]],
};
const transfer = {
  a: [[69,0,2],[76,2,1],[73,4,2],[71,7,1],[69,9,3]],
  b: [[51,1,2],[55,3,2],[58,5,1],[50,6,2],[51,8,3]],
};
const alternate = {
  guide: {
    a: [[48,1,2],[55,3,2],[52,6,2],[50,10,1],[48,12,4]],
    b: [[74,0,2],[66,2,3],[69,5,3],[73,9,2],[74,11,4]],
  },
  transfer: {
    a: [[69,1,2],[73,3,2],[76,5,1],[68,6,2],[69,8,3]],
    b: [[63,0,2],[58,2,1],[55,4,2],[62,7,1],[63,9,3]],
  },
};
const scenarios = { guide, transfer };
const fields = ['midi','start','length'];
const layers = ['a', 'b'];

function authored(id, recipe) {
  let draft = emptyDraft(id);
  for (const layer of layers) for (let index = 0; index < 5; index++) {
    for (let k = 0; k < fields.length; k++) {
      const prior = draft;
      draft = update(id,draft,{ type:fields[k], layer,index,value:recipe[layer][index][k] });
      assert.notEqual(draft,prior,`write ${id} ${layer} ${index} ${fields[k]}`);
    }
  }
  return draft;
}

function draftWithPitchSet(recipe, layer, midi) {
  return { ...recipe, [layer]: recipe[layer].map((note, i) => [midi[i], ...note.slice(1)]) };
}

test('two public different meters/regions and guide/held-out author more than one genuinely different full solution', () => {
  const guides = getStudy('guide');
  const transfers = getStudy('transfer');
  assert.deepEqual([guides.meter,guides.tickCount,guides.barTicks,guides.tickMs], ['4/4',16,8,225]);
  assert.deepEqual([transfers.meter,transfers.tickCount,transfers.barTicks,transfers.tickMs], ['3/4',12,6,275]);
  assert.deepEqual(guides.layers.map(({ tonicPc,range })=>[tonicPc,range]),[[0,[47,59]],[2,[61,74]]]);
  assert.deepEqual(transfers.layers.map(({ tonicPc,range })=>[tonicPc,range]),[[9,[67,80]],[3,[50,63]]]);
  assert.ok(Object.isFrozen(guides.layers[0].range));
  assert.ok(!Object.keys(guides).some((key) => /solv|answer|expected/i.test(key)));
  for (const [id, recipe] of Object.entries(scenarios)) {
    const first = authored(id,recipe), second = authored(id,alternate[id]);
    for (const draft of [first,second]) {
      const result = grade(id,draft);
      assert.ok(result.complete && result.distinct && result.interaction && result.passed, JSON.stringify(result));
      assert.ok(result.layers.a.passed && result.layers.b.passed);
      assert.ok(result.sharedTicks.every((ticks) => ticks >= 2));
      assert.ok(result.splitAttacks.a >= 1 && result.splitAttacks.b >= 1);
    }
    assert.notDeepEqual(auditionPlan(id,first,'both').events,auditionPlan(id,second,'both').events);
  }
});

test('a correctly anchored major shape is not the requested distinct target if both hands resolve to C', () => {
  const collapsed = authored('guide',draftWithPitchSet(guide,'b',[72,67,64,71,72]));
  const result = grade('guide',collapsed);
  assert.equal(result.layers.a.tonality,true);
  assert.equal(result.layers.b.localMajor,true);
  assert.equal(result.layers.b.tonic,false);
  assert.equal(result.layers.b.range,true);
  assert.equal(result.layers.b.phrasing,true);
  assert.ok(result.interaction);
  assert.ok(!result.distinct && !result.passed);
  assert.deepEqual(auditionPlan('guide',collapsed,'b').events.map((note)=>note.midi),[72,67,64,71,72]);
});

test('third, actual half-step/whole-step arrival, written octave and desk range are separate checks', () => {
  const color = grade('guide',authored('guide',draftWithPitchSet(guide,'b',[62,69,65,64,62])));
  assert.ok(color.layers.b.tonic && color.layers.b.approach && color.layers.b.range && color.interaction);
  assert.equal(color.layers.b.majorColor,false);
  assert.equal(color.passed,false);
  const octaveNear = grade('guide',authored('guide',draftWithPitchSet(guide,'b',[62,69,66,73,62])));
  assert.ok(octaveNear.layers.b.tonic && octaveNear.layers.b.majorColor && octaveNear.layers.b.range);
  assert.equal(octaveNear.layers.b.approach,false); // same C-sharp pitch class, wrong direction/distance
  const transposed = authored('guide',draftWithPitchSet(guide,'a',[60,64,67,59,60]));
  const far = grade('guide',transposed);
  assert.ok(far.layers.a.tonality && far.layers.a.phrasing && far.interaction);
  assert.ok(!far.layers.a.range && !far.passed);
  assert.deepEqual(auditionPlan('guide',transposed,'a').events.map((note)=>note.midi),[60,64,67,59,60]);
  const octaveReturn = grade('guide',authored('guide',draftWithPitchSet(guide,'b',[62,69,66,73,74])));
  assert.ok(octaveReturn.layers.b.approach && octaveReturn.layers.b.range);
  assert.equal(octaveReturn.layers.b.centrePc,null);
  assert.equal(octaveReturn.layers.b.tonic,false);
});

test('sequential and synchronized foils really sound without satisfying overlap and interleaving', () => {
  const sequential = authored('guide',{
    a: guide.a.map(([midi],i)=>[midi,i,1]),
    b: guide.b.map(([midi],i)=>[midi,8+i,1]),
  });
  const neverTogether = grade('guide',sequential);
  assert.ok(neverTogether.layers.a.tonality && neverTogether.layers.b.tonality && neverTogether.distinct);
  assert.deepEqual(neverTogether.sharedTicks,[0,0]);
  assert.deepEqual(neverTogether.splitAttacks,{a:0,b:0});
  assert.ok(!neverTogether.interaction && !neverTogether.passed);
  const plan = auditionPlan('guide',sequential,'both');
  assert.equal(plan.events.at(4).endTick,5);
  assert.equal(plan.events.at(5).startTick,8);

  const parallel = authored('guide',{
    a: guide.a,
    b: guide.a.map(([,start,length],i)=>[guide.b[i][0],start,length]),
  });
  const sameGrid = grade('guide',parallel);
  assert.ok(sameGrid.layers.a.passed && sameGrid.layers.b.passed && sameGrid.distinct);
  assert.deepEqual(sameGrid.sharedTicks,[6,6]);
  assert.deepEqual(sameGrid.splitAttacks,{a:0,b:0});
  assert.equal(sameGrid.interaction,false);
  assert.equal(sameGrid.passed,false);

  const oneBar = authored('guide',{a:guide.a,b:[[62,1,2],[69,3,3],[66,6,1],[64,7,1],[62,8,1]]});
  const earlyOnly = grade('guide',oneBar);
  assert.ok(earlyOnly.layers.a.passed && earlyOnly.layers.b.passed && earlyOnly.distinct);
  assert.deepEqual(earlyOnly.sharedTicks,[5,0]);
  assert.ok(earlyOnly.splitAttacks.a >= 1 && earlyOnly.splitAttacks.b >= 1);
  assert.equal(earlyOnly.interaction,false); // both sound in bar 2, but never simultaneously
  assert.equal(earlyOnly.passed,false);
});

test('literal audio ledger clips nothing, scopes leave exact timing, pitches and source timbres invariant', () => {
  const separatelySigned = [
    ['guide',225,3600,[[.21,-.34],[.17,.34]]],
    ['transfer',275,3300,[[.19,-.30],[.18,.30]]],
  ];
  for (const [id, step, stop, weights] of separatelySigned) {
    const recipe = scenarios[id], draft = authored(id,recipe);
    const all = auditionPlan(id,draft,'both');
    const combined = [];
    layers.forEach((layer,i) => {
      const plan = auditionPlan(id,draft,layer);
      assert.equal(plan.durationMs,stop);
      assert.equal(plan.tickMs,step);
      const [gain,pan] = weights[i];
      assert.deepEqual(plan.events.map(({id:eventId,layer:eventLayer,index,midi,startTick,endTick,atMs,durationMs,instrument,gain:actualGain,pan:actualPan})=>
        [eventId,eventLayer,index,midi,startTick,endTick,atMs,durationMs,instrument,actualGain,actualPan]),
      recipe[layer].map(([midi,start,length],index)=>[
        `${layer}-${['open','colour-1','colour-2','approach','return'][index]}`,
        layer,index,midi,start,start+length,start*step,length*step,i===0?'pluck':'reed',gain,pan,
      ]));
      combined.push(...plan.events);
      assert.ok(Object.isFrozen(plan.events[0]));
    });
    assert.deepEqual(all.events,combined.sort((a,b)=>a.startTick-b.startTick || a.layer.localeCompare(b.layer) || a.index-b.index));
    assert.equal(all.durationMs,stop);
  }
  const selfOverlap = authored('guide',{ a:[[48,0,3],...guide.a.slice(1)], b:guide.b });
  const g = grade('guide',selfOverlap);
  assert.ok(g.layers.a.tonality && !g.layers.a.ordered && !g.passed);
  const [first,second] = auditionPlan('guide',selfOverlap,'a').events;
  assert.ok(first.endTick > second.startTick, 'real invalid self-overlap preserved, not coerced to monophony');
});

test('independently compute union occupancy and strict offset entry diagnostics for varied overlapping drafts', () => {
  let seed = 192824;
  const integer = (n) => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return (seed>>>12)%n; };
  for (const [id,recipe] of Object.entries(scenarios)) {
    const { tickCount,barTicks,maxLengthTicks } = getStudy(id);
    for (let i=0;i<512;i++) {
      const next=Object.fromEntries(layers.map((layer)=>[layer,recipe[layer].map(([midi])=>{
        const start=integer(tickCount);
        return [midi,start,1+integer(Math.min(maxLengthTicks,tickCount-start))];
      })]));
      const actual=grade(id,authored(id,next));
      const indexes=Array.from({length:tickCount},(_,t)=>t);
      const intervals=Object.fromEntries(layers.map((layer)=>[layer,next[layer].map(([,s,g])=>indexes.filter((t)=>t>=s&&t<s+g))]));
      const covered=Object.fromEntries(layers.map((layer)=>[layer,new Set(intervals[layer].flat())]));
      const ticks=indexes.filter((t)=>covered.a.has(t)&&covered.b.has(t));
      const barCounts=[ticks.filter((t)=>t<barTicks).length,ticks.filter((t)=>t>=barTicks).length];
      const entries=Object.fromEntries(layers.map((layer,i)=>[layer,[...new Set(intervals[layer].map((interval)=>interval[0]))].filter((tick)=>{
        const other=intervals[layers[1-i]];
        return !other.some((interval)=>interval[0]===tick)&&other.some((interval)=>interval.slice(1).includes(tick));
      }).length]));
      assert.deepEqual(actual.sharedTicks,barCounts);
      assert.deepEqual(actual.splitAttacks,entries);
      assert.equal(actual.interaction,barCounts.every((n)=>n>=2)&&entries.a>=1&&entries.b>=1);
    }
  }
});

test('missing notes stay silent and unqualified; bad or out-of-clock field combinations never repair silently', ()=>{
  const id='transfer';
  const fresh=emptyDraft(id);
  assert.deepEqual(fresh.a.map((note)=>Object.values(note)),Array.from({length:5},()=>[null,null,null]));
  assert.notEqual(fresh.a[0],fresh.b[0]);
  assert.equal(update(id,fresh,{type:'midi',layer:'a',index:4,value:90}),fresh);
  assert.equal(update(id,fresh,{type:'midi',layer:'a',index:4,value:'69'}),fresh);
  assert.equal(update(id,fresh,{type:'midi',layer:'other',index:4,value:69}),fresh);
  assert.equal(update(id,fresh,{type:'midi',layer:'a',index:4,value:69,hidden:true}),fresh);
  let tail=update(id,fresh,{type:'start',layer:'a',index:4,value:11});
  assert.equal(update(id,tail,{type:'length',layer:'a',index:4,value:2}),tail);
  tail=update(id,tail,{type:'length',layer:'a',index:4,value:1});
  assert.equal(auditionPlan(id,tail,'a').events.length,0);
  tail=update(id,tail,{type:'midi',layer:'a',index:4,value:69});
  assert.equal(auditionPlan(id,tail,'a').events[0].endTick,12);
  assert.ok(!grade(id,tail).complete&&!grade(id,tail).interaction&&!grade(id,tail).passed);
  const cleared=update(id,tail,{type:'start',layer:'a',index:4,value:null});
  assert.equal(auditionPlan(id,cleared,'both').events.length,0);
  assert.equal(grade(id,{...fresh,unknown:true}),null);
  assert.equal(auditionPlan(id,{...fresh,a:Array(5)},'both'),null);
  assert.equal(auditionPlan(id,fresh,'reference'),null);
  assert.equal(getStudy('x'),null);
  assert.equal(emptyDraft('x'),null);
});
