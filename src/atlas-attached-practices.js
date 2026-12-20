// Attached practices are doors inside existing rooms, not field study records.
import {searchAtlas} from './learning-atlas-model.js';

const item=(file,launcher,title,summary,aliases)=>Object.freeze({
 file,launcher,title,summary,href:'/'+file+'#'+launcher,aliases:Object.freeze(aliases),
});
const directory=Object.freeze({
 'foreground-reduction-desk':item('foreground-reduction-desk.html','nvl-open','声部层级连线台',
  '不改原谱或实际声音，给上声经过组和低音邻音组标出各自层级与归属。',['层级连线','声部层级','邻音组','经过组']),
 'figured-bass-workshop':item('figured-bass-workshop.html','obf-open','自由上声数字低音台',
  '只给低音和数字，自己写全三条上方声部，再核对它们如何进行。',['无给定高声部','无给定高声部的数字低音','开放数字低音','自由上声']),
 'shakuhachi-notation-room':item('shakuhachi-notation-room.html','spg-open','尺八音高姿态台',
  '固定基本指位，在持续音里写相对升降与回程，再与中途重新起音对照。',['meri','kari','メリ','カリ','尺八姿态','尺八升降']),
 'compressor-studio':item('compressor-studio.html','sdc-open','外部侧链避让台',
  '让独立控制轨给固定前景让位，核对实际混音的避让时段和恢复。',['侧链','外部侧链','ducking','sidechain','外部键控']),
});
export function attachedPractice(room){
 if(!room||typeof room!=='object'||typeof room.id!=='string'||!Object.hasOwn(directory,room.id))return null;
 const practice=directory[room.id];
 return room.file===practice.file?practice:null;
}
const normalize=value=>value.normalize('NFKC').toLocaleLowerCase('en-US').trim();
export function searchAtlasWithAttachments(rooms,query){
 const ordinary=searchAtlas(rooms,query);
 // Preserve every pre-existing result and its order. Annex terms serve only
 // as a fallback to the existing parent room, never as a new catalog item.
 if(ordinary.length||typeof query!=='string')return ordinary;
 const needle=normalize(query);
 if(needle.length<2||needle.length>120)return ordinary;
 return rooms.filter(room=>{
  const practice=attachedPractice(room);
  return practice&&[practice.title,...practice.aliases].some(term=>normalize(term).includes(needle));
 });
}
