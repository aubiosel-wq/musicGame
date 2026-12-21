'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const port=Number(process.env.QA_PORT||7490),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium',old=process.env.QA_STYLE_BASELINE==='1';
const rooms=[['ata','appoggiatura-time-atelier','study','score'],['esc','english-source-counterclaim','case','source']];
const css=(p,selector,keys)=>p.locator(selector).evaluate((e,keys)=>keys.map(k=>getComputedStyle(e)[k]),keys);
const border=['borderTopStyle','borderTopWidth'],ring=['outlineStyle','outlineWidth','outlineOffset'];
const box=(p,s)=>p.locator(s).evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];});
async function focused(p,id){A.equal(await p.evaluate(()=>document.activeElement.id),id);}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const checks=[];
  for(const [id,file,control,panel] of rooms)for(const mode of (old?['normal']:['normal','forced','denied'])){
   const p=await b.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',...(mode==='forced'?{forcedColors:'active'}:{})});
   if(mode==='denied')await p.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
   const native=mode!=='normal',base='#'+id+'-',skip='.'+id+'-skip',draft=p.locator(base+'draft');
   await p.goto(host+'/'+file+'.html');
   await p.waitForFunction(x=>document.querySelector(x)?.dataset.ready==='true',base+'stage-shell');
   A.equal(await p.locator(base+'stage-shell').getAttribute('data-renderer'),native?'native':'canvas');
   A.equal(await p.locator(base+'canvas').isHidden(),native);
   A.equal(await p.locator(base+'fallback').isVisible(),native);
   const skipStyle=await css(p,skip,['position']);
   const consoleCss=await css(p,'.'+id+'-console',[...border,'paddingTop']);
   const panelCss=await css(p,base+panel+'-panel',border);
   const buttonCss=await css(p,'button[data-'+id+'-'+control+'=transfer]',border);
   const canvasCss=await css(p,base+'canvas',border);
   if(old){
    A.notDeepEqual(skipStyle,['absolute']);A.notDeepEqual(canvasCss,['solid','1px']);
    A.equal(parseFloat(consoleCss[2]),0);
    checks.push([file,{skipStyle,consoleCss,panelCss,buttonCss,canvasCss}]);
    await p.close();continue;
   }
   A.deepEqual(skipStyle,['absolute']);A.deepEqual(consoleCss.slice(0,2),['solid','1px']);
   // Native text autosizing may resolve rem differently per engine. This checks
   // that the console rule is active, versus exactly zero in the historical tree.
   A.ok(parseFloat(consoleCss[2])>0,JSON.stringify({file,mode,consoleCss}));
   for(const [name,v] of [['panel',panelCss],['button',buttonCss],['canvas',canvasCss]])A.deepEqual(v,['solid','1px'],[file,mode,name].join(' '));
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
   const [left,top,right,bottom]=await box(p,base+'stage-entry');
   A.ok(left>=0&&right<=320&&top>=0&&bottom<=568,JSON.stringify({file,mode,left,top,right,bottom}));
   const initial=await draft.innerText();
   A.ok((await box(p,skip))[3]<0,'skip link stays out of the normal first fold');
   await p.keyboard.press('Tab');
   A.ok(await p.locator(skip+':focus').count(),'skip is first true keyboard focus');
   A.deepEqual(await css(p,skip,ring),['solid','2px','3px']);
   const s=await box(p,skip);A.ok(s[0]>=0&&s[1]>=0&&s[2]<=320&&s[3]<=568);
   await p.keyboard.press('Enter');
   await p.waitForFunction(x=>location.hash==='#'+x,xname(base,'arrival'));
   await focused(p,xname(base,'arrival'));
   A.deepEqual(await css(p,base+'arrival',ring),['solid','2px','3px']);
   A.equal(await draft.innerText(),initial,'anchor navigation must not author evidence');
   checks.push([file,mode]);await p.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),historicalBroken:old,checks}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
function xname(base,tail){return base.slice(1)+tail;}
