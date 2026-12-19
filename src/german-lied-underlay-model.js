// Word stress and stage lyric anchors are separate written evidence—not sound recognition.
// Sydney 2026 outline, week 4 / Translation & Recitation: https://www.sydney.edu.au/units/VSAO1212/2026-S1C-ND-SC
// Guide: Schubert / Schober, An die Musik D547, C.F. Peters (Band I), through Mutopia-2007/09/07-1001.
// https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1001 (Peters attribution, public domain).
// PDF p.1, vocal line mm. 3–4 only, stopping just before "in"; no engraving or accompaniment copied.
const freeze=v=>{
  if(v&&typeof v==='object'&&!Object.isFrozen(v)){
    Object.values(v).forEach(freeze);Object.freeze(v);
  }
  return v;
};
const word=(id,text,gloss,syllables)=>({id,text,gloss,stressRequired:syllables.length>1,
  syllables:syllables.map((text,i)=>({id:id+'-'+i,text}))});
const slots=rows=>rows.map(([at,end,midi,extra={ }],i)=>({id:'n'+i,at,end,midi,attack:true,...extra}));
const studies=freeze({
  guide:{
    id:'guide',title:'舒伯特《致音乐》开头',language:'de',meter:2,meterDenominator:2,
    meterLabel:'2/2',beatTicks:4,tickMs:216,tickCount:14,firstMeasure:3,key:'D 大调',
    source:{kind:'historical-vocal-extract',label:'舒伯特 / 舍伯《致音乐》D 547',edition:'C.F. Peters Band I，经 Mutopia-2007/09/07-1001 核对',
      url:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1001',
      scoreUrl:'https://www.mutopiaproject.org/ftp/SchubertF/D547/AnDieMusik/AnDieMusik-a4.pdf',
      location:'第 1 页，第一节声乐旋律第 3–4 小节，至「Kunst」结束；不含紧接的「in」',
      license:'Mutopia 标注公版；独立录入时位与音高，无扫描图、录音或钢琴伴奏'},
    words:[word('du','Du','你',['Du']),word('holde','holde','亲爱的／可爱的',['hol','de']),word('kunst','Kunst','艺术',['Kunst'])],
    noteSlots:slots([[2,4,69],[4,6,74],[6,8,74],[8,14,66]]),
    phraseChoices:[
      {id:'address',label:'在 Kunst 的称呼到达处略作收束',text:'把「Du holde Kunst」作为开头的称呼。听现场里词尾是否仍清楚，是否无意切断后面的 in。'},
      {id:'forward',label:'让称呼保持气息并准备接下来的 in',text:'让句法从称呼连到下一分句，不改 holde 的词重音。由教师比较清晰度与长线条。'},
    ],
  },
  transfer:{
    id:'transfer',title:'原创新谱：Musik klingt heute',language:'de',meter:3,meterDenominator:4,
    meterLabel:'3/4',beatTicks:2,tickMs:285,tickCount:12,firstMeasure:1,key:'F 大调音域',
    source:{kind:'original-transfer',label:'为本关原创词句与声乐节奏',edition:'原创新稿',url:null,scoreUrl:null,
      location:'两小节，独立判断词重音与谱面时值',license:'不是舒伯特异版或改词版'},
    words:[word('musik','Musik','音乐',['Mu','sik']),word('klingt','klingt','响起',['klingt']),word('heute','heute','今天',['heu','te'])],
    noteSlots:slots([[0,3,65],[3,4,67],[4,6,69],[6,8,67],[8,9,67,{attack:false,tieFrom:'n3'}],[9,11,65]]),
    phraseChoices:[
      {id:'address',label:'把表情方向给向声音：Musik klingt',text:'把动词作为小乐句方向，但固定保留 Musik 的词重音。请用实际发声和教师一起复核。'},
      {id:'forward',label:'把表情方向留给时间：heute',text:'让时间词成为乐句的表达焦点，同时保留该词的常规词重音。请现场比较是否使语义更清楚。'},
    ],
  },
});
const solution=freeze({
  guide:{underlay:['du-0','holde-0','holde-1','kunst-0'],stresses:[null,{syllableId:'holde-0',slotId:'n1'},null]},
  transfer:{underlay:['musik-0','musik-1','klingt-0','heute-0','hold','heute-1'],
    stresses:[{syllableId:'musik-1',slotId:'n1'},null,{syllableId:'heute-0',slotId:'n3'}]},
});
const obj=(v,fields)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(x=>Object.hasOwn(v,x));
const dense=(arr,size)=>Array.isArray(arr)&&arr.length===size&&Array.from({length:size},(_,i)=>i).every(i=>Object.hasOwn(arr,i));
const idsOf=c=>c.words.flatMap(w=>w.syllables.map(s=>s.id));
function get(study){
  if(!Object.hasOwn(studies,study))throw new TypeError('Unknown Lied underlay study');
  return studies[study];
}
export function getStudy(study){
  const c=get(study);return freeze({...c,durationMs:c.tickMs*c.tickCount});
}
export function emptyDraft(study){
  const c=get(study);
  return freeze({study:c.id,underlay:c.noteSlots.map(()=>null),stresses:c.words.map(()=>null),phrase:null});
}
function validStress(c,w,value){
  if(value===null)return true;
  return w.stressRequired&&obj(value,['syllableId','slotId'])&&w.syllables.some(s=>s.id===value.syllableId)&&
   c.noteSlots.some(n=>n.id===value.slotId);
}
function valid(c,d){
  return obj(d,['study','underlay','stresses','phrase'])&&d.study===c.id&&
   dense(d.underlay,c.noteSlots.length)&&dense(d.stresses,c.words.length)&&
   d.underlay.every(v=>v===null||v==='hold'||idsOf(c).includes(v))&&
   d.stresses.every((v,i)=>validStress(c,c.words[i],v))&&
   (d.phrase===null||c.phraseChoices.some(p=>p.id===d.phrase));
}
export function update(study,draft,change){
  const c=get(study);
  if(!valid(c,draft))return emptyDraft(study);
  if(!change||!['underlay','stress','phrase'].includes(change.kind)||!Object.hasOwn(change,'value'))return draft;
  const {kind,index,value}=change;
  let d;
  if(kind==='phrase')d={...draft,phrase:value};
  else if(kind==='underlay'&&Number.isInteger(index)&&index>=0&&index<c.noteSlots.length)
    d={...draft,underlay:draft.underlay.map((x,i)=>i===index?value:x)};
  else if(kind==='stress'&&Number.isInteger(index)&&index>=0&&index<c.words.length){
    if(!validStress(c,c.words[index],value))return draft;
    const entry=value===null?null:{syllableId:value.syllableId,slotId:value.slotId};
    d={...draft,stresses:draft.stresses.map((x,i)=>i===index?entry:x)};
  }else return draft;
  return valid(c,d)&&JSON.stringify(d)!==JSON.stringify(draft)?freeze(d):draft;
}
export function grade(study,draft){
  const c=get(study),integrity=valid(c,draft),d=integrity?draft:emptyDraft(study),expected=solution[study];
  const underlay=d.underlay.map((v,i)=>v===expected.underlay[i]);
  const stresses=d.stresses.map((value,i)=>{
    const e=expected.stresses[i],required=e!==null,assigned=value!==null;
    const lexical=!required||value?.syllableId===e.syllableId;
    const anchor=!required||value?.slotId===e.slotId;
    return {required,assigned,lexical,anchor,correct:lexical&&anchor};
  });
  const picked=c.phraseChoices.find(p=>p.id===d.phrase);
  return freeze({integrity,pass:integrity&&underlay.every(Boolean)&&stresses.every(v=>v.correct),
    underlay,stresses,phrase:{text:picked?.text??'任选一个提示与老师试唱，说明它如何改变句意。此处不评分。',teacherOnly:true,automaticGrade:null},
    scope:'written-underlay-and-lexical-stress-anchor',
    hearingMeasured:false,pronunciationMeasured:false});
}
export function auditionPlan(study,draft,{mode='reference'}={}){
  const c=get(study);
  if(!valid(c,draft)||!['reference','annotation'].includes(mode))throw TypeError('Invalid Lied timing audition');
  const seconds=c.tickMs*c.tickCount/1000;
  const timed=(id,line,from,to,midi,gain)=>({id,line,from,to,midi,hz:440*2**((midi-69)/12),gain,
    start:from*c.tickMs/1000,end:to*c.tickMs/1000});
  const frames=c.noteSlots.filter(n=>n.attack).map(n=>timed(n.id,'score',n.at,
    c.noteSlots.find(t=>!t.attack&&t.tieFrom===n.id)?.end??n.end,n.midi,.125));
  const marker=(id,slot,pitch,gain)=>timed(id,'mark',slot.at,Math.min(slot.at+.35,c.tickCount),pitch,gain);
  if(mode==='annotation'){
    draft.underlay.forEach((v,i)=>{
      if(v&&v!=='hold'){
        const n=c.noteSlots[i];frames.push(marker('underlay-'+n.id,n,88,.093));
      }
    });
    draft.stresses.forEach((v,i)=>{
      if(v){const n=c.noteSlots.find(x=>x.id===v.slotId);frames.push(marker('stress-'+c.words[i].id,n,91,.105));}
    });
  }
  frames.sort((a,b)=>a.from-b.from||a.id.localeCompare(b.id));
  return freeze({seconds,events:frames,scope:'synthetic-nonvocal-timing-reference',pronunciationMeasured:false});
}
