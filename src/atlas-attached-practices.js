// Attached practices are doors inside existing rooms, not field study records.
import {exactAnnexSearchRoom, PRODUCTION_ANNEX_TITLES, productionAnnexSearchCaption, searchAtlas} from './learning-atlas-model.js';

const {dualClock,hybridPackage,hybridReceiving}=PRODUCTION_ANNEX_TITLES;

const item=(file,launcher,title,summary,aliases)=>Object.freeze({
 file,launcher,title,summary,href:'/'+file+'#'+launcher,aliases:Object.freeze(aliases),
});
const precise=itemArgs=>Object.freeze({...item(...itemArgs),exactTerms:true});
const directory=Object.freeze({
 'foreground-reduction-desk':Object.freeze([item('foreground-reduction-desk.html','nvl-open','声部层级连线台',
  '不改原谱或实际声音，给上声经过组和低音邻音组标出各自层级与归属。',['层级连线','声部层级','邻音组','经过组'])]),
 'figured-bass-workshop':Object.freeze([item('figured-bass-workshop.html','obf-open','自由上声数字低音台',
  '只给低音和数字，自己写全三条上方声部，再核对它们如何进行。',['无给定高声部','无给定高声部的数字低音','开放数字低音','自由上声'])]),
 'shakuhachi-notation-room':Object.freeze([item('shakuhachi-notation-room.html','spg-open','尺八音高姿态台',
  '固定基本指位，在持续音里写相对升降与回程，再与中途重新起音对照。',['meri','kari','メリ','カリ','尺八姿态','尺八升降'])]),
 'compressor-studio':Object.freeze([item('compressor-studio.html','sdc-open','外部侧链避让台',
  '让独立控制轨给固定前景让位，核对实际混音的避让时段和恢复。',['侧链','外部侧链','ducking','sidechain','外部键控'])]),
 'functional-keyboard':Object.freeze([precise(['functional-keyboard.html','fka-open','预现音琴桥',
  '把下一和弦的音提前写入，比较换和弦时同音重弹、持续与只在边界起音。',['anticipation bridge']])]),
 'masking-control':Object.freeze([Object.freeze({
  ...precise(['masking-control.html','signal-decision','信号判决台',
   '信号检测论选练：在同一批证物上比较判决门槛，分别核对漏报、误报及其代价。',['判决门槛','判决准则','signal decision criterion']]),
  openDirect:true,
 })]),
 'compound-tide':Object.freeze([precise(['compound-tide.html','ct-blind-open','听组法对照',
  '同旋律、同细分，盲听两种大拍分组并标出拍头。',['盲听组法','盲听组法对照','六格分组盲听','6/8与3/4','6/8 与 3/4','六八拍与四分之三拍']])]),
 'lyric-prosody-stage':Object.freeze([precise(['lyric-prosody-stage.html','edt-entry','双元音尾滑音轨',
  '同一字跨过换音点，保留主元音，直到尾部才滑向第二元音。',[]])]),
 'reed-clef-rehearsal':Object.freeze([precise(['reed-clef-rehearsal.html','rhh-entry','双簧换管桥',
  '在休止内从双簧管换到英国管，同时核对移调后的记谱与实音。',[]])]),
 'two-hand-lab':Object.freeze([precise(['two-hand-lab.html','osk-entry','多谱号键盘缩编台',
  '按谱号与实际八度把总谱缩编到两手，保留结构性内声并检查每手跨度。',[]])]),
 'bowing-rail-studio':Object.freeze([precise(['bowing-rail-studio.html','btr-open','单音震音接力台',
  '在同一个音的弓轨区分按细分换向和自由维持，同时守住乐句接点。',[]])]),
 'cadence-workshop':Object.freeze([precise(['cadence-workshop.html','phg-open','乐句共享接点台',
  '沿旋律与伴奏两轨比较前句收束与后句开始是一音两用还是落在不同起点。',[]])]),
 'listening-experiment':Object.freeze([precise(['listening-experiment.html','ld-open','同均值分布台',
  '在两条立体轨道核对虚构的起音误差样本，比较同一均值下的达阈次数。',[]])]),
 's06-production-handoff':Object.freeze([precise(['s06-production-handoff.html','odh-open','原创制作三站',
  `门牌只定位加录交班台。核对通过后，可接回声派送再交付同原点分轨；也可用同一份当前交班单依次进入 ${dualClock}、${hybridPackage}、${hybridReceiving}。收件以当前封包核对通过为前提，不必先下载 ZIP。`,[]])]),
 'trumpet-lip-slur-atelier':Object.freeze([
  precise(['trumpet-lip-slur-atelier.html','btb-open','铜管连接对照桥',
   '听滑音、换分音与重起，分别辨管路与起音。',['铜管接法对照','管路与分音','接缝重起','铜管包络对照']]),
  precise(['trumpet-lip-slur-atelier.html','tmb-open','小号弱音器准备台',
   '在休止内换弱音器，守住下一次合奏入口。',['弱音器换装','休止内换弱音器','弱音器准备提示']]),
 ]),
});
const none=Object.freeze([]);
export function attachedPractices(room){
 if(!room||typeof room!=='object'||typeof room.id!=='string'||!Object.hasOwn(directory,room.id))return none;
 const practices=directory[room.id];
 return room.file===practices[0].file?practices:none;
}
export const attachedPractice=room=>attachedPractices(room)[0]??null;
// Result captions use the same whole-query rule as both room searches.
export function searchMatchedAnnex(query){
 const roomId=exactAnnexSearchRoom(query),practice=directory[roomId]?.[0];
 if(!practice)return null;
 return {roomId,title:(roomId==='s06-production-handoff'?productionAnnexSearchCaption(query):null)??practice.title};
}
const normalize=value=>value.normalize('NFKC').toLocaleLowerCase('en-US').trim();
export function searchAtlasWithAttachments(rooms,query){
 const ordinary=searchAtlas(rooms,query);
 // Preserve even broad-keyword matches and their rank. A new annex is
 // located only by an exact whole phrase when the ordinary search is empty.
 if(ordinary.length||typeof query!=='string')return ordinary;
 const needle=normalize(query);
 if(needle.length<2||needle.length>120)return ordinary;
 return rooms.filter(room=>attachedPractices(room).some(p=>[p.title,...p.aliases]
  .some(term=>p.exactTerms?normalize(term)===needle:normalize(term).includes(needle))));
}
