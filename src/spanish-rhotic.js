import { auditionPlan, emptyDraft, getStudy, grade, update } from './spanish-rhotic-model.js';
import { playSpanishRhotic } from './spanish-rhotic-audio.js';
import { createSpanishRhoticScene } from './spanish-rhotic-scene.js';

const el=id=>document.getElementById('sr-'+id);
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const scenarios=['guide','transfer'];
const words={tap:'a',trill:'b'};
const stations={word:{name:'词牌席',field:'category',choice:'kind'},contacts:{name:'接触舱',field:'pattern',choice:'pattern'},anchor:{name:'元音谱灯',field:'onsetMs',choice:'vowel'}};
const descriptions={
  word:'只比较这里两个元音之间的 r。先读词牌，再决定是一次轻触，还是反复颤动。',
  contacts:'选一组接触，观察接触中间是否重新打开。一次拖长和数次分开的接触不是同一件事。',
  anchor:'伴奏时点固定。对照谱上的第二个元音，另外记录它的落点，不让接触改变节拍。',
};
const scopeLabels={reference:'本词参照',draft:'本词排练稿',accompaniment:'伴奏'};
const initialAudio='点试听才发声。';
const fresh=id=>({study:getStudy(id),word:'tap',station:'word',draft:emptyDraft(id),submission:null,first:null,heard:0,draftHeard:{tap:false,trill:false}});
const states=new Map(scenarios.map(id=>[id,fresh(id)]));
let caseId='guide',context=null,active=null,epoch=0,transportState='idle';
const current=()=>states.get(caseId);
const busy=()=>transportState==='starting'||transportState==='playing';
const scene=createSpanishRhoticScene(el('stage'),{
  choose:selectStation,
  onMode(available){el('fallback').hidden=available;},
});

for(const id of scenarios)el(id).addEventListener('click',()=>selectCase(id));
for(const [take,id] of Object.entries(words))el(id).addEventListener('click',()=>selectWord(take));
for(const [id,{field,choice}] of Object.entries(stations)){
  el(id).addEventListener('click',()=>selectStation(id));
  const select=el('choice-'+choice);
  select.addEventListener('change',()=>{
    const state=current(),take=state.word;
    if(state.station!==id)return;
    const raw=select.value,value=raw===''?null:field==='onsetMs'?Number(raw):raw;
    if(state.draft.takes[take][field]===value)return;
    const draft=update(caseId,state.draft,{take,field,value});
    if(draft.takes[take][field]!==value)return;
    interrupt('已修改排练稿，旧试听不算本稿完成。');
    state.draft=draft;state.submission=null;state.draftHeard[take]=false;
    render();
    if(!busy()&&el('audio').dataset.scope==='draft'&&transportState==='ended')transport('idle',initialAudio);
  });
}
for(const scope of Object.keys(scopeLabels))el('play-'+scope).addEventListener('click',()=>listen(scope));
el('stop').addEventListener('click',()=>interrupt('已停止，未记为完整试听。'));
el('assess').addEventListener('click',()=>{
  const state=current(),result=grade(caseId,state.draft);
  state.submission=result;
  if(result.complete)state.first??=result;
  renderReceipt();
});
el('reset').addEventListener('click',()=>{
  interrupt('排练稿已清空。');
  states.set(caseId,fresh(caseId));
  el('hint').open=false;
  transport('idle',initialAudio);
  render();
});
addEventListener('pagehide',()=>interrupt('已离开，试听中止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)interrupt('页面已隐藏，试听中止。');
});

function selectCase(id){
  if(id===caseId||!states.has(id))return;
  interrupt('切换曲例，试听中止。');
  caseId=id;
  el('hint').open=false;
  transport('idle',initialAudio);
  render();
}
function selectWord(id){
  const state=current();
  if(id===state.word||!Object.hasOwn(words,id))return;
  interrupt('切换词牌，试听中止。');
  state.word=id;
  transport('idle',initialAudio);
  render();
}
function selectStation(id){
  const state=current();
  if(id===state.station||!Object.hasOwn(stations,id))return;
  state.station=id;render();
}
function updateAudioFlags(){
  const state=current();
  Object.assign(el('audio').dataset,{heard:String(state.heard),draftHeard:state.draftHeard[state.word]?'1':'0'});
}
function transport(state,message,scope=''){
  const status=el('audio'),stop=el('stop');
  transportState=state;
  Object.assign(status.dataset,{state,scope});
  updateAudioFlags();
  for(const name of Object.keys(scopeLabels))press(el('play-'+name),busy()&&scope===name);
  if(!busy()&&document.activeElement===stop)el('play-'+(scope||'reference')).focus({preventScroll:true});
  stop.disabled=!busy();
  text(status,message);
}
function detach(){
  const last=active;active=null;
  if(!last)return;
  last.source.removeEventListener('ended',last.finish);
  try{last.stop();}catch{/* invalidated even if stop races the clock */}
}
function interrupt(message){
  const scope=active?.scope??el('audio').dataset.scope;
  const wasBusy=busy();
  ++epoch;detach();
  if(wasBusy)transport('stopped',message,scope);
}
async function listen(scope){
  const {word,draft}=current(),id=caseId;
  const mode=scope==='draft'?'draft-'+word:scope==='reference'?word:'accompaniment';
  const plan=auditionPlan(id,mode,draft);
  if(!plan){
    interrupt('旧试听已中止。');
    transport('idle','先在接触舱选择一组接触，再在元音谱灯写下落点。',scope);
    return;
  }
  const ticket=++epoch;detach();
  transport('starting','准备试听：'+scopeLabels[scope]+'。',scope);
  try{
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Audio not available');
    if(!context||context.state==='closed'){
      const room=new Audio();context=room;
      room.addEventListener('statechange',()=>{
        if(context===room&&transportState==='playing'&&room.state!=='running')interrupt('音频时钟暂停，未记为完整试听。');
      });
    }
    const room=context;
    if(room.state!=='running')await room.resume();
    if(ticket!==epoch||caseId!==id||current().word!==word)return;
    if(room.state!=='running'||document.hidden)throw new Error('Audio not active');
    const player=playSpanishRhotic(room,plan,{gain:.84});
    const finish=()=>{
      if(ticket!==epoch||caseId!==id||current().word!==word||active?.source!==player.source)return;
      if(room.state!=='running'||document.hidden){interrupt('试听被中断，未记为完整试听。');return;}
      active=null;
      const state=current();
      state.heard++;
      if(scope==='draft'&&state.draft===draft)state.draftHeard[word]=true;
      transport('ended',scopeLabels[scope]+'已自然播完。试听不计分。',scope);
    };
    active={...player,scope,finish};
    player.source.addEventListener('ended',finish,{once:true});
    transport('playing','正在试听：'+scopeLabels[scope]+'。',scope);
  }catch{
    if(ticket!==epoch)return;
    detach();
    transport('unavailable','音频不可用。仍可用接触图和元音谱核对排练稿。',scope);
  }
}
function choicesFor(study,key){
  if(key==='category')return study.categoryOptions;
  if(key==='pattern')return study.patternOptions;
  return study.onsetOptions.map(ms=>({id:ms,label:ms+' ms'}));
}
function noteName(midi){
  const pitch=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12];
  return pitch+(Math.floor(midi/12)-1);
}
function trace(){
  const {study,word,station,draft}=current(),entry=study.words[word],row=draft.takes[word];
  const pane=el('trace');
  const cards=[];
  function card(label,value,{lang,active,data}={}){
    const node=document.createElement('div'),name=document.createElement('small'),result=document.createElement('strong');
    node.className='sr-trace-card';
    if(active)node.dataset.active='true';
    if(data)Object.assign(node.dataset,data);
    if(lang)result.lang=lang;
    name.textContent=label;result.textContent=value;node.append(name,result);cards.push(node);
  }
  if(station==='word'){
    card('当前词牌',entry.text,{lang:'es',active:true});card('本题用义',entry.meaning);
    card('两个元音',study.notes.map(n=>n.vowel).join(' → '),{lang:'es'});
    card('曲例',study.meter+' · '+study.durationMs+' ms');
  }else if(station==='contacts'){
    const pattern=study.patternOptions.find(p=>p.id===row.pattern);
    if(!pattern){
      card('排练稿','尚未放置接触');
      card('观察重点','开口是否分开每次接触');
    }else {
      for(const [i,{atMs,endMs}] of pattern.closures.entries()){
        card('接触 '+(i+1),atMs+'–'+endMs+' ms',{active:true,data:{start:atMs,end:endMs}});
        const next=pattern.closures[i+1];
        if(next)card('重新打开',(next.atMs-endMs)+' ms');
      }
      card('累计接触时长',pattern.closures.reduce((sum,r)=>sum+r.endMs-r.atMs,0)+' ms');
    }
  }else{
    for(const [i,note] of study.notes.entries()){
      card('谱面 · 元音 '+(i+1),note.vowel+' · '+noteName(note.midi)+' · '+note.atMs+' ms',
        {active: i===1,data:{midi:note.midi,onset:note.atMs}});
    }
    card('伴奏固定刻点',study.beats.map(p=>p.atMs).join(' / ')+' ms');
    card('你的第二元音',row.onsetMs===null?'尚未填写':row.onsetMs+' ms');
  }
  pane.replaceChildren(...cards);
}
function renderDraft(){
  const {study,word,draft}=current();
  for(const [take,row] of Object.entries(draft.takes)){
    const node=el('draft-'+take);
    Object.assign(node.dataset,{kind:row.category??'',pattern:row.pattern??'',vowel:row.onsetMs??'',current:String(word===take)});
    const title=document.createElement('span');title.lang='es';title.textContent=study.words[take].text;
    const decoded=Object.values(stations).map(s=>choicesFor(study,s.field).find(p=>p.id===row[s.field])?.label??'未填');
    node.replaceChildren(title,document.createTextNode(' · '+decoded.join(' / ')));
  }
}
function renderReceipt(){
  const {study,submission,first}=current();
  const receipt=el('receipt');
  Object.assign(receipt.dataset,{state:submission?(submission.pass?'pass':'retry'):'idle',first:first?(first.pass?'pass':'retry'):''});
  el('grades').hidden=!submission;
  for(const take of Object.keys(words)){
    const result=submission?.takes[take],node=el('grade-'+take);
    for(const [key,outcome] of Object.entries({category:'categoryPass',count:'countPass',timing:'timingPass',vowel:'vowelPass',pass:'pass'})){
      node.dataset[key]=result?(result[outcome]?'1':'0'):'';
    }
    if(result){
      const word=document.createElement('span');word.lang='es';word.textContent=study.words[take].text;
      const marks=[['类别','categoryPass'],['次数','countPass'],['开合时序','timingPass'],['元音落点','vowelPass']];
      node.replaceChildren(word,document.createTextNode(' · '+marks.map(([key,resultKey])=>key+(result[resultKey]?'相符':'需复核')).join('；')+'。'));
    }else node.replaceChildren();
  }
  text(el('feedback'),!submission?'两词都记录完三站，再核对。':!submission.complete?'还有记录未填；回到对应站点补齐。':
    submission.pass?'两词都核对通过：开合方式不同，第二个元音依旧落在同一个谱面刻点。':
      '回到标为需复核的站点。总接触时长一样，不代表开合相同。');
  el('first').hidden=!first;
  text(el('first'),first?'首次完整提交：'+(first.pass?'通过':'需复核')+'。更改排练稿不覆盖首次回执。':'');
}
function render(){
  const {study,word,station,draft}=current();
  Object.assign(el('app').dataset,{case:caseId,word,station});
  for(const id of scenarios)press(el(id),id===caseId);
  for(const [take,id] of Object.entries(words)){
    press(el(id),word===take);text(el(id),study.words[take].text);
  }
  for(const [id,{field,choice}] of Object.entries(stations)){
    press(el(id),station===id);
    const select=el('choice-'+choice),picked=station===id;
    select.closest('label').hidden=!picked;select.disabled=!picked;
    if(select.dataset.study!==caseId){
      select.replaceChildren(new Option('尚未记录',''),...choicesFor(study,field).map(x=>new Option(x.label,x.id)));
      select.dataset.study=caseId;
    }
    select.value=draft.takes[word][field]??'';
  }
  el('hint').hidden=caseId!=='guide';
  text(el('desk-title'),stations[station].name);
  text(el('prompt'),descriptions[station]);
  trace();renderDraft();renderReceipt();updateAudioFlags();
  scene.render({study,word,station,draft:draft.takes[word]});
}

render();
