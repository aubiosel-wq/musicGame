import test from 'node:test';
import a from 'node:assert/strict';
import {getStudy} from '../src/arcade-graphic-score-model.js';
import {projectGraphicScorePlinth,hitGraphicScorePlinth,drawGraphicScorePlinth} from '../src/arcade-graphic-score-scene.js';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const n=(actual,expected,tolerance=2e-6)=>a.ok(Math.abs(actual-expected)<tolerance,actual+' differs from '+expected);
function spy(){
 const calls=[];
 let style='', fill='', path=[];
 const c={
  save(){},restore(){},beginPath(){path=[];},closePath(){},strokeRect(){},
  moveTo(...p){path.push(p);}, lineTo(...p){path.push(p);},arc(){},
  stroke(){calls.push(['stroke',style,path]);}, fill(){calls.push(['fill',fill,path]);},
  fillRect(...v){calls.push(['rect',fill,v]);},fillText(...v){calls.push(['text',fill,v]);},
  createLinearGradient(){return {addColorStop(){}};},createRadialGradient(){return {addColorStop(){}};},
  set strokeStyle(v){style=v;},set fillStyle(v){fill=v;},
 };
 return {c,calls};
}
test('opposite oblique look-at poses produce real X-depth asymmetry rather than a uniform mirror',()=>{
 const expected={west:[1.37550328,1.31562889],east:[.76009276,.72700663]};
 for(const [side, target] of Object.entries(expected)){
  for(const w of [216,280,320,540,1200]){
   const p=projectGraphicScorePlinth(w,470,getStudy('guide'),{side});
   const z=[-1.24,1.24];
   for(const [i,rail] of z.entries()){
    const pts=[0,6,12].map(x=>p.P(x,rail,.055));
    n(dist(pts[0],pts[1])/dist(pts[1],pts[2]),target[i]);
   }
   a.equal(Math.sign(p.arrow[1][0]-p.arrow[0][0]),side==='west'?1:-1);
   for(const t of p.targets) {
    a.ok(t.w>=44&&t.h>=44);
    a.equal(hitGraphicScorePlinth(p,t.x,t.y)?.value,t.value);
   }
  }
 }
});
test('visible ruler highlights only physical source bounds; camera cannot transform authored time in the replay band',()=>{
 const s=getStudy('transfer'), width=280;
 const row={startTick:0,endTick:2,midi:49};
 const view={selected:'p',version:'a',draft:{a:{direction:'east-west',notes:{p:row}}}};
 const w=projectGraphicScorePlinth(width,468,s,{...view,side:'west'});
 const e=projectGraphicScorePlinth(width,468,s,{...view,side:'east'});
 const wp=spy(),ep=spy();
 drawGraphicScorePlinth(wp.c,w,s,view);drawGraphicScorePlinth(ep.c,e,s,view);
 const rulers=r=>r.calls.filter(z=>z[0]==='stroke'&&z[1]==='#ffe3a2').slice(0,2).map(z=>z[2]);
 const plate=s.plates.find(p=>p.id==='p');
 const markers=(p,side)=>[plate.xWest,plate.xEast].map(x=>[p.P(x,plate.depth,.068),p.P(x,side,.068)]);
 a.deepEqual(rulers(wp),markers(w,-1.25));a.deepEqual(rulers(ep),markers(e,1.25));
 const bars=r=>r.calls.filter(z=>z[0]==='rect'&&z[2][3]===8&&z[2][1]>=298);
 a.deepEqual(bars(wp),bars(ep));a.equal(bars(wp).length,1);
 bars(wp)[0][2].forEach((value,i)=>n(value,[32,340,(width-48)*2/12,8][i]));
 a.ok(w.arrow[0][0]>w.arrow[1][0]&&e.arrow[0][0]<e.arrow[1][0]);
});
