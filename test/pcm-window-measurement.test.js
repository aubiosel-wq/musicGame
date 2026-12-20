import test from 'node:test';
import assert from 'node:assert/strict';
import tools from '../qa/pcm-window-measurement.cjs';
const packed=rows=>({frames:rows[0].length,channels:rows.map(row=>{
 const b=Buffer.alloc(row.length*4);row.forEach((n,i)=>b.writeFloatLE(n,i*4));return b.toString('base64');
})});
test('independent PCM decoder measures both stereo channels and rejects invalid or untouched windows',()=>{
 const a=packed([[0,0,0],[0,-0,0]]),b=packed([[.25,0,0],[0,-.5,0]]);
 assert.deepEqual(tools.measure(a),{peak:0,rms:0});
 assert.deepEqual(tools.measure(b),{peak:.5,rms:Math.sqrt(.3125/6)});
 assert.deepEqual(tools.measure(a,b),tools.measure(b,a));
 assert.deepEqual(tools.measure(b,b),{peak:0,rms:0});
 assert.throws(()=>tools.measure(packed([[0,NaN,0],[0,0,0]])),/Nonfinite/);
 assert.throws(()=>tools.measure({...a,frames:4}),/Truncated/);
 assert.throws(()=>tools.measure(a,packed([[0],[0]])),/windows differ/);
});
