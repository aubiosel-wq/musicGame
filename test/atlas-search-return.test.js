import assert from 'node:assert/strict';
import test from 'node:test';
import { createAtlasSearchReturnPolicy, sameTabAtlasActivation, ATLAS_SEARCH_RETURN_KEY as key } from '../src/atlas-search-return-model.js';

const rooms=Array.from({length:14},(_,i)=>({id:'room-'+i,file:'room-'+i+'.html'}));
const find=q=>q==='合奏'?rooms:q==='演奏'?rooms.slice(0,7):[];
const policy=createAtlasSearchReturnPolicy(rooms,find);
const href='https://academy.test/learning-atlas.html?local=1#room-0';
const draft={href,destination:'https://academy.test/room-7.html',id:'room-7',query:' 合奏 ',limit:12,selection:'room-0'};
const capture=(next={},state=null)=>policy.capture(state,{...draft,...next});
const launch={...draft,href:href.replace('#room-0','#room-7'),selection:'room-7'};
const remember=(next={})=>policy.rememberPreview({...launch,...next});

test('Atlas Back retains the exact query, more-page budget, map selection and activated search result',()=>{
  const saved=capture();
  assert.deepEqual(policy.restore(saved,href),{id:'room-7',query:' 合奏 ',limit:12,selection:'room-0'});
  assert.deepEqual(policy.restore(saved,href),policy.restore(saved,href),'Forward then Back to the same entry is reversible');
  assert.equal(policy.clear(saved),null);
});

test('Atlas Back data is bound to the exact address and related map selection',()=>{
  const saved=capture();
  for(const other of [href.replace('?local=1',''),href.replace('#room-0','#room-1'),href.replace('academy.test','elsewhere.test')]){
    assert.equal(policy.restore(saved,other),null);
  }
  for(const selection of ['room-1','unknown'])assert.equal(capture({selection}),undefined);
  const skipHref=href.replace('#room-0','#atlas-jump');
  assert.equal(policy.restore(capture({href:skipHref}),skipHref)?.selection,'room-0');
});

test('Map selection is separate from the result opened and requires a registered room',()=>{
  const noHash=href.split('#')[0];
  const saved=capture({href:noHash,selection:'room-4'});
  assert.deepEqual(policy.restore(saved,noHash),{id:'room-7',query:' 合奏 ',limit:12,selection:'room-4'});
});

test('Atlas candidate must be a visible result at its exact same-origin room URL',()=>{
  for(const bad of [{limit:6},{limit:7},{limit:24},{query:'演奏'},
    {id:'unknown'},{destination:'https://academy.test/room-7.html?other=1'},
    {destination:'https://academy.test/room-7.html#room'}, {destination:'https://elsewhere.test/room-7.html'}]){
    assert.equal(capture(bad),undefined);
  }
});

test('Atlas rejects oversized or malformed queries, versions and history markers',()=>{
  for(const query of ['',' ','x'.repeat(121),'合奏\n'])assert.equal(capture({query}),undefined);
  for(const corrupt of [null,['合奏'],{...capture()[key],version:3},{...capture()[key],unrelated:true},
    {...capture()[key],limit:6}]){
    assert.equal(policy.restore({[key]:corrupt},href),null);
  }
});

test('Atlas cleans up only its own history key and respects non-record state',()=>{
  const original={other:{kept:true}};
  const saved=capture({},original);
  assert.deepEqual(policy.clear(saved),original);
  assert.deepEqual(original,{other:{kept:true}});
  assert.equal(policy.clear(original),undefined);
  assert.deepEqual(policy.clear(capture({},{})),{});
  assert.equal(policy.clear(capture({},capture())),null);
  for(const state of [0,'existing',['existing'],new Date(0)]){
    assert.equal(capture({},state),undefined);
    assert.equal(policy.clear(state),undefined);
  }
});

test('Only genuine same-tab, non-download anchor activations capture Back context',()=>{
  const event={isTrusted:true,defaultPrevented:false,button:0,detail:0};
  const link={target:'',ownerDocument:{querySelector:()=>null},hasAttribute:()=>false};
  assert.equal(sameTabAtlasActivation(event,link),true);
  assert.equal(sameTabAtlasActivation({...event,detail:1},link),true);
  assert.equal(sameTabAtlasActivation(event,{...link,target:'_SELF'}),true);
  for(const rejected of [{isTrusted:false},{defaultPrevented:true},{button:1},
    {metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true}]){
    assert.equal(sameTabAtlasActivation({...event,...rejected},link),false);
  }
  for(const rejected of [{target:'_blank'},{hasAttribute:()=>true},
    {ownerDocument:{querySelector:()=>({target:'_blank'})}}]){
    assert.equal(sameTabAtlasActivation(event,{...link,...rejected}),false);
  }
});

test('A visible search preview commits Back context only when that same room is launched',()=>{
  const original={unrelated:{stable:true}};
  const token=remember();
  assert.ok(token);
  assert.deepEqual(Object.keys(token),[],'the in-page token contains no restorable history data');
  assert.equal(policy.restore(original,launch.href),null,'mere preview did not capture a visit');
  const saved=policy.capturePreviewLaunch(original,token,launch);
  const intent={id:'room-7',query:' 合奏 ',limit:12,selection:'room-7',focus:'room-enter'};
  assert.deepEqual(policy.restore(saved,launch.href),intent);
  assert.deepEqual(policy.restore(structuredClone(saved),launch.href),intent,'a cold Back restores the same entry');
  assert.deepEqual(policy.restore(saved,launch.href),intent,'Forward then Back can restore again');
  assert.deepEqual(policy.clear(saved),original);
  assert.equal(policy.capturePreviewLaunch(original,token,launch),undefined,'live evidence is single-use');
});

test('Preview requires a visible matching result and the live selected room',()=>{
  for(const detail of [{id:'unknown',selection:'unknown'},{selection:'room-0'},
    {href:href},{href:'https://academy.test/other.html'},{href:'data:text/html,a'},
    {limit:6},{limit:7},{query:'演奏'},{query:''}]){
    assert.equal(remember(detail),null);
  }
  for(const previewHref of [launch.href.split('#')[0],launch.href.replace('#room-7','#atlas-jump')]){
    const details={...launch,href:previewHref};
    const saved=policy.capturePreviewLaunch(null,remember({href:previewHref}),details);
    assert.equal(policy.restore(saved,previewHref)?.focus,'room-enter',
      'a genuine same-selected preview need not add or change a fragment');
    assert.equal(policy.clear(saved),null);
  }
});

test('The CTA cannot infer preview provenance from the selected room or ambient query',()=>{
  for(const token of [undefined,null,{},structuredClone(remember()),
    createAtlasSearchReturnPolicy(rooms,find).rememberPreview(launch)]){
    assert.equal(policy.capturePreviewLaunch(null,token,launch),undefined);
  }
  const saved=policy.capture(null,{...launch,focus:'room-enter'});
  assert.deepEqual(policy.restore(saved,launch.href),{
    id:launch.id,query:launch.query,limit:launch.limit,selection:launch.selection,
  },'the original search-row route cannot silently change focus target');
});

test('Preview evidence from a different entry, edit or target cannot be replayed',()=>{
  const changes=[{href:launch.href.replace('?local=1','')},{selection:'room-0'},
    {query:'合奏'},{limit:6},{id:'room-6',destination:'https://academy.test/room-6.html'},
    {destination:launch.destination+'#different'},{destination:launch.destination+'?different=1'},
    {destination:'https://elsewhere.test/room-7.html'}];
  for(const edit of changes){
    const token=remember();
    assert.equal(policy.capturePreviewLaunch(null,token,{...launch,...edit}),undefined);
    assert.equal(policy.capturePreviewLaunch(null,token,launch),undefined,'a failed attempt discards stale provenance');
  }
});

test('A stored preview marker is versioned and cannot restore against another room or invalid address',()=>{
  const saved=policy.capturePreviewLaunch(null,remember(),launch);
  assert.equal(policy.restore(saved,launch.href.replace('#room-7','#room-0')),null);
  const raw=saved[key];
  for(const patch of [{version:1},{selection:'room-0'},{focus:'unrelated'},
    {limit:6},{destination:'https://elsewhere.test/room-7.html'},
    {emptyBefore:'true'},{unexpected:true}]){
    assert.equal(policy.restore({[key]:{...raw,...patch}},launch.href),null);
  }
  assert.equal(policy.clear(policy.capturePreviewLaunch(saved,remember(),launch)),null,
    'repeated restoration does not leave an empty replacement object');
});

const marker=(launcher,options={})=>({
  file:'room-7.html',launcher,href:'/room-7.html#'+launcher,...options,
});
const registered=[marker('phrase-entry'),marker('breathing-open',{openDirect:false}),marker('open-now',{openDirect:true}),
  marker('wrong-url',{href:'https://elsewhere.test/room-7.html#wrong-url'}),
  marker('wrong-file',{file:'room-8.html',href:'/room-8.html#wrong-file'}),
  marker('with-param',{href:'/room-7.html?unknown=1#with-param'})];
const practicePolicy=createAtlasSearchReturnPolicy(rooms,find,room=>room.id==='room-7'?registered:[]);
const locator=(launcher='phrase-entry',options={})=>({...launch,destination:launch.destination+'#'+launcher,launcher,...options});
const forPractice=(details=launch)=>practicePolicy.rememberPreview(details);

test('Practice Back retains the precise locator when one parent offers multiple doors',()=>{
  const state={outside:{retained:true}};
  for(const launcher of ['phrase-entry','breathing-open']){
    const details=locator(launcher),token=forPractice();
    assert.ok(token);
    assert.equal(practicePolicy.restore(state,details.href),null,'the preview itself wrote no history');
    const saved=practicePolicy.capturePracticeLaunch(state,token,details);
    const restored={id:details.id,query:details.query,limit:details.limit,selection:details.selection,focus:'practice-link',launcher};
    assert.deepEqual(saved[key],{...details,version:3,focus:'practice-link',emptyBefore:false});
    assert.deepEqual(practicePolicy.restore(saved,details.href),restored);
    assert.deepEqual(practicePolicy.restore(structuredClone(saved),details.href),restored,'a new document uses its original entry');
    assert.deepEqual(practicePolicy.restore(saved,details.href),restored,'Forward then Back can revisit the same receipt');
    assert.deepEqual(practicePolicy.clear(saved),state);
    assert.deepEqual(state,{outside:{retained:true}});
  }
});

test('Practice capture validates a registered closed locator and the exact live preview snapshot',()=>{
  const details=locator();
  const rejected=[
    {launcher:''},{launcher:'phrase_entry'},{launcher:'PHRASE-ENTRY'},{launcher:['phrase-entry']},
    locator('unregistered'),locator('open-now'),locator('wrong-url'),locator('wrong-file'),locator('with-param'),
    {destination:launch.destination},{destination:details.destination+'#extra'},
    {destination:launch.destination+'?extra#phrase-entry'},{destination:launch.destination+'?#phrase-entry'},
    {destination:details.destination.replace('#phrase-entry','#%70hrase-entry')},
    {destination:details.destination.replace('academy.test','elsewhere.test')},
    {destination:details.destination.replace('room-7.html','room-8.html')},
    {destination:details.destination.replace('#phrase-entry','#breathing-open')},
    {href:details.href.replace('?local=1','')},{query:'合奏'},{limit:6},{selection:'room-0'},
    {id:'room-8',selection:'room-8',destination:details.destination.replace('room-7','room-8')},
  ];
  for(const patch of rejected){
    const token=forPractice();
    assert.equal(practicePolicy.capturePracticeLaunch(null,token,{...details,...patch}),undefined,JSON.stringify(patch));
    assert.equal(practicePolicy.capturePracticeLaunch(null,token,details),undefined,'a rejected attempt consumes its evidence');
  }
});

test('A valid locator still requires the same-page preview token and shares it with the parent route',()=>{
  const details=locator(),token=forPractice();
  for(const unrelated of [undefined,null,{},structuredClone(token),policy.rememberPreview(launch)]){
    assert.equal(practicePolicy.capturePracticeLaunch(null,unrelated,details),undefined);
  }
  assert.equal(practicePolicy.capture(null,details),undefined,'a result link cannot claim attachment provenance');
  assert.equal(policy.capturePracticeLaunch(null,policy.rememberPreview(launch),details),undefined,'no locator registry');
  const saved=practicePolicy.capturePracticeLaunch(null,token,details);
  assert.equal(practicePolicy.capturePracticeLaunch(null,token,details),undefined);
  assert.equal(practicePolicy.capturePreviewLaunch(null,token,launch),undefined);
  const parentToken=forPractice();
  const parentSaved=practicePolicy.capturePreviewLaunch(null,parentToken,launch);
  assert.equal(practicePolicy.restore(parentSaved,launch.href).focus,'room-enter');
  assert.equal(practicePolicy.capturePracticeLaunch(null,parentToken,details),undefined);
  assert.equal(practicePolicy.clear(saved),null);
  assert.deepEqual(practicePolicy.clear(practicePolicy.capturePracticeLaunch({},forPractice(),details)),{});
  assert.equal(practicePolicy.clear(practicePolicy.capturePracticeLaunch(saved,forPractice(),details)),null);
});

test('A stored locator receipt is strict, scoped to its original address and registered at return',()=>{
  const details=locator(),saved=practicePolicy.capturePracticeLaunch(null,forPractice(),details);
  assert.equal(practicePolicy.restore(saved,details.href.replace('?local=1','')),null);
  assert.equal(practicePolicy.restore(saved,details.href.replace('#room-7','#room-0')),null);
  assert.equal(policy.restore(saved,details.href),null,'a removed registry entry cannot be restored');
  const raw=saved[key];
  const invalid=[
    {...raw,version:1},{...raw,version:2},{...raw,version:4},{...raw,focus:'room-enter'},
    {...raw,destination:launch.destination},{...raw,launcher:'unregistered'},
    {...raw,launcher:'open-now',destination:launch.destination+'#open-now'},
    {...raw,launcher:'breathing-open'},params(raw),{...raw,unrelated:true},{...raw,emptyBefore:'true'},
    {...raw,selection:'room-0'},{...raw,limit:6},{...raw,query:' '},
  ];
  const {launcher,...missing}=raw; invalid.push(missing);
  for(const malformed of invalid)assert.equal(practicePolicy.restore({[key]:malformed},details.href),null);
  function params(value){return {...value,destination:launch.destination+'?unknown#phrase-entry'};}
});
