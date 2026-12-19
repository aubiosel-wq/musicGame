import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyDraft as emptyDivisi,grade as gradeDivisi,update as writeDivisi} from '../src/violin-divisi-studio-model.js';
import {emptyDraft as emptyUnison,grade as gradeUnison,update as writeUnison,auditionPlan} from '../src/violin-unison-handoff-model.js';
import {
 CHAIR_HANDOFF_KEY,CHAIR_HANDOFF_TTL_MS,createSourceCheck,sourceHandoffRoles,createHandoffTicket,
 handoffHash,parseHandoffToken,readHandoffTicket,canApplyHandoffRoles,applyHandoffRoles,
} from '../src/violin-chair-handoff-model.js';

const players=['p1','p2','p3','p4'], alternate=['low','high','low','high'], second=['high','high','low','low'];
const token='12d98e756800ea1cb341a3324c3f4cc1',other='e'.repeat(32),now=1_800_000_000_100;
const gradeGuide=d=>gradeDivisi('guide',d);
function passing(first=alternate){
 let d=emptyDivisi('guide');
 const write=(kind,take,slot,value,player)=>{d=writeDivisi('guide',d,{kind,take,slot,player,value});};
 for(const take of ['a','b'])for(const slot of [0,1]){
  write('method',take,slot,take==='a'?'double':'divisi');
  for(const [i,p] of players.entries())write('assign',take,slot,take==='a'?'both':(slot===0?first:second)[i],p);
 }
 return d;
}
const issue=(draft=passing(),t=token,time=now)=>createHandoffTicket('guide',draft,createSourceCheck('guide',draft),t,time);

test('shares exactly the actual checked B first slot, all six valid ordered two-plus-two layouts',()=>{
 for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
  const first=players.map((p,k)=>k===i||k===j?'low':'high'),draft=passing(first);
  assert.equal(gradeGuide(draft).pass,true);
  const check=createSourceCheck('guide',draft);
  assert.ok(Object.isFrozen(check));
  assert.equal(JSON.stringify(check),'{}');
  assert.deepEqual(sourceHandoffRoles('guide',draft,check),first);
  assert.deepEqual(readHandoffTicket(createHandoffTicket('guide',draft,check,token,now),token,now),first);
 }
 assert.deepEqual(passing().takes[1].slots[1].players,second);
 assert.notDeepEqual(alternate,second);
});

test('manual whole-guide check is indispensable; passing B alone, transfer, and fake proof fail',()=>{
 const draft=passing(),partial=writeDivisi('guide',draft,{kind:'assign',take:'a',slot:1,player:'p1',value:null});
 assert.equal(gradeGuide(partial).takes[1].pass,true);
 assert.equal(gradeGuide(partial).pass,false);
 assert.equal(createSourceCheck('guide',partial),null);
 assert.equal(createSourceCheck('guide',emptyDivisi('guide')),null);
 assert.equal(createSourceCheck('transfer',draft),null);
 assert.equal(createSourceCheck('guide',emptyDivisi('transfer')),null);
 assert.equal(sourceHandoffRoles('guide',draft,{}),null);
 assert.equal(createHandoffTicket('guide',draft,null,token,now),null);
 assert.equal(createHandoffTicket('transfer',draft,createSourceCheck('guide',draft),token,now),null);
});

test('old check rejects a new equivalent object and in-place change to a still passing other slot',()=>{
 const draft=passing(),check=createSourceCheck('guide',draft);
 assert.equal(sourceHandoffRoles('guide',structuredClone(draft),check),null);
 const shifted=['high','low','high','low'];
 draft.takes[1].slots[1].players=shifted;
 assert.equal(gradeGuide(draft).pass,true);
 assert.deepEqual(draft.takes[1].slots[0].players,alternate);
 assert.equal(createHandoffTicket('guide',draft,check,token,now),null);
 const current=createSourceCheck('guide',draft),copy=sourceHandoffRoles('guide',draft,current);
 copy[0]='high';
 assert.deepEqual(sourceHandoffRoles('guide',draft,current),alternate);
 draft.takes[1].slots[0].players[0]='both';
 assert.equal(gradeGuide(draft).pass,false);
 assert.equal(sourceHandoffRoles('guide',draft,current),null);
});

test('source rejects extra keys and getters even when old development projection would normalize them',()=>{
 let draft=passing();
 draft.grade='passed';
 assert.equal(gradeGuide(draft).pass,true);
 assert.equal(createSourceCheck('guide',draft),null);
 draft=passing();
 draft.takes[1].slots[0].players.metadata='ignored in existing projection';
 assert.equal(createSourceCheck('guide',draft),null);
 draft=passing();
 let reads=0;
 Object.defineProperty(draft.takes[1].slots[0].players,'0',{enumerable:true,get(){reads++;return 'low';}});
 assert.equal(createSourceCheck('guide',draft),null);
 assert.equal(reads,0);
});

test('canonical ticket has only bounded version, token, expiry and ordered roles; each read is a copy',()=>{
 assert.equal(CHAIR_HANDOFF_KEY,'overtone-violin-chair-handoff-v1');
 assert.equal(CHAIR_HANDOFF_TTL_MS,600000);
 const raw=issue();
 assert.equal(raw,'{"v":1,"token":"'+token+'","expiresAt":1800000600100,"roles":["low","high","low","high"]}');
 assert.deepEqual(Object.keys(JSON.parse(raw)),['v','token','expiresAt','roles']);
 const decoded=readHandoffTicket(raw,token,now+100);
 decoded.splice(0,1);
 assert.deepEqual(readHandoffTicket(raw,token,now+100),alternate);
 assert.equal(readHandoffTicket(raw,other,now),null);
 assert.equal(readHandoffTicket(raw,null,now),null);
});

test('hash parser rejects multiple tokens, URL values, escaping, uppercase and suffixes',()=>{
 const hash='#chair-handoff='+token;
 assert.equal(handoffHash(token),hash);
 assert.equal(parseHandoffToken(hash),token);
 for(const bad of [null,token,'',hash+'\n','#'+token,hash+'&chair-handoff='+other,
  hash+'&p1=low',hash+'#'+other,'#chair-handoff='+token.toUpperCase(),'#chair-handoff=%31'+token.slice(1),hash+'0']){
  assert.equal(parseHandoffToken(bad),null,bad??'null');
 }
 for(const invalid of ['',null,42,token+'\n',token.toUpperCase(),token.slice(1),'x'.repeat(32)]){
  assert.equal(handoffHash(invalid),null);
  assert.equal(issue(passing(),invalid),null);
 }
});

test('reader rejects noncanonical and malformed tickets, extras, duplicates and invalid role arrays',()=>{
 const raw=issue(),data=JSON.parse(raw);
 const altered=[
  data,null,'','x'.repeat(161),raw+' ',JSON.stringify({token,v:1,expiresAt:data.expiresAt,roles:data.roles}),
  raw.replace('{"v":1,','{"v":1,"v":1,'),raw.replace('"low"','"\\u006cow"'),
  JSON.stringify({...data,study:'guide'}),JSON.stringify({...data,onsets:[8]}),JSON.stringify({...data,grade:true}),
  JSON.stringify({...data,roles:['low','high','low','both']}),JSON.stringify({...data,roles:['low','low','low','high']}),
  JSON.stringify({...data,roles:[...alternate,null]}),JSON.stringify({...data,roles:{...alternate}}),
  JSON.stringify({...data,roles:[null,'high','low','high']}),JSON.stringify({...data,v:2}),
  JSON.stringify({...data,v:'1'}),JSON.stringify({...data,expiresAt:String(data.expiresAt)}),
  JSON.stringify({...data,expiresAt:data.expiresAt+0.5}),
 ];
 for(const value of altered)assert.equal(readHandoffTicket(value,token,now),null,JSON.stringify(value));
});

test('clock relation has strict expiry, ten-minute horizon and safe numeric millisecond bounds',()=>{
 const raw=issue(),expires=now+600000,draft=passing(),check=createSourceCheck('guide',draft);
 assert.deepEqual(readHandoffTicket(raw,token,expires-1),alternate);
 assert.equal(readHandoffTicket(raw,token,expires),null);
 assert.equal(readHandoffTicket(raw,token,expires+1),null);
 assert.equal(readHandoffTicket(raw,token,now-1),null);
 assert.deepEqual(readHandoffTicket(raw,token,now),alternate);
 for(const t of [-1,NaN,Infinity,now+0.4,String(now),null,1n,Symbol('clock'),Number.MAX_SAFE_INTEGER+1]){
  assert.equal(readHandoffTicket(raw,token,t),null);
  assert.equal(createHandoffTicket('guide',draft,check,token,t),null);
 }
 assert.equal(createHandoffTicket('guide',draft,check,token,Number.MAX_SAFE_INTEGER),null);
 const latest=Number.MAX_SAFE_INTEGER-600000;
 assert.deepEqual(readHandoffTicket(createHandoffTicket('guide',draft,check,token,latest),token,latest),alternate);
});

test('explicit apply fills only empty guide A slots and cannot front-load grade, cue, onsets, or fixed reference',()=>{
 const a=emptyUnison('guide'),b=emptyUnison('guide'),fixed=auditionPlan('guide','fixed');
 assert.equal(canApplyHandoffRoles('guide','a',a),true);
 const e=readHandoffTicket(issue(),token,now),out=applyHandoffRoles('guide','a',a,e);
 assert.deepEqual(a,emptyUnison('guide'));
 assert.deepEqual(b,emptyUnison('guide'));
 assert.deepEqual(out,{...a,split:alternate});
 assert.notEqual(out.split,e);
 assert.notEqual(out.entries,a.entries);
 assert.equal(gradeUnison('guide',out).complete,false);
 assert.equal(gradeUnison('guide',out).pass,false);
 assert.equal(gradeUnison('guide',out).carrierPass,false);
 assert.equal(gradeUnison('guide',out).cuePass,false);
 assert.deepEqual(auditionPlan('guide','fixed'),fixed);
 assert.equal(applyHandoffRoles('guide','a',out,second),null);
 assert.equal(applyHandoffRoles('guide','b',b,e),null);
 assert.equal(applyHandoffRoles('transfer','a',emptyUnison('transfer'),e),null);
 assert.equal(applyHandoffRoles('guide','a',emptyUnison('transfer'),e),null);
});

test('edited or malformed destination cannot be overwritten; plain roles can never carry fields',()=>{
 const a=emptyUnison('guide');
 const existing=[
  writeUnison('guide',a,{kind:'split',player:'p4',value:'low'}),
  writeUnison('guide',a,{kind:'entry',player:'p2',value:'carry'}),
  writeUnison('guide',a,{kind:'cue',value:6}),
  {...a,entries:[{mode:null,tick:7},...a.entries.slice(1)]},
  {...a,entries:[{...a.entries[0],unknown:1},...a.entries.slice(1)]},
  {...a,evidence:false},{...a,split:Array(4)},null,{},
 ];
 for(const draft of existing){
  assert.equal(canApplyHandoffRoles('guide','a',draft),false);
  assert.equal(applyHandoffRoles('guide','a',draft,alternate),null);
 }
 const tagged=[...alternate];tagged.notes=[62];const sparse=Array(4);sparse[0]='low';sparse[2]='high';
 for(const roles of [tagged,sparse,[],null,{},['low','low','low','low']])
  assert.equal(applyHandoffRoles('guide','a',a,roles),null);
});
