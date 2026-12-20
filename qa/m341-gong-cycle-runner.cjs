const {existsSync}=require('node:fs');
const {spawn}=require('node:child_process');
const path=require('node:path');
const assert=require('node:assert/strict');
function playwright(){
 const defaultBundles=path.resolve(__dirname,'../../recovered-browsers');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(defaultBundles))process.env.PLAYWRIGHT_BROWSERS_PATH=defaultBundles;
 for(const x of [process.env.PLAYWRIGHT_MODULE,'playwright','/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'].filter(Boolean)){
  try{return require(x);}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
 }
 throw Error('Playwright module unavailable');
}
exports.open=async ({pcm=false}={})=>{
 const engine=process.env.QA_BROWSER??'chromium',pw=playwright();
 assert.ok(['chromium','webkit'].includes(engine),`Expected Chromium or WebKit, got ${engine}`);
 const route=pcm?'/src/javanese-gong-cycle-audio.js':'/javanese-gong-cycle.html';
 const port=Number(process.env.QA_PORT??(7400+process.pid%1000)),url=`http://127.0.0.1:${port}`;
 const server=spawn(process.execPath,['server.mjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:['ignore','ignore','inherit']});
 let browser;
 const close=async()=>{try{await browser?.close();}finally{server.kill();}};
 try{
  let ok=false;
  for(let i=0;i<100;i++){
   const res=await fetch(url+route).catch(()=>null);
   if(res?.ok){ok=true;break;}
   if(server.exitCode!==null)break;
   await new Promise(resolve=>setTimeout(resolve,60));
  }
  assert.ok(ok,`M341 ${route} missing or unavailable at ${url}`);
  const bundledWPE=path.join(process.env.PLAYWRIGHT_BROWSERS_PATH??'', 'webkit-2336','pw_run.sh');
  const executablePath=process.env.BROWSER_EXECUTABLE||(engine==='webkit'&&existsSync(bundledWPE)?bundledWPE:undefined);
  browser=await pw[engine].launch({headless:true,executablePath,args:engine==='chromium'?['--no-sandbox']:[]});
  return {browser,engine,url,close};
 }catch(e){await close();throw e;}
};
