import {
  BOW_TREMOLO_CASES, BOW_TREMOLO_CHOICES, blankBowTremoloDraft,
  setBowTremoloChoice, gradeBowTremolo, planBowTremolo,
} from './bow-tremolo-model.js';
import {scheduleTremolo} from './bow-tremolo-audio.js';

const room=document.getElementById('btr-room'), host=document.getElementById('btr-host');
const axes=['measured','unmeasured','release'];
const names={measured:'有量细分',unmeasured:'自由不锁拍',release:'收弓与邻音'};
const optionNames={aligned:'方案 A',shifted:'方案 B','free-a':'方案 C','free-b':'方案 D','beat-locked':'方案 E',
  within:'方案 F',early:'方案 G',late:'方案 H'};
const idle='尚未试听。仅主动按试听才发声。';
const quiet='弓段轨台已静音。取消静音不会自动播放。';
const palette={ink:'#eff1e4',gold:'#ffd196',ice:'#bee4ed',muted:'#adcbce',edge:'#7ba2a9',cue:'#cddaad'};
const form=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};
const format=frames=>Number((frames/48).toFixed(2))+' ms';
const range=(a,b)=>format(a)+' 至 '+format(b);

function line(ctx,a,b,stroke=palette.edge,width=1) {
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
}
function polygon(ctx,pts,fill,stroke) {
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function text(ctx,label,x,y,max,fill=palette.ink,size=11,align='center') {
  ctx.fillStyle=fill;ctx.font='700 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(label,x,y,Math.max(1,max));
}
function bg(ctx,w,h) {
  const color=ctx.createLinearGradient(0,0,w*.55,h);
  color.addColorStop(0,'#34515b');color.addColorStop(.47,'#263f49');color.addColorStop(1,'#1d2d35');
  ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
}
function timeLimits(score,axis) {
  const note=axis==='measured'?score.measured:score.unmeasured;
  const margin=Math.round(score.beatFrames*.13);
  return [Math.max(0,note.start-margin),axis==='release'?score.cue.end+margin:note.end+margin];
}
function gridFor(score,axis,min,max) {
  if(axis==='measured')return [...score.measured.grid,score.measured.end];
  const grid=[];
  for(let n=score.unmeasured.start;n<=max;n+=score.beatFrames)if(n>=min)grid.push(n);
  return grid;
}
function visiblePlan(score,axis,value) {
  let proposal=blankBowTremoloDraft();
  // Show the same illustrative free pulse when comparing releases.
  if(axis==='release')proposal=setBowTremoloChoice(proposal,'unmeasured','free-a');
  if(axis==='unmeasured')proposal=setBowTremoloChoice(proposal,'release','within');
  proposal=setBowTremoloChoice(proposal,axis,value);
  return planBowTremolo(score,proposal);
}
function rowsFor(score,axis) {
  return BOW_TREMOLO_CHOICES[axis].map(id=>{
    const p=visiblePlan(score,axis,id);
    return {id,p,gesture:p.tremolo.find(n=>n.kind===(axis==='measured'?'measured':'unmeasured'))??null};
  });
}
function projected(width,rows,field) {
  const w=Math.max(1,width-18);
  return rows.map(({id},i)=>({id,x:width/2,y:153+i*64,width:w,height:54,field}));
}
function header(ctx,w,score,axis,from,to,x) {
  const start=score.measured.start, end=score.frames;
  const x0=n=>10+(n/Math.max(end,1))*(w-20);
  text(ctx,'原谱范围 · 同一单音',w/2,15,w-14,palette.gold,12);
  polygon(ctx,[[12,26],[w-12,26],[w-8,57],[8,57]],'#243338',palette.edge);
  for(const [note,color,label] of [[score.measured,palette.gold,'有量'],[score.unmeasured,palette.ice,'自由'],[score.cue,palette.cue,'']]){
    line(ctx,[x0(note.start),38],[x0(note.end),38],color,8);
    if(label)text(ctx,label,(x0(note.start)+x0(note.end))/2,49,Math.max(18,x0(note.end)-x0(note.start)),color,9);
  }
  line(ctx,[x0(start),28],[x0(start),52],palette.edge);
  text(ctx,'比较：'+names[axis],w/2,73,w-16,palette.gold,12);
  text(ctx,axis==='release'?'浅绿＝必须完整的下一声':axis==='measured'?'细线＝原谱等分尺':'细线仅为拍线参照，不给自由震音定格数',
    w/2,91,w-15,palette.muted,10);
  const [x1,x2]=[x(from),x(to)];
  line(ctx,[x1,119],[x2,119],palette.edge);
  text(ctx,format(from),x1,109,80,palette.muted,9,'left');
  text(ctx,format(to),x2,109,80,palette.muted,9,'right');
}
function draw(ctx,w,h,score,field,rows,hit,chosen,playhead) {
  bg(ctx,w,h);
  const [from,to]=timeLimits(score,field), start=field==='measured'?score.measured.start:score.unmeasured.start,
    tail=field==='measured'?score.measured.end:score.unmeasured.end;
  const left=Math.min(118,Math.max(55,w*.23)),right=w-17;
  const x=n=>left+Math.max(0,Math.min(1,(n-from)/(to-from)))*(right-left);
  header(ctx,w,score,field,from,to,x);
  const ruler=gridFor(score,field,from,to);
  for(const [i,row] of rows.entries()){
    const {gesture,id,p}=row,{y}=hit[i],selected=id===chosen,edge=selected?palette.gold:palette.edge;
    polygon(ctx,[[13,y-27],[w-13,y-27],[w-9,y+27],[9,y+27]],selected?'#433f35':'#2a4047',edge);
    polygon(ctx,[[9,y+27],[w-9,y+27],[w-15,y+30],[15,y+30]],'#192c33',edge);
    text(ctx,optionNames[id],16,y-7,left-24,selected?palette.gold:palette.ink,11,'left');
    if(gesture)text(ctx,gesture.strokes.length+' 笔',16,y+8,left-24,palette.muted,9,'left');
    const a=x(start),b=x(tail);
    ctx.fillStyle='#203137';ctx.fillRect(a,y-14,Math.max(1,b-a),28);
    for(const g of ruler)line(ctx,[x(g),y-16],[x(g),y+16],'#507076');
    line(ctx,[a,y-18],[a,y+18],palette.muted);
    line(ctx,[b,y-18],[b,y+18],palette.muted);
    if(field==='release'){
      line(ctx,[x(p.cue.start),y+14],[x(p.cue.end),y+14],palette.cue,3);
      line(ctx,[x(p.cue.start),y-18],[x(p.cue.start),y+16],palette.cue,1);
      line(ctx,[x(p.cue.end),y+9],[x(p.cue.end),y+19],palette.cue,1);
    }
    if(gesture){
      const stroke=selected?palette.gold:palette.ice;
      const seq=gesture.strokes.map((n,j)=>[x(n),y+(j%2?8:-8)]);
      let last=null;
      for(const point of seq){
        if(last)line(ctx,last,point,stroke,1.35);
        ctx.beginPath();ctx.arc(...point,2.3,0,Math.PI*2);ctx.fillStyle=stroke;ctx.fill();last=point;
      }
      if(last)line(ctx,last,[x(gesture.end),y],stroke,1.6);
      line(ctx,[x(gesture.end),y-9],[x(gesture.end),y+9],stroke,1.8);
    }
    if(selected&&Number.isFinite(playhead)&&playhead>=from&&playhead<=to)
      line(ctx,[x(playhead),y-22],[x(playhead),y+22],'#fff4d9',2);
  }
}

if(room&&host){
  host.innerHTML=
    '<p class="btr-kicker">BOW WORKSHOP / ONE PITCH, TWO CLOCKS</p>'+
    '<h2>单音震音接力台</h2><p class="btr-note">同一音上的往返弓笔可以照着谱定的细分，也可以不锁定这些细格。比较实际起点和末端，不把弓笔数量当作唯一证据。</p>'+
    '<section class="btr-panel" aria-labelledby="btr-score-title"><h3 id="btr-score-title">谱面工单</h3>'+
    '<div class="btr-row"><label for="btr-case">案卷<select id="btr-case" autocomplete="off"></select></label>'+
    '<label for="btr-field">比较轨<select id="btr-field" autocomplete="off"></select></label></div>'+
    '<div id="btr-notation"></div></section>'+
    '<div class="btr-layout"><section class="btr-panel" aria-labelledby="btr-stage-title"><h3 id="btr-stage-title">透视弓轨与授时尺</h3>'+
    '<canvas id="btr-canvas" aria-hidden="true" hidden></canvas>'+
    '<p id="btr-map-help" class="btr-note" hidden>点任一弓轨行，就把该方案写到本案相应字段。折线是相邻换弓位置的示意，不是手部运动。</p>'+
    '<p class="btr-note" id="btr-fallback" hidden>投影不可用。每条方案的时间在下方可读，三个原生选择器可以完整填写。</p>'+
    '<details id="btr-time-detail"><summary>当前比较轨 · 时间文字版</summary><ul id="btr-text"></ul></details></section>'+
    '<section class="btr-panel" aria-labelledby="btr-edit-title"><h3 id="btr-edit-title">调度草稿</h3>'+
    '<div class="btr-row"><label for="btr-measured">有量段<select id="btr-measured" autocomplete="off"></select></label>'+
    '<label for="btr-unmeasured">自由段<select id="btr-unmeasured" autocomplete="off"></select></label>'+
    '<label for="btr-release">收弓<select id="btr-release" autocomplete="off"></select></label></div>'+
    '<p id="btr-draft" class="btr-note"></p><div class="btr-buttons"><button id="btr-check" type="button">核对本案</button>'+
    '<button id="btr-reset" type="button">清空本案</button></div><div id="btr-result" role="status" hidden></div></section></div>'+
    '<section class="btr-panel" aria-labelledby="btr-play-title"><h3 id="btr-play-title">听弓笔，不猜方向</h3>'+
    '<div class="btr-buttons"><button id="btr-source" type="button">听原谱示范</button><button id="btr-play" type="button">听当前草稿</button>'+
    '<button id="btr-mute" type="button" aria-pressed="false">全室静音</button><button id="btr-stop" type="button" disabled>停止试听</button></div>'+
    '<p id="btr-audio" data-state="idle" role="status">'+idle+'</p></section>'+
    '<p class="btr-note">“自由”不等于随机、特定的弓笔数或一定不匀。本案只选不锁拍的示范，并守住固定起止边界。两个方案的弓笔组织不同，均可核对；合成声音不判断真实运弓、弓速或音色。</p>';
  const $=id=>document.getElementById('btr-'+id);
  const canvas=$('canvas'),mute=document.getElementById('brs-muted');
  const forced=matchMedia('(forced-colors: active)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const drafts=new Map(BOW_TREMOLO_CASES.map(c=>[c.id,blankBowTremoloDraft()]));
  let model=BOW_TREMOLO_CASES[0], field=axes[0], computed=[], context=null, geometry=[], ctx=null, shownPreviously=null,
      width=0,height=0,scale=1,resizeFrame=0,animation=0,revision=0,busy=false,graph=null,starter=null,head=null;
  const draft=()=>drafts.get(model.id);
  const status=(state,label)=>{$('audio').dataset.state=state;$('audio').textContent=label;};
  const refreshMute=()=>{$('mute').setAttribute('aria-pressed',String(Boolean(mute?.checked)));};
  const nav=()=>{if(room.open&&!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});};
  const resultKeys=['measured','unmeasured','release','complete','passed'];
  function clearGrade(){
    const out=$('result');out.hidden=true;out.replaceChildren();
    for(const k of resultKeys)delete out.dataset[k];
  }
  function repaint(){
    if(!room.open||!context||canvas.hidden||!width||!height)return;
    context.setTransform(scale,0,0,scale,0,0);
    draw(context,width,height,model,field,computed,geometry,draft()[field],head);
  }
  function resize(){
    if(!room.open)return;
    if(!context&&!forced.matches)try{context=canvas.getContext('2d');}catch{/* alternate controls remain */}
    const show=Boolean(context&&!forced.matches&&canvas.parentElement.clientWidth>=170);
    canvas.hidden=!show;canvas.dataset.renderer=show?'perspective':'unavailable';
    $('fallback').hidden=show;$('map-help').hidden=!show;
    if(!show&&shownPreviously!==false)$('time-detail').open=true;
    shownPreviously=show;
    if(!show){geometry=[];delete canvas.dataset.projection;return;}
    const heightCss=String(134+computed.length*64+13)+'px';
    if(canvas.style.height!==heightCss)canvas.style.height=heightCss;
    const rect=canvas.getBoundingClientRect();
    width=rect.width;height=rect.height;scale=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(width*scale))canvas.width=Math.round(width*scale);
    if(canvas.height!==Math.round(height*scale))canvas.height=Math.round(height*scale);
    geometry=projected(width,computed,field);
    canvas.dataset.projection=JSON.stringify(geometry);
    repaint();
  }
  function reading(){
    const heading=form('strong','同一音高 '+model.pitch+' · '+model.subdivisions+' 等分／拍');
    const fixed=form('span','有量 '+range(model.measured.start,model.measured.end)+'；自由 '+range(model.unmeasured.start,model.unmeasured.end)+'。');
    const cue=form('span','下一声 '+range(model.cue.start,model.cue.end)+'，必须与震音尾端分清。');
    $('notation').replaceChildren(heading,fixed,cue);
  }
  function labels(){
    $('text').replaceChildren(...computed.map(({id,gesture,p})=>{
      const name=optionNames[id];
      const time=gesture?'起笔 '+gesture.strokes.map(format).join('、')+'；收弓 '+format(gesture.end)+'。':'没有写入这一段。';
      const el=form('li',name+'：'+time+(field==='release'?' 下一声 '+range(p.cue.start,p.cue.end)+'。':''));
      el.dataset.choice=id;
      return el;
    }));
  }
  function render(){
    $('case').value=model.id;$('field').value=field;
    for(const axis of axes)$(axis).value=draft()[axis]??'';
    const copy=axes.map(k=>names[k]+'：'+(optionNames[draft()[k]]??'未选')).join('；');
    $('draft').textContent=copy+'。';
    $('play').disabled=!axes.some(k=>draft()[k]);
    computed=rowsFor(model,field);labels();reading();
    nav();
  }
  function halt(next='',focus=false){
    const on=busy;
    ++revision;if(animation)cancelAnimationFrame(animation);animation=0;
    graph?.stop();graph=null;busy=false;head=null;
    if(focus&&document.activeElement===$('stop')&&starter?.isConnected&&!starter.disabled)starter.focus({preventScroll:true});
    $('stop').disabled=true;starter=null;
    if(next&&on)status('cancelled',next);
    repaint();return on;
  }
  function revise(copy){
    if(!halt(copy)){if(mute?.checked)status('muted',quiet);else status('idle',idle);}
    clearGrade();
  }
  function choose(axis,value){
    if(!room.open||!axes.includes(axis))return;
    const previous=draft(),choice=value||null;
    if(choice&&!BOW_TREMOLO_CHOICES[axis].includes(choice))return;
    if(previous[axis]===choice){field=axis;render();return;}
    revise('已改动弓轨，旧试听停止。');
    const d=setBowTremoloChoice(previous,axis,choice);
    drafts.set(model.id,d);field=axis;render();
  }
  function check(){
    if(!room.open)return;
    const receipt=gradeBowTremolo(model,draft()),out=$('result');
    for(const k of resultKeys)out.dataset[k]=String(receipt[k]);
    const messages={
      measured:['每笔与规定细分对齐。','数量相同不够：看每一笔是否落在原谱细分。'],
      unmeasured:['本案采用不锁拍的流动示范。','本案的自由弓笔不使用反复对拍的写法。'],
      release:['尾端与下一声的范围相互独立。','核对收弓：不能少掉指定时值，也不能压进下一声。'],
    };
    const list=form('ul');
    for(const k of axes)list.append(form('li',names[k]+'：'+messages[k][receipt[k]?0:1]));
    out.replaceChildren(form('strong',receipt.passed?'此案核对通过':receipt.complete?'请按三条证据修订':'有方案尚未选择'),list);
    out.hidden=false;
  }
  async function audition(mode,event){
    if(!room.open)return;
    if(mute?.checked){
      halt('',true);status('muted',quiet);return;
    }
    const plan=planBowTremolo(model,draft(),mode);
    if(!plan.tremolo.length){status('idle','尚未写入能试听的弓笔。先填写草稿，再主动试听。');return;}
    document.dispatchEvent(new Event('btr-start-audio'));
    halt();const token=revision;starter=event.currentTarget;busy=true;$('stop').disabled=false;
    status('starting','正在准备合成试听。');
    try{
      const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!Audio)throw Error('Web Audio unavailable');
      if(!ctx||ctx.state==='closed')ctx=new Audio();
      if(ctx.state!=='running')await ctx.resume();
      if(token!==revision||!room.open||mute?.checked)return;
      if(ctx.state!=='running')throw Error('Web Audio unavailable');
      const at=ctx.currentTime+.045;
      graph=scheduleTremolo(ctx,ctx.destination,plan,at,()=>{
        if(token!==revision||!busy)return;
        halt('',true);status('ended','合成试听自然播放结束。');
      });
      status('playing',mode==='reference'?'正在试听原谱示范。':'正在试听当前草稿；未写入的弓段不自动补齐。');
      if(!reduced.matches&&!forced.matches&&!canvas.hidden&&mode==='draft'){
        function tick(){
          if(token!==revision||!busy)return;
          head=(ctx.currentTime-at)*48000;repaint();animation=requestAnimationFrame(tick);
        }
        animation=requestAnimationFrame(tick);
      }
    }catch{
      if(token!==revision)return;
      halt('',true);status('unavailable','不能启动音频。仍可用轨道和文字核对。');
    }
  }
  function close(){
    if(!halt('关闭选练，旧试听停止。')&&$('audio').dataset.state!=='cancelled')status('idle',idle);
    clearGrade();
  }
  $('case').append(...BOW_TREMOLO_CASES.map(c=>new Option(c.label,c.id)));
  $('field').append(...axes.map(k=>new Option(names[k],k)));
  for(const axis of axes){
    $(axis).append(new Option('未选择',''),...BOW_TREMOLO_CHOICES[axis].map(v=>new Option(optionNames[v],v)));
    $(axis).addEventListener('change',e=>choose(axis,e.currentTarget.value));
  }
  $('case').addEventListener('change',e=>{
    const next=BOW_TREMOLO_CASES.find(c=>c.id===e.currentTarget.value);
    if(!room.open||!next||next===model)return;
    revise('已换卷，旧试听停止。');model=next;field=axes[0];render();
  });
  $('field').addEventListener('change',e=>{
    const next=e.currentTarget.value;
    if(room.open&&axes.includes(next)){field=next;head=null;render();}
  });
  $('check').addEventListener('click',check);
  $('reset').addEventListener('click',()=>{
    if(!room.open)return;revise('草稿已清空，旧试听停止。');drafts.set(model.id,blankBowTremoloDraft());render();
  });
  $('source').addEventListener('click',e=>audition('reference',e));
  $('play').addEventListener('click',e=>audition('draft',e));
  $('stop').addEventListener('click',()=>halt('已停止试听。',true));
  $('mute').addEventListener('click',()=>{if(room.open&&mute)mute.click();});
  mute?.addEventListener('change',()=>{
    refreshMute();if(!room.open)return;
    if(mute.checked){
      halt('',true);status('muted',quiet);
    }else if($('audio').dataset.state==='muted')status('idle',idle);
  });
  canvas.addEventListener('click',e=>{
    if(!e.isTrusted||e.button!==0||canvas.hidden||!room.open)return;
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const hit=geometry.find(t=>t.field===field&&Math.abs(x-t.x)<=t.width/2&&Math.abs(y-t.y)<=t.height/2);
    if(hit)choose(field,hit.id);
  });
  room.querySelector('summary').addEventListener('click',e=>{if(room.open&&!e.defaultPrevented)close();});
  room.addEventListener('toggle',()=>{if(room.open){
    refreshMute();if(mute?.checked&&$('audio').dataset.state==='idle')status('muted',quiet);nav();
  }else close();});
  document.addEventListener('brs-start-audio',()=>halt('已切换到原弓段练习的试听。',true));
  document.addEventListener('keydown',e=>{
    if(!busy||e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||
       e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
    e.preventDefault();halt('已停止试听。',true);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)halt('离开画面，试听停止。');});
  window.addEventListener('pagehide',()=>halt());
  if(typeof ResizeObserver==='function')new ResizeObserver(nav).observe(host);
  else addEventListener('resize',nav);
  forced.addEventListener?.('change',nav);
  reduced.addEventListener?.('change',()=>{if(reduced.matches&&animation){cancelAnimationFrame(animation);animation=0;head=null;repaint();}});
  refreshMute();render();
}
