import test from 'node:test';
import a from 'node:assert/strict';
import {auditionPlan,getStudy} from '../src/clarinet-section-articulation-model.js';
import {projectClarinetSectionArticulation as project,hitClarinetSectionArticulation as hit,drawClarinetSectionArticulation as draw} from '../src/clarinet-section-articulation-scene.js';

const matrix=['guides','flute','principal'];
const close=(x,y)=>a.ok(Math.abs(x-y)<1e-7,x+' ≠ '+y);
function witness(p,study,view){
 const out=[];const params={};
 const c=new Proxy(params,{
  get(t,k){
   if(k in t)return t[k];
   if(k==='createLinearGradient'||k==='createRadialGradient')
    return (...args)=>{out.push([k,...args]);return {addColorStop:(...v)=>out.push(['stop',...v])};};
   return (...args)=>out.push([k,...args,...(k==='fillRect'?[typeof t.fillStyle==='string'?t.fillStyle:'gradient']:[])]);
  },
  set(t,k,v){t[k]=v;out.push(['set',k,typeof v==='string'||typeof v==='number'?v:'gradient']);return true;},
 });
 draw(c,p,study,view);return out;
}

test('both distinct native-proxy seats stay reachable without crossing the three controls below',()=>{
 const study=getStudy('guide');let layouts=0,points=0;
 for(let w=216;w<=1180;w++)for(const h of [326,350,380,455])for(const monitor of matrix){
  const p=project(w,h,study,{monitor});a.ok(p.available);layouts++;
  a.ok(p.targets[0].right<p.targets[1].left&&p.targets[0].top>=0);
  for(const t of p.targets){
   a.ok(t.w>=44&&t.h>=44&&t.left>=0&&t.right<=w&&t.bottom<p.rail.rows[0]);
   const y=t.y,x=t.x;
   for(const [px,py,want] of [[x,y,t],[t.left,y,t],[x,t.top,t],[t.right,y,null]]){
    a.equal(hit(p,px,py),want);points++;
   }
  }
 }
 a.equal(layouts,11580);a.equal(points,92640);
 for(const [w,h] of [[215,326],[216,325],[1,1]])a.equal(hit(project(w,h,study),1,1),null);
});

test('three drawn rails witness real authored start/length, not correct references or answer state',()=>{
 for(const id of ['guide','transfer']){
  const s=getStudy(id);
  for(let bar=0;bar<2;bar++)for(let headGate=1;headGate<=7;headGate++)
    for(let runGate=1;runGate<=3;runGate++)for(let shift=-1;shift<=1;shift++){
     const row={anchor:null,headGate,runGate,shift}, draft=[row,row], view={bar,draft,monitor:'guides'};
     const p=project(274,326,s,view), result=witness(p,s,view);
     const edges=result.filter(e=>e[0]==='fillRect'&&['#a6d9c5','#d9cae8'].includes(e.at(-1)));
     const expected=auditionPlan(id,draft,'self').events.filter(e=>e.bar===bar);
     a.equal(edges.length,5);a.equal(expected.length,5);
     const x=t=>p.rail.left+(p.rail.right-p.rail.left)*t/24;
     for(const [i,n] of expected.entries()){
      const [_,l,y,w]=edges[i], start=n.startTick-bar*24,end=n.endTick-bar*24;
      close(l,x(start));close(w,x(end)-x(start));a.equal(y,(i===0?188:276)-4);
     }
     const payload={...view,grade:{passed:true,answer:'secret'},referenceAudio:[{role:'flute',end:456}]};
     a.deepEqual(result,witness(p,s,payload));
    }
 }
});
