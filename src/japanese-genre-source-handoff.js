import {getEvidenceCase,createEvidenceDraft,updateEvidenceDraft,gradeEvidenceDraft} from './japanese-genre-source-handoff-model.js';

const $=(id)=>document.getElementById('m360-'+id);
const make=(tag,text,id)=>{const el=document.createElement(tag);el.textContent=text;if(id)el.id='m360-'+id;return el;};
const claimButtons=$('rows'),stationButtons=$('stations'),world=$('world'),result=$('result');
let context=null;
try {context=world.getContext('2d');} catch {}
world.hidden=!context;
$('fallback').hidden=!!context;
const locations=[{x:.23,y:.31},{x:.77,y:.31},{x:.50,y:.70}];
const origin={x:.50,y:.47};
const caseIds=['guide','transfer','marks','lineups'];
const namedCases={marks:'越天楽',lineups:'八重衣'};
const drawers=Object.fromEntries(caseIds.map(id=>[id,createEvidenceDraft(id)]));
const receipts=new Map();
let active='guide', index=0, staged={...drawers.guide.rows.a}, latest=null;
const current=()=>getEvidenceCase(active);
const row=()=>current().rows[index];
const named=()=>Object.hasOwn(namedCases,active);
const stationIndex=()=>current().stations.findIndex(({id})=>id===staged.station);
const counts=()=>current().stations.map(({id})=>Object.values(drawers[active].rows).filter(r=>r.station===id&&r.card&&r.verdict).length);
const japaneseTerms=/(平調越天楽残楽三返|越天楽|篳篥|唱歌|三絃|米川敏子|井上道子|山口五郎|米川文子|富山清琴|川瀬順輔|八重衣|手事)/g;

function writeLabel(element,text){
  if(!named()){element.textContent=text;return;}
  element.replaceChildren(...text.split(japaneseTerms).map((part,i)=>{
    if(!(i%2))return document.createTextNode(part);
    const span=make('span',part);span.lang='ja';return span;
  }));
}

function draw(){
  if(!context)return;
  const width=Math.min(1440,Math.max(1,Math.round(world.clientWidth*Math.min(devicePixelRatio||1,2))));
  if(width!==world.width){world.width=width;world.height=Math.round(width*.6);}
  const c=context;c.setTransform(world.width/1000,0,0,world.height/600,0,0);
  c.fillStyle='#152831';c.fillRect(0,0,1000,600);
  const path=(points,fill,stroke,w=1)=>{
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.closePath();c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}
  };
  path([[138,128],[862,128],[976,537],[24,537]],'#253f46','#557279',4);
  for(let y=188;y<537;y+=58){const t=(y-128)/409;path([[138-114*t,y],[862+114*t,y]],null,'#36555b',2);}
  for(let x=220;x<900;x+=140)path([[x,128],[500+1.26*(x-500),537]],null,'#36555b',2);
  const selected=stationIndex();
  locations.forEach(({x,y},i)=>path([[500,282],[x*1000,y*600]],null,i===selected?'#ffcf7f':'#759396',i===selected?9:3));
  c.font='bold 44px system-ui';c.textAlign='center';c.textBaseline='middle';
  current().stations.forEach(({id},i)=>{
    const {x,y}=locations[i],xx=x*1000,yy=y*600,on=i===selected;
    path([[xx-112,yy-47],[xx+92,yy-47],[xx+115,yy+32],[xx-94,yy+32]],on?'#f6c47e':'#365e67',on?'#fff0c8':'#94bdbe',4);
    path([[xx-94,yy+32],[xx+115,yy+32],[xx+115,yy+58],[xx-94,yy+58]],on?'#9f6a3d':'#19333b');
    path([[xx-112,yy-47],[xx-94,yy+32],[xx-94,yy+58],[xx-112,yy-20]],on?'#bd8b50':'#30525b');
    c.fillStyle=on?'#2b221c':'#fff6e2';c.fillText(({score:'谱件',event:'表演',pair:'配对'})[id],xx,yy-4);
  });
  if(named()){
    counts().forEach((total,i)=>{
      const {x,y}=locations[i],cx=x*1000,cy=y*600+78;
      path([[cx-42,cy-13],[cx+42,cy-13],[cx+42,cy+13],[cx-42,cy+13]],'#172d35','#8baab0',2);
      c.font='bold 18px system-ui';c.fillStyle='#fff6e2';c.fillText('封签 '+total,cx,cy);
    });
  }
  const dst=locations[selected]??origin;
  const filed=drawers[active].rows[row().id];
  const placed=filed.station===staged.station&&filed.card===staged.card&&filed.verdict===staged.verdict&&!!staged.card;
  const progress=selected<0 ? 0 : (placed ? .87 : .42);
  const bx=(origin.x+(dst.x-origin.x)*progress)*1000, by=(origin.y+(dst.y-origin.y)*progress)*600;
  path([[bx-26,by-20],[bx+19,by-20],[bx+29,by+10],[bx-16,by+10]],placed?'#fff5d1':'#ffcf7f','#402b20',3);
  path([[bx-16,by+10],[bx+29,by+10],[bx+29,by+23],[bx-16,by+23]],'#98573b','#402b20',3);
  c.font='28px system-ui';c.fillStyle='#fff6e2';
  c.fillText(named()?'具名史料  /  '+namedCases[active]:'OVERTONE  /  SOURCE DISPATCH',500,69);
}

function options(control, list, blank){
  control.replaceChildren(...[{id:'',label:blank},...list].map(({id,label})=>{const e=make('option',label);e.value=id;return e;}));
}
function screen({rebuild=false}={}){
  const data=current();
  if(rebuild){
    $('case').closest('section').dataset.case=active;
    writeLabel($('case'),data.brief);
    for(const id of caseIds)$(id).setAttribute('aria-pressed',String(id===active));
    options($('card'),data.cards,'选一张证物');
    options($('station'),data.stations,'选一个工位');
    options($('verdict'),data.verdicts,'选一个裁定');
    claimButtons.replaceChildren(...data.rows.map(({label},i)=>{
      const b=make('button',label,'row-'+i);b.type='button';b.onclick=()=>selectRow(i);return b;
    }));
    stationButtons.replaceChildren(...data.stations.map(({id,label},i)=>{
      const b=make('button',label,'station-'+i);b.type='button';
      const {x,y}=locations[i];Object.assign(b.dataset,{x,y,station:id});
      b.onclick=()=>selectStation(id);return b;
    }));
    $('cards').replaceChildren(...data.cards.map(({label,recordId,detail,href,relatedHref,relatedLabel})=>{
      const item=make('li',''),a=make('a',label);a.href=href;a.rel='noopener noreferrer';a.target='_blank';
      writeLabel(a,label);
      const description='（'+recordId+'）：'+detail;
      if(named()){
        const caption=make('span','');writeLabel(caption,description);item.append(a,caption);
      }else item.append(a,document.createTextNode(description));
      if(relatedHref){const related=make('a','');writeLabel(related,relatedLabel??'另核同场节目单');related.href=relatedHref;related.rel='noopener noreferrer';related.target='_blank';item.append(document.createTextNode(' '),related);}
      return item;
    }));
  }
  const anchor=data.cards.find(({id})=>id===row().anchorCardId);
  writeLabel($('claim'),row().prompt+(anchor?'｜固定端：'+anchor.label+' ['+anchor.recordId+']':''));
  claimButtons.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  stationButtons.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===stationIndex())));
  for(const kind of ['station','card','verdict'])$(kind).value=staged[kind]??'';
  world.dataset.row=String(index);
  world.dataset.station=staged.station??'';
  const card=data.cards.find(({id})=>id===staged.card);
  writeLabel($('preview'),card?card.recordId+'：'+card.detail:'选一张证物查看馆件编号和摘记。');
  const showSource=Boolean(named()&&card?.href);
  $('source-jump').hidden=!showSource;
  if(showSource)$('source-link').href=card.href;
  else $('source-link').removeAttribute('href');
  $('file').disabled=!staged.card||!staged.station||!staged.verdict;
  const station=data.stations.find(({id})=>id===staged.station);
  $('route').textContent=station?'当前路线：'+station.label+'。封签后才写入案卷。':'待选归档工位。';
  $('board').hidden=!named();
  if(named()){
    const filed=counts();
    $('board').textContent='本卷已封签｜'+data.stations.map(({label},i)=>label+' '+filed[i]+' 件').join(' · ');
  }
  $('ledger').replaceChildren(...data.rows.map(({id,label},i)=>{
    const filed=drawers[active].rows[id], details=['card','station','verdict'].map((k)=>{
      const list=k==='card'?data.cards:k==='station'?data.stations:data.verdicts;
      return list.find(({id})=>id===filed[k])?.label;
    }).filter(Boolean).join(' / ');
    const checked=latest?.complete ? latest.rows[id] : null;
    const gaps=checked?Object.entries({card:'证物',station:'工位',verdict:'裁定'}).filter(([key])=>!checked[key]).map(([,name])=>name):[];
    const feedback=checked?(gaps.length?'待复核：'+gaps.join('、')+'。':checked.feedback):'';
    const item=make('li','');writeLabel(item,label+'：'+(details||'未归档')+(feedback?'。'+feedback:''));
    Object.assign(item.dataset,{row:i,card:filed.card??'',station:filed.station??'',verdict:filed.verdict??''});
    return item;
  }));
  draw();
}
function clearGrade({discard=true}={}){
  if(discard)receipts.delete(active);
  latest=null;result.textContent='';delete result.dataset.state;delete result.dataset.pass;
}
function showGrade(grade){
  latest=grade;
  result.dataset.state=grade.pass?'pass':grade.complete?'revise':'incomplete';
  result.dataset.pass=String(grade.pass);
  result.textContent=grade.pass?'案卷核对通过：只归档有证据的范围。':grade.complete?'有档案尚需修订。请复核下方证物、工位和裁定。':'先将三个主张分别归档，再核对。';
}
function enterFiled(){
  staged={...drawers[active].rows[row().id]};
  clearGrade({discard:false});
  if(receipts.has(active))showGrade(receipts.get(active));
}
function selectRow(i){index=i;enterFiled();screen();}
function selectStation(id){staged.station=id||null;clearGrade();screen();}
for(const id of caseIds)$(id).addEventListener('click',()=>{
  if(active===id)return;active=id;index=0;enterFiled();screen({rebuild:true});
});
for(const kind of ['card','verdict'])$(kind).addEventListener('change',()=>{
  staged[kind]=$(kind).value||null;clearGrade();screen();
});
$('station').addEventListener('change',()=>selectStation($('station').value));
$('file').addEventListener('click',()=>{
  const data=current();if(!staged.card||!staged.station||!staged.verdict)return;
  let draft=drawers[active];
  for(const kind of ['card','verdict','station'])draft=updateEvidenceDraft(draft,{row:row().id,kind,value:staged[kind]});
  drawers[active]=draft;
  clearGrade();screen();result.textContent='已送出：'+data.rows[index].label+'。';
});
$('check').addEventListener('click',()=>{
  const filed=drawers[active].rows[row().id];
  if(['card','station','verdict'].some(kind=>filed[kind]!==staged[kind])){
    clearGrade();result.dataset.state='incomplete';result.dataset.pass='false';
    result.textContent='当前编辑尚未送出。请先封签，再核对案卷。';screen();return;
  }
  const grade=gradeEvidenceDraft(drawers[active]);
  if(named()&&grade.complete)receipts.set(active,grade);
  showGrade(grade);
  screen();
});
world.addEventListener('click',(event)=>{
  const b=world.getBoundingClientRect();
  const x=(event.clientX-b.left)/b.width,y=(event.clientY-b.top)/b.height;
  const i=locations.findIndex((p)=>Math.abs(p.x-x)<=Math.max(.118,22/b.width)&&Math.abs(p.y-y)<=Math.max(.092,22/b.height));
  if(i<0)return;
  selectStation(current().stations[i].id);
});
screen({rebuild:true});
if(context&&typeof ResizeObserver==='function')new ResizeObserver(draw).observe(world);
