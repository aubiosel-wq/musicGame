import test from 'node:test';
import a from 'node:assert/strict';
import {renderSidechainDucking,makeSidechainDuckingTransport} from '../src/sidechain-ducking-audio.js';

class Stub {
 constructor(){this.listeners={};this.state='running';this.currentTime=2;this.destination={};this.nodes=[];}
 addEventListener(key,f){this.listeners[key]=f;}
 createBuffer(ch,n,rate){
  const trace={ch,n,rate};this.buffer=trace;
  return {duration:n/rate,copyToChannel(x,c){trace.copied=new Float32Array(x);trace.channel=c;}};
 }
 createBufferSource(){
  const data={};this.nodes.push(data);
  return {set buffer(b){data.buffer=b;},connect(target){data.target=target;},
   start(t){data.started=t;},stop(){data.cut=true;},disconnect(){data.disconnected=true;},addEventListener(){}};
 }
}
const digital=()=>{const x=new Float32Array(172800);x[832]=.25;x[1011]=-.125;return x;};
test('renderer copies the processed programme clock and actual Float32 values without post-gain or new signal',()=>{
 const samples=digital(),mock=new Stub();
 const graph=renderSidechainDucking(mock,samples,2.1);
 a.deepEqual([mock.buffer.ch,mock.buffer.n,mock.buffer.rate,mock.buffer.channel],[1,172800,48000,0]);
 a.deepEqual(mock.buffer.copied,samples);a.notEqual(mock.buffer.copied,samples);a.equal(graph.seconds,3.6);
 a.equal(mock.nodes.length,1);a.equal(mock.nodes[0].started,2.1);a.equal(mock.nodes[0].target,mock.destination);
 graph.stop();a.equal(mock.nodes[0].cut,true);a.equal(mock.nodes[0].disconnected,true);
 samples[0]=NaN;a.throws(()=>renderSidechainDucking(mock,samples),RangeError);a.equal(mock.nodes.length,1);
});
test('empty monitor and stale audio confirmation cannot create a programme playback',async()=>{
 const mock=new Stub();let allow,factories=0,record=[];
 mock.state='suspended';mock.resume=()=>new Promise(r=>{allow=r;}).then(()=>{mock.state='running';});
 const sound=makeSidechainDuckingTransport(()=>{factories++;return mock;});
 const done=r=>record.push(r);
 a.equal(await sound.start(new Float32Array(172800),done),null);a.equal(factories,0);
 const pending=sound.start(digital(),done);
 sound.stop();allow();a.equal(await pending,null);a.equal(mock.nodes.length,0);
 const working=await sound.start(digital(),done);a.ok(working.elapsed()<0);
 mock.state='suspended';mock.listeners.statechange();
 a.deepEqual(record,[false]);a.equal(working.elapsed(),null);a.equal(mock.nodes[0].cut,true);
});
