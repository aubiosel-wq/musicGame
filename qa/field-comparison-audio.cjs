'use strict';

// Independent fixture constants: control variables, onset offsets and PCM do
// not derive from the implementation's model data or score.
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const origin = 'http://field-comparison-pcm.test';
const modelPath = '/src/field-comparison-model.js';
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
const fixtures = [
  {name:'guide', prefix:'g', target:'room', duration:1100, midi:[60,64,62,67],
    onsets:[[90,310,520,830],[90,310,560,830],[90,350,520,870],[90,350,560,870]],
    pairs:[['a','b'],['c','d']], wrongPairs:[['a','c'],['b','d']], probe:2, delta:40},
  {name:'transfer', prefix:'t', target:'performer', duration:1200, midi:[65,67,69,72],
    onsets:[[80,350,600,880],[80,350,640,880],[80,405,600,840],[80,405,640,840]],
    pairs:[['a','c'],['b','d']], wrongPairs:[['a','b'],['c','d']], probe:1, delta:55},
];

(async () => {
  const browser = await playwright[engine].launch({
    executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine === 'chromium' ? {args:['--disable-dev-shm-usage']} : {}),
  });
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    const errors = [];
    await context.route('**/*', async route => {
      const req=route.request(), url=new URL(req.url());
      if(req.method() !== 'GET' || url.origin !== origin || url.search
        || (url.pathname !== '/' && url.pathname !== modelPath)) {
        errors.push('unexpected request '+req.method()+' '+url.href);
        return route.abort();
      }
      if(url.pathname === '/') return route.fulfill({
        status:200, contentType:'text/html', body:'<!doctype html><title>Field recording PCM witness</title>',
      });
      return route.fulfill({status:200, contentType:'text/javascript',
        body:await readFile(resolve(root, '.'+modelPath))});
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    assert.equal((await page.goto(origin)).status(), 200);
    const results = await page.evaluate(async ({fixtures, modelPath}) => {
      const M = await import(modelPath);
      const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      const rate = 48000, ms = 48, lead = 671, tail = 1391;
      const noteLengths = [115,130,145,165].map(x=>x*ms), gains = [.18,.16,.18,.15];
      const need = (b, label) => {if(!b) throw Error(label);};
      const same = (a,b,label) => need(JSON.stringify(a)===JSON.stringify(b), label + ': ' + JSON.stringify(a));
      const output = [];
      for(const row of fixtures) {
        const label = row.name, c = M.FIELD_COMPARISON_CASES[row.name];
        const ids = 'abcd'.split('').map(x=>row.prefix+'-'+x);
        same([c.id,c.target,c.durationMs,c.records.map(r=>r.id)], [label,row.target,row.duration,ids], label+' case shape');
        const rs=c.records, room=rs.map(r=>r.room), performer=rs.map(r=>r.performer);
        for (const field of ['phrase','session','recorder']) {
          need(typeof c[field] === 'string' && c[field].trim().length>0,label+' missing fixed '+field);
          need(rs.every(r=>r[field]===c[field]),label+' hidden confound: '+field);
        }
        need(room[0]===room[2]&&room[1]===room[3]&&room[0]!==room[1],label+' room not crossed');
        need(performer[0]===performer[1]&&performer[2]===performer[3]&&performer[0]!==performer[2],label+' performer not crossed');
        const withIds = pairs=>pairs.map(pair=>pair.map(s=>row.prefix+'-'+s));
        const score = (pairs,claim) => {
          const g=M.gradeFieldComparison(c.id,{pairs:withIds(pairs),claim});
          return [g.comparison,g.claim,g.passed];
        };
        same(score(row.pairs,'local'),[true,true,true],label+' expected matched comparison');
        same(score(row.pairs.slice().reverse().map(pair=>pair.slice().reverse()),'local'),[true,true,true],label+' presentation order leaked');
        same(score(row.pairs,'causal'),[true,false,false],label+' pair credit conflated with overclaim');
        same(score(row.pairs,'generalized'),[true,false,false],label+' generalized claim allowed');
        same(score(row.wrongPairs,'local'),[false,true,false],label+' opposite control accepted');
        same(score([['a','d'],['b','c']],'local'),[false,true,false],label+' diagonals away from either matched design accepted');
        same(score([row.pairs[0],row.pairs[0]],'local'),[false,true,false],label+' reused accession accepted');
        const frames = row.duration*ms, audio = [];
        let max = 0, peak = 0, innerSilent = 0;
        for(const [recordNumber,id] of ids.entries()) {
          const recordLabel = label+'/'+id;
          const ctx = new Offline(1,lead+frames+tail,rate);
          const b = M.renderFieldRecord(ctx,c.id,id);
          const source = ctx.createBufferSource();
          source.buffer=b; source.connect(ctx.destination); source.start(lead/rate);
          same([b.length,b.sampleRate,b.numberOfChannels],[frames,rate,1],recordLabel+' wrong buffer');
          const result=await ctx.startRendering();
          same([result.length,result.sampleRate,result.numberOfChannels],[lead+frames+tail,rate,1],recordLabel+' wrong timeline');
          const pcm=result.getChannelData(0), body=pcm.subarray(lead,lead+frames);
          need(pcm.subarray(0,lead).every(x=>x===0)&&pcm.subarray(lead+frames).every(x=>x===0),recordLabel+' audio polluted scheduling guard');
          const starts=row.onsets[recordNumber].map(x=>x*ms);
          same(rs[recordNumber].events.map(e=>[e.onsetMs,e.durationMs,e.midi,e.gain]),
            starts.map((start,j)=>[start/ms,noteLengths[j]/ms,row.midi[j],gains[j]]),recordLabel+' wrong source metadata');
          let j=0;
          for(let frame=0;frame<frames;frame++) {
            while(j<starts.length && frame>=starts[j]+noteLengths[j])j++;
            if(j===starts.length||frame<starts[j]) {
              need(body[frame]===0,recordLabel+' active sample during fixed silence at '+frame);
              innerSilent++; continue;
            }
            const i=frame-starts[j], hz=440*Math.pow(2,(row.midi[j]-69)/12);
            const e=Math.min(1,i/384,(noteLengths[j]-1-i)/864);
            const want=gains[j]*e*Math.sin(2*Math.PI*hz*i/rate);
            const error=Math.abs(want-body[frame]);
            need(Number.isFinite(error)&&error<=4e-8,recordLabel+' wrong PCM at '+frame+': '+error);
            max=Math.max(max,error); peak=Math.max(peak,Math.abs(body[frame]));
          }
          audio.push(body);
        }
        for(const [left,right] of row.pairs) {
          const a='abcd'.indexOf(left), b='abcd'.indexOf(right), j=row.probe;
          const x=row.onsets[a][j]*ms,y=row.onsets[b][j]*ms, dur=noteLengths[j];
          need(y-x===row.delta*ms,label+' expected repeated onset offset absent');
          need(audio[b].subarray(x,y).every(z=>z===0),label+' other record rings before delayed onset');
          need(audio[a].subarray(x,x+dur).every((z,i)=>z===audio[b][y+i]),
            label+' shifted event also changed pitch, length, envelope, or gain');
        }
        need(peak>.17&&peak<=.180001,label+' expected bounded audible evidence');
        output.push({case:c.id,records:ids.length,frames:ids.length*frames,exactSilentGuards:ids.length*(lead+tail),
          internalSilentFrames:innerSilent,recordOnsetsMs:row.onsets,matchedOnsetDeltaMs:row.delta,
          falseComparisonsRejected:true,overclaimIndependentlyRejected:true,peak,maxSampleError:max});
      }
      return output;
    },{fixtures,modelPath});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
