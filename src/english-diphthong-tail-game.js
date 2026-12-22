import {
  ENGLISH_DIPHTHONG_RATE, ENGLISH_DIPHTHONG_CASES, ENGLISH_DIPHTHONG_DIRECTIONS, ENGLISH_DIPHTHONG_CONNECTIONS,
  blankEnglishDiphthongDraft, writeEnglishDiphthongDraft, gradeEnglishDiphthongDraft, englishDiphthongAudioPlan,
} from './english-diphthong-tail-model.js';
import {scheduleEnglishDiphthongTail} from './english-diphthong-tail-audio.js';

const fields=['tail','direction','connection'];
const facts=['timing','direction','continuous','accepted','complete'];
const room=document.getElementById('edt-room'),host=document.getElementById('edt-host');
const number=f=>(f/ENGLISH_DIPHTHONG_RATE).toFixed(3);
const pitch=midi=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12]+(Math.floor(midi/12)-1);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const panelData=c=>({tail:c.tails,direction:ENGLISH_DIPHTHONG_DIRECTIONS,connection:ENGLISH_DIPHTHONG_CONNECTIONS});
const inside=(p,x,y)=>Math.abs(x-p.x)<=p.width/2&&Math.abs(y-p.y)<=p.height/2;
const headings={tail:'1 · 尾滑落点 / TIMING',direction:'2 · 音色走向 / DIRECTION',connection:'3 · 起音选择 / CONNECTION'};

function poly(c,points,fill,stroke,w=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}
}
function segment(c,points,color,w=1,dash=[]){
  c.beginPath();c.setLineDash(dash);
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=w;c.stroke();c.setLineDash([]);
}
function circle(c,x,y,r,fill,stroke){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1.6;c.stroke();}
}
function text(c,word,x,y,size,color,max){
  c.fillStyle=color;c.font='700 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(word,x,y,Math.max(1,max));
}
function projection(w,h,options){
  return Object.fromEntries(fields.map((k,idx)=>{
    const items=options[k],stride=Math.min(Math.floor((w-8)/items.length),176);
    return [k,items.map(({id},i)=>({
      id,x:w/2+(i-(items.length-1)/2)*stride,y:h-157+idx*62,width:stride-3,height:46,
    }))];
  }));
}
function tile(c,r,label,selected){
  const {x,y,width}=r,d=width/2-1;
  const shape=[[x-d,y+13],[x+d,y+13],[x+d-4,y-14],[x-d+4,y-14]];
  poly(c,[shape[0],shape[1],[x+d-4,y+19],[x-d+4,y+19]],'#201c36','#574d77');
  poly(c,shape,selected?'#ffdb9e':'#403957',selected?'#fff1c7':'#9f90bc',selected?2:1);
  text(c,label,x,y,11,selected?'#2b2436':'#fff3e1',width-8);
}
function draw(c,w,h,entry,draft,liveFrame,hit,plan){
  const g=c.createLinearGradient(0,0,w*.54,h);
  g.addColorStop(0,'#4b354e');g.addColorStop(.33,'#342e4a');g.addColorStop(1,'#181e32');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  // Two work surfaces viewed downstage: immutable pitch rail and projected
  // vowel trajectory rail. Note cuts remain visible on both draft and reference.
  const left=w*.085,right=w*.915, map=f=>left+(right-left)*f/entry.frames;
  poly(c,[[w*.15,38],[w*.85,38],[right+8,96],[left-8,96]],'#473959','#aa91ad');
  poly(c,[[left-8,96],[right+8,96],[right+3,104],[left-3,104]],'#302844','#ac8fba');
  poly(c,[[w*.13,121],[w*.87,121],[right+11,178],[left-11,178]],'#353950','#8e8bae');
  poly(c,[[left-11,178],[right+11,178],[right+7,185],[left-7,185]],'#232a40','#7d7ca3');
  for(const p of [.18,.345,.51,.675,.84])segment(c,[[w*p,39],[w*(p-.07*(.5-p)),176]],'#d0bdd12e');
  text(c,'锁定音符轨 / SCORE',w/2,20,12,'#ffe0b6',w-15);
  text(c,'草稿元音轨 / VOWEL COLOUR',w/2,111,12,'#c0f6e7',w-15);
  segment(c,[[left,73],[right,73]],'#ada1c1',2);
  segment(c,[[left,156],[right,156]],'#9896ba',2);
  for(const [i,note] of entry.notes.entries()){
    const sx=map(note.start),ex=map(note.end),y=i===0?73:61;
    poly(c,[[sx,y-7],[ex,y-7],[ex,y+7],[sx,y+7]],'#e2bc8a','#ffe4bf');
    text(c,pitch(note.midi),(sx+ex)/2,y,12,'#292437',ex-sx-5);
    segment(c,[[sx,84],[sx,166]],'#eec79b',1,[3,4]);
  }
  let vowel='nucleus';
  const colors={nucleus:'#89dacc',offglide:'#e9b2e2'};
  const samplePlan=plan??englishDiphthongAudioPlan(entry,draft,'draft'), tail=entry.tails.find(x=>x.id===draft.tail);
  const noteStart=entry.notes[0].start,noteEnd=entry.notes.at(-1).end;
  const section=(from,to,color)=>segment(c,[[map(from),156],[map(to),156]],color,8);
  if(samplePlan?.glide){
    const {from,to,start,end}=samplePlan.glide;vowel=from;
    section(noteStart,start,colors[from]);
    if(end>start){
      const mix=c.createLinearGradient(map(start),156,map(end),156);
      mix.addColorStop(0,colors[from]);mix.addColorStop(1,colors[to]);section(start,end,mix);
    }
    section(end,noteEnd,colors[to]);
    text(c,entry.vowels.find(v=>v.id===from).ipa,(map(noteStart)+map(start))/2,140,11,colors[from],w*.35);
    text(c,entry.vowels.find(v=>v.id===to).ipa,(map(end)+map(noteEnd))/2,140,11,colors[to],w*.22);
  }else{
    section(noteStart,noteEnd,colors[vowel]);
    text(c,'主体色持续 / '+entry.vowels[0].ipa,w/2,140,11,colors[vowel],w-15);
  }
  if(tail&&!plan){
    segment(c,[[map(tail.start),133],[map(tail.start),171]],'#fff0b4',1.4,[2,3]);
    circle(c,map(tail.start),157,4,'#ffedba','#643d60');
  }
  if(samplePlan?.reattackAt!=null){
    const x=map(samplePlan.reattackAt);segment(c,[[x,134],[x,171]],'#ffbda6',2);
    circle(c,x,155,4.8,'#ffbda6','#4c3046');
  }
  if(Number.isFinite(liveFrame)){
    const x=map(clamp(liveFrame,0,entry.frames));
    segment(c,[[x,49],[x,166]],'#fff5d1',2);
  }
  text(c,'虚线连着谱定起音；色带不代表加音',w/2,193,10,'#dcd4e8',w-14);
  for(const k of fields){
    const targets=hit[k];
    text(c,headings[k],w/2,targets[0].y-25,10,'#ddd4eb',w-15);
    for(const option of targets){
      const label=k==='tail'?number(entry.tails.find(o=>o.id===option.id).start)+' s':
        k==='direction'?(option.id==='nucleus-offglide'?'主体 → 尾滑':'尾滑 → 主体'):
          option.id==='continuous'?'同音内连续':'再起音';
      tile(c,option,label,draft[k]===option.id);
    }
  }
}

if(room&&host){
  host.innerHTML=`
  <p class="edt-eyebrow">VOICE &amp; TEXT / ONE SYLLABLE, ONE TRAJECTORY</p>
  <h2>双元音尾滑音轨</h2>
  <p>把同一音节的两个元音成分放进谱定音符。先保持主体元音，在尾部滑向另一色彩；不要因为换了色彩，就在同一音内再起一次音。</p>
  <div class="edt-brief">
    <div class="edt-row"><label for="edt-case">练习案卷</label><select id="edt-case"></select></div>
    <h3 id="edt-title"></h3><p id="edt-word" lang="en"></p>
    <ul id="edt-score" class="edt-score" aria-label="锁定音符与工单要求"></ul>
    <p id="edt-coach" class="edt-note">导练提示：先确认谱定末音在哪里结束。尾滑是同一音节的一部分；它不是增加一个新音、延长末音或改动伴随的拍点。</p>
  </div>
  <div class="edt-layout">
    <section class="edt-panel" aria-labelledby="edt-stage">
      <h3 id="edt-stage">投影视听台 · 先看锁定音符</h3>
      <canvas id="edt-canvas" aria-hidden="true" hidden></canvas>
      <p class="edt-note" id="edt-map-help">上轨是固定节拍的谱面，下轨是草稿色带。点取三个横排的牌，可以改变一个决定；右侧等效控件也会同步。</p>
      <p class="edt-note" id="edt-fallback" hidden>投影不可用。谱面、下方原生选择和试听可完成同一张工单。</p>
    </section>
    <section class="edt-panel" aria-labelledby="edt-write">
      <h3 id="edt-write">选择每个排练决定</h3>
      <div class="edt-fields">
        <div><label for="edt-tail">开始尾滑的时刻</label><select id="edt-tail"></select></div>
        <div><label for="edt-direction">元音色彩走向</label><select id="edt-direction"></select></div>
        <div><label for="edt-connection">尾滑处是否再起音</label><select id="edt-connection"></select></div>
      </div>
      <p id="edt-draft-text" class="edt-note"></p>
      <div class="edt-actions">
        <button type="button" id="edt-check">核对三项</button><button type="button" id="edt-reset">清空本案</button>
      </div>
      <div id="edt-result" class="edt-receipt" role="status" aria-live="polite" hidden></div>
    </section>
  </div>
  <section class="edt-panel" aria-labelledby="edt-listen">
    <h3 id="edt-listen">试听台 · 色彩示意，不是人声</h3>
    <div class="edt-actions">
      <button type="button" id="edt-reference">听固定参考</button><button type="button" id="edt-draft">听当前草稿</button><button type="button" id="edt-stop" disabled>停止声音</button>
    </div>
    <p id="edt-audio" class="edt-audio edt-status" role="status" data-state="idle">未播放。只有主动选择试听才发声。</p>
    <p id="edt-monitor" class="edt-note"></p>
  </section>
  <p class="edt-note">两个谱例及时间窗是本工单的设定。试听只对比合成音色与起音，并不重现真人的口型、音质、辅音或全词拼读，也不用来判口音、发声健康或实唱水平。</p>
  <p class="edt-source">资料：<a href="https://acda-publications.s3.us-east-2.amazonaws.com/IJRCS/volumefour/ijrcs4_2_cook-cunningham.pdf#page=19">Madeleine Marshall · Juilliard 教学讲义影印（原件 p.19）</a>；<a href="https://mysticchorale.org/wp-content/uploads/2020/10/03-SINGING-101-by-Nick-Page-1-1-20-2.pdf#page=2">Nick Page · 合唱练习指引</a>；<a href="https://dictionary.cambridge.org/pronunciation/english/high" lang="en">Cambridge: high</a>；<a href="https://dictionary.cambridge.org/pronunciation/english/go" lang="en">Cambridge: go（US）</a>。</p>`;
  const $=id=>document.getElementById('edt-'+id),canvas=$('canvas');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
  const drafts=Object.fromEntries(Object.keys(ENGLISH_DIPHTHONG_CASES).map(id=>[id,blankEnglishDiphthongDraft()]));
  const oldStop=document.getElementById('lp-stop');
  let id='guide',graphics=null,targetRects=null,width=0,height=0,pixelRatio=1,layout='';
  let context,scheduled=null,playingPlan=null,sourceButton=null,epoch=0,raf=0,timer=0,resizeFrame=0,frame=null,live=false;
  const entry=()=>ENGLISH_DIPHTHONG_CASES[id],draft=()=>drafts[id];
  const element=(tag,copy)=>{const e=document.createElement(tag);e.textContent=copy;return e;};
  function status(state,copy){$('audio').dataset.state=state;$('audio').textContent=copy;}
  function paint(){
    if(!graphics||canvas.hidden||!room.open||!width||!height)return;
    const key=id+'/'+width+'/'+height;
    if(!targetRects||layout!==key){
      targetRects=projection(width,height,panelData(entry()));layout=key;canvas.dataset.projection=JSON.stringify(targetRects);
    }
    graphics.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    draw(graphics,width,height,entry(),draft(),frame,targetRects,playingPlan);
  }
  function resize(){
    if(!room.open)return;
    const space=canvas.parentElement.clientWidth;
    if(!forced.matches&&!graphics)try{graphics=canvas.getContext('2d');}catch{/* native inputs remain available */}
    const ok=Boolean(graphics&&!forced.matches&&space>=205);
    canvas.hidden=!ok;canvas.dataset.renderer=ok?'perspective':'unavailable';
    $('map-help').hidden=!ok;$('fallback').hidden=ok;
    if(!ok){targetRects=null;delete canvas.dataset.projection;return;}
    const bounds=canvas.getBoundingClientRect();
    width=bounds.width;height=bounds.height;pixelRatio=Math.min(devicePixelRatio||1,2);
    const w=Math.round(width*pixelRatio),h=Math.round(height*pixelRatio);
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    paint();
  }
  function queueResize(){
    if(!room.open||resizeFrame)return;
    resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});
  }
  function clearGrade(){
    const out=$('result');out.hidden=true;out.replaceChildren();for(const key of facts)delete out.dataset[key];
  }
  function stop(copy='',focus=false){
    const wasLive=live,trigger=sourceButton;
    ++epoch;clearTimeout(timer);cancelAnimationFrame(raf);timer=raf=0;
    scheduled?.stop();scheduled=null;playingPlan=null;sourceButton=null;frame=null;live=false;
    if(focus&&document.activeElement===$('stop')&&room.open&&trigger?.isConnected)trigger.focus({preventScroll:true});
    $('stop').disabled=true;
    if(wasLive&&copy)status('cancelled',copy);
    paint();
    return wasLive;
  }
  function editableChange(reason){
    if(!stop(reason))status('idle','未试听当前草稿。只有主动选择试听才发声。');
    $('monitor').textContent='';clearGrade();
  }
  function renderDraft(){
    const values=draft(),options=panelData(entry());
    const chosen=fields.map(k=>options[k].find(o=>o.id===values[k]));
    for(const k of fields)$(k).value=values[k]??'';
    $('draft-text').textContent='草稿：'+[
      chosen[0]?number(chosen[0].start)+' 秒开始尾滑':'未选时刻',
      chosen[1]?chosen[1].id==='nucleus-offglide'?'主体 → 尾滑':'尾滑 → 主体':'未选走向',
      chosen[2]?chosen[2].id==='continuous'?'同音内连续':'在尾滑处再起音':'未选连接',
    ].join('；')+'。';
    paint();
  }
  function renderCase(){
    const c=entry();
    $('case').value=c.id;$('title').textContent=c.title;
    $('word').textContent=c.word+' · '+c.ipa+' · 1 syllable';$('coach').hidden=c.id!=='guide';
    const rails=c.notes.map((note,i)=>element('li','锁定第 '+(i+1)+' 音：'+pitch(note.midi)+'（MIDI '+note.midi+'） · '+number(note.start)+'–'+number(note.end)+' 秒。'));
    const finalEnd=c.notes.at(-1).end;
    const timing=c.id==='guide'?'尾滑起点可落在 '+number(c.tailWindow.start)+'–'+number(c.tailWindow.end)+' 秒':
      '从末音结束点倒数，尾滑在提前 '+number(finalEnd-c.tailWindow.end)+'–'+number(finalEnd-c.tailWindow.start)+' 秒内开始';
    rails.push(element('li',timing+'；主体音色 '+c.vowels[0].ipa+' → 尾滑音色 '+c.vowels[1].ipa+'。'));
    $('score').replaceChildren(...rails);
    const options=panelData(c);
    for(const k of fields)$(k).replaceChildren(new Option('未选',''),...options[k].map(o=>
      new Option(k==='tail'?number(o.start)+' 秒':o.label,o.id)));
    renderDraft();
  }
  function write(field,value){
    if(!room.open||draft()[field]===value)return;
    const next=writeEnglishDiphthongDraft(entry(),draft(),field,value);
    if(next[field]===draft()[field])return;
    editableChange('改动草稿，旧试听已停止。');drafts[id]=next;renderDraft();
  }
  function check(){
    if(!room.open)return;
    const g=gradeEnglishDiphthongDraft(entry(),draft()),out=$('result');
    const list=document.createElement('ul');
    const line=(label,pass,whenTrue,whenFalse)=>element('li',label+'：'+(pass?'符合。'+whenTrue:'待修。'+whenFalse));
    list.append(
      line('时刻',g.timing,'换色开始处落在本题末音尾窗。','让主体色持续到锁定末音的末段，不要改变谱定起音或结束点。'),
      line('走向',g.direction,'主体色在先，尾滑色在后。','从主体元音走向尾滑元音，不能反放。'),
      line('连接',g.continuous,'尾滑不另起音。','保持同一音节；谱定多音不是在尾滑点新增一个起音。'),
    );
    out.replaceChildren(element('h4',g.accepted?'本案工单通过':g.complete?'请分别核对三个决定':'草稿尚未填完整'),list);
    for(const k of facts)out.dataset[k]=String(g[k]);
    out.hidden=false;
  }
  function described(plan,kind){
    const c=entry(), tail=plan.glide, starts=plan.notes.map(n=>pitch(n.midi)+' @ '+number(n.start)+' s');
    const route=tail?'色彩转折 '+number(tail.start)+'–'+number(tail.end)+' 秒（'+
      c.vowels.find(v=>v.id===tail.from).ipa+' → '+c.vowels.find(v=>v.id===tail.to).ipa+'）':'草稿没有写完整的尾滑色彩；保持主体色';
    return (kind==='reference'?'参考':'草稿')+' · 锁定谱音 '+starts.join(' / ')+' · '+route+
      (plan.reattackAt==null?'；不添加草稿起音。':'；草稿再起音 '+number(plan.reattackAt)+' 秒，不是谱定新音。');
  }
  async function audition(event,kind){
    if(!room.open)return;
    if(oldStop&&!oldStop.disabled)oldStop.click();
    stop();const expected=epoch,plan=englishDiphthongAudioPlan(entry(),draft(),kind);
    sourceButton=event.currentTarget;live=true;$('stop').disabled=false;$('monitor').textContent='';
    status('starting','正在启用合成试听…');
    try{
      const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!Audio)throw Error('No AudioContext');
      if(!context||context.state==='closed')context=new Audio();
      if(context.state!=='running')await context.resume();
      if(expected!==epoch||!room.open)return;
      if(context.state!=='running')throw Error('Audio context blocked');
      const at=context.currentTime+.035;
      scheduled=scheduleEnglishDiphthongTail(context,context.destination,plan,at);
      playingPlan=plan;$('monitor').textContent=described(plan,kind);paint();
      status('playing',kind==='reference'?'正在试听固定参考。':'正在试听当前草稿。');
      const tick=()=>{
        if(expected!==epoch)return;
        if(context.currentTime>=scheduled.endTime){
          stop('',true);status('ended','合成试听已自然播放到结尾。');return;
        }
        if(!reduced.matches&&!forced.matches&&graphics&&!canvas.hidden){
          frame=Math.floor((context.currentTime-at)*ENGLISH_DIPHTHONG_RATE);paint();raf=requestAnimationFrame(tick);
        }else timer=setTimeout(tick,Math.min(90,Math.max(16,(scheduled.endTime-context.currentTime)*1000)));
      };
      tick();
    }catch{
      if(expected!==epoch)return;
      stop('',true);status('unavailable','声音不可用。仍可核对时间、走向和连接，但未进行试听。');
    }
  }
  function close(){
    if(!stop('关闭选练，旧试听已停止。')&&$('audio').dataset.state!=='cancelled')
      status('idle','未播放。只有主动选择试听才发声。');
    clearGrade();$('monitor').textContent='';
  }
  $('case').append(...Object.values(ENGLISH_DIPHTHONG_CASES).map(c=>new Option(c.title,c.id)));
  $('case').addEventListener('change',e=>{
    const value=e.target.value;if(!room.open||value===id||!Object.hasOwn(ENGLISH_DIPHTHONG_CASES,value))return;
    editableChange('换到另一份案卷，旧试听已停止。');id=value;renderCase();
  });
  for(const k of fields)$(k).addEventListener('change',e=>write(k,e.target.value||null));
  $('check').addEventListener('click',check);
  $('reset').addEventListener('click',()=>{if(room.open){editableChange('清空本案，旧试听已停止。');drafts[id]=blankEnglishDiphthongDraft();renderDraft();}});
  $('reference').addEventListener('click',e=>audition(e,'reference'));
  $('draft').addEventListener('click',e=>audition(e,'draft'));
  $('stop').addEventListener('click',()=>stop('已停止声音。',true));
  canvas.addEventListener('click',e=>{
    if(!e.isTrusted||e.button!==0||!room.open||canvas.hidden||!targetRects)return;
    const bounds=canvas.getBoundingClientRect(),x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    for(const field of fields){
      const target=targetRects[field].find(r=>inside(r,x,y));
      if(target){write(field,target.id);return;}
    }
  });
  // Native toggle can coalesce a close and synchronous re-open, so clear
  // before the trusted summary's default closing action, as well as on toggle.
  room.querySelector('summary').addEventListener('click',e=>{if(room.open&&!e.defaultPrevented)close();});
  room.addEventListener('toggle',()=>{if(room.open)queueResize();else close();});
  document.addEventListener('click',e=>{
    if(live&&e.target.closest?.('#lp-tune,#lp-hear-a,#lp-hear-b,#lp-example'))stop('已切回唱词焦点排练场的试听。');
  },true);
  document.addEventListener('keydown',e=>{
    if(!live||e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
       e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
    e.preventDefault();stop('已停止声音。',true);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
  window.addEventListener('pagehide',()=>stop());
  if(typeof ResizeObserver==='function')new ResizeObserver(queueResize).observe(host);
  else window.addEventListener('resize',queueResize);
  forced.addEventListener?.('change',queueResize);
  reduced.addEventListener?.('change',()=>{frame=null;paint();});
  renderCase();queueResize();
}
