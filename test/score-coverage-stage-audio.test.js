import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleScoreCoverage} from '../src/score-coverage-stage-audio.js';

const silent={mode:'absent',scope:'melody',durationMs:1960,events:[]};
function make(){
 const objects=[],destination={};
 const n=()=>{const x={offset:{value:1},starts:[],stops:[],edges:[],disconnected:0,start(t){this.starts.push(t);},stop(t){this.stops.push(t);},connect(t){this.edges.push(t);},disconnect(){this.disconnected++;}};
 objects.push(x);return x;};
 return {objects,context:{currentTime:.03,destination,createConstantSource:n}};
}
test('a fully absent melody has a real zero-valued marker but no notes and can finish',()=>{
 const {context,objects}=make(),endings=[];
 const play=scheduleScoreCoverage(context,silent,{start:.1,onEnd:r=>endings.push(r)});
 assert.equal(play.end,.1+1.96);assert.equal(play.isActive(),true);
 const [m]=objects;assert.equal(objects.length,1);assert.equal(m.offset.value,0);
 assert.deepEqual(m.starts,[.1]);assert.deepEqual(m.stops,[play.end]);assert.deepEqual(m.edges,[context.destination]);
 m.onended();assert.deepEqual(endings,['ended']);assert.equal(play.isActive(),false);assert.equal(play.stop(),false);
});
test('stopping silence still prevents success and a bogus empty full ensemble does not start',()=>{
 const {context,objects}=make(),endings=[];
 assert.equal(scheduleScoreCoverage(context,{...silent,mode:'full'}),null);
 const play=scheduleScoreCoverage(context,silent,{start:.1,onEnd:r=>endings.push(r)});
 const [m]=objects,callback=m.onended;
 assert.equal(play.stop(),true);callback();
 assert.deepEqual(endings,['stop']);assert.deepEqual(m.stops,[play.end,.03]);assert.equal(m.disconnected,1);
});
