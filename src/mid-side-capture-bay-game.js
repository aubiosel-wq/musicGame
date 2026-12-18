import {CASES,PATTERNS,publicMeta,emptyDraft,setCapsule,setBranch,setWidth,render,previewPlan,grade} from './mid-side-capture-bay-model.js';
import {mountMidSide} from './mid-side-capture-bay-scene.js';
import {midSideAudio} from './mid-side-capture-bay-audio.js';
const $=id=>document.getElementById('msb-'+id),el=(tag,txt)=>Object.assign(document.createElement(tag),{textContent:txt});
const canvas=$('canvas'),forced=matchMedia('(forced-colors: active)'),audio=midSideAudio();
const states=Object.fromEntries(['guide','transfer'].map(id=>[id,{draft:emptyDraft(CASES[id]),verified:new Map(),tool:'mount',active:'mid',branch:{channel:'R',source:'mid'},take:'narrow',view:'stereo'}]));
const labels={cardioid:'心形',figure8:'签名 8 字形',omni:'全指向',narrow:'较窄',wide:'较宽',stereo:'立体声',fold:'折叠单声道',mid:'所选 Mid 原始轨',side:'所选 Side 原始轨',left:'左输出独听',right:'右输出独听'};
const signs={0:'未接',1:'加（+）','-1':'反相后加（−）'};
const monitorModes=['stereo','fold','mid','side','left','right'];
const toolNames={mount:'位置',yaw:'方向',patch:'接线'};
let mode='guide',passed=false,rev=0,owner=null,busy=false,outOfView=document.hidden,restoreFrame=0,cached=null;
const r=()=>CASES[mode],s=()=>states[mode],pub=()=>publicMeta(r());
const format=(x,n=3)=>Number.isFinite(x)?x.toFixed(n):'—';
const residual=x=>x===0?'精确为零':Number.isFinite(x)?Math.abs(x).toExponential(2)+' FS':'未测';
const stage=mountMidSide(canvas,{onPick(e){
 const q=s();
 if(e.kind==='slot')capsule(e.capsule??q.active,{slot:e.slot});
 else if(e.kind==='yaw')capsule(e.capsule??q.active,{yaw:e.yaw});
 else if(e.kind==='polarity')branch(e.channel,{[e.source==='mid'?'mSign':'sSign']:e.sign});
}});
const scope=document.createElement('details'),rules=document.createElement('ul'),ref=el('p','阅读资料：');
rules.append(...[
 '本题模拟同点拾音：Mid 是朝场内的心形胶囊，Side 的正负两瓣分别面向两侧。左右支路同时调换 Side 符号，可以补偿它的反向安装。',
 '把同一条 Side 流一加一减，原始折叠 (L+R)/2 可等于你实际录的 Mid。这不保证 Mid 指向正确，也不保证左右镜像正确。',
 '监听做相同的数字 RMS 匹配时，两侧共用一个增益。此时折叠是增益乘以原始 Mid，并不等于未处理的原轨；同一数字 RMS 不是感知等响。',
 '这两个练习是原创虚拟场和数字样本，不是测试真实麦克风、反射、设备音压或操作系统的下混。',
].map(t=>el('li',t)));
for(const [name,href] of [
 ['DPA · 立体声拾音方法','https://www.dpamicrophones.com/mic-university/audio-production/stereo-recording-techniques-and-setups/'],
 ['Shure · 录音麦克风技术','https://www.shure.com/en-US/docs/education/microphone-techniques-for-recording'],
 ['Berklee · 录音课程','https://college.berklee.edu/courses/ir-205'],
]){const a=el('a',name);a.href=href;ref.append(a,'　');}
scope.append(el('summary','读原始折叠、监听和实际拾音的区别'),rules,ref);$('brief').after(scope);
function draw(){
 const q=s();if(!stage||canvas.hidden||outOfView)return;
 const record=q.verified.get(q.take);
 stage.render({meta:pub(),draft:q.draft,tool:q.tool,active:q.active,branch:q.branch,
  ...(record?{meters:record.meters,monitor:record.monitor}:{})});
}
function presentation(){
 const on=!!stage&&!forced.matches;canvas.hidden=!on;$('fallback').hidden=on;
 if(!on||outOfView)stage?.suspend();
 draw();if(on&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
const signed=(n)=>n>0?('+'+n):String(n);
function showMeter(){
 const q=s(),rec=q.verified.get(q.take),box=$('meters');
 if(!rec){box.replaceChildren(el('p','这组接线尚未测量。改动后，旧读数失效。'));return;}
 const m=rec.meters,g=rec.monitor;
 box.replaceChildren(
  el('p',labels[q.take]+' · 原始折叠与所选 Mid 的最大差：'+residual(m.selectedFoldResidual)+'。'),
  el('p','原始方向分离：左源左／右比 '+format(m.leftDb,2)+' dB；右源右／左比 '+format(m.rightDb,2)+' dB。'),
  el('p','链接监听：共用增益 ×'+format(g.gain)+'；RMS '+format(g.rms)+' FS；峰值 '+format(g.peak)+' FS。'+
    (g.limited?' 触发峰值限制，不视为完成匹配。':g.silent?' 没有有效发声。':g.matched?' 已完成数字 RMS 匹配。':' 未达数字匹配。')),
 );
}
function reflect(){
 const q=s(),d=q.draft;
 for(const part of ['mid','side']){
  $(part).setAttribute('aria-pressed',String(q.active===part));
  $(part+'-mount').value=d[part].slot??'';$(part+'-pattern').value=d[part].pattern??'';$(part+'-yaw').value=d[part].yaw??'';
 }
 for(const t of Object.keys(toolNames))$('tool-'+t).setAttribute('aria-pressed',String(q.tool===t));
 $('patch-branch').value=q.branch.channel+'-'+q.branch.source;
 for(const key of ['L','R']){
  const id=key.toLowerCase();
  $(id+'-mid-sign').value=String(d[key][0]);$(id+'-side-sign').value=String(d[key][1]);
 }
 $('r-mid-delay').value=String(d.R[2]);$('width-narrow').value=String(d.widths[0]);$('width-wide').value=String(d.widths[1]);
 $('width-pass').value=q.take;$('view').value=q.view;
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(id===mode));
 $('transfer').disabled=!passed;
}
function update(){
 reflect();const q=s(),d=q.draft;
 $('location').textContent=(q.active==='mid'?'Mid 胶囊':'Side 胶囊')+' · '+toolNames[q.tool]+' · 宽度 '+format(d.widths[q.take==='narrow'?0:1],2)+'。';
 showMeter();draw();
}
function opts(id,list,value=''){
 $(id).replaceChildren(...list.map(([k,v])=>new Option(v,String(k))));$(id).value=value===null?'':String(value);
}
function settings(){
 const m=pub();
 $('title').textContent=m.title+' · '+(mode==='guide'?'导练':'独立换例');
 $('brief').textContent='实际摆两只麦、设方向、接左右支路。窄 '+m.widthBands.narrow.join('–')+'，宽 '+m.widthBands.wide.join('–')+
  '。分别测量两档，再用数字折叠检验你实际连接的 Mid。这个房间的正面角度是 '+m.frontYaw+'°。';
 for(const part of ['mid','side']){
  opts(part+'-mount',[['','未放置'],...Object.values(m.mounts).map(a=>[a.id,a.label])]);
  opts(part+'-pattern',[['','未选择'],...PATTERNS.map(x=>[x,labels[x]])]);
  opts(part+'-yaw',[['','未设置'],...m.yaws.map(a=>[a,signed(a-m.frontYaw)+'° 相对正面（'+a+'° 世界角）'])]);
 }
 for(const id of ['l-mid-sign','l-side-sign','r-mid-sign','r-side-sign'])
  opts(id,m.branchSigns.map(v=>[v,signs[v]]),0);
 opts('r-mid-delay',m.delaySamples.map(v=>[v,v?(v+' 样本 · '+format(v*1000/m.sampleRate,3)+' ms'):'0 · 同时']),0);
 const span=m.widthBands.step??.01;
 const widthCells=Array.from({length:Math.round(1/span)+1},(_,i)=>{
  const x=Number((span*i).toFixed(3));return [x,x.toFixed(2)];
 });
 for(const [i,id] of ['width-narrow','width-wide'].entries()){
  const x=$(id);
  if(x.tagName==='SELECT')opts(id,widthCells,s().draft.widths[i]);
  else{x.min='0';x.max='1';x.step=String(span);}
 }
 opts('width-pass',[['narrow','较窄'],['wide','较宽']],'narrow');
 opts('view',monitorModes.map(v=>[v,labels[v]]),'stereo');
 update();
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;
 $('errors').replaceChildren();
}
function stop(text='',returnFocus=false){
 ++rev;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(text)$('audio').textContent=text;
}
function edit(action,msg){
 if(!action?.ok){$('state').textContent='这个值不在本室的可选范围内。';reflect();return;}
 if(busy)stop('已改变接线草稿，旧试听停止。');
 const q=s();q.draft=action.draft;q.verified.clear();cached=null;clearGrade();$('state').textContent=msg;update();
}
function capsule(id,patch){
 if(!['mid','side'].includes(id))return;
 edit(setCapsule(r(),s().draft,id,patch),'已记下这只胶囊的实际设置，旧测量已清除。');
}
function branch(channel,patch){
 if(!['L','R'].includes(channel))return;
 edit(setBranch(r(),s().draft,channel,patch),'已改变这条支路，旧测量已清除。');
}
function takeSet(id){
 if(!['narrow','wide'].includes(id))return;
 if(busy)stop('已换宽度，不自动播放。');
 s().take=id;update();
}
function makeMemo(){
 const q=s();
 if(cached?.draft===q.draft&&cached?.take===q.take)return cached.value;
 const v=render(r(),q.draft,{take:q.take});
 cached={draft:q.draft,take:q.take,value:v};return v;
}
function measure(){
 if(busy)stop('已暂停旧试听。');
 try{
  const q=s(),v=makeMemo();
  q.verified.set(q.take,{meters:{...v.meters},monitor:{gain:v.monitor.gain,matched:v.monitor.matched,
   limited:v.monitor.limited,silent:v.monitor.silent,peak:v.monitor.peak,rms:v.monitor.rms}});
  $('state').textContent='已测 '+labels[q.take]+'。这是草稿的实际数据，不代表通过。';update();
 }catch{$('state').textContent='草稿暂时无法测量。请检查是否已设置两只胶囊及支路。';}
}
async function play(button){
 stop();
 if($('muted').checked){$('audio').textContent='已静音。仍可测量数字样本，不记作实际听辨。';return;}
 const q=s();let plan;
 try{plan=previewPlan(makeMemo(),q.view);}catch{/* unsafe or incomplete not played */}
 if(!plan){$('audio').textContent='此草稿没有可安全试听的片段。仍可查看数字证据。';return;}
 const token=rev,label=labels[q.take]+' · '+labels[q.view];
 busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+label+'。';
 try{if(await audio.play(plan,()=>{if(token===rev)stop(label+'播放结束。',true);})&&token===rev)$('audio').textContent='正在试听：'+label+'。';}
 catch{if(token===rev)stop('音频不能启动。可独立查阅数字证据。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!passed)return;
 stop('已换场，不自动播放。');mode=id;cached=null;clearGrade();$('state').textContent='';settings();
});
for(const id of ['mid','side']){
 $(id).addEventListener('click',()=>{s().active=id;update();});
 $(id+'-mount').addEventListener('change',e=>capsule(id,{slot:e.currentTarget.value||null}));
 $(id+'-pattern').addEventListener('change',e=>capsule(id,{pattern:e.currentTarget.value||null}));
 $(id+'-yaw').addEventListener('change',e=>capsule(id,{yaw:e.currentTarget.value===''?null:Number(e.currentTarget.value)}));
}
for(const t of Object.keys(toolNames))$('tool-'+t).addEventListener('click',()=>{s().tool=t;update();});
$('patch-branch').addEventListener('change',e=>{const [channel,source]=e.currentTarget.value.split('-');if(['L','R'].includes(channel)&&['mid','side'].includes(source)){s().branch={channel,source};update();}});
for(const c of ['L','R'])for(const p of ['mid','side'])
 $(c.toLowerCase()+'-'+p+'-sign').addEventListener('change',e=>branch(c,{[p==='mid'?'mSign':'sSign']:Number(e.currentTarget.value)}));
$('r-mid-delay').addEventListener('change',e=>branch('R',{mDelay:Number(e.currentTarget.value)}));
for(const id of ['narrow','wide'])$('width-'+id).addEventListener('change',e=>edit(setWidth(r(),s().draft,id,Number(e.currentTarget.value)),'已改变某档宽度；请重新测量两档。'));
$('width-pass').addEventListener('change',e=>takeSet(e.currentTarget.value));
$('view').addEventListener('change',e=>{
 if(!monitorModes.includes(e.currentTarget.value))return;
 if(busy)stop('已换监听输出，不自动播放。');s().view=e.currentTarget.value;update();
});
$('measure').addEventListener('click',measure);
$('play').addEventListener('click',e=>play(e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
const categories={input:'输入结构',mid:'面向场内的 Mid',side:'同点的带符号 Side',decode:'左右接线与方向',mono:'所选 Mid 的原始折叠',width:'两种宽度的实际分离',monitor:'共同数字增益与峰值'};
const causes={
 'incomplete-draft':'先写完整的胶囊位置、指向、宽度和接线。',
 'intended-mid':'折叠可能等于你选的 Mid，却不等于本题要记录的朝前 Mid；请另核位置、极性瓣与方向。',
 'coincidence':'两只胶囊应在同一个指定捕捉点。折叠成立不代表位置就正确。',
 'signed-figure8':'Side 要有一正一负的 8 字形瓣。',
 'transverse-axis':'两瓣应横向朝左右，而非沿着场前后。',
 'patch-input':'左右接线记录缺失。',
 'mid-signs':'两条输出的 Mid 要同相；反转整个右输出可能把中线折掉。',
 'opposed-side-signs':'同一 Side 要在两条支路用相反符号。',
 'side-orientation':'接线符号要与实际哪一侧是正瓣匹配；旋转胶囊和反向补偿可等效。',
 'mid-branch-delay':'两条 Mid 要同时到达。单独延迟其中一条会产生频率相关的抵消。',
 'shared-side-delay':'两条 Side 同时延迟仍会在折叠时互消；本题仍要求原时轴的立体声采集。',
 'differential-side-delay':'只延迟一条 Side 分支会留下差值，折叠不再只含 Mid。',
 'speaker-map':'实际左／右源在反方向更强。',
 'no-mid-signal':'当前没有足够可比的原始 Mid。',
 'selected-mono-residual':'原始折叠与所选原始 Mid 之间测得非零差异。',
 'width-band':'这个宽度不在该档的题设范围内。',
 'stereo-separation':'方向分离不足，不能把可折叠当成有方向的立体声。',
 'width-increase':'较宽档没有比窄档产生足够的双侧方向差异。',
 'silent-monitor':'静默不能当成 RMS 匹配。',
 'monitor-limited':'触发试听峰值限制时不计数字 RMS 匹配。',
 'rms-unmatched':'没有以一个共同增益完成本题的数字 RMS 匹配。',
};
$('check').addEventListener('click',()=>{
 clearGrade();const q=s();
 if(q.verified.size<2){$('result').textContent='先用「测量」各查看一次较窄与较宽的实际输出。不能以刚才的旧测量代替。';return;}
 const gradeResult=grade(r(),q.draft);
 $('result').dataset.pass=String(gradeResult.pass);
 $('result').textContent=gradeResult.pass?'两种宽度都符合本室规则。折叠证明的是所选原始 Mid，拾音指向和左右行为另独立核验。':'请分别核对下面的条件，不要把可折叠当作整套拾音都正确。';
 $('errors').replaceChildren(...gradeResult.issues.map(i=>el('li',(categories[i.section]??'当前设置')+
  (i.take?' · '+labels[i.take]:'')+'：'+(causes[i.code]??'未符合本练习。'))));
 if(gradeResult.pass&&mode==='guide'){passed=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
function cancelRestore(){if(restoreFrame)cancelAnimationFrame(restoreFrame);restoreFrame=0;}
const leave=()=>{cancelRestore();if(outOfView)return;const notice=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(notice);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();cancelRestore();restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(!outOfView&&!document.hidden)reflect();});});
presentation();settings();
