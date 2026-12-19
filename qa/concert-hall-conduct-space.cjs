'use strict';
// Actual browser controls and Web Audio schedules; controlled time, not human timing.
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||7250),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const baseline=process.env.QA_EXPECT_OLD==='1';
const guide={step:.36,accents:[0,2,4],blind:false,index:null},held={step:.32,accents:[0,2,4],blind:true,index:5};
const expected=(s)=>Array.from({length:21},(_,i)=>{
 const strong=(!s.blind||i<7)&&s.accents.includes(i%7);
 return (strong?(i>=7&&i%7===0?[155,433]:[495,801]):[320]).map(hz=>[Math.round(i*s.step*1e6),hz]);
}).flat();
const targets=s=>[7,14].flatMap(base=>s.accents.map(i=>(base+i)*s.step));
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce'}),errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  await p.addInitScript(()=>{
   const q=window.__conductKey={starts:[],trace:[],draws:0},random=Math.random.bind(Math);
   Math.random=()=>{if(!q.drawArmed)return random();q.drawArmed=false;q.draws++;return .92;};
   const os=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(at=0,...a){q.ctx=this.context;q.starts.push({at,hz:this.frequency.value});return os.call(this,at,...a);};
   for(const type of ['pointerdown','keydown','keyup','click']){
    document.addEventListener(type,e=>{
     if(!q.clock||!e.target.closest?.('#hall-tap'))return;
     q.clock.stamp=e.timeStamp;
    },true);
    window.addEventListener(type,e=>{
     const target=e.target.closest?.('#hall-tap,#fixture-external');
     if(!q.clock||!target)return;
     q.trace.push({type,id:target.id,trusted:e.isTrusted,code:e.code??null,detail:e.detail??null,pointer:e.pointerType??null,
      repeat:e.repeat??false,canceled:e.defaultPrevented,ms:Math.round((q.clock.at-q.starts[0].at)*1000)});
    });
   }
  });
  const f=id=>p.locator('#hall-'+id),mode=id=>p.locator('[data-mode="'+id+'"]');
  await p.goto(host+'/concert-hall.html');await f('mute').uncheck();await mode('guided').press('Enter');
  await p.evaluate(()=>{
   const btn=document.createElement('button');btn.id='fixture-external';btn.textContent='fixture external';document.body.append(btn);
  });
  async function begin(recipe){
   await p.evaluate(blind=>{const q=__conductKey;q.starts=[];q.trace=[];q.drawArmed=blind;},recipe.blind);
   await f('start').press('Enter');const want=expected(recipe);
   await p.waitForFunction(n=>__conductKey.starts.length===n,want.length);
   const native=await p.evaluate(()=>{
    const q=__conductKey,c=q.ctx,t0=q.starts[0].at;
    q.clock={at:c.currentTime,stamp:null};
    Object.defineProperties(c,{currentTime:{configurable:true,get:()=>q.clock.at},getOutputTimestamp:{configurable:true,value:()=>({contextTime:q.clock.at,performanceTime:q.clock.stamp??0})}});
    return q.starts.map(x=>[Math.round((x.at-t0)*1e6),x.hz]);
   });
   A.deepEqual(native,want);
  }
  const seek=t=>p.evaluate(t=>{const q=__conductKey;q.clock.at=q.starts[0].at+t;q.clock.stamp=null;},t);
  async function hit(t,key='Space'){await seek(t);await p.keyboard.press(key);}
  async function touch(t){
   const pad=f('tap');await pad.scrollIntoViewIfNeeded();
   await seek(t);
   const r=await pad.evaluate(e=>{const q=e.getBoundingClientRect(),x=q.left+q.width/2,y=q.top+q.height/2;return{x,y,w:q.width,h:q.height,hit:document.elementFromPoint(x,y)?.closest('button')===e};});
   A.ok(r.hit&&r.w>=44&&r.h>=44);await p.touchscreen.tap(r.x,r.y);
  }
  async function end(recipe){
   await seek(21*recipe.step+.05);await f('feedback').waitFor({state:'visible'});
   const trace=await p.evaluate(()=>{
    const q=__conductKey;delete q.ctx.currentTime;delete q.ctx.getOutputTimestamp;delete q.clock;return q.trace;
   });
   return {trace,summary:await f('summary').textContent()};
  }
  await begin(guide);
  for(const t of targets(guide))await hit(t);
  A.match((await end(guide)).summary,/命中 6\/6；多击 0/);
  await mode('transfer').press('Enter');
  await begin(held);
  const t=targets(held);await touch(t[0]);await f('tap').focus();
  for(const at of t.slice(1))await hit(at);
  const mix=await end(held);
  const first= mix.trace.filter(x=>x.ms===2880&&x.id==='hall-tap');
  A.ok(first.some(x=>x.type==='keydown'&&x.trusted&&x.canceled),JSON.stringify(first));
  const click=first.filter(x=>x.type==='click'&&x.trusted&&x.detail===0);
  const up=first.find(x=>x.type==='keyup'&&x.trusted);
  A.ok(up);
  if(baseline&&engine==='chromium'){
   A.equal(up.canceled,false);A.equal(click.length,1);A.match(mix.summary,/命中 6\/6；多击 1/);
   console.log(JSON.stringify({engine,version:b.version(),baselineReproduced:true,mix:mix.summary,first}));return;
  }
  if(!baseline){A.equal(up.canceled,true);A.deepEqual(click,[]);}
  A.match(mix.summary,/命中 6\/6；多击 0/);
  await mode('transfer').press('Enter');await begin(held);
  // Enter must keep its native click path. A click-only event verifies the
  // handler contract, not real assistive technology interoperability.
  await hit(t[0],'Enter');
  await seek(t[1]);await f('tap').evaluate(e=>e.click());
  await seek(t[2]);await p.keyboard.down('Space');await p.keyboard.down('Space');await p.keyboard.up('Space');
  for(const at of t.slice(3))await hit(at);
  await hit(t.at(-1)+.025);
  await p.locator('#fixture-external').focus();await hit(t.at(-1)+.050);
  const alternatives=await end(held);
  A.match(alternatives.summary,/命中 6\/6；多击 1/,'only the genuinely distinct 25ms extra may count');
  A.ok(alternatives.trace.some(x=>x.ms===2240&&x.type==='click'&&x.trusted&&x.detail===0));
  A.ok(alternatives.trace.some(x=>x.ms===2880&&x.type==='click'&&!x.trusted&&x.detail===0));
  A.ok(alternatives.trace.some(x=>x.type==='keydown'&&x.repeat&&x.id==='hall-tap'));
  A.ok(alternatives.trace.some(x=>x.type==='click'&&x.trusted&&x.id==='fixture-external'));
  A.equal(await p.evaluate(()=>__conductKey.draws),2);A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),baseline:false,mixed:mix.summary,alternatives:alternatives.summary,
   pressOwned:true,clickOnlyAndEnterPreserved:true,externalUnchanged:true,deliberatelyDistinctExtraCounted:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
