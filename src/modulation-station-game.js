import {CASES,keyName,hz,palette,pivotOptions,gradeRoute,ears,gradeEars,buildDraft,keyReference,newKeyOptions,voicing} from './modulation-station-model.js';
import {mountModulationScene} from './modulation-station-scene.js';
const $=id=>document.getElementById('mod-'+id);
const NAMES=['共同三和弦','前属准备','属七牵引','新调落点'];
const roleNames=['交接','准备','牵引','落点'];
const SLOT_TIPS=['让同一三和弦在两张调内表上都能找到。','在新调选 ii 或 IV。','用新调原位属七把导音拉向主音。','用新调原位主和弦与前一格构成收束。'];
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
let index=0,transferOpen=false,caseWon=false,active=0,slots=Array(4).fill('');
let heard=new Set(),checks=null,train=null,revealed=false;
let ac,master,run=0,frame=0,nodes=[];
const current=()=>CASES[index];
const setAudio=text=>$('audio').textContent=text;
const make=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const scene=mountModulationScene($('canvas'),$('fallback'),i=>{
  active=i;renderDraft();$('chord').focus({preventScroll:true});
});
function paint(){scene.paint({slots,active,checks,train});}
function academyMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=academyMute();
function finishVisual(){
  if(train!==null){train=null;paint();}
  $('stop').disabled=true;
}
function stop(status){
  run++;cancelAnimationFrame(frame);frame=0;
  const old=nodes;nodes=[];
  for(const node of old){
    try{node.osc.stop(ac?.currentTime||0);}catch{/* it already ended */}
    try{node.osc.disconnect();node.gain.disconnect();}catch{/* a partial audio run */}
  }
  finishVisual();
  if(status)setAudio(status);
}
async function ready(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw Error('unavailable');
  if(!ac||ac.state==='closed'){ac=new Audio();master=ac.createGain();master.gain.value=.76;master.connect(ac.destination);}
  if(ac.state!=='running')await ac.resume();
  if(ac.state!=='running')throw Error('suspended');
}
function schedule(pitches,at,len,reference){
  pitches.forEach((m,i)=>{
    const osc=ac.createOscillator(),gain=ac.createGain(),time=at+(reference?0:i*.006);
    const peak=reference ? .15 : i===0 ? .105 : i===3 ? .093 : .055;
    osc.type=reference||i===0?'sine':i===3?'triangle':'sine';
    osc.frequency.value=hz(m);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(peak,time+.028);
    gain.gain.exponentialRampToValueAtTime(peak*.42,time+Math.max(.05,len*.73));
    gain.gain.linearRampToValueAtTime(0,time+len*.96);
    osc.connect(gain);gain.connect(master);nodes.push({osc,gain});
    osc.start(time);osc.stop(time+len);
  });
}
async function play(events,{title,draft=false,groups=[],reference=false}={}){
  stop();
  if($('mute').checked){setAudio('本站已静音；关闭静音后可以试听。不会把静音当作已听。');return;}
  const token=run;
  try{await ready();}catch{if(token===run)setAudio('无法启动音频。可继续编辑和弦；听觉环节需要可用的声音输出。');return;}
  if(token!==run)return;
  const t0=ac.currentTime+.074,end=events.at(-1).at+events.at(-1).dur;
  try{for(const event of events)schedule(event.pitches,t0+event.at,event.dur,reference);}
  catch{stop('音频无法播放。仍可继续编辑和弦。');return;}
  $('stop').disabled=false;setAudio(title);
  let lastCaption=title;
  const tick=()=>{
    if(token!==run)return;
    const t=ac.currentTime-t0;
    for(const group of groups)if(t>=group.ends&&!heard.has(group.side)){
      heard.add(group.side);renderProgress();
    }
    const label=groups.find(g=>t>=g.starts&&t<g.ends)?.side;
    if(groups.length&&label&&lastCaption!==label){
      setAudio('正在盲听 '+label+'。请留意后一句低音与终止。');lastCaption=label;
    }
    if(t>=end+.04){stop(groups.length?'盲听播放完成。可重听、比较，或核对。':'播放结束。');return;}
    if(draft&&!motion?.matches){
      const n=events.findIndex(e=>t>=e.at&&t<e.at+e.dur);
      const next=n<0?null:n;
      if(next!==train){train=next;paint();}
    }
    frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
}
function hearSides(sides){
  const events=[],groups=[];let offset=0;
  for(const side of sides){
    const one=ears(current(),side);events.push(...one.map(e=>({...e,at:e.at+offset})));
    const last=events.at(-1);groups.push({side,starts:offset,ends:last.at+last.dur});
    offset=last.at+last.dur+.58;
  }
  play(events,{title:'准备播放盲听。画面不会显示所走线路。',groups});
}
const slotButtons=NAMES.map((name,i)=>{
  const b=make('button');b.type='button';b.dataset.slot=String(i);
  b.setAttribute('aria-controls','mod-chord');
  b.addEventListener('click',()=>{active=i;renderDraft();});
  $('slots').append(b);return b;
});
function renderDraft(){
  slotButtons.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===active));
    b.setAttribute('aria-label',(i+1)+' '+NAMES[i]+'：'+(slots[i]||'未铺设'));
    b.replaceChildren(make('small',String(i+1).padStart(2,'0')+' '+roleNames[i]),make('strong',slots[i]||'＋'));
  });
  $('pick-label').textContent=(active+1)+' · '+NAMES[active];
  const symbol=palette(current()).find(s=>s.id===slots[active]);
  $('chord').value=slots[active];
  $('audition').disabled=!symbol;
  $('chord-read').textContent=(symbol?symbol.id+' · '+symbol.tones.join('–')+'。 ':'')+(index===0?SLOT_TIPS[active]:'');
  renderProgress();paint();
}
function renderProgress(){
  const n=slots.filter(Boolean).length;
  $('structure').disabled=n<4;
  $('submit').disabled=n<4||heard.size<2||!$('pick-side').value||!$('pick-tonic').value;
  $('progress').textContent='已铺设 '+n+'/4 格；完整盲听 '+heard.size+'/2 段。'+(heard.size===2&&!$('pick-side').value?' 请填写听觉判断。':'');
}
function resetFeedback(){
  checks=null;
  if(revealed){revealed=false;$('feedback').hidden=true;}
}
function resetCase(i){
  stop('音频由四条合成声部构成。可同时听低音的根音和高音的导音。');
  index=i;caseWon=false;active=0;slots=Array(4).fill('');heard.clear();resetFeedback();
  const c=current(),home=keyName(c.home),target=keyName(c.destination);
  $('origin').textContent=home;$('target').textContent=target;
  $('desk-title').textContent=(i===0?'导航演练':'独立换线 '+i+'/'+(CASES.length-1))+'：'+home+' → '+target;
  $('coach').setAttribute('aria-pressed',String(i===0));
  $('transfer').setAttribute('aria-pressed',String(i!==0));
  $('transfer').disabled=!transferOpen;
  $('next').hidden=true;$('guide').open=i===0;
  if(i===0){
    const example=pivotOptions(c).find(x=>x.next.roman==='ii');
    $('instruction').textContent='例如 '+example.old.id+' 是原调的 '+example.old.roman+'，也是新调的 '+example.next.roman+'。可用它，也可找另一个共同和弦。按顺序搭完整的终止，再盲听。';
  }else{
    $('instruction').textContent='换了调号，重新找交接点。调度台不会在作答前显示罗马数字；听觉部分也不会标示 A/B 哪段留在新调。';
  }
  $('chord').replaceChildren(new Option('— 未铺设 —',''),...palette(c).map(t=>new Option(t.id+'（'+t.tones.join('–')+'）',t.id)));
  $('pick-side').value='';
  const keys=newKeyOptions(c), ordered=[...keys].sort((a,b)=>keyReference(c,a)-keyReference(c,b));
  $('pick-tonic').replaceChildren(new Option('请选择',''),...ordered.map(k=>new Option(keyName(k).split(' ')[0],k)));
  $('references').replaceChildren(...ordered.map(k=>{
    const b=make('button','参考 '+keyName(k).split(' ')[0]);b.type='button';
    b.addEventListener('click',()=>play([{at:0,dur:.65,pitches:[keyReference(c,k)]}],{title:'正在播放候选主音参考。',reference:true}));
    return b;
  }));
  renderDraft();
}
$('chord').addEventListener('change',e=>{stop();slots[active]=e.target.value;resetFeedback();renderDraft();});
$('clear').addEventListener('click',()=>{stop();slots=Array(4).fill('');active=0;resetFeedback();renderDraft();});
$('pick-side').addEventListener('change',()=>{resetFeedback();renderProgress();paint();});
$('pick-tonic').addEventListener('change',()=>{resetFeedback();renderProgress();paint();});
$('coach').addEventListener('click',()=>{if(index!==0)resetCase(0);});
$('transfer').addEventListener('click',()=>{if(index===0&&transferOpen)resetCase(1);});
$('next').addEventListener('click',()=>{if(caseWon&&index+1<CASES.length){resetCase(index+1);$('desk-title').focus({preventScroll:true});}});
$('desk-title').tabIndex=-1;
$('play').addEventListener('click',()=>play(buildDraft(current(),slots),{
  title:slots.includes('')?'正在试听当前路线；空格会留成休止。':'正在试听当前路线：原调 → 共用道岔 → 你的新调终止。',draft:true,
}));
$('audition').addEventListener('click',()=>{
  const key=palette(current()).find(x=>x.id===slots[active]);
  if(key)play([{at:0,dur:.83,pitches:voicing(key)}],{title:'正在试听你选的 '+key.id+'。'});
});
$('hear-a').addEventListener('click',()=>hearSides(['A']));$('hear-b').addEventListener('click',()=>hearSides(['B']));
$('hear-both').addEventListener('click',()=>hearSides(['A','B']));
$('stop').addEventListener('click',()=>stop('已停止。没有播放完整的段落不会计入。'));
$('mute').addEventListener('change',()=>{if($('mute').checked)stop('本站已静音。');else setAudio('已取消本站静音。');});
function routeMessages(r){
  const pivotInfo=r.piv?(r.piv.old.id+'（'+r.piv.old.tones.join('–')+'）在原调是 '+r.piv.old.roman+'，在新调是 '+r.piv.next.roman+'。'+
    (r.piv.old.roman==='V'?' 这枚枢纽可用，但原调的属功能很明显，换线不如前属枢纽平顺。':'')):
    (slots[0]+' 不是两调共享的自然音三和弦。比较完整音组与拼写，不只比较根音。');
  return [
    pivotInfo,
    r.prep?r.prep.id+' 是新调的 '+r.prep.roman+'，为属功能作准备。':'准备格用新调的 ii 或 IV。',
    (r.checks[2]?'牵引格是正确的 '+r.dom.id+'。':'牵引格应为 '+r.dom.id+'（新调 V⁷）。')+' '+(r.checks[3]?'落点是正确的 '+r.ton.id+'。':'落点应为 '+r.ton.id+'（新调 I）。'),
  ];
}
function showFeedback(r,title,items){
  checks=r.checks;revealed=true;
  $('feedback-title').textContent=title;
  $('results').replaceChildren(...items.map(s=>make('li',s)));
  $('feedback').hidden=false;$('feedback-title').focus({preventScroll:true});paint();
}
$('structure').addEventListener('click',()=>{
  if($('structure').disabled)return;
  stop();const r=gradeRoute(current(),slots);
  showFeedback(r,r.passed?'线路结构通过 · 听觉未核对':'再核对路线结构',routeMessages(r));
});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  stop();const c=current(),r=gradeRoute(c,slots),l=gradeEars(c,$('pick-side').value,$('pick-tonic').value);
  caseWon=r.passed&&l.passed;
  if(caseWon&&index===0){transferOpen=true;$('transfer').disabled=false;}
  $('next').hidden=!(caseWon&&index>0&&index<CASES.length-1);
  const brief=l.expectedSide==='A'?'B':'A';
  const correctLanding=keyName(c.destination).split(' ')[0];
  const selectedLanding=keyName(l.expectedKey).split(' ')[0];
  const proof=l.extent?'后一句仍在新调。':('应选 '+l.expectedSide+'：'+brief+' 先短暂到达新调，最后返回'+keyName(c.home)+'；'+l.expectedSide+' 后一句仍在新调。');
  const title=caseWon?(index===CASES.length-1?'本组通过 · 四组线路已走完':'线路与听觉均已通过'):'再比较关键位置';
  showFeedback(r,title,[...routeMessages(r),
    '盲听：'+proof+' '+(l.tonic?'你听对了所选段的末尾主音。':'你所选段的末尾主音是 '+selectedLanding+'。')+' 留在新调的一段在 '+correctLanding+' 上收束。',
  ]);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
resetCase(0);
