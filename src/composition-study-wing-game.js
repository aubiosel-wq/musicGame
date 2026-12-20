import {COMPOSITION_GALLERIES,COMPOSITION_STATES,readCompositionStudyWing,selectCompositionGallery} from './composition-study-wing-model.js';
import {projectCompositionStudyWing,hitCompositionStudyWing,drawCompositionStudyWing} from './composition-study-wing-scene.js';
const $=id=>document.getElementById('csw-'+id),label=id=>COMPOSITION_GALLERIES.find(g=>g.id===id)?.title;
const modes=matchMedia('(forced-colors: active)'),canvas=$('canvas'),menu=$('gallery');
let selected='structure',database=null,context,projection;
try{context=canvas.getContext('2d');}catch{/* Native course browsing remains available. */}
const text=(tag,value,klass)=>{
 const n=document.createElement(tag);n.textContent=value;if(klass)n.className=klass;return n;
};
function link(title,href){const a=text('a',title);a.href=href;return a;}
function renderScene(){
 canvas.hidden=!context||modes.matches;$('fallback').hidden=!canvas.hidden;
 if($('stage-keys'))$('stage-keys').hidden=canvas.hidden;
 if(canvas.hidden)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1280/w);
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 context.setTransform(dpr,0,0,dpr,0,0);
 projection=projectCompositionStudyWing(w,h,{selectedGallery:selected});
 drawCompositionStudyWing(context,projection,{selectedGallery:selected});
}
function rows(){
 $('selection').textContent=label(selected);
 if(!database)return;
 const slots=selectCompositionGallery(database,selected);
 $('evidence-list').replaceChildren(...slots.map(s=>{
  const row=document.createElement('li');row.dataset.slot=s.id;row.dataset.block=s.block;
  const officialCode=/^[A-Z]{2,5}-[0-9]{3}$/.test(s.code??'')?s.code:
   /^COND-[0-9]{3}-OR-COND-[0-9]{3}$/.test(s.code??'')?s.code.replace('-OR-',' / '):null;
  row.append(text('h3',[officialCode,s.title].filter(Boolean).join(' · ')));
  row.append(text('p',s.block==='major'?'作曲专业要求':'本专业另列的核心和通识要求','csw-block'));
  row.append(text('p',s.scopeNote));
  if(s.courseHref)row.append(link('Berklee 官方课程说明',s.courseHref));
  const acts=document.createElement('ul');
  for(const t of s.targets){
   const a=document.createElement('li');a.dataset.evidence=t.status;
   a.append(text('strong',COMPOSITION_STATES[t.status],'csw-evidence-badge'),text('p',t.action));
   if(t.preparationActivity){
    const activity=t.preparationActivity, note=text('p',activity.instruction);
    note.id='csw-graphic-score-route-note';
    const route=link(activity.label,activity.href);
    route.rel='noreferrer';
    route.dataset.activity=activity.activityId;
    route.setAttribute('aria-describedby',note.id);
    a.append(route,note);
   }
   a.append(text('p',t.limit,'csw-limit'));
   for(const e of t.evidence){
    const grouping=document.createElement('div');
    const roomLink=link('打开练习：'+e.title,e.href);roomLink.dataset.room=e.roomId;
    grouping.append(roomLink,text('p',e.criterion));a.append(grouping);
   }
   acts.append(a);
  }
  row.append(acts);return row;
 }));
}
function select(id){
 if(!label(id))return;
 selected=id;menu.value=id;rows();renderScene();
 $('status').textContent='已查看'+label(id)+'。没有打开教室，也不记录成绩。';
}
menu.addEventListener('change',()=>select(menu.value));
canvas.addEventListener('click',e=>{
 if(canvas.hidden||!projection)return;
 const r=canvas.getBoundingClientRect(),pick=hitCompositionStudyWing(projection,e.clientX-r.left,e.clientY-r.top);
 if(pick?.kind==='gallery')select(pick.value);
});
canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
 const i=COMPOSITION_GALLERIES.findIndex(g=>g.id===selected);
 const k=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowLeft'?2:1))%3;
 select(COMPOSITION_GALLERIES[k].id);
});
modes.addEventListener('change',renderScene);
if(context&&window.ResizeObserver)new ResizeObserver(renderScene).observe(canvas);else window.addEventListener('resize',renderScene);
select('structure');
(async()=>{
 try{
  const response=await fetch('/src/berklee-composition-2026f.json',{credentials:'omit',redirect:'error'});
  if(!response.ok||response.redirected)throw Error('Curriculum data unavailable');
  database=readCompositionStudyWing(await response.json());
  if(!database)throw Error('Curriculum data does not meet schema');
  $('source').replaceChildren(link('Berklee 本校 2026F 作曲学士官方规划表',database.source));
  $('summary').textContent='官方规划表分别列出作曲专业 32 学分、专业指定共修 22 学分。这是学校要求，不是游戏积分。'+
    (database.scopeNote??'项目练习不是学校学分、完整课程或能力证明。');
  rows();
 }catch{$('summary').textContent='未能载入课程对照。研习翼不会用猜测填补缺失资料。';}
})();
