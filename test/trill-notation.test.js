import test from 'node:test';
import a from 'node:assert/strict';
import {TRILL_CASES,TRILL_SAMPLE_RATE,gradeTrill,trillPlan} from '../src/trill-notation-model.js';
import {playTrill} from '../src/trill-notation-audio.js';

const expected = {
  guide:{principal:76, marked:78, unmarked:77, start:'upper', slot:4800, slots:6, cue:79, cueAt:28800, frames:38400},
  transfer:{principal:71, marked:72, unmarked:73, start:'principal', slot:3840, slots:8, cue:74, cueAt:30720, frames:40320},
};
const correct = id => ({upper:'written',start:expected[id].start,tail:'fit'});

test('score case metadata distinguishes a raising sign from a cancelling sign', () => {
  a.equal(TRILL_SAMPLE_RATE,48000);
  a.deepEqual(TRILL_CASES.map(x => x.id),['guide','transfer']);
  for (const {id, principal, marked, unmarked, slot, slots, cue, start} of TRILL_CASES) {
    const e=expected[id];
    a.deepEqual([principal,marked,unmarked,slot,slots,start],[e.principal,e.marked,e.unmarked,e.slot,e.slots,e.start]);
    a.deepEqual(cue,{midi:e.cue,at:e.cueAt,length:9600});
  }
  a.equal(TRILL_CASES[0].marked - TRILL_CASES[0].unmarked,1);
  a.equal(TRILL_CASES[1].marked - TRILL_CASES[1].unmarked,-1);
});

test('all 24 typed drafts grade independent upper-note, start and fit choices', () => {
  for (const id of Object.keys(expected)) {
    let trials=0, passes=0;
    for (const upper of ['written','unmarked']) for (const start of ['upper','principal']) for (const tail of ['short','fit','late']) {
      const g=gradeTrill(id,{upper,start,tail});
      const checks=[upper==='written',start===expected[id].start,tail==='fit'];
      a.deepEqual(g,{upper:checks[0],start:checks[1],tail:checks[2],passed:checks.every(Boolean)});
      trials++;passes+=Number(g.passed);
    }
    a.deepEqual([trials,passes],[12,1]);
  }
});

test('render plans keep the cue fixed and change only authored pitch, parity and local slot count', () => {
  for (const [id,e] of Object.entries(expected)) {
    for (const [tail,delta] of [['short',-2],['fit',0],['late',2]]) {
      for (const [choice,pitch] of [['written',e.marked],['unmarked',e.unmarked]]) for (const start of ['upper','principal']) {
        const {events,frames}=trillPlan(id,{upper:choice,start,tail});
        const cue = events.filter(x => x.track==='cue');
        const trill=events.filter(x => x.track==='trill');
        a.deepEqual(cue,[{midi:e.cue,at:e.cueAt,length:9600,track:'cue'}]);
        a.equal(frames,e.frames);
        a.equal(trill.length,e.slots+delta);
        a.deepEqual(trill.map(n => n.length),Array(trill.length).fill(e.slot));
        a.deepEqual(trill.map(n => n.at),trill.map((_,i)=>i*e.slot));
        a.deepEqual(trill.map(n => n.midi),trill.map((_,i)=>i%2===(start==='upper'?0:1)?pitch:e.principal));
        const last=trill.at(-1);
        a.equal(last.at+last.length-e.cueAt,delta*e.slot);
        a.ok(events.every((n,i)=>i===0||n.at>=events[i-1].at));
        if (tail==='late') a.equal(events.find(n=>n.at===e.cueAt).track,'trill');
      }
    }
  }
});

test('unaltered pitch foils and wrong-start foils remain distinct, and guide is not a transfer solution', () => {
  const midis=(id,d)=>trillPlan(id,d).events.filter(x=>x.track==='trill').map(x=>x.midi);
  for (const id of Object.keys(expected)) {
    const d=correct(id), w=midis(id,d);
    const alternate=d.start==='upper'?'principal':'upper';
    const swapped=midis(id,{...d,start:alternate});
    const unmarked=midis(id,{...d,upper:'unmarked'});
    a.deepEqual([...w].sort(),[...swapped].sort());
    a.notDeepEqual(w,swapped);
    a.notDeepEqual([...w].sort(),[...unmarked].sort());
  }
  a.deepEqual(gradeTrill('transfer',correct('guide')),{upper:true,start:false,tail:true,passed:false});
});

test('invalid drafts and identifiers fail closed with no partial or coerced render', () => {
  const malformed={...correct('guide')};
  Object.defineProperty(malformed,'tail',{get(){throw Error('do not read');}});
  const bad=[undefined,null,[],{},'guide',{upper:'written'},Object.create(correct('guide')),malformed,
    {...correct('guide'),extra:1},{...correct('guide'),tail:['fit']},{...correct('guide'),upper:'explicit'}];
  for (const d of bad) {
    a.equal(trillPlan('guide',d),null);
    a.deepEqual(gradeTrill('guide',d),{upper:false,start:false,tail:false,passed:false});
  }
  for (const id of ['Guide','__proto__',undefined,['guide'],null]) {
    a.equal(trillPlan(id,correct('guide')),null);
    a.equal(gradeTrill(id,correct('guide')).passed,false);
  }
});

test('case data, event plans, and grade outputs remain detached and immutable', () => {
  const d={...correct('transfer')};
  const g=gradeTrill('transfer',d), p=trillPlan('transfer',d);
  for(const x of [TRILL_CASES,TRILL_CASES[1],TRILL_CASES[1].cue,g,p,p.events,p.events[0]])a.ok(Object.isFrozen(x));
  d.upper='unmarked';
  a.equal(p.events[1].midi,72);
  a.equal(g.passed,true);
});

function audioHarness() {
  const log=[],buffers=[];
  const destination={name:'speaker'};
  const node=name=>({name,connect(to){log.push([name,'connect',to.name]);},disconnect(){log.push([name,'disconnect']);}});
  let listener=null;
  const source={...node('source'),
    addEventListener(type,fn,opts){log.push(['add',type,opts?.once]);listener=fn;},
    removeEventListener(type,fn){log.push(['remove',type]);if(listener===fn)listener=null;},
    start(at){log.push(['start',at]);},
    stop(){log.push(['stop']);},
  };
  const ctx={currentTime:1.5,destination,createGain(){log.push(['gain']);return node('master');},
    createBufferSource(){log.push(['source']);return source;},
    createBuffer(channels,frames,rate){
      log.push(['buffer',channels,frames,rate]);
      const samples=new Float32Array(frames);
      const b={samples,getChannelData(i){a.equal(i,0);return samples;}};
      buffers.push(b);return b;
    },
  };
  const natural=()=>{const listen=listener;listener=null;listen?.();};
  return {ctx,buffers,log,natural,source,destination};
}

test('one 48 kHz mono buffer keeps short silence and adds late trill over a fixed cue', () => {
  const id='guide', d=correct(id), correctHarness=audioHarness(), shortHarness=audioHarness(), lateHarness=audioHarness();
  for (const [h,tail] of [[correctHarness,'fit'],[shortHarness,'short'],[lateHarness,'late']]) {
    playTrill(h.ctx,trillPlan(id,{...d,tail}));
    a.deepEqual(h.log,[['buffer',1,38400,48000],['source'],['gain'],['source','connect','master'],['master','connect','speaker'],['start',1.5]]);
    a.equal(h.source.buffer,h.buffers[0]);
  }
  const [fit,short,late]=[correctHarness,shortHarness,lateHarness].map(h=>h.buffers[0].samples);
  a.deepEqual(fit.slice(0,19200),short.slice(0,19200));
  a.deepEqual(fit.slice(0,28800),late.slice(0,28800));
  a.ok(short.slice(19200,28800).every(s=>s===0));
  a.deepEqual(fit.slice(28800),short.slice(28800));
  // Independent plateau samples at distinct authored frames survive the blend.
  const oscillator=(midi,i,gain)=>gain*Math.sin(2*Math.PI*440*2**((midi-69)/12)*i/48000);
  for (const i of [155,221,541,779]) {
    const cue=oscillator(79,i,.12);
    a.ok(Math.abs(cue-fit[28800+i])<3e-8);
    const added=oscillator(78,i,.18);
    a.ok(Math.abs(cue+added-late[28800+i])<5e-8);
  }
});

test('live completion runs once; stop removes the listener and releases nodes once', () => {
  const plan=trillPlan('transfer',correct('transfer')), live=audioHarness(), cancelled=audioHarness();
  const finished=[];
  const first=playTrill(live.ctx,plan,{at:3,destination:{name:'alternate'},onEnded:()=>finished.push('live')});
  a.ok(live.log.some(r=>r[0]==='add'&&r[1]==='ended'&&r[2]===true));
  a.ok(live.log.some(r=>r[0]==='master'&&r[1]==='connect'&&r[2]==='alternate'));
  a.ok(live.log.some(r=>r[0]==='start'&&r[1]===3));
  live.natural();live.natural();first.stop();
  a.deepEqual(finished,['live']);
  a.deepEqual(live.log.filter(r=>r[1]==='disconnect'),[['source','disconnect'],['master','disconnect']]);
  a.equal(live.log.filter(([x])=>x==='stop').length,0);
  const second=playTrill(cancelled.ctx,plan,{onEnded:()=>finished.push('cancelled')});
  second.stop();second.stop();cancelled.natural();
  a.deepEqual(finished,['live']);
  a.deepEqual(cancelled.log.slice(-4),[['remove','ended'],['stop'],['source','disconnect'],['master','disconnect']]);
});
