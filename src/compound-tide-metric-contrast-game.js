import {createTideMetricContrastSession} from './compound-tide-metric-contrast-session.js';
import {createTideMetricContrastTransport} from './compound-tide-metric-contrast-audio.js';
import {projectTideMetricContrast,hitTideMetricContrast,drawTideMetricContrast} from './compound-tide-metric-contrast-scene.js';

const takes=['a','b'];
const why={exact:'落点吻合',unmarked:'没有标记',subdivisions:'把所有细分当成大拍',count:'数量不符',placement:'数量吻合，位置不同'};
const order=()=>Math.random()<.5?0:1;
const upper=key=>key.toUpperCase();
export function mountTideMetricContrast(root,{leave,isMuted,setMuted}){
 const ids=['back','controls','play','stop','new','quiet','status','grids','commit','clear','compare','own','feedback','canvas','stage-caption','fallback'];
 const ui=Object.fromEntries(ids.map(k=>[k,root.querySelector('#ctb-'+k)]));
 if(Object.values(ui).some(n=>!n))throw Error('Tide contrast controls unavailable');
 const forced=matchMedia('(forced-colors: active)');const session=createTideMetricContrastSession('guide',order());
 let visible=false, take='a', focus=0, attempt=null,ctx;
 try{ctx=ui.canvas.getContext('2d');}catch{/* The same public grid is available. */}
 const transport=createTideMetricContrastTransport({interrupted:()=>stop('声音中断，未登记为完整试听。')});
 const say=text=>{if(ui.status.textContent!==text)ui.status.textContent=text;};
 const quietNotice='本厅已静音。可以标记，但不产生试听回执。';
 const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
 let gridButtons=[];
 for(let row=0;row<2;row++){
  const el=node('div',''),bank=node('div',''),legend=node('span','第 '+(row+1)+' 小节');
  const rowId='ctb-row-'+row;legend.id=rowId;el.className='ctb-row';bank.className='ctb-bank';
  bank.setAttribute('role','group');bank.setAttribute('aria-labelledby',rowId);
  for(let col=0;col<6;col++){
   const i=row*6+col,b=node('button',String(col+1));b.type='button';b.dataset.ctbCell=String(i);
   b.setAttribute('aria-label','第 '+(row+1)+' 小节第 '+(col+1)+' 格');
   b.addEventListener('click',()=>mark(i));bank.append(b);gridButtons.push(b);
  }
  el.append(legend,bank);ui.grids.append(el);
 }
 function paint(){
  if(!visible)return;
  const c=ui.canvas,owned=document.activeElement===c,avail=!!ctx&&!forced.matches&&c.parentElement.clientWidth>=282;
  c.hidden=!avail;c.tabIndex=avail?0:-1;ui['stage-caption'].hidden=!avail;ui.fallback.hidden=avail;
  if(!avail){if(owned&&!document.hidden)gridButtons[focus].focus({preventScroll:true});return;}
  const rect=c.getBoundingClientRect(),p=projectTideMetricContrast(rect.width,rect.height);
  if(!p?.available){
   c.hidden=true;c.tabIndex=-1;ui['stage-caption'].hidden=true;ui.fallback.hidden=false;
   if(owned&&!document.hidden)gridButtons[focus].focus({preventScroll:true});
   return;
  }
  const d=Math.min(devicePixelRatio||1,2),w=Math.round(p.w*d),h=Math.round(p.h*d),state=session.view();
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  ctx.setTransform(d,0,0,d,0,0);
  const lower=key=>state.revealed?.takes[key].bars.flatMap((b,i)=>b.target.map(t=>t+6*i));
  drawTideMetricContrast(ctx,p,{take,marks:state.draft[take].marks,
   focusIndex:owned?focus:null,reveal:state.revealed?{a:lower('a'),b:lower('b')}:null});
 }
 function render(){
  const s=session.view(),row=s.draft[take];
  for(const b of root.querySelectorAll('[data-ctb-take]'))b.setAttribute('aria-pressed',String(b.dataset.ctbTake===take));
  for(const [i,b] of gridButtons.entries())b.setAttribute('aria-pressed',String(row.marks.includes(i)));
  ui.commit.disabled=!s.audibleReceipts.includes(take)||row.committed||s.busy;
  ui.compare.disabled=!s.ready;ui.stop.disabled=!attempt;
  ui.own.textContent=takes.map(key=>'片段 '+upper(key)+' · '+(s.audibleReceipts.includes(key)?'已完整播放':'尚无完整试听')+
   ' · '+(s.draft[key].committed?'已提交标记':'尚未提交')).join('；')+'。';
  if(!s.revealed){ui.feedback.hidden=true;ui.feedback.replaceChildren();}
  paint();
 }
 function stop(message=''){
  attempt=null;session.cancel();transport.stop();
  if(message)say(message);render();
 }
 async function play(){
  stop();
  if(isMuted()){say(quietNotice);return;}
  const ticket=session.start(take);
  if(!ticket)return;
  attempt=ticket;say('准备播放当前匿名片段。');render();
  const owns=()=>attempt===ticket&&visible&&!document.hidden&&!isMuted();
  const complete=witness=>{
   if(attempt!==ticket)return;
   if(!owns()){stop('播放已取消，本次不计。');return;}
   attempt=null;
   const ok=session.finish(ticket,witness);
   say(ok?'当前片段已完整播放，可提交自己听到的标记。':'没有取得新的完整试听。');render();
  };
  try{
   const handle=await transport.start(ticket.plan,owns,complete);
   if(attempt!==ticket)return;
   if(!handle||!owns()){stop('未启动声音，本次不计。');return;}
   say('正在播放。潮闸只显示你放下的标记。');render();
  }catch{if(attempt===ticket)stop('无法播放声音；可继续标记，但本次不计为试听。');}
 }
 function mark(i){
  if(!session.action('toggle',take,i))return;
  focus=i;render();
 }
 for(const b of root.querySelectorAll('[data-ctb-take]'))b.onclick=()=>{
  const selected=b.dataset.ctbTake;if(!takes.includes(selected)||selected===take)return;
  stop();take=selected;focus=0;say('已切换匿名片段。声音不会自动开始。');render();
 };
 ui.play.onclick=()=>void play();
 ui.stop.onclick=()=>stop('已停止，未听完整不计。');
 ui.quiet.onchange=()=>setMuted(ui.quiet.checked);
 ui.new.onclick=()=>{
  stop();const id=session.view().study.id==='guide'?'transfer':'guide';
  session.reset(id,order());take='a';focus=0;
  say('换了一对匿名片段，旧标记不带入。');render();
 };
 ui.clear.onclick=()=>{if(session.action('clear',take)){say('清空了当前片段的标记。');render();}};
 ui.commit.onclick=()=>{
  if(!session.action('commit',take))return;
  say('已提交。两段都投稿后再一起揭晓。');render();
 };
 ui.compare.onclick=()=>{
  const r=session.compare();if(!r)return;
  const list=node('ul','');
  for(const key of takes){
   const q=r.takes[key];
   list.append(node('li','片段 '+upper(key)+'：'+q.meter+'。'+q.bars.map((b,i)=>
    '第 '+(i+1)+' 小节实际拍头在 '+b.target.map(n=>n+1).join('、')+'；'+why[b.code]).join('。')+'。'));
  }
  ui.feedback.replaceChildren(node('h3',r.passed?'两种听法都标对了':'再对照两个低层的实际拍头'),list);
  if(r.passed&&visible){
   const next=node('div',''), link=node('a','继续：去重音跨线桥');
   next.className='ctb-route-next';link.id='ctb-next-hemiola';link.href='./hemiola-bridge.html#rhythm-route';
   next.append(node('p','同样六格，你已听过不同的重音组合。下一站重新安排重音，让拍组跨过谱面上固定的 3/4 小节线。'),link);
   ui.feedback.append(next);
  }
  ui.feedback.hidden=false;render();ui.feedback.focus();
 };
 ui.canvas.addEventListener('click',event=>{
  if(!event.isTrusted||event.button!==0||ui.canvas.hidden)return;
  const r=ui.canvas.getBoundingClientRect(),p=projectTideMetricContrast(r.width,r.height);
  const h=hitTideMetricContrast(p,event.clientX-r.left,event.clientY-r.top);
  if(h?.kind==='cell')mark(h.value);
 });
 ui.canvas.addEventListener('keydown',event=>{
  if(event.repeat||event.altKey||event.ctrlKey||event.metaKey)return;
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-6,ArrowDown:6}[event.key];
  if(delta){event.preventDefault();focus=Math.max(0,Math.min(11,focus+delta));paint();}
  else if(event.key===' '||event.key==='Enter'){event.preventDefault();mark(focus);}
 });
 ui.canvas.addEventListener('focus',paint);ui.canvas.addEventListener('blur',paint);
 ui.back.onclick=()=>leave();
 document.addEventListener('visibilitychange',()=>{if(visible&&document.hidden)stop('离开页面，未完整试听不计。');});
 forced.addEventListener?.('change',paint);
 if(globalThis.ResizeObserver)new ResizeObserver(paint).observe(ui.canvas.parentElement);
 else window.addEventListener('resize',paint);
 return Object.freeze({
  syncMute(){
   ui.quiet.checked=isMuted();
   stop(ui.quiet.checked?quietNotice:'本厅已取消静音；需要时请主动播放。');
  },
  show(){
   visible=true;root.hidden=false;ui.quiet.checked=isMuted();
   if(ui.quiet.checked)say(quietNotice);
   render();ui.controls.focus();
  },
  hide(){visible=false;stop();ui.feedback.querySelector('.ctb-route-next')?.remove();root.hidden=true;},
  resetVisit(){
   visible=false;stop();session.reset('guide',order());take='a';focus=0;root.hidden=true;
   ui.quiet.checked=isMuted();say(ui.quiet.checked?quietNotice:'先完整听一次片段，再写入拍头。');render();
  },
 });
}
