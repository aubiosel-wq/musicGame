'use strict';

// Fixed-literal oracle; verify actual native 48 kHz frames, not labels.
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
const origin = 'http://ring-sideband-pcm.test';
const modules = new Set(['/ring-sideband-model.js','/ring-sideband-audio.js']);
const cases = [
  {id:'guide',a:320,b:120,low:200,high:440,off:[80,240,560]},
  {id:'transfer',a:450,b:170,low:280,high:620,off:[90,340,900]},
];

(async () => {
  const browser = await playwright[engine].launch({
    executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
  });
  try {
    const ctx = await browser.newContext({serviceWorkers:'block'});
    const errors = [];
    await ctx.route('**/*',async route => {
      const req=route.request(), url=new URL(req.url());
      if(url.origin!==origin||req.method()!=='GET'||url.search||
         (url.pathname!=='/'&&!modules.has(url.pathname))){
        errors.push('unexpected request: '+req.method()+' '+url.href);
        return route.abort();
      }
      if(url.pathname==='/') return route.fulfill({
        status:200,contentType:'text/html',body:'<!doctype html><title>Ring sideband PCM witness</title>',
      });
      return route.fulfill({
        status:200,contentType:'text/javascript',body:await readFile(resolve(root,'src',url.pathname.slice(1))),
      });
    });
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async rows=>{
      const M=await import('/ring-sideband-model.js'), A=await import('/ring-sideband-audio.js');
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000, frames=48000, before=937, after=1251;
      const start=4800, stop=43200, tau=Math.PI*2, epsilon=8e-8;
      const need=(x,message)=>{if(!x)throw Error(message);};
      const close=(got,wanted,label,tol=epsilon)=>
        need(Number.isFinite(got)&&Math.abs(got-wanted)<=tol,label+': '+got+' != '+wanted);
      const same=(got,wanted,label)=>need(JSON.stringify(got)===JSON.stringify(wanted),label);
      const ideal=(row,path,n)=>{
        const ramp=Math.min(1,n/2400,(47999-n)/2400),t=n/rate;
        if(path==='dry-a') return ramp*.16*Math.sin(tau*row.a*t);
        if(path==='dry-b') return ramp*.16*Math.sin(tau*row.b*t);
        if(path==='add') return ramp*.16*(Math.sin(tau*row.a*t)+Math.sin(tau*row.b*t));
        // Product-to-sum oracle, independent of production sample multiplication.
        return ramp*.16*(Math.cos(tau*row.low*t)-Math.cos(tau*row.high*t));
      };
      const measure=(wave,hz)=>{
        let c=0,s=0;
        for(let n=start;n<stop;n++){
          const x=tau*hz*n/rate;
          c+=wave[n]*Math.cos(x);s+=wave[n]*Math.sin(x);
        }
        return [2*c/(stop-start),2*s/(stop-start)];
      };
      const results=[];
      for(const row of rows){
        const data=M.CASES[row.id], blank=M.makeDraft(row.id);
        same([data.aHz,data.bHz],[row.a,row.b],row.id+' actual source frequencies');
        need(M.makePreview(row.id,blank,{kind:'draft'})===null,row.id+' no patch must not render a draft');
        const draft=(path,low,high)=>M.setUpperHz(M.setLowerHz(M.setPath(blank,path),low),high);
        const add=M.setPath(blank,'add'), mult=M.setPath(blank,'multiply');
        const wrongLow=data.lowerChoices.find(x=>x!==row.low), wrongHigh=data.upperChoices.find(x=>x!==row.high);
        for(const [path,l,u,want] of [
          ['add',row.low,row.high,[false,true,true,false]],
          ['multiply',wrongLow,row.high,[true,false,true,false]],
          ['multiply',row.low,wrongHigh,[true,true,false,false]],
          ['multiply',row.low,row.high,[true,true,true,true]],
        ]){
          const g=M.gradeDraft(row.id,draft(path,l,u));
          same([g.path,g.lower,g.upper,g.passed],want,row.id+' independent axes: '+JSON.stringify(g));
        }
        const specs=[
          ['input-a','dry-a','dry-a',blank],
          ['input-b','dry-b','dry-b',blank],
          ['add-reference','add','add',blank],
          ['product-reference','multiply','multiply',blank],
          ['add-draft','draft','add',add],
          ['product-draft','draft','multiply',mult],
          ['product-probed','draft','multiply',draft('multiply',wrongLow,wrongHigh)],
        ];
        const measured={};
        let maxError=0,peak=0;
        for(const [name,kind,path,d] of specs){
          const label=row.id+'/'+name, plan=M.makePreview(row.id,d,{kind});
          need(plan!==null,label+' no plan');
          const ctx=new Offline(1,before+frames+after,rate);
          const buffer=A.createRingSidebandBuffer(ctx,plan);
          same([buffer.numberOfChannels,buffer.length,buffer.sampleRate],[1,frames,rate],label+' mono buffer shape');
          const {source,endTime}=A.scheduleRingSidebandPreview(ctx,ctx.destination,plan,before/rate);
          same([source.buffer.numberOfChannels,source.buffer.length,source.buffer.sampleRate],[1,frames,rate],label+' scheduled mono buffer shape');
          close(endTime,(before+frames)/rate,label+' scheduled endpoint',1e-9);
          const render=await ctx.startRendering();
          same([render.numberOfChannels,render.length,render.sampleRate],[1,before+frames+after,rate],label+' native PCM shape');
          const pcm=render.getChannelData(0),body=pcm.subarray(before,before+frames);
          for(let i=0;i<before;i++)need(pcm[i]===0,label+' early frame '+i);
          for(let i=before+frames;i<pcm.length;i++)need(pcm[i]===0,label+' tail frame '+i);
          need(body[0]===0&&body[frames-1]===0,label+' zero ramps at frame boundaries');
          for(let n=0;n<frames;n++){
            const expected=ideal(row,path,n),delta=Math.abs(body[n]-expected);
            if(!Number.isFinite(delta)||delta>epsilon)
              throw Error(label+' PCM frame '+n+': '+body[n]+' expected '+expected+' (error '+delta+')');
            maxError=Math.max(maxError,delta);
            peak=Math.max(peak,Math.abs(body[n]));
          }
          const lines={
            a:path==='add'||path==='dry-a'?[0,.16]:[0,0],
            b:path==='add'||path==='dry-b'?[0,.16]:[0,0],
            low:path==='multiply'?[.16,0]:[0,0],
            high:path==='multiply'?[-.16,0]:[0,0],
          };
          for(const [key,expected] of Object.entries(lines)){
            const components=measure(body,row[key]);
            close(components[0],expected[0],label+' cosine at '+row[key],1e-8);
            close(components[1],expected[1],label+' sine at '+row[key],1e-8);
          }
          for(const hz of row.off){
            const [c,s]=measure(body,hz);
            close(c,0,label+' off-bin cosine at '+hz,1e-8);
            close(s,0,label+' off-bin sine at '+hz,1e-8);
          }
          const rms=Math.sqrt(body.subarray(start,stop).reduce((n,x)=>n+x*x,0)/(stop-start));
          close(rms,path.startsWith('dry-')?.16/Math.SQRT2:.16,label+' RMS',1e-8);
          measured[name]={body,rms};
        }
        const identical=(a,b)=>need(measured[a].body.every((x,i)=>x===measured[b].body[i]),row.id+' render mismatch '+a+'/'+b);
        identical('add-reference','add-draft');
        identical('product-reference','product-draft');
        identical('product-reference','product-probed');
        need(peak>.25&&peak<=.320001,row.id+' headroom: '+peak);
        results.push({case:row.id,plans:specs.length,frames:frames*specs.length,exactSilentGuards:(before+after)*specs.length,
          inputHz:[row.a,row.b],sidebandsHz:[row.low,row.high],peak,maxError,
          additiveRms:measured['add-reference'].rms,productRms:measured['product-reference'].rms,
          signedQuadratureAndCarrierRejection:true,probeEditsLeaveAudioIdentical:true});
      }
      return results;
    },cases);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
