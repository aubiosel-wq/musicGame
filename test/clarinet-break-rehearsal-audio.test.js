import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scheduleClarinetBreak} from '../src/clarinet-break-rehearsal-audio.js';

function fixture(){
 const nodes=[];
 function node(kind){
  const n={kind,connections:[],closed:false,started:[],stopped:[],onended:null,
   frequency:{value:0,steps:[],setValueAtTime(value,at){this.steps.push([value,at]);}},
   gain:{value:0,steps:[],setValueAtTime(value,at){this.steps.push(['set',value,at]);},
    linearRampToValueAtTime(value,at){this.steps.push(['ramp',value,at]);},cancelScheduledValues(at){this.steps.push(['cancel',at]);}},
   offset:{value:1},connect(target){this.connections.push(target);},disconnect(){this.closed=true;},
   start(at){this.started.push(at);},stop(at){this.stopped.push(at);}};
  nodes.push(n);return n;
 }
 return {nodes,ctx:{currentTime:0,sampleRate:48000,destination:{},createOscillator:()=>node('osc'),
  createConstantSource:()=>node('marker'),createGain:()=>node('gain')}};
}
const clip=(events)=>({durationMs:900,events});
const event=(atMs,endMs,points)=>({atMs,endMs,points,gain:.103,attackMs:16,releaseMs:36,wave:'sine'});
const joined=event(80,660,[{atMs:80,hz:392},{atMs:370,hz:440}]);

test('one envelope with two exact frequency steps represents the authored contiguous example',()=>{
 const {ctx,nodes}=fixture(),endReasons=[];
 const handle=scheduleClarinetBreak(ctx,clip([joined]),{start:.125,onEnd:r=>endReasons.push(r)});
 assert.ok(handle?.isActive());
 const osc=nodes.filter(n=>n.kind==='osc'),marker=nodes.find(n=>n.kind==='marker');
 assert.equal(osc.length,1);
 assert.deepEqual(osc[0].frequency.steps,[[392,.125+.08],[440,.125+.37]]);
 assert.deepEqual(osc[0].started,[.125+.08]);assert.deepEqual(osc[0].stopped,[.125+.66]);
 assert.equal(marker.offset.value,0);
 marker.onended();
 assert.deepEqual(endReasons,['ended']);assert.equal(handle.isActive(),false);
 assert.ok(nodes.every(n=>n.closed));
});

test('explicit interruption is finite, silences all connections, and cannot become completion',()=>{
 const {ctx,nodes}=fixture(),reasons=[];
 const a=event(80,260,[{atMs:80,hz:440}]),b=event(420,660,[{atMs:420,hz:415}]);
 const handle=scheduleClarinetBreak(ctx,clip([a,b]),{start:.1,onEnd:r=>reasons.push(r)});
 assert.equal(nodes.filter(n=>n.kind==='osc').length,2);
 const marker=nodes.find(n=>n.kind==='marker'),late=marker.onended;
 ctx.currentTime=.2;assert.equal(handle.stop(),true);late();
 assert.deepEqual(reasons,['stop']);
 assert.ok(nodes.every(n=>n.closed));
 assert.ok(nodes.filter(n=>n.kind!=='gain').every(n=>n.stopped.at(-1)===.2));
 assert.equal(handle.stop(),false);
});

test('malformed phase points and overlapping score segments do not create any nodes',()=>{
 for(const events of [
  [event(80,660,[{atMs:81,hz:392}])],
  [event(80,660,[{atMs:80,hz:392},{atMs:660,hz:440}])],
  [event(80,660,[{atMs:80,hz:392},{atMs:80,hz:440}])],
  [joined,event(650,700,[{atMs:650,hz:440}])],
 ]){
  const {ctx,nodes}=fixture();assert.equal(scheduleClarinetBreak(ctx,clip(events)),null);assert.equal(nodes.length,0);
 }
});
