import {
  COMMON_TONE_CASES, COMMON_TONE_MODES, newCommonToneDraft, setCommonToneChoice,
  gradeCommonToneDraft, planCommonToneDraft,
} from './common-tone-bridge-model.js';

const route = [
  { id:'mode-0', label:'接缝 1 · 站 1 → 2', kind:'mode', at:0 },
  { id:'voicing-0', label:'第 2 站 · 三音配置', kind:'voicing', at:0 },
  { id:'mode-1', label:'接缝 2 · 站 2 → 3', kind:'mode', at:1 },
  { id:'voicing-1', label:'第 3 站 · 三音配置', kind:'voicing', at:1 },
];
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitchName = midi => pitchNames[midi%12]+(Math.floor(midi/12)-1);
const pitchGroup = pitches => pitches.map(pitchName).join(' · ');
const modeName = mode => mode === 'tie' ? '持续' : '重起';
const locate = id => route.find(x=>x.id===id);
const boxes = new Map([['voicing-0',.50],['voicing-1',.815],['mode-0',.3425],['mode-1',.6575]]);
export function bridgeTargets(width,height){
  return [...boxes].map(([id,x])=>{
    const seam=id.startsWith('mode'), w=Math.max(44,Math.min(106,width*(seam?.22:.24))), h=44;
    const cx=width*x, cy=seam?height*.95-7:height*.79;
    return {id,cx,cy,x:cx-w/2,y:cy-h/2,w,h};
  });
}

// Each model event gets one continuous oscillator and one envelope. In
// particular a retained note does not get another attack at a tied seam.
export function scheduleBridgeAudio(context,plan,{when=context.currentTime+.04,destination=context.destination,onEnded}={}){
  const master=context.createGain();
  master.gain.setValueAtTime(.72,when);
  master.connect(destination);
  const voices=[];
  let remaining=plan.events.length, stopped=false;
  function dispose(early){
    if(stopped)return;
    stopped=true;
    for(const [osc,gain] of voices){
      osc.onended=null;
      if(early)try{osc.stop(context.currentTime);}catch{/* already ended */}
      osc.disconnect();gain.disconnect();
    }
    master.disconnect();
  }
  try{
    for(const {midi,startMs,endMs} of plan.events){
      const onset=when+startMs/1000,end=when+endMs/1000, span=end-onset;
      const voice=context.createOscillator(),env=context.createGain();
      voices.push([voice,env]);
      voice.type='triangle';
      voice.frequency.setValueAtTime(440*2**((midi-69)/12),onset);
      env.gain.setValueAtTime(0,onset);
      env.gain.linearRampToValueAtTime(.125,onset+Math.min(.014,span/4));
      env.gain.setValueAtTime(.125,end-Math.min(.036,span/4));
      env.gain.linearRampToValueAtTime(0,end);
      voice.connect(env);env.connect(master);
      voice.onended=()=>{
        if(!stopped&&!--remaining){dispose(false);onEnded?.();}
      };
      voice.start(onset);
      voice.stop(end);
    }
  }catch(error){dispose(true);throw error;}
  return { when, stop:()=>dispose(true) };
}

function path(ctx,points,fill,stroke){
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
function line(ctx,x1,y1,x2,y2,paint,width=1,broken=false){
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
  ctx.strokeStyle=paint;ctx.lineWidth=width;ctx.setLineDash(broken?[5,5]:[]);ctx.stroke();
  ctx.setLineDash([]);ctx.lineWidth=1;
}
function text(ctx,value,x,y,max,{size=12,ink='#edf2fa',align='center',weight=680}={}){
  ctx.fillStyle=ink;ctx.font=`${weight} ${size}px system-ui, sans-serif`;
  ctx.textBaseline='middle';ctx.textAlign=align;
  ctx.fillText(value,x,y,max);
}
function disc(ctx,x,y,r,fill,stroke){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
  ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.stroke();
}
function deck(ctx,x,y,w,title,subtitle,active,cue,seam=false){
  const depth=9,rim=[
    [x-w*.49,y+4],[x+w*.49,y+4],[x+w*.405,y-15],[x-w*.405,y-15],
  ];
  path(ctx,[rim[0],rim[1],[rim[1][0],rim[1][1]+depth],[rim[0][0],rim[0][1]+depth]],
    active?'#936a47':'#344e5f','#75909b');
  path(ctx,[rim[1],rim[2],[rim[2][0],rim[2][1]+depth],[rim[1][0],rim[1][1]+depth]],'#293a50');
  path(ctx,rim,active?'#534537':'#304558',active?'#ffdfab':'#8497aa');
  if(cue)line(ctx,x-w*.37,y-12,x+w*.37,y-12,'#c3e9dc',2);
  text(ctx,title,x,y-4,w*.9,{ink:active?'#ffe4bb':'#ebf2fa',size:12});
  text(ctx,subtitle,x,y+(seam?18:22),w*.99,{ink:'#d1dce4',size:10});
}
function paintBridge(ctx,width,height,entry,draft,selector,preview){
  const selected=entry.choices.map((options,i)=>options.find(x=>x.id===draft.voicings[i]));
  const stations=[entry.starts,...selected.map(x=>x?.pitches??[])];
  const notes=entry.starts.concat(...entry.choices.flat().map(x=>x.pitches));
  const low=Math.min(...notes)-2, high=Math.max(...notes)+2;
  const noteTop=height*.20, noteBottom=height*.66;
  const yFor=midi=>noteBottom-(midi-low)/(high-low)*(noteBottom-noteTop);
  const stageXs=[.185,.50,.815].map(v=>v*width), stageY=height*.79;
  const stageWidth=Math.max(44,Math.min(106,width*.24));
  const targets=bridgeTargets(width,height), seams=targets.filter(x=>x.id.startsWith('mode'));
  const top=ctx.createLinearGradient(0,0,0,height);
  top.addColorStop(0,'#314453');top.addColorStop(.47,'#213441');top.addColorStop(1,'#172433');
  ctx.fillStyle=top;ctx.fillRect(0,0,width,height);
  const light=ctx.createRadialGradient(width*.49,44,8,width*.49,74,width*.62);
  light.addColorStop(0,'#b4c5dd34');light.addColorStop(.82,'#596f8700');
  ctx.fillStyle=light;ctx.fillRect(0,0,width,height);
  path(ctx,[[width*.19,height*.22],[width*.81,height*.22],[width*.977,stageY+25],[width*.023,stageY+25]],'#2b414dc9','#647c8b');
  for(let i=0;i<=10;i++){
    const p=i/10;
    line(ctx,width*(.19+.62*p),height*.22,width*(.023+.954*p),stageY+25,'#405968');
  }
  for(let i=0;i<7;i++){
    const p=(i/6)**1.5;
    line(ctx,width*(.19-.167*p),height*.22+(stageY+25-height*.22)*p,
      width*(.81+.167*p),height*.22+(stageY+25-height*.22)*p,'#48606d');
  }
  text(ctx,'共同音桥',13,21,width*.37,{align:'left',ink:'#fbe3bb',size:13});
  text(ctx,'完全同音 · 把声音接过去',width-13,21,width*.55,{align:'right',ink:'#ccdae6',size:10});
  text(ctx,'高',13,noteTop,18,{ink:'#c7d5de',size:10});
  text(ctx,'低',13,noteBottom,18,{ink:'#c7d5de',size:10});
  // The draft is the only source of the plotted pitch and articulation.
  // Before checking, no marks show whether a seam satisfies the count rule.
  for(let i=0;i<2;i++){
    if(!draft.modes[i])continue;
    const shared=stations[i].filter(n=>stations[i+1].includes(n)), separated=draft.modes[i]==='reattack';
    for(const note of shared){
      const y=yFor(note);
      line(ctx,stageXs[i]+8,y,stageXs[i+1]-8,y,separated?'#e6c992':'#a1e3d7',separated?2:3,separated);
      if(separated)path(ctx,[[seams[i].cx-4,y+6],[seams[i].cx+5,y],[seams[i].cx-4,y-6]],'#e9d2a7');
    }
  }
  if(preview!==null){
    const c=stageXs[Math.min(2,Math.max(0,preview))];
    const tint=ctx.createLinearGradient(c-stageWidth*.55,0,c+stageWidth*.55,0);
    tint.addColorStop(0,'#95dfce00');tint.addColorStop(.5,'#95dfce2a');tint.addColorStop(1,'#95dfce00');
    ctx.fillStyle=tint;ctx.fillRect(c-stageWidth*.55,height*.12,stageWidth*1.1,stageY-height*.10);
  }
  for(let i=0;i<stations.length;i++){
    const x=stageXs[i], isActive=selector==='voicing-'+(i-1)&&i>0, pitches=stations[i];
    line(ctx,x,noteTop-6,x,noteBottom+6,'#698696',1,true);
    for(const midi of pitches){
      const y=yFor(midi);
      line(ctx,x-stageWidth*.20,y,x+stageWidth*.20,y,'#94acbc',1);
      disc(ctx,x,y,6,i===0?'#b2c1e9':'#a5decf','#202d38');
      // Compact pitch names stay along the plinth; individual discs remain readable in a dense voicing.
    }
    deck(ctx,x,stageY,stageWidth,'第 '+(i+1)+' 站',pitches.length?pitchGroup(pitches):(i?'未写配置':'固定'),
      isActive,preview===i);
  }
  for(let i=0;i<2;i++){
    const r=seams[i], active=selector===r.id, mode=draft.modes[i];
    deck(ctx,r.cx,r.cy,r.w,'接缝 '+(i+1),mode?modeName(mode):'未写动作',active,false,true);
  }
}

function install(annex){
  const get=id=>annex.querySelector('#ctb-'+id);
  const refs=Object.fromEntries([
    'case','canvas','prompt','start','fallback','stage-help','slot','option','commit','reset','status','draft','preview','stop','check','audio-state','result',
  ].map(id=>[id,get(id)]));
  const canvas=refs.canvas,{slot,option}=refs,audioState=refs['audio-state'];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'), forced=matchMedia('(forced-colors: active)');
  let pixels;
  try{pixels=canvas.getContext('2d');}catch{/* The native path is complete. */}
  const stateByCase=Object.fromEntries(Object.keys(COMMON_TONE_CASES).map(id=>[id,{draft:newCommonToneDraft(),review:null}]));
  let id='guide', selection='voicing-0', audio=null, active=null, generation=0, frame=0;
  let sceneStation=null;
  const getEntry=()=>COMMON_TONE_CASES[id], getState=()=>stateByCase[id];
  const pickOptions = loc => loc.kind==='voicing'
    ? getEntry().choices[loc.at].map(({id:v,label,pitches})=>[v,label+' · '+pitchGroup(pitches)])
    : COMMON_TONE_MODES.map(mode=>[mode,modeName(mode)]);
  const stored=loc=>getState().draft[loc.kind==='voicing'?'voicings':'modes'][loc.at];
  const putOptions=(select,values,value)=>{select.replaceChildren(...values.map(([v,label])=>new Option(label,v)));select.value=value;};

  function paint(){
    if(!annex.open||canvas.hidden||!pixels)return;
    const rect=canvas.getBoundingClientRect(), {width,height}=rect;
    if(width<80||height<140)return;
    const ratio=Math.min(devicePixelRatio||1,2,1440/width), w=Math.round(width*ratio), h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    pixels.setTransform(w/width,0,0,h/height,0,0);
    paintBridge(pixels,width,height,getEntry(),getState().draft,selection,sceneStation);
    canvas.dataset.renderer='perspective';
  }
  function renderer(){
    canvas.hidden=forced.matches||!pixels;
    refs.fallback.hidden=!canvas.hidden;
    refs['stage-help'].hidden=canvas.hidden;
    if(canvas.hidden)delete canvas.dataset.renderer;
    else paint();
  }
  function renderDraft(){
    const entry=getEntry();
    refs.start.textContent='固定起点：'+pitchGroup(entry.starts)+'。';
    const rows=route.map(loc=>{
      const li=document.createElement('li'), val=stored(loc);
      li.dataset.ctbSlot=loc.id;
      li.dataset.value=val??'';
      const chosen=pickOptions(loc).find(([v])=>v===val)?.[1];
      const title=document.createElement('strong');title.textContent=loc.label+'：';
      li.append(title,chosen??'未写入');
      return li;
    });
    refs.draft.replaceChildren(...rows);
  }
  function renderReview(){
    const review=getState().review, result=refs.result;
    result.replaceChildren();
    if(!review){result.dataset.state='ready';return;}
    result.dataset.state=review.passed?'pass':'retry';
    const title=document.createElement('h4');
    title.textContent=review.passed?'成桥 · 两道接缝均符合本题约束':'需复核 · 两道接缝分别列出原因';
    const list=document.createElement('ol');
    review.seams.forEach((seam,i)=>{
      const li=document.createElement('li'), head=document.createElement('strong');
      li.dataset.ctbSeam=String(i);
      li.dataset.identityOk=String(seam.identityOk===true);
      li.dataset.articulationOk=String(seam.articulationOk===true);
      head.textContent='接缝 '+(i+1);
      const facts=[
        '相同实音：'+(seam.sharedMidi.length?pitchGroup(seam.sharedMidi):'无')+'。',
        '音高关系：'+seam.identityFeedback,
        '发声方式：'+seam.articulationFeedback,
      ].map(x=>{const p=document.createElement('p');p.textContent=x;return p;});
      li.append(head,...facts);list.append(li);
    });
    result.append(title,list);
  }
  function audioMessage(state,message){
    audioState.dataset.state=state;
    audioState.textContent=message;
  }
  function transportButtons(){
    const ready=Boolean(planCommonToneDraft(id,getState().draft));
    refs.preview.disabled=!annex.open||!ready||!!active;
    refs.check.disabled=!annex.open||!ready;
    refs.stop.disabled=!active;
  }
  function commitButton(){
    refs.commit.disabled=!annex.open||option.value===''||stored(locate(selection))===option.value;
  }
  function selectSlot(next){
    const info=locate(next);
    if(!info)return;
    selection=next;
    slot.value=next;
    putOptions(option,[['','选择一张卡'],...pickOptions(info)],stored(info)??'');
    refs.status.textContent=info.label+'。定位不会改写草稿。';
    commitButton();
    paint();
  }
  function redraw(){
    const entry=getEntry();
    refs.case.value=id;
    refs.prompt.textContent=entry.prompt;
    renderDraft();renderReview();transportButtons();commitButton();paint();
  }
  function stop(message='试听已停止。'){
    generation++;
    const playing=active;
    active=null;sceneStation=null;
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    playing?.graph?.stop();
    audioMessage('idle',message);
    transportButtons();paint();
  }
  function watchPreview(token,when,step){
    if(token!==generation||!active||!audio)return;
    if(document.hidden||!annex.open){stop('页面不可见，试听已停止。');return;}
    const time=(audio.currentTime-when)*1000;
    const next=time<0?null:Math.min(2,Math.floor(time/step));
    if(sceneStation!==next){sceneStation=next;paint();}
    frame=requestAnimationFrame(()=>watchPreview(token,when,step));
  }
  async function preview(){
    if(!annex.open||active)return;
    const plan=planCommonToneDraft(id,getState().draft);
    if(!plan)return;
    const token=++generation;
    active={token,graph:null};audioMessage('loading','正在启用本地试听。');transportButtons();
    try{
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)throw Error('Web Audio unavailable');
      if(!audio){
        audio=new Context();
        audio.addEventListener('statechange',()=>{
          if(active?.graph&&audio.state!=='running')stop('音频已中断。');
        });
      }
      await audio.resume();
      if(token!==generation||!active||!annex.open||document.hidden)return;
      if(audio.state!=='running')throw Error('Web Audio interrupted');
      const graph=scheduleBridgeAudio(audio,plan,{onEnded:()=>{
        if(token!==generation||!active)return;
        if(document.hidden||!annex.open){stop('页面不可见，试听已停止。');return;}
        active=null;sceneStation=null;
        if(frame)cancelAnimationFrame(frame);
        frame=0;
        audioMessage('complete','三站试听已结束。试听本身不计为核对。');
        transportButtons();paint();
      }});
      active.graph=graph;
      audioMessage('playing','正在试听当前三站。');
      if(!reduced.matches)watchPreview(token,graph.when,getEntry().stepMs);
    }catch{
      if(token===generation){stop();audioMessage('unavailable','此浏览器无法启用试听。仍可用文字谱完成核对。');}
    }
  }

  putOptions(refs.case,Object.values(COMMON_TONE_CASES).map(({id:v,title})=>[v,title]),id);
  putOptions(slot,route.map(({id:v,label})=>[v,label]),selection);
  selectSlot(selection);
  redraw();
  renderer();
  refs.case.addEventListener('change',()=>{
    const next=refs.case.value;
    if(!annex.open||next===id||!Object.hasOwn(COMMON_TONE_CASES,next))return;
    stop('已换案例，试听待命。');
    id=next;selectSlot('voicing-0');redraw();
  });
  slot.addEventListener('change',()=>{if(annex.open)selectSlot(slot.value);});
  option.addEventListener('change',commitButton);
  refs.commit.addEventListener('click',()=>{
    if(!annex.open||refs.commit.disabled)return;
    const loc=locate(selection), local=getState();
    stop('草稿已变更，旧试听已停止。');
    local.draft=setCommonToneChoice(id,local.draft,loc.kind,loc.at,option.value);
    local.review=null;
    refs.status.textContent='已写入'+loc.label+'。可换到下一处。';
    redraw();
  });
  refs.reset.addEventListener('click',()=>{
    if(!annex.open)return;
    stop('本题已重置，试听待命。');
    stateByCase[id]={draft:newCommonToneDraft(),review:null};
    selectSlot('voicing-0');redraw();
    refs.status.textContent='本题已重置；另一题草稿未改。';
  });
  refs.check.addEventListener('click',()=>{
    if(!annex.open||refs.check.disabled)return;
    const review=gradeCommonToneDraft(id,getState().draft);
    if(review.ready){getState().review=review;renderReview();}
  });
  refs.preview.addEventListener('click',preview);
  refs.stop.addEventListener('click',()=>stop());
  canvas.addEventListener('click',event=>{
    if(!annex.open||canvas.hidden)return;
    const r=canvas.getBoundingClientRect(), x=event.clientX-r.left, y=event.clientY-r.top;
    const hit=bridgeTargets(r.width,r.height).find(t=>x>=t.x&&y>=t.y&&x<t.x+t.w&&y<t.y+t.h);
    if(hit)selectSlot(hit.id);
  });
  canvas.addEventListener('keydown',event=>{
    if(!annex.open||canvas.hidden||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
       !['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const at=route.findIndex(x=>x.id===selection);
    const next=event.key==='Home'?0:event.key==='End'?route.length-1:
      Math.max(0,Math.min(route.length-1,at+(event.key==='ArrowLeft'?-1:1)));
    selectSlot(route[next].id);
  });
  annex.addEventListener('toggle',()=>{
    if(!annex.open)stop('已收起共同音桥，试听已停止。');
    else {transportButtons();commitButton();paint();}
  });
  forced.addEventListener?.('change',renderer);
  reduced.addEventListener?.('change',()=>{
    if(!active?.graph)return;
    if(frame)cancelAnimationFrame(frame);
    frame=0;sceneStation=null;paint();
    if(!reduced.matches)watchPreview(generation,active.graph.when,getEntry().stepMs);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize',paint);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('页面不可见，试听已停止。');});
  window.addEventListener('pagehide',()=>{if(active)stop('已离开页面。');});
}

const annex=globalThis.document?.querySelector('#ctb-annex');
if(annex)install(annex);
