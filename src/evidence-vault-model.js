// These archives are deliberately invented. Dates and provenance are game facts,
// not an account of a historical performance. Sound is original synthetic audio.
const doc=(id,type,group,title,date,origin,excerpt)=>Object.freeze({id,type,group,title,date,origin,excerpt});
const clue=(id,label)=>Object.freeze({id,label});
const score=(pitches,starts,span)=>Object.freeze({pitches:Object.freeze(pitches),starts:Object.freeze(starts),span:Object.freeze(span)});
const dossiers={
 harbor:{
  id:'harbor',title:'雨港夜场：最后几音真的放慢？', event:'1908-05-09 虚构「雨港夜场」排练',
  question:'能否支持这个结论：留下这段录音的那一遍，结尾的音间间隔变宽了？',
  coach:'先以耳朵定位变化，再用另一名同场听者的原始记录互证。节目单能说明安排，不能说明发生了什么。',
  rightAudio:'h-reel',marks:[1.65,2.62],rightDetail:'slower',rightSupport:['h-log','h-letter'],rightRole:'witness',
  limits:['one','medium'],duration:4.10,
  options:[clue('slower','后段起音间距变长'),clue('louder','后段起音间距不变，主要是变响'),clue('pitch','后段全部移高一个八度')],
  restrictions:[clue('one','只能说明这次有记录的演奏，不能外推到所有演出。'),clue('medium','合成卷筒练习只提供这段可听线索，不能重建所有音色与绝对历史速度。'),clue('none','两份文字一致，就能确定同一作品所有演出都放慢。'),clue('intent','录音能证明作者本人一直要求这样演奏。')],
  candidates:[
   doc('h-reel','audio',0,'排练留声卷筒','1908-05-09','随场录制，虚构的原始记录；练习音频为本游戏合成。','标签注明是当晚第二遍，不是初排或公演录音。'),
   doc('h-rebuild','audio',0,'博物馆节拍重建','1978-02-14','展陈人员按后来印刷谱重奏；不是现场录音。','编目说明只为介绍旋律，演奏速度按展陈方便选择。'),
   doc('h-log','text',1,'舞监当场计事簿','1908-05-09','舞监独立听写，没有复制录音或报纸。','第二遍收句时，最后几音之间隔得比前段更开。'),
   doc('h-program','text',1,'当晚节目单','1908-05-08','会前印发；是安排的同年代原件。','公开曲序将该段列为第四项；未记载实际响起的速度。'),
   doc('h-letter','text',2,'观众散场便笺','1908-05-09','在场观众当晚记下，独立于后台账簿。','我听的是台上第二遍，快走了一段，结尾等每个音更久。'),
   doc('h-essay','text',2,'四十年后回忆录摘抄','1948-08-19','作者未在场，引用后来找到的节目单。','这一作品一向应该安静收束；听说雨港也是如此。'),
  ],
  music:{
   'h-reel':score([60,62,65,64,67,65,62,60],[0,.34,.68,1.02,1.36,1.88,2.50,3.24],[.22,.22,.22,.22,.30,.37,.43,.57]),
   'h-rebuild':score([60,62,65,64,67,65,62,60],[0,.44,.88,1.32,1.76,2.20,2.64,3.08],[.24,.24,.24,.24,.24,.24,.24,.40]),
  },
 },
 glass:{
  id:'glass',title:'玻璃厅校勘：后半句的连线',event:'1916-11-17 虚构「玻璃厅联排」',
  question:'能否支持这个结论：这次联排录音的后半句出现明显的音尾间隙，而不是全段连奏？',
  coach:'',
  rightAudio:'g-cylinder',marks:[1.90,2.89],rightDetail:'gaps',rightSupport:['g-report','g-note'],rightRole:'witness',
  limits:['one','cause'],duration:4.25,
  options:[clue('gaps','后半句音尾变短，音与音间出现间隙'),clue('faster','后半句之间的节拍加快，音尾仍连贯'),clue('louder','只有音量变化，音尾不变')],
  restrictions:[clue('one','只限定这次有记录的联排，不能据此断定初版或其他演出。'),clue('cause','间隙是可听事实，不能仅凭它确定演奏者用了哪种具体运弓动作。'),clue('copyright','见到一张同期票据就能确定了作者指示。'),clue('all','任何后来校订版本都证明旧录音与原谱完全相同。')],
  candidates:[
   doc('g-cylinder','audio',0,'联排滚筒录音','1916-11-17','原场模拟，标签注明是当天小型联排。','编目只标出段落顺序，没有填入奏法分类。'),
   doc('g-demo','audio',0,'校订课教学音带','1965-01-21','课堂按现代校订谱重录；不是联排现场。','教师用等长的连奏播出同一旋律以解释新版。'),
   doc('g-report','text',1,'次晨排练巡场报告','1916-11-18','巡场员亲自在场，独立于录音收集。','第三组进入后听到短促的收尾，音与音之间留有小空隙。'),
   doc('g-facsimile','text',1,'校样连线页','1916-11-07','付印前校样，早于演奏；对出版计划是同期材料。','后半句连线仍在，但没有演奏证人在页边登记实际奏法。'),
   doc('g-note','text',2,'客席笔记本','1916-11-17','现场访客记耳闻，未使用录音或巡场报告。','后一组的音尾并未接到下一音；我标了四次听得出来的小间隙。'),
   doc('g-article','text',2,'策展手册段落','1986-03-03','编者按 1965 教学音带撰写，不是现场见证。','录音资料所示，后半句可能像新版校订一样连贯。'),
  ],
  music:{
   'g-cylinder':score([67,65,64,60,62,65,64,60],[0,.45,.88,1.31,1.92,2.34,2.76,3.18],[.40,.39,.39,.44,.13,.13,.13,.14]),
   'g-demo':score([67,65,64,60,62,65,64,60],[0,.45,.88,1.31,1.92,2.34,2.76,3.18],[.40,.39,.39,.44,.39,.39,.39,.48]),
  },
 },
};
for(const item of Object.values(dossiers)){
 for(const key of ['marks','rightSupport','limits','options','restrictions','candidates','music'])Object.freeze(item[key]);
 Object.freeze(item);
}
export const DOSSIERS=Object.freeze(dossiers);
export const ROLES=Object.freeze([
 clue('witness','同场/同期的直接见证，与该录音独立'),
 clue('plan','会前安排或校样，不能确定实际演奏'),
 clue('derivative','事后转述、整理或重制，不能取代现场见证'),
]);
export const CHECKS=Object.freeze({
 trace:'证据链引用了针对这次演奏的原始声音记录',
 mark:'标记落在这段录音可以辨认的变化区间',
 detail:'听觉注释准确辨认了变化类别',
 independent:'使用同场独立见证，并正确判断它在这条证据链中的作用',
 limitation:'保留对证据范围或可推断内容的适当限制',
});
export function gradeDossier(packet,response) {
 const trace=response.audio===packet.rightAudio;
 const inWindow=Number.isFinite(response.mark)&&response.mark>=packet.marks[0]&&response.mark<=packet.marks[1];
 const checks=[
  {id:'trace',pass:trace},
  {id:'mark',pass:trace&&response.markSource===response.audio&&inWindow},
  {id:'detail',pass:response.detail===packet.rightDetail},
  {id:'independent',pass:packet.rightSupport.includes(response.support)&&response.role===packet.rightRole},
  {id:'limitation',pass:packet.limits.includes(response.limit)},
 ];
 return {checks,pass:checks.every(c=>c.pass)};
}
export function normalizeCursor(time,duration) {
 return Number.isFinite(time)?Math.min(duration,Math.max(0,Math.round(time*20)/20)):0;
}
export function archiveAudio(packet,id,sampleRate) {
 const material=packet.music[id];
 if(!material||!Number.isFinite(sampleRate)||sampleRate<1000) return null;
 const f=(m)=>440*2**((m-69)/12),data=new Float32Array(Math.ceil(packet.duration*sampleRate));
 for(const [index,start] of material.starts.entries()){
  const pitch=f(material.pitches[index]),dur=material.span[index];
  const first=Math.floor(start*sampleRate),span=Math.ceil(dur*sampleRate);
  for(let i=0;i<span&&first+i<data.length;i++){
   const t=i/sampleRate, a=pitch*t*Math.PI*2;
   const envelope=(1-Math.exp(-t*220))*Math.min(1,Math.max(0,dur-t)*46);
   data[first+i]=envelope*(.54*Math.sin(a)+.16*Math.sin(2*a)+.06*Math.sin(3*a));
  }
 }
 return data;
}
