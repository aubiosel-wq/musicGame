import { STAFF, POSITIONS, ALTERATIONS, CASES, staffPosition, notation, stageCase, makeDraft, evaluateDraft } from './bass-ledger-bridge-model.js';

const NS='http://www.w3.org/2000/svg';
const sy=position=>78-6.25*position;
const noteX=142;
const marks={'-1':'♭','0':'','1':'♯'};
const markWords={'-1':'加降号（♭）','0':'不加升降号','1':'加升号（♯）'};
const create=(name,text)=>Object.assign(document.createElement(name),{textContent:text});
const pageCount=Math.ceil(POSITIONS.length/4);
const initialPage=Math.floor((POSITIONS.length-1-POSITIONS.indexOf(-8))/4);

function svgNode(name,attributes={},text=null){
 const node=document.createElementNS(NS,name);
 for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));
 if(text!==null)node.textContent=text;
 return node;
}

function paintStaff(svg,note,{source=false,stale=false}={}){
 const y=sy(STAFF.anchor);
 svg.replaceChildren(
  svgNode('title',{},(source?'印出的分谱。':'填写的实音校对稿。')+(note?note.name+'，'+note.label+'。':'尚未写入音符。')),
  svgNode('path',{d:'M15 91 V 73 Q15 15 72 15 H231 Q252 15 252 37 V169 H15Z',class:'blb-mat'}),
 );
 const lines=svgNode('g',{class:'blb-lines'});
 for(const line of STAFF.lines){
  lines.append(svgNode('line',{x1:28,x2:237,y1:sy(line),y2:sy(line),'data-clef-line':line}));
 }
 svg.append(lines,
  svgNode('path',{d:'M47 '+y+' C43 '+(y-3.7)+' 46 '+(y-10.7)+' 52 '+(y-11)+' C61 '+(y-11.3)+' 65 '+(y-3)+' 61 '+(y+5)+' C57 '+(y+13)+' 49 '+(y+17)+' 42 '+(y+19)+' L42 '+(y+17)+' C50 '+(y+12)+' 56 '+(y+3)+' 56 '+(y-3)+' C56 '+(y-8)+' 52 '+(y-9)+' 49 '+(y-6)+' C54 '+(y-6)+' 54 '+(y+0.1)+' 51 '+(y+1)+' C49 '+(y+1.9)+' 48 '+(y+1)+' 47 '+y+'Z',class:'blb-clef','data-clef-anchor':STAFF.anchor}),
  svgNode('circle',{cx:68,cy:y-5.6,r:1.9,class:'blb-clef','data-clef-dot':'above'}),
  svgNode('circle',{cx:68,cy:y+5.6,r:1.9,class:'blb-clef','data-clef-dot':'below'}),
  svgNode('text',{x:234,y:y-4,'text-anchor':'end',class:'blb-anchor-label'},'第 4 线 F3')
 );
 if(!note)return;
 const layer=svgNode('g',{class:'blb-ink'+(stale?' blb-stale':'')});
 for(const line of note.ledgerLines){
  layer.append(svgNode('line',{x1:noteX-12,x2:noteX+12,y1:sy(line),y2:sy(line),'data-ledger-position':line}));
 }
 if(note.alteration!==0){
  layer.append(svgNode('text',{x:noteX-15,y:sy(note.position)+6,'text-anchor':'end',class:'blb-acc-mark','data-accidental':note.alteration},marks[note.alteration]));
 }
 layer.append(svgNode('ellipse',{cx:noteX,cy:sy(note.position),rx:7,ry:4.7,transform:'rotate(-18 '+noteX+' '+sy(note.position)+')','data-note-position':note.position,'data-note-alteration':note.alteration,'data-note-midi':note.midi}));
 svg.append(layer);
}

const rowDescription=p=>staffPosition(p).label;

export function mountBassLedgerBridge(door,host){
 host.innerHTML=[
  '<div class="blb">',
  '<header class="blb-banner"><div class="blb-top"><div><p class="blb-eyebrow">OVERTONE / BASS STAFF PROOF</p><h2>低音加线桥</h2></div><button type="button" id="blb-close">合上加线桥</button></div>',
  '<p>给排练总谱加一份实音校对稿：沿加线找到音头所在的线或间，再保留原音的写名。</p>',
  '<div class="blb-actions" role="group" aria-label="谱页工单"><button type="button" id="blb-mode-guide">01 · 引导</button><button type="button" id="blb-mode-transfer">02 · 迁移</button></div><p id="blb-brief"></p></header>',
  '<div class="blb-sheet-pair">',
  '<figure class="blb-sheet"><figcaption><strong>约定写音</strong><span id="blb-source-caption"></span></figcaption><svg id="blb-source-staff" viewBox="0 0 268 178" role="img" aria-labelledby="blb-source-caption"></svg></figure>',
  '<figure class="blb-sheet"><figcaption><strong>实音校对稿</strong><span id="blb-draft-caption">空白，尚未写入</span></figcaption><svg id="blb-draft-staff" viewBox="0 0 268 178" role="img" aria-labelledby="blb-draft-caption"></svg></figure>',
  '</div><p class="blb-note blb-sheet-guide">两张低音谱表用同一尺度；第 4 线是 F3，底线是 G2。只给单个音写上实际需要的加线，不画时值、调号和小节。</p>',
  '<div class="blb-grid"><section class="blb-panel blb-lift" aria-labelledby="blb-lift-title"><p class="blb-eyebrow">LEDGER LIFT</p><h3 id="blb-lift-title">加线升降桥</h3>',
  '<p id="blb-scene-help" class="blb-note">在放大的四层中点选位置，或者用画面上的上下方向键。中间有白线的是线位，没有白线的是间位。选择只移动游标，不写音符。</p>',
  '<p id="blb-fallback" class="blb-note" hidden>立体图不可用。下方位置按钮仍能完整移动游标；上方两张五线谱仍显示实际音头和加线。</p>',
  '<div class="blb-actions blb-pages" role="group" aria-label="浏览加线高度"><button type="button" id="blb-page-up">查看更高</button><span id="blb-page" class="blb-note"></span><button type="button" id="blb-page-down">查看更低</button></div>',
  '<canvas id="blb-scene" tabindex="0" aria-label="放大的立体音位升降桥" aria-describedby="blb-scene-help"></canvas>',
  '<div id="blb-slots" class="blb-slots" role="group" aria-label="同等音位按钮"></div>',
  '</section><section class="blb-panel blb-work" aria-labelledby="blb-work-title"><p class="blb-eyebrow">PROOF DESK</p><h3 id="blb-work-title">把游标压成实音谱稿</h3>',
  '<p id="blb-cursor" role="status" class="blb-note"></p>',
  '<label for="blb-accidental">单音的升降号<select id="blb-accidental"><option value="">请选择</option><option value="-1">加降号（♭）</option><option value="0">不加升降号</option><option value="1">加升号（♯）</option></select></label>',
  '<div class="blb-actions"><button type="button" id="blb-write" disabled>写入实音稿</button><button type="button" id="blb-check" class="blb-primary" disabled>核对实音稿</button></div>',
  '<p class="blb-note">只在写入后显示你实际写出的音名和音高。改了游标或升降号，要重新写入，旧结果不会留下。</p><section id="blb-result" hidden aria-label="校对结果"></section>',
  '</section></div><p class="blb-note blb-foot">本关抽取上一选练中的两个音位作静默读谱练习。MIDI 数字比较不是实际试听，不验证听辨、器乐实奏、完整乐谱或设备低频响应。</p></div>'
 ].join('');
 const $=name=>host.querySelector('#blb-'+name);
 const canvas=$('scene'), force=matchMedia('(forced-colors: active)');
 let context=null;
 try{context=canvas.getContext('2d');}catch{/* All choices are available as ordinary buttons. */}
 let id='guide',page=initialPage,draft=makeDraft(),ink=null,stale=false,draw=0;
 const ready=()=>door.open&&!document.hidden;
 const trusted=e=>e.isTrusted&&ready();
 const current=()=>stageCase(id);
 const visible=()=>POSITIONS.slice().reverse().slice(page*4,page*4+4);

 function proofClear(){
  const el=$('result');
  el.hidden=true;el.replaceChildren();
  delete el.dataset.passed;delete el.dataset.modality;
 }
 function paint(){
  draw=0;
  if(!context||canvas.hidden||!ready())return [];
  const rect=canvas.getBoundingClientRect();
  if(rect.width<2||rect.height<2)return [];
  return drawLift(canvas,context,rect.width,rect.height,visible(),draft.position,ink&&!stale?ink.position:null);
 }
 function requestDraw(){
  if(!draw&&ready()&&!canvas.hidden)draw=requestAnimationFrame(paint);
 }
 function renderInk(){
  const note=ink?notation(ink.position,ink.alteration):null;
  const caption=note?note.name+' · MIDI '+note.midi+' · '+note.label+(stale?'（上一次写入，当前设置未写入）':''):'空白，尚未写入';
  $('draft-caption').textContent=caption;
  paintStaff($('draft-staff'),note,{stale});
 }
 function controls(){
  const chosen=Number.isInteger(draft.position), configured=chosen&&ALTERATIONS.includes(draft.alteration);
  const caption=(chosen?'游标：'+rowDescription(draft.position)+'。':'先在升降桥选择一个位置。')+
   (ALTERATIONS.includes(draft.alteration)?' 拟写：'+markWords[draft.alteration]+'。':' 还未指定升降号。');
  if($('cursor').textContent!==caption)$('cursor').textContent=caption;
  $('write').disabled=!configured;
  $('check').disabled=!ink||stale;
  canvas.dataset.position=chosen?String(draft.position):'';
  for(const button of $('slots').querySelectorAll('button'))button.setAttribute('aria-pressed',String(Number(button.dataset.blbSlot)===draft.position));
  requestDraw();
 }
 function renderPage(){
  const slots=$('slots'), active=document.activeElement;
  const pageRows=visible();
  // Focus remains on the native paging buttons after a page turns. If changed
  // by the Canvas arrow route, the Canvas remains focused.
  if(slots.contains(active))$('page-down').focus();
  const buttons=pageRows.map(position=>{
   const button=create('button',rowDescription(position));
   button.type='button';
   button.dataset.blbSlot=String(position);
   button.addEventListener('click',e=>{if(trusted(e))choose(position);});
   return button;
  });
  slots.replaceChildren(...buttons);
  // Endpoint controls remain in the keyboard sequence so paging there does
  // not drop focus. Their handlers still guard the unavailable action.
  $('page-up').setAttribute('aria-disabled',String(page===0));
  $('page-down').setAttribute('aria-disabled',String(page===pageCount-1));
  $('page').textContent='第 '+(page+1)+' / '+pageCount+' 段';
  controls();
 }
 function invalidate(){
  proofClear();
  if(ink&&!stale){stale=true;renderInk();}
 }
 function choose(position){
  if(!POSITIONS.includes(position)||draft.position===position)return;
  draft={...draft,position};
  invalidate();
  const nextPage=Math.floor((POSITIONS.length-1-POSITIONS.indexOf(position))/4);
  if(nextPage!==page){page=nextPage;renderPage();}else controls();
 }
 function renderCase(next){
  id=next;page=initialPage;draft=makeDraft();ink=null;stale=false;proofClear();
  const task=current(),written=task.written;
  for(const key of Object.keys(CASES))$('mode-'+key).setAttribute('aria-pressed',String(key===id));
  $('brief').textContent=task.title+'。候补席是「'+task.seatLabel+'」，该席按约定实音比写音低一个八度。请在同样的低音谱号里写下实音，保持原有的音名和升降关系。';
  $('source-caption').textContent=written.name+' · '+written.label;
  $('accidental').value='';
  paintStaff($('source-staff'),written,{source:true});
  renderInk();renderPage();
 }
 function resetClosed(){
  if(draw)cancelAnimationFrame(draw);
  draw=0;
  renderCase('guide');
 }
 function write(){
  if($('write').disabled||!evaluateDraft(id,draft).complete)return;
  ink={...draft};stale=false;proofClear();
  renderInk();controls();
 }
 function check(){
  if($('check').disabled)return;
  const task=current(),g=evaluateDraft(id,ink);
  if(!g.complete)return;
  const r=$('result'),title=create('h3',g.pass?'实音校对稿符合工单':'这张校对稿需要修改'),list=create('ul','');
  const criteria=[
   ['pitch','音高',g.pitchOK,g.note.midi+' 对照目标 MIDI '+task.target.midi],
   ['spelling','音名与升降号',g.spellingOK,g.note.name+' 对照应写 '+task.target.name],
   ['range','本席最低音',g.rangeOK,'本席下限 '+task.floor+'（MIDI）'],
  ];
  for(const [key,label,pass,description] of criteria){
   const item=create('li',label+'：'+(pass?'符合':'需调整')+'。'+description+'。');
   item.dataset.blbCriterion=key;item.dataset.pass=String(pass);list.append(item);
  }
  const boundary=g.pitchOK&&!g.spellingOK
   ?'响在同一高度，不代表写在同一个音位。请沿加线重新核对写名。'
   :'核对的是单个实音的音高、写名与本案设备下限，不是演奏成绩。';
  r.replaceChildren(title,list,create('p',boundary));r.dataset.passed=String(g.pass);r.dataset.modality='notation';
  r.hidden=false;title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});
 }
 function prefs(){
  canvas.hidden=!context||force.matches;
  $('scene-help').hidden=canvas.hidden;$('fallback').hidden=!canvas.hidden;
  if(canvas.hidden){delete canvas.dataset.hitZones;if(draw)cancelAnimationFrame(draw);draw=0;}
  else requestDraw();
 }
 $('accidental').addEventListener('change',e=>{
  const field=$('accidental'),raw=field.value,next=raw===''?null:Number(raw);
  if(!trusted(e)||(next!==null&&!ALTERATIONS.includes(next))){field.value=draft.alteration??'';return;}
  if(next!==draft.alteration){draft={...draft,alteration:next};invalidate();controls();}
 });
 $('write').addEventListener('click',e=>{if(trusted(e))write();});
 $('check').addEventListener('click',e=>{if(trusted(e))check();});
 for(const key of Object.keys(CASES))$('mode-'+key).addEventListener('click',e=>{if(trusted(e)&&id!==key)renderCase(key);});
 $('page-up').addEventListener('click',e=>{if(trusted(e)&&page>0){page--;renderPage();}});
 $('page-down').addEventListener('click',e=>{if(trusted(e)&&page<pageCount-1){page++;renderPage();}});
 $('close').addEventListener('click',e=>{
  if(!trusted(e))return;
  door.open=false;resetClosed();door.querySelector('summary').focus({preventScroll:true});
 });
 door.addEventListener('toggle',()=>{if(door.open)prefs();else resetClosed();});
 canvas.addEventListener('click',e=>{
  if(!trusted(e)||canvas.hidden)return;
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  if(draw)cancelAnimationFrame(draw);
  const hit=paint().find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
  if(hit)choose(hit.position);
 });
 canvas.addEventListener('keydown',e=>{
  if(!trusted(e)||canvas.hidden||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const delta=e.key==='ArrowUp'?1:-1;
  const target=draft.position===null?(delta>0?visible().at(-1):visible()[0]):draft.position+delta;
  choose(target);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(draw)cancelAnimationFrame(draw);draw=0;}else requestDraw();});
 window.addEventListener('pageshow',requestDraw);
 force.addEventListener('change',prefs);
 if(context&&typeof ResizeObserver==='function')new ResizeObserver(requestDraw).observe(canvas.parentElement);
 else window.addEventListener('resize',requestDraw);
 renderCase('guide');prefs();
 return resetClosed;
}

function drawLift(canvas,g,width,height,positions,cursor,written){
 const w=Math.round(width),h=Math.round(height);
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),2,1400/w);
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 g.setTransform(bw/w,0,0,bh/h,0,0);
 const polygon=(points,fill)=>{
  g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);
  g.closePath();g.fillStyle=fill;g.fill();
 };
 const line=(x,y,x2,y2,color)=>{
  g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=color;g.stroke();
 };
 const tone=g.createLinearGradient(0,0,0,h);
 tone.addColorStop(0,'#101d2c');tone.addColorStop(.62,'#243b48');tone.addColorStop(1,'#13252b');
 g.fillStyle=tone;g.fillRect(0,0,w,h);
 const vanish=w*.56,edge=w*.19;
 polygon([[vanish-edge,5],[vanish+edge,5],[w,h],[0,h]],'#243d48');
 for(let i=-4;i<=4;i++)line(vanish+i*(edge/4),6,vanish+i*(w*.18),h,'#324a56');
 const x=13,pad=12,y0=13,step=(h-2*y0)/4;
 const zw=Math.max(44,w-x-pad),zh=Math.max(44,step-6);
 const zones=[];
 for(const [i,p] of positions.entries()){
  const y=Math.round(y0+i*step),m=y+zh/2,right=x+zw;
  const live=p===cursor,printed=p===written;
  const underlying=staffPosition(p);
  const face=live?'#315d66':printed?'#3b4c58':'#233747';
  const glow=live?'#a8f1da':printed?'#ffe0a6':'#819da9';
  polygon([[x,y],[right-6,y],[right,y+5],[right-6,y+zh],[x,y+zh]],face);
  polygon([[x,y],[right-6,y],[right,y+5],[x+5,y+5]],live?'#75a591':'#42616c');
  if(underlying.onLine)line(x+13,m,right-10,m,live?'#cfefe6':'#a7b5b9');
  g.strokeStyle=glow;g.strokeRect(x+.5,y+.5,zw-7,zh-1);
  if(live||printed){
   g.beginPath();g.ellipse(x+16,m,6,3.5,-Math.PI/9,0,Math.PI*2);
   g.fillStyle=glow;if(live)g.fill();else{g.strokeStyle=glow;g.stroke();}
  }
  g.textAlign='left';g.textBaseline='middle';
  const label=rowDescription(p);
  g.font='650 13px system-ui, sans-serif';
  const labelWidth=Math.min(g.measureText(label).width+10,zw-38);
  g.fillStyle=face;g.fillRect(x+26,m-9,labelWidth,18);
  g.fillStyle=live?'#d9ffef':'#f3ead7';
  g.fillText(label,x+31,m,labelWidth-8);
  zones.push({id:String(p),position:p,x,y,w:zw,h:zh});
 }
 canvas.dataset.hitZones=JSON.stringify(zones);
 return zones;
}
