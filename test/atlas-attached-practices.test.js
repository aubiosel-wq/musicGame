import test from 'node:test';
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {atlasRooms,searchAtlas} from '../src/learning-atlas-model.js';
import {attachedPractice,attachedPractices,searchAtlasWithAttachments} from '../src/atlas-attached-practices.js';

const expected={
 'foreground-reduction-desk':['foreground-reduction-desk.html','nvl-open','nvl-root','声部层级连线台',['层级连线','邻音组']],
 'figured-bass-workshop':['figured-bass-workshop.html','obf-open','obf-root','自由上声数字低音台',['无给定高声部','自由上声']],
 'shakuhachi-notation-room':['shakuhachi-notation-room.html','spg-open','spg-root','尺八音高姿态台',['ＭＥＲＩ','カリ']],
 'compressor-studio':['compressor-studio.html','sdc-open','sdc-root','外部侧链避让台',['侧链','ducking']],
};
const added=[
 ['compound-tide','compound-tide.html','ct-blind-open','ctb-root','section','听组法对照',['盲听组法','６／８与３／４','6/8 与 3/4']],
 ['trumpet-lip-slur-atelier','trumpet-lip-slur-atelier.html','btb-open','btb-root','main','铜管连接对照桥',['铜管接法对照','管路与分音','接缝重起']],
 ['trumpet-lip-slur-atelier','trumpet-lip-slur-atelier.html','tmb-open','tmb-root','main','小号弱音器准备台',['弱音器换装','休止内换弱音器','弱音器准备提示']],
];
const text=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const dataset=atlasRooms(FIELD_STUDIES);

test('preserve four legacy routes and only link to known existing parent rooms',()=>{
 a.equal(FIELD_STUDIES.filter(x=>x.id==='learning-atlas').length,1);
 a.equal(dataset.length,FIELD_STUDIES.length-1);
 a.deepEqual(dataset.filter(attachedPractice).map(x=>x.id).sort(),[...Object.keys(expected),...new Set(added.map(x=>x[0]))].sort());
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

test('three new practice launchers have their exact element type; brass has two and one room record',()=>{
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
