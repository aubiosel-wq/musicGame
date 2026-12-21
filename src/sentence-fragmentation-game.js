import {
  createSentenceDraft,getSentenceCase,gradeSentenceDraft,sentenceNoteName,sentencePlan,updateSentenceDraft,
} from './sentence-fragmentation-model.js';
import {sentenceAudio} from './sentence-fragmentation-audio.js';
import {paintSentence,sentenceHit,sentenceStops} from './sentence-fragmentation-scene.js';

const $=name=>document.getElementById('sf-'+name);
const make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
const drafts={guide:createSentenceDraft('guide'),transfer:createSentenceDraft('transfer')};
const canvas=$('canvas');
let context=null;
try {context=canvas.getContext('2d');} catch {}
canvas.hidden=!context;
$('fallback').hidden=!!context;
let caseId='guide',bar=5,span='',piece='';
let playEpoch=0, audioState='idle', audioKind='';
const audio=sentenceAudio(()=>stopAudio('音频时钟中断。没有记作完整播完。'));
const isActive=()=>audioState==='loading'||audioState==='playing';
const music=()=>getSentenceCase(caseId);
const written=()=>drafts[caseId];
const card=id=>music().cards.find(x=>x.id===id);
const hasCompleteDraft=()=>gradeSentenceDraft(written()).complete;
const signed=n=>n>0?'+'+n:String(n);

function setAudio(state,kind,text){
  audioState=state;audioKind=kind;
  const out=$('audio');out.dataset.state=state;out.dataset.kind=kind;out.textContent=text;
  $('reference').setAttribute('aria-pressed',String(isActive()&&kind==='anchors'));
  $('draft').setAttribute('aria-pressed',String(isActive()&&kind==='draft'));
  $('draft').disabled=!hasCompleteDraft();
  $('stop').disabled=!isActive();
}
function stopAudio(message='已停止试听。没有记作完整播完。'){
  const returnFocus=document.activeElement===$('stop')&&isActive();
  const previousButton=audioKind==='anchors'?'reference':'draft';
  ++playEpoch;audio.stop();
  if(isActive())setAudio('stopped',audioKind,message);
  if(returnFocus&&document.visibilityState==='visible')$(previousButton).focus({preventScroll:true});
}
function invalidateAudio(){
  const wasPlaying=isActive();
  stopAudio('草稿或练习卷改变，已停止旧的试听。');
  if(!wasPlaying)setAudio('idle','','声音须主动点按后启用。');
}
async function play(kind){
  const plan=sentencePlan(caseId,kind,written());
  if(!plan)return;
  const token=++playEpoch;
  audio.stop();
  setAudio('loading',kind,'正在准备合成试听…');
  try{
    const info=await audio.play(plan,()=>{
      if(token!==playEpoch)return;
      setAudio('complete',kind,'已完整播放 '+(kind==='anchors'?'固定外框':'这一版草稿')+'；播放完成不算听辨或作答。');
    });
    if(token!==playEpoch||!info)return;
    setAudio('playing',kind,kind==='anchors'?'试听固定外框：第 5–6 小节留空。':'正在试听当前已放入的草稿。');
  }catch{
    if(token!==playEpoch)return;
    audio.stop();
    setAudio('unavailable',kind,'此环境无法启用音频。可用记谱线索继续，但不算试听。');
  }
}

function fill(select,values,blank){
  const entries=[{id:'',label:blank},...values];
  select.replaceChildren(...entries.map(({id,label})=>{const n=make('option',label);n.value=id;return n;}));
}
function scoreReadout(data){
  const items=[...data.opening,...data.cadence].map(({bar:b,notes})=>{
    const base=notes[0].midi;
    const steps=notes.map(n=>signed(n.midi-base)).join(' / ');
    const sounds=notes.map(n=>sentenceNoteName(n.midi)+'（第 '+(n.beat+1)+' 拍，'+n.beats+' 拍长）').join('、');
    return make('li','第 '+b+' 小节：'+sounds+'。相对首音 '+steps+' 半音。');
  });
  for(const c of data.cards)items.push(make('li',c.label+'：'+c.detail+'。一小节材料。'));
  $('note-list').replaceChildren(...items);
}
function draw(){
  if(!context)return;
  const w0=canvas.clientWidth,h0=canvas.clientHeight;if(!(w0>0&&h0>0))return;
  const ratio=Math.max(1,Math.min(2,globalThis.devicePixelRatio||1));
  const w=Math.round(w0*ratio),h=Math.round(h0*ratio);
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  const d=written();
  paintSentence(context,w,h,{bar,span:d.span,placed:{5:d.bar5,6:d.bar6}});
}
function clearGrade(){
  const result=$('result');delete result.dataset.state;delete result.dataset.pass;result.textContent='';
  $('feedback').hidden=true;$('feedback').replaceChildren();
}
function rows(){
  const d=written(),two=d.span==='whole';
  const fixed=(start,title,summary)=>({start,title,summary,length:2});
  const data=[
    fixed(1,'01–02','基本乐思 · 固定'),
    fixed(3,'03–04','再呈示 · 固定'),
    ...[5,6].map(b=>{
      const id=d['bar'+b];
      return {start:b,title:b===5?'05':'06',length:two?(b===5?2:0):1,
        role:two?(b===5?'span-head':'span-tail'):'slot',
        summary:two?(b===5?'05–06 同一单位的开始':'承接 05，不是新单位'):(id?card(id).label:'空工位'),
        selected:bar===b,id:two?'whole':id??''};
    }),
    fixed(7,'07–08','终止 · 固定'),
  ];
  $('timeline').replaceChildren(...data.map(({start,title,summary,length,selected,role,id})=>{
    const entry=make('li');entry.dataset.bar=String(start);entry.dataset.length=String(length);
    entry.dataset.role=role??'fixed';entry.dataset.piece=id??'';entry.dataset.active=String(!!selected);
    entry.append(make('strong',title),make('span',summary));return entry;
  }));
}
function screen({fresh=false}={}){
  const c=music(), d=written(), main=$('main');
  if(fresh){
    for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(id===caseId));
    $('case-note').textContent=c.title+' · '+c.bpm+' BPM。'+c.brief+' 可展开记谱线索查看原谱与候选轮廓。';
    $('coach').textContent='比较两块材料时，把各自首音记作 0；再比后续音离首音的半音差，而不是比绝对音高。可展开下面的记谱线索。';
    $('coach').hidden=caseId==='transfer';
    fill($('span'),c.spans,'选择单位跨度');
    fill($('piece'),c.cards,'选择一小节材料');
    scoreReadout(c);
  }
  main.dataset.case=caseId;main.dataset.bar=String(bar);main.dataset.span=d.span??'';
  canvas.dataset.bar=String(bar);
  $('span').value=span;$('piece').value=piece;
  $('piece').disabled=span!=='split';
  for(const point of sentenceStops){
    const control=$('slot-'+(point.bar-4));
    Object.assign(control.dataset,{x:point.x,y:point.y});
    control.setAttribute('aria-pressed',String(bar===point.bar));
  }
  const current=card(piece);
  $('piece-readout').textContent=span==='whole'?'两小节原型横跨 05–06，听起来仍可有相同数量的起音。':
    current?current.label+'｜'+current.detail+'。':'选择一块乐思，查看它的长度和记谱线索。';
  $('assign').disabled=span!=='whole'&&!(span==='split'&&current);
  $('draft').disabled=!hasCompleteDraft();
  rows();draw();
}

function selectSlot(b){
  if(bar===b)return;
  bar=b;piece=span==='split'?(written()['bar'+bar]??''):'';
  $('action').textContent='已选工位 '+String(bar).padStart(2,'0')+'。未改动已放入的乐思。';
  screen();
}
function switchCase(next){
  if(next===caseId)return;
  invalidateAudio();caseId=next;bar=5;
  span=written().span??'';piece=span==='split'?(written().bar5??''):'';
  $('score').open=false;clearGrade();
  $('action').textContent='已切换到'+(next==='guide'?'导练':'独立新卷')+'。两卷草稿互不改写。';
  screen({fresh:true});
}
for(const name of ['guide','transfer'])$(name).addEventListener('click',()=>switchCase(name));
$('slot-1').addEventListener('click',()=>selectSlot(5));
$('slot-2').addEventListener('click',()=>selectSlot(6));
canvas.addEventListener('click',event=>{
  const r=canvas.getBoundingClientRect();
  const b=sentenceHit((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height,r.width,r.height);
  if(b!==null)selectSlot(b);
});
$('span').addEventListener('change',()=>{
  span=$('span').value;piece=span==='split'?(written()['bar'+bar]??''):'';
  clearGrade();
  $('action').textContent='跨度已选，未写入。按「放入选中工位」才会改动草稿。';
  screen();
});
$('piece').addEventListener('change',()=>{
  piece=$('piece').value;
  clearGrade();
  $('action').textContent='素材已选，尚未放入。';
  screen();
});
$('assign').addEventListener('click',()=>{
  if($('assign').disabled)return;
  const old=written();
  let d=old.span===span?old:createSentenceDraft(caseId);
  d=updateSentenceDraft(d,{field:'span',value:span});
  if(span==='split')d=updateSentenceDraft(d,{field:'bar'+bar,value:piece});
  invalidateAudio();drafts[caseId]=d;clearGrade();
  $('action').textContent=span==='whole'?'已在 05–06 写入一个两小节原型。':'已放入 '+card(piece).label+' → 第 '+bar+' 小节。';
  screen();
});
$('check').addEventListener('click',()=>{
  // Only the written draft is graded, never a stage preview or playback claim.
  const grade=gradeSentenceDraft(written());
  const out=$('result');
  out.dataset.state=grade.pass?'pass':grade.complete?'revise':'incomplete';
  out.dataset.pass=String(grade.pass);
  out.textContent=grade.pass?'通过：两个单位分别缩短，并且都保留了工单要求的音程轮廓。':
    grade.complete?'还需要修订。把跨度与素材来源分别核对。':'还没有放入完整延续。写入一个跨幅；选两个短单位时，两格都要放入素材。';
  $('feedback').hidden=!grade.complete;
  $('feedback').replaceChildren(...(grade.complete?[
    make('li','跨度：'+(grade.span?'两格各是独立的一个小节。':'这是一个两小节原型；起音数一样，也没有变成两个短单位。')),
    make('li','第 5 小节素材：'+(grade.bar5?'与要求的原乐思片段一致。':'对照相对首音的音程轮廓。')),
    make('li','第 6 小节素材：'+(grade.bar6?'与要求的原乐思片段一致。':'对照相对首音的音程轮廓。')),
  ]:[]));
});
$('clear').addEventListener('click',()=>{
  invalidateAudio();drafts[caseId]=createSentenceDraft(caseId);bar=5;span='';piece='';clearGrade();
  $('action').textContent='已清空当前练习卷。';
  screen();
});
$('reference').addEventListener('click',()=>void play('anchors'));
$('draft').addEventListener('click',()=>void play('draft'));
$('stop').addEventListener('click',()=>stopAudio());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isActive())stopAudio();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio('页面离开前台，试听中止。');});
globalThis.addEventListener('pagehide',()=>stopAudio('页面已离开，试听中止。'));
screen({fresh:true});
if(context&&typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);
