import { WINDOW_CASES, analyzeWindow, gradeWindow } from './spectrum-window-model.js';

const labels={
 shape:{rect:'矩形窗',hann:'Hann 窗'},
 scale:{raw:'除以 N',coherent:'除以 Σw'},
 claim:{'one-offgrid':'一个不落格的输入；邻格不是新音','two-aligned':'两个落格输入；中间读数不是第三音','extra-tones':'把每个非零柱都当成独立输入音'},
};
const fields=['shape','scale','claim'];
const titles={shape:'观测窗口',scale:'Hann 校准分母',claim:'输入判断'};
const empty=()=>({shape:'',scale:'',claim:''});
const number=(v,p=6)=>Number.isFinite(v)?(Math.abs(v)<1e-10?'0':v.toFixed(p).replace(/0+$/,'').replace(/\.$/,'')):'—';
const color={bg:'#112332',edge:'#7d9eac',clear:'#d5e9ef',mint:'#a0eadc',gold:'#ffd298',blue:'#8295ce',dark:'#182f43'};

export function projectSpectrumWindow(width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<115||height<458)return null;
 const gap=8,w=Math.min(172,Math.floor((width-30-gap)/2)), left=(width-2*w-gap)*.5;
 return {width,height,targets:['shape','scale'].flatMap((field,row)=>
   Object.keys(labels[field]).map((value,i)=>({field,value,x:left+i*(w+gap),y:320+row*65,w,h:47})))};
}
function polygon(g,points,fill,stroke){
 g.beginPath();
 for(const [[x,y],i] of points.map((p,i)=>[p,i]))i?g.lineTo(x,y):g.moveTo(x,y);
 g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.stroke();}
}
function line(g,points,ink,weight=1,dash=[]){
 g.beginPath();g.setLineDash(dash);
 points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
 g.lineWidth=weight;g.strokeStyle=ink;g.stroke();g.setLineDash([]);g.lineWidth=1;
}
function words(g,text,x,y,ink=color.clear,size=12,limit=1000){
 g.fillStyle=ink;g.font='650 '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 g.fillText(text,x,y,Math.max(1,limit));
}
function sampleAt(i,c){
 return c.signal.reduce((v,n)=>v+n.amp*Math.cos(2*Math.PI*n.bin*i/c.n),0);
}
function draw(g,geometry,c,draft,data){
 const {width:w,height:h,targets}=geometry;
 const bg=g.createLinearGradient(0,0,w*.67,h);
 bg.addColorStop(0,'#284459');bg.addColorStop(.42,'#20374d');bg.addColorStop(1,'#111f31');
 g.fillStyle=bg;g.fillRect(0,0,w,h);
 const light=g.createRadialGradient(w*.54,83,3,w*.54,83,w*.66);
 light.addColorStop(0,'#b6f9e41c');light.addColorStop(1,'#b6f9e400');g.fillStyle=light;g.fillRect(0,0,w,165);

 // The mask height is the exact coefficient; cyan is the sampled frame before weighting.
 const shape=draft.shape||'rect',n=c.n;
 const tray=(i,z,lift=0)=>{const s=1-z*.20;return [w*.5+(i/(n-1)-.5)*(w-36)*s,128-z*27-lift*s];};
 polygon(g,[tray(0,1.25),tray(n-1,1.25),tray(n-1,-.08),tray(0,-.08)],'#2d525e',color.edge);
 for(let j=0;j<=6;j++)line(g,[tray((n-1)*j/6,-.08),tray((n-1)*j/6,1.25)],'#aac6d444');
 const coeff=i=>shape==='hann'?.5-.5*Math.cos(2*Math.PI*i/n):1;
 const lip=Array.from({length:n},(_,i)=>tray(i,.84,29*coeff(i)));
 polygon(g,[tray(0,.84),...lip,tray(n-1,.84)],'#d2ac6552');
 line(g,lip,color.gold,1.7);
 line(g,Array.from({length:n},(_,i)=>tray(i,0,14+12*sampleAt(i,c))),color.mint,1.25);
 words(g,'取样帧保持不动 · 窗系数改变',w/2,22,color.gold,13,w-18);
 words(g,'琥珀＝窗系数　青色＝原样本',w/2,143,color.mint,11,w-18);

 // One-sided spectrum. Blue marks the plane below a prism; the values are
 // drawn from the independent DFT model, not from a shaped illustrative curve.
 const m=data.bins.length, dot=(k,z,lift=0)=>{const s=1-z*.17;return [w*.5+(k/(m-1)-.5)*(w-39)*s,266-z*23-lift*s];};
 polygon(g,[dot(0,1.35),dot(m-1,1.35),dot(m-1,-.10),dot(0,-.10)],'#264859',color.edge);
 for(let i=0;i<=5;i++)line(g,[dot((m-1)*i/5,1.35),dot((m-1)*i/5,-.10)],'#8ba9bd50');
 for(const level of [.25,.5,1])line(g,[dot(0,1.05,70*level),dot(m-1,1.05,70*level)],'#a9bece65',1,[4,3]);
 for(const [i,v] of data.bins.entries()){
  const high=c.probe.includes(i), dx=.32,z=.59,y=Math.max(0,Math.min(v,1))*70;
  if(y>0.01){
   const a=dot(i-dx,z),b=dot(i+dx,z),u=dot(i-dx,z,y),r=dot(i+dx,z,y),back=dot(i+dx,z+.32,y),l=dot(i-dx,z+.32,y);
   polygon(g,[b,dot(i+dx,z+.32),back,r],high?'#896445':'#395b77');
   polygon(g,[u,r,back,l],high?'#f4be80':'#a3beea');
   polygon(g,[a,b,r,u],high?'#c99160':'#708dbb');
  }
  if(high){
   const [x,k]=dot(i,.08);
   line(g,[[x,k],[x,k+7]],color.gold,1.4);
  }
 }
 words(g,labels.shape[shape]+' · 单边幅度谱',w/2,170,color.clear,13,w-18);
 words(g,'0',22,276,color.clear,11,30);
 words(g,number(c.rate/2,1)+' Hz',w-31,276,color.clear,11,60);
 words(g,'金色刻线＝本案核对频点 · 数值见表',w/2,297,color.gold,11,w-15);

 for(const t of targets){
  const active=draft[t.field]===t.value,{x,y,w:width,h:height}=t,r=x+width,d=y+height;
  const ink=t.field==='shape'?color.mint:color.gold;
  polygon(g,[[x+5,y],[r-5,y],[r,y+6],[x,y+6]],active?'#d8ba85':'#54788c',ink);
  polygon(g,[[x,y+6],[r,y+6],[r,d-5],[x,d-5]],active?'#f1d9af':'#213d55',ink);
  polygon(g,[[x,d-5],[r,d-5],[r-5,d],[x+5,d]],active?'#997759':'#162b3e',ink);
  words(g,labels[t.field][t.value],x+width/2,y+24,active?'#202d39':color.clear,13,width-8);
 }
 words(g,'上排选窗口　下排选 Hann 校准',w/2,h-11,color.mint,11,w-10);
}

export function mountSpectrumWindow(room,host){
 host.innerHTML=`
 <section id="spw-exercise" aria-labelledby="spw-title">
  <header class="spw-hero"><div><p class="sf-kicker" lang="en">SIGNAL STUDIO / WINDOW LAB</p><h2 id="spw-title">频谱窗观测台</h2></div>
    <button type="button" id="spw-back">关闭选练并返回门牌</button></header>
  <p class="sf-note">窗口改变有限观察帧的权重，不会更改输入频率。两张工单只计算已知余弦波的离散傅里叶变换（DFT），没有试听或设备测量。</p>
  <div class="spw-actions" role="group" aria-label="选择窗函数工单">
   <button type="button" id="spw-guide" aria-pressed="true">01 · 减少远处漏光</button>
   <button type="button" id="spw-transfer" aria-pressed="false">02 · 保住中间空格</button>
  </div>
  <section class="spw-card" aria-labelledby="spw-order-title"><h3 id="spw-order-title">已知输入与工单目标</h3><p id="spw-order"></p><p id="spw-clock" class="sf-note"></p></section>
  <div class="spw-grid">
   <figure class="spw-card" id="spw-stage" aria-labelledby="spw-stage-title" data-ready="false" data-renderer="pending">
    <h3 id="spw-stage-title">立体窗架与频谱箱列</h3>
    <canvas id="spw-canvas" aria-hidden="true" hidden></canvas>
    <figcaption class="sf-note" id="spw-projected" hidden>原样本和窗口是两条不同轨道。点上排选择目标窗口，点下排决定独立 Hann 校准分母。蓝柱显示各频箱计算幅度，核对箱用金刻线标出。</figcaption>
    <p id="spw-fallback" class="sf-note" hidden>图形未启用；下方原生菜单和对照表保留同一窗架的选择与数值。</p>
   </figure>
   <section class="spw-card spw-console" aria-labelledby="spw-console-title">
    <h3 id="spw-console-title">写入三个独立判断</h3>
    <label for="spw-shape">主输入的观测窗口
     <select id="spw-shape"><option value="">未写入（先预览矩形窗）</option><option value="rect">矩形窗</option><option value="hann">Hann 窗</option></select>
    </label>
    <label for="spw-scale">独立 Hann 校准的分母
     <select id="spw-scale"><option value="">未写入（先预览除以 N）</option><option value="raw">原始：除以样本数 N</option><option value="coherent">校准：除以窗口权重和 Σw</option></select>
    </label>
    <label for="spw-claim">输入音数的解释
     <select id="spw-claim"><option value="">未写入</option><option value="one-offgrid">一个不落格的输入；邻格不是新音</option><option value="two-aligned">两个落格输入；中间读数不是第三音</option><option value="extra-tones">把每个非零柱都当成独立输入音</option></select>
    </label>
    <p id="spw-draft" class="sf-note" data-shape="" data-scale="" data-claim=""></p>
    <p id="spw-edit" class="sf-note" role="status" aria-atomic="true"></p>
    <div class="spw-actions"><button type="button" id="spw-check" disabled>逐项核对</button><button type="button" id="spw-reset">清空本案</button></div>
    <section tabindex="-1" id="spw-result" aria-label="频谱窗工单结果" hidden></section>
   </section>
  </div>
  <section class="spw-card" aria-labelledby="spw-calibration-title">
   <h3 id="spw-calibration-title">校准线：与主输入分开</h3>
   <p id="spw-calibration"></p>
   <p class="sf-note">固定用 Hann 窗测一个已知幅度 0.5 的落格余弦。校准分母只影响这条校准线；不能据它把主输入的不落格峰值当作精确振幅。</p>
  </section>
  <section class="spw-card" aria-labelledby="spw-evidence-title">
   <h3 id="spw-evidence-title">主输入：矩形窗和 Hann 窗对照</h3>
   <p class="sf-note">两列均用各自窗口权重和校准，单位为单边幅度而非 dB。近零按 0 显示；不做零填充或重采样。</p>
   <table id="spw-evidence">
    <caption class="sf-note">工单指定频箱，输入和采样时钟相同</caption>
    <thead><tr><th scope="col">箱号</th><th scope="col">Hz</th><th scope="col">矩形</th><th scope="col">Hann</th></tr></thead>
    <tbody></tbody>
   </table>
  </section>
  <p class="sf-note">参考：<a href="https://docs.scipy.org/doc/scipy/tutorial/signal.html#spectral-analysis" rel="noopener noreferrer" target="_blank">SciPy · 频谱分析</a> 与 <a href="https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.windows.hann.html" rel="noopener noreferrer" target="_blank">周期 Hann 窗说明</a>。本关是原创数值例题，非真实录音或仪器读数。</p>
 </section>`;
 const q=id=>host.querySelector('#spw-'+id), stage=q('stage'), canvas=q('canvas');
 const forced=matchMedia('(forced-colors: active)');
 let renderer,geometry=null,draft=empty(),c=WINDOW_CASES[0],candidate=null,raf=0;
 try{renderer=canvas.getContext('2d',{alpha:false});}catch{/* Native results stay available. */}
 const make=(tag,content)=>Object.assign(document.createElement(tag),{textContent:content});
 const analyze=(shape,scale='coherent',source='signal')=>analyzeWindow(c.id,shape,scale,source);

 function paint(){
  geometry=null;candidate=null;
  if(room.open&&renderer&&!forced.matches){
   canvas.hidden=false;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   geometry=projectSpectrumWindow(w,h);
   if(geometry){
    const d=Math.min(2,Math.max(1,devicePixelRatio||1),1900/w),W=Math.round(w*d),H=Math.round(h*d);
    if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
    renderer.setTransform(W/w,0,0,H/h,0,0);
    draw(renderer,geometry,c,draft,analyze(draft.shape||'rect'));
   }
  }
  canvas.hidden=!geometry;
  q('projected').hidden=!geometry;q('fallback').hidden=!!geometry;
  stage.dataset.renderer=geometry?'canvas':'native';stage.dataset.ready='true';
 }
 function receiptClear(){
  const n=q('result');n.hidden=true;n.replaceChildren();delete n.dataset.pass;
 }
 function evidence(){
  const rect=analyze('rect'),hann=analyze('hann');
  const body=q('evidence').tBodies[0];
  body.replaceChildren(...c.probe.map(bin=>{
   const row=document.createElement('tr');
   Object.assign(row.dataset,{bin,rect:rect.bins[bin],hann:hann.bins[bin]});
   row.append(make('th',bin),make('td',number(bin*rect.step,1)),make('td',number(rect.bins[bin],5)),make('td',number(hann.bins[bin],5)));
   row.children[0].scope='row';row.children[1].className='spw-frequency';
   return row;
  }));
 }
 function update(){
  Object.assign(q('draft').dataset,draft);
  const chosen=fields.filter(field=>draft[field]);
  q('draft').textContent=chosen.length===0?'三个判断都还未写入。':chosen.map(field=>titles[field]+'：'+labels[field][draft[field]]).join('；')+'。';
  const style=draft.scale||'raw', ref=analyze('hann',style,'calibration'),bin=c.calibration.bin;
  const divisor=style==='raw'?c.n:ref.sum, raw=ref.bins[bin];
  const cal=q('calibration');
  Object.assign(cal.dataset,{bin,value:raw,divisor});
  cal.textContent='独立参考 '+number(bin*ref.step,1)+' Hz（频箱 '+bin+'）｜Σw = '+number(ref.sum,2)+'，N = '+c.n+'。当前除以 '+number(divisor,2)+'，读数 '+number(raw,5)+'。';
  q('check').disabled=chosen.length!==fields.length;
  paint();
 }
 function load(which){
  c=which;draft=empty();receiptClear();
  for(const f of fields)q(f).value='';
  for(const a of WINDOW_CASES)q(a.id).setAttribute('aria-pressed',String(a===c));
  const intro=c.id==='guide'
   ?'已知一条 136 Hz 余弦，幅度 0.5；它落在第 8、9 箱之间。选窗，减少远端第 4、13 箱的读数。'
   :'已知同相 208 和 240 Hz 两条余弦，各幅度 0.5，正好落在第 13、15 箱。选窗，保持中间第 14 箱接近零。';
  q('order').textContent=intro;
  q('clock').textContent='帧长 '+c.n+' 点 · 采样率 '+c.rate+' Hz · 频箱间隔 '+number(c.rate/c.n,1)+' Hz。';
  q('edit').textContent='';evidence();update();
 }
 function write(field,value){
  if(!room.open||!fields.includes(field)||!(value===''||Object.hasOwn(labels[field],value))||draft[field]===value)return;
  draft={...draft,[field]:value};q(field).value=value;
  receiptClear();update();
  q('edit').textContent=value?'已写入'+titles[field]+'：'+labels[field][value]+'。':'已清除'+titles[field]+'。';
 }
 for(const key of fields)q(key).addEventListener('change',()=>write(key,q(key).value));
 for(const a of WINDOW_CASES)q(a.id).addEventListener('click',()=>{if(room.open&&a!==c)load(a);});
 q('reset').addEventListener('click',()=>{if(room.open)load(c);});
 q('back').addEventListener('click',()=>{room.open=false;room.querySelector('summary')?.focus({preventScroll:false});});
 q('check').addEventListener('click',()=>{
  if(!room.open||fields.some(f=>!draft[f]))return;
  const result=q('result'), grade=gradeWindow(c.id,draft),hann=analyze('hann');
  const shape=c.id==='guide'
   ?'Hann 在两个远端检查箱的读数分别是 '+number(hann.bins[4],5)+'、'+number(hann.bins[13],5)+'，均低于矩形窗。'
   :'矩形窗的第 14 箱接近 0，Hann 校准后为 '+number(hann.bins[14],5)+'；两个相邻窗口主瓣在中间箱相加。';
  const explain={shape,scale:'对固定 Hann 参考除以 N 得到 0.25，除以 Σw 才回到 0.5。',claim:c.id==='guide'?'源只有一个不落格的输入；多个非零频箱并不代表多个源。':'源只有两个落格输入；加窗使中间读数升高，并没有新增第三条余弦。'};
  const list=document.createElement('ul');
  for(const key of fields){
   const item=make('li',titles[key]+'：'+(grade[key]?'正确。':'请复核。')+explain[key]);
   Object.assign(item.dataset,{criterion:key,ok:String(grade[key])});list.append(item);
  }
  result.dataset.pass=String(grade.passed);
  result.replaceChildren(make('strong',grade.passed?'三项都符合工单。':'还有判断需要复核。'),list);
  result.hidden=false;result.focus();
 });
 const current=()=>geometry&&room.open&&geometry.width===canvas.clientWidth&&geometry.height===canvas.clientHeight;
 const pos=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 const hit=({x,y})=>geometry?.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 canvas.addEventListener('pointerdown',e=>{
  candidate=null;
  if(!e.isTrusted||e.button!==0||e.isPrimary===false||!current())return;
  const p=pos(e),h=hit(p);if(h)candidate={geometry,p,h,id:e.pointerId};
 });
 canvas.addEventListener('pointerup',e=>{
  const before=candidate;candidate=null;
  if(!e.isTrusted||e.button!==0||e.isPrimary===false||!current()||!before||before.geometry!==geometry||before.id!==e.pointerId)return;
  const p=pos(e),h=hit(p);if(h!==before.h||Math.hypot(p.x-before.p.x,p.y-before.p.y)>12)return;
  write(h.field,h.value);
 });
 for(const k of ['pointercancel','pointerleave'])canvas.addEventListener(k,()=>{candidate=null;});
 room.addEventListener('toggle',paint);
 forced.addEventListener?.('change',paint);
 const queued=()=>{
  if(raf||!room.open||!renderer||forced.matches)return;
  raf=requestAnimationFrame(()=>{
   raf=0;if(!room.open||forced.matches)return;
   if(!geometry||geometry.width!==canvas.clientWidth||geometry.height!==canvas.clientHeight)paint();
  });
 };
 if(typeof ResizeObserver==='function')new ResizeObserver(queued).observe(stage);
 else addEventListener('resize',queued);
 load(c);
}
