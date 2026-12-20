const {existsSync}=require('node:fs');
const {spawn}=require('node:child_process');
const {resolve,join}=require('node:path');
const A=require('node:assert/strict');

function loadPlaywright(){
 for(const mod of [process.env.PLAYWRIGHT_MODULE,'playwright','/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'].filter(Boolean)){
  try{return require(mod);}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
 }
 throw Error('Playwright not found; set NODE_PATH or PLAYWRIGHT_MODULE');
}

exports.open=async ({pcm=false}={})=>{
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'select Chromium or WebKit');
 const pwd=resolve(__dirname,'..'),cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(pwd,'../recovered-browsers');
 const exe=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 const fallback=existsSync(exe)?exe:undefined;
 if(existsSync(cache)&&!process.env.PLAYWRIGHT_BROWSERS_PATH)process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(20400+process.pid%700));
 A.ok(Number.isInteger(port)&&port>1024&&port<65536,'invalid fixture port');
 const origin='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:pwd,stdio:['ignore','pipe','inherit']});
 let browser,stdout='';
 const close=async()=>{try{await browser?.close();}finally{server.kill();}};
 try{
  server.stdout.on('data',chunk=>{stdout+=chunk;});
  for(let i=0;i<100&&!stdout.includes(origin);i++){
   if(server.exitCode!==null)throw Error('M345 local production server exited: '+server.exitCode);
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  A.ok(stdout.includes(origin),'M345 local production server is not ready');
  const route=pcm?'/src/bass-pedal-point-audio.js':'/bass-pedal-point.html';
  const res=await fetch(origin+route,{method:'HEAD'});
  A.equal(res.status,200,route+' must be served by the production entry point (room registration is required)');
  browser=await loadPlaywright()[engine].launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||fallback,
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  return {browser,engine,origin,close};
 }catch(e){await close();throw e;}
};
