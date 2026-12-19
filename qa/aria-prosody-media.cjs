'use strict';
// Verify the shipped copy with native media decoding, independently of the lesson UI.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6534),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/index.html');
  const result=await p.evaluate(async()=>{
   const {ONEILL_ARIA_REFERENCE:m}=await import('/src/aria-prosody-media.js');
   const h=await fetch(m.path,{method:'HEAD'}),r=await fetch(m.path),bytes=await r.arrayBuffer();
   const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(h.status!==200||h.headers.get('content-type')!=='audio/mpeg'||Number(h.headers.get('content-length'))!==m.byteLength||
    r.status!==200||sha!==m.sha256||bytes.byteLength!==m.byteLength)throw Error('shipped clip bytes, HEAD or attribution manifest drift');
   const decoded = [];
   for(const sampleRate of [44100,48000]){
    const native=new OfflineAudioContext(2,sampleRate*9,sampleRate),asset=await native.decodeAudioData(bytes.slice(0));
    if(asset.numberOfChannels!==2||asset.sampleRate!==sampleRate||Math.abs(asset.duration-m.seconds)>.055)throw Error('real native clip decode scope');
    const p0=asset.getChannelData(0),p1=asset.getChannelData(1);
    function rms(x,a,b){const i=Math.floor(sampleRate*a),j=Math.floor(sampleRate*b);let s=0;for(let k=i;k<j;k++)s+=x[k]**2;return Math.sqrt(s/(j-i));}
    const witnesses=[rms(p0,0,.20),rms(p0,1,2),rms(p1,1,2),rms(p0,6.1,6.6)];
    if(!witnesses.every(r=>Number.isFinite(r)&&r>.006))throw Error('this actual licensed reference passes broad music-window measurements');
    decoded.push({nativeSampleRate:sampleRate,channels:asset.numberOfChannels,seconds:asset.duration,witnesses});
   }
   return {bytes:bytes.byteLength,sha,decoded};
  });
  console.log(JSON.stringify({engine,version:b.version(),result,claim:'later recording, clipped/transcoded only'}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
