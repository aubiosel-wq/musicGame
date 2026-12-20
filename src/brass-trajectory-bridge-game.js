import {
  getStudy,emptyDraft,update,grade,auditionPlan,mechanismPlan,
} from './brass-trajectory-bridge-model.js';
import {createBrassTrajectoryTransport} from './brass-trajectory-bridge-audio.js';
import {
  projectBrassTrajectoryBridge,hitBrassTrajectoryBridge,drawBrassTrajectoryBridge,
} from './brass-trajectory-bridge-scene.js';

const $=id=>document.getElementById('btb-'+id);
const fields={held:'哪项保持',changed:'哪项改变',sound:'听到的连接变化',markerMs:'相应时间标记'};
const tags={held:'保持项',changed:'变化项',sound:'连接变化',placement:'时间证据'};
const cap={tube:'管路观察台',envelope:'包络观察台'};
const str=v=>String(v??'');
const el=(tag,label='',props={})=>Object.assign(document.createElement(tag),{textContent:label},props);
const options=(input,list,placeholder='未写')=>input.replaceChildren(
  new Option(placeholder,''),...list.map(o=>new Option(o.label,str(o.id)))
);
const text=(id,value)=>{const n=$(id);if(n&&n.textContent!==value)n.textContent=value;};

export function createBrassTrajectoryBridge(onLeave) {
  if(!$('root')||!$('editor'))throw Error('Bridge UI unavailable');
  const canvas=$('canvas'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const transport=createBrassTrajectoryTransport(()=>stop('声音中断；不保存本卡完整播放证据。'));
  let active=false, study,draft,specimen='A',station='tube',evidence=null,projection,ctx;
  let quiet=false,assisted=false,usedQuietFeedback=false,played=new Set(),ticket=0,raf=0,running=null;
  const caseChoices=[...$('root').querySelectorAll('[data-btb-study]')];
  const orderSelect=el('select','',{id:'btb-order'});
  const specimenSelect=$('specimen')??el('select','',{id:'btb-specimen'});
  const quietButton=$('quiet')??el('button','无需声音 · 按图证编辑',{id:'btb-quiet',type:'button'});
  quietButton.setAttribute('aria-pressed','false');
  const selects=Object.fromEntries(Object.keys(fields).map(key=>[key,el('select','',{id:'btb-'+key})]));
  const commit=el('button','写入本卡',{type:'button',id:'btb-write'});
  const check=el('button','核对三张卡',{type:'button',id:'btb-check'});
  const report=el('ol','',{id:'btb-draft'});
  const label=(content,control)=>{
    const node=el('label');node.append(el('span',content),control);return node;
  };
  orderSelect.replaceChildren(...Array.from({length:6},(_,i)=>new Option('排列 '+(i+1),String(i))));
  const editor=$('editor'), first=el('div','',{className:'btb-controls'}), second=el('div','',{className:'btb-fields'});
  first.append(label('主动更换匿名卡顺序（清空本题）',orderSelect));
  if(!specimenSelect.isConnected)first.append(label('选择匿名样本',specimenSelect));
  if(!quietButton.isConnected)first.append(quietButton);
  for(const [key,word] of Object.entries(fields))second.append(label(word,selects[key]));
  editor.replaceChildren(first,second,commit,check,report);
  if(!$('proof'))editor.append(el('p','',{id:'btb-proof'}));

  function paint(){
    projection=null;
    if(!active)return;
    const focused=document.activeElement===canvas;
    if(!forced.matches){
      canvas.hidden=false;
      try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
      if(ctx){
        const w=canvas.clientWidth,h=canvas.clientHeight;
        const state={station,specimen,evidence,play:null,reducedMotion:reduced.matches};
        const shape=projectBrassTrajectoryBridge(w,h,study,state);
        if(shape?.available){
          const d=Math.min(window.devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
          if(canvas.width!==x)canvas.width=x;
          if(canvas.height!==y)canvas.height=y;
          ctx.setTransform(x/w,0,0,y/h,0,0);projection=shape;
          drawBrassTrajectoryBridge(ctx,shape,study,state);
          $('fallback').hidden=true;$('stage-keys').hidden=false;return;
        }
      }
    }
    canvas.hidden=true;$('fallback').hidden=false;$('stage-keys').hidden=true;
    if(focused)$('stop-'+station).focus({preventScroll:true});
  }
  function stop(message=''){
    transport.stop();++ticket;if(raf)cancelAnimationFrame(raf);
    raf=0;running=null;$('stop').disabled=true;
    text('clock','未播放。');
    if(message)text('status',message);
  }
  function result(lines=null,focus=false){
    const out=$('result');
    out.hidden=!lines;
    out.replaceChildren(...(lines??[]).map(s=>el('p',s)));
    if(focus&&lines)out.focus();
  }
  function setEvidence(){
    evidence=null;
    $('witness').hidden=true;
    text('witness','盲听时本站只显示中性刻度。可查看本站图证；使用后本轮标为读图辅助。');
    paint();
  }
  function refresh(){
    const row=draft.rows[specimen];
    for(const [key,s] of Object.entries(selects))s.value=str(row[key]);
    commit.disabled=true;check.disabled=false;
    $('play').disabled=quiet;
    quietButton.setAttribute('aria-pressed',String(quiet));
    // This statement is software-only; no score or personal information is kept.
    text('proof','完整播放 '+played.size+'/3；'+(assisted?'本轮使用过图证辅助。':'本轮未读取图证。')+
      (usedQuietFeedback?' 本轮曾在播放未齐时无声核对。':'')+' 这不是个人听辨证明。');
    report.replaceChildren(...study.cards.map(card=>{
      const raw=draft.rows[card.id];
      const words=Object.entries(raw).map(([k,v])=>{
        const space=k==='markerMs'?study.markerOptions:study.options[k];
        return space.find(o=>o.id===v)?.label??'未写';
      });
      return el('li',card.label+'：'+words.join('；'));
    }));
  }
  function load(id,order){
    const next=getStudy(id,order);
    if(!next)return;
    stop();study=next;draft=emptyDraft(id,order);played=new Set();assisted=false;usedQuietFeedback=false;specimen='A';
    for(const b of caseChoices)b.setAttribute('aria-pressed',String(b.dataset.btbStudy===id));
    orderSelect.value=String(order);
    specimenSelect.replaceChildren(...study.cards.map(card=>new Option(card.label,card.id)));
    for(const [key,s] of Object.entries(selects))options(s,key==='markerMs'?study.markerOptions:study.options[key]);
    refresh();setEvidence();result();
    text('status','两端频率、时标和中性音色相同。按播放才开始；不从合成音推断真实乐器。');
  }
  function choose(id){
    if(!study.cards.some(card=>card.id===id)||specimen===id)return;
    stop();specimen=id;specimenSelect.value=id;refresh();setEvidence();result();
    text('status','只选择了匿名卡；未写、未播放。');
  }
  function arrive(where){
    if(!Object.hasOwn(cap,where)||where===station)return;
    stop();station=where;
    for(const mode of Object.keys(cap))$('stop-'+mode).setAttribute('aria-pressed',String(mode===station));
    setEvidence();text('status','来到'+cap[station]+'。可选择查看图证，不会自动播放或写入。');
  }
  function inspect(){
    if(!active)return;
    stop();assisted=true;
    const basis=mechanismPlan(study.id,study.order,specimen);
    if(!basis)return;
    // Playback graph data crosses into the renderer only by explicit inspection.
    const exact=auditionPlan(study.id,study.order,specimen);
    evidence={mechanism:basis,events:exact.events,clock:study.clock};
    $('witness').hidden=false;
    if(station==='tube'){
      const movement=basis.tube.curve==='steady'?'名义管路保持，分音层变化。':'分音层保持，名义管路连续变化。';
      text('witness','样本 '+specimen+' · 构造示意：'+movement+' 不推断实际乐器。');
    }else{
      const one=exact.events.length===1;
      const ramp=exact.events.some(e=>e.points.some(point=>point.curve==='exponential'));
      text('witness','样本 '+specimen+' · 软件声音图：'+(one?(ramp?'一个包络；频率连续经过中间值。':'一个包络；频率在边界离散更换。'):'两个相邻包络；边界再次起音。')+' 此为读图辅助。');
    }
    refresh();paint();
  }
  function write(){
    if(commit.disabled)return;
    let next=draft;
    for(const [type,s] of Object.entries(selects)){
      const value=s.value?(type==='markerMs'?Number(s.value):s.value):null;
      const changed=update(study.id,study.order,next,{type,card:specimen,value});
      if(!changed)return;
      next=changed;
    }
    stop();draft=next;const already=evidence;refresh();evidence=already;paint();result();
    text('status','已写匿名卡 '+specimen+'；只保存于本次打开。');
  }
  function compare(){
    stop();
    const g=grade(study.id,study.order,draft);
    if(!g)return;
    if(!quiet&&!assisted&&played.size!==3){
      result(['盲听核对前请让三张匿名卡各自然播完一次。','也可主动使用图证或无声方式；不会记为听辨。'],true);return;
    }
    if(g.complete&&quiet&&played.size!==3){usedQuietFeedback=true;refresh();}
    const lines=[
      g.complete?(g.passed?'三张卡的构造、声音与时点均匹配。':'有不匹配的构造、声音或时点。'):'还有匿名卡未写完整。暂不披露答案。',
    ];
    if(g.complete)for(const card of study.cards){
      const row=g.rows[card.id];
      const wrong=Object.entries(tags).filter(([key])=>row[key]===false).map(([,name])=>name);
      lines.push(card.label+'：'+(wrong.length?'复查 '+wrong.join('、'):'与本题声音和构造相符')+'。');
    }
    lines.push((assisted?'本轮使用过图证辅助。':'本轮未读取图证。')+(played.size===3?'软件有三张卡完整播放回执。':'软件没有三张卡全部完整播放的回执。'));
    if(usedQuietFeedback)lines.push('本轮曾在播放未齐时无声核对，后续完整播放不会改为未经辅助。');
    result(lines,true);
  }
  async function play(){
    if(!active||quiet||document.hidden)return;
    stop();
    const token=ticket,card=specimen,plan=auditionPlan(study.id,study.order,card);
    if(!plan)return;
    $('stop').disabled=false;text('clock','等候声音。');
    try{
      const run=await transport.start(plan);
      if(token!==ticket)return;
      if(!run||!active||document.hidden){stop();return;}
      running=run;
      const frame=()=>{
        if(token!==ticket||running!==run)return;
        if(!active||document.hidden){stop();return;}
        const at=run.elapsedMs();
        if(at==null){stop('声音已中断。');return;}
        if(at>=plan.durationMs){played.add(card);stop('样本完整播放。');refresh();return;}
        text('clock',at<0?'等候声音。':'匿名样本播放中。');
        raf=requestAnimationFrame(frame);
      };
      raf=requestAnimationFrame(frame);
    }catch{
      if(token===ticket)stop('此处不能播放；可主动读取图证，不计听辨。');
    }
  }

  for(const button of caseChoices)button.addEventListener('click',()=>{
    const id=button.dataset.btbStudy;if(id!==study.id)load(id,id==='guide'?0:4);
  });
  orderSelect.addEventListener('change',()=>{
    if(Number(orderSelect.value)!==study.order)load(study.id,Number(orderSelect.value));
  });
  specimenSelect.addEventListener('change',()=>choose(specimenSelect.value));
  for(const s of Object.values(selects))s.addEventListener('change',()=>{
    commit.disabled=Object.entries(selects).every(([k,src])=>src.value===str(draft.rows[specimen][k]));
  });
  $('play').addEventListener('click',play);
  $('stop').addEventListener('click',()=>stop('已停止；未完成的播放不计为回执。'));
  $('back').addEventListener('click',()=>onLeave(true));
  $('inspect').addEventListener('click',inspect);
  $('stop-tube').addEventListener('click',()=>arrive('tube'));
  $('stop-envelope').addEventListener('click',()=>arrive('envelope'));
  quietButton.addEventListener('click',()=>{
    stop();quiet=!quiet;refresh();
    text('status',quiet?'已选择无声路径；可看图证，不会生成播放证明。':'可手动试听，不会自动播放。');
  });
  commit.addEventListener('click',write);check.addEventListener('click',compare);
  canvas.addEventListener('click',e=>{
    if(!projection||!e.isTrusted||e.button!==0)return;
    const r=canvas.getBoundingClientRect();
    const target=hitBrassTrajectoryBridge(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
    if(target?.kind==='station')arrive(target.value);
  });
  canvas.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();arrive(e.key==='ArrowLeft'?'tube':'envelope');
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('切离页面后停止。');});
  window.addEventListener('pagehide',()=>{if(active)stop();});
  window.addEventListener('pageshow',e=>{if(e.persisted&&active)onLeave(false);});
  forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
  if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
  else window.addEventListener('resize',paint);

  return {
    enter(){
      if(active)return;
      active=true;$('root').hidden=false;station='tube';quiet=false;
      for(const mode of Object.keys(cap))$('stop-'+mode).setAttribute('aria-pressed',String(mode===station));
      load('guide',0);
      ($('title')??$('root')).focus();
    },
    leave(){
      if(!active)return;
      stop();active=false;$('root').hidden=true;draft=null;played.clear();evidence=projection=null;result();
    },
  };
}
