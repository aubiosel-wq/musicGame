import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,revealWorked,grade,auditionPlan} from '../src/classroom-evidence-lab-model.js';

const [A,H,S]=['attack','sustain','silence'], EX=['attack','carry','release'];
const SIG={
 guide:{miss:[1,5],drill:'attack',old:[A,H,S,A,A,H,S,A],obs:[A,A,S,A,A,A,S,A],
  fresh:[S,A,H,A,H,S,A,A],sound:[[0,1,60],[1,2,60],[3,4,64],[4,5,62],[5,6,62],[7,8,65]]},
 transfer:{miss:[2,5],drill:'release',old:[A,H,S,A,H,S,A,H],obs:[A,H,H,A,H,H,A,H],
  fresh:[A,S,A,H,A,S,A,H],sound:[[0,3,55],[3,6,59],[6,8,57]]}
};
const set=(id,d,type,value)=>update(id,d,{type,value});
function pick(id,evidence,exercise){return set(id,set(id,emptyDraft(id),'evidence',evidence),'exercise',exercise);}
function write(id,d,marks){return marks.reduce((p,value,tick)=>update(id,p,{type:'response',tick,value}),d);}
const score=(notes,ticks)=>Array.from({length:ticks},(_,t)=>{
 const n=notes.find(n=>n.atTick<=t&&t<n.endTick);
 return n?n.atTick===t?A:H:S;
});

test('same gross score identifies distinguishable actual cell discrepancies, with a new prompt',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const s=getStudy(id);
  assert.deepEqual(s.coarse,{matched:6,total:8});
  assert.deepEqual(score(s.diagnostic,8),x.old);
  assert.deepEqual(s.observed,x.obs);
  assert.deepEqual(score(s.fresh,8),x.fresh);
  assert.ok(Object.isFrozen(s.diagnostic[0])&&Object.isFrozen(s.fresh));
  const misses=x.old.reduce((list,v,i)=>v===x.obs[i]?list:[...list,i],[]);
  assert.deepEqual(misses,x.miss);
  assert.notDeepEqual(x.fresh,x.old);
  assert.notDeepEqual(x.fresh,x.obs);
  assert.ok(s.exercises.every(e=>e.ticks!==s.ticks));
 }
 assert.equal(getStudy('__proto__'),null);
});

test('exact fresh responses never replace the observed evidence or an embodied choice of intervention',()=>{
 let count=0,passed=0;
 for(const [id,x] of Object.entries(SIG))for(let evidence=0;evidence<8;evidence++)for(const exercise of EX){
  const g=grade(id,write(id,pick(id,evidence,exercise),x.fresh));
  const e=x.miss.includes(evidence),rem=e&&exercise===x.drill;
  assert.deepEqual(g,{complete:true,evidence:e,exercise:rem,freshExact:true,independent:true,matchedCount:8,passed:rem});
  count++;if(g.passed)passed++;
 }
 assert.equal(count,48);assert.equal(passed,4);
});

test('all 13,122 eight-cell written responses pass only their genuinely distinct fresh prompt',()=>{
 let count=0,pass=0;
 for(const [id,x] of Object.entries(SIG)){
  const d=pick(id,x.miss[0],x.drill),alphabet=[A,H,S];
  for(let i=0;i<3**8;i++){
   let k=i;
   const slots=Array.from({length:8},()=>{const x=alphabet[k%3];k=Math.floor(k/3);return x;});
   const n=slots.filter((v,j)=>v===x.fresh[j]).length,g=grade(id,write(id,d,slots));
   assert.equal(g.matchedCount,n);assert.equal(g.passed,n===8);
   count++;if(g.passed)pass++;
  }
  assert.equal(grade(id,write(id,d,x.old)).passed,false);
  assert.equal(grade(id,write(id,d,x.obs)).passed,false);
 }
 assert.equal(count,13122);assert.equal(pass,2);
});

test('worked mode is sticky, does not fill blanks, and cannot count as an independent result',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const seed=pick(id,x.miss[0],x.drill), shown=revealWorked(id,seed);
  assert.deepEqual(shown.answers,x.fresh);
  assert.ok(Object.isFrozen(shown.answers)&&shown.draft.assisted);
  assert.equal(shown.draft.responses,seed.responses);
  const written=write(id,shown.draft,shown.answers),g=grade(id,written);
  assert.equal(g.freshExact,true);assert.equal(g.independent||g.passed,false);
  const edited=set(id,set(id,written,'evidence',x.miss[1]),'exercise',x.drill);
  assert.equal(edited.responses,written.responses);
  assert.equal(revealWorked(id,edited).draft,edited);
  assert.equal(grade(id,edited).passed,false);
  assert.equal(seed.assisted,false);
 }
});

test('blank is not silence; invalid data, copied draft, and case swaps are refused',()=>{
 const id='guide',d=pick(id,1,'attack');
 const valid=write(id,d,SIG.guide.fresh);
 const blank=update(id,valid,{type:'response',tick:0,value:null});
 assert.equal(grade(id,valid).passed,true);
 assert.equal(grade(id,blank).complete,false);
 assert.equal(grade(id,blank).matchedCount,7);
 assert.equal(update(id,d,{type:'response',tick:8,value:S}),null);
 assert.equal(update(id,d,{type:'response',tick:1,value:'empty'}),null);
 assert.equal(update(id,d,{type:'exercise',value:'fake'}),null);
 assert.equal(update(id,d,{type:'worked',value:false}),null);
 assert.equal(revealWorked('transfer',d),null);
 assert.equal(grade(id,{...d}),null);
});

test('12 plans sonify real fictional reattack and carry-over instead of relabeling the original',()=>{
 let count=0;
 for(const [id,x] of Object.entries(SIG)){
  const s=getStudy(id);
  for(const [scope,exercise,notes] of [['diagnostic',null,s.diagnostic],['fresh',null,s.fresh],
   ['observed',null,x.sound.map(([atTick,endTick,midi])=>({atTick,endTick,midi}))],
   ...s.exercises.map(e=>['exercise',e.id,e.notes])]){
   const p=auditionPlan(id,scope,exercise),durationMs=scope==='exercise'?s.tickMs*4+160:s.durationMs;
   assert.equal(p.durationMs,durationMs);
   assert.deepEqual(p.events,notes.map(n=>({atMs:80+n.atTick*s.tickMs,endMs:80+n.endTick*s.tickMs,
    midi:n.midi,hz:440*2**((n.midi-69)/12),gain:.1,attackMs:12,releaseMs:32,wave:'sine'})));
   count++;
  }
 }
 assert.equal(count,12);
 assert.equal(auditionPlan('guide','exercise'),null);
 assert.equal(auditionPlan('guide','changed-goal'),null);
});
