import {CASES, SOURCE, SCOPE, emptyDraft, grade, timeline} from './pickup-loop-model.js';
import {mountPickupLoop} from './pickup-loop-scene.js';

const root=document.getElementById('srp-pickup-loop');
if(root) mount(root);

function mount(root) {
  const $=id=>root.querySelector('#srp-pl-'+id);
  const text=(id,words)=>{$(id).textContent=words;};
  const el=(name,copy)=>{const node=document.createElement(name);if(copy!==undefined)node.textContent=copy;return node;};
  const placement=$('boundary'), cue=$('cue'), tail=$('tail'), canvas=$('canvas');
  const high=matchMedia('(forced-colors: active)');
  const noCanvas=new URLSearchParams(location.search).get('noCanvas')==='1';
  let current=CASES[0],draft=emptyDraft(),plan=null,scene=null,sceneAttempted=false;
  const options=(select,prompt,data)=>{
    select.replaceChildren(...[[null,prompt],...data].map(([id,label])=>{
      const opt=el('option',label);opt.value=id===null?'':String(id);return opt;
    }));
  };
  const countLabel=id=>!id?'未填':id.endsWith('-and')?'第 '+id[0]+' 拍后半':'第 '+id+' 拍起点';
  const numberSelect=select=>select.value===''?null:Number(select.value);
  const shortNames={boundary:'完整小节入口',closure:'回接用时',cue:'弱起数拍'};
  $('source').href=SOURCE.url;
  $('source').textContent=SOURCE.title;
  text('scope',SCOPE+' 预演不发声，也不测真人速度或击拍。');

  function renderScene(){
    if(!canvas.hidden)scene?.render({
      closureChoices:current.closureChoices, meterTicks:current.meterTicks,
      pickupTicks:current.pickupTicks, closure:draft.closure, plan,
    });
  }
  function clearResult(){
    delete $('result').dataset.passed;
    text('result','');
    $('feedback').replaceChildren();
  }
  function invalidate(){
    const output=$('trace');
    for(const key of ['reopenTick','reopenPhase','phaseShift','nextBodyTick','cyclePhase'])delete output.dataset[key];
    plan=null;
    text('trace','尚未预演。');
    clearResult();
    renderScene();
  }
  function renderScore(){
    const rows=Object.entries({pickup:'开头（到第一条小节线）',body:'第一个完整小节',closing:'反复前的尾段'})
      .map(([section,name])=>{
        const written=current.events.filter(e=>e.section===section);
        const tokens=written.map(e=>'●'+'━'.repeat(e.length-1)).join(' ');
        const syllables=written.map(e=>e.length+'格').join('、');
        const row=el('tr'), key=el('th',name), value=el('td');
        const visual=el('span',tokens);visual.className='srp-pl-notes';visual.setAttribute('aria-hidden','true');
        key.scope='row';value.append(visual,el('span','各音时值：'+syllables));
        if(section==='closing')value.append(el('strong', ' :‖ 到此重复，接回弱起'));
        row.append(key,value);
        return row;
      });
    $('score').tBodies[0].replaceChildren(...rows);
  }
  function reset(){
    draft=emptyDraft();
    placement.value=cue.value=tail.value='';
    text('selection','尚未选择尾段长度。');
    invalidate();
  }
  function setCase(next){
    current=next;
    for(const c of CASES){
      const button=$('case-'+c.id);button.textContent=c.title;
      button.setAttribute('aria-pressed',String(c===current));
    }
    text('prompt',current.prompt);
    options(placement,'请选择小节线位置',current.boundaryChoices.map(n=>[n,'已过 '+n+' 格']));
    options(cue,'请选择弱起数法',current.cueChoices.map(o=>[o.id,o.label]));
    options(tail,'请选择尾段格数',current.closureChoices.map(n=>[n,n+' 格']));
    renderScore();reset();
  }
  function setTail(closure){
    draft.closure=closure;
    tail.value=closure===null?'':String(closure);
    text('selection',closure===null?'尚未选择尾段长度。':'草稿尾段：'+closure+' 格。');
    invalidate();
  }
  function modes(){
    if(!root.open){
      canvas.hidden=true;$('fallback').hidden=true;scene?.cancel();return;
    }
    const use=!high.matches&&!noCanvas;
    if(use&&!sceneAttempted){sceneAttempted=true;scene=mountPickupLoop(canvas,setTail);}
    canvas.hidden=!use||!scene;$('fallback').hidden=!canvas.hidden;
    if(canvas.hidden)scene?.cancel();
    renderScene();
  }
  function preview(){
    if(draft.closure===null){text('trace','先为草稿选择尾段长度，再预演回接。');return;}
    const output=$('trace');
    plan=timeline(current.id,draft);
    const {reopenTick,reopenPhase,expectedReopenPhase,phaseShiftTicks,cyclePhase,nextBodyTick,tailDeltaTicks}=plan;
    Object.assign(output.dataset,{reopenTick,reopenPhase,phaseShift:phaseShiftTicks,cyclePhase,nextBodyTick});
    const padding=tailDeltaTicks>0?'尾段多等 '+tailDeltaTicks+' 格（不是谱上休止）。':
      tailDeltaTicks<0?'尾段会提前 '+(-tailDeltaTicks)+' 格折返。':'';
    const alignment=phaseShiftTicks===0?'与首轮入点的拍位对齐。':'与首轮入点不同，循环拍位偏移 '+phaseShiftTicks+' 格（按整小节取余）。';
    text('trace','已过 '+reopenTick+' 格折返：首轮拍位格 '+expectedReopenPhase+'，再入拍位格 '+reopenPhase+'（'+countLabel(plan.reopenCount)+'）。'+
      alignment+padding+'下一次印刷小节线在已过 '+nextBodyTick+' 格处。');
    renderScene();
  }
  $('preview').addEventListener('click',preview);
  $('check').addEventListener('click',()=>{
    const result=grade(current.id,draft);
    $('result').dataset.passed=String(result.passed);
    text('result',result.passed?'三项判断都与这张谱吻合。':'还有判断未与这张谱吻合。');
    $('feedback').replaceChildren(...Object.entries(result.checks).map(([key,ok])=>{
      const item=el('li',shortNames[key]+'：'+result.feedback[key]);item.dataset.check=key;
      item.dataset.passed=String(ok);return item;
    }));
  });
  for(const c of CASES)$('case-'+c.id).addEventListener('click',()=>{if(c!==current)setCase(c);});
  placement.addEventListener('change',()=>{draft.boundary=numberSelect(placement);invalidate();});
  cue.addEventListener('change',()=>{draft.cue=cue.value||null;invalidate();});
  tail.addEventListener('change',()=>setTail(numberSelect(tail)));
  $('reset').addEventListener('click',reset);
  root.addEventListener('toggle',modes);
  high.addEventListener('change',modes);
  setCase(current);modes();
}
