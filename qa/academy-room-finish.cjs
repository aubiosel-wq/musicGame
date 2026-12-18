const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const app=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4787),url='http://127.0.0.1:'+port, style='/src/academy-room-finish.css';
const hash=value=>createHash('sha256').update(value).digest('hex');
const A={slug:'concert-hall',canvas:'.hall-canvas',view:'.hall-stage',head:'.hall-header',plaque:'.hall-legend',workspace:'.hall-console',play:'#hall-listen',speech:'#hall-status',speaker:'#hall-phase'};
const B={slug:'ear-observatory',canvas:'#obs-canvas',view:'.obs-view',head:'.obs-top',plaque:'.obs-view-head',workspace:'.obs-workbench',play:'#obs-target',speech:'#obs-play-state',speaker:'#obs-mode-text'};
const rgb=text=>text.match(/\d+/g).slice(0,3).map(Number);
const y=rec=>rec.reduce((sum,p,i)=>{const c=p/255; return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)},0);
const contrast=(fg,bg)=>{const l=[y(fg),y(bg)].sort((a,b)=>b-a);return (l[0]+.05)/(l[1]+.05)};
(async()=>{
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:app});let b;
  try{
    await once(server.stdout,'data'); b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined});const rows=[];
    for(const r of [A,B])for(const [w,h,forced,missing] of [[390,740,false,false],[320,568,false,false],[1440,900,false,false],[390,740,true,false],[390,740,false,true]]){
      const pair=[];
      for(const after of [false,true]){
        const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,hasTouch:w<600,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
        const filename=r.slug+'.html', slug=[after?'after':'before',r.slug,w,forced?'forced':missing?'fallback':'normal'].join('-');
        if(!after)await p.route(url+'/'+filename,route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:readFileSync(resolve(app,filename),'utf8').replace(/^ *<link[^>]+academy-room-finish\.css[^>]*>\n/m,'')}));
        await p.addInitScript(missing=>{
          window.probeStarts=[]; const start=OscillatorNode.prototype.start;
          OscillatorNode.prototype.start=function(at=0){probeStarts.push([this.type,this.frequency.value,at]);return start.call(this,at)};
          if(missing)HTMLCanvasElement.prototype.getContext=()=>null;
        },missing);
        const paths=[], errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        p.on('request',req=>paths.push(new URL(req.url()).pathname));
        p.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+res.url())});
        await p.goto(url+'/'+filename);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const snap=await p.evaluate(r=>{
          const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return[x,y,width,height]};
          const probe=(sel)=>{const el=document.querySelector(sel),style=getComputedStyle(el);return {rect:rect(el),color:style.color,border:style.borderTopColor,bg:style.backgroundImage}};
          return {width:document.documentElement.scrollWidth,media:matchMedia('(forced-colors: active)').matches,
            canvas:probe(r.canvas),head:probe(r.head),brand:probe(r.head+' a'),frame:probe(r.view),plaque:probe(r.plaque),workspace:probe(r.workspace),speakerColor:probe(r.speaker).color,
            rawCanvas:document.querySelector(r.canvas).toDataURL(), controls:[...document.querySelectorAll('button, a, select, input')].map(el=>[el.id,el.getAttribute('aria-pressed'),el.disabled??false,rect(el)])};
        },r);
        assert.equal(snap.width,w);assert.equal(snap.media,forced);
        const screen=await p.screenshot(process.env.ROOM_FINISH_CAPTURE_DIR?{path:resolve(process.env.ROOM_FINISH_CAPTURE_DIR,slug+'.png')}:{});
        await p.locator(r.play).scrollIntoViewIfNeeded();
        assert.equal(await p.locator(r.play).evaluate(el=>{const q=el.getBoundingClientRect();return el.contains(document.elementFromPoint(q.left+q.width/2,q.top+q.height/2))}),true);
        assert.ok((await p.locator(r.play).boundingBox()).height>=44);
        if(r===B&&!missing){
          await p.locator(B.canvas)[w<600?'tap':'click']({position:{x:Math.floor(snap.canvas.rect[2]*.55),y:Math.floor(snap.canvas.rect[3]*.45)}});
          assert.notEqual(await p.locator('#obs-timeline button[aria-pressed=true]').getAttribute('data-at'),'0');
          await p.locator(B.canvas).press('Enter');
          assert.equal(await p.locator('#obs-timeline button[data-note=start]').count(),1);
          await p.locator(B.canvas).press('Backspace');
        }
        if(missing&&r===B){assert.equal(await p.locator('#obs-fallback').isVisible(),true);await p.locator('#obs-timeline button[data-at="3"]').press('Enter');await p.locator('#obs-place').press('Enter');assert.equal(await p.locator('#obs-timeline button[data-note=start]').count(),1);}
        if(missing&&r===A)assert.equal(await p.locator(A.canvas).isVisible(),false);
        if(forced){
          await p.locator(r.play).press('Tab'); await p.keyboard.press('Shift+Tab');
          const focus=await p.locator(r.play).evaluate(el=>({active:document.activeElement===el,visible:el.matches(':focus-visible'),style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)}));
          assert.ok(focus.active&&focus.visible&&focus.style==='solid'&&focus.width>=2);
        }
        const play=p.locator(r.play);await play[w<600&&!forced?'tap':'press'](...(w<600&&!forced?[]:['Enter']));
        await p.waitForFunction(()=>probeStarts.length>4);
        const startSignature=await p.evaluate(()=>{const t=Math.min(...probeStarts.map(x=>x[2]));return probeStarts.map(([type,hz,at])=>[type,hz,+(at-t).toFixed(6)])});
        assert.deepEqual(errors,[]);
        assert.equal(paths.filter(x=>x===style).length,after?1:0);
        if(after&&!forced){
          assert.equal(snap.frame.border,'rgb(180, 154, 112)');
          assert.equal(snap.plaque.bg,snap.head.bg);
        }
        pair.push({paths:[...new Set(paths)].sort(),screen:hash(screen),snap,starts:startSignature});await p.close();
      }
      const [before,after]=pair;
      assert.equal(before.snap.rawCanvas,after.snap.rawCanvas);
      assert.deepEqual(before.snap.canvas,after.snap.canvas);
      assert.deepEqual(before.snap.controls,after.snap.controls);
      assert.deepEqual(before.starts,after.starts);
      assert.deepEqual(before.paths,after.paths.filter(x=>x!==style));
      assert.equal(before.screen===after.screen,forced);
      const out={room:r.slug,w,h,forced,noCanvas:missing,assetCounts:[before.paths.length,after.paths.length],
        canvas:hash(after.snap.rawCanvas).slice(0,12),audioStarts:after.starts.length,controlRects:after.snap.controls.length,frameBorder:[before.snap.frame.border,after.snap.frame.border],
        mastheadContrast:forced?null:[rgb(after.snap.brand.color),rgb(after.snap.speakerColor)].map(fg=>+Math.min(contrast(fg,[48,61,59]),contrast(fg,[33,48,52])).toFixed(2)),forcedPixelIdentical:forced?before.screen===after.screen:null};
      console.log(JSON.stringify(out));rows.push(out);
    }
    console.log(JSON.stringify({fixture:'headless Chromium / localhost / same source fixture with optional CSS omitted',passedPairs:rows.length}));
  }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
