import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,routeKeys,auditionPlan,grade} from '../src/organ-stop-coupler-model.js';

const literals={
  guide:{
    correct:['g8','s4'],local:['g8','g4','s4'],link:'sg',probe:'s4',chosen:[72,74],duration:2080,
    mix:[
      ['g8','great',60,80,720,['k1']],['s4','swell',72,80,720,['k1']],['s4','swell',77,560,1200,['k3']],
      ['g8','great',62,1040,1680,['k2']],['s4','swell',74,1040,1680,['k2']]
    ]
  },
  held:{
    correct:['p16','g8'],local:['p16','p8','g8'],link:'gp',probe:'g8',chosen:[48,43],duration:2440,
    mix:[
      ['p16','pedal',36,80,840,['k1']],['g8','great',48,80,840,['k1']],['g8','great',64,650,1410,['k3']],
      ['p16','pedal',31,1220,1980,['k2']],['g8','great',43,1220,1980,['k2']]
    ]
  }
};
const put=(id,d,type,value)=>update(id,d,{type,value});
function draft(id,stops=literals[id].correct,couplers=[literals[id].link],answer=0,probe=literals[id].probe){
  let d=emptyDraft(id);
  for(const stop of stops)d=update(id,d,{type:'stop',id:stop,value:true});
  for(const link of couplers)d=update(id,d,{type:'coupler',id:link,value:true});
  d=put(id,d,'probe',probe);
  d=put(id,d,'key','k'+(answer+1));
  return put(id,d,'midi',literals[id].chosen[answer]);
}
const outline=p=>p.events.map(e=>[e.stopId,e.division,e.midi,e.atMs,e.endMs,e.keys]);
const audioFeatures=p=>p.events.map(({midi,atMs,endMs,hz,gain,attackMs,releaseMs,wave})=>({midi,atMs,endMs,hz,gain,attackMs,releaseMs,wave}));
const passing={complete:true,base:true,routing:true,donor:true,loss:true,preserved:true,passed:true};

test('guide and held choices retain exact whole-tick note and isolated schedules',()=>{
  for(const [id,v] of Object.entries(literals)){
    const d=draft(id),m=auditionPlan(id,d),t=auditionPlan(id,d,'target'),i=auditionPlan(id,d,'isolated');
    assert.deepEqual(Object.keys(m),['caseId','scope','durationMs','events']);
    assert.deepEqual([m.caseId,m.scope,m.durationMs],[id,'mix',v.duration]);
    assert.deepEqual(outline(m),v.mix);
    assert.deepEqual(outline(t),v.mix.filter(x=>!x[5].includes('k3')));
    assert.deepEqual(outline(i),v.mix.filter(x=>!x[5].includes('k3')&&x[0]!==v.probe));
    assert.ok(m.events.every(e=>e.hz===440*2**((e.midi-69)/12)&&e.gain===.08&&e.attackMs===20&&e.releaseMs===30&&e.wave==='sine'));
    assert.deepEqual(auditionPlan(id,d,'target'),routeKeys(id,d,getStudy(id).keys,'target'));
    assert.deepEqual(grade(id,d),passing);
    assert.deepEqual(grade(id,draft(id,v.correct,[v.link],1)),passing);
  }
});

test('local equal-pitch foils share the complete mix but not routing or isolated loss',()=>{
  for(const [id,v] of Object.entries(literals)){
    const real=draft(id),foil=draft(id,v.local,[]);
    assert.deepEqual(audioFeatures(auditionPlan(id,real)),audioFeatures(auditionPlan(id,foil)));
    assert.deepEqual(audioFeatures(auditionPlan(id,real,'target')),audioFeatures(auditionPlan(id,foil,'target')));
    assert.deepEqual(audioFeatures(auditionPlan(id,foil,'isolated')),audioFeatures(auditionPlan(id,foil,'target')));
    assert.deepEqual(grade(id,foil),{...passing,routing:false,loss:false,preserved:false,passed:false});
    const doubled=draft(id,v.local,[v.link]);
    assert.equal(grade(id,doubled).base,false);
    assert.equal(grade(id,doubled).loss,false);
  }
});

test('unison couplers trigger forwards by one hop only, never backwards or transitively',()=>{
  const keys=[
    {id:'a',division:'pedal',midi:48,start:0,end:2},
    {id:'b',division:'great',midi:52,start:2,end:3},
    {id:'c',division:'swell',midi:57,start:3,end:5}
  ];
  const d=draft('held',['p16','g8','s8'],['sg','gp']);
  assert.deepEqual(outline(routeKeys('held',d,keys)),[
    ['p16','pedal',36,80,460,['a']],['g8','great',48,80,460,['a']],
    ['g8','great',52,460,650,['b']],['s8','swell',52,460,650,['b']],
    ['s8','swell',57,650,1030,['c']]
  ]);
  const all=update('held',d,{type:'coupler',id:'sp',value:true});
  assert.deepEqual(outline(routeKeys('held',all,keys,'target')),[
    ['p16','pedal',36,80,460,['a']],['g8','great',48,80,460,['a']],['s8','swell',48,80,460,['a']]
  ]);
});

test('a physical pipe merges true overlap only, without merging different pipes at one pitch',()=>{
  const keys=[
    {id:'a',division:'great',midi:60,start:0,end:4},
    {id:'b',division:'pedal',midi:60,start:2,end:6},
    {id:'c',division:'great',midi:60,start:6,end:8}
  ];
  const d=draft('held',['g8','s8'],['gp','sg']);
  assert.deepEqual(outline(routeKeys('held',d,keys)),[
    ['s8','swell',60,80,840,['a']],['g8','great',60,80,1220,['a','b']],
    ['g8','great',60,1220,1600,['c']],['s8','swell',60,1220,1600,['c']]
  ]);
  assert.deepEqual(outline(routeKeys('held',d,keys,'target')),[['g8','great',60,460,1220,['b']]]);
  assert.deepEqual(outline(routeKeys('held',d,keys,'isolated')),[]);
});

test('route acceptance matches all stop and coupler combinations and ignores genuinely silent edits',()=>{
  let passed=0;
  for(const [id,{correct}] of Object.entries(literals)){
    const {stops,couplers}=getStudy(id);
    let studyPassed=0;
    for(let a=0;a<2**stops.length;a++)for(let b=0;b<2**couplers.length;b++){
      const selected=stops.filter((_,i)=>a&(1<<i)).map(s=>s.id);
      const linked=couplers.filter((_,i)=>b&(1<<i)).map(c=>c.id);
      const expected=correct.every(x=>selected.includes(x))&&(id==='guide'
        ? linked.includes('sg')&&!['g4','s8'].some(x=>selected.includes(x))
        : linked.includes('gp')&&!['g4','p8'].some(x=>selected.includes(x))&&
          (!linked.includes('sp')||!['s8','s4'].some(x=>selected.includes(x))));
      assert.equal(grade(id,draft(id,selected,linked)).passed,expected,id+':'+selected+':'+linked);
      studyPassed+=Number(expected);
    }
    assert.equal(studyPassed,id==='guide'?16:10);
    passed+=studyPassed;
  }
  assert.equal(passed,26);
});

test('diagnosis cannot pass incomplete answers or malformed or state-changing inputs',()=>{
  const id='guide',d=draft(id),k=getStudy(id).keys;
  assert.equal(auditionPlan(id,emptyDraft(id),'isolated'),null);
  assert.equal(auditionPlan(id,d,'inHTML'),null);
  assert.equal(getStudy('__proto__'),null);
  assert.equal(grade('held',d),null);
  assert.equal(grade(id,put(id,d,'key',null)).complete,false);
  assert.equal(grade(id,put(id,d,'key','k3')).loss,false);
  assert.equal(grade(id,put(id,d,'midi',74)).loss,false);
  assert.equal(grade(id,put(id,d,'probe','g8')).donor,false);
  assert.equal(put(id,d,'midi','72'),null);
  assert.equal(put(id,d,'midi',72.2),null);
  assert.equal(put(id,d,'midi',128),null);
  assert.equal(put(id,d,'probe','sg'),null);
  assert.equal(update(id,d,{type:'stop',id:'constructor',value:true}),null);
  assert.equal(update(id,d,{type:'stop',id:'g8',value:0}),null);
  assert.equal(update(id,d,{type:'stop',id:'g8',get value(){throw Error('read getter')}}),null);
  assert.equal(grade(id,{...d,stops:['g8','g8']}),null);
  const withGetter=[];Object.defineProperty(withGetter,'0',{get(){throw Error('read getter')}});
  assert.equal(grade(id,{...d,stops:withGetter}),null);
  assert.equal(routeKeys(id,d,[k[0],k[0]]),null);
  assert.equal(routeKeys(id,d,[{...k[0],start:1.5}]),null);
  assert.equal(routeKeys(id,d,[{...k[0],get midi(){throw Error('read getter')}}]),null);
  assert.equal(routeKeys(id,d,[{...k[0],end:13}]),null);
  assert.equal(routeKeys(id,d,[{...k[0],division:'__proto__'}]),null);
  assert.deepEqual(auditionPlan(id,emptyDraft(id)).events,[]);
  assert.throws(()=>auditionPlan(id,d).events[0].keys.push('x'),TypeError);
  const mutable={...d,stops:[...d.stops],couplers:[...d.couplers]};
  assert.ok(put(id,mutable,'midi',74));
  assert.equal(Object.isFrozen(mutable.stops),false);
  assert.equal(Object.isFrozen(mutable.couplers),false);
  assert.equal(mutable.midi,72);
});
