import {emptyMixExchangeDraft, gradeMixExchange, inspectMixExchange, createMixExchangeArchive} from './mix-exchange-model.js';

const sources=[
  ['half-dry','叠录直达 · 推子半位'],
  ['wet-return','仅回声返回 · 保留尾段'],
  ['half-master','半位合成参考 · 已含三路'],
];
const options=Object.freeze({
  dry:sources,wet:sources,
  alignment:[['session-zero','共同会话原点 · 帧 0'],['trim-leading','各轨从各自的起音开始']],
  gain:[['preserve','原样保留电平'],['normalize','逐轨峰值归一化']],
});
const fields=Object.freeze({dry:'干叠录轨',wet:'湿回声轨',alignment:'时间原点',gain:'电平策略'});
const scenarioNames={guide:'潮灯',transfer:'雨线'};
const routeNames={pre:'推子前',post:'推子后'};
const rendererColors=['#ade9dd','#b8ceff','#ffcd94','#dbdac8'];

export function mixExchangeGeometry(width,height,meta) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<104||height<267)return null;
  const x0=width*.29,x1=width-13,w=Math.min(180,Math.max(45,width*.38)),y=height-40;
  const separation=Math.max(w/2+4,width*.225);
  const masterEnd=meta?Math.max(meta.bedEnd??0,meta.dryEnd??0,meta.wetEnd??0):undefined;
  const targets=['session-zero','trim-leading'].map((value,i)=>{
    const x=width/2+separation*(i?1:-1);
    return {value,x,y,left:x-w/2,top:y-24,w,h:48};
  });
  return {
    width,height,targets,x0,x1,
    trackY:[.20,.36,.52,.68].map(t=>Math.round(t*height)),
    slots:[
      ['底轨',0,meta?.bedEnd??meta?.frames],
      ['干轨',meta?.dryStart,meta?.dryEnd],
      ['湿轨',meta?.wetStart,meta?.wetEnd],
      ['参考',0,masterEnd],
    ],
    frames:meta?.frames,
  };
}
export function hitMixExchangeAlignment(g,x,y) {
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return g?.targets.find(t=>x>=t.left&&x<t.left+t.w&&y>=t.top&&y<t.top+t.h)?.value??null;
}

const path=(ctx,pairs,{fill,stroke,width=1}={})=>{
  ctx.beginPath();for(const [i,[x,y]] of pairs.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
};
const label=(ctx,text,x,y,max,{color='#f1f5f0',size=12,weight=680,align='left'}={})=>{
  ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillStyle=color;ctx.fillText(text,x,y,max);
};
function drawMixExchange(ctx,g,alignment,hover,invalidAlignment) {
  const {width:w,height:h,targets,x0,x1,trackY,slots,frames}=g, small=w<275;
  const gradient=ctx.createLinearGradient(0,0,w,h);
  gradient.addColorStop(0,'#223f4a');gradient.addColorStop(.65,'#1c3546');gradient.addColorStop(1,'#152837');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  const lift=4,foot=h-71;
  path(ctx,[[w*.17,37],[w*.88,37],[w-7,foot],[7,foot]],{fill:'#294453',stroke:'#618294'});
  for(let i=0;i<=8;i++){
    const u=i/8;
    path(ctx,[[w*(.17+.71*u),37],[8+(w-16)*u,foot]],{stroke:'#3a5b69'});
  }
  path(ctx,[[x0,42],[x0,foot-6]],{stroke:'#ffe0a8',width:2});
  label(ctx,'0',x0,34,26,{color:'#ffe0a8',align:'center',size:11});
  label(ctx,'TRANSFER / 04',12,18,w*.55,{color:'#ffdda9',size:small?9:11});
  label(ctx,alignment==='trim-leading'?'各轨错位预览':alignment==='session-zero'?'共同原点':'待设原点',
    w-12,18,w*.45,{color:alignment==='trim-leading'?'#ffd2b0':'#b8eee5',size:small?9:11,align:'right'});
  const frameX=n=>x0+(x1-x0)*n/frames;
  for(const [i,[name,first,end]] of slots.entries()){
    const y=trackY[i],color=rendererColors[i];
    path(ctx,[[10,y-13],[x1,y-13],[x1-lift,y+12],[8,y+12]],{fill:'#243d4d',stroke:'#76929a'});
    path(ctx,[[8,y+12],[x1-lift,y+12],[x1-lift,y+16],[8,y+16]],{fill:'#142b3c',stroke:'#628393'});
    label(ctx,name,14,y,x0-19,{size:small?10:12});
    path(ctx,[[x0,y],[x1-4,y]],{stroke:'#78909a',width:2});
    if(!Number.isFinite(first)||!Number.isFinite(end)||!frames)continue;
    const trim=alignment==='trim-leading'&&first>0;
    const left=frameX(trim?0:first),right=frameX(trim?end-first:end);
    path(ctx,[[left,y-4],[right,y-4],[right-2,y+4],[left,y+4]],{fill:color});
    if(first>0&&!trim){
      ctx.fillStyle=color;ctx.fillRect(left-1,y-8,2,16);
      if(!small)label(ctx,String(first),left+3,y-8,right-left-3,{color,size:9});
    }
  }
  for(const [i,t] of targets.entries()){
    const selected=t.value===alignment, hot=t.value===hover;
    const tone=selected?(i?'#efb890':'#a6e5d6'):hot?'#547681':'#344f60';
    path(ctx,[[t.left+4,t.top+3],[t.left+t.w-4,t.top+3],[t.left+t.w-8,t.top+t.h-8],[t.left,t.top+t.h-8]],
      {fill:tone,stroke:selected?'#e9f5dc':'#95b6bd',width:1});
    path(ctx,[[t.left,t.top+t.h-8],[t.left+t.w-8,t.top+t.h-8],[t.left+t.w-8,t.top+t.h-3],[t.left,t.top+t.h-3]],
      {fill:selected?'#507c7a':'#233d4d',stroke:'#5a7887'});
    label(ctx,i?'各轨起音':'同一帧 0',t.x-2,t.y-2,t.w-13,{color:selected?'#1d303e':'#f1f5f0',size:small?11:12,align:'center'});
  }
  if(invalidAlignment)label(ctx,'标记到不同起点，不可交付',w/2,foot-1,w-14,{color:'#ffdbb3',align:'center',size:10});
}

const el=(tag,text)=>{const part=document.createElement(tag);part.textContent=text;return part;};

export function mountMixExchange(host,{getProof,onClose}) {
  const proof=getProof(),meta=inspectMixExchange(proof);
  if(!proof||!meta)throw new TypeError('Current M442 exchange proof required.');
  host.innerHTML=`
    <header class="mxe-top">
      <div><p class="mxe-cap">CWP / STEM DELIVERY · S06</p><h4 id="mxe-title" tabindex="-1">同原点分轨交班台</h4></div>
      <button type="button" id="mxe-close">返回派送单</button>
    </header>
    <p id="mxe-origin-card" class="mxe-origin"></p>
    <p>另一位制作人要把三条独立轨从同一个时间原点叠回参考混合。请辨认干、湿两条轨，选择轨道的起点与电平。各轨前面的空白不是多余的：它把叠录和回声留在正确的位置。</p>
    <div class="mxe-floor">
      <section class="mxe-card" aria-labelledby="mxe-rails-title">
        <p class="mxe-cap">01 / SHARED TIMELINE</p><h5 id="mxe-rails-title">四条轨，共用一把时间尺</h5>
        <canvas id="mxe-canvas" aria-hidden="true"></canvas>
        <p id="mxe-fallback" class="mxe-note" hidden>立体轨道不可用；下方帧读数与右侧原点控件包含相同决策。在窄屏上，控件位于轨道说明之后。</p>
        <p class="mxe-note">条块表示素材范围，不是实际波形；参考混合是对照，不再叠进分轨。点立体底座可改原点方案。</p>
        <dl class="mxe-spans">
          <dt>干叠录素材</dt><dd id="mxe-dry-span"></dd>
          <dt>湿回声素材</dt><dd id="mxe-wet-span"></dd>
          <dt>每份交付区间</dt><dd id="mxe-window"></dd>
        </dl>
        <p id="mxe-offset" class="mxe-read"></p>
      </section>
      <section class="mxe-card" aria-labelledby="mxe-draft-title">
        <p class="mxe-cap">02 / ASSIGN & ALIGN</p><h5 id="mxe-draft-title">交接方案</h5>
        <div class="mxe-fields">
          <label for="mxe-dry">干叠录源</label><select id="mxe-dry"></select>
          <label for="mxe-wet">湿回声源</label><select id="mxe-wet"></select>
          <label for="mxe-alignment">交付时间原点</label><select id="mxe-alignment"></select>
          <label for="mxe-gain">交付电平</label><select id="mxe-gain"></select>
        </div>
        <p class="mxe-note">目标是原样重建半位参考，不是让每条轨单听都一样响。校验分开核对轨角色、原点和电平。</p>
        <button type="button" id="mxe-check" class="hf-primary">核对交接方案</button>
        <section id="mxe-result" aria-label="交接核对结果" tabindex="-1" hidden></section>
      </section>
    </div>
    <section class="mxe-card mxe-delivery" aria-labelledby="mxe-ready-title">
      <div><p class="mxe-cap">03 / LOCAL ARCHIVE</p><h5 id="mxe-ready-title">本地文件包</h5>
      <p class="mxe-note">4 份 48 kHz 单声道 PCM16 WAV 和 1 份 JSON 清单。包不含录音、外发链接或 DAW 工程。</p></div>
      <button type="button" id="mxe-download" disabled>下载本地练习包</button>
    </section>
    <p id="mxe-status" role="status" aria-atomic="true"></p>
  `;
  const $=suffix=>host.querySelector('#mxe-'+suffix);
  const canvas=$('canvas'),forced=matchMedia('(forced-colors: active)');
  const events=new AbortController(),signal=events.signal;
  let ctx=null;
  try{ctx=canvas.getContext('2d');}catch{/* Native alternative remains available. */}
  let disposed=false, geometry=null,hover=null,frame=0,observer=null,pendingLocalDownload=null;
  let draft=emptyMixExchangeDraft(),acceptedDraft=null;
  const live=()=>!disposed&&getProof()===proof&&!document.hidden;
  const tell=text=>{$('status').textContent=text;};
  $('origin-card').textContent=(scenarioNames[meta.caseId]??meta.caseId)+' · R2 · 半位 ×0.5 · '+
    (routeNames[meta.route]??meta.route)+'回声 · 整轨位移 '+(meta.placement>0?'+':'')+meta.placement+' 帧';
  $('dry-span').textContent='['+meta.dryStart+', '+meta.dryEnd+')';
  $('wet-span').textContent='['+meta.wetStart+', '+meta.wetEnd+')';
  $('window').textContent='[0, '+meta.frames+')，共同 48,000 帧/秒';

  const listen=(node,event,fn)=>node.addEventListener(event,fn,{signal});
  for(const [field,choices] of Object.entries(options)){
    $(field).replaceChildren(new Option('请选择',''),...choices.map(([value,title])=>new Option(title,value)));
    listen($(field),'change',event=>{
      if(event.isTrusted)edit(field,$(field).value);
      else $(field).value=draft[field]??'';
    });
  }

  function clearResult(){
    acceptedDraft=null;$('result').hidden=true;$('result').replaceChildren();delete $('result').dataset.outcome;
    $('download').disabled=true;
  }
  function update(){
    $('alignment').value=draft.alignment??'';
    host.dataset.alignment=draft.alignment??'';
    if(draft.alignment==='trim-leading'){
      $('offset').textContent='各轨去掉首段空白后，干轨与湿轨的素材首帧都会被移到 0；原来的 '+(meta.wetStart-meta.dryStart)+' 帧间距消失。';
    }else if(draft.alignment==='session-zero'){
      $('offset').textContent='同一帧 0 导入：干、湿的开始位置保留，仍相差 '+(meta.wetStart-meta.dryStart)+' 帧。整段回声尾部保留。';
    }else{
      $('offset').textContent='当前干、湿素材首帧相距 '+(meta.wetStart-meta.dryStart)+' 帧。请选择是否保留共同原点。';
    }
    schedule();
  }
  function edit(field,value){
    if(!live()||(value&&!options[field].some(([id])=>id===value)))return;
    const entry=value||null;
    if(draft[field]===entry)return;
    draft={...draft,[field]:entry};clearResult();update();tell('方案已更新；导出前请重新核对。');
  }
  function check(){
    if(!live())return;
    clearResult();
    const grade=gradeMixExchange(proof,draft),result=$('result');
    const outcome=grade.passed?'pass':grade.complete?'revise':'incomplete';
    result.dataset.outcome=outcome;
    result.append(el('h5',grade.passed?'这四条轨可从同一帧 0 交接':grade.complete?'还不能交接：以下方案会改变作品':'方案未填写完整'));
    const checks=el('ul','');
    for(const field of Object.keys(fields)){
      const row=el('li','');
      row.dataset.field=field;
      row.dataset.pass=String(Boolean(grade.checks[field]));
      row.append(el('strong',fields[field]+'：'),document.createTextNode(grade.feedback[field]??'未核对。'));
      checks.append(row);
    }
    result.append(checks);result.hidden=false;
    if(grade.passed){acceptedDraft=draft;$('download').disabled=false;}
    tell(grade.passed?'核对通过。只在你按下载时生成文件包。':'修改有误或缺失的选项后再核对。');
    result.focus();
  }
  function revokeDownload(){
    if(!pendingLocalDownload)return;
    clearTimeout(pendingLocalDownload.timer);
    URL.revokeObjectURL(pendingLocalDownload.url);
    pendingLocalDownload=null;
  }
  function download(){
    if(!live()||!acceptedDraft||acceptedDraft!==draft||pendingLocalDownload)return;
    try{
      const archive=createMixExchangeArchive(proof,acceptedDraft);
      if(!archive?.blob)throw new Error('Invalid archive assembly');
      const url=URL.createObjectURL(archive.blob);
      // The browser starts the local download asynchronously in some engines.
      // Keep the object URL for its navigation, then release it or release on teardown.
      pendingLocalDownload={url,timer:setTimeout(revokeDownload,4000)};
      const anchor=document.createElement('a');
      anchor.href=url;anchor.download=archive.filename;anchor.hidden=true;
      document.body.append(anchor);
      try{anchor.click();}finally{anchor.remove();}
      tell('已请求浏览器下载 '+archive.filename+'。文件仅由本页合成，未上传。');
    }catch{
      revokeDownload();
      tell('这次未能发起本地下载。可重试，派送单不受影响。');
    }
  }
  function applyFallback(){
    const stage=canvas.parentElement,style=getComputedStyle(stage);
    const width=stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    const native=!ctx||forced.matches||width<105;
    if(canvas.hidden!==native||$('fallback').hidden===native){
      canvas.hidden=native;$('fallback').hidden=!native;geometry=null;hover=null;
      if(native)delete canvas.dataset.renderer;
    }
    return !native;
  }
  function paint(){
    if(!live()||!applyFallback())return;
    const {width,height}=canvas.getBoundingClientRect();
    geometry=mixExchangeGeometry(width,height,meta);
    if(!geometry)return;
    const d=Math.min(2,Math.max(1,window.devicePixelRatio||1)),sx=Math.round(width*d),sy=Math.round(height*d);
    if(canvas.width!==sx)canvas.width=sx;if(canvas.height!==sy)canvas.height=sy;
    ctx.setTransform(sx/width,0,0,sy/height,0,0);
    drawMixExchange(ctx,geometry,draft.alignment,hover,draft.alignment==='trim-leading');
    canvas.dataset.renderer='perspective';
  }
  function schedule(){
    if(frame||disposed)return;
    frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function point(event){
    if(!live()||canvas.hidden)return null;
    const rect=canvas.getBoundingClientRect();
    if(!geometry||rect.width!==geometry.width||rect.height!==geometry.height)paint();
    return hitMixExchangeAlignment(geometry,event.clientX-rect.left,event.clientY-rect.top);
  }
  const trusted=(id,fn)=>listen($(id),'click',event=>{if(event.isTrusted&&live())fn();});
  trusted('close',onClose);trusted('check',check);trusted('download',download);
  listen(canvas,'click',event=>{
    if(!event.isTrusted||event.button!==0)return;
    const option=point(event);if(option)edit('alignment',option);
  });
  listen(canvas,'pointermove',event=>{
    if(event.pointerType==='touch')return;
    const option=point(event);if(hover===option)return;
    hover=option;canvas.style.cursor=hover?'pointer':'default';schedule();
  });
  listen(canvas,'pointerleave',()=>{if(hover!==null){hover=null;schedule();}});
  listen(forced,'change',()=>{applyFallback();schedule();});
  if(ctx&&typeof ResizeObserver==='function'){
    observer=new ResizeObserver(schedule);observer.observe(canvas.parentElement);
  }else listen(window,'resize',schedule);
  update();applyFallback();$('title').focus();
  return Object.freeze({dispose(){
    if(disposed)return;
    disposed=true;acceptedDraft=null;revokeDownload();events.abort();observer?.disconnect();
    if(frame)cancelAnimationFrame(frame);
    delete host.dataset.alignment;
  }});
}
