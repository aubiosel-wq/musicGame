'use strict';
// Decode explicitly little-endian native Float32 samples outside the browser.
function channels(envelope) {
 if(!envelope||!Number.isInteger(envelope.frames)||envelope.frames<1||envelope.frames>480000||
    !Array.isArray(envelope.channels)||envelope.channels.length!==2)throw Error('Invalid PCM window');
 const channels=envelope.channels.map(s=>{
  if(typeof s!=='string')throw Error('Invalid PCM channel');
  const b=Buffer.from(s,'base64');
  if(b.length!==envelope.frames*4||b.toString('base64')!==s)throw Error('Truncated or invalid PCM bytes');
  return b;
 });
 return {n:envelope.frames,channels};
}
function measure(a,b) {
 const left=channels(a),right=b==null?null:channels(b);
 const n=left.n;
 if(right&&right.n!==n)throw Error('PCM windows differ in size');
 let peak=0,sum=0;
 for(let ch=0;ch<2;ch++){
  const l=left.channels[ch],r=right?.channels[ch];
  for(let i=0;i<n;i++){
   const v=l.readFloatLE(i*4)-(r?r.readFloatLE(i*4):0);
   if(!Number.isFinite(v))throw Error('Nonfinite PCM sample');
   const absolute=Math.abs(v);if(absolute>peak)peak=absolute;sum+=v*v;
  }
 }
 return {peak,rms:Math.sqrt(sum/(2*n))};
}
module.exports={measure};
