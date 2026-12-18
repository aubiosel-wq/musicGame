const assert=require('node:assert/strict'),path=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events');
const {readFile,mkdir}=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(process.env.QA_SOURCE_ROOT||path.resolve(__dirname,'..')),port=Number(process.env.QA_PORT||4799),base='http://127.0.0.1:'+port;
const html='picture-conducting-stage.html',baseline=process.env.QA_EXPECT_UNPATCHED==='1';
const output=process.env.QA_CAPTURE_DIR&&path.resolve(process.env.QA_CAPTURE_DIR);
const site=createServer(async(req,res)=>{
 const f=new URL(req.url,base).pathname.slice(1);
 if(!['styles.css','assets/overtone.svg',html].includes(f)&&!f.startsWith('src/picture-conducting-stage'))return void res.writeHead(404).end();
 const full=path.resolve(root,f);if(!full.startsWith(root+'/'))return void res.writeHead(404).end();
 try{const b=await readFile(full);res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'}[path.extname(f)]);res.end(b);}
 catch{res.writeHead(404).end();}
});
const $=(p,k)=>p.locator('#pc-'+k);
const go=(p,k)=>$(p,k).press('Enter');
const old=[[5,132],[5,120],[4,100]],right=[[3,80],[5,120],[4,100]];
async function localOnly(p){
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
}
async function takeShot(p,label){
 if(!output)return;
 await mkdir(output,{recursive:true});
 await p.screenshot({path:path.join(output,label+'.png'),fullPage:true});
}
async function fill(p,data){
 const fields=$(p,'map-rows').locator('fieldset');
 for(let i=0;i<data.length;i++){
  await fields.nth(i).locator('select').nth(0).selectOption(String(data[i][0]));
  await fields.nth(i).locator('select').nth(1).selectOption(String(data[i][1]));
 }
}
const listen=()=>{
 const O=OscillatorNode.prototype,start=O.start,stop=O.stop,ref=new WeakMap();
 window.audit={nodes:[],ctx:null};
 O.start=function(at){const p={hz:this.frequency.value,at};window.audit.ctx=this.context;ref.set(this,p);audit.nodes.push(p);return start.apply(this,arguments);};
 O.stop=function(off){const p=ref.get(this);if(p&&p.off===undefined&&Number.isFinite(off))p.off=off;return stop.apply(this,arguments);};
};
async function want(p,t){
 await p.waitForFunction(t=>audit.ctx.currentTime>=audit.nodes[0].at-.5+t,t,{timeout:10000});
}
async function live(p,eligible){
 await p.evaluate(()=>audit.nodes.length=0);await go(p,'live');
 await p.waitForFunction(()=>document.body.dataset.live==='true'&&audit.nodes.length>=12);
 if(!eligible)assert.match(await $(p,'status').innerText(),/练习试听/);
 for(const [t,key] of [[1.28,'2'],[4.20,'3'],[5.21,'1']]){
  await want(p,t);await p.keyboard.press(key);
 }
 await p.waitForFunction(()=>document.body.dataset.mode==='idle',null,{timeout:11000});
 const status=$(p,'live-result');
 assert.equal(await status.getAttribute('data-passed'),String(eligible),await status.innerText());
 assert.equal(await status.getAttribute('data-count'),eligible?'3':'0');
 if(!eligible)assert.match(await status.innerText(),/有 3 次提示发声，不计/);
 const out=await p.evaluate(()=>audit.nodes);
 assert.equal(out.filter(o=>o.hz!==715&&o.hz!==1190).length,9);
}
(async()=>{
 site.listen(port,'127.0.0.1');await once(site,'listening');let b;
 try{
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-sync']});
  const p=await b.newPage({viewport:{width:320,height:750},reducedMotion:'reduce'});await localOnly(p);await p.addInitScript(listen);await p.goto(base+'/'+html);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await go(p,'transfer');await fill(p,old);await go(p,'check');
  const map=$(p,'map-result');assert.equal(await map.getAttribute('data-passed'),'false');assert.match(await map.innerText(),/需修正.*23 \/ 23 \/ 23/);
  await $(p,'paper').locator('summary').press('Enter');
  const fields=$(p,'paper-fields').locator('select');
  for(const [i,beat] of [10,2,8].entries())await fields.nth(i).selectOption(String(beat));
  await go(p,'paper-check');
  assert.equal(await $(p,'paper-result').getAttribute('data-passed'),String(baseline),await $(p,'paper-result').innerText());
  await $(p,'paper').locator('summary').press('Enter');
  await live(p,baseline);await takeShot(p,'meter-mismatch-practice');
  // The exact same draft may still be auditioned as a non-scored click preview.
  await p.evaluate(()=>audit.nodes.length=0);await go(p,'click');await p.waitForFunction(()=>audit.nodes.length===14);
  await go(p,'stop');assert.equal(await p.locator('body').getAttribute('data-mode'),'idle');
  await fill(p,right);await go(p,'check');assert.equal(await map.getAttribute('data-passed'),'true');
  await live(p,true);await takeShot(p,'correct-meter-live-credit');
  await $(p,'paper').locator('summary').press('Enter');
  for(const [i,beat] of [8,1,6].entries())await fields.nth(i).selectOption(String(beat));
  await go(p,'paper-check');assert.equal(await $(p,'paper-result').getAttribute('data-passed'),'true');
  await fields.nth(0).selectOption('6');
  if(!baseline)assert.equal(await $(p,'paper-result').getAttribute('data-passed'),null);
  const native=await b.newPage({viewport:{width:320,height:750},reducedMotion:'reduce'});
  await localOnly(native);await native.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await native.goto(base+'/'+html);assert.ok(await $(native,'fallback').isVisible());
  await native.keyboard.press('Tab');await native.keyboard.press('Enter');
  assert.equal(await native.evaluate(()=>document.activeElement.id),'pc-map');
  await go(native,'transfer');await fill(native,old);await $(native,'paper').locator('summary').press('Enter');
  const menu=$(native,'paper-fields').locator('select');
  for(const [i,beat] of [10,2,8].entries())await menu.nth(i).selectOption(String(beat));
  await go(native,'paper-check');assert.equal(await $(native,'paper-result').getAttribute('data-passed'),String(baseline));
  await fill(native,right);
  for(const [i,beat] of [8,1,6].entries())await menu.nth(i).selectOption(String(beat));
  await go(native,'paper-check');assert.equal(await $(native,'paper-result').getAttribute('data-passed'),'true');
  assert.equal(await $(native,'live-result').getAttribute('data-count'),null);
  await takeShot(native,'correct-meter-native-paper');await native.close();console.log(JSON.stringify({wrongButWithinCutTimingMap:old,wrongPaperPassed:baseline,wrongLivePassed:baseline,wrongPracticeAudible:true,clickPracticeRetained:true,exactLive:true,exactPaper:true,noCanvasNoAudioKeyboard:true}));
 }finally{await b?.close();site.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
