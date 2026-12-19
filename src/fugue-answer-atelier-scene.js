import {draftScore} from './fugue-answer-atelier-model.js';
// Render only the current sounding schedule. A held tonic is one playable
// event and one visual attack. Its bar line is not an additional oscillator.
const NS='http://www.w3.org/2000/svg';
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const VOICE={a:'A 源与对题',b:'B 答题与承接',c:'C 回主'};
const MATERIAL={subject:'原主题',answer:'答题',counter:'原对题',carry:'承接对题',return:'回主主题'};
const LABEL={slot:'音位',pitch:'音高',launch:'进入',register:'移位',witness:'见证', 'answer-kind':'类型'};
const TYPES={real:'实答',tonal:'调性答'};
const MODES={answer:['slot','pitch','launch'],counter:['slot','pitch'],transfer:['launch','register'],witness:['witness','answer-kind']};
const P=(x,y)=>({x,y}),INT=Number.isInteger,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const name=m=>INT(m)?NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1):'空白';
const showShift=v=>v==null?'清空':(v>0?'+':'')+v+' 半音';
const showTick=v=>v==null?'清空':'格 '+v;
const key=c=>c&&[c.kind,c.area??c.slot??c.midi??c.launch??c.register??c.witness??c.answerKind??c.page??'-'].join(':');
const vMode=v=>Object.hasOwn(MODES,v?.tool)?v.tool:'answer';
const pickLaunch=s=>s?.launch??s?.at??null,pickRegister=s=>s?.register??s?.shift??null;
const okSize=(w,h)=>w>=247&&h>=520;
const field=c=>c?.kind==='answer-kind'?'answerKind':c?.kind;
function keyArea(tool,k){
 if(tool==='answer')return ({1:'slot',2:'pitch',3:'launch'})[k];
 if(tool==='counter')return ({1:'slot',2:'pitch',3:'slot'})[k];
 if(tool==='transfer')return ({1:'launch',2:'register',3:'launch'})[k];
 return ({1:'witness',2:'witness',3:'answer-kind'})[k];
}
function actual(meta,draft){return draftScore(meta.id,draft);}
const minMidi=46,maxMidi=88;
export function projectFugueAnswer(w,h,v,{page=0,area}={}){
 const {meta,draft,selection:s={}}=v??{},mode=vMode(v);
 if(!meta||!okSize(w,h))return {w,h,area:'slot',mode,controls:[],items:[],events:[],lanes:[],pages:0,page:0};
 const possible=MODES[mode];area=possible.includes(area)?area:possible[0];
 const left=34,right=w-22,T=meta.tickCount;
 const x=t=>left+t/T*(right-left);
 const y0=152,laneH=(h-321)/3;
 const lanes=['a','b','c'].map((id,i)=>{
  const top=y0+i*laneH,marginTop=19,bottom=top+laneH-16;
  return {id,top,bottom,graphTop:top+marginTop,graphBottom:bottom-7,
    y:m=>bottom-7-(m-minMidi)/(maxMidi-minMidi)*(bottom-7-(top+marginTop))};
 });
 const events=actual(meta,draft).map(e=>{
  const lane=lanes.find(l=>l.id===e.line),joint=e.id===meta.support.tieFrom?meta.support.at:null;
  return {...e,attack:true,joint,x:x(e.at),x2:x(e.endTick),y:lane.y(e.midi),jointX:joint==null?null:x(joint)};
 });
 const moves=events.filter(n=>n.role==='carry').flatMap(n=>{
  const from=events.find(e=>e.role==='counter'&&e.sourceId===n.sourceId);
  return from?[{sourceId:n.sourceId,from,to:n}]:[];
 });
 let items=[];
 if(area==='slot')items=(mode==='answer'?meta.answerSlots:meta.counterSlots).map((o,i)=>({
  kind:'slot',slot:i,label:'音 '+(i+1),selected:s.slot===i}));
 if(area==='pitch')items=[null,...(mode==='answer'?meta.answerPitches:meta.counterPitches)].map(midi=>({
  kind:'pitch',midi,label:midi==null?'清空':name(midi),selected:(s.midi??null)===midi}));
 if(area==='launch')items=[null,...(mode==='transfer'?meta.carryEntries:meta.answerEntries)].map(launch=>({
  kind:'launch',launch,label:showTick(launch),selected:pickLaunch(s)===launch}));
 if(area==='register')items=[null,...meta.carryShifts].map(register=>({
  kind:'register',register,label:showShift(register),selected:pickRegister(s)===register}));
 if(area==='witness')items=[null,'none',...meta.answerSlots.map((o,i)=>i)].map(witness=>({
  kind:'witness',witness,label:witness==null?'清空':witness==='none'?'不改':'音 '+(witness+1),selected:(s.witness??null)===witness}));
 if(area==='answer-kind')items=[null,'real','tonal'].map(answerKind=>({
  kind:'answer-kind',answerKind,label:answerKind==null?'清空':TYPES[answerKind],selected:(s.answerKind??null)===answerKind}));
 const size=4,pages=Math.max(1,Math.ceil(items.length/size)),p=clamp(INT(page)?page:0,0,pages-1),controls=[];
 function hit(c,x,y,w=46,h=46){controls.push({...c,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});}
 const space=Math.min(163,(w-26)/possible.length),width=Math.max(46,space-7);
 for(const [i,a] of possible.entries())hit({kind:'area',area:a,label:LABEL[a],selected:area===a},w/2+(i-(possible.length-1)/2)*space,50,width);
 const row=items.slice(p*size,(p+1)*size),gap=Math.min(93,(w-25)/4),choiceW=Math.max(46,Math.min(gap-5,area==='register'?83:68));
 for(const [i,c] of row.entries())hit(c,w/2+(i-(row.length-1)/2)*gap,h-112,choiceW);
 const pw=Math.min(106,w*.242);
 if(p>0)hit({kind:'page',page:p-1,direction:-1,label:'上一页'},w*.21,h-47,pw);
 if(p+1<pages)hit({kind:'page',page:p+1,direction:1,label:'下一页'},w*.79,h-47,pw);
 return {w,h,mode,tool:mode,area,page:p,pages,controls,items,events,moves,lanes,left,right,x};
}
const make=(doc,t,a={},s=null)=>{
 const e=doc.createElementNS(NS,t);for(const [k,v] of Object.entries(a))e.setAttribute(k,String(v));if(s!=null)e.textContent=s;return e;
};
export function printedFugueAnswer(meta,draft){
 const description=[];
 if(!meta)return {svg:null,description};
 const events=actual(meta,draft);
 description.push(meta.key+' · '+meta.meter+'/4。原谱格从 0 开始，一格 '+meta.eighthMs+'毫秒。');
 for(const e of events){
  const joint=e.id===meta.support.tieFrom?'；跨格 '+meta.support.at+' 继续，那里没有重新起音':'';
  const src=e.role==='carry'?'；承接 A 的 '+e.sourceId.toUpperCase():'';
  description.push(e.line.toUpperCase()+' · '+MATERIAL[e.role]+' '+e.id.toUpperCase()+' · '+e.note+' · 原谱格 '+e.at+'–'+e.endTick+joint+src+'。');
 }
 if(draft?.answerKind||draft?.witness!=null)
  description.push('自写分类：'+(TYPES[draft.answerKind]??'未声明')+'；见证：'+(draft.witness==='none'?'没有变化音符':draft.witness==null?'未写':'B 第 '+(draft.witness+1)+' 音')+'。');
 if(typeof document==='undefined')return {svg:null,description};
 const W=365,H=270,paper=make(document,'svg',{viewBox:'0 0 '+W+' '+H,xmlns:NS,'aria-hidden':'true'});
 const add=(t,a,s)=>paper.append(make(document,t,a,s));
 const pal={a:'#4b624f',b:'#84513d',c:'#5b4776'};
 const label=(s,x,y,c,z=11,align='middle')=>add('text',{x,y,'text-anchor':align,fill:c,'font-family':'system-ui,sans-serif','font-size':z,'font-weight':650},s);
 const px=t=>33+311*t/meta.tickCount;
 add('rect',{x:7,y:7,width:350,height:256,rx:12,fill:'#f2e4d1',stroke:'#655972'});
 label('原谱时格 / 实际音高',182,25,'#322a44',12);
 for(const [i,t] of [0,meta.frameTicks,meta.frameTicks*2,meta.tickCount].entries()){
  add('line',{x1:px(t),x2:px(t),y1:34,y2:250,stroke:i===1?'#927a62':'#968a9f','stroke-width':i===1?1.3:.65,'stroke-dasharray':i===1?'3 2':'2 4'});
  label(String(t),px(t),44,'#453851',9);
 }
 for(const [i,line] of ['a','b','c'].entries()){
  const sy=57+i*65;
  add('rect',{x:13,y:sy,width:338,height:56,rx:7,fill:'#e7d7ca',stroke:'#998b9e'});
  label(line.toUpperCase(),23,sy+30,pal[line],12);
  for(const e of events.filter(n=>n.line===line)){
   const y=sy+49-(e.midi-minMidi)/(maxMidi-minMidi)*44;
   const g=make(document,'g',{'data-event':e.id,'data-source-id':e.sourceId,'data-role':e.role,'data-line':e.line,
     'data-at':e.at,'data-end':e.endTick,'data-midi':e.midi,'data-attack':'one'});
   paper.append(g);
   g.append(make(document,'path',{d:'M '+px(e.at)+' '+y+' H '+px(e.endTick),stroke:pal[line],'stroke-width':2.25,'stroke-linecap':'round'}));
   g.append(make(document,'ellipse',{cx:px(e.at),cy:y,rx:2.8,ry:2.2,fill:pal[line]}));
   if(e.id===meta.support.tieFrom){
    g.append(make(document,'path',{d:'M '+px(meta.support.at)+' '+(y-3)+' V '+(y+3),
      'data-continuity-tick':meta.support.at,fill:'none',stroke:'#755027','stroke-width':.94}));
   }
  }
 }
 label('音头 = 起音　·　横线 = 保持　·　虚线 = 原谱分界',182,250,'#402e49',9);
 return {svg:paper,description};
}

const shade={ink:'#1a1830',word:'#fff1d3',muted:'#e3cde2',trim:'#90839f',brass:'#f9d2a2'};
const rails={a:'#a8dac1',b:'#f5c28f',c:'#d4baf1'};
function line(ctx,arr,stroke,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const q of arr.slice(1))ctx.lineTo(q.x,q.y);
 ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();
}
function poly(ctx,arr,fill,stroke=null,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const q of arr.slice(1))ctx.lineTo(q.x,q.y);ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,fill,stroke=null,sw=1){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}
}
function oval(ctx,x,y,rx,ry,fill,stroke=null,w=1){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function text(ctx,s,x,y,color=shade.word,z=12,weight=640,align='center',max=null){
 ctx.font=weight+' '+z+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
 if(max==null)ctx.fillText(s,x,y);else ctx.fillText(s,x,y,max);
}
function background(ctx,g){
 const {w,h}=g,k=ctx.createLinearGradient(0,0,0,h);
 k.addColorStop(0,'#463851');k.addColorStop(.52,'#2c293f');k.addColorStop(1,'#221f34');
 ctx.fillStyle=k;ctx.fillRect(0,0,w,h);
 const l=ctx.createRadialGradient(w*.32,h*.02,6,w*.33,h*.12,w*.68);
 l.addColorStop(0,'#deb69055');l.addColorStop(1,'#bf9bc000');ctx.fillStyle=l;ctx.fillRect(0,0,w,h);
 const rowStart=g.lanes[0].top-10,rowEnd=g.lanes.at(-1).bottom+12;
 for(const x of [12,w-12]){
  line(ctx,[P(x,rowStart-4),P(x,rowEnd)],'#dabbac82',2.2);
  line(ctx,[P(x+(x<20?3:-3),rowStart),P(x+(x<20?3:-3),rowEnd-4)],'#976f7a92');
 }
 poly(ctx,[P(8,rowStart-7),P(w-8,rowStart-7),P(w-5,rowStart),P(5,rowStart)],'#795e77','#cca38b93');
 poly(ctx,[P(8,rowEnd-8),P(w-8,rowEnd-8),P(w-4,rowEnd+2),P(4,rowEnd+2)],'#524668','#c1a6b382');
 box(ctx,8,h-150,w-16,142,12,'#211c34ae','#97809a8c');
}
function drawClock(ctx,g,meta){
 const {w,left,right,x,lanes}=g,bar=meta.frameTicks,last=lanes.at(-1).bottom+1;
 text(ctx,'三次进入 · 一条原谱时钟',w/2,91,shade.brass,11.5,730);
 line(ctx,[P(left,118),P(right,118)],'#e2ced2a0');
 for(let i=0;i<=meta.tickCount;i++){
  const t=x(i),on=i%bar===0;
  line(ctx,[P(t,118-(on?6:3)),P(t,118+(on?7:3))],on?'#f3d3a7':'#baadc786',on?1.3:1);
  if(on)text(ctx,String(i),t,132,shade.muted,9.3,620);
 }
 for(const [j,l] of lanes.entries()){
  const c=rails[l.id],at=l.top;
  poly(ctx,[P(left-5,at+4),P(right+5,at+4),P(right+7,at+17),P(left-8,at+17)],'#6d5973',c+'bf');
  poly(ctx,[P(left-8,at+17),P(right+7,at+17),P(right+7,l.bottom),P(left-8,l.bottom)],'#362d49',c+'73');
  const yMid=(l.graphTop+l.graphBottom)/2;
  text(ctx,l.id.toUpperCase(),18,yMid,c,12,730);
  for(const midi of [48,60,72,84]){
   const y=l.y(midi);line(ctx,[P(left-3,y),P(right+3,y)],midi===60?'#c1a7bb61':'#ac93b033',.85);
  }
  for(let k=0;k<=meta.tickCount;k+=2){
   const d=x(k);line(ctx,[P(d,at+17),P(d,l.bottom)],k%bar===0?'#dac5d37b':'#ab94b22e',.7);
  }
  if(w>=410)text(ctx,VOICE[l.id],left+3,at+10,c,9,650,'left');
 }
 // Score bar-lines stay fixed; they are not the editable answer/carry entrance.
 ctx.setLineDash([3,4]);
 for(const i of [bar,2*bar])line(ctx,[P(x(i),143),P(x(i),last)],'#e8cda993',1);
 ctx.setLineDash([]);
}
function drawMaterial(ctx,g,v){
 const tool=g.mode,s=v.selection??{},events=g.events;
 if(tool==='transfer'){
  ctx.setLineDash([2,3]);
  for(const {from:a,to:b} of g.moves)
   line(ctx,[P(a.x,a.y+5),P(a.x+8,(a.y+b.y)*.52),P(b.x-7,(a.y+b.y)*.52),P(b.x,b.y-5)],'#f5d4a293',1.2);
  ctx.setLineDash([]);
 }
 const laneSel=tool==='answer'?'answer':tool==='counter'?'counter':null;
 for(const e of events){
  const c=rails[e.line],active=e.role===laneSel&&e.id.endsWith(String(s.slot??0)),y=e.y;
  // The depth strip gives each role an independently visible strand.
  line(ctx,[P(e.x+2,y+3),P(e.x2+2,y+3)],'#180f2fb3',active?5:3.3);
  line(ctx,[P(e.x,y),P(e.x2,y)],c,active?3.4:2.2);
  oval(ctx,e.x,y,active?3.7:2.8,active?3.4:2.5,c,'#fff2debd',active?1.05:.65);
  // A bar joint through a held note has no head, gap or new stroke.
  if(e.jointX!=null){
   line(ctx,[P(e.jointX,y-3),P(e.jointX,y+3)],shade.brass,.75);
   if(g.w>=375)text(ctx,'保持',e.jointX,y-8,shade.brass,8.4,680);
  }
  const bytes=e.x2-e.x;
  if(bytes>=25||active)text(ctx,e.note,e.x+Math.min(11,bytes/2),y-7,c,8.9,680,'center');
  if(active)oval(ctx,e.x,y,5.5,4.55,null,'#fff4cd',1.2);
 }
 if(tool==='transfer'&&g.moves.length===0){
  const l=g.lanes[1];text(ctx,'承接只使用 A 已写的音型',g.w/2,l.top+9,shade.brass,10,620,'center',g.w-70);
 }
}
function drawKeys(ctx,g,focus){
 const {w,h,mode,area,page,pages}=g;
 const msg={answer:'答题的时点与音高分别选择',counter:'写 A 对题自己的实际音高',transfer:'同一对题，在 B 的新时点与音区',witness:'先选类型，再单独标记是否调整'};
 for(const c of g.controls){
  const on=key(c)===focus,mark=c.selected;
  const f=mark?'#f6cba4':c.kind==='page'?'#4b3e60':'#584668';
  box(ctx,c.left+1,c.top+1,c.w-2,c.h-2,8,f,on?'#fff0cb':mark?'#ffe2be':'#ab8dae',on?2.6:1);
  if(mark)line(ctx,[P(c.left+10,c.bottom-6),P(c.right-10,c.bottom-6)],'#5d3a47a3',1.2);
  text(ctx,c.label,c.x,c.y,mark?'#271c31':shade.word,c.label.length>4?10.6:12.1,705,'center',c.w-4);
 }
 text(ctx,msg[mode],w/2,h-143,shade.muted,10.65,650,'center',w-26);
 text(ctx,pages>1?(page+1)+' / '+pages:LABEL[area]+' · 预选',w/2,h-47,shade.muted,10.2,660);
 text(ctx,'上方「写入」才改草稿',w/2,h-13,shade.muted,9.6,590);
}
function paint(ctx,w,h,v,ui,focus){
 const g=projectFugueAnswer(w,h,v,ui);if(!g.lanes.length)return;
 background(ctx,g);drawClock(ctx,g,v.meta);drawMaterial(ctx,g,v);drawKeys(ctx,g,focus);
}
function pick(c){const k=field(c);return {kind:c.kind,[k]:c[k]};}
function viewText(c,v){
 const s=v.selection??{},mode=vMode(v);
 if(c.kind==='slot')return (mode==='counter'?'A 对题':'B 答题')+' · 第 '+(c.slot+1)+' 音（回车只选择）';
 if(c.kind==='pitch')return '第 '+((s.slot??0)+1)+' 音 · '+name(c.midi)+'（回车只选择）';
 if(c.kind==='launch')return (mode==='transfer'?'B 承接':'B 答题')+' · '+showTick(c.launch)+'（回车只选择）';
 if(c.kind==='register')return 'B 承接 · '+showShift(c.register)+'（回车只选择）';
 if(c.kind==='answer-kind')return '答题类型 · '+(TYPES[c.answerKind]??'清空')+'（回车只选择）';
 if(c.kind==='witness')return '证据 · '+(c.witness==='none'?'没有变化音符':c.witness==null?'未选':'B 第 '+(c.witness+1)+' 音')+'（回车只选择）';
 return c.label;
}
export function mountFugueAnswer(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view=null,ui={area:'slot',page:0},focus=null,down=null,signature='',suspended=false,dead=false;
 function size(){return {width:canvas.clientWidth,height:canvas.clientHeight,rect:canvas.getBoundingClientRect()};}
 function visible({width,height,rect}){
  return !!view?.meta&&!dead&&!suspended&&!doc.hidden&&!canvas.hidden&&okSize(width,height)&&rect.bottom>0&&rect.top<win.innerHeight&&rect.left<win.innerWidth&&rect.right>0;
 }
 function draw(){
  const q=size();if(!visible(q))return;
  const {width:w,height:h}=q,dpr=Math.min(2,win.devicePixelRatio||1);
  const sig=JSON.stringify([w,h,dpr,view.meta.id,view.tool,view.selection,view.draft,ui,key(focus)]);
  if(sig===signature)return;signature=sig;
  const pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
  ctx.setTransform(pw/w,0,0,ph/h,0,0);paint(ctx,w,h,view,ui,key(focus));
 }
 function get(){const s=size();return visible(s)?projectFugueAnswer(s.width,s.height,view,ui):null;}
 function hit(e){
  const s=size();if(!visible(s))return null;
  const x=e.clientX-s.rect.left-canvas.clientLeft,y=e.clientY-s.rect.top-canvas.clientTop;
  return projectFugueAnswer(s.width,s.height,view,ui).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 }
 function preview(c){
  if(key(c)===key(focus))return;
  focus=c;onPreview?.(c?{...pick(c),text:viewText(c,view)}:{kind:'clear',text:''});draw();
 }
 function align(){
  const q=get();if(!q)return;
  const i=q.items.findIndex(x=>x.selected);ui={...ui,page:i<0?0:Math.floor(i/4)};
 }
 function area(a){
  ui={area:a,page:0};align();preview(null);
  const q=get();if(q)preview(q.items.find(x=>x.selected)??q.items[q.page*4]??null);draw();
 }
 function page(p,reverse=false){
  const q=get();if(!q)return;
  p=clamp(p,0,q.pages-1);if(p===q.page)return;
  ui={...ui,page:p};const all=get().items;
  preview(all[Math.min(all.length-1,p*4+(reverse?3:0))]??null);draw();
 }
 function choose(c){
  if(c.kind==='page'){page(c.page,c.direction<0);return;}
  if(c.kind==='area'){area(c.area);return;}
  preview(null);onPick?.(pick(c));draw();
 }
 const cancel=()=>{down=null;};
 const pointerdown=e=>{
  if(!e.isTrusted||e.button!==0||!e.isPrimary)return;
  const c=hit(e);down=c?{id:e.pointerId,key:key(c),x:e.clientX,y:e.clientY}:null;
 };
 const pointermove=e=>{
  if(!e.isTrusted)return;
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)cancel();
  if(e.pointerType==='mouse'&&!down)preview(hit(e));
 };
 const pointerup=e=>{
  if(!e.isTrusted)return;
  const c=hit(e),p=down;cancel();
  if(c&&p?.id===e.pointerId&&p.key===key(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(c);
 };
 const blur=()=>{cancel();preview(null);};
 const keydown=e=>{
  if(!e.isTrusted||e.ctrlKey||e.altKey||e.metaKey||!visible(size()))return;
  const k=e.key,g=get();
  if(['1','2','3'].includes(k)){e.preventDefault();area(keyArea(g.mode,k));return;}
  if(k==='PageUp'||k==='PageDown'){e.preventDefault();page(g.page+(k==='PageDown'?1:-1),k==='PageUp');return;}
  if(k==='ArrowRight'||k==='ArrowLeft'){
   e.preventDefault();
   const items=g.items;if(!items.length)return;
   let i=items.findIndex(c=>key(c)===key(focus));if(i<0)i=g.page*4;
   i=clamp(i+(k==='ArrowRight'?1:-1),0,items.length-1);
   ui={...ui,page:Math.floor(i/4)};preview(items[i]);return;
  }
  if((k==='Enter'||k===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 };
 const events={pointerdown,pointermove,pointerup,pointercancel:cancel,pointerleave:blur,keydown,blur};
 for(const [k,fn] of Object.entries(events))canvas.addEventListener(k,fn);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 if(io)io.observe(canvas);else win.addEventListener('scroll',draw,{passive:true});
 return {available:true,render(next){
  const prev=view;view=next;
  if(prev?.meta?.id!==next?.meta?.id||vMode(prev)!==vMode(next)){
   ui={area:MODES[vMode(next)][0],page:0};preview(null);cancel();align();
  }else if(JSON.stringify(prev?.selection)!==JSON.stringify(next?.selection)){cancel();align();}
  draw();
 },suspend(){suspended=true;blur();},resume(){suspended=false;draw();},dispose(){
  dead=true;cancel();ro?.disconnect();io?.disconnect();
  for(const [k,f] of Object.entries(events))canvas.removeEventListener(k,f);
  if(!ro)win.removeEventListener('resize',draw);if(!io)win.removeEventListener('scroll',draw);
 }};
}
