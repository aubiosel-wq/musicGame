const assert=require('node:assert/strict'),{chromium}=require('playwright'),{once}=require('node:events');
const {createServer}=require('node:http'),{readFileSync,mkdtempSync}=require('node:fs'),{resolve,extname}=require('node:path');
const {pathToFileURL}=require('node:url');
const base=resolve(process.argv[2]||__dirname+'/..'),out=process.argv[3]?resolve(process.argv[3]):mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'duet-draft-proof-'));
const h=createServer((req,res)=>{
  const key=new URL(req.url,'http://127.0.0.1').pathname,type={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'}[extname(key)];
  if(!type||!/^\/(duet-blocking-studio\.html|styles\.css|src\/duet-blocking-studio[\w-]*\.(js|css)|assets\/overtone\.svg)$/.test(key)){res.writeHead(404);return res.end();}
  try{const data=readFileSync(base+key);res.writeHead(200,{'content-type':type});res.end(data);}catch{res.writeHead(404).end();}
});
const port=Number(process.env.QA_PORT||4674),origin='http://127.0.0.1:'+port,frames=[['opening','reply','leadClose','replyClose'],['L1','C1','C1','R1',1],['C3','R1','R3','L1',1]];
const read=(p,id)=>p.locator('#db-'+id);
async function plan(p,values){
  for(const [i,k] of frames[0].entries()){
    await p.locator('#db-marks [data-key="'+k+'"]').click();
    await p.locator('#db-floor [data-key="'+values[i]+'"]').click();
  }
  await read(p,'entry').selectOption(String(values[4]));
}
async function scrub(p,at){await read(p,'scrub').evaluate((e,x)=>{e.value=String(x);e.dispatchEvent(new Event('input',{bubbles:true}));},at);}
(async()=>{
  let b;
  try{
    h.listen(port,'127.0.0.1');await once(h,'listening');
    b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const model=await import(pathToFileURL(base+'/src/duet-blocking-studio-model.js').href),{markPoint}=await import(pathToFileURL(base+'/src/duet-blocking-studio-scene.js').href);
    const scores=[];
    for(const [w,h] of [[320,568],[390,650],[1440,900]]){
      const p=await b.newPage({viewport:{width:w,height:h},hasTouch:w<700,reducedMotion:'reduce',deviceScaleFactor:1});
      await p.addInitScript(()=>{
        const proto=CanvasRenderingContext2D.prototype,blit=proto.drawImage,dash=proto.setLineDash;
        window.duetTrace={frames:0,active:false};
        proto.drawImage=function(...args){if(this.canvas.id==='db-canvas'){duetTrace.frames++;duetTrace.active=false;}return blit.apply(this,args);};
        proto.setLineDash=function(list){if(this.canvas.id==='db-canvas'&&list.length===2&&list[0]===4&&list[1]===3)duetTrace.active=true;return dash.call(this,list);};
      });
      const errors=[];p.on('pageerror',e=>errors.push(e.message));
      const canvas=read(p,'canvas'),width=w+'x'+h;
      try{
        await p.goto(origin+'/duet-blocking-studio.html');
        await read(p,'guide').waitFor();
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
        await p.screenshot({path:out+'/arrival-'+width+'.png'});
        const slider=await read(p,'scrub').boundingBox();
        assert.ok(slider.y>=0&&slider.y+slider.height<=h,'first viewport must still reach the time scrubber');
        await read(p,'transfer').click();
        assert.equal(await read(p,'hint').isVisible(),false);
        assert.equal(await read(p,'guide-a').isVisible(),false);
        await canvas.scrollIntoViewIfNeeded();
        await canvas.screenshot({path:out+'/blank-'+width+'.png'});
        assert.equal(await p.evaluate(()=>duetTrace.active),false,'blank held-out scene displays no path');
        const candidate=await p.locator('#db-stage-key').count()===1;
        const q=model.SCENES.transfer;
        const chosen=frames[1],good=Object.fromEntries([...frames[0],'entry'].map((k,i)=>[k,chosen[i]]));
        const badArr=frames[2],bad=Object.fromEntries([...frames[0],'entry'].map((k,i)=>[k,badArr[i]]));
        assert.ok(model.judge(q,good).pass);
        await plan(p,chosen);
        assert.equal(await p.evaluate(()=>duetTrace.active),candidate,'authored applicable tail segment should trace only in candidate');
        const samples=[];
        for(const [n,t] of [['visible',9.4],['moving',8.15]]){
          await scrub(p,t);
          assert.match(await read(p,'position').textContent(),new RegExp(t.toFixed(2)+' 拍'));
          await canvas.screenshot({path:out+'/'+n+'-'+width+'.png'});
          samples.push({n,t,actual:['a','b'].map(k=>({k,point:model.at(q,good,k,t),...model.heard(q,good,k,t)}))});
        }
        if(w===320){
          // Exercise real user-gesture neutral playback, not only a model rendering flag.
          await read(p,'neutral').click();
          await p.waitForFunction(()=>document.querySelector('#db-audio')?.textContent.includes('正在播放：不带走位的固定旋律'));
          const n=await p.evaluate(()=>duetTrace.frames);
          await p.waitForFunction(n=>duetTrace.frames>n,n);
          assert.equal(await p.evaluate(()=>duetTrace.active),false,'neutral audition must not render authored path');
          await p.keyboard.press('Escape');
          assert.match(await read(p,'audio').textContent(),/已停止/);
          assert.equal(await p.evaluate(()=>duetTrace.active),candidate,'stop restores the authored view');
        }
        await plan(p,badArr);
        const t=8.15;assert.ok(model.heard(q,bad,'b',t).blocked);
        await scrub(p,t);await canvas.screenshot({path:out+'/occluded-'+width+'.png'});
        samples.push({n:'blocked',t,actual:['a','b'].map(k=>({k,point:model.at(q,bad,k,t),...model.heard(q,bad,k,t)}))});
        await p.locator('#db-marks [data-key="opening"]').click();
        await canvas.scrollIntoViewIfNeeded();
        const r=await canvas.boundingBox(),local=markPoint(Math.round(r.width),Math.round(r.height),'L2');
        await canvas[w<700?'tap':'click']({position:{x:local[0],y:local[1]}});
        assert.match(await p.locator('#db-marks [data-key="opening"]').textContent(),/L2/);
        assert.equal(await read(p,'result').getAttribute('data-passed'),null);
        assert.equal(await read(p,'result').getAttribute('data-compared'),null);
        assert.deepEqual(errors,[]);
        scores.push({width:w,height:h,canvas:[r.width,r.height],transferHintAbsent:true,touch:w<700,actualPlaced:'L2',slider,blankTrace:false,authoredTrace:candidate,auditedNeutral:w===320,samples});
      }finally{await p.close();}
    }
    console.log(JSON.stringify({scores},null,2));
  }finally{await b?.close();h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
