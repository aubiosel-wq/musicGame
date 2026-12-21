import { CASES, makeDraft, setDelay, setPrediction, gradeDraft, traceDraft, makePreview } from './impulse-overlap-bench-model.js';
import { createImpulseTransport } from './impulse-overlap-bench-audio.js';
import { echoHit, paintEchoDeck } from './impulse-overlap-bench-scene.js';

const $=id=>document.getElementById('iob-'+id);
const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const btn=label=>Object.assign(make('button',label),{type:'button'});
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const toggle=(node,on)=>node.setAttribute('aria-pressed',String(on));
const gain=value=>value>0?'+'+value:value<0?'−'+Math.abs(value):'0';
const names={direct:'直达',r1:'早反射',r2:'晚反射'};
const witnessKinds={dry:'dry',room:'room','target-audio':'witness',foil:'foil',preview:'draft'};
const labels={dry:'原始双脉冲',room:'单脉冲房间响应',witness:'目标',foil:'同数错位反例',draft:'当前草稿'};
const ids=Object.keys(CASES);
const drafts=Object.fromEntries(ids.map(id=>[id,makeDraft(id)]));
const submitted=Object.fromEntries(ids.map(id=>[id,null]));
const selected=Object.fromEntries(ids.map(id=>[id,'r1']));
const emptyAt=38;
const canvas=$('canvas');
const forced=matchMedia('(forced-colors: active)');
let caseId='guide', formCase=null, ctx=null, tapNodes=new Map(), predNodes=new Map();
let status='idle',kind='',receiptToken=0,playingButton=null;
const info=()=>CASES[caseId];
const draft=()=>drafts[caseId];
const ready=()=>draft().r1!==null&&draft().r2!==null;
const active=()=>status==='loading'||status==='playing';
const quiet='主动按下试听才播放声音。';
try {ctx=canvas.getContext('2d');} catch {}
const transport=createImpulseTransport(()=>silence('音频时钟中断，未记为自然播完。',true));

function syncAudio() {
  for(const [id,type] of Object.entries(witnessKinds))toggle($(id),active()&&kind===type);
  $('preview').disabled=!ready();
  $('stop').disabled=!active();
}
function markAudio(state,type,text) {
  status=state;kind=type;
  $('audio').dataset.state=state;
  $('audio').dataset.kind=type;
  put($('audio'),text);
  syncAudio();
}
function silence(text='已停止试听，未记为自然播完。',focus=false) {
  const button=playingButton;
  const was=active();
  receiptToken++;
  transport.stop();
  playingButton=null;
  if(focus&&document.activeElement===$('stop')&&button?.isConnected&&!button.disabled)
    button.focus({preventScroll:true});
  if(was)markAudio('stopped',kind,text);
}
function cancelForRevision() {
  const was=active();
  silence('配置已更改，上一段试听已停止。');
  if(!was)markAudio('idle','',quiet);
}
async function listen(type,button) {
  const plan=makePreview(caseId,draft(),{kind:type});
  if(!plan)return;
  const token=++receiptToken;
  transport.stop();
  playingButton=button;
  markAudio('loading',type,'正在准备'+labels[type]+'…');
  try {
    const receipt=await transport.play(plan,()=>{
      if(token!==receiptToken)return;
      if(document.activeElement===$('stop')&&button.isConnected&&!button.disabled)button.focus({preventScroll:true});
      playingButton=null;
      markAudio('complete',type,labels[type]+'已自然播完。试听未提交工单。');
    });
    if(token!==receiptToken||!receipt)return;
    markAudio('playing',type,'正在试听'+labels[type]+'。');
  } catch {
    if(token!==receiptToken)return;
    playingButton=null;
    transport.stop();
    markAudio('unavailable',type,'声音未能启动。仍可按到达记录进行核对，不视为试听完成。');
  }
}
function updateDraft(next) {
  if(!next||next===draft())return;
  cancelForRevision();
  drafts[caseId]=next;
  submitted[caseId]=null;
  render();
}
function chooseTap(tap,focus=false) {
  if(!tapNodes.has(tap))return;
  selected[caseId]=tap;
  render();
  if(focus)tapNodes.get(tap).select.focus({preventScroll:true});
}
function mount() {
  tapNodes=new Map();predNodes=new Map();
  $('taps').replaceChildren(...info().reflections.map(({id,gain:level,choices})=>{
    const box=make('fieldset');
    box.append(make('legend',names[id]+' · 固定系数 '+gain(level)));
    const select=btn('预选'+names[id]);
    select.className='iob-tap-tab';
    select.dataset.iobSelect=id;
    select.addEventListener('click',()=>chooseTap(id));
    const row=make('div');row.className='iob-options';
    const options=new Map();
    for(const delay of choices) {
      const b=btn(delay+' ms');
      b.dataset.iobTap=id;b.dataset.delay=String(delay);
      b.setAttribute('aria-label',names[id]+'延迟 '+delay+' 毫秒');
      b.addEventListener('click',()=>{
        selected[caseId]=id;
        const next=setDelay(caseId,draft(),id,delay);
        if(next===draft())render();else updateDraft(next);
      });
      options.set(delay,b);row.append(b);
    }
    box.append(select,row);tapNodes.set(id,{select,options});
    return box;
  }));
  $('choice-prediction').replaceChildren(...info().predictions.map(value=>{
    const b=btn(gain(value));
    b.dataset.iobPrediction=String(value);
    b.setAttribute('aria-label','预测合计 '+gain(value));
    b.addEventListener('click',()=>updateDraft(setPrediction(caseId,draft(),value)));
    predNodes.set(value,b);return b;
  }));
}
function draw() {
  if(!ctx||canvas.hidden)return;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<1||height<1)return;
  const scale=Math.max(1,Math.min(devicePixelRatio||1,2));
  const bw=Math.round(width*scale),bh=Math.round(height*scale);
  if(canvas.width!==bw)canvas.width=bw;
  if(canvas.height!==bh)canvas.height=bh;
  ctx.setTransform(bw/width,0,0,bh/height,0,0);
  paintEchoDeck(ctx,width,height,{durationMs:info().durationMs,collisionAt:info().collisionAt,emptyAt,
    arrivals:traceDraft(caseId,draft()),selected:selected[caseId],delays:draft(),gradeShown:!!submitted[caseId]?.ready});
}
function refreshCanvas() {
  canvas.hidden=!ctx||forced.matches;
  $('fallback').hidden=!canvas.hidden;
  draw();
}
function renderArrivals(current) {
  for(const [source,label,node] of [['p1','输入 A',$('arrival-first')],['p2','输入 B',$('arrival-second')]]) {
    const parts=current.flatMap(row=>row.parts.filter(p=>p.source===source).map(part=>({...part,time:row.at})));
    const at=parts.filter(part=>part.time===info().collisionAt);
    node.dataset.count=String(at.length);
    node.dataset.gain=at.length===1?String(at[0].gain):'';
    put(node,label+' · '+parts.map(p=>p.time+' ms '+names[p.tap]+' '+gain(p.gain)).join('；')+'。');
  }
  $('empty').dataset.at=String(emptyAt);
  put($('empty'),'对照空窗 '+emptyAt+' ms：早于两个输入，无到达路径。');
}
function renderReceipt() {
  const result=submitted[caseId], w=$('witness');
  let state='unsubmitted',message='写入两条反射延迟和一项预测，再核对。';
  if(result) {
    state=!result.ready?'incomplete':result.pass?'match':'retry';
    message=!result.ready?'工单尚未完整。两条反射延迟和预测都要写明。':
      (result.pass?'工单通过。':'需要再核对。')+
      '早反射 '+(result.r1Match?'匹配':'不匹配')+'；晚反射 '+(result.r2Match?'匹配':'不匹配')+
      '；核对窗预测 '+(result.predictionMatch?'匹配参考':'不匹配参考')+'。';
  }
  $('result').dataset.state=state;
  put($('result'),message);
  w.hidden=!result?.ready;
  w.dataset.count=result?.ready?String(result.draftPartsCount):'';
  w.dataset.gain=result?.ready&&result.draftCollisionGain!==null?String(result.draftCollisionGain):'';
  if(!result?.ready){put(w,'');return;}
  const x=traceDraft(caseId,draft()).find(row=>row.at===info().collisionAt);
  let note=x?'你的草稿在 '+x.at+' ms：'+x.parts.map(p=>gain(p.gain)).join(' ＋ ')+' ＝ '+gain(x.gain)+'（'+x.parts.length+' 条到达）。':'你的草稿在核对点没有到达。';
  if(x?.parts.length>1&&x.gain===0)note+='这段静默来自抵消；和 '+emptyAt+' ms 真的没有路径到达不同。';
  put(w,note);
}
function render() {
  if(formCase!==caseId){formCase=caseId;mount();}
  $('main').dataset.case=caseId;
  $('main').dataset.tap=selected[caseId];
  for(const button of document.querySelectorAll('[data-iob-case]'))toggle(button,button.dataset.iobCase===caseId);
  $('guide-help').hidden=caseId!=='guide';
  put($('brief'),info().brief);
  put($('sources'),'输入 A/B：'+info().input.map(p=>p.at+' ms × '+gain(p.gain)).join('；'));
  const reference=makePreview(caseId,draft(),{kind:'room'});
  put($('room-landmarks'),'参考标尺 · 只送入 A 后的到达：'+reference.arrivals.map(x=>x.at+' ms（'+gain(x.gain)+'）').join('；')+'。');
  put($('target'),'本次核对：'+info().collisionAt+' ms 的双脉冲叠合。');
  put($('scene-note'),'当前预选：'+names[selected[caseId]]+'。在原生按钮中写入延迟。');
  for(const [tap,{select,options}] of tapNodes) {
    toggle(select,tap===selected[caseId]);
    for(const [delay,b] of options)toggle(b,delay===draft()[tap]);
  }
  for(const [value,b] of predNodes)toggle(b,value===draft().prediction);
  renderArrivals(traceDraft(caseId,draft()));
  renderReceipt();
  syncAudio();
  refreshCanvas();
}

for(const button of document.querySelectorAll('[data-iob-case]'))button.addEventListener('click',()=>{
  const next=button.dataset.iobCase;
  if(!ids.includes(next)||next===caseId)return;
  cancelForRevision();caseId=next;render();
});
for(const [id,type] of Object.entries(witnessKinds)) {
  const button=$(id);button.addEventListener('click',()=>listen(type,button));
}
$('stop').addEventListener('click',()=>silence(undefined,true));
$('check').addEventListener('click',()=>{submitted[caseId]=gradeDraft(caseId,draft());render();});
$('reset').addEventListener('click',()=>{
  cancelForRevision();drafts[caseId]=makeDraft(caseId);submitted[caseId]=null;selected[caseId]='r1';render();
});
canvas.addEventListener('click',event=>{
  if(canvas.hidden)return;
  const box=canvas.getBoundingClientRect();
  const hit=echoHit(event.clientX-box.left-canvas.clientLeft,event.clientY-box.top-canvas.clientTop,canvas.clientWidth,canvas.clientHeight);
  if(hit)chooseTap(hit);
});
canvas.addEventListener('contextlost',e=>{e.preventDefault();ctx=null;refreshCanvas();});
canvas.addEventListener('contextrestored',()=>{try{ctx=canvas.getContext('2d');}catch{ctx=null;}refreshCanvas();});
forced.addEventListener('change',refreshCanvas);
if('ResizeObserver' in globalThis)new ResizeObserver(draw).observe(canvas);
else addEventListener('resize',draw);
addEventListener('pagehide',()=>silence());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active())silence('页面已切到后台，试听已停止。');});
render();
