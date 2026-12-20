import test from 'node:test';
import a from 'node:assert/strict';
import {createClarinetSectionSession} from '../src/clarinet-section-articulation-session.js';

const small={anchor:'flute',headGate:2,runGate:3,shift:0};
const large={anchor:'principal',headGate:6,runGate:2,shift:0};
const native=t=>({sameNativeClock:true,playedNaturally:true,elapsedMs:t.plan.durationMs,eventsScheduled:t.plan.events.length});
const complete=(s,scope,opts)=>{const t=s.request(scope,opts);a.ok(t);return s.finish(t,native(t));};

test('cold, visual-only, optional self playback and incomplete full mixes confer no review authority',()=>{
 const s=createClarinetSectionSession();
 a.equal(s.view().checkAvailable,false);a.equal(s.request('self'),null);
 a.equal(complete(s,'guides',{audible:false}),false);
 a.deepEqual(s.view().referenceReceipts,[]);
 a.equal(complete(s,'guides'),true);
 s.writeBar(0,{...small,anchor:null});s.writeBar(1,large);
 const all=s.request('all');
 a.equal(all.plan.events.length,30);a.equal(all.completeAtStart,false);
 a.equal(s.finish(all,native(all)),false);
 a.equal(s.check(),null);
 s.writeBar(0,small);a.equal(complete(s,'self'),false);a.equal(s.check(),null);
 a.equal(complete(s,'all'),true);a.equal(s.check().passed,true);
});

test('optional references authorize only when both seats complete or guides complete; review is explicit',()=>{
 const s=createClarinetSectionSession();
 s.writeBar(0,small);s.writeBar(1,large);
 a.equal(complete(s,'all'),true);
 a.equal(complete(s,'flute'),true);a.equal(s.check(),null);
 a.equal(complete(s,'principal'),true);
 a.equal(s.view().checkAvailable,true);a.equal(s.view().reviewed,null);
 a.ok(s.check().passed);
});

test('an anchor-only edit invalidates the old receipt despite an exact matching audio plan, without revoking fixed references',()=>{
 const s=createClarinetSectionSession();
 s.writeBar(0,small);s.writeBar(1,large);complete(s,'guides');
 const original=s.request('all');a.equal(s.finish(original,native(original)),true);
 a.equal(s.writeBar(0,small),'unchanged');a.ok(s.check().passed);
 a.equal(s.writeBar(0,{...small,headGate:999}),'invalid');a.ok(s.check().passed);
 a.equal(s.writeBar(0,{...small,anchor:'principal'}),'written');
 a.equal(s.view().checkAvailable,false);a.deepEqual(s.view().referenceReceipts,['guides']);
 const foil=s.request('all');a.deepEqual(foil.plan,original.plan);
 a.equal(s.finish(original,native(original)),false);a.equal(s.finish(foil,native(foil)),true);
 a.deepEqual(s.check().rows[0],{anchor:false,head:true,run:true,phase:true,complete:true,passed:false});
});

test('cancelled, elapsed-short, wrong native context and late case owners cannot issue old receipts',()=>{
 const s=createClarinetSectionSession();
 const a1=s.request('guides');s.cancel();a.equal(s.finish(a1,native(a1)),false);
 const a2=s.request('guides');a.equal(s.finish(a2,{...native(a2),elapsedMs:1499.98}),false);
 const a3=s.request('guides');a.equal(s.finish(a3,{...native(a3),sameNativeClock:false}),false);
 const a4=s.request('guides');s.reset('transfer');s.reset('guide');
 const fresh=s.request('guides');a.equal(s.finish(a4,native(a4)),false);
 a.equal(s.finish(fresh,native(fresh)),true);
 a.equal(s.finish(fresh,native(fresh)),false);
 a.equal(s.reset('nonsense'),false);
});
