import { DISTRIBUTION_CASES, distributionEvidence, gradeDistribution } from './listening-distribution-model.js';

const groups=['a','b'];
const fields=['mean','tail','claim'];
const caseNames={guide:'引导 · 起音样本 I',transfer:'迁移 · 起音样本 II'};
const colors={
  a:{edge:'#bcebd9',face:'#447d78',top:'#89c7b8',side:'#355b60'},
  b:{edge:'#ffe3b3',face:'#876856',top:'#d2ad7e',side:'#654d46'},
};

function rackGeometry(width,height,entry) {
  const max=Math.max(entry.threshold,...entry.a,...entry.b);
  const at=(n,z,lift=0)=>{
    const scale=1/(1+z*.23);
    return [width*.5+(n/max-.5)*(width-46)*scale+(1-scale)*width*.072,
      height*.583-z*height*.259-lift*scale];
  };
  const racks=groups.map((group,i)=>{
    const z=i===0?.05:.93;
    const counts=new Map();
    const cubes=entry[group].map((value,index)=>{
      const stack=counts.get(value)??0;counts.set(value,stack+1);
      return {group,index,value,stack};
    });
    return {group,z,cubes};
  });
  const hits=groups.map((group,i)=>({
    group,x:width*(i===0?.26:.74),y:height-55,width:Math.min(186,Math.floor(width*.42)),height:50,
  }));
  return {width,height,max,at,racks,hits};
}

function polygon(c,points,fill,stroke,lineWidth=1) {
  c.beginPath();
  for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y);
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
}
function rail(c,points,ink,width=1,dash=[]) {
  c.beginPath();c.setLineDash(dash);
  for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y);
  c.strokeStyle=ink;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function caption(c,words,x,y,ink='#f5ede1',size=12,max=Infinity) {
  c.fillStyle=ink;c.font='700 '+size+'px system-ui,sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  if(Number.isFinite(max))c.fillText(words,x,y,Math.max(1,max));else c.fillText(words,x,y);
}
function drawCube(c,g,rack,cube,selected) {
  const {at,max,width}=g,{group,z}=rack,{value,index,stack}=cube;
  const t=colors[group],dx=Math.min(.31,(width-46)/(max*35)),dz=.043;
  const pitch=Math.min(17,Math.max(11,g.height*.044)),bottom=3+stack*pitch,top=bottom+pitch-2;
  const p=(x,y,d)=>at(value+x,z+d,y);
  const edge=selected?.group===group&&selected.index===index?'#fff3d1':t.edge;
  const strong=edge==='#fff3d1';
  const a=p(-dx,bottom,-dz),b=p(dx,bottom,-dz),v=p(dx,top,-dz),u=p(-dx,top,-dz),r=p(dx,top,dz),s=p(-dx,top,dz);
  polygon(c,[b,p(dx,bottom,dz),r,v],strong?t.face:t.side,edge,strong?2.5:1);
  polygon(c,[u,v,r,s],strong?'#f0d8a9':t.top,edge,strong?2.5:1);
  polygon(c,[a,b,v,u],strong?t.top:t.face,edge,strong?2.5:1);
  if(strong)rail(c,[at(value,z,bottom+pitch*.16),at(value,z,top-2)],'#16232e',1.6);
}
function drawStage(c,g,entry,raw,selection) {
  const {width:w,height:h,max,at,racks,hits}=g;
  const backdrop=c.createLinearGradient(0,0,0,h);
  backdrop.addColorStop(0,'#203a4b');backdrop.addColorStop(.58,'#263b47');backdrop.addColorStop(1,'#182733');
  c.fillStyle=backdrop;c.fillRect(0,0,w,h);
  const glow=c.createRadialGradient(w*.58,h*.30,8,w*.58,h*.30,Math.max(48,w*.53));
  glow.addColorStop(0,'#c9e5c925');glow.addColorStop(1,'#c9e5c900');
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  polygon(c,[at(-.18,1.42),at(max+.18,1.42),at(max+.26,-.14),at(-.26,-.14)],'#304a54','#739394');
  for(let n=0;n<=max;n+=1)rail(c,[at(n,1.42),at(n,-.14)],'#6c879076');
  for(const z of [.34,.67,1.21])rail(c,[at(-.12,z),at(max+.12,z)],'#8eaba450');
  if(raw){
    const d=entry.threshold;
    polygon(c,[at(d,1.42),at(max+.18,1.42),at(max+.22,-.14),at(d,-.14)],'#e6c69a20');
    const [fx,fy]=at(d,1.31,24);
    rail(c,[at(d,1.31),at(d,-.16)],'#f3db9a',2,[5,3]);
    rail(c,[at(d,1.31),at(d,1.31,24)],'#f3db9a',1.5);
    caption(c,'≥ '+d+' ms',fx,fy-9,'#ffe3a4',12,74);
  }
  for(const rack of [...racks].reverse()){
    const {group,z,cubes}=rack,t=colors[group];
    const a=at(-.20,z+.10),b=at(max+.2,z+.10),d=at(max+.2,z-.10),e=at(-.20,z-.10);
    polygon(c,[e,d,[d[0],d[1]+7],[e[0],e[1]+7]],'#1d3038',t.edge,.8);
    polygon(c,[a,b,d,e],t.side,t.edge,.85);
    for(let n=0;n<=max;n++)rail(c,[at(n,z+.06),at(n,z-.06)],'#c1dddd74');
    if(raw)for(const cube of cubes)drawCube(c,g,rack,cube,selection);
    const label=at(0,z-.03);
    caption(c,group.toUpperCase(),Math.max(12,label[0]-15),label[1]+4,t.edge,13,18);
  }
  if(raw){
    for(let n=0;n<=max;n++){const [x,y]=at(n,-.16);caption(c,String(n),x,y+11,'#ebe8dc',10);}
    caption(c,'绝对起音偏差 / ms',w*.5,h*.697+5,'#e7eee9',11,w-12);
    for(const hit of hits){
      const {group,x,y,width,height}=hit,t=colors[group];
      const selected=selection?.group===group;
      const left=x-width*.5,right=x+width*.5,top=y-height*.40,bottom=y+height*.38;
      polygon(c,[[left,top],[right,top],[right-4,top-5],[left+4,top-5]],t.top,t.edge);
      polygon(c,[[left,bottom],[right,bottom],[right,bottom+4],[left,bottom+4]],'#1b2a32',t.edge);
      polygon(c,[[left,top],[right,top],[right,bottom],[left,bottom]],selected?t.face:t.side,t.edge,selected?2:1);
      caption(c,group.toUpperCase()+' 组取证',x,y-1,'#fff4de',12,width-8);
    }
  }else{
    caption(c,'原始架封存 · 先比摘要',w*.5,h*.70,'#fff2d7',13,w-18);
    caption(c,'展开后才能查看逐条误差和界线',w*.5,h*.79,'#d8e6e1',11,w-18);
  }
  caption(c,raw?'分布已展开 / 点击取证台轮查':'仅展示摘要 / 未展开分布',w*.5,21,'#fff4df',13,w-16);
}

export function mountListeningDistribution(root,host) {
  host.innerHTML=`
    <p class="ld-kicker">RESEARCH ANNEX / DISTRIBUTION</p>
    <h2>同均值分布台</h2>
    <p>两份资料各有六条绝对起音偏差，单位为毫秒。先读均值，再展开原始架；隔着界线数一遍，最后决定这些证据能支持什么结论。</p>
    <p class="ld-note">两组数字是为练习编写的模拟记录，不是录音、真人观察或训练结果。界线由本案预先给定，不是实际演奏的质量标准。</p>
    <div class="ld-actions" role="group" aria-label="选择误差档案">
      <button type="button" id="ld-guide" aria-pressed="true">${caseNames.guide}</button>
      <button type="button" id="ld-transfer" aria-pressed="false">${caseNames.transfer}</button>
    </div>
    <section class="ld-summary" aria-labelledby="ld-summary-title">
      <h3 id="ld-summary-title">封面摘要</h3>
      <div class="ld-cards" id="ld-summary-numbers"></div>
      <p id="ld-threshold"></p>
      <button type="button" id="ld-reveal" aria-pressed="false" aria-controls="ld-observations">展开逐条记录与界线</button>
    </section>
    <div class="ld-board">
      <section class="ld-stage" aria-labelledby="ld-stage-title">
        <h3 id="ld-stage-title">立体证据架</h3>
        <canvas id="ld-map" aria-hidden="true"></canvas>
        <p id="ld-map-help" class="ld-note">横向对准毫秒格，每块代表一条记录；同值叠放。展开后点 A / B 取证台轮查，也可在表中直取任一条。</p>
        <p id="ld-fallback" class="ld-note" hidden>图形不可用。展开后的逐记录表提供同样的样本位置、阈值与取证操作。</p>
        <p id="ld-inspection" class="ld-inspection" role="status" aria-atomic="true">请先展开原始记录。</p>
      </section>
      <form id="ld-draft" aria-labelledby="ld-draft-title">
        <h3 id="ld-draft-title">写入三条核验意见</h3>
        <label for="ld-mean">两组均值如何比较？</label>
        <select id="ld-mean"><option value="">请选择</option><option value="same">两组均值相同</option><option value="a">A 组均值更大</option><option value="b">B 组均值更大</option></select>
        <label for="ld-tail">达到或超过预设界线的记录，哪组更多？</label>
        <select id="ld-tail"><option value="">请选择</option><option value="same">两组条数相同</option><option value="a">A 组条数更多</option><option value="b">B 组条数更多</option></select>
        <label for="ld-claim">哪项结论由档案支持？</label>
        <select id="ld-claim"><option value="">请选择</option><option value="sample">只报告这两组模拟记录的比较</option><option value="population">推定一般演奏者也如此</option><option value="causal">认定训练造成两组差异</option></select>
        <p class="ld-note" id="ld-grade-help">展开逐条记录并填写三项后，才可验收。</p>
        <button type="submit" id="ld-check" disabled aria-describedby="ld-grade-help">验收核验意见</button>
        <div id="ld-result" hidden></div>
        <p id="ld-announcement" class="ld-sr" role="status" aria-atomic="true"></p>
      </form>
    </div>
    <section id="ld-observations" aria-labelledby="ld-observations-title" hidden>
      <h3 id="ld-observations-title">逐记录表</h3>
      <table>
        <caption>每组编号仅供取证。同行摆放不表示配对或同一个人。数达到或超过界线的记录，等于界线也计入。</caption>
        <thead><tr><th scope="col">记录号</th><th scope="col">A 组</th><th scope="col">B 组</th></tr></thead>
        <tbody id="ld-rows"></tbody>
      </table>
    </section>
    <p class="ld-note">方法参考：<a href="https://itl.nist.gov/div898/handbook/eda/section1/eda16.htm">NIST · 用图形补足摘要</a>。这里的数字是原创练习，不使用该资料的示例数据。</p>`;
  const get=id=>host.querySelector('#ld-'+id);
  const element=(tag,text)=>{
    const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;
  };
  const canvas=get('map'),media=window.matchMedia('(forced-colors: active)');
  let entry=DISTRIBUTION_CASES[0],raw=false,selection=null,context=null,geometry=null,press=null;
  try{context=canvas.getContext('2d',{alpha:false});}catch{/* Use the native table. */}
  let inputs=Object.fromEntries(fields.map(key=>[key,get(key)])),recordButtons=[];
  const readDraft=()=>Object.fromEntries(fields.map(key=>[key,inputs[key].value]));
  const canCheck=()=>raw&&fields.every(key=>inputs[key].value);
  function clearResult(){
    const panel=get('result');panel.hidden=true;panel.replaceChildren();delete panel.dataset.state;
    get('announcement').textContent='';
    get('check').disabled=!canCheck();
  }
  function summary(){
    const ev=distributionEvidence(entry.id);
    get('summary-numbers').replaceChildren(...groups.map(group=>{
      const card=element('div');card.dataset.ldSummary=group;
      card.append(element('strong',group.toUpperCase()+' 组'),
        element('span',entry[group].length+' 条 · 均值 '+ev[group].mean+' ms'));
      return card;
    }));
    get('threshold').textContent='预设界线：绝对起音偏差 ≥ '+entry.threshold+' ms（等于也计入）。';
  }
  function present(){
    const fallback=media.matches||!context;
    canvas.dataset.renderer=fallback?'native-fallback':'perspective';
    canvas.hidden=fallback;get('fallback').hidden=!fallback;get('map-help').hidden=fallback;
    if(fallback||!root.open){geometry=null;press=null;delete canvas.dataset.ldHits;return;}
    const rect=canvas.getBoundingClientRect(),width=rect.width,height=rect.height;
    if(width<1||height<1){geometry=null;press=null;delete canvas.dataset.ldHits;return;}
    const ratio=Math.min(2,Math.max(1,window.devicePixelRatio||1),1800/width);
    const W=Math.max(1,Math.round(width*ratio)),H=Math.max(1,Math.round(height*ratio));
    if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
    context.setTransform(W/width,0,0,H/height,0,0);
    if(!geometry||geometry.width!==width||geometry.height!==height){
      geometry=rackGeometry(width,height,entry);press=null;
    }
    drawStage(context,geometry,entry,raw,selection);
    if(raw)canvas.dataset.ldHits=JSON.stringify(geometry.hits);
    else delete canvas.dataset.ldHits;
  }
  function choose(group,index){
    if(!raw||!groups.includes(group)||!Number.isInteger(index)||index<0||index>=entry[group].length)return;
    selection={group,index};const value=entry[group][index];
    get('inspection').textContent=group.toUpperCase()+' 组第 '+(index+1)+' 条：'+value+' ms。'+
      (value===entry.threshold?'正好在预设界线上，计入。':value>entry.threshold?'高于预设界线，计入。':'低于预设界线，不计入。');
    for(const button of recordButtons)button.setAttribute('aria-pressed',String(
      button.dataset.ldGroup===group&&Number(button.dataset.ldIndex)===index));
    present();
  }
  function populate(){
    recordButtons=[];
    const rows=entry.a.map((_,index)=>{
      const tr=element('tr');
      const th=element('th',String(index+1));th.scope='row';tr.append(th);
      for(const group of groups){
        const td=element('td'),value=entry[group][index],btn=element('button',value+' ms');
        btn.type='button';btn.dataset.ldGroup=group;btn.dataset.ldIndex=String(index);
        btn.setAttribute('aria-label',group.toUpperCase()+' 组第 '+(index+1)+' 条，'+value+' 毫秒');
        btn.setAttribute('aria-pressed','false');
        btn.addEventListener('click',()=>choose(group,index));
        td.append(btn);tr.append(td);recordButtons.push(btn);
      }
      return tr;
    });
    get('rows').replaceChildren(...rows);
  }
  function evidence(open){
    raw=open;selection=null;press=null;
    if(raw)populate();else{get('rows').replaceChildren();recordButtons=[];}
    get('observations').hidden=!raw;
    get('reveal').setAttribute('aria-pressed',String(raw));
    get('reveal').textContent=raw?'收回逐条记录':'展开逐条记录与界线';
    get('inspection').textContent=raw?'记录与界线已展示。可以点取证台或逐记录表。':'请先展开原始记录。';
    clearResult();present();
  }
  function changeCase(id){
    const next=DISTRIBUTION_CASES.find(item=>item.id===id);
    if(!next||next===entry)return;
    entry=next;geometry=null;
    for(const input of Object.values(inputs))input.value='';
    for(const name of Object.keys(caseNames))get(name).setAttribute('aria-pressed',String(name===id));
    summary();evidence(false);
  }
  for(const name of Object.keys(caseNames))get(name).addEventListener('click',()=>changeCase(name));
  get('reveal').addEventListener('click',()=>evidence(!raw));
  for(const input of Object.values(inputs))input.addEventListener('change',clearResult);
  get('draft').addEventListener('submit',event=>{
    event.preventDefault();if(!canCheck())return;
    const audit=gradeDistribution(entry.id,readDraft()),ev=distributionEvidence(entry.id);
    const notes={
      mean:'A、B 组均各有 '+entry.a.length+' 条，均值分别为 '+ev.a.mean+'、'+ev.b.mean+' ms。',
      tail:'按 ≥ '+entry.threshold+' ms 计入：A 组 '+ev.a.count+' 条，B 组 '+ev.b.count+' 条。',
      claim:'本案只能比较这两组模拟记录，不能推断人群或训练因果。',
    };
    const titles={mean:'均值比较',tail:'界线计数',claim:'结论边界'};
    const panel=get('result'),list=element('ul');
    for(const key of fields){
      const li=element('li',titles[key]+' · '+(audit[key]?'正确。':'请复核。')+notes[key]);
      li.dataset.field=key;li.dataset.pass=String(audit[key]);list.append(li);
    }
    const heading=audit.passed?'三项均符合本案证据。':'部分意见需要复核。';
    panel.dataset.state=audit.passed?'pass':'retry';panel.replaceChildren(element('strong',heading),list);panel.hidden=false;
    get('announcement').textContent=heading+' '+[...list.children].map(item=>item.textContent).join(' ');
  });
  const position=event=>{
    const rect=canvas.getBoundingClientRect();return {rect,x:event.clientX-rect.left,y:event.clientY-rect.top};
  };
  const hitAt=(x,y)=>geometry?.hits.find(hit=>Math.abs(x-hit.x)<=hit.width/2&&Math.abs(y-hit.y)<=hit.height/2);
  function current(point){return geometry&&point.rect.width===geometry.width&&point.rect.height===geometry.height;}
  canvas.addEventListener('pointerdown',event=>{
    if(!root.open||!raw||canvas.hidden||event.button!==0||event.isPrimary===false){press=null;return;}
    const point=position(event),hit=current(point)&&hitAt(point.x,point.y);
    press=hit?{id:event.pointerId,group:hit.group,x:point.x,y:point.y,geometry}:null;
  });
  canvas.addEventListener('pointerup',event=>{
    const prior=press;press=null;
    if(!root.open||!raw||canvas.hidden||event.button!==0||event.isPrimary===false||
      !prior||prior.id!==event.pointerId||prior.geometry!==geometry)return;
    const point=position(event);
    if(!current(point)||Math.hypot(point.x-prior.x,point.y-prior.y)>12||hitAt(point.x,point.y)?.group!==prior.group)return;
    const group=prior.group,index=selection?.group===group?(selection.index+1)%entry[group].length:0;
    choose(group,index);
  });
  canvas.addEventListener('pointercancel',()=>{press=null;});
  canvas.addEventListener('pointerleave',()=>{press=null;});
  root.addEventListener('toggle',present);
  media.addEventListener?.('change',present);
  if(typeof ResizeObserver==='function')new ResizeObserver(present).observe(canvas);
  else window.addEventListener('resize',present);
  summary();evidence(false);
}
