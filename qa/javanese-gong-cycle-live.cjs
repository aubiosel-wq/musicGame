// Real AudioContext clock and trusted playback/stop; not speaker or listener evidence.
const assert=require('node:assert/strict');
const {open}=require('./m341-gong-cycle-runner.cjs');
(async()=>{const {browser,engine,url,close}=await open();
try{
const p=await browser.newPage({viewport:{width:1280,height:760}});
const errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.addInitScript(()=>{
const C=window.AudioContext??window.webkitAudioContext;
window.audioEvidence=[];
const old=C.prototype.createBufferSource;
C.prototype.createBufferSource=function(){
const src=old.call(this),start=src.start;
src.start=function(...args){window.audioEvidence.push({contextSampleRate:this.context.sampleRate,bufferSampleRate:this.buffer.sampleRate,length:this.buffer.length,origin:args[0]});return start.apply(this,args);};
return src;
};
});
const q=id=>p.locator('#jgc-'+id);
await p.goto(url+'/javanese-gong-cycle.html');
await q('read').click();await q('station').selectOption('observe');await q('go').click();
assert.equal(await q('visual-only').isChecked(),false);
await q('play-a').click();
await p.waitForFunction(()=>document.querySelector('#jgc-proof').textContent.startsWith('甲完整片段：已呈现'),undefined,{timeout:8500});
await q('play-b').click();
await p.waitForFunction(()=>window.audioEvidence.length===2,undefined,{timeout:3000});
await q('stop').click();
const proof=await q('proof').textContent();
assert.match(proof,/甲完整片段：已呈现.*乙完整片段：未完整呈现/);
const pcm=await p.evaluate(()=>window.audioEvidence);
assert.ok(pcm.every(e=>e.length===163200&&e.bufferSampleRate===48000&&e.origin>0));
assert.deepEqual(errors,[]);
console.log(JSON.stringify({engine,version:browser.version(),pcm,proof,status:await q('audio-status').textContent()}));
}finally{await close();}})().catch(e=>{console.error(e);process.exitCode=1;});
