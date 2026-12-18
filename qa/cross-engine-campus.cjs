// Optional compatibility smoke. WebKit here is Playwright/Linux, not Safari hardware.
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const root=resolve(__dirname,'..');
  const {FIELD_STUDIES}=await import(pathToFileURL(resolve(root,'src/field-studies.js')));
  const port=Number(process.env.QA_PORT||4365),origin='http://127.0.0.1:'+port;
  const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browsers=[];
  try{
    await once(host.stdout,'data');
    const engines=process.env.CAMPUS_ENGINES?.split(',')||['chromium','webkit'];
    const summary=[];
    for(const engine of engines){
      assert.ok(['chromium','webkit'].includes(engine));
      const b=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
      browsers.push(b);const p=await b.newPage({viewport:{width:390,height:850},reducedMotion:'reduce',hasTouch:true});
      const problems=[];
      p.on('pageerror',e=>problems.push({url:p.url(),message:e.message}));
      p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))problems.push({url:r.url(),status:r.status()});});
      await p.addInitScript(()=>{
        window.paintedCampusCanvas=false;
        for(const method of ['fill','fillRect','stroke','drawImage']){
          const old=CanvasRenderingContext2D.prototype[method];
          CanvasRenderingContext2D.prototype[method]=function(...args){
            if(this.canvas.isConnected)paintedCampusCanvas=true;
            return old.apply(this,args);
          };
        }
      });
      const rooms=[];
      for(const {file,id} of FIELD_STUDIES){
        const response=await p.goto(origin+'/'+file);assert.equal(response.status(),200,id);
        const c=p.locator('canvas').first();await c.waitFor({state:'attached'});
        await p.waitForFunction(()=>window.paintedCampusCanvas,undefined,{timeout:6000})
          .catch(e=>{throw new Error(engine+' '+id+' did not paint its Canvas',{cause:e});});
        for(const width of [320,390]){
          await p.setViewportSize({width,height:850});
          await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,engine+' '+id+' at '+width+'px');
        }
        rooms.push(id);
      }
      await p.goto(origin+'/learning-atlas.html');
      await p.locator('#atlas-search').fill('渐快');
      await p.locator('#atlas-search-results button[data-preview=tempo-trajectory]').focus();await p.keyboard.press('Enter');
      assert.equal(await p.locator('#atlas-enter').getAttribute('href'),'/tempo-trajectory.html');
      await p.goto(origin+'/vocal-stage.html');
      const audio=await p.evaluate(async()=>{
        const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
        const c=new Offline(1,6400,32000),o=c.createOscillator(),gain=c.createGain();
        o.frequency.value=440;gain.gain.value=.02;o.connect(gain).connect(c.destination);
        o.start(.05);o.stop(.15);
        const buffer=await c.startRendering(),pcm=buffer.getChannelData(0);
        const peak=(samples)=>samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
        return {before:peak(pcm.slice(0,1200)),during:peak(pcm.slice(1900,4400)),after:peak(pcm.slice(5100))};
      });
      assert.equal(audio.before,0);assert.ok(audio.during>.019&&audio.during<.021);assert.equal(audio.after,0);
      assert.deepEqual(problems,[]);
      summary.push({engine,version:b.version(),narrowViewportsCssPx:[320,390],registeredRoutes:rooms.length,keyboardSearch:true,actualOfflineAudioWindow:audio,errors:problems});
    }
    console.log(JSON.stringify({fixture:'Linux browser software smoke; no hardware or human result',summary}));
  }finally{for(const b of browsers)await b.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
