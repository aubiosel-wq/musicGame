import test from 'node:test';
import assert from 'node:assert/strict';
import {BRIEFS, freshDraft, fullScore} from '../src/large-form-rehearsal-model.js';
import {decodeLargeFormDraft, encodeLargeFormDraft, largeFormDraftKey} from '../src/large-form-draft-archive.js';

const packet=(caseId='guide',draft=freshDraft())=>({version:1,caseId,draft});
const text=value=>JSON.stringify(value);

test('separate versioned guide and transfer keys admit no other case or implicit coercion',()=>{
 assert.equal(largeFormDraftKey('guide'),'overtone:large-form-draft:v1:guide');
 assert.equal(largeFormDraftKey('transfer'),'overtone:large-form-draft:v1:transfer');
 for(const value of [null,undefined,'','toString','__proto__','../guide','Guide',new String('guide')]){
  assert.equal(largeFormDraftKey(value),null);
  assert.equal(encodeLargeFormDraft(value,freshDraft()),null);
  assert.equal(decodeLargeFormDraft(value,text(packet())),null);
 }
});

test('records only explicit A/B edit data, never a playback mark, answer, time or unlock',()=>{
 const draft=freshDraft();
 draft.a[1]={carrier:'glass', density:'pulse', support:'grain', octave:12};
 draft.b[3]={carrier:'reed', density:'pulse', support:'round', octave:0};
 const saved=encodeLargeFormDraft('guide',draft);
 assert.deepEqual(JSON.parse(saved),packet('guide',draft));
 for(const [key,val] of Object.entries({heard:[true,true], answers:['d','s'], unlocked:true, passed:true, timestamp:1735689600})){
  const appended={...packet(),[key]:val};
  assert.equal(decodeLargeFormDraft('guide',text(appended)),null);
  assert.equal(encodeLargeFormDraft('guide',{...draft,[key]:val}),null);
 }
});

test('transfer snapshots stay distinct and preserve the original A/B score plans',()=>{
 const guide=freshDraft(), transfer=freshDraft();
 transfer.a[0]={carrier:'reed',density:'pulse',support:'round',octave:12};
 transfer.b[1]={carrier:'glass',density:'space',support:'grain',octave:0};
 const slots=new Map([
  [largeFormDraftKey('guide'),encodeLargeFormDraft('guide',guide)],
  [largeFormDraftKey('transfer'),encodeLargeFormDraft('transfer',transfer)]
 ]);
 assert.equal(slots.size,2);
 for(const [id,expected] of [['guide',guide],['transfer',transfer]]){
  const saved=slots.get(largeFormDraftKey(id));
  const actual=decodeLargeFormDraft(id,saved);
  for(const v of ['a','b'])assert.deepEqual(fullScore(BRIEFS[id],actual,v),fullScore(BRIEFS[id],expected,v));
  assert.equal(decodeLargeFormDraft(id==='guide'?'transfer':'guide',saved),null);
 }
});

test('snapshot reads are detached and do not mutate either live draft or the archive',()=>{
 const live=freshDraft();
 live.a[0].carrier='reed';
 const pristine=encodeLargeFormDraft('guide',live);
 const left=decodeLargeFormDraft('guide',pristine), right=decodeLargeFormDraft('guide',pristine);
 assert.notStrictEqual(left.a[0],right.a[0]);
 left.a[0].carrier='glass';
 left.b.push({});
 live.a[0].carrier='felt';
 assert.equal(right.a[0].carrier,'reed');
 assert.equal(right.b.length,4);
 assert.equal(decodeLargeFormDraft('guide',pristine).a[0].carrier,'reed');
});

test('rejects incomplete, oversized, malformed or wrong-version envelopes and duplicate JSON keys',()=>{
 const valid=text(packet());
 assert.equal(decodeLargeFormDraft('guide',null),null);
 assert.equal(decodeLargeFormDraft('guide',packet()),null);
 for(const raw of ['', 'null','[]','{', '{"version":1}', text({...packet(),version:'1'}),
  text({...packet(),version:2}), `${' '.repeat(1024)}${valid}`, valid.replace('"version":1','"version":2,"version":1'),
  valid.replace('"carrier":"felt"','"carrier":"glass","\\u0063arrier":"felt"')]){
  assert.equal(decodeLargeFormDraft('guide',raw),null,`invalid envelope accepted: ${raw.slice(0,66)}`);
 }
 const reordered={draft:freshDraft(),caseId:'guide',version:1};
 assert.deepEqual(decodeLargeFormDraft('guide','\n '+text(reordered)+' '),freshDraft());
});

test('rejects holes, wrong fields, wrong types and rejected orchestration enums at every layer',()=>{
 const mutate=[
  d=>{delete d.b;},d=>{d.c=[];},d=>{d.b=d.b.slice(0,3);},d=>{d.a.push({...d.a[0]});},
  d=>{delete d.a[2];},d=>{d.a[0]=null;},d=>{d.b[3]=[];},d=>{delete d.b[1].octave;},
  d=>{d.b[0].proof=true;},d=>{d.b[2].carrier='toString';},d=>{d.b[2].carrier=['felt'];},
  d=>{d.a[1].support='mute';},d=>{d.a[1].density='sparse';},d=>{d.a[2].octave='12';},d=>{d.b[1].octave=24;},
 ];
 for(const change of mutate){
  const bad=freshDraft();change(bad);
  assert.equal(encodeLargeFormDraft('guide',bad),null,change.toString());
  assert.equal(decodeLargeFormDraft('guide',text(packet('guide',bad))),null,change.toString());
 }
 const bad=freshDraft();bad.a.extra='a second reference';
 assert.equal(encodeLargeFormDraft('guide',bad),null);
});

test('does not coerce or execute imported values, property getters or custom JSON hooks',()=>{
 const invalid=freshDraft(), inherited=freshDraft(), throwing=freshDraft();
 let invoked=0;
 Object.defineProperty(invalid.a[0],'carrier',{enumerable:true,get(){invoked++;return 'felt';}});
 Object.setPrototypeOf(inherited.b[3],{toJSON(){invoked++;return {...freshDraft().b[3]};}});
 throwing.b[2].carrier={toString(){invoked++;return 'felt';}};
 for(const draft of [invalid,inherited,throwing])assert.equal(encodeLargeFormDraft('guide',draft),null);
 assert.equal(invoked,0);
});
