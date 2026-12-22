import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import timing from '../qa/first-player-timing-receipt.cjs';
import outcomes from '../qa/browser-suite-results.cjs';
import shard from '../qa/review-shard-state.cjs';
import receipts from '../qa/review-browser-receipt.cjs';

const {fixture,continuousFixture,isTimingFixture,marker,diagnostic,hasTimingMarker} = timing;
const fields = {engine:'chromium',reason:'native-input-budget',kind:'guide',type:'late-together',
  slot:9,driverLeadMs:5.125,errorMs:-22.0001};
const testimony = (overrides={}) => diagnostic + JSON.stringify({...fields,...overrides}) + '\n' + marker + '\n';
const valid = 'real child output\n' + testimony();
const fake = 'ordinary product assertion\n';
const plan = {head:'a'.repeat(40),tree:'b'.repeat(40),build:'c'.repeat(64),engine:'chromium',
  engineVersion:'151.0.7922.34',scope:'selected',fixtures:[fixture]};
const sha = b => createHash('sha256').update(b).digest('hex');
function workspace(t){
  const parent = fs.mkdtempSync(path.join(tmpdir(),'first-player-receipt-'));
  t.after(() => fs.rmSync(parent,{recursive:true,force:true}));
  return path.join(parent,'receipt');
}

test('only the exact old and continuous first-player fixture names reserve timing exit 2', () => {
  assert.equal(fixture,'first-player-rhythm-route.cjs');
  assert.equal(continuousFixture,'first-player-three-room.cjs');
  for (const known of [fixture,continuousFixture]) assert.equal(isTimingFixture(known),true);
  for (const unknown of ['other-fixture.cjs','first-player-three-room-copy.cjs',
    './'+continuousFixture,'qa/'+fixture,continuousFixture.toUpperCase(),null,undefined])
    assert.equal(isTimingFixture(unknown),false);
});

test('literal final timing marker requires a valid native witness on the matching engine', () => {
  assert.equal(hasTimingMarker(Buffer.from(valid),'chromium'),true);
  assert.equal(hasTimingMarker(valid,'webkit'),false);
  assert.equal(hasTimingMarker(testimony({errorMs:null}),'chromium'),true);
  assert.equal(hasTimingMarker(testimony({reason:'neutral-key-unavailable',slot:4,driverLeadMs:null,errorMs:null}),'chromium'),true);
  assert.equal(hasTimingMarker(testimony({reason:'neutral-clock-unavailable',slot:0,driverLeadMs:null,errorMs:null}),'chromium'),true);
  assert.equal(hasTimingMarker(testimony({reason:'target-clock-unavailable',errorMs:null}),'chromium'),true);
  for (const raw of [fake,marker+'\n',valid.slice(0,-1),valid+'\n',valid+'more\n',valid+marker+'\n',
    marker+'\n'+valid,valid.replace( marker, 'prefix '+marker),valid.replace(diagnostic,'other: '),
    valid.replace('"slot":9','"slot":10,"slot":9'),testimony({slot:10}),testimony({driverLeadMs:50.1}),
    testimony({errorMs:-22}),testimony({kind:'blind'}),testimony({extra:'unexpected'}),
    testimony({reason:'neutral-key-unavailable',slot:5,driverLeadMs:null,errorMs:null})])
    assert.equal(hasTimingMarker(raw,'chromium'),false,JSON.stringify(raw));
});

test('actual code 2 and named route are both necessary; another exit, signal, or fake marker cannot downgrade', () => {
  const result = {status:2,raw:valid,engine:'chromium'};
  for (const name of [fixture,continuousFixture]) {
    assert.deepEqual(outcomes.classifyFixture(result,name),{outcome:'incomplete',detail:2});
    assert.deepEqual(outcomes.classifyFixture({...result,status:1},name),{outcome:'failed',detail:1});
    assert.deepEqual(outcomes.classifyFixture({...result,raw:fake},name),{outcome:'failed',detail:2});
    assert.deepEqual(outcomes.classifyFixture({...result,signal:'SIGTERM'},name),{outcome:'signal',detail:'SIGTERM'});
    assert.deepEqual(outcomes.classifyFixture({...result,error:{code:'ETIMEDOUT'}},name),{outcome:'timeout',detail:'ETIMEDOUT'});
  }
  assert.deepEqual(outcomes.classifyFixture(result,'other-fixture.cjs'),{outcome:'failed',detail:2});
});

test('strict settlement stores numeric child exit and raw digest, not a pass or first red', t => {
  const directory = workspace(t);
  const run = shard.openRun(directory,plan);
  const {index,logPath} = run.begin();
  fs.writeFileSync(logPath,valid);
  const row = run.finish({index,status:'failed',exitCode:2});
  assert.deepEqual({status:row.status,exitCode:row.exitCode,detail:row.detail,sha:row.log.sha256},
    {status:'incomplete',exitCode:2,detail:marker,sha:sha(valid)});
  assert.deepEqual(run.state.notRun,[]);
  assert.equal(run.state.status,'not-tested');
  assert.equal(run.state.firstRed,null);
  run.close();
  const pinned = shard.readRun(directory,row.manifestHash);
  assert.deepEqual(pinned.results,[row]);
  assert.equal(fs.readFileSync(logPath,'utf8'),valid);
  const candidate = shard.openRun(directory,plan);
  assert.equal(candidate.begin(),null,'no re-run of the old receipt');
  candidate.close();
});

test('strict receipt applies the same validated timing witness to the continuous fixture', t => {
  const directory = workspace(t), run = shard.openRun(directory,{...plan,fixtures:[continuousFixture]});
  const {index,logPath} = run.begin();
  fs.writeFileSync(logPath,valid);
  const row = run.finish({index,status:'failed',exitCode:2});
  assert.deepEqual({fixture:row.fixture,status:row.status,exitCode:row.exitCode,detail:row.detail},
    {fixture:continuousFixture,status:'incomplete',exitCode:2,detail:marker});
  assert.equal(run.state.firstRed,null);
  run.close();
  assert.deepEqual(shard.readRun(directory,row.manifestHash).results,[row]);
});

test('strict offline reader demands raw timing evidence even if a fake archive recomputes its log hash', t => {
  const directory = workspace(t);
  const run = shard.openRun(directory,plan);
  const {index,logPath} = run.begin();
  fs.writeFileSync(logPath,fake);
  assert.throws(() => run.finish({index,status:'incomplete',exitCode:2,detail:marker}),/no valid timing evidence/);
  const real = run.finish({index,status:'failed',exitCode:2});
  assert.equal(real.status,'failed');run.close();
  // Rehash the false log deliberately; only the validated witness can refine it.
  const receiptPath = path.join(directory,'000000.result.json');
  const stored = JSON.parse(fs.readFileSync(receiptPath,'utf8'));
  stored.status='incomplete'; stored.detail=marker;
  fs.writeFileSync(receiptPath,JSON.stringify(stored)+'\n');
  assert.throws(() => shard.readRun(directory,real.manifestHash),/no valid timing evidence/);
});

test('a valid-looking marker under a different fixture is retained as an ordinary strict failure', t => {
  const run = shard.openRun(workspace(t),{...plan,fixtures:['other.cjs']});
  const {index,logPath} = run.begin();
  fs.writeFileSync(logPath,valid);
  const row = run.finish({index,status:'failed',exitCode:2});
  assert.equal(row.status,'failed');
  assert.equal(run.state.firstRed.exitCode,2);
  run.close();
});

function runAllCapture(raw,claimedName=fixture,declaredDetail=2){
  const checks = [{name:'smoke-field-studies.cjs',outcome:'passed'},
    {name:'hall.cjs',outcome:'passed'}, {name:claimedName,outcome:'incomplete',detail:declaredDetail}];
  return [ '=== smoke-field-studies.cjs ===','=== hall.cjs ===', '=== '+claimedName+' ===',
    raw+'Browser fixture incomplete: '+claimedName+' ('+declaredDetail+')',
    'Passed scene-specific fixtures: 1/1',
    'Browser fixture receipt: '+JSON.stringify({checks,notRun:[],ok:false,scope:'all',passedRooms:1,requiredRooms:1})
  ].join('\n')+'\n';
}

test('cumulative direct receipts preserve incompleteness as separate from pass and first red', () => {
  const attempt = {id:'a',commit:plan.head,engine:plan.engine,engineVersion:plan.engineVersion,
    scope:'all',exitCode:1,log:'a.log'};
  const compare = bytes => receipts.compare({attempts:[attempt]},() => Buffer.from(bytes));
  for (const name of [fixture,continuousFixture]) {
    const read = compare(runAllCapture(valid,name));
    assert.equal(read.attempts[0].result,'not-tested');
    assert.equal(read.attempts[0].summary.outcomes.incomplete,1);
    assert.equal(read.cohorts[0].firstRed,null);
    assert.equal(read.cohorts[0].unbrokenDeclaredFullPass,false);
  }
  for (const raw of [runAllCapture(fake),runAllCapture(fake,continuousFixture),runAllCapture(valid,'other.cjs'),runAllCapture(valid,fixture,1),
    runAllCapture(testimony({engine:'webkit'})),runAllCapture(valid+'extraneous output\n')])
    assert.equal(compare(raw).attempts[0].result,'invalid');
});
