const path=require('node:path');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
function loadPlaywright(){
 for(const from of [process.env.PLAYWRIGHT_MODULE,'playwright','/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright','/opt/codex/cua_node/lib/node_modules/playwright'].filter(Boolean)){
  try{return require(from);}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
 }
 throw Error('No Playwright module found. Use PLAYWRIGHT_MODULE for an existing install.');
}
exports.launchAndServe=async function launchAndServe(){
 const engine=process.env.QA_BROWSER??'chromium',pw=loadPlaywright();
 assert.ok(pw[engine],`Unknown Playwright engine ${engine}`);
 const chromium=engine==='chromium';
 const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
 const repo=path.resolve(process.env.QA_REPO??path.resolve(__dirname,'..'));
 const port=Number(process.env.QA_PORT??(7400+process.pid%1000)),url=`http://127.0.0.1:${port}`;
 const server=spawn(process.execPath,['server.mjs'],{cwd:repo,env:{...process.env,PORT:String(port)},stdio:['ignore','ignore','inherit']});
 let browser;
 const close=async()=>{await browser?.close();server.kill();};
 try{
  let ok=false;
  for(let i=0;i<80;i++){
   const res=await fetch(url+'/picture-recut-alignment.html').catch(()=>null);
   if(res?.ok){ok=true;break;}
   if(server.exitCode!==null)break;
   await new Promise(r=>setTimeout(r,60));
  }
  assert.ok(ok,`M339 HTML unavailable from repo ${repo} on port ${port}`);
  browser=await pw[engine].launch({headless:true,executablePath,args:chromium?['--no-sandbox']:[]});
  const page=await browser.newPage({viewport:{width:1100,height:780}});
  return {engine,browser,page,url,close};
 }catch(e){await close();throw e;}
};
