import {
  SEND_PATCH_CASES, SEND_PATCH_RATE,
  gradeSendPatch, inspectSendPatch, playSendPatch, sendPatchPlan, sendPatchReceipt,
} from './send-patch-model.js';

const routeName={pre:'推子前',post:'推子后'};
const levels=Object.freeze({unity:1,half:.5});
const levelName={unity:'全量 ×1',half:'半量 ×0.5'};
const modes=['audio','silent'];
const levelKeys=Object.keys(levels);

export function sendPatchGeometry(width,height) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<96||height<240)return null;
  const y=height*.63, span=Math.max(44,Math.min(86,width*.235));
  const branchOffset=Math.max(span/2+3,width*.14);
  const x1=width*.15,x2=width/2-branchOffset,x3=width/2+branchOffset,x4=width*.85;
  const targets=[['pre',x2],['post',x3]].map(([route,x])=>({
    route,value:route,x,y,w:span,h:48,left:x-span/2,top:y-24,
  }));
  return {width,height,targets,x1,x2,x3,x4,y,rail:height*.33,wet:height*.84};
}
export function hitSendPatchRoute(geometry,x,y) {
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return geometry?.targets.find(t=>x>=t.left&&x<t.left+t.w&&y>=t.top&&y<t.top+t.h)?.route??null;
}

const cyan='#aee9e1', gold='#ffc981', ink='#f1f5ef', brass='#bfd9d7', muted='#6a989f';
function path(c,pts,{fill,stroke,width=1}={}) {
  c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function label(c,s,x,y,max,{color=ink,size=12,weight=690,align='center'}={}) {
  c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
  c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(s,x,y,max);
}
function jack(c,x,y,r,face,edge) {
  c.beginPath();c.ellipse(x,y,r,r*.77,0,0,Math.PI*2);c.fillStyle=face;c.fill();
  c.strokeStyle=edge;c.lineWidth=1;c.stroke();
}
function plinth(c,x,y,w,h,face,rim,cap) {
  const d=Math.min(6,w*.1);
  path(c,[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2-d,y+h/2],[x-w/2-d,y+h/2]],
    {fill:face,stroke:rim});
  path(c,[[x-w/2-d,y+h/2],[x+w/2-d,y+h/2],[x+w/2-d,y+h/2+6],[x-w/2-d,y+h/2+6]],
    {fill:cap,stroke:rim});
}
export function drawSendPatch(c,g,{route,hover,active,preview}) {
  const {width:w,height:h,targets,rail,y,wet,x1,x2,x3,x4}=g;
  const bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#203e47');bg.addColorStop(.52,'#183947');bg.addColorStop(1,'#101e2c');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const glow=c.createRadialGradient(w*.45,rail,0,w*.45,rail,w*.52);
  glow.addColorStop(0,'#597e6c60');glow.addColorStop(1,'#29485700');
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  path(c,[[w*.15,50],[w*.85,50],[w-8,h-13],[8,h-13]],{fill:'#203742',stroke:'#63838a'});
  for(let i=0;i<=10;i++){
    const u=i/10;
    path(c,[[w*(.15+.70*u),50],[9+(w-18)*u,h-13]],{stroke:'#365263'});
  }
  for(let i=1;i<=5;i++){
    const d=(h-62)*i/5;
    path(c,[[w*.15*(1-i/5)+8*i/5,50+d],[w*(.85+.15*i/5)-8*i/5,50+d]],{stroke:'#40566a'});
  }
  const wide=w>=310, capWidth=Math.max(28,Math.min(72,w*.17)), panelWidth=Math.min(w*.29,145);
  label(c,'SIGNAL BAY / 02',13,21,w*.49,{color:gold,size:wide?12:9,align:'left'});
  label(c,active==='none'?(preview?levelName[preview]:'待对照'):'监听 '+levelName[active],w-12,21,w*.43,
    {color:cyan,size:wide?12:10,align:'right'});
  const middle=w/2;
  const chosen=targets.find(t=>t.route===route);
  path(c,[[x1,rail],[x4,rail]],{stroke:'#0f2430',width:8});
  path(c,[[x1,rail],[x4,rail]],{stroke:cyan,width:2});
  path(c,[[x4-12,rail-4],[x4-7,rail],[x4-12,rail+4]],{stroke:cyan,width:2});
  for(const t of targets)path(c,[[t.x,rail],[t.x, y-19]],{stroke:route===t.route?gold:muted,width:route===t.route?2:1});

  plinth(c,x1,rail,capWidth,29,'#315764','#89acaa','#1b3442');
  plinth(c,x4,rail,capWidth,29,'#315764','#89acaa','#1b3442');
  plinth(c,middle,rail,capWidth,35,'#274350','#97bfb3','#1d323d');
  const handle=preview==='half'?rail+3:rail-5;
  path(c,[[middle,rail-9],[middle,rail+10]],{stroke:'#91b4b7',width:2});
  path(c,[[middle-7,handle],[middle+7,handle]],{stroke:gold,width:4});
  label(c,'R2 叠录',x1,rail-28,w*.25,{color:cyan,size:wide?12:10});
  label(c,'干声推子',middle,rail-28,w*.30,{color:cyan,size:wide?12:10});
  label(c,'混合出口',x4,rail-28,w*.25,{color:cyan,size:wide?12:10});
  jack(c,x2,rail,4,'#233e49',gold);jack(c,x3,rail,4,'#233e49',gold);

  plinth(c,middle,wet,panelWidth,23,'#4b4650','#ab9479','#352e40');
  label(c,'回声 ＋150 ms',middle-2,wet-1,Math.max(32,panelWidth-10),
    {color:gold,size:wide?12:10,weight:750});
  if(chosen) {
    const p=[[chosen.x,y+14],[chosen.x,y+34],[middle,y+43],[middle,wet-12]];
    path(c,p,{stroke:'#091c29',width:7});path(c,p,{stroke:gold,width:3});
    const q=[[middle+panelWidth*.45,wet],[x4,wet],[x4,rail+14]];
    path(c,q,{stroke:'#081a28',width:6});path(c,q,{stroke:gold,width:2});
    path(c,[[x4-4,rail+20],[x4,rail+15],[x4+4,rail+20]],{stroke:gold,width:2});
  }
  for(const t of targets) {
    const chosen=t.route===route,over=t.route===hover;
    plinth(c,t.x,t.y,t.w-4,t.h-11,chosen?'#ffce96':over?'#526f72':'#324f5d',
      chosen?'#fff1c7':'#94afae',chosen?'#ad754b':'#203543');
    jack(c,t.x,t.y-7,5,chosen?'#463849':'#152b39',chosen?'#5f4352':cyan);
    label(c,routeName[t.route],t.x-2,t.y+8,t.w-12,{color:chosen?'#242b35':ink,size:wide?12:11});
  }
  label(c,'底轨原样进入混合，不接此回声',w/2,h-11,w-22,{color:brass,size:wide?11:10});
}

const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
export function mountSendPatch(host,{getProof,onClose}) {
  const proof=getProof(), study=SEND_PATCH_CASES.find(item=>item.id===proof?.caseId);
  if(!study||!inspectSendPatch(proof,'pre',1))throw new TypeError('Current M441 proof required.');
  host.innerHTML=`
    <header class="sdp-top">
      <div><p class="sdp-cap">CWP / AUX RETURN · S06</p><h3 id="sdp-title" tabindex="-1">推子前后派送台</h3></div>
      <button type="button" id="sdp-close">返回交班单</button>
    </header>
    <p id="sdp-origin" class="sdp-origin"></p><p id="sdp-brief"></p>
    <div class="sdp-floor">
      <section class="sdp-card" aria-labelledby="sdp-bay-title">
        <p class="sdp-cap">01 / PATCH BAY</p><h4 id="sdp-bay-title">给叠录接一条回声线</h4>
        <canvas id="sdp-canvas" aria-hidden="true"></canvas>
        <p id="sdp-fallback" class="sdp-callout" hidden>立体接线图不可用。下面两个接线按钮和读数可以完成同一条路线。</p>
        <p class="sdp-note">点插座只接线，不会开始试听。底轨不经过这根线；只改变叠录发送点。</p>
        <div class="sdp-grid" role="group" aria-label="叠录发送接线位置">
          <button type="button" id="sdp-route-pre" aria-pressed="false">推子前接线</button>
          <button type="button" id="sdp-route-post" aria-pressed="false">推子后接线</button>
        </div>
        <p id="sdp-patch" class="sdp-note"></p>
      </section>
      <section id="sdp-monitor" class="sdp-card" aria-labelledby="sdp-monitor-title">
        <p class="sdp-cap">02 / COMPARE TWO LEVELS</p>
        <h4 id="sdp-monitor-title">把叠录干声降为一半，听或读回声怎么变</h4>
        <p class="sdp-note">只在 ×1 对照，无法区分两处接线。请用当前接线分别对照 ×1 与 ×0.5；这是线性系数，不是音量听感评分。</p>
        <div class="sdp-grid" role="group" aria-label="证据方式">
          <button type="button" id="sdp-mode-audio" aria-pressed="true">完整试听</button>
          <button type="button" id="sdp-mode-silent" aria-pressed="false">静默读数</button>
        </div>
        <div id="sdp-audio-controls" class="sdp-grid" role="group" aria-label="试听混合出口">
          <button type="button" id="sdp-play-unity" disabled>试听全量 ×1</button>
          <button type="button" id="sdp-play-half" disabled>试听半量 ×0.5</button>
          <button type="button" id="sdp-stop" disabled>停止试听</button>
        </div>
        <div id="sdp-silent-controls" class="sdp-grid" role="group" aria-label="读取路由数值" hidden>
          <button type="button" id="sdp-read-unity" disabled>读全量 ×1</button>
          <button type="button" id="sdp-read-half" disabled>读半量 ×0.5</button>
        </div>
        <div class="sdp-evidence" role="group" aria-label="当前接线的两个对照记录">
          <p id="sdp-evidence-unity"></p><p id="sdp-evidence-half"></p>
        </div>
        <p id="sdp-comparison" class="sdp-note"></p>
      </section>
    </div>
    <section class="sdp-card sdp-issue" aria-labelledby="sdp-issue-title">
      <p class="sdp-cap">03 / SIGN THE PATCH</p>
      <h4 id="sdp-issue-title">核对制作目标</h4>
      <button type="button" id="sdp-check" class="hf-primary">核对当前接线</button>
      <section id="sdp-result" tabindex="-1" aria-label="派送核对结果" hidden></section>
      <div id="sdp-receipt-box" hidden>
        <label for="sdp-receipt">当前本地派送单 · 可手动复制</label>
        <textarea id="sdp-receipt" rows="7" readonly spellcheck="false"></textarea>
      </div>
      <button type="button" id="sdp-mix-exchange-open" aria-controls="sdp-mix-exchange-host" aria-expanded="false" hidden disabled>接续：同原点分轨交班台</button>
    </section>
    <section id="sdp-mix-exchange-host" aria-labelledby="mxe-title" hidden></section>
    <p id="sdp-status" role="status" aria-atomic="true"></p>
    <p class="sdp-note">课程背景：<a href="https://college.berklee.edu/courses/cw-361" rel="noopener noreferrer" target="_blank">Berklee CW-361</a> 的混音与延迟效果。本练习是单次 150 ms 纯回声，发送系数 0.25，无反馈；不使用麦克风、插件或实际调音台，不验收听感或棚录能力。</p>
  `;
  const $=id=>host.querySelector('#sdp-'+id);
  const canvas=$('canvas'),forced=matchMedia('(forced-colors: active)');
  let c=null;
  try{c=canvas.getContext('2d');}catch{/* Native controls are the equivalent route. */}
  let disposed=false,geometry=null,hover=null,frame=0;
  let route=null,mode='audio',active='none',preview=null,epoch=0,sequence=0;
  let evidence={unity:null,half:null},output=null,job=null;
  let exchangeProof=null,exchangeMount=null,exchangeModule=null,exchangeEpoch=0;
  const events=new AbortController(), signal=events.signal;
  const live=()=>!disposed&&getProof()===proof;
  const announce=text=>{$('status').textContent=text;};
  const fresh=()=>({unity:null,half:null});
  const compareReady=()=>evidence.unity&&evidence.half;
  $('origin').textContent=study.title+' · 当前 R2 · 整轨 '+(proof.placement>0?'+':'')+proof.placement+
    ' 帧 · 48 kHz';
  $('brief').textContent=study.brief;

  // The exchange is authorized by this mounted result only, never by DOM
  // text or a receipt copied from another performance or browser session.
  function currentExchangeProof() {
    return live() && !document.hidden && active==='none' ? exchangeProof : null;
  }
  function closeExchange({revoke=true,focus=false}={}) {
    exchangeEpoch+=1;
    if(revoke)exchangeProof=null;
    const mount=exchangeMount;exchangeMount=null;mount?.dispose();
    const gate=$('mix-exchange-open'),panel=$('mix-exchange-host');
    panel.hidden=true;panel.removeAttribute('aria-busy');panel.replaceChildren();
    gate.setAttribute('aria-expanded','false');
    gate.hidden=gate.disabled=!currentExchangeProof();
    if(focus&&!gate.hidden)gate.focus();
  }
  function loadExchange() {
    if(exchangeModule)return exchangeModule;
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('./mix-exchange-view.css',import.meta.url).href;
    const styled=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});
      css.addEventListener('error',reject,{once:true});
    });
    document.head.append(css);
    exchangeModule=Promise.all([styled,import('./mix-exchange-view.js')]).then(([,mod])=>mod)
      .catch(error=>{css.remove();exchangeModule=null;throw error;});
    return exchangeModule;
  }
  async function openExchange() {
    const accepted=currentExchangeProof(),gate=$('mix-exchange-open'),panel=$('mix-exchange-host');
    if(!accepted||!panel.hidden)return;
    const opening=++exchangeEpoch;
    const valid=()=>exchangeEpoch===opening&&currentExchangeProof()===accepted;
    const title=make('h4','正在打开同原点分轨交班台…');
    title.id='mxe-title';title.tabIndex=-1;
    panel.replaceChildren(title);panel.setAttribute('aria-busy','true');panel.hidden=false;
    gate.setAttribute('aria-expanded','true');title.focus();
    try {
      const mod=await loadExchange();
      if(!valid())return;
      panel.removeAttribute('aria-busy');
      exchangeMount=mod.mountMixExchange(panel,{getProof:()=>valid()?accepted:null,
        onClose:()=>{if(valid())closeExchange({revoke:false,focus:true});}});
    }catch {
      if(!valid())return;
      closeExchange({revoke:false,focus:true});
      announce('交接台暂未加载。派送单未改变，可重试。');
    }
  }
  function clearResult() {
    closeExchange();
    $('result').hidden=true;$('result').replaceChildren();delete $('result').dataset.outcome;delete $('result').dataset.mode;
    $('receipt-box').hidden=true;$('receipt').value='';
  }
  function update() {
    host.dataset.route=route??'';
    host.dataset.mode=mode;
    host.dataset.activePlay=active;
    for(const r of ['pre','post'])$('route-'+r).setAttribute('aria-pressed',String(route===r));
    for(const m of modes)$('mode-'+m).setAttribute('aria-pressed',String(mode===m));
    $('audio-controls').hidden=mode!=='audio';$('silent-controls').hidden=mode!=='silent';
    $('stop').disabled=active==='none';
    $('patch').textContent=route?'当前取样点：'+routeName[route]+'。改变接线会清掉两次对照。':'未接线。两处都可试，按制作单选择。';
    for(const k of levelKeys){
      $('play-'+k).disabled=$('read-'+k).disabled=!route;
      const row=$('evidence-'+k),d=evidence[k];
      row.dataset.complete=String(Boolean(d));
      row.dataset.dry=d?String(d.dryCoefficient):'';
      row.dataset.wet=d?String(d.wetCoefficient):'';
      row.textContent=levelName[k]+' · '+(d
        ? (mode==='audio'?'自然播完':'静默读数')+'：叠录直达 '+d.dryCoefficient+' ／ 回声系数 '+d.wetCoefficient
        : active===k?'试听中，未记证据':'待核对');
    }
    if(compareReady()){
      const full=evidence.unity,half=evidence.half,ratio=half.wetCoefficient/full.wetCoefficient;
      $('comparison').dataset.returnRatio=String(ratio);
      $('comparison').textContent='半量／全量：直达 ×'+half.dryCoefficient/full.dryCoefficient+'，回声 ×'+ratio+
        '。回声延迟 '+full.delayFrames+' 帧；叠录尾端 '+full.takeEndFrame+'、回声尾端 '+full.returnEndFrame+' 帧（不含端点）。';
    }else{
      delete $('comparison').dataset.returnRatio;
      $('comparison').textContent=evidence.unity?'全量已核对。现在把干声降半，再看回声是否跟着变。':'两种电平的记录不能跨接线或跨路线使用。';
    }
    schedule();
  }
  function stop(note,{refresh=true}={}) {
    sequence+=1;
    const old=job,wasActive=active!=='none';
    job=null;active='none';
    try{old?.stop();}catch{/* Source is already disconnected. */}
    if(note&&wasActive)announce(note);
    if(refresh)update();
  }
  function change(r,m) {
    if(!live()||(r===route&&m===mode))return;
    stop(null,{refresh:false});epoch+=1;
    route=r;mode=m;preview=null;evidence=fresh();clearResult();update();
    announce(route?routeName[route]+'，已清除先前对照；请重新核对两种电平。':'模式已更新；请先选接线。');
  }
  function createOutput(Audio) {
    try{return new Audio({sampleRate:SEND_PATCH_RATE});}
    catch{return new Audio();}
  }
  async function play(k) {
    if(!live()||mode!=='audio'||!route)return;
    const plan=sendPatchPlan(proof,route,levels[k],'master');
    if(!plan)return;
    stop(null,{refresh:false});evidence[k]=null;clearResult();
    const request=sequence, config=epoch;active=k;preview=k;update();
    announce(levelName[k]+'：准备试听混合出口。');
    const stays=()=>live()&&sequence===request&&epoch===config&&active===k&&mode==='audio';
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)throw new Error('missing local audio context');
      if(!output||output.state==='closed'){
        output=createOutput(Audio);
        const own=output;
        own.addEventListener?.('statechange',()=>{
          if(output===own&&job&&own.state!=='running')stop('声音被暂停；这次没有记为自然播完。');
        },{signal});
      }
      const ac=output;await ac.resume();
      if(!stays()){if(!disposed&&sequence===request)stop();return;}
      const at=ac.currentTime+.025;
      job=playSendPatch(ac,plan,{at,onEnded:()=>{
        if(!stays())return;
        const complete=ac.state==='running'&&ac.currentTime+256/ac.sampleRate>=at+plan.frames/SEND_PATCH_RATE;
        active='none';job=null;
        if(complete)evidence[k]=inspectSendPatch(proof,route,levels[k]);
        update();announce(complete?levelName[k]+'：自然播完，记为当前接线的试听。':'未核到完整时窗，本次不计试听。');
      }});
      if(!job||typeof job.stop!=='function')throw new Error('missing playback handle');
      announce(levelName[k]+'：试听中。');
    }catch{
      if(!stays())return;
      stop();announce('无法开始试听，未记证据。可重试，或切换到独立的静默读数。');
    }
  }
  function read(k) {
    if(!live()||mode!=='silent'||!route)return;
    const reading=inspectSendPatch(proof,route,levels[k]);
    if(!reading)return;
    clearResult();evidence[k]=reading;preview=k;update();
    announce(levelName[k]+'：已展开当前系数，没有播放声音。');
  }
  function check() {
    if(!live())return;
    clearResult();
    const grade=gradeSendPatch(proof,route),both=compareReady()&&active==='none';
    const label=mode==='audio'?'native-audio':'event-reading';
    const receipt=both&&grade.passed?sendPatchReceipt(proof,route,label):null;
    const result=$('result');
    result.dataset.outcome=receipt?'pass':both&&grade.complete?'revise':'incomplete';
    result.dataset.mode=mode;
    result.append(make('h4',receipt?'接线符合制作目标':both&&grade.complete?'这次回声变化不符合制作目标':'当前接线或对照未完成'));
    result.append(make('p',both?grade.feedback:!route?'先接一个发送点。':'当前接线的 ×1 和 ×0.5 都要完成；单一全量读数不是接线证据。'));
    result.hidden=false;
    if(receipt){
      $('receipt').value=JSON.stringify({...receipt,upstreamMethod:proof.method},null,2);
      $('receipt-box').hidden=false;
      exchangeProof=Object.freeze({overdub:proof,patch:receipt});
      $('mix-exchange-open').hidden=$('mix-exchange-open').disabled=!currentExchangeProof();
    }
    result.focus();
  }
  function applyFallback() {
    // Observe the bay itself so it can return from native fallback after resizing.
    const stage=canvas.parentElement,style=getComputedStyle(stage);
    const contentWidth=stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    const native=!c||forced.matches||contentWidth<97;
    if(canvas.hidden!==native||$('fallback').hidden===native){
      canvas.hidden=native;$('fallback').hidden=!native;geometry=null;hover=null;
      if(native)delete canvas.dataset.renderer;
    }
    return !native;
  }
  function paint() {
    if(!live()||!applyFallback())return;
    const {width,height}=canvas.getBoundingClientRect();
    geometry=sendPatchGeometry(width,height);
    if(!geometry)return;
    const d=Math.min(2,Math.max(1,window.devicePixelRatio||1)),sx=Math.round(width*d),sy=Math.round(height*d);
    if(canvas.width!==sx)canvas.width=sx;if(canvas.height!==sy)canvas.height=sy;
    c.setTransform(sx/width,0,0,sy/height,0,0);
    drawSendPatch(c,geometry,{route,hover,active,preview});
    canvas.dataset.renderer='perspective';
  }
  function schedule() {
    if(frame||disposed)return;
    frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function fallback() {applyFallback();schedule();}
  function hit(e) {
    if(!live()||canvas.hidden)return null;
    const box=canvas.getBoundingClientRect();
    if(!geometry||box.width!==geometry.width||box.height!==geometry.height)paint();
    return hitSendPatchRoute(geometry,e.clientX-box.left,e.clientY-box.top);
  }
  function listen(el,type,cb) {el.addEventListener(type,cb,{signal});}
  function click(id,cb){listen($(id),'click',event=>{if(event.isTrusted&&live())cb();});}
  click('close',onClose);click('check',check);click('mix-exchange-open',openExchange);
  click('stop',()=>stop('已停止；这次中断不新增试听记录。'));
  for(const r of ['pre','post'])click('route-'+r,()=>change(r,mode));
  for(const m of modes)click('mode-'+m,()=>change(route,m));
  for(const k of levelKeys){click('play-'+k,()=>play(k));click('read-'+k,()=>read(k));}
  listen(canvas,'click',event=>{
    if(!event.isTrusted||event.button!==0)return;
    const r=hit(event);if(r)change(r,mode);
  });
  listen(canvas,'pointermove',event=>{
    if(event.pointerType==='touch')return;
    const r=hit(event);
    if(hover===r)return;
    hover=r;canvas.style.cursor=r?'pointer':'default';schedule();
  });
  listen(canvas,'pointerleave',()=>{if(hover!==null){hover=null;schedule();}});
  listen(window,'blur',()=>stop('离开当前窗口；本次试听中断。'));
  listen(forced,'change',fallback);
  let observer=null;
  if(c&&typeof ResizeObserver==='function'){observer=new ResizeObserver(schedule);observer.observe(canvas.parentElement);}
  else listen(window,'resize',schedule);
  update();fallback();$('title').focus();
  return Object.freeze({dispose(){
    if(disposed)return;
    disposeAudio();
  }});
  function disposeAudio(){
    disposed=true;events.abort();observer?.disconnect();if(frame)cancelAnimationFrame(frame);
    closeExchange();
    stop(null,{refresh:false});const ac=output;output=null;
    if(ac&&ac.state!=='closed')ac.close()?.catch(()=>{});
  }
}
