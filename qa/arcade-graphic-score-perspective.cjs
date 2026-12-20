'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||44993),base='http://127.0.0.1:'+port;
const local=(p,k)=>p.locator('#gsp-'+k);
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function viewRatio(strokes) {
 const edges=strokes.slice(0,13);
 a.equal(edges.length,13);a.ok(edges.every(a=>a.length===2));
 return [0,1].map(i=>length(edges[0][i],edges[6][i])/length(edges[6][i],edges[12][i]));
}
function near(actual,expected,eps=.002){a.ok(Math.abs(actual-expected)<eps,actual+' versus '+expected);}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const truths=[];
  for(const width of [320,376]){
   const p=await browser.newPage({viewport:{width,height:568},deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await p.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype;
    const info=window.gspViewProof={line:[],rect:[],path:[],nativeStarts:0};
    const on=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args){on.apply(this,args);info.nativeStarts++;};
    for(const k of ['setTransform','beginPath','moveTo','lineTo','stroke','fillRect']){
     const actual=proto[k];
     proto[k]=function(...args){
      if(this.canvas.id==='gsp-canvas'){
       if(k==='setTransform'){info.line=[];info.rect=[];info.path=[];}
       else if(k==='beginPath')info.path=[];
       else if(k==='moveTo'||k==='lineTo')info.path.push(args);
       else if(k==='stroke'&&info.path.length===2)info.line.push(info.path.slice());
       else if(k==='fillRect')info.rect.push(args);
      }
      return actual.apply(this,args);
     };
    }
   });
   await p.goto(base+'/composition-practice-arcade.html');
   await p.locator('#cpa-moves [data-direction=north]').press('Enter');
   await p.locator('#cpa-plinth-open').press('Enter');
   await local(p,'canvas').waitFor();
   a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   const canvas=local(p,'canvas');
   const read=()=>p.evaluate(()=>{
    const can=document.getElementById('gsp-canvas'), w=can.width,h=can.height;
    const crop=can.getContext('2d').getImageData(8,298,w-16,h-307).data;
    let hash=2166136261;
    for(const v of crop)hash=Math.imul(hash^v,16777619);
    return { hash, w, lines:gspViewProof.line, bars:gspViewProof.rect.filter(([x,y,w,h])=>y>=298&&h===8),nativeStarts:gspViewProof.nativeStarts };
   });
   await p.locator('[data-gsp-study=transfer]').press('Enter');
   const source=await local(p,'source').innerText();
   const before=await read(), w0=viewRatio(before.lines);
   near(w0[0],1.37550328);near(w0[1],1.31562889);a.equal(before.bars.length,0);
   await p.locator('[data-gsp-side=east]').tap();
   const east=await read(),e0=viewRatio(east.lines);
   near(e0[0],.76009276);near(e0[1],.72700663);
   a.equal(east.hash,before.hash);
   a.equal(await local(p,'source').innerText(),source);
   a.match(await local(p,'map-note').innerText(),/东侧.*由东往西/);
   a.equal(east.nativeStarts,0);
   for(const [name,key] of [['start',0],['end',2],['pitch',49]])await local(p,name).selectOption(String(key));
   await local(p,'write-note').press('Enter');
   const marked=await read();a.equal(marked.bars.length,1);
   const measuredWidth=(await canvas.boundingBox()).width;
   marked.bars[0].forEach((v,i)=>near(v,[32,340,(measuredWidth-48)*2/12,8][i],1e-7));
   const authored=await local(p,'written').innerText();
   await local(p,'start').selectOption('1'); // pending and intentionally not written
   await canvas.press('ArrowLeft');
   a.match(await local(p,'map-note').innerText(),/西侧.*由东往西/);
   const alternate=await read();
   a.deepEqual(alternate.bars,marked.bars);a.equal(alternate.hash,marked.hash);a.notEqual(alternate.hash,east.hash);
   a.deepEqual(viewRatio(alternate.lines),w0);
   a.equal(await local(p,'source').innerText(),source);a.equal(await local(p,'written').innerText(),authored);
   a.equal(await local(p,'start').inputValue(),'1');
   a.equal(alternate.nativeStarts,0);a.ok(await local(p,'check').isDisabled());a.ok(await local(p,'result').isHidden());
   a.match(await local(p,'receipts').innerText(),/实现 A：尚无；实现 B：尚无/);
   a.deepEqual(errors,[]);
   truths.push({width,renderedCanvas:before.w,west:w0,east:e0,timelineIdentical:true});
   await p.close();
  }
  console.log(JSON.stringify({engine,truths,actualCanvasPaths:true,wrongDraftPreserved:true,authorStable:true,noAutoplayOrAnswer:true,device:false}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
