import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {pairedEnvelope,frameDiagnostic,frameDecision,series}=require('../qa/warm-loop-metrics.cjs');
const {allow,parse,release,mergeReports,assemble}=require('../qa/warm-loop-quality.cjs');

const row=(pair,ms=40,opts={})=>({
 pair,order:pair%2?['base','candidate']:['candidate','base'],
 base:{status:'ok',metrics:{startMs:45,commitMs:38}},
 candidate:{status:opts.fail?'failed':'ok',metrics:{startMs:ms,commitMs:opts.commit??47}},
});

test('at least 20 independent paired contexts, never count warm repeats or use missing numbers as zero',()=>{
 const low=Array.from({length:19},(_,i)=>row(i+1,60));
 const p=pairedEnvelope(low,['startMs']);
 assert.equal(p.metrics.startMs.pairedEligible,19);
 assert.equal(p.metrics.startMs.candidate.p95Ms,null);
 assert.equal(p.metrics.startMs.candidateWithinBudget,null);
 assert.equal(p.metrics.startMs.regressionWarning,null);
 assert.throws(()=>pairedEnvelope([...low,row(1,55)],['startMs']),/non-independent/);
 const enough=pairedEnvelope([...low,row(20,100)],['startMs']);
 assert.equal(enough.metrics.startMs.candidate.p95Ms,60);
 assert.equal(enough.metrics.startMs.candidate.p50Ms,60);
 assert.equal(enough.metrics.startMs.candidate.maxMs,100);
 assert.equal(enough.metrics.startMs.candidateWithinBudget,true);
 assert.equal(enough.metrics.startMs.regressionWarning,false,'exactly +15ms is not greater');
 const failed=pairedEnvelope([...low,row(20,100,{fail:true})],['startMs']);
 assert.equal(failed.failedFunctionalPairs,1);
 assert.equal(failed.metrics.startMs.pairedEligible,19);
 assert.equal(failed.metrics.startMs.pairedMissing,1);
 assert.equal(failed.metrics.startMs.candidate.p95Ms,null);
 assert.equal(series([null,Infinity,NaN,undefined,-1]).eligible,0);
});

test('exact values show both absolute/relative warnings, with independent missing Hall end-to-visible',()=>{
 const pairs=Array.from({length:24},(_,i)=>row(i+1,260,{commit:85}));
 const g=pairedEnvelope(pairs,['startMs','resultMs','commitMs']);
 assert.deepEqual(g.regressions,{startMs:'budget-and-relative-regression',commitMs:'budget-and-relative-regression'});
 assert.equal(g.metrics.startMs.pairedMedianDeltaMs,215);
 assert.equal(g.metrics.resultMs.candidate.p95Ms,null);
 assert.equal(g.metrics.resultMs.pairedMissing,24);
});

const ticks=Array.from({length:88},(_,i)=>10+i*16.5);
const frames=(changes={})=>frameDiagnostic({callbacksMs:ticks,drawTimesMs:ticks,durationMs:1600,observedMs:1600,
 drawCount:ticks.length,firstDraw:10,lastDraw:ticks.at(-1),changed:true,...changes});

test('render comparisons depend on continuous actual backing draws on same-op matched control',()=>{
 const clean=frames();assert.equal(clean.status,'measured');
 const one=frames({drawTimesMs:[35],drawCount:1,firstDraw:35,lastDraw:35});
 assert.equal(one.status,'measured','scheduler health alone cannot prove drawing');
 assert.equal(one.drawCadence.status,'sparse');
 assert.equal(frameDecision(one,clean).budgetPass,null);
 assert.equal(frameDecision(clean,one).budgetPass,null);
 assert.equal(frameDecision(clean,frames({changed:false})).budgetPass,null,'bad control no pass');
 assert.equal(frameDecision(frames({changed:false}),clean).budgetPass,false);
 assert.equal(frameDecision(clean,clean).budgetPass,true);
 const slow=Array.from({length:40},(_,i)=>2+i*40);
 assert.deepEqual(frameDecision(frames({drawTimesMs:slow}),clean),{comparable:true,reason:null,budgetPass:false});
 assert.equal(frameDecision(frames({issue:'stage-size-changed'}),clean).budgetPass,null);
 const headless=frames({callbacksMs:[0,16,16,32],drawTimesMs:[]});
 assert.equal(headless.gapP95Ms,null);assert.equal(headless.drawCadence.gapP95Ms,null);
});

function receipt(startIndex,samples,changed={}){
 const pairs=Array.from({length:samples},(_,i)=>row(startIndex+i,60));
 return {schema:1,method:'loopback-warm-software',physicalDeviceVerified:false,hardwareLatencyMeasured:false,
  learnerDataCaptured:false,pcmCaptured:false,fixtureSha256:'fixture',engine:{name:'chromium',version:'x'},
  roles:{base:{source:{tree:'a'},artifact:{sha256:'x'}},candidate:{source:{tree:'a'},artifact:{sha256:'x'}}},
  comparisonMode:'A/A-same-exact-build',auxiliaryControl:{sha256:'control'},frameCoverage:{minimumCoverage:.8},
  audioMeasure:'no-device',config:{room:'phase',track:'envelope',dpr:1,samples,startIndex,viewport:{width:320,height:568}},
  pairs,summary:assemble(pairs,{room:'phase',track:'envelope'}),...changed};
}

test('resume part reports retain exact parity, reject overlaps and wrong artifacts; combine only complete eligible samples',()=>{
 const a=receipt(1,12),b=receipt(13,12),aggregate=mergeReports([b,a]);
 assert.deepEqual(aggregate.pairIndices,Array.from({length:24},(_,i)=>i+1));
 assert.equal(aggregate.completeDeclaredPairRange,true);
 assert.equal(aggregate.summary.metrics.startMs.pairedEligible,24);
 assert.equal(aggregate.summary.metrics.startMs.candidate.p95Ms,60);
 assert.equal(a.summary.metrics.startMs.candidate.p95Ms,null);
 assert.throws(()=>mergeReports([a,receipt(12,12)]),/overlapping/);
 assert.throws(()=>mergeReports([a,receipt(13,12,{fixtureSha256:'other'})]),/provenance/);
 assert.throws(()=>mergeReports([a,receipt(13,12,{roles:{base:{},candidate:{}}})]),/provenance/);
 assert.throws(()=>mergeReports([{...a,pairs:a.pairs.map(p=>({...p,order:['base','candidate']}))}]),/arm order/);
 const disjoint=mergeReports([a,receipt(16,12)]);
 assert.equal(disjoint.completeDeclaredPairRange,false);
 assert.equal(disjoint.pairIndices.length,24);
});

test('CLI declares exact two independent pins, small smoke cannot imply p95, no reduced-motion render gate',()=>{
 const base=['--base-dist','a','--base-tree','a'.repeat(40),'--candidate-dist','b','--candidate-tree','b'.repeat(40)];
 const opts=parse([...base,'--samples','2','--start-index','13','--room','phase','--input','touch','--viewport','390x700']);
 assert.equal(opts.startIndex,13);assert.equal(opts.samples,2);assert.equal(opts.viewport.width,390);assert.equal(opts.input,'touch');
 assert.ok(opts.candidate.dist.endsWith('/b'));
 assert.throws(()=>parse(['--samples','3']),/dist/);
 assert.throws(()=>parse([...base,'--samples','3','--start-index','60']),/indices/);
 assert.throws(()=>parse([...base,'--track','render','--motion','reduce']),/mode/);
 assert.throws(()=>parse([...base,'--viewport','1x1']),/viewport/);
});

test('allowlisted build bytes must match pinned tree; staged tree is honored and even same bytes behind symlink reject',async()=>{
 const root=await mkdtemp(join(tmpdir(),'mg-warm-test-')),repo=join(root,'repo'),dist=join(root,'dist');
 try{
  await mkdir(repo);await mkdir(dist);
  const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  git('init','--quiet');
  for(const file of allow.phase){
   const val='public '+file;
   const a=resolve(repo,file),b=resolve(dist,file);
   await mkdir(resolve(a,'..'),{recursive:true});
   await mkdir(resolve(b,'..'),{recursive:true});
   await writeFile(a,val);await writeFile(b,val);
  }
  git('add','--all');const tree=git('write-tree');
  const first=await release({repo,dist,tree},'phase');
  assert.equal(first.files.size,allow.phase.length);assert.equal(first.source.tree,tree);
  assert.equal(first.artifact.sha256.length,64);
  await writeFile(join(repo,allow.phase[0]),'dirty worktree ignored');
  assert.equal((await release({repo,dist,tree},'phase')).artifact.sha256,first.artifact.sha256);
  await writeFile(join(dist,allow.phase[0]),'mutated public file');
  await assert.rejects(release({repo,dist,tree},'phase'),/artifact mismatch/);
  await rm(join(dist,allow.phase[0]));await symlink(join(repo,allow.phase[0]),join(dist,allow.phase[0]));
  await assert.rejects(release({repo,dist,tree},'phase'),/bad public artifact member/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('Phase endpoint can be correct while only progressive motion fails; no broad failed-result shortcut',()=>{
 const {phaseReviewRowsMatch}=require('../qa/warm-loop-page.cjs');
 const green=['提前方向：符合','连续的等量移动：符合','最终相位：符合','着陆后回到原速度：符合','两轨时序可完整呈现：符合'];
 const jump=[green[0],'连续的等量移动：需调整',...green.slice(2)];
 assert.equal(phaseReviewRowsMatch(jump,false),true);
 assert.equal(phaseReviewRowsMatch(green,true),true);
 assert.equal(phaseReviewRowsMatch([...jump].reverse(),false),true);
 assert.equal(phaseReviewRowsMatch(green,false),false);
 assert.equal(phaseReviewRowsMatch(jump,true),false);
 assert.equal(phaseReviewRowsMatch(jump.map((x,i)=>i===2?'最终相位：需调整':x),false),false);
 assert.equal(phaseReviewRowsMatch(jump.map((x,i)=>i===0?'提前方向：需调整':x),false),false);
 assert.equal(phaseReviewRowsMatch(jump.map((x,i)=>i===4?jump[2]:x),false),false);
 assert.equal(phaseReviewRowsMatch(jump.slice(0,3),false),false);
 assert.equal(phaseReviewRowsMatch([...jump,'其他：需调整'],false),false);
 assert.equal(phaseReviewRowsMatch(new Array(5),false),false);
 assert.equal(phaseReviewRowsMatch(jump,'false'),false);
});
