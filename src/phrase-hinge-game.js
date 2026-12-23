import {
  PHRASE_HINGE_CASES,PHRASE_HINGE_CHOICES,blankPhraseHingeDraft,
  setPhraseHingeChoice,gradePhraseHinge,planPhraseHinge,
} from './phrase-hinge-model.js';
import {schedulePhraseHinge} from './phrase-hinge-audio.js';

const axes=['cadence','theme','relation'];
const names={cadence:'前句真正收束',theme:'后句主题入点',relation:'两个功能的关系'};
const relationships={'shared':'同一事件兼任收束与起句','support-only':'伴奏先行，主题随后开始'};
const flags=[...axes,'complete','passed'];
const palette={gold:'#ffd9a7',ice:'#bce8ed',ink:'#f4eee3',soft:'#b0c6d2',edge:'#7895a6'};
const idle='未播放。只有主动按下试听才发声。';
const make=(tag,copy)=>{const e=document.createElement(tag);if(copy!=null)e.textContent=copy;return e;};
const slotName=n=>Number.isInteger(n)?'第 '+(n+1)+' 格':'未选';
const ms=(at,pulse)=>Math.round(at*pulse/48);
const stringValue=(input,value)=>{const v=value==null?'':String(value);if(input.value!==v)input.value=v;};
const literal=value=>value==null?'休止':Array.isArray(value)?value.join(' · '):String(value);

function line(g,x,y,a,b,color,width=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function face(g,points,fill,edge){
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  g.fillStyle=fill;g.fill();
  if(edge){g.strokeStyle=edge;g.lineWidth=1;g.stroke();}
}
function text(g,copy,x,y,max,ink=palette.ink,size=12,align='center'){
  g.fillStyle=ink;g.textAlign=align;g.textBaseline='middle';
  g.font='720 '+size+'px system-ui,"Noto Sans SC",sans-serif';g.fillText(copy,x,y,Math.max(1,max));
}
function diamond(g,x,y,r,fill){face(g,[[x,y-r],[x+r,y],[x,y+r],[x-r,y]],fill);}
function circle(g,x,y,r,fill){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();}
function options(score,field){
  return field==='relation'?PHRASE_HINGE_CHOICES.relation.map(String):score.slots.map(({index})=>String(index));
}
function screenTargets(w,score,field){
  const values=options(score,field),cols=Math.min(values.length,Math.max(2,Math.floor((w-18)/48)));
  const stride=Math.min(field==='relation'?181:108,Math.floor((w-14)/cols));
  return values.map((id,i)=>{
    const row=Math.floor(i/cols),count=Math.min(cols,values.length-row*cols),column=i%cols;
    return {field,id,x:w/2+(column-(count-1)/2)*stride,y:263+row*55,width:stride-4,height:46};
  });
}
function coordinates(w,score){
  const inset=Math.min(32,Math.max(13,w*.058));
  return i=>inset+(w-inset*2)*((i+.5)/score.slots.length);
}
function projection(g,w,h,score,draft,field,targets,position){
  const bg=g.createLinearGradient(0,0,w*.84,h);
  bg.addColorStop(0,'#3f5b6c');bg.addColorStop(.46,'#263c52');bg.addColorStop(1,'#182739');
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  const xAt=coordinates(w,score);
  text(g,'原谱时钟 · 两层同时走',w/2,17,w-18,palette.gold,13);
  text(g,'旋律轨',16,40,86,palette.ice,12,'left');
  face(g,[[15,50],[w-15,50],[w-7,87],[7,87]],'#233d53',palette.edge);
  face(g,[[7,87],[w-7,87],[w-12,94],[12,94]],'#122639','#607d94');
  text(g,'伴奏轨',16,112,86,palette.ice,12,'left');
  face(g,[[15,121],[w-15,121],[w-7,156],[7,156]],'#263b4e',palette.edge);
  face(g,[[7,156],[w-7,156],[w-12,163],[12,163]],'#132737','#607d94');
  for(const slot of score.slots){
    const x=xAt(slot.index),gap=(w-29)/score.slots.length;
    line(g,x,50,x,87,'#5e7c8f');line(g,x,121,x,156,'#5e7c8f');
    if(slot.melody==null){
      line(g,x-3,70,x+3,70,palette.soft,2);
    }else {
      circle(g,x,72,4,palette.ice);
      text(g,literal(slot.melody),x,61,gap-2,palette.ink,Math.min(11,gap*.5));
    }
    // Every chord label and attack glyph is literal. Shape, tint and line weight
    // never encode whether this slot closes or restarts a phrase.
    line(g,x-4,144,x+4,144,palette.gold,1.5);
    if(String(slot.accompaniment).includes(' · '))line(g,x,150,x+4,150,palette.gold,1.4);
    text(g,literal(slot.harmony),x,132,gap-2,palette.ink,Math.min(10,gap*.5));
    text(g,String(slot.index+1),x,173,gap-2,palette.soft,9);
  }
  line(g,12,190,w-12,190,'#728d9a');
  line(g,12,206,w-12,206,'#728d9a');
  const close=draft.cadence,entry=draft.theme;
  if(Number.isInteger(close)){
    diamond(g,xAt(close),190,6,palette.gold);
    line(g,xAt(close),178,xAt(close),184,palette.gold);
  }
  if(Number.isInteger(entry)){
    const x=xAt(entry);
    face(g,[[x-4.5,201],[x+4.5,201],[x+4.5,211],[x-4.5,211]],palette.ice);
  }
  if(Number.isFinite(position)&&position>=-.5&&position<score.slots.length-.5){
    const x=xAt(position);
    line(g,x,47,x,176,'#fbf0ce',1.4);
  }
  text(g,'◆ 前句收束　■ 后句主题',w/2,224,w-16,palette.soft,11);
  text(g,names[field]+' · 点写入',w/2,239,w-16,palette.gold,11);
  const selected=draft[field]==null?null:String(draft[field]);
  for(const item of targets){
    const {x,y,width,height,id}=item,top=y-height/2+1,bottom=y+height/2-5,left=x-width/2+1,right=x+width/2-1,picked=id===selected;
    face(g,[[left+4,top],[right-4,top],[right,bottom],[left,bottom]],picked?'#f5ca98':'#345468',picked?'#fee8c6':'#89a8b7');
    face(g,[[left,bottom],[right,bottom],[right-3,bottom+3],[left+3,bottom+3]],picked?'#8c6a46':'#21394e');
    const concise=id==='shared'?'同一事件':id==='support-only'?'伴奏先行':slotName(Number(id));
    text(g,concise,x,y-2,width-10,picked?'#243445':palette.ink,11);
  }
}
function groupOptions(node,rows,empty=true){
  if(empty)node.append(new Option('未选',''));
  for(const [id,value] of rows)node.append(new Option(value,String(id)));
}

export function mountPhraseHinge(room,host){
  if(!room||!host)return;
  host.innerHTML='<p class="phg-kicker">ANALYSIS ROOM / ONE CLOCK, TWO PHRASE ROLES</p>'+
    '<h2>乐句共享接点台</h2>'+
    '<p class="phg-note">收束与重新起句可能用同一个发声事件，也可能只是伴奏先换。听或读相同材料，分别把两个标记写到谱上。</p>'+
    '<section class="phg-panel" aria-labelledby="phg-case-title"><h3 id="phg-case-title">谱面工单</h3>'+
    '<div class="phg-choices"><label for="phg-case">案卷<select id="phg-case" autocomplete="off"></select></label>'+
    '<label for="phg-tool">当前写入<select id="phg-tool" autocomplete="off"></select></label></div>'+
    '<p class="phg-note" id="phg-score"></p></section>'+
    '<div class="phg-layout"><section class="phg-panel" aria-labelledby="phg-stage"><h3 id="phg-stage">旋律与伴奏 · 双层谱台</h3>'+
    '<canvas id="phg-canvas" aria-hidden="true" hidden></canvas>'+
    '<p class="phg-note" id="phg-fallback" hidden>投影不可用。同一时钟的文字谱与选择控件仍可完成。</p>'+
    '<p class="phg-note" id="phg-help" hidden>先选择要写的标记，再按格子放到原谱时钟。音与和弦不替你标记结构。旋律轨的横线是休止。</p>'+
    '<details id="phg-notes"><summary>逐格读原谱</summary><ol id="phg-text"></ol></details></section>'+
    '<section class="phg-panel" aria-labelledby="phg-editor"><h3 id="phg-editor">三项草稿</h3>'+
    '<div class="phg-choices"><label for="phg-cadence">前句真正收束<select id="phg-cadence" autocomplete="off"></select></label>'+
    '<label for="phg-theme">后句主题入点<select id="phg-theme" autocomplete="off"></select></label>'+
    '<label for="phg-relation">两个功能的关系<select id="phg-relation" autocomplete="off"></select></label></div>'+
    '<p id="phg-draft" class="phg-note"></p><div class="phg-buttons">'+
    '<button type="button" class="cad-primary" id="phg-check">核对三项</button><button type="button" id="phg-reset">清空本案</button></div>'+
    '<div id="phg-result" role="status" hidden></div></section></div>'+
    '<section class="phg-panel" aria-labelledby="phg-listening"><h3 id="phg-listening">原声与草稿对照</h3>'+
    '<p class="phg-note">两次试听使用同一份原声。草稿只放分析标记，不增加起音，也不把同一个事件重复播放。</p>'+
    '<div class="phg-buttons"><button type="button" id="phg-source">试听原声</button><button type="button" id="phg-play">带标记试听</button>'+
    '<button type="button" id="phg-mute" aria-pressed="false">全室静音</button><button type="button" id="phg-stop" disabled>停止试听</button></div>'+
    '<p id="phg-audio" class="phg-note" data-state="idle" role="status">'+idle+'</p></section>'+
    '<p class="phg-note">本题用指定的旋律材料核对局部功能。不同作品的接缝可能有多种合理分析；原创谱与合成音不评定真人听力。</p>';
  const $=id=>document.getElementById('phg-'+id),can=$('canvas'),mute=document.getElementById('cad-muted');
  const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const cases=PHRASE_HINGE_CASES,byId=new Map(cases.map(c=>[c.id,c]));
  const drafts=new Map(cases.map(c=>[c.id,blankPhraseHingeDraft()]));
  const current=()=>drafts.get(score.id);
  let score=cases[0],field='cadence',graphics=null,targets=[],projectKey=null,w=0,h=0,scale=1,knownCanvas=null;
  let ctx=null,graph=null,busy=false,owner=null,rev=0,resizeId=0,frame=0,playhead=null;
  const status=(s,message)=>{$('audio').dataset.state=s;$('audio').textContent=message;};
  function clear(){
    const result=$('result');result.hidden=true;result.replaceChildren();
    for(const key of flags)delete result.dataset[key];
  }
  function repaint(){
    if(!room.open||!graphics||can.hidden||!w||!h)return;
    graphics.setTransform(scale,0,0,scale,0,0);
    projection(graphics,w,h,score,current(),field,targets,playhead);
  }
  function resize(){
    if(!room.open)return;
    if(!graphics&&!forced.matches)try{graphics=can.getContext('2d');}catch{/* native path remains */}
    const visible=!!graphics&&!forced.matches&&can.parentElement.clientWidth>=167;
    if(visible!==knownCanvas){
      if(!visible)$('notes').open=true;
      knownCanvas=visible;
    }
    can.hidden=!visible;can.dataset.renderer=visible?'perspective':'unavailable';
    $('fallback').hidden=visible;$('help').hidden=!visible;
    if(!visible){targets=[];projectKey=null;delete can.dataset.projection;return;}
    const width=can.getBoundingClientRect().width,key=score.id+'/'+field+'/'+width;
    if(projectKey!==key){
      targets=screenTargets(width,score,field);projectKey=key;
      can.dataset.projection=JSON.stringify(targets);
      const cssHeight=(targets.at(-1)?.y??263)+34+'px';
      if(can.style.height!==cssHeight)can.style.height=cssHeight;
    }
    const box=can.getBoundingClientRect();w=box.width;h=box.height;scale=Math.min(2,devicePixelRatio||1);
    if(can.width!==Math.round(w*scale))can.width=Math.round(w*scale);
    if(can.height!==Math.round(h*scale))can.height=Math.round(h*scale);
    repaint();
  }
  function visual(){
    if(!room.open||resizeId)return;
    resizeId=requestAnimationFrame(()=>{resizeId=0;resize();});
  }
  function readScore(){
    const cell=(score.cell??[]).map(literal).join(' — ');
    $('score').textContent=score.key+' · '+ms(1,score.pulseFrames)+' ms／格。'+
      (cell?'用 '+cell+' 作为本题要找的后句主题开头。':'按旋律的三音主题材料判断新句。');
    $('text').replaceChildren(...score.slots.map(slot=>make('li',
      slotName(slot.index)+' · '+ms(slot.index,score.pulseFrames)+' ms：旋律 '+literal(slot.melody)+
      '；和弦 '+literal(slot.harmony)+'；伴奏 '+literal(slot.accompaniment)+(slot.bass?'；低音 '+literal(slot.bass):'')+'。')));
    for(const key of ['cadence','theme']){
      $(key).replaceChildren();
      groupOptions($(key),score.slots.map(s=>[s.index,slotName(s.index)+' · '+ms(s.index,score.pulseFrames)+' ms']));
    }
  }
  function reflect(){
    const d=current();
    stringValue($('case'),score.id);stringValue($('tool'),field);
    for(const k of axes)stringValue($(k),d[k]);
    $('draft').textContent=names.cadence+'：'+slotName(d.cadence)+'；'+names.theme+'：'+slotName(d.theme)+
      '；'+names.relation+'：'+(relationships[d.relation]??'未选')+'。';
    $('mute').setAttribute('aria-pressed',String(!!mute?.checked));
    visual();
  }
  function halt(copy='',restore=false){
    const was=busy,previous=owner;
    rev++;if(frame){cancelAnimationFrame(frame);frame=0;}
    graph?.stop();graph=null;busy=false;owner=null;playhead=null;
    if(restore&&document.activeElement===$('stop')&&previous?.isConnected&&room.open)previous.focus({preventScroll:true});
    $('stop').disabled=true;
    if(copy&&was)status('cancelled',copy);
    repaint();return was;
  }
  function revise(copy){if(!halt(copy))status('idle',idle);clear();}
  function change(k,v){
    if(!room.open||!axes.includes(k))return;
    const value=v===''?null:k==='relation'?v:Number(v);
    if(value!==null&&!options(score,k).includes(String(value)))return;
    const before=current(),after=setPhraseHingeChoice(before,k,value);
    field=k;
    if(after!==before){revise('已更改分析标记，旧试听停止。');drafts.set(score.id,after);}
    reflect();
  }
  function check(){
    if(!room.open)return;
    const receipt=gradePhraseHinge(score,current()),out=$('result');
    for(const k of flags)out.dataset[k]=String(receipt[k]);
    const feedback={
      cadence:['终止的实际和声到达与前句关闭符合本案。','回看片段的实际和声到达和旋律收束，不用伴奏换型代替。'],
      theme:['从这一格起能听到或读到后句的主题开头。','把主题的小组连续读完；伴奏先动或单个同音还不能代替新主题。'],
      relation:['所写关系与这份原创谱的两个功能吻合。','比较同一个发声事件是否确实同时承担两个功能，而不只看两个时点有同名和弦。'],
    };
    const list=make('ul');
    for(const k of axes)list.append(make('li',names[k]+'：'+feedback[k][receipt[k]?0:1]));
    out.replaceChildren(make('strong',receipt.passed?'本案三项核对通过':receipt.complete?'请按三项证据修订':'仍有未写入的项目'),list);
    out.hidden=false;
  }
  async function audition(mode,event){
    if(!room.open)return;
    if(mute?.checked){halt('',true);status('muted','终止辨听工坊已静音。取消静音也不会自动播。');return;}
    const plan=planPhraseHinge(score,current(),mode);
    document.dispatchEvent(new Event('phg-start-audio'));
    halt();const token=rev;owner=event.currentTarget;busy=true;$('stop').disabled=false;
    status('starting','正在准备合成原声。');
    try{
      const AC=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!AC)throw Error('Web Audio unavailable');
      if(!ctx||ctx.state==='closed')ctx=new AC();
      if(ctx.state!=='running')await ctx.resume();
      if(token!==rev||!room.open||mute?.checked)return;
      if(ctx.state!=='running')throw Error('Web Audio unavailable');
      const at=ctx.currentTime+.065;
      graph=schedulePhraseHinge(ctx,ctx.destination,plan,at,()=>{
        if(token!==rev||!busy)return;
        halt('',true);status('ended','合成试听自然播放结束。');
      });
      status('playing',mode==='source'?'正在试听固定原声。':'正在试听固定原声；你写的标记不产生新音。');
      if(!reduced.matches&&!forced.matches&&!can.hidden){
        function tick(){
          if(token!==rev||!busy)return;
          playhead=(ctx.currentTime-at)*48000/score.pulseFrames-.5;
          repaint();frame=requestAnimationFrame(tick);
        }
        frame=requestAnimationFrame(tick);
      }
    }catch{
      if(token!==rev)return;
      halt('',true);status('unavailable','不能开启合成试听；仍可用同一时钟的文字谱核对。');
    }
  }
  function close(){
    if(!halt('关闭选练，旧试听停止。')&&$('audio').dataset.state!=='cancelled')status('idle',idle);
    clear();
  }
  groupOptions($('case'),cases.map(c=>[c.id,c.label]),false);
  groupOptions($('tool'),axes.map(k=>[k,names[k]]),false);
  groupOptions($('relation'),PHRASE_HINGE_CHOICES.relation.map(id=>[id,relationships[id]]));
  $('case').addEventListener('change',e=>{
    const next=byId.get(e.target.value);
    if(!room.open||!next||next===score)return;
    revise('已换谱例，旧试听停止。');score=next;field='cadence';readScore();reflect();
  });
  $('tool').addEventListener('change',e=>{if(room.open&&axes.includes(e.target.value)){field=e.target.value;reflect();}});
  for(const k of axes)$(k).addEventListener('change',e=>change(k,e.target.value));
  $('check').addEventListener('click',check);
  $('reset').addEventListener('click',()=>{
    if(!room.open)return;revise('已清空草稿，旧试听停止。');drafts.set(score.id,blankPhraseHingeDraft());reflect();
  });
  $('source').addEventListener('click',e=>void audition('source',e));
  $('play').addEventListener('click',e=>void audition('draft',e));
  $('stop').addEventListener('click',()=>halt('已停止试听。',true));
  $('mute').addEventListener('click',()=>{if(room.open&&mute)mute.click();});
  mute?.addEventListener('change',()=>{
    reflect();if(!room.open)return;
    if(mute.checked){halt('',true);status('muted','终止辨听工坊已静音。');}
    else if($('audio').dataset.state==='muted')status('idle',idle);
  });
  can.addEventListener('click',e=>{
    if(!e.isTrusted||e.button!==0||can.hidden||!room.open)return;
    const r=can.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    const pick=targets.find(t=>t.field===field&&Math.abs(x-t.x)<=t.width/2&&Math.abs(y-t.y)<=t.height/2);
    if(pick)change(field,pick.id);
  });
  room.querySelector('summary').addEventListener('click',e=>{if(room.open&&!e.defaultPrevented)close();});
  room.addEventListener('toggle',()=>{if(room.open)reflect();else close();});
  document.addEventListener('cad-start-audio',()=>halt('已回到原终止工坊的试听。',true));
  document.addEventListener('keydown',e=>{
    if(!busy||e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
      e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
    e.preventDefault();halt('已停止试听。',true);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)halt('离开画面，试听停止。');else visual();});
  window.addEventListener('pagehide',()=>halt());
  if(typeof ResizeObserver==='function')new ResizeObserver(visual).observe(host);
  else window.addEventListener('resize',visual);
  forced.addEventListener?.('change',visual);
  reduced.addEventListener?.('change',()=>{if(reduced.matches&&frame){cancelAnimationFrame(frame);frame=0;playhead=null;repaint();}});
  readScore();reflect();
}
