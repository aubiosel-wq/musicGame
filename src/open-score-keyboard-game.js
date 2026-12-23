import {OPEN_SCORE_CASES,blankOpenScoreDraft,setOpenScoreChoice,gradeOpenScore,planOpenScore} from './open-score-keyboard-model.js';
import {scheduleOpenScore} from './open-score-keyboard-audio.js';

const room=document.getElementById('osk-room'),host=document.getElementById('osk-host');
const voices=['soprano','inner','double','bass'],editable=['inner','double'];
const fields=['reading','preservation','reach','complete','passed'];
const clefs={treble:['高音谱号','G',2],alto:['中音谱号','C',4],tenor:['次中音谱号','C',6],bass:['低音谱号','F',6]};
const hands={left:'左手',right:'右手',omit:'不弹此音'};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=n=>Number.isInteger(n)?names[n%12]+(Math.floor(n/12)-1):'未读出';
const stepName=n=>n>=0&&n<=8?'第 '+(Math.floor(n/2)+1)+(n%2?' 间':' 线'):
  (n>8?'第五线上方 ':'第一线下方 ')+Math.abs(n-(n>8?8:0))+' 个线间步';
const accidental=n=>n>0?'升号':n<0?'降号':'无临时升降号';
const label=(n)=>[clefs[n.clef][0],stepName(n.step),accidental(n.accidental),n.hold?'连入延续，不重新起音':null].filter(Boolean).join(' · ');
const num=v=>Number.isFinite(v)?String(v):'—';
const element=(tag,value)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;return e;};
const sourceOptions=(s,v)=>s.voices.find(n=>n.id===v);

function line(c,x,y,a,b,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function box(c,pts,fill,stroke){
  c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function text(c,label,x,y,size,color,max){
  c.font='700 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.fillText(label,x,y,Math.max(1,max));
}
function discs(c,x,y,r,color){
  c.beginPath();c.ellipse(x,y,r,r*.68,-.22,0,2*Math.PI);c.fillStyle=color;c.fill();
}
function targets(w,y,items){
  if(!items.length)return [];
  const stride=Math.min(150,Math.floor((w-8)/items.length));
  return items.map((id,i)=>({id,x:w/2+(i-(items.length-1)/2)*stride,y,width:stride-3,height:46}));
}
function projection(w,voice){
  return {note:targets(w,83,voices),pitch:targets(w,265,voice?.pitchChoices?.map(String)??[]),
    hand:targets(w,332,voice?.fixedHand?[]:Object.keys(hands))};
}
function tile(c,t,word,on){
  const {x,y,width}=t,h=17,d=width/2-1;
  box(c,[[x-d,y+h],[x+d,y+h],[x+d-3,y-h],[x-d+3,y-h]],on?'#ffc88d':'#2b4c61',on?'#fff0cf':'#8eb2c6');
  box(c,[[x-d,y+h],[x+d,y+h],[x+d-2,y+h+4],[x-d+2,y+h+4]],'#16283d');
  text(c,word,x,y,12,on?'#253746':'#f3efde',width-8);
}
function draw(c,w,h,slice,draft,active,layout,span,caseModel,time) {
  const gradient=c.createLinearGradient(0,0,w*.7,h);
  gradient.addColorStop(0,'#36566c');gradient.addColorStop(.35,'#203955');gradient.addColorStop(1,'#14263b');
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  text(c,'四层开放谱 · 从下往上数线间',w/2,17,12,'#ffe3b9',w-12);
  for(const [i,t] of layout.note.entries()){
    const n=sourceOptions(slice,t.id),s=t.width/2-2,x=t.x,sh=t.id===active,hue=sh?'#ffcf95':'#b3dce8';
    box(c,[[x-s,105],[x+s,105],[x+s-4,59],[x-s+4,59]],sh?'#413b43':'#233f58',hue);
    line(c,x-s,105,x+s,105,'#0c2537',4);
    for(let st=0;st<=8;st+=2)line(c,x-s+6,97-st*3,x+s-5,97-st*3,'#9ab2bc');
    for(let st=-2;st>=n.step;st-=2)line(c,x-1,97-st*3,x+15,97-st*3,'#c5d6dd');
    for(let st=10;st<=n.step;st+=2)line(c,x-1,97-st*3,x+15,97-st*3,'#c5d6dd');
    text(c,clefs[n.clef][1],x-s+11,97-clefs[n.clef][2]*3,11,'#ddebeb',14);
    const noteY=97-n.step*3;
    discs(c,x+6,noteY,5,hue);
    if(n.accidental)text(c,n.accidental>0?'♯':'♭',x-3,noteY,9,hue,10);
    text(c,n.label+(n.hold?' · 延':''),x,117,10,hue,t.width-4);
    if(i<3)line(c,x+s+3,110,x+s+9,110,'#688199');
  }
  const allotted=slice.voices.map(n=>{
    const choice=n.fixedHand?{midi:n.midi,hand:n.fixedHand}:draft[n.id];
    return {note:n,...choice};
  });
  const actual=allotted.filter(a=>a.hand!=='omit'&&Number.isInteger(a.midi));
  const lo=Math.min(36,...actual.map(a=>a.midi)),hi=Math.max(84,...actual.map(a=>a.midi));
  const xof=n=>12+(n-lo)/(hi-lo)*(w-24);
  box(c,[[w*.12,151],[w*.88,151],[w-6,217],[6,217]],'#223d50','#99bdc4');
  box(c,[[6,217],[w-6,217],[w-11,225],[11,225]],'#0d2539','#527786');
  for(let p=lo;p<=hi;p++){
    const x=xof(p);
    if(p%12===0){line(c,x,167,x,211,'#95b3bd');text(c,pitch(p),x,214,8,'#afd0d8',18);}
    else line(c,x,182,x,198,'#466776');
  }
  const lanes=[{id:'left',y:174,col:'#f0b683'},{id:'right',y:195,col:'#9fe8f4'}];
  for(const {id,y,col} of lanes){
    const min=span[id+'Min'],max=span[id+'Max'];
    line(c,12,y,w-12,y,'#668899');
    if(Number.isFinite(min)&&Number.isFinite(max)){
      line(c,xof(min),y,xof(max),y,col,6);
      discs(c,xof(min),y,4,col);discs(c,xof(max),y,4,col);
    }
    text(c,hands[id]+'跨距 '+num(span[id+'Span']),w/2,y-9,10,col,w-10);
  }
  for(const {note,midi,hand} of actual){
    if(!Object.hasOwn(hands,hand))continue;
    const y=hand==='left'?174:195,x=xof(midi),p=layout.note.find(k=>k.id===note.id);
    if(note.id===active){
      c.setLineDash([4,4]);line(c,p.x,124,x,y,'#ffe6bd',1.6);c.setLineDash([]);
    }
    discs(c,x,y,4,note.id===active?'#fff0c9':'#ebfafc');
  }
  if(Number.isFinite(time)){
    const ready=time/(caseModel.beatMs/1000);
    if(ready>=slice.start&&ready<slice.end)line(c,w*.23,229,w*(.23+(ready-slice.start)/(slice.end-slice.start)*.54),229,'#ffca95',2);
  }
  text(c,'写下选中声部的音高',w/2,237,10,'#bde6ed',w-14);
  text(c,'分配两手，或明确不弹',w/2,303,10,'#bde6ed',w-14);
  if(layout.pitch.length)for(const t of layout.pitch)tile(c,t,pitch(Number(t.id)),draft[active]?.midi===Number(t.id));
  else text(c,'外声部固定；选中内层声部继续',w/2,265,12,'#d5e8ee',w-14);
  for(const t of layout.hand)tile(c,t,hands[t.id],draft[active]?.hand===t.id);
}

if(room&&host){
  host.innerHTML='<p class="osk-kicker">OPEN SCORE / KEYBOARD REDUCTION STUDY</p>'+
    '<h2>多谱号键盘缩编台</h2><p>先读出中音和次中音谱表的实际音高，再把开放总谱缩成能在双手间分配的键盘谱。保留定住的外声部与必要音，重复音才可以省略。</p>'+
    '<section class="osk-panel" aria-labelledby="osk-title"><div class="osk-workrow"><label for="osk-case">练习案卷<select id="osk-case"></select></label>'+
    '<label for="osk-slice">逐拍读谱／分手<select id="osk-slice"></select></label></div>'+
    '<h3 id="osk-title"></h3><p id="osk-brief" class="osk-note"></p>'+
    '<ul id="osk-score" class="osk-score osk-note" aria-label="开放总谱文字版，自下向上数线间"></ul>'+
    '<p id="osk-coach" class="osk-note">读谱提示：中音谱号的第三线、次中音谱号的第四线都是中央 C。彩色连线由你选出的键位决定，不表示答案。</p></section>'+
    '<div class="osk-layout"><section class="osk-panel" aria-labelledby="osk-stage"><h3 id="osk-stage">四层谱架 → 双手键位轨</h3>'+
    '<canvas id="osk-canvas" aria-hidden="true" hidden></canvas><p id="osk-map-help" class="osk-note" hidden>点选谱台的声部，再点实际音高和分手牌。连线落在草稿写出的键位；轨段两端是该手所弹的最低音与最高音。</p>'+
    '<p id="osk-fallback" class="osk-note" hidden>投影不可用。文字开放谱、两手跨距与所有核对仍可在下方完成。</p></section>'+
    '<section class="osk-panel" aria-labelledby="osk-editor"><h3 id="osk-editor">原生控件 · 读音与排指分开填</h3>'+
    '<div id="osk-notes" class="osk-note-grid" aria-label="选择场景的声部"></div>'+
    '<div class="osk-workrow"><label for="osk-pitch-inner">内声实际音高<select id="osk-pitch-inner"></select></label><label for="osk-hand-inner">内声放置<select id="osk-hand-inner"></select></label>'+
    '<label for="osk-pitch-double">重叠声部实际音高<select id="osk-pitch-double"></select></label><label for="osk-hand-double">重叠声部放置<select id="osk-hand-double"></select></label></div>'+
    '<p id="osk-span" class="osk-note"></p><div class="osk-actions"><button id="osk-check" type="button">核对三项</button><button id="osk-reset" type="button">清空本案</button></div>'+
    '<div id="osk-result" class="osk-result" role="status" hidden></div></section></div>'+
    '<section class="osk-panel" aria-labelledby="osk-listen"><h3 id="osk-listen">实音试听</h3>'+
    '<div class="osk-actions"><button type="button" id="osk-reference">听原谱</button><button type="button" id="osk-draft">听当前缩编</button><button type="button" id="osk-stop" disabled>停止声音</button></div>'+
    '<p id="osk-audio" role="status" data-state="idle">未播放。只有主动选择试听才发声。</p></section>'+
    '<p class="osk-note">本选练的双手跨距上限是工单示范参数，不是人体或钢琴个别训练标准。原创谱、合成声音；不评触键、指法、舞台演奏，也不以完成本工单代替 KSMUS 211 或本科课程验收。</p>';
  const $=id=>document.getElementById('osk-'+id),canvas=$('canvas');
  const legacyMute=document.getElementById('th-mute'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const cases=Object.values(OPEN_SCORE_CASES);
  const drafted=new Map(cases.map(c=>[c.id,blankOpenScoreDraft(c)]));
  let index=0,part=0,active='inner',ctx,graph=null,token=0,busy=false,startButton=null,animation=0,timer=0,resizeFrame=0;
  let graphics=null,geometry=null,projectionKey=null,measurement=null,w=0,h=0,scale=1,time=null;
  const current=()=>cases[index],segment=()=>current().slices[part],draft=()=>drafted.get(current().id);
  const control=(field,voice)=>$(field==='midi'?'pitch-'+voice:'hand-'+voice);
  const empty=()=>new Option('未选择','');
  function clearResult(){
    const o=$('result');o.hidden=true;o.replaceChildren();for(const k of fields)delete o.dataset[k];
  }
  function status(state,copy){$('audio').dataset.state=state;$('audio').textContent=copy;}
  function look(){
    if(!room.open||!graphics||canvas.hidden||!w||!h)return;
    const key=current().id+'/'+segment().id+'/'+active+'/'+w;
    if(!geometry||projectionKey!==key){
      geometry=projection(w,sourceOptions(segment(),active));
      projectionKey=key;canvas.dataset.projection=JSON.stringify(geometry);
    }
    graphics.setTransform(scale,0,0,scale,0,0);
    draw(graphics,w,h,segment(),draft()[segment().id],active,geometry,measurement,current(),time);
  }
  function resize(){
    if(!room.open)return;
    if(!forced.matches&&!graphics)try{graphics=canvas.getContext('2d');}catch{/* equivalent native controls stay usable */}
    const ok=Boolean(graphics&&!forced.matches&&canvas.parentElement.clientWidth>=205);
    canvas.hidden=!ok;canvas.dataset.renderer=ok?'perspective':'unavailable';
    $('map-help').hidden=!ok;$('fallback').hidden=ok;
    if(!ok){geometry=null;delete canvas.dataset.projection;return;}
    const r=canvas.getBoundingClientRect();w=r.width;h=r.height;scale=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*scale))canvas.width=Math.round(w*scale);
    if(canvas.height!==Math.round(h*scale))canvas.height=Math.round(h*scale);
    look();
  }
  function queueResize(){
    if(room.open&&!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});
  }
  function stop(copy='',restore=false){
    const live=busy,initiator=startButton;
    ++token;clearTimeout(timer);cancelAnimationFrame(animation);timer=animation=0;
    graph?.stop();graph=null;busy=false;startButton=null;time=null;
    if(restore&&room.open&&document.activeElement===$('stop')&&initiator?.isConnected)initiator.focus({preventScroll:true});
    $('stop').disabled=true;
    if(copy&&live)status('cancelled',copy);
    look();return live;
  }
  function change(copy){
    if(!stop(copy))status('idle','未试听当前草稿。只有主动选择试听才发声。');
    clearResult();
  }
  function render(){
    const c=current(),s=segment(),choices=draft()[s.id],calc=gradeOpenScore(c,draft()).slices[part];
    measurement=calc;$('case').value=c.id;$('slice').value=s.id;$('title').textContent=c.title;
    $('brief').textContent=c.description+' · 本案每只手最多 '+c.maxSpan+' 个半音。';
    $('coach').hidden=c.id!=='guide';
    $('score').replaceChildren(...s.voices.map(n=>element('li',n.label+'：'+label(n)+(n.fixedHand?' · 锁定'+hands[n.fixedHand]+' '+n.name:''))));
    for(const v of voices){
      const n=sourceOptions(s,v),b=$('note-'+v);
      b.replaceChildren(element('span',n.label),element('small',clefs[n.clef][0]));
      b.setAttribute('aria-pressed',String(active===v));
      if(!n.fixedHand){
        const display=control('midi',v),options=n.pitchChoices.map(Number).sort((a,b)=>a-b);
        if(display.dataset.options!==options.join(',')){
          display.replaceChildren(empty(),...options.map(i=>new Option(pitch(i),String(i))));display.dataset.options=options.join(',');
        }
        display.value=choices[v].midi??'';control('hand',v).value=choices[v].hand??'';
      }
    }
    const extent=(hand)=>{
      const a=calc[hand+'Min'],b=calc[hand+'Max'],n=calc[hand+'Span'];
      return hands[hand]+' '+(Number.isFinite(a)&&Number.isFinite(b)?pitch(a)+'–'+pitch(b):'待填写')+'（'+num(n)+' 个半音）';
    };
    $('span').textContent='当前拍草稿跨距：'+extent('left')+'；'+extent('right')+'。';
    look();
  }
  function renderCase(){
    $('slice').replaceChildren(...current().slices.map(s=>new Option(s.label,s.id)));render();queueResize();
  }
  function write(voice,field,value){
    if(!room.open||!editable.includes(voice))return;
    const c=current(),s=segment(),now=draft()[s.id][voice][field];
    const next=field==='midi'?(value===''?null:Number(value)):(value||null);
    active=voice;
    if(now!==next){
      const newer=setOpenScoreChoice(c,draft(),s.id,voice,field,next);
      if(newer[s.id][voice][field]!==now){change('改动草稿，旧试听已停止。');drafted.set(c.id,newer);}
    }
    render();
  }
  function check(){
    if(!room.open)return;
    const g=gradeOpenScore(current(),draft()),out=$('result'),list=element('ul');
    const labels=[
      ['reading','读谱音高（含所省音）：','已核对八度与实音。','还需核对谱号、谱线空间与八度。'],
      ['preservation','保留必要的音乐材料：','必要声部保留；重复音的处理合适。','检查省略是否丢失必要内声或改了其音级。'],
      ['reach','双手跨距：','各拍实际键位跨距不超工单上限。','核对每只手同一拍的最低和最高音。'],
    ];
    for(const [id,title,yes,no] of labels)list.append(element('li',title+(g[id]?yes:no)));
    for(const [i,s] of g.slices.entries())
      list.append(element('li',current().slices[i].label+'：左手 '+num(s.leftSpan)+'，右手 '+num(s.rightSpan)+' 个半音。'));
    out.replaceChildren(element('strong',g.passed?'本案工单通过':g.complete?'请分别修订三项':'草稿尚未完成'),list);
    for(const k of fields)out.dataset[k]=String(g[k]);
    out.hidden=false;
  }
  async function audition(event,mode){
    if(!room.open)return;
    if(legacyMute?.checked){stop('',true);status('muted','本场已静音。解除上方的本站静音后可试听。');return;}
    document.dispatchEvent(new Event('osk-start-audio'));
    stop();const revision=token;startButton=event.currentTarget;busy=true;$('stop').disabled=false;
    status('starting','正在准备合成试听…');
    try{
      const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!Audio)throw new Error('No audio context');
      if(!ctx||ctx.state==='closed')ctx=new Audio();
      if(ctx.state!=='running')await ctx.resume();
      if(revision!==token||!room.open||legacyMute?.checked)return;
      if(ctx.state!=='running')throw new Error('Audio was not started');
      const plan=planOpenScore(current(),draft(),mode),at=ctx.currentTime+.045;
      graph=scheduleOpenScore(ctx,ctx.destination,plan,at);
      status('playing',mode==='source'?'正在试听原谱（保留谱上连入延续）。':'正在试听当前缩编（未选材料不会偷偷补上）。');
      const tick=()=>{
        if(revision!==token)return;
        if(ctx.currentTime>=graph.endTime){
          stop('',true);status('ended','合成试听已自然播放到结尾。');return;
        }
        if(graphics&&!canvas.hidden&&!reduced.matches&&!forced.matches){
          time=ctx.currentTime-at;look();animation=requestAnimationFrame(tick);
        }else timer=setTimeout(tick,Math.min(90,Math.max(14,(graph.endTime-ctx.currentTime)*1000)));
      };tick();
    }catch{
      if(revision!==token)return;
      stop('',true);status('unavailable','声音不可用。仍可以依文字谱核对，不计为试听。');
    }
  }
  function close(){
    if(!stop('关闭选练，旧试听已停止。')&&$('audio').dataset.state!=='cancelled')
      status('idle','未播放。只有主动选择试听才发声。');
    clearResult();
  }
  for(const v of voices){
    const b=element('button');b.type='button';b.id='osk-note-'+v;
    b.addEventListener('click',()=>{if(room.open){active=v;render();}});
    $('notes').append(b);
  }
  for(const v of editable){
    const hand=control('hand',v);hand.append(empty(),...Object.entries(hands).map(([k,value])=>new Option(value,k)));
    control('midi',v).addEventListener('change',e=>write(v,'midi',e.target.value));
    hand.addEventListener('change',e=>write(v,'hand',e.target.value));
  }
  $('case').append(...cases.map(c=>new Option(c.title,c.id)));
  $('case').addEventListener('change',e=>{
    const next=cases.findIndex(c=>c.id===e.target.value);
    if(!room.open||next<0||next===index)return;
    change('换到另一份案卷，旧试听已停止。');index=next;part=0;active='inner';renderCase();
  });
  $('slice').addEventListener('change',e=>{
    const next=current().slices.findIndex(s=>s.id===e.target.value);
    if(!room.open||next<0||next===part)return;
    change('翻到另一拍，旧试听已停止。');part=next;render();
  });
  $('check').addEventListener('click',check);
  $('reset').addEventListener('click',()=>{if(room.open){change('清空本案，旧试听已停止。');drafted.set(current().id,blankOpenScoreDraft(current()));render();}});
  $('reference').addEventListener('click',e=>audition(e,'source'));
  $('draft').addEventListener('click',e=>audition(e,'draft'));
  $('stop').addEventListener('click',()=>stop('已停止声音。',true));
  canvas.addEventListener('click',e=>{
    if(!e.isTrusted||e.button!==0||!room.open||canvas.hidden||!geometry)return;
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    for(const [field,entries] of Object.entries(geometry)){
      const hit=entries.find(t=>Math.abs(x-t.x)<=t.width/2&&Math.abs(y-t.y)<=t.height/2);
      if(!hit)continue;
      if(field==='note'){active=hit.id;render();}else write(active,field==='pitch'?'midi':field,hit.id);
      break;
    }
  });
  room.querySelector('summary').addEventListener('click',e=>{if(room.open&&!e.defaultPrevented)close();});
  room.addEventListener('toggle',()=>{if(room.open)queueResize();else close();});
  legacyMute?.addEventListener('change',()=>{if(legacyMute.checked&&room.open){
    stop('',true);status('muted','本场已静音。解除上方的本站静音后可试听。');
  }else if(room.open&&$('audio').dataset.state==='muted')status('idle','未播放。只有主动选择试听才发声。');});
  document.addEventListener('th-start-audio',()=>{if(busy)stop('已切回双手读谱实验室的声音。',true);});
  document.addEventListener('keydown',e=>{
    if(!busy||e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
      e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
    e.preventDefault();stop('已停止声音。',true);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
  window.addEventListener('pagehide',()=>stop());
  if(typeof ResizeObserver==='function')new ResizeObserver(queueResize).observe(host);
  else window.addEventListener('resize',queueResize);
  forced.addEventListener?.('change',queueResize);
  reduced.addEventListener?.('change',()=>{time=null;look();});
  renderCase();
}
