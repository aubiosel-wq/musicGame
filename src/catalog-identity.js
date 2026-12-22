import {CATALOG_CASES,createCatalogDraft,gradeCatalogIdentity} from './catalog-identity-model.js';
import {prepareSceneHitRegions} from './scene-hit-regions.js';

const $=id=>document.getElementById('ci-'+id);
const scene=$('stage');
const forced=matchMedia('(forced-colors: active)');
const cases=['guide','transfer'];
const axes=['work','recording'];
const options={
  work:[
    {id:'link-work',title:'关联已核作品',short:'关联作品',caption:'WORK LINK',color:'work'},
    {id:'hold',title:'作品待核',short:'作品待核',caption:'WORK HOLD',color:'hold'},
  ],
  recording:[
    {id:'keep-recording',title:'沿用已核录音标识',short:'沿用标识',caption:'SAME MASTER',color:'recording'},
    {id:'new-recording',title:'记作新录音',short:'另立录音',caption:'NEW MASTER',color:'recording'},
    {id:'hold',title:'录音待核',short:'录音待核',caption:'MASTER HOLD',color:'hold'},
  ],
};
const labels=Object.fromEntries(axes.map(axis=>[axis,Object.fromEntries(options[axis].map(a=>[a.id,a.title]))]));
const sets=Object.fromEntries(cases.map(id=>[id,{
  packet:CATALOG_CASES[id].items[0].id,draft:createCatalogDraft(id),result:null,first:null,
}]));
let caseId='guide', drawable=null, hitLayout=null, frame=0;
try{drawable=scene.getContext('2d');}catch{/* still use the original controls */}
const current=()=>sets[caseId];
const scenario=()=>CATALOG_CASES[caseId];
const item=()=>scenario().items.find(q=>q.id===current().packet);
const set=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const press=(node,active)=>node.setAttribute('aria-pressed',String(active));
const marker=result=>result?.passed?'pass':result?'retry':'idle';
const axisMarker=result=>result?'pass':'fail';
const indexLabel=i=>String(i+1).padStart(2,'0');

function makeButton(id,text,action){
  const button=document.createElement('button');button.type='button';button.id='ci-'+id;
  set(button,text);press(button,false);button.addEventListener('click',action);return button;
}
const optionButtons={};
for(const axis of axes){
  for(const opt of options[axis]){
    const id=axis+'-'+opt.id;
    const button=makeButton(id,opt.title,()=>write(axis,opt.id));
    button.dataset.channel=opt.color;
    $(axis+'-options').append(button);
    optionButtons[id]=button;
  }
}
let packetButtons=new Map(), ledgerRows=new Map();
function rebuild(){
  packetButtons=new Map();ledgerRows=new Map();
  const buttons=[],rows=[];
  for(const [i,packet] of scenario().items.entries()){
    const index=indexLabel(i);
    const button=makeButton('packet-'+packet.id,index+' · '+packet.file,()=>selectPacket(packet.id));
    packetButtons.set(packet.id,button);buttons.push(button);
    const row=document.createElement('tr'), head=document.createElement('th');
    const work=document.createElement('td'),recording=document.createElement('td');
    head.scope='row';set(head,index+' · '+packet.file);row.dataset.packet=packet.id;
    row.append(head,work,recording);rows.push(row);ledgerRows.set(packet.id,{row,work,recording});
  }
  $('packets').replaceChildren(...buttons);
  $('drafts').tBodies[0].replaceChildren(...rows);
}
function permitSubmit(){
  return scenario().items.every(({id})=>axes.every(axis=>current().draft[id][axis]!==null));
}
function update(){
  const state=current(), chosen=item();
  for(const id of cases)press($(id),id===caseId);
  $('main').dataset.case=caseId;
  $('main').dataset.packet=chosen.id;
  $('case-title').textContent=scenario().title;
  $('case-brief').textContent=scenario().brief;
  $('help').hidden=caseId!=='guide';
  set($('packet-title'),'凭条 '+indexLabel(scenario().items.indexOf(chosen))+' · '+chosen.title);
  set($('packet-file'),'来件：'+chosen.file);
  set($('work-evidence'),chosen.workEvidence);
  set($('recording-evidence'),chosen.recordingEvidence);
  for(const [id,button] of packetButtons)press(button,id===chosen.id);
  for(const [id,row] of ledgerRows){
    row.row.dataset.selected=String(id===chosen.id);
    for(const axis of axes){
      const value=state.draft[id][axis];
      row.row.dataset[axis]=value??'';
      set(row[axis],value===null?'未写':labels[axis][value]);
    }
  }
  for(const axis of axes)for(const {id} of options[axis])
    press(optionButtons[axis+'-'+id],state.draft[chosen.id][axis]===id);
  $('submit').disabled=!permitSubmit();
  updateReceipt();
  draw();
}
function updateReceipt(){
  const {result,first}=current(), box=$('receipt');
  box.dataset.state=marker(result);
  box.dataset.first=first?marker(first):'';
  box.dataset.work=result?axisMarker(result.work):'';
  box.dataset.recording=result?axisMarker(result.recording):'';
  $('explanation').hidden=!result;
  set($('feedback'),!result
    ?'每张凭条都需写两条路线；证据不够时要明确选「待核」。'
    :result.passed?'分流核对通过。标记为待核的项目仍未确认。'
    :'暂不入库。哪条轨道证据不够，请逐张复核。');
  $('first').hidden=!first;
  set($('first'),!first?'':first.passed?'首次核对：通过。':'首次核对：需调整。重写草稿不会改变这次记录。');
  const lines=(result?.items??[]).map(({id,work,recording},i)=>{
    const li=document.createElement('li'), packet=scenario().items.find(q=>q.id===id);
    set(li,indexLabel(i)+' · '+packet.file+'：作品 '+(work?'符合':'复核凭据')+'，录音 '+(recording?'符合':'复核来历')+'。');
    return li;
  });
  $('explanation').replaceChildren(...lines);
}
function selectPacket(id){
  const state=current();
  if(id===state.packet||!scenario().items.some(q=>q.id===id))return;
  state.packet=id;update();
}
function write(axis,value){
  const state=current(), row=state.draft[state.packet];
  if(!options[axis]?.some(o=>o.id===value)||row[axis]===value)return;
  row[axis]=value;state.result=null;update();
}
for(const id of cases)$(id).addEventListener('click',()=>{
  if(id===caseId)return;
  caseId=id;$('help').open=false;rebuild();update();
});
$('submit').addEventListener('click',()=>{
  if(!permitSubmit())return;
  const state=current();state.result=gradeCatalogIdentity(caseId,state.draft);state.first??=state.result;
  updateReceipt();
});
$('reset').addEventListener('click',()=>{
  const state=current();state.draft=createCatalogDraft(caseId);state.result=null;update();
});

const colors={
  packet:{edge:'#92afc6',top:'#53718a',face:'#233c50',shade:'#183042'},
  work:{edge:'#89dacb',top:'#4d8e84',face:'#264f4a',shade:'#173934'},
  recording:{edge:'#d3b4ee',top:'#7f69a2',face:'#423458',shade:'#2d2341'},
  hold:{edge:'#edc478',top:'#9c7544',face:'#513d29',shade:'#3b2a1b'},
};
function poly(g,points,fill,stroke){
  g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);
  g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.stroke();}
}
function rail(g,points,stroke,weight=1){
  g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);
  g.strokeStyle=stroke;g.lineWidth=weight;g.stroke();g.lineWidth=1;
}
function drawLabel(g,text,x,y,fill,font,align='left',limit=Infinity){
  g.font=font;g.textAlign=align;g.textBaseline='middle';g.fillStyle=fill;
  if(g.measureText(text).width>limit){
    const letters=Array.from(text);
    while(letters.length&&g.measureText(letters.join('')+'…').width>limit)letters.pop();
    text=letters.length?letters.join('')+'…':'';
  }
  g.fillText(text,x,y);
}
function drawBank(g,w,tone,y){
  const tall=65;
  poly(g,[[10,y],[w-16,y],[w-6,y+tall],[19,y+tall]],tone,'#4d6578');
  rail(g,[[19,y+tall],[w-6,y+tall],[w-12,y+tall+4],[22,y+tall+4]],'#9cb8cc');
}
function drawTile(g,t,selected){
  const {x,y,w,h,color,title,caption}=t,c=colors[color],l=x-w/2+2,r=x+w/2-6;
  const top=y-h/2+4,bottom=y+h/2-3,depth=4;
  poly(g,[[l,top],[l+depth,top-depth],[r+depth,top-depth],[r,top]],c.top,c.edge);
  poly(g,[[r,top],[r+depth,top-depth],[r+depth,bottom-depth],[r,bottom]],c.shade,c.edge);
  const face=g.createLinearGradient(0,top,0,bottom);
  face.addColorStop(0,selected?c.top:c.face);face.addColorStop(1,c.shade);
  poly(g,[[l,top],[r,top],[r,bottom],[l,bottom]],face,selected?'#fff4cf':c.edge);
  rail(g,[[l+4,bottom-5],[r-4,bottom-5]],selected?'#fff4cf':'#6a849b',selected?2.6:1);
  g.fillStyle=selected?'#fff4cf':c.edge;
  g.fillRect(l+4,top+5,3,3);
  const center=(l+r)/2;
  drawLabel(g,title,center,y-6,'#fff','750 12px system-ui','center',r-l-8);
  drawLabel(g,caption,center,y+10,selected?'#fff4cf':'#d6e2ee','700 8px system-ui','center',r-l-8);
}
function geometry(w,h){
  const tasks=[];
  const add=(choices,y,make)=>{
    const gap=8, margin=13, width=(w-margin*2-gap*(choices.length-1))/choices.length;
    for(const [i,c] of choices.entries())tasks.push({
      x:margin+width/2+i*(width+gap),y,w:width,h:48,...make(c,i),
    });
  };
  add(scenario().items,75,(d,i)=>({
    id:'packet-'+d.id,title:'凭条 '+indexLabel(i),caption:d.file,color:'packet',
    picked:current().packet===d.id,activate:()=>selectPacket(d.id),
  }));
  for(const [row,axis] of axes.entries()){
    add(options[axis],163+row*88,o=>({
      id:axis+'-'+o.id,title:o.short,caption:o.caption,color:o.color,
      picked:current().draft[current().packet][axis]===o.id,activate:()=>write(axis,o.id),
    }));
  }
  if(h<345||tasks.some(t=>t.w<44))return null;
  const publicTargets=tasks.map(({id,x,y,w,h})=>({id,x,y,w,h}));
  const regions=prepareSceneHitRegions(publicTargets,{width:w,height:h,origin:'center'});
  if(!regions||regions.overlaps.length)return null;
  return {w,h,regions,publicTargets,tasks,actions:new Map(tasks.map(t=>[t.id,t.activate]))};
}
function paint(g,layout){
  const {w,h,tasks}=layout;
  const scale=Math.min(devicePixelRatio||1,2.5),bw=Math.round(w*scale),bh=Math.round(h*scale);
  if(scene.width!==bw)scene.width=bw;
  if(scene.height!==bh)scene.height=bh;
  g.setTransform(bw/w,0,0,bh/h,0,0);
  const wall=g.createLinearGradient(0,0,0,h);
  wall.addColorStop(0,'#1b2b3c');wall.addColorStop(.76,'#162534');wall.addColorStop(1,'#111c26');
  g.fillStyle=wall;g.fillRect(0,0,w,h);
  for(let i=0;i<8;i++)rail(g,[[w/2,23],[w*(i/7),h]],'#30475b');
  for(const [title,y,tone] of [
    ['01 / 收件层 · DOCKETS',34,'#253e52'],
    ['02 / 作品架 · WORK',122,'#233d40'],
    ['03 / 母带库 · RECORDING',210,'#352d4a'],
  ]){
    drawBank(g,w,tone,y+11);
    drawLabel(g,title,14,y,'#ecf6ff','730 11px system-ui','left',w-28);
  }
  const incoming=tasks.find(t=>t.id==='packet-'+current().packet);
  for(const [i,axis] of axes.entries()){
    const selected=tasks.find(t=>t.id===axis+'-'+current().draft[current().packet][axis]);
    if(!selected)continue;
    const y=selected.y-25,bend=i?202:114,ink=colors[selected.color].edge;
    const x=incoming.x+(i?4:-4),head=i?110:104,gutter=w-(i?4:9);
    const path=[[x,99],[x,head],[gutter,head],[gutter,bend],[selected.x,bend],[selected.x,y]];
    // Route lamps represent only the draft. Separate rails preserve both traces
    // when the same packet is already assigned on both axes.
    rail(g,path,'#0b1219',3);
    rail(g,path,ink,1.7);
  }
  for(const tile of tasks)drawTile(g,tile,tile.picked);
  poly(g,[[11,311],[w-16,311],[w-8,343],[19,343]],'#382c21','#9e7d45');
  drawLabel(g,'待核湾 · HOLD BAY',22,322,'#ffe1a1','750 12px system-ui','left',w-35);
  drawLabel(g,'待核不等于已关联，也不等于新录音',22,336,'#fff0d4','650 10px system-ui','left',w-35);
}
function draw(){
  hitLayout=null;
  const canDraw=Boolean(drawable)&&!forced.matches;
  scene.hidden=!canDraw;
  const bounds=canDraw?scene.getBoundingClientRect():null;
  const layout=bounds?geometry(bounds.width,bounds.height):null;
  $('fallback').hidden=Boolean(layout);
  scene.hidden=!layout;
  if(!layout){scene.dataset.targets='[]';return;}
  paint(drawable,layout);
  hitLayout=layout;
  scene.dataset.targets=JSON.stringify(layout.publicTargets);
}
scene.addEventListener('click',event=>{
  if(!hitLayout||scene.hidden||forced.matches)return;
  const r=scene.getBoundingClientRect();
  if(r.width!==hitLayout.w||r.height!==hitLayout.h)return;
  const id=hitLayout.regions.pick(event.clientX-r.left,event.clientY-r.top);
  if(id!==null)hitLayout.actions.get(id)?.();
});
const queueDraw=()=>{
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
};
if(globalThis.ResizeObserver){
  const observer=new ResizeObserver(queueDraw);
  observer.observe(scene.parentElement);
  observer.observe(scene);
}else addEventListener('resize',queueDraw);
forced.addEventListener?.('change',queueDraw);
rebuild();update();
