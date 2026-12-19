import {getStudy,emptyDraft,update,grade,auditionPlan} from './italian-phrase-link-studio-model.js';
import {createItalianPhraseLinkAudio,italianLinkEventKind} from './italian-phrase-link-studio-audio.js';
import {PHRASE_LINK_BANK_SIZE,projectItalianPhraseLink,hitItalianPhraseLink,drawItalianPhraseLink} from './italian-phrase-link-studio-scene.js';

const $=id=>document.getElementById('ipl-'+id),canvas=$('canvas'),audio=createItalianPhraseLinkAudio();
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names={a:'A · 冠词语境',b:'B · 介词语境',fixed:'固定谱钟'};
const prep=id=>({draft:emptyDraft(id),rev:{a:0,b:0},heard:{a:null,b:null}});
const cases={guide:prep('guide'),transfer:prep('transfer')};
const fields={word:'token',cut:'firstEndTick',next:'nextTick',release:'release'},operations={word:'token',cut:'end',next:'onset',release:'release'};
const midiNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>midiNames[m%12]+(Math.floor(m/12)-1);
let id='guide',study=getStudy(id),take='a',rail='cut',timeBank=0,pending={},fit=null,pointer=null,unlocked=false;
let playback=null,version=0,raf=0,visual=null,proof=null,cards={};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
const state=()=>cases[id],draft=()=>state().draft,written=()=>draft().takes.find(r=>r.id===take);
const put=(node,k,v)=>{const next=String(v??'');if(node.dataset[k]!==next)node.dataset[k]=next;};
const say=(node,next)=>{if(node.textContent!==next)node.textContent=next;};
const slots=()=>rail==='next'?study.onsetSlots:study.endSlots;
const listened=t=>state().heard[t]===state().rev[t];
const bankFor=(list,t)=>Math.floor(Math.max(0,list.indexOf(t))/PHRASE_LINK_BANK_SIZE);
const tick=t=>t===null?'未写':'t'+t+' · '+t*study.tickMs+' ms';
const numeral=s=>s===''?null:Number(s);
const option=(label,value)=>new Option(label,value??'');
const signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n)+' ms';
const same=(a,b)=>Object.values(fields).every(k=>a[k]===b[k]);
const started=r=>Object.values(fields).some(k=>r[k]!==null);
function clearResult(){
 const node=$('result');for(const k of ['pass','a','b','reason'])delete node.dataset[k];
 node.textContent='';$('feedback').replaceChildren();
}
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const density=Math.min(2,Math.max(1,devicePixelRatio||1)),W=Math.round(w*density),H=Math.round(h*density);
 if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
 ctx.setTransform(W/w,0,0,H/h,0,0);
 const now=playback?.clock?.now(),playMs=!reduced.matches&&Number.isFinite(now)&&now>=0?now:null;
 const view={study,rail,timeBank,selectedTick:pending[fields[rail]],selectedWord:pending.token,selectedRelease:pending.release,
  wordPending:pending.token!==written().token,playing:Boolean(playback?.clock),plan:playback?.plan??visual,mode:playback?.mode??take,playMs};
 fit=projectItalianPhraseLink(w,h,view);drawItalianPhraseLink(ctx,fit,view);
}
function stopFrames(){if(raf)cancelAnimationFrame(raf);raf=0;}
function animate(run){
 if(playback!==run)return;
 raf=0;draw();
 if(playback===run&&!canvas.hidden&&!reduced.matches&&!document.hidden)raf=requestAnimationFrame(()=>animate(run));
}
function useCanvas(){
 const yes=Boolean(ctx&&!forced.matches);canvas.hidden=!yes;$('fallback').hidden=yes;$('stage-keys').hidden=!yes;
 $('rail').disabled=!yes;$('time-bank').disabled=!yes;
 pointer=null;stopFrames();
 if(yes){draw();if(playback?.clock&&!reduced.matches&&!document.hidden)animate(playback);}
}
function fillTimeOptions(){
 const input=slots(),count=Math.ceil(input.length/PHRASE_LINK_BANK_SIZE);timeBank=Math.max(0,Math.min(count-1,timeBank));
 $('time-bank').replaceChildren(...Array.from({length:count},(_,i)=>{
  const start=input[i*PHRASE_LINK_BANK_SIZE],end=input[Math.min(input.length-1,(i+1)*PHRASE_LINK_BANK_SIZE-1)];
  return option('t'+start+'–t'+end,i);
 }));
}
function sectionPlot(plan){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 352 95');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 const add=(name,attrs,copy)=>{
  const el=document.createElementNS(svg.namespaceURI,name);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(copy!==undefined)el.textContent=copy;svg.append(el);return el;
 };
 const x=ms=>39+295*ms/study.durationMs,rail=39,y=44,py=67,beat=x(study.vowels[1].atMs);
 const line=(x1,y1,x2,y2,color,w=1,dash='')=>add('line',{x1,y1,x2,y2,stroke:color,'stroke-width':w,'stroke-dasharray':dash});
 add('text',{x:6,y:47,fill:'#e6ded0','font-size':9},'元音');
 add('text',{x:6,y:70,fill:'#dbe3f5','font-size':9},'谱钟');
 line(rail,y,x(study.durationMs),y,'#8b9c9c');line(rail,py,x(study.durationMs),py,'#8b9caa');
 line(beat,18,beat,74,'#f5d8a1',1,'3 3');
 add('text',{x:beat,y:12,fill:'#f9ddb0','font-size':10,'text-anchor':'middle'},'谱定 '+study.vowels[1].atMs+' ms');
 const closure=plan.closure;
 if(closure?.durationMs>0)add('rect',{x:x(closure.startMs),y:27,width:x(closure.endMs)-x(closure.startMs),height:29,fill:'#ac8d59','fill-opacity':.47});
 for(const e of plan.events){
  const kind=italianLinkEventKind(e),at=x(e.atMs),end=x(e.atMs+e.durationMs);
  if(kind==='vowel'){
   line(at,y,end,y,e.id==='v1'?'#a2e6d9':'#f1c79a',4);
   add('text',{x:(at+end)/2,y:y-6,fill:'#fff0d5','font-size':9,'text-anchor':'middle'},'/'+(e.symbol??e.vowel)+'/');
  }else if(kind==='piano')add('rect',{x:at-2,y:py-3,width:4,height:6,fill:'#a8bade'});
  else if(kind==='context')add('circle',{cx:at,cy:y-12,r:3.3,fill:'#a1dabf',stroke:'#4b6661'});
  else add('path',{d:'M '+at+' '+(y-6)+' l 4 6 l -4 6 l -4 -6 Z',fill:'#f4b17f',stroke:'#584547'});
 }
 for(const [ms,align] of [[0,'start'],[study.durationMs,'end']])
  add('text',{x:x(ms),y:88,fill:'#d7e4df','font-size':9,'text-anchor':align},ms+' ms');
 return svg;
}
function showCharts(){
 for(const a of ['a','b']){
  const panel=cards[a],row=draft().takes.find(t=>t.id===a);
  if(panel.row===row)continue;panel.row=row;
  const plan=auditionPlan(id,a,draft()),c=plan.closure;
  for(const [k,v] of Object.entries({closureMs:c?.durationMs,releaseCount:c?.releaseCount,firstEndTick:row.firstEndTick,nextTick:row.nextTick,
   firstReleaseAtMs:c?.firstReleaseAtMs,nextOffsetMs:c?.nextOffsetMs,overlapsVowel:c?.overlapsVowel,token:row.token,grammar:plan.context?.grammar,phrase:plan.context?.phrase}))put(panel.wrap,k,v);
  panel.plot.replaceChildren(sectionPlot(plan));
  say(panel.words,plan.context?'所写词牌：'+plan.context.phrase+'（'+plan.context.meaning+'）。语境提示音不念这句话。':'尚未放上书面词牌。');
  say(panel.copy,c?'实际闭塞 '+c.durationMs+' ms，从前元音结束计到首次释放。安排 '+c.releaseCount+' 次合成释放；下一元音相对谱定时点 '+signed(c.nextOffsetMs)+'。'+
   (c.overlapsVowel?' 有释放落在原先所写的发声范围内。':''):'尚未写全，这一版只有固定谱钟，没有口语录音或发声标记。');
 }
}
function setup(){
 $('take').replaceChildren(...['a','b'].map(v=>option(names[v],v)));
 $('word').replaceChildren(option('未放词牌',null),...study.tokens.map(k=>option(k.label,k.id)));
 $('contexts').replaceChildren(...study.tokens.map(k=>{
  const li=document.createElement('li');put(li,'token',k.id);put(li,'grammar',k.grammar);
  say(li,k.phrase+' · '+k.meaning+'（'+(k.grammar==='article'?'定冠词':'介词')+'）');return li;
 }));
 $('cut').replaceChildren(option('未写',null),...study.endSlots.map(t=>option(tick(t),t)));
 $('next').replaceChildren(option('未写',null),...study.onsetSlots.map(t=>option(tick(t),t)));
 $('release').replaceChildren(option('未写',null),...study.releaseOptions.map(r=>option(r.label,r.id)));
 rail='cut';timeBank=0;fillTimeOptions();
 const notes=study.vowels.map((event,i)=>{
  const li=document.createElement('li');put(li,'vowel',event.vowel);put(li,'midi',event.midi);put(li,'atMs',event.atMs);
  say(li,(i===0?'前元音':'下一个元音')+' /'+(event.symbol??event.vowel)+'/ · '+pitch(event.midi)+'，谱定起音 '+tick(event.startTick)+'。');return li;
 });
 const piano=document.createElement('li');put(piano,'voice','piano');say(piano,'固定谱钟：'+study.piano.map(e=>'t'+e.startTick).join('、')+'，不随口形标记移动。');
 $('source').replaceChildren(...notes,piano);
 cards=Object.fromEntries(['a','b'].map(a=>{
  const wrap=document.createElement('section'),h=document.createElement('h3'),words=document.createElement('p'),plot=document.createElement('div'),copy=document.createElement('p');
  put(wrap,'take',a);say(h,names[a]);words.className='ipl-context-readout';copy.className='ipl-event-row';wrap.append(h,words,plot,copy);return [a,{wrap,words,plot,copy,row:null}];
 }));
 $('trajectories').replaceChildren(cards.a.wrap,cards.b.wrap);
 const short=study.rubric.short,long=study.rubric.long;
 say($('brief'),study.title+' · '+study.meter+'，每格 '+study.tickMs+' ms。'+(id==='guide'?
  'A 排练“定冠词＋名词”的短闭塞（'+short.minMs+'–'+short.maxMs+' ms），B 排练“介词＋名词”的长闭塞（'+long.minMs+'–'+long.maxMs+' ms）。这些范围只是导练设定。':
  'A 用定冠词＋名词，B 用介词＋名词；沿用导练较短与较长的对比，自行选择合理时距。')+' 下一元音仍在谱定时点。');
}
function reflect(){
 for(const [control,key] of Object.entries(fields))$(control).value=pending[key]??'';
 $('take').value=take;$('rail').value=rail;$('time-bank').value=timeBank;$('commit').disabled=same(pending,written());$('clear').disabled=!started(written());
 for(const k of ['reference','play-a','play-b'])$(k).disabled=$('mute').checked;$('stop').disabled=!playback;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 const transport=$('audio');put(transport,'active',Boolean(playback));put(transport,'mode',playback?.mode);
 const p=$('play-proof');put(p,'aComplete',listened('a'));put(p,'bComplete',listened('b'));
 for(const k of ['mode','closureMs','burstCount','nextOffsetMs','firstReleaseAtMs','token'])put(p,k,proof?.[k]);
 say(p,proof?.copy??'写全并完整试听当前 A、B 后再核对；固定谱钟不能替代它们。');
 say($('selection'),names[take]+' · '+(pending.token?'预览短语 '+pending.token+' '+study.noun:'未放词牌')+'；前元音结束 '+tick(pending.firstEndTick)+'，下一元音 '+tick(pending.nextTick)+'；'+
  (pending.release==='one'?'一次释放':pending.release==='two'?'两次释放试验':'释放次数未写')+'。'+(same(pending,written())?'':'（预选尚未写入）'));
 visual=auditionPlan(id,take,draft());showCharts();draw();
}
function stop(message){
 version++;audio.stop();playback=null;stopFrames();if(message)say($('audio'),message);reflect();
}
function caseChange(next){
 if(next===id||next==='transfer'&&!unlocked)return;
 stop('换短语后不会自动播放。');id=next;study=getStudy(id);take='a';pending={...written()};proof=null;
 setup();clearResult();reflect();
}
function select(control,value){
 pending[fields[control]]=value;
 if(control===rail&&value!==null)timeBank=bankFor(slots(),value);
 reflect();
}
function railChange(choice){
 rail=choice;timeBank=bankFor(slots(),pending[fields[rail]]);fillTimeOptions();reflect();
}
function commit(row){
 if(same(row,written()))return;
 if(playback?.mode===take)stop('已停止先前版本；写入不会自动播放。');
 const s=state();let d=s.draft;
 for(const [key,field] of Object.entries(fields))d=update(id,d,{kind:operations[key],take,value:row[field]});
 s.draft=d;s.rev[take]++;s.heard[take]=null;if(proof?.mode===take)proof=null;
 pending={...written()};clearResult();reflect();
}
async function play(mode){
 if($('mute').checked||document.hidden)return;
 stop();
 const plan=auditionPlan(id,mode,draft()),here=id,token=++version,rev=state().rev[mode],run={mode,plan,clock:null};
 playback=run;proof=null;say($('audio'),'正在准备合成谱钟…');reflect();
 try{
  const clock=await audio.play(plan,({completed})=>{
   if(version!==token||playback!==run)return;
   playback=null;stopFrames();
   if(completed&&plan.complete&&mode!=='fixed'&&id===here&&!document.hidden&&!$('mute').checked&&state().rev[mode]===rev)state().heard[mode]=rev;
   say($('audio'),completed?'试听已完整结束。':'试听中断，本遍不算完整。');reflect();
  });
  if(version!==token||playback!==run)return;
  if(!clock){stop('没有启动试听。');return;}
  run.clock=clock;const c=plan.closure;
  proof={mode,closureMs:c?.durationMs,burstCount:c?.releaseCount,nextOffsetMs:c?.nextOffsetMs,firstReleaseAtMs:c?.firstReleaseAtMs,token:plan.context?.token,
   copy:c?plan.context.phrase+'：闭塞 '+c.durationMs+' ms，'+c.releaseCount+' 次释放，下一元音偏移 '+signed(c.nextOffsetMs)+'。':
    (mode==='fixed'?'固定谱钟只播放钢琴标记。':'草稿尚未写全；本次只有固定谱钟，不计入完整版本。')};
  say($('audio'),'正在试听 '+names[mode]+'。');reflect();
  if(!canvas.hidden&&!reduced.matches&&!document.hidden)animate(run);
 }catch{if(version===token)stop('无法启动合成试听；仍可查看、写入时轨。');}
}
function check(){
 clearResult();const n=$('result'),g=grade(id,draft());
 if(!g.complete||!listened('a')||!listened('b')){
  put(n,'pass',false);put(n,'reason',g.complete?'listen':'incomplete');
  say(n,g.complete?'请先听完当前两版。只听固定谱钟、中途停止或编辑前的版本都不替代这两遍。':'请写全两版的词牌、前元音结束、释放次数和下一元音时点。');return;
 }
 put(n,'pass',g.pass);put(n,'a',g.takes[0].pass);put(n,'b',g.takes[1].pass);put(n,'reason',g.pass?'pass':'review');
 if(g.pass&&id==='guide')unlocked=true;
 say(n,g.pass?(id==='guide'?'词牌和两条接缝都已对齐；可独立换短语。':'已核对词牌、两种闭塞和固定的下一元音。'):'再核对书面词牌与实际试听的时点。');
 $('feedback').replaceChildren(...g.takes.map(r=>{
  const li=document.createElement('li'),items=[];
  if(!r.contextPass)items.push('词牌不符合本版要求的语境');
  if(!r.orderedPass)items.push('前元音与释放次序未分清');
  if(!r.closurePass)items.push('实际闭塞不在本题该范围');
  if(!r.beatPass)items.push('下一元音偏离固定谱定时点');
  if(!r.releasePass)items.push('这版合成练习实际有不止一次释放');
  say(li,names[r.id]+'：'+(items.length?items.join('；'):'已对齐')+'。');return li;
 }));
 reflect();
}
function returnControls(){
 const n=$('commit').disabled?$(rail):$('commit');n.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
for(const k of ['word','cut','next','release'])$(k).addEventListener('change',e=>select(k,k==='release'||k==='word'?e.target.value||null:numeral(e.target.value)));
$('take').addEventListener('change',e=>{take=e.target.value;pending={...written()};timeBank=bankFor(slots(),pending[fields[rail]]);reflect();});
$('time-bank').addEventListener('change',e=>{timeBank=Number(e.target.value);reflect();});
$('rail').addEventListener('change',e=>railChange(e.target.value));
$('commit').addEventListener('click',()=>commit(pending));$('clear').addEventListener('click',()=>commit(emptyDraft(id).takes.find(t=>t.id===take)));
$('guide').addEventListener('click',()=>caseChange('guide'));$('transfer').addEventListener('click',()=>caseChange('transfer'));
$('reference').addEventListener('click',()=>play('fixed'));$('play-a').addEventListener('click',()=>play('a'));$('play-b').addEventListener('click',()=>play('b'));
$('stop').addEventListener('click',()=>stop('已停止；本遍不算完整试听。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音；仍需主动试听。'));
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>{stop('已清空本题两版。');cases[id]=prep(id);pending={...written()};proof=null;setup();clearResult();reflect();});
$('return-controls').addEventListener('click',e=>{e.preventDefault();returnControls();});
function hit(e){
 if(!fit)return;
 const r=canvas.getBoundingClientRect();return hitItalianPhraseLink(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 if(!e.isTrusted||!e.isPrimary||e.button!==0)return;
 const t=hit(e);pointer=t?{id:e.pointerId,kind:t.kind,value:t.value,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const p=pointer;pointer=null;if(!p||!e.isTrusted||!e.isPrimary||e.pointerId!==p.id||Math.hypot(e.clientX-p.x,e.clientY-p.y)>11)return;
 const t=hit(e);if(t?.kind!==p.kind||t.value!==p.value)return;
 if(t.kind==='rail')railChange(t.value);else select(t.kind==='release'||t.kind==='word'?t.kind:rail,t.value);
});
for(const event of ['pointerleave','pointercancel','blur'])canvas.addEventListener(event,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 const collection=slots(),index=collection.indexOf(pending[fields[rail]]);
 if(e.key==='ArrowUp'||e.key==='ArrowDown')railChange(rail==='cut'?'next':'cut');
 else if(e.key.toLowerCase()==='a'||e.key.toLowerCase()==='l')select('word',e.key.toLowerCase()==='a'?'a':'la');
 else if(e.key==='1'||e.key==='2')select('release',e.key==='1'?'one':'two');
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')select(rail,collection[Math.min(collection.length-1,Math.max(0,index<0?timeBank*PHRASE_LINK_BANK_SIZE:index+(e.key==='ArrowLeft'?-1:1)))]);
 else if(e.key==='Home'||e.key==='End')select(rail,collection[e.key==='Home'?0:collection.length-1]);
 else if(e.key==='Enter')returnControls();else return;
 e.preventDefault();
});
forced.addEventListener('change',useCanvas);reduced.addEventListener('change',useCanvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden){pointer=null;stop('切到后台，试听停止。');}else draw();});
window.addEventListener('pagehide',()=>{pointer=null;stop('已经离开，试听停止。');});
if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);else window.addEventListener('resize',draw);
pending={...written()};setup();reflect();useCanvas();
