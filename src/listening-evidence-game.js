import { CASES, VIEWS, OPTIONS, compare, summarize, evaluate, percentage, stimulusPlan } from './listening-evidence-model.js';
import { createEvidenceScene } from './listening-evidence-scene.js';

const by=k=>document.querySelector('#le-'+k);
const figure=value=>percentage(value).toFixed(1)+'%';
const room=()=>CASES[current];
const label=(key)=>VIEWS[key].title;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
let current='guide',view='aggregate',weight=.5,captures={};
let ctx,playing=null,audioToken=0;
const canvas=by('canvas'),scene=createEvidenceScene(canvas,selectView),report=by('form');
const viewButtons=new Map();
const mediaButtons=[...document.querySelectorAll('[data-hear]')];
canvas.hidden=!scene;by('fallback').hidden=!!scene;
function selectView(id){
  if(!room().views.includes(id))return;
  view=id;renderComparison();
}
function renderComparison(){
  const set=room(),res=compare(set,view,weight);
  for(const [id,button] of viewButtons)button.setAttribute('aria-pressed',String(view===id));
  by('adjust').hidden=view!=='weighted';
  by('weight-label').value=(weight*100)+'% 初学 · '+(100-weight*100)+'% 有训练';
  by('view-note').textContent=VIEWS[view].unit+'。'+res.note;
  const values=res.values.map(e=>{const box=el('div',e.label);box.append(el('strong',figure(e.value)));return box;});
  by('numbers').replaceChildren(...values);
  scene?.update({view,views:set.views,result:res});
}
function redrawCaptures(){
  const keys=Object.keys(captures);
  const items=keys.length?keys.map(key=>{
    const qualifier=key==='weighted'?' · 初学层 '+(captures[key]*100)+'%':'';
    return el('li',label(key)+qualifier+' / '+(room().views.indexOf(key)+1));
  }):[el('li','尚未附上比较视图')];
  by('captures').replaceChildren(...items);
}
function invalidate(){by('result').hidden=true;by('result').removeAttribute('data-pass');}
function setRoom(key){
  current=key;view='aggregate';weight=.5;captures={};report.reset();stopAudio('无需麦克风。可静音完成。');invalidate();
  const data=room(),isGuide=key==='guide';
  for(const [id] of Object.entries(CASES))by(id).setAttribute('aria-pressed',String(id===key));
  by('dispatch').textContent=data.dispatch;by('report-title').textContent=data.title;by('task').textContent=data.task;
  by('coach').textContent=data.coach;by('provenance').textContent=data.provenance;by('metric').textContent=data.metric;by('stimulus').textContent=data.stimulus;
  by('guide-fields').hidden=!isGuide;by('held-fields').hidden=isGuide;
  by('guide-fields').disabled=!isGuide;by('held-fields').disabled=isGuide;
  by('weight').value='50';by('pin-status').textContent='';
  const prompt=el('option','选择报告中保留的限制');
  prompt.value='';by('claim').replaceChildren(prompt,...OPTIONS[key].map(([id,name])=>{const item=el('option',name);item.value=id;return item;}));
  viewButtons.clear();
  by('views').replaceChildren(...data.views.map((id)=>{
    const button=el('button',label(id));button.type='button';button.dataset.view=id;
    button.addEventListener('click',()=>selectView(id));viewButtons.set(id,button);return button;
  }));
  const {layers,total}=summarize(data);
  by('table').querySelector('tbody').replaceChildren(...[...layers,{name:'合计',...total}].flatMap(row=>['A','B'].map(arm=>{
    const tr=el('tr'),th=el('th',row.name+' · '+arm);th.scope='row';tr.append(th);
    for(const k of ['assigned','observed','hits','missing'])tr.append(el('td',row[arm][k]));
    return tr;
  })));
  renderComparison();redrawCaptures();
}
function stopAudio(message){
  audioToken++;
  if(playing){
    clearTimeout(playing.timer);
    for(const source of playing.sources)try{source.stop();}catch{}
    playing=null;
  }
  for(const b of mediaButtons)b.setAttribute('aria-pressed','false');
  by('audio-status').textContent=message;
}
async function playAudio(arm){
  stopAudio('正在打开试听…');
  const token=audioToken;
  try{
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)throw new Error('AudioContext unavailable');
    ctx??=new Audio();
    if(ctx.state!=='running')await ctx.resume();
    if(audioToken!==token)return;
    const plan=stimulusPlan(room(),arm),begin=ctx.currentTime+.035;
    const sources=[];playing={sources,timer:null};
    for(const n of plan.events){
      const osc=ctx.createOscillator(),gain=ctx.createGain(),now=begin+n.at,end=now+n.duration;
      osc.type=n.part==='target'?'triangle':'sine';
      osc.frequency.value=440*2**((n.midi-69)/12);
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(n.part==='timing'?.048:.16,now+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      osc.connect(gain);gain.connect(ctx.destination);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};sources.push(osc);osc.start(now);osc.stop(end+.008);
    }
    mediaButtons.find(b=>b.dataset.hear===arm)?.setAttribute('aria-pressed','true');
    by('audio-status').textContent='正在播放 '+arm+' 条件；听到的是原创演示，不是研究记录。';
    const completed=()=>{if(token!==audioToken)return;if(ctx.currentTime<begin+plan.duration){playing.timer=setTimeout(completed,90);return;}stopAudio(arm+' 条件已播放完成。不会改变报告分数。');};
    playing.timer=setTimeout(completed,(plan.duration+.045)*1000);
  }catch{
    if(audioToken===token)stopAudio('试听不可用。条件说明与原始计数仍可完成任务。');
  }
}
by('pin').addEventListener('click',()=>{
  captures[view]=view==='weighted'?weight:true;
  by('pin-status').textContent='已附上：'+label(view)+(view==='weighted'?'（初学层 '+weight*100+'%）':'')+'。';
  redrawCaptures();invalidate();
});
by('weight').addEventListener('input',()=>{weight=Number(by('weight').value)/100;renderComparison();});
report.addEventListener('input',invalidate);
for(const [id] of Object.entries(CASES))by(id).addEventListener('click',()=>{if(id!==current)setRoom(id);});
for(const b of mediaButtons)b.addEventListener('click',()=>playAudio(b.dataset.hear));
by('stop').addEventListener('click',()=>stopAudio('已停止试听。'));
by('clear').addEventListener('click',()=>setRoom(current));
report.addEventListener('submit',e=>{
  e.preventDefault();
  const result=evaluate(room(),{...Object.fromEntries(new FormData(report)),captures});
  const box=by('result'),h=el('h3',result.pass?'通过：这份报告可复核':'还不能交接：检查以下各项'),list=el('ul');
  for(const [key,r] of Object.entries(result.criteria)){
    const li=el('li',(r.pass?'通过 · ':'待核对 · ')+r.message);li.dataset.pass=String(r.pass);li.dataset.rule=key;list.append(li);
  }
  box.dataset.pass=String(result.pass);box.replaceChildren(h,list);box.hidden=false;
});
setRoom('guide');
