import {FIELD_COMPARISON_CASES,createFieldComparisonDraft,gradeFieldComparison,renderFieldRecord} from './field-comparison-model.js';

const byId=name=>document.getElementById('fc-'+name);
const letters='abcd', roundIds=['guide','transfer'], claimIds=['local','causal','generalized'];
const sceneOrder={guide:[3,0,1,2],transfer:[2,1,0,3]};
const rounds=Object.fromEntries(roundIds.map(id=>[id,{
  draft:createFieldComparisonDraft(),inspect:FIELD_COMPARISON_CASES[id].records[0].id,
  pending:null,attempts:0,first:null,receipt:null,heard:new Set(),
}]));
const descriptions={
  guide:{axis:'房间',held:'演奏者',note:'第三音',index:2,
    local:'本案两组满足条件的合成片段中，第三音的起音位置均有差别。',
    causal:'已经证实房间的材质造成了第三音起音的改变。',
    generalized:'可以据此断定其他演奏者在类似房间也会出现相同的起音变化。'},
  transfer:{axis:'演奏者',held:'房间',note:'第二音',index:1,
    local:'本案两组满足条件的合成片段中，第二音的起音位置均有差别。',
    causal:'已经证实更换演奏者造成了第二音起音的改变。',
    generalized:'可以据此断定这两位演奏者在其他曲目也有同样的起音差别。'},
};
const stage=byId('stage'), projection=byId('projection'), forced=matchMedia('(forced-colors: active)');
let currentId='guide', ctx2d=null, geometry=[];
let context=null, audioSource=null, token=0, audioState='idle', audioRecord='';
try { ctx2d=stage.getContext('2d'); } catch { /* Native interaction remains complete. */ }
const current=()=>rounds[currentId], item=()=>FIELD_COMPARISON_CASES[currentId];
const findRecord=id=>item().records.find(record=>record.id===id);
const letter=id=>id?id.slice(-1).toUpperCase():'';
const isPlaying=()=>audioState==='loading'||audioState==='playing';
const isPair=pair=>Boolean(pair[0]&&pair[1]);
const set=(node,copy)=>{if(node.textContent!==copy)node.textContent=copy;};
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));

function audioStatus(state,id,copy) {
  audioState=state;audioRecord=id||'';
  Object.assign(byId('playback').dataset,{state,record:audioRecord});
  set(byId('playback'),copy);
  pressed(byId('listen'),isPlaying());
  byId('stop').disabled=!isPlaying();
  draw();
}
function disposeSource(stop=true) {
  const prior=audioSource;audioSource=null;
  if(!prior)return;
  prior.onended=null;
  if(stop)try { prior.stop(); } catch { /* Source may not have started. */ }
  try { prior.disconnect(); } catch { /* Already disconnected. */ }
}
function recoverAudioFocus() {
  if(document.activeElement===byId('stop'))byId('listen').focus({preventScroll:true});
}
function stopPlayback(copy,restore=false) {
  ++token;
  disposeSource();
  if(!isPlaying())return false;
  if(restore)recoverAudioFocus();
  audioStatus('stopped',audioRecord,copy);
  return true;
}
async function listen() {
  const id=current().inspect, roundId=currentId, version=++token;
  disposeSource();
  audioStatus('loading',id,'正在准备记录 '+letter(id)+'。');
  try {
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context)throw new Error('AudioContext unavailable');
    if(!context||context.state==='closed') {
      context=new Context();
      context.addEventListener('statechange',event=>{
        if(event.target===context&&audioState==='playing'&&context.state!=='running')
          stopPlayback('音频时钟已中断，未记为试听完成。',true);
      });
    }
    if(context.state!=='running')await context.resume();
    if(version!==token||roundId!==currentId||id!==current().inspect)return;
    if(context.state!=='running')throw new Error('AudioContext did not resume');
    const source=context.createBufferSource();
    audioSource=source;
    source.buffer=renderFieldRecord(context,roundId,id);
    source.connect(context.destination);
    source.onended=()=>{
      if(version!==token||audioSource!==source||roundId!==currentId)return;
      disposeSource(false);recoverAudioFocus();current().heard.add(id);
      renderRecord();
      audioStatus('complete',id,'记录 '+letter(id)+' 已自然播完。试听与工单判分分别记录。');
    };
    source.start();
    audioStatus('playing',id,'正在试听记录 '+letter(id)+'。');
  } catch {
    if(version!==token)return;
    disposeSource();recoverAudioFocus();byId('timing').open=true;
    audioStatus('unavailable',id,'音频无法播放，可查看下方的起音记录；未记为试听完成。');
  }
}

function drawCard(g,x,y,w,h,{fill,stroke,selected,pending,id,suffix}) {
  g.shadowOffsetY=5;g.shadowBlur=8;g.shadowColor='#050d0c';
  g.fillStyle='#101d1c';
  g.beginPath();g.moveTo(x-w/2,y+h/2-2);g.lineTo(x+w/2,y+h/2-2);
  g.lineTo(x+w/2-6,y+h/2+10);g.lineTo(x-w/2+6,y+h/2+10);g.closePath();g.fill();
  g.shadowOffsetY=0;g.shadowBlur=0;
  const tint=g.createLinearGradient(0,y-h/2,0,y+h/2);
  tint.addColorStop(0,fill);tint.addColorStop(1,selected?'#294b3a':'#1e3533');
  g.fillStyle=tint;g.strokeStyle=stroke;g.lineWidth=selected||pending?2.5:1;
  g.beginPath();g.roundRect(x-w/2,y-h/2,w,h,8);g.fill();g.stroke();
  g.strokeStyle=pending?'#ffd59b':'#789a8e';g.lineWidth=1;
  for(const sx of [-1,1]){
    g.beginPath();g.arc(x+sx*(w/2-9),y-h/2+7,1.8,0,2*Math.PI);g.stroke();
  }
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f1fbf5';
  g.font='750 '+Math.min(25,Math.max(19,w*.27))+'px system-ui';g.fillText(letter(id),x,y-5);
  g.font='700 10px system-ui';g.fillStyle=pending?'#ffe1ad':'#bfd9cc';g.fillText(suffix,x,y+17);
}

function draw() {
  const boxWidth=projection.clientWidth;
  if(!ctx2d||forced.matches||boxWidth<200) {
    geometry=[];stage.hidden=true;byId('fallback').hidden=false;
    for(const key of [...letters,'width','height'])delete projection.dataset['hit'+key[0].toUpperCase()+key.slice(1)];
    return;
  }
  stage.hidden=false;byId('fallback').hidden=true;
  const w=stage.clientWidth,h=stage.clientHeight;
  if(w<1||h<1)return;
  const dpr=Math.min(devicePixelRatio||1,2);
  if(stage.width!==Math.round(w*dpr))stage.width=Math.round(w*dpr);
  if(stage.height!==Math.round(h*dpr))stage.height=Math.round(h*dpr);
  const g=ctx2d;
  try {
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#0b1b20');sky.addColorStop(.47,'#173135');sky.addColorStop(1,'#0d201f');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    const glow=g.createRadialGradient(w*.5,h*.09,0,w*.5,h*.09,w*.66);
    glow.addColorStop(0,'#70977357');glow.addColorStop(1,'#38494300');
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    // Portal and floor belong to the same vanishing point; cards are anchored
    // to two depth levels and links are laid as conduits across the deck.
    g.fillStyle='#172627';g.beginPath();g.moveTo(.31*w,.17*h);g.lineTo(.69*w,.17*h);
    g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.fill();
    g.lineWidth=1;g.strokeStyle='#547568';
    for(let j=0;j<8;j++){
      const t=j/7;g.beginPath();g.moveTo(w*(.31+.38*t),.17*h);g.lineTo(w*t,h);g.stroke();
    }
    for(const t of [.24,.33,.47,.63,.82,.97]){
      const edge=w*.31*(1-t);g.beginPath();g.moveTo(edge,h*(.17+.83*t));g.lineTo(w-edge,h*(.17+.83*t));g.stroke();
    }
    g.fillStyle='#284842';g.fillRect(w*.30,.17*h,w*.4,2);
    g.fillStyle='#b6d7c8';g.font='650 10px system-ui';g.textAlign='center';g.textBaseline='middle';
    g.fillText('F I E L D   A R C H I V E',w/2,h*.092);
    geometry=sceneOrder[currentId].map((recordIndex,pos)=>{
      const far=pos<2,dir=pos%2?1:-1;
      return {id:item().records[recordIndex].id,x:w*(.5+dir*(far?.225:.27)),y:h*(far?.36:.76),
        w:Math.min(far?111:140,Math.max(far?53:63,w*(far?.225:.26))),h:far?56:66};
    });
    for(const node of geometry)projection.dataset['hit'+letter(node.id)]=JSON.stringify([100*node.x/w,100*node.y/h]);
    projection.dataset.hitWidth=String(Math.min(...geometry.map(node=>node.w)));
    projection.dataset.hitHeight=String(Math.min(...geometry.map(node=>node.h)));
    const badges=[];
    current().draft.pairs.forEach((pair,index)=>{
      if(!isPair(pair))return;
      const [a,b]=pair.map(id=>geometry.find(node=>node.id===id));
      const color=index?'#ffcd8e':'#a9ead2';
      const lift=(index?1:-1)*10;
      // The curve is visible even when the chosen records are in the same row.
      const c={x:(a.x+b.x)/2,y:(a.y+b.y)/2+lift};
      const conduit=()=>{g.beginPath();g.moveTo(a.x,a.y+8);g.quadraticCurveTo(c.x,c.y,b.x,b.y+8);};
      conduit();g.lineWidth=9;g.strokeStyle='#0c1919';g.stroke();
      conduit();g.lineWidth=3.5;g.strokeStyle=color;g.stroke();
      // Prefer a central marker, but move along the actual link if another
      // marker or a plate would conceal it. This is not a correctness signal.
      const best=[.5,.42,.58,.34,.66,.26,.74].map(t=>{
        const u=1-t;
        const x=u*u*a.x+2*u*t*c.x+t*t*b.x;
        const y=u*u*(a.y+8)+2*u*t*c.y+t*t*(b.y+8);
        const nearestPlate=Math.min(...geometry.map(v=>Math.hypot(
          Math.max(0,Math.abs(x-v.x)-v.w/2),Math.max(0,Math.abs(y-v.y)-v.h/2))));
        const nearestBadge=Math.min(Infinity,...badges.map(v=>Math.hypot(x-v.x,y-v.y)));
        const score=Math.min(12,nearestPlate)+Math.min(23,nearestBadge)-Math.abs(t-.5);
        return {x,y,score,color,index};
      }).reduce((max,v)=>v.score>max.score?v:max);
      badges.push(best);
    });
    for(const {x,y,color,index} of badges){
      g.fillStyle='#122525';g.strokeStyle=color;g.lineWidth=1.5;g.beginPath();g.arc(x,y,9,0,2*Math.PI);g.fill();g.stroke();
      g.fillStyle=color;g.font='750 11px system-ui';g.fillText(String(index+1),x,y);
    }
    for(const node of geometry){
      const selected=node.id===current().inspect,pending=node.id===current().pending;
      const suffix=pending?'已固定':selected&&isPlaying()?'播放中':selected?'已检查':'录音盒';
      drawCard(g,node.x,node.y,node.w,node.h,{fill:selected?'#48775a':'#31514b',
        stroke:pending?'#ffd59b':selected?'#a9ead2':'#87a29a',selected,pending,id:node.id,suffix});
    }
  } catch {
    ctx2d=null;draw();
  }
}

function replaceTiming(record) {
  const tbody=byId('events');
  if(tbody.dataset.record===record.id)return;
  tbody.dataset.record=record.id;
  tbody.replaceChildren(...record.events.map((event,index)=>{
    const row=document.createElement('tr');
    for(const value of [index+1,event.onsetMs,event.durationMs]){
      const cell=document.createElement('td');cell.textContent=String(value);row.append(cell);
    }
    return row;
  }));
}
function renderRecord() {
  const {inspect,heard}=current(), record=findRecord(inspect);
  for(const key of letters)pressed(byId('inspect-'+key),letter(inspect).toLowerCase()===key);
  Object.assign(byId('record').dataset,{record:inspect,heard:String(heard.has(inspect))});
  set(byId('record-title'),'当前录音 · '+record.label);
  set(byId('heard'),'本案自然播完：'+heard.size+' / '+item().records.length+(heard.has(inspect)?' · 包括当前录音。':'。'));
  for(const key of ['performer','room','phrase','session','recorder'])set(byId(key),record[key]);
  replaceTiming(record);
}
function alignFeedback(r,grade) {
  const d=descriptions[currentId];
  if(!grade.comparison)return !grade.disjoint?'配对不独立：需要四份不同的记录。':
    '配对条件不符：第 '+grade.pairs.map((yes,i)=>yes?'':i+1).filter(Boolean).join('、')+
    ' 对应固定'+d.held+'，只改变'+d.axis+'。';
  return r.draft.pairs.map((pair,i)=>{
    const [a,b]=pair.map(findRecord),start=a.events[d.index].onsetMs,end=b.events[d.index].onsetMs;
    return '第 '+(i+1)+' 对 · '+letter(a.id)+' '+start+' ms → '+letter(b.id)+' '+end+' ms';
  }).join('；')+'（'+d.note+'）。两对均只改变'+d.axis+'。';
}
function renderReceipt() {
  const r=current(), {receipt,first}=r;
  Object.assign(byId('result').dataset,{state:receipt?(receipt.passed?'passed':'revise'):'unsubmitted',
    passed:receipt?String(receipt.passed):'',comparison:receipt?String(receipt.comparison):'',
    claim:receipt?String(receipt.claim):''});
  let copy='完成两条接线和范围判断后再核对。';
  if(receipt)copy='第 '+r.attempts+' 次 · '+alignFeedback(r,receipt)+' '+
    (receipt.claim?'范围正确：只描述本案观察。':'范围过宽：本案不能认定原因或推广结果。');
  set(byId('feedback'),copy);
  byId('first').hidden=!first;
  if(first)set(byId('first'),'首次核对 · 配对'+(first.comparison?'成立':'需修改')+
    ' · 范围'+(first.claim?'成立':'需修改')+'。重置草稿不会改变首次回执。');
}
function renderDraft(note) {
  const r=current(), full=r.draft.pairs.every(isPair);
  for(const i of [0,1]){
    const pair=r.draft.pairs[i], span=byId('pair-'+i), clear=byId('clear-pair-'+i);
    Object.assign(span.dataset,{first:pair[0]||'',second:pair[1]||''});
    set(span,'配对 '+(i+1)+' · '+(isPair(pair)?pair.map(letter).join(' ↔ '):'空'));
    clear.disabled=!isPair(pair);
  }
  for(const id of claimIds)pressed(byId('claim-'+id),r.draft.claim===id);
  byId('status').dataset.pending=r.pending||'';
  set(byId('status'),note??(full?'两条线路均已草拟。撤销一对即可更改。':
    r.pending?'已固定 '+letter(r.pending)+'。再选一份不同的录音为终点。':
    '当前检查记录 '+letter(r.inspect)+'。固定起点后，再选另一份录音为终点。'));
  set(byId('link'),full?'两条线路已接好':r.pending===r.inspect?'取消当前起点':r.pending?'以当前记录为终点':'把当前记录作为起点');
  byId('link').disabled=full;
  byId('review').disabled=!full||!r.draft.claim;
  renderReceipt();draw();
}
function inspect(id) {
  if(!findRecord(id)||current().inspect===id)return;
  const replaced=stopPlayback('已切换记录，先前试听没有记为完成。');
  current().inspect=id;
  if(!replaced)audioStatus('idle','','主动按下试听才播放。');
  renderRecord();renderDraft();
}
function setRound(id) {
  if(currentId!==id)stopPlayback('已换例，先前试听没有记为完成。');
  currentId=id;
  byId('main').dataset.case=id;
  for(const roundId of roundIds)pressed(byId('round-'+roundId),roundId===id);
  set(byId('case-title'),item().title);
  set(byId('goal'),item().goal);
  set(byId('constants'),'四份记录均为 '+item().phrase+' · '+item().session+' · '+item().recorder+'。');
  byId('hint').hidden=id!=='guide';
  byId('hint').open=false;
  byId('timing').open=false;
  for(const claim of claimIds)set(byId('claim-'+claim),descriptions[id][claim]);
  audioStatus('idle','','主动按下试听才播放。');
  renderRecord();renderDraft();
}
function link() {
  const r=current(), slot=r.draft.pairs.findIndex(pair=>!isPair(pair));
  if(slot<0)return;
  if(!r.pending){r.pending=r.inspect;renderDraft();return;}
  if(r.pending===r.inspect) {
    // Selecting the same card again cancels the pending end, rather than
    // creating an invalid link or trapping a keyboard-only user.
    r.pending=null;
    renderDraft('已取消未完成的接线。配对需要两份不同的记录。');
    return;
  }
  r.draft.pairs[slot]=[r.pending,r.inspect];r.pending=null;r.receipt=null;
  // Modifying the second line disables this button; move to the next logical
  // task only if the activator had keyboard focus.
  if(r.draft.pairs.every(isPair)&&document.activeElement===byId('link'))
    byId('claim-desk').focus({preventScroll:true});
  renderDraft('已接成第 '+(slot+1)+' 对：'+r.draft.pairs[slot].map(letter).join(' ↔ ')+'。');
}
function removePair(slot) {
  const r=current();
  if(!isPair(r.draft.pairs[slot]))return;
  r.draft.pairs[slot]=[null,null];r.pending=null;r.receipt=null;
  const restore=document.activeElement===byId('clear-pair-'+slot);
  renderDraft('已撤销第 '+(slot+1)+' 对。');
  if(restore)byId('link').focus({preventScroll:true});
}

for(const id of roundIds)byId('round-'+id).addEventListener('click',()=>{if(currentId!==id)setRound(id);});
for(const key of letters)byId('inspect-'+key).addEventListener('click',()=>inspect(item().records[letters.indexOf(key)].id));
for(const id of claimIds)byId('claim-'+id).addEventListener('click',()=>{
  const r=current();if(r.draft.claim===id)return;r.draft.claim=id;r.receipt=null;renderDraft();
});
for(const i of [0,1])byId('clear-pair-'+i).addEventListener('click',()=>removePair(i));
byId('link').addEventListener('click',link);
byId('listen').addEventListener('click',listen);
byId('stop').addEventListener('click',()=>stopPlayback('已手动停止，未记为试听完成。',true));
byId('review').addEventListener('click',()=>{
  const r=current();
  if(!r.draft.pairs.every(isPair)||!r.draft.claim)return;
  r.receipt=gradeFieldComparison(currentId,r.draft);r.attempts++;
  if(!r.first)r.first=r.receipt;
  renderDraft();
});
byId('reset-draft').addEventListener('click',()=>{
  const r=current();
  stopPlayback('已重置草稿，先前试听没有记为完成。');
  r.pending=null;r.draft=createFieldComparisonDraft();r.receipt=null;
  renderDraft('已重置当前草稿，保留首次核对和已经自然播完的记录。');
});
stage.addEventListener('click',event=>{
  const rect=stage.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
  const hit=geometry.find(node=>Math.abs(node.x-x)<=node.w/2&&Math.abs(node.y-y)<=node.h/2);
  if(hit)inspect(hit.id);
});
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(projection);
else addEventListener('resize',draw);
forced.addEventListener?.('change',draw);
addEventListener('pagehide',()=>stopPlayback('页面已离开，试听已中断。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopPlayback('页面不可见，试听已中断。');
});
setRound('guide');
