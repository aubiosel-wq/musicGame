import test from 'node:test';
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {DISTRICTS,atlasRooms,createAtlasSearchIndex,exactAnnexSearchRoom,searchAtlas} from '../src/learning-atlas-model.js';
import {createAcademyStudyMatcher} from '../src/academy-study-filter-model.js';
import {attachedPractice,attachedPractices,searchAtlasWithAttachments,searchMatchedAnnex} from '../src/atlas-attached-practices.js';
import {createAtlasSearchReturnPolicy} from '../src/atlas-search-return-model.js';

const expected={
 'foreground-reduction-desk':['foreground-reduction-desk.html','nvl-open','nvl-root','声部层级连线台',['层级连线','邻音组']],
 'figured-bass-workshop':['figured-bass-workshop.html','obf-open','obf-root','自由上声数字低音台',['无给定高声部','自由上声']],
 'shakuhachi-notation-room':['shakuhachi-notation-room.html','spg-open','spg-root','尺八音高姿态台',['ＭＥＲＩ','カリ']],
 'compressor-studio':['compressor-studio.html','sdc-open','sdc-root','外部侧链避让台',['侧链','ducking']],
};
const added=[
 ['compound-tide','compound-tide.html','ct-blind-open','ctb-root','section','听组法对照',['盲听组法','６／８与３／４','6/8 与 3/4']],
 ['functional-keyboard','functional-keyboard.html','fka-open','fka-exercise','section','预现音琴桥',['anticipation bridge','  ＡＮＴＩＣＩＰＡＴＩＯＮ ＢＲＩＤＧＥ  ']],
 ['trumpet-lip-slur-atelier','trumpet-lip-slur-atelier.html','btb-open','btb-root','main','铜管连接对照桥',['铜管接法对照','管路与分音','接缝重起']],
 ['trumpet-lip-slur-atelier','trumpet-lip-slur-atelier.html','tmb-open','tmb-root','main','小号弱音器准备台',['弱音器换装','休止内换弱音器','弱音器准备提示']],
];
const detailLaunchers=[
 ['lyric-prosody-stage','lyric-prosody-stage.html','edt-entry','edt-room','双元音尾滑音轨','English diphthong'],
 ['reed-clef-rehearsal','reed-clef-rehearsal.html','rhh-entry','rhh-room','双簧换管桥','cor anglais'],
];
const recentLaunchers=[
 ['two-hand-lab','score','osk-entry','osk-room','多谱号键盘缩编台',
  ['多谱号键盘缩编','多譜號鍵盤縮編','open score keyboard reduction','mixed clef keyboard reduction',
   '  ＯＰＥＮ　ＳＣＯＲＥ ＫＥＹＢＯＡＲＤ　ＲＥＤＵＣＴＩＯＮ  ']],
 ['bowing-rail-studio','stage','btr-open','btr-room','单音震音接力台',
  ['单音震音','單音震音','measured tremolo','unmeasured tremolo','ＭＥＡＳＵＲＥＤ—ＴＲＥＭＯＬＯ']],
 ['cadence-workshop','score','phg-open','phg-room','乐句共享接点台',
  ['乐句共享接点','樂句共享接點','phrase overlap','phrase elision','ＰＨＲＡＳＥ　ＥＬＩＳＩＯＮ']],
 ['listening-experiment','field','ld-open','ld-annex','同均值分布台',
  ['同均值分布','相同均值不同分布','same mean different distribution','onset error distribution',
   '  ＯＮＳＥＴ／ＥＲＲＯＲ　ＤＩＳＴＲＩＢＵＴＩＯＮ  ']],
];
const text=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const dataset=atlasRooms(FIELD_STUDIES);
const directRoom=dataset.find(x=>x.id==='masking-control');
const productionRoom=dataset.find(x=>x.id==='s06-production-handoff');
const productionQueries=[
 '原创制作三站','加录交班台','推子前后派送台','同原点分轨交班','同原点分轨交班台',
 'overdub handoff','pre-fader send','post-fader send','pre/post-fader send','aligned stem delivery',
 '  ＰＲＥ／ＰＯＳＴ－ＦＡＤＥＲ　ＳＥＮＤ  ',
];

test('preserve four legacy routes and only link to known existing parent rooms',()=>{
 a.equal(FIELD_STUDIES.filter(x=>x.id==='learning-atlas').length,1);
 a.equal(dataset.length,FIELD_STUDIES.length-1);
 a.deepEqual(dataset.filter(attachedPractice).map(x=>x.id).sort(),[...Object.keys(expected),...new Set([...added,...detailLaunchers,...recentLaunchers].map(x=>x[0])),directRoom.id,productionRoom.id].sort());
 for(const [id,[file,launcher,panel,title]] of Object.entries(expected)){
  const rooms=FIELD_STUDIES.filter(x=>x.id===id);
  a.equal(rooms.length,1);a.equal(rooms[0].file,file);
  const route=attachedPractice(dataset.find(x=>x.id===id));
  a.equal(route.href,'/'+file+'#'+launcher);
  a.equal(route.title,title);a.ok(Object.isFrozen(route));
  const html=text(file);
  a.equal(html.match(new RegExp('id="'+launcher+'"','g')).length,1);
  const button=html.match(new RegExp('<button\\b(?=[^>]*id="'+launcher+'")[^>]+>'))?.[0];
  a.ok(button);a.ok(/type="button"/.test(button));a.ok(!/\s(?:disabled|hidden|inert)\b/.test(button));
  a.ok(button.includes('aria-expanded="false"'));a.ok(button.includes('aria-controls="'+panel+'"'));
  const target=html.match(new RegExp('<section\\b(?=[^>]*id="'+panel+'")[^>]+>'))?.[0];a.ok(/\shidden\b/.test(target));
  a.ok(html.indexOf(button)<html.indexOf(target),'launcher must precede and be outside the hidden annex');
 }
});

test('M444 locates one closed production entrance from all three practice titles without inventing public sub-routes',()=>{
 const room=productionRoom,{id,file,area}=room, title='原创制作三站';
 a.deepEqual([file,area,room.title],['s06-production-handoff.html','field','锁画交班台']);
 const [route]=attachedPractices(room);
 a.equal(attachedPractices(room).length,1);
 a.deepEqual([route.title,route.launcher,route.href,route.exactTerms,route.openDirect],
  [title,'odh-open','/s06-production-handoff.html#odh-open',true,undefined]);
 a.ok(Object.isFrozen(route));
 a.equal(FIELD_STUDIES.filter(x=>x.id===id&&x.file===file).length,1);
 const html=text(file),opening=html.match(/<details\b(?=[^>]*id="odh-open")[^>]*>/);
 a.ok(opening&&!/\s(?:open|hidden|inert)(?:\s|=|>)/.test(opening[0]),'closed details is the public, visible signpost');
 a.match(html.slice(opening.index+opening[0].length).trimStart(),/^<summary(?:\s[^>]*)?>/);
 a.equal((html.match(/\bid="odh-open"/g)??[]).length,1);
 for(const hiddenId of ['sdp-mix-exchange-open','odh-send-patch-open','mxe-download']){
  a.equal(attachedPractice({id:hiddenId,file}),null);
  a.equal(attachedPractice({...room,file:file+'#'+hiddenId}),null);
  a.ok(!FIELD_STUDIES.some(x=>x.id===hiddenId||x.file.includes('#'+hiddenId)));
 }
 const atlas=createAtlasSearchIndex(dataset,{lazy:true}),academy=createAcademyStudyMatcher(FIELD_STUDIES);
 for(const query of productionQueries){
  a.equal(exactAnnexSearchRoom(query),id,query);
  a.deepEqual(searchMatchedAnnex(query),{roomId:id,title},query);
  a.deepEqual(searchAtlasWithAttachments(dataset,query),[room],query);
  a.deepEqual(atlas(query),[room],query);
  a.deepEqual([...academy(query).ids],[id],query);
  for(const {id:district} of DISTRICTS){
   a.deepEqual(atlas(query,r=>r.area===district),district===area?[room]:[],query+' Atlas '+district);
   a.deepEqual([...academy(query,district).ids],district===area?[id]:[],query+' Academy '+district);
  }
 }
});

test('M444 preserves ordinary ranked search, academy order and prior captions outside whole new phrases',()=>{
 const before=dataset.map(room=>room!==productionRoom?room:{...room,searchAliases:undefined});
 const beforeById=new Map(before.map(room=>[room.id,room]));
 const priorAtlas=createAtlasSearchIndex(before,{lazy:true});
 const priorAcademy=createAtlasSearchIndex(FIELD_STUDIES.map(entry=>({
  ...(beforeById.get(entry.id)??entry),rank:'  ',
 })),{ranked:false,lazy:true});
 const currentAtlas=createAtlasSearchIndex(dataset,{lazy:true});
 const academy=createAcademyStudyMatcher(FIELD_STUDIES), ids=rooms=>rooms.map(x=>x.id);
 const old=new Set([...FIELD_STUDIES.flatMap(({id,title})=>[id,title]),
  '加录','推子','派送','分轨','同原点','制作','锁画','交班','交接','版本','帧位','回声','参考混合',
  'fader','pre fader','stem delivery','overdub','mix','handoff','a post fader send',
  'pre fader send extra','加录交班台 推子前后派送台','分轨交班台·试听','同原点 分轨交班',
  '英国管','onset error distribution','phrase elision','open score keyboard reduction','预现音琴桥']);
 a.ok(old.size>440);
 for(const query of old){
  a.deepEqual(ids(currentAtlas(query)),ids(priorAtlas(query)),query+' Atlas');
  a.deepEqual([...academy(query).ids],ids(priorAcademy(query)),query+' Academy');
  a.notEqual(searchMatchedAnnex(query)?.roomId,productionRoom.id,query);
 }
 for(const query of productionQueries){
  a.deepEqual(priorAtlas(query),[],query+' prior Atlas');
  a.deepEqual(priorAcademy(query),[],query+' prior Academy');
 }
});

test('M444 cold-return policy captures only the public production signpost, never a gated workstation',()=>{
 const room=productionRoom, id=room.id;
 const query='同原点分轨交班',href='https://academy.example/learning-atlas.html';
 const preview={id,query,href,limit:6,selection:id};
 const policy=createAtlasSearchReturnPolicy(dataset,q=>searchAtlasWithAttachments(dataset,q),attachedPractices);
 const absolute=(path)=>new URL(path,href).href;
 const launcher='odh-open',destination=absolute(attachedPractice(room).href);
 const token=policy.rememberPreview(preview);
 a.ok(token);
 const saved=policy.capturePracticeLaunch(null,token,{...preview,destination,launcher});
 a.ok(saved);
 a.deepEqual(policy.restore(JSON.parse(JSON.stringify(saved)),href),
  {id,query,limit:6,selection:id,focus:'practice-link',launcher});
 a.equal(policy.capturePracticeLaunch(null,token,{...preview,destination,launcher}),undefined,'cannot reuse the preview');
 for(const restricted of ['odh-send-patch-open','sdp-mix-exchange-open','mxe-download']){
  const next=policy.rememberPreview(preview);
  a.equal(policy.capturePracticeLaunch(null,next,{
   ...preview,destination:absolute('/'+room.file+'#'+restricted),launcher:restricted,
  }),undefined);
 }
 a.equal(policy.capturePracticeLaunch(null,policy.rememberPreview(preview),{
  ...preview,destination:absolute('/'+room.file+'?unlock=1#'+launcher),launcher,
 }),undefined);
});

test('M435 exact recent practices resolve to visible closed native summaries in the original districts',()=>{
 const academy=createAcademyStudyMatcher(FIELD_STUDIES);
 const atlas=createAtlasSearchIndex(dataset,{lazy:true});
 for(const [id,area,launcher,panel,title,terms] of recentLaunchers){
  const file=id+'.html',room=dataset.find(x=>x.id===id);
  a.deepEqual([room.file,room.area],[file,area]);
  a.equal(FIELD_STUDIES.filter(x=>x.id===id&&x.file===file).length,1);
  a.ok(!FIELD_STUDIES.some(x=>x.id===launcher||x.file===launcher+'.html'));
  const [route]=attachedPractices(room);
  a.equal(attachedPractices(room).length,1);
  a.deepEqual([route.title,route.launcher,route.href,route.exactTerms,route.openDirect],
   [title,launcher,'/'+file+'#'+launcher,true,undefined]);
  a.equal(attachedPractice({...room,file:'/'+file}),null);
  const html=text(file);
  a.equal(html.match(new RegExp('id="'+launcher+'"','g'))?.length,1);
  const closed=html.match(new RegExp('<details\\b(?=[^>]*id="'+panel+'")[^>]*>'));
  a.ok(closed&&!/\s(?:open|hidden|inert)(?:\s|=|>)/.test(closed[0]),'annex starts closed and available');
  const summary=html.slice(closed.index+closed[0].length).trimStart();
  a.match(summary,new RegExp('^<summary\\b(?=[^>]*id="'+launcher+'")[^>]*>'+title+'[^<]*</summary>'));
  for(const query of [title,...terms]){
   a.equal(exactAnnexSearchRoom(query),id,query);
   a.deepEqual(searchMatchedAnnex(query),{roomId:id,title},query);
   a.deepEqual(searchAtlasWithAttachments(dataset,query),[room],query);
   a.deepEqual([...academy(query).ids],[id],query);
   for(const {id:district} of DISTRICTS){
    a.deepEqual(atlas(query,r=>r.area===district),district===area?[room]:[],query+' Atlas '+district);
    a.deepEqual([...academy(query,district).ids],district===area?[id]:[],query+' Academy '+district);
   }
  }
 }
});

test('M435 whole-phrase aliases do not extend partial, combined or historical room search results',()=>{
 const recent=new Set(recentLaunchers.map(([id])=>id));
 const prior=room=>{
  if(!recent.has(room.id))return room;
  const {searchAliases,...rest}=room;
  return rest;
 };
 const priorAtlas=createAtlasSearchIndex(dataset.map(prior),{lazy:true});
 const nextAtlas=createAtlasSearchIndex(dataset,{lazy:true});
 const byId=new Map(dataset.map(x=>[x.id,x]));
 const oldAcademy=createAtlasSearchIndex(FIELD_STUDIES.map(entry=>({
  ...prior(byId.get(entry.id)??entry),rank:'  ',
 })),{ranked:false,lazy:true});
 const nextAcademy=createAcademyStudyMatcher(FIELD_STUDIES);
 const ids=rooms=>rooms.map(x=>x.id);
 const historical=new Set([...FIELD_STUDIES.flatMap(({id,title})=>[id,title]),
  '键盘','缩编','多谱号','弓','震音','tremolo','open score','mixed clef','phrase','overlap','elision',
  '均值','分布','onset error','error distribution','phrase overlap study',
  'measured tremolo 学院','单音震音 同均值分布','多譜號 keyboard reduction',
  '元音','双元音','英国管','signal detection theory','终止四六','6/8 与 3/4']);
 a.ok(historical.size>445);
 for(const query of historical){
  a.deepEqual(ids(nextAtlas(query)),ids(priorAtlas(query)),query+' Atlas');
  a.deepEqual([...nextAcademy(query).ids],ids(oldAcademy(query)),query+' Academy');
  a.ok(!recent.has(searchMatchedAnnex(query)?.roomId),query+' does not select a recent annex');
 }
 for(const [,,,,title,terms] of recentLaunchers)for(const query of [title,...terms]){
  a.deepEqual(priorAtlas(query),[],query+' prior Atlas');
  a.deepEqual(oldAcademy(query),[],query+' prior Academy');
 }
});

test('new elective signs target the visible summary of an initially closed practice without a separate room',()=>{
 for(const [id,file,launcher,details,title,term] of detailLaunchers){
  const room=dataset.find(x=>x.id===id),route=attachedPractice(room);
  a.deepEqual([route.title,route.launcher,route.href,route.openDirect],[title,launcher,'/'+file+'#'+launcher,undefined]);
  a.equal(FIELD_STUDIES.filter(x=>x.id===id&&x.file===file).length,1);
  a.ok(!FIELD_STUDIES.some(x=>x.id===launcher||x.file===launcher+'.html'));
  a.equal(attachedPractice({...room,file:file+'#'+launcher}),null);
  a.equal(attachedPractice({id:launcher,file}),null);
  const html=text(file);
  const targets=html.match(new RegExp('id="'+launcher+'"','g'));
  a.equal(targets?.length,1);
  const closed=html.match(new RegExp('<details\\b(?=[^>]*id="'+details+'")[^>]*>'));
  a.ok(closed&&!/\s(?:open|hidden|inert)(?:\s|=|>)/.test(closed[0]));
  const summary=html.slice(closed.index+closed[0].length).trimStart();
  a.ok(summary.startsWith('<summary id="'+launcher+'">'+title+' · 选练</summary>'));
  for(const query of [title,term]){
   a.deepEqual(searchAtlasWithAttachments(dataset,query),[room]);
   a.deepEqual(searchMatchedAnnex(query),{roomId:id,title});
  }
 }
 for(const query of ['','元音','horn','换管','english','diphthong extra','英国管 音色','melisma','预现音琴桥'])
  a.equal(searchMatchedAnnex(query),null,query);
});

test('signal decision deep-opens only an authored optional panel within the canonical parent room',()=>{
 const {id,file}=directRoom;
 const routes=attachedPractices(directRoom),route=routes[0];
 a.equal(routes.length,1);
 a.ok(Object.isFrozen(routes)&&Object.isFrozen(route)&&Object.isFrozen(route.aliases));
 a.deepEqual([route.title,route.launcher,route.href,route.openDirect,route.exactTerms],
  ['信号判决台','signal-decision','/masking-control.html#signal-decision',true,true]);
 a.match(route.summary,/^信号检测论选练：/);
 a.equal(FIELD_STUDIES.filter(x=>x.id===id).length,1);
 a.ok(!FIELD_STUDIES.some(x=>x.id===route.launcher||x.file===route.launcher+'.html'));
 const html=text(file),panel=html.match(/<details\b(?=[^>]*id="signal-decision")[^>]*>/g);
 a.equal(panel?.length,1);
 a.ok(!/\s(?:open|hidden|inert)(?:\s|=|>)/.test(panel[0]),'direct annex stays closed by default');
 a.ok(html.slice(html.indexOf(panel[0])+panel[0].length).trimStart().startsWith('<summary id="sd-toggle">'));
 for(const invalid of [
  {id:route.launcher,file},{id:'new-room',file},{id,file:'signal-decision.html'},{id,file:'/'+file},
  {id,file:file+'#'+route.launcher},{id,file:file+'?redirect=1'},{id,file:'https://example.invalid/'+file},
 ]) a.equal(attachedPractice(invalid),null);
 a.equal(attachedPractice({id,file,href:'https://example.invalid/',launcher:'sd-toggle',openDirect:false}),route);
 a.deepEqual(dataset.flatMap(attachedPractices).filter(x=>Object.hasOwn(x,'openDirect')),[route]);
});

test('signal decision attachment aliases are exact, normalized, and cannot displace an ordinary rank',()=>{
 const query='signal decision criterion';
 const exact=['信号判决台','判决门槛','判决准则',query,'  ＳＩＧＮＡＬ ＤＥＣＩＳＩＯＮ ＣＲＩＴＥＲＩＯＮ  '];
 const withoutRoom=dataset.filter(x=>x!==directRoom);
 for(const name of exact){
  a.deepEqual(searchAtlas(dataset,name),[],name);
  a.deepEqual(searchAtlasWithAttachments(dataset,name),[directRoom],name);
  a.deepEqual(searchAtlasWithAttachments(withoutRoom,name),[],name);
 }
 for(const term of ['信号判决','判决','门槛','信号','掩蔽','decision criterion','signal decision','criterion','signal-decision-criterion','判决门槛 台']){
  a.deepEqual(searchAtlasWithAttachments(dataset,term),searchAtlas(dataset,term),term);
 }
 const ordinary=[
  {id:'rank-three',title:query,file:'rank-three.html',rank:3},
  {id:'rank-one',title:query,file:'rank-one.html',rank:1},
 ];
 a.deepEqual(searchAtlasWithAttachments([directRoom,...ordinary],query),ordinary.slice().reverse());
});

test('unregistered, mismatched and caller-controlled URLs cannot add an attached practice',()=>{
 const id='compressor-studio',file='compressor-studio.html';
 for(const value of [null,undefined,0,'compressor-studio',
  {id:'constructor',file},{id:'__proto__',file},{id:'new-room',file},
  {id},{id,file:'shakuhachi-notation-room.html'},{id,file:'/compressor-studio.html'},
  {id,file:file+'#sdc-open'},{id,file:file+'?redirect=1'},
  {id,file:'https://example.invalid/'+file}]){
   a.equal(attachedPractice(value),null);
 }
 a.equal(attachedPractice({id,file,href:'https://example.invalid/',launcher:'sdc-root'}).href,'/compressor-studio.html#sdc-open');
});

test('fallback aliases point to existing parent objects without replacing ordinary results, names or rank',()=>{
 const saved=dataset.map(room=>({...room}));
 for(const [id,[,,,title,aliases]] of Object.entries(expected)){
  for(const name of [title,...aliases]){
   a.deepEqual(searchAtlasWithAttachments(dataset,name).map(r=>r.id),[id],name);
   const empty=dataset.filter(r=>r.id!==id);
   a.deepEqual(searchAtlasWithAttachments(empty,name),[]);
  }
 }
 for(const term of ['', '和声','指挥','数字低音','第一','合唱','跑道','听写','箏','音乐','压缩','尺八','声部','不是一个课']){
  a.deepEqual(searchAtlasWithAttachments(dataset,term),searchAtlas(dataset,term),term);
 }
 a.deepEqual(dataset,saved);
});

test('additional practice launchers have their exact element type; brass has two and one room record',()=>{
 const brass=dataset.find(r=>r.id==='trumpet-lip-slur-atelier');
 a.equal(FIELD_STUDIES.filter(r=>r.id===brass.id).length,1);
 a.deepEqual(attachedPractices(brass).map(x=>x.launcher),['btb-open','tmb-open']);
 a.ok(Object.isFrozen(attachedPractices(brass)));
 a.deepEqual(attachedPractices({...brass,file:'brass-breath-studio.html'}),[]);
 a.deepEqual(attachedPractices({id:'btb-root',file:brass.file}),[]);
 for(const [id,file,launcher,root,tag,title,aliases] of added){
  const room=dataset.find(x=>x.id===id),routes=attachedPractices(room),route=routes.find(x=>x.launcher===launcher);
  a.equal(route.href,'/'+file+'#'+launcher);a.equal(route.title,title);a.ok(Object.isFrozen(route));
  a.deepEqual(attachedPractices({...room,file:file+'#'+launcher}),[]);
  a.deepEqual(attachedPractices({...room,href:'https://example.invalid/',launcher:'tmb-root'}),routes);
  const h=text(file),b=h.match(new RegExp('<button\\b(?=[^>]*id="'+launcher+'")[^>]+>'))?.[0];
  const rootNode=h.match(new RegExp('<'+tag+'\\b(?=[^>]*id="'+root+'")[^>]+>'))?.[0];
  a.ok(b&&rootNode&&h.indexOf(b)<h.indexOf(rootNode));a.ok(b.includes('type="button"'));
  a.ok(b.includes('aria-expanded="false"'));a.ok(b.includes('aria-controls="'+root+'"'));
  a.ok(/\shidden\b/.test(rootNode));a.ok(!/\s(?:disabled|hidden|inert)\b/.test(b));
  for(const phrase of [title,...aliases])a.deepEqual(searchAtlasWithAttachments(dataset,phrase),[room],phrase);
 }
 for(const phrase of ['铜管','小号','六八拍','分音','滑音','弱音器','盲听','接缝']){
  a.deepEqual(searchAtlasWithAttachments(dataset,phrase),searchAtlas(dataset,phrase),phrase);
 }
});

test('anticipation bridge is an exact launcher-only attachment, not an extra room or an ordinary ranked result',()=>{
 const id='functional-keyboard',file='functional-keyboard.html',phrase='anticipation bridge';
 const room=dataset.find(x=>x.id===id),routes=attachedPractices(room),route=routes[0];
 a.equal(routes.length,1);
 a.ok(Object.isFrozen(routes)&&Object.isFrozen(route)&&Object.isFrozen(route.aliases));
 a.deepEqual([route.title,route.launcher,route.href,route.exactTerms,route.openDirect],
  ['预现音琴桥','fka-open','/functional-keyboard.html#fka-open',true,undefined]);
 a.equal(FIELD_STUDIES.filter(x=>x.id===id).length,1);
 a.ok(!FIELD_STUDIES.some(x=>x.id==='anticipation-bridge'||x.file==='anticipation-bridge.html'));
 a.equal(attachedPractice({id,file,href:'https://example.invalid/',launcher:'fka-exercise',openDirect:true}),route);
 for(const value of [file+'#fka-exercise',file+'?practice=fka-open','/functional-keyboard.html','masking-control.html'])
  a.equal(attachedPractice({id,file:value}),null);
 for(const query of [route.title,phrase,'  ＡＮＴＩＣＩＰＡＴＩＯＮ ＢＲＩＤＧＥ  ']){
  a.deepEqual(searchAtlas(dataset,query),[],query);
  a.deepEqual(searchAtlasWithAttachments(dataset,query),[room],query);
  a.deepEqual(searchAtlasWithAttachments(dataset.filter(x=>x!==room),query),[],query);
 }
 for(const query of ['预现音 琴桥','anticipation-bridge','anticipation bridge exercise','bridge'])
  a.deepEqual(searchAtlasWithAttachments(dataset,query),searchAtlas(dataset,query),query);
 const ordinary=[
  {id:'annex-ordinary-three',title:phrase,file:'ordinary-three.html',rank:3},
  {id:'annex-ordinary-one',title:phrase,file:'ordinary-one.html',rank:1},
 ];
 a.deepEqual(searchAtlasWithAttachments([room,...ordinary],phrase),ordinary.slice().reverse());
});
