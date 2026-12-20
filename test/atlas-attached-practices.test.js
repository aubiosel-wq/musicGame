import test from 'node:test';
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {atlasRooms,searchAtlas} from '../src/learning-atlas-model.js';
import {attachedPractice,searchAtlasWithAttachments} from '../src/atlas-attached-practices.js';

const expected={
 'foreground-reduction-desk':['foreground-reduction-desk.html','nvl-open','nvl-root','声部层级连线台',['层级连线','邻音组']],
 'figured-bass-workshop':['figured-bass-workshop.html','obf-open','obf-root','自由上声数字低音台',['无给定高声部','自由上声']],
 'shakuhachi-notation-room':['shakuhachi-notation-room.html','spg-open','spg-root','尺八音高姿态台',['ＭＥＲＩ','カリ']],
 'compressor-studio':['compressor-studio.html','sdc-open','sdc-root','外部侧链避让台',['侧链','ducking']],
};
const text=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const dataset=atlasRooms(FIELD_STUDIES);

test('attach only to four existing parent room tuples and arrive at their unique real collapsed launcher',()=>{
 a.equal(FIELD_STUDIES.filter(x=>x.id==='learning-atlas').length,1);
 a.equal(dataset.length,FIELD_STUDIES.length-1);
 a.deepEqual(dataset.filter(attachedPractice).map(x=>x.id).sort(),Object.keys(expected).sort());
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
