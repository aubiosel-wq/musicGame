import {atelierAudio} from './arrangement-atelier-audio.js';
import {SCENARIOS} from './arrangement-atelier-model.js';
import {JOURNEY_KEY,readShowcase} from './showcase-journey-model.js';
import {
  ARRANGEMENT_HANDOFF_KEY,arrangementHandoffInspection,arrangementHandoffPlan,canUseArrangementHandoff,readArrangementHandoff
} from './showcase-arrangement-handoff-model.js';

const transfer=SCENARIOS.transfer,players=transfer.players;
const textModes={all:'完整配器',melody:'旋律',support:'支撑',solo:'所选座席'};
const seatOrder=players.map(x=>x.id);
export function projectArrangementHandoff(width,height){
  const targets=players.map((p,i)=>{
    const x=width*(.175+.325*i),y=Math.max(72,height*(i===1?.46:.54)),w=48,h=50;
    return {id:p.id,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
  });
  return {targets,width,height};
}
function drawSeats(ctx,p,selected,speaking){
  const {width:w,height:h,targets}=p;
  const bg=ctx.createLinearGradient(0,0,w*.76,h);
  bg.addColorStop(0,'#2b4450');bg.addColorStop(.56,'#192b39');bg.addColorStop(1,'#232638');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const shape=(p,fill,line,width=1)=>{
    ctx.beginPath();for(let i=0;i<p.length;i++)(i?ctx.lineTo:ctx.moveTo).call(ctx,p[i][0],p[i][1]);
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke();}
  };
  for(let i=-6;i<=6;i++)shape([[w/2+i*7,h*.25],[w/2+i*w*.13,h]],null,'#91b6b03f');
  for(let i=0;i<5;i++)shape([[0,h*.47+i*h*.11],[w,h*.47+i*h*.11]],null,'#93b3b13c');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 10px system-ui';ctx.fillStyle='#adcdc9';
  ctx.fillText('L   /   SAME ARRANGEMENT STAGE   /   R',w/2,24,w-18);
  for(const [i,t] of targets.entries()){
    const {x,y,id}=t,p=players[i],marked=id===selected,playing=speaking.has(id);
    ctx.beginPath();ctx.ellipse(x,y+26,33,9,0,0,Math.PI*2);ctx.fillStyle='#13202b';ctx.fill();
    shape([[x-30,y+11],[x+31,y+11],[x+34,y+25],[x-34,y+25]],'#2d4653',p.color);
    shape([[x-22,y-15],[x+22,y-15],[x+28,y+11],[x-28,y+11]],marked?'#f1d4a0':playing?'#9ab1aa':'#4d6671',marked?'#fff0b2':p.color,marked?2:1);
    shape([[x-12,y+8],[x-11,y-25],[x+12,y-25],[x+13,y+8]],marked?'#b57c66':'#324251',playing?'#f6d19d':'#95a8af',playing?2:1);
    shape([[x-18,y+7],[x+18,y+7]],null,marked?'#6e4548':'#bdc7bc',2);
    if(playing)shape([[x,y-37],[x-4,y-31],[x+4,y-31]],'#ffe0a3');
    ctx.fillStyle=marked?'#fff0be':'#eaf3ed';ctx.font='600 13px system-ui';ctx.fillText(p.name,x,y+38,72);
  }
}
const $=id=>document.getElementById('sc-handoff-'+id);
function current(){
  try{
    if(location.pathname!=='/showcase-soundcheck.html')return null;
    const values=new URLSearchParams(location.search).getAll('showcase');if(values.length!==1)return null;
    const token=values[0],route=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
    if(!canUseArrangementHandoff(route,token))return null;
    const saved=readArrangementHandoff(sessionStorage.getItem(ARRANGEMENT_HANDOFF_KEY),route,token);
    const inspection=saved&&arrangementHandoffInspection(saved,route,token);
    return inspection?{token,route,saved,inspection,signature:JSON.stringify(saved)}:null;
  }catch{return null;}
}
export function mountArrangementHandoff({beforePlay}={}){
  const first=current(),template=$('template');
  if(!first||!template)return {stopIfPlaying(){}};
  const panel=template.content.firstElementChild.cloneNode(true);
  template.after(panel);
  const canvas=$('canvas'),audio=atelierAudio();
  const forced=matchMedia('(forced-colors: active)'),modes=['all','melody','support','solo'];
  let picked=null,live=null,run=null,sequence=0,timer=0,fit=null,down=null,ctx,mapped=[];
  const button=(id)=>$(id);
  const status=(v)=>{if(v)$('audio').textContent=v;};
  function clock(){
    return run?.clock?audio.now()-run.clock.begin:null;
  }
  function draw(){
    if(!ctx||!live||canvas.hidden||forced.matches)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
    if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
    ctx.setTransform(bw/w,0,0,bh/h,0,0);fit=projectArrangementHandoff(w,h);
    const at=clock(),speaking=new Set(at===null?[]:run.plan.events.filter(e=>at>=e.seconds&&at<e.seconds+e.length).map(e=>e.player));
    drawSeats(ctx,fit,picked,speaking);
  }
  function availability(){
    if(!panel.isConnected)return;
    const show=Boolean(ctx&&!forced.matches);
    canvas.hidden=!show;$('keys').hidden=!show;$('fallback').hidden=show;draw();
  }
  function count(){
    return picked?(live?.inspection.events.filter(e=>e.player===picked).length??0):(live?.inspection.events.length??0);
  }
  function syncUI(){
    for(const k of modes)button(k).setAttribute('aria-pressed',String(run?.mode===k));
    $('stop').disabled=!run;
    $('solo').disabled=!picked||count()===0;
    $('all-seats').setAttribute('aria-pressed',String(picked===null));
    for(const btn of $('seats').querySelectorAll('[data-player]'))btn.setAttribute('aria-pressed',String(btn.dataset.player===picked));
    for(const r of mapped)r.hidden=Boolean(picked&&r.dataset.player!==picked);
    $('audio').dataset.active=String(Boolean(run));
    $('audio').dataset.mode=run?.mode??'';
    $('selection').textContent=picked?(players.find(p=>p.id===picked).name+' · '+count()+' 个事件'+(count()?'。':'；这版没有写入该座席。')):
      ('所有座席 · '+count()+' 个事件。');
    draw();
  }
  function stop(message){
    ++sequence;clearTimeout(timer);timer=0;audio.stop();run=null;down=null;
    if(live)syncUI();
    status(message);
  }
  function pick(player){
    if(!live||player===picked)return;
    if(run?.mode==='solo')stop('已停止旧座席。需要主动试听新座席。');
    picked=player;syncUI();
  }
  const put=(node,data)=>{for(const [key,val] of Object.entries(data))node.dataset[key]=String(val);};
  function paintSnapshot(){
    const body=$('events').tBodies[0];
    mapped=live.inspection.events.map(note=>{
      const row=document.createElement('tr');
      put(row,{role:note.kind,player:note.player,pitch:note.pitch,at:note.at,len:note.len,seconds:note.seconds,length:note.length});
      for(const value of [note.kind==='melody'?'旋律':'支撑',note.playerName,note.pitchName,note.at+1,note.len]){
        const td=row.insertCell();td.textContent=String(value);
      }return row;
    });
    body.replaceChildren(...mapped);
    const counts=live.inspection;
    $('summary').textContent=transfer.title+' · '+counts.melody.length+' 个旋律事件和 '+counts.support.length+
      ' 个支撑事件。保留你的演奏员、实音、起音和时值。';
    status('配器未播放。');
  }
  function refresh(next=current()){
    if(live?.signature===next?.signature)return Boolean(live);
    stop();
    live=next;picked=null;panel.hidden=!live;
    if(!live){
      $('events').tBodies[0].replaceChildren();mapped=[];$('summary').textContent='';$('selection').textContent='';
      panel.remove();return false;
    }
    if(!panel.isConnected)template.after(panel);
    if(!ctx)try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
    paintSnapshot();availability();syncUI();return true;
  }
  async function play(mode){
    const wanted=live?.signature;
    if(!refresh()||live.signature!==wanted||document.hidden)return;
    if(mode==='solo'&&(!picked||!count()))return;
    stop();beforePlay?.();
    const tag=sequence,seat=picked;
    let plan=arrangementHandoffPlan(live.saved,live.route,live.token,mode==='solo'?'all':mode);
    if(mode==='solo')plan={...plan,events:plan.events.filter(e=>e.player===seat)};
    if(!plan?.events.length)return;
    run={mode,plan,clock:null};status('正在建立配器试听时钟…');syncUI();
    try{
      const started=await audio.start(plan,transfer);
      if(tag!==sequence||!started)return;
      run.clock=started;status('正在播放：'+textModes[mode]+'。');syncUI();
      const update=()=>{
        if(tag!==sequence)return;
        const at=clock();
        if(at>=plan.duration){stop('试听结束；不计入固定修复题的核对。');return;}
        draw();timer=setTimeout(update,38);
      };
      update();
    }catch{if(tag===sequence)stop('音频无法播放。可以直接查看带来的配器事件谱。');}
  }
  for(const p of players){
    const b=document.createElement('button');b.type='button';b.dataset.player=p.id;b.textContent=p.name;
    b.addEventListener('click',()=>pick(p.id));$('seats').append(b);
  }
  $('all-seats').addEventListener('click',()=>pick(null));
  for(const mode of modes)button(mode).addEventListener('click',()=>play(mode));
  $('stop').addEventListener('click',()=>stop('配器试听已停止。'));
  function hit(e){
    if(!fit)return null;
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
    return fit.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
  }
  canvas.addEventListener('pointerdown',e=>{
    const t=e.isPrimary&&e.button===0?hit(e):null;
    down=t?{p:e.pointerId,id:t.id,x:e.clientX,y:e.clientY}:null;
  });
  canvas.addEventListener('pointerup',e=>{
    const t=hit(e),same=down&&down.p===e.pointerId&&down.id===t?.id&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<13;
    down=null;if(same)pick(t.id);
  });
  for(const k of ['pointercancel','pointerleave','blur'])canvas.addEventListener(k,()=>{down=null;});
  canvas.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();const i=seatOrder.indexOf(picked),delta=e.key==='ArrowRight'?1:-1;
      pick(seatOrder[i<0?(delta===1?0:seatOrder.length-1):(i+delta+seatOrder.length)%seatOrder.length]);
    }else if(e.key==='Enter'){
      e.preventDefault();($('solo').disabled?$('all-seats'):$('solo')).focus({preventScroll:true});
    }
  });
  window.addEventListener('resize',draw,{passive:true});
  if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
  forced.addEventListener?.('change',availability);
  window.addEventListener('pageshow',()=>refresh());
  window.addEventListener('pagehide',()=>{if(run)stop('配器试听已停止。');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)stop('已切离页面；配器试听停止。');});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&run&&
      !e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
      e.preventDefault();stop('配器试听已停止。');
    }
  });
  refresh(first);
  return {stopIfPlaying:message=>{if(run)stop(message);}};
}
