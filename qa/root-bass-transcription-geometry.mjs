import assert from 'node:assert/strict';
import {mountRootBass,projectRootBass,printedRootBass} from '../src/root-bass-transcription-scene.js';
const depth = process.env.M207_MODEL ?? new URL('../src/root-bass-transcription-model.js',import.meta.url).href;
const {publicMeta,newDraft,put} = await import(depth);
const roleId = r => r.kind + ':' + (r.role ?? r.area ?? r.slot ?? r.pair ?? r.midi ?? r.relation ?? r.page ?? '-');
assert.equal(mountRootBass(null).available,false);
assert.equal(mountRootBass({getContext:()=>null}).available,false);
assert.equal(mountRootBass({getContext(){throw new Error('disabled');}}).available,false);
let layouts=0, targets=0, positions=0;
for(const scene of ['guide','transfer']){
 const meta=publicMeta(scene),d=newDraft(scene,'a'),b=newDraft(scene,'b');
 for(const [w,h] of [[247,492],[286,533],[390,560],[640,585],[1024,620]]){
  for(const tool of ['pins','relations'])for(const role of ['bass','root']){
   const selection={role,slot:0,pair:0,midi:null,relation:null};
   const obj={meta,draft:d,tool,selection};
   const all=new Set();
   for(const area of ['context','choice','role']){
    const reference=projectRootBass(w,h,obj,{page:0,area});
    assert.equal(JSON.stringify(reference),JSON.stringify(projectRootBass(w,h,{...obj,draft:b},{page:0,area})), 'blank A and B show exactly the same public position and neutral choices');
    for(let page=0;page<reference.pages;page++){
     const p=projectRootBass(w,h,obj,{area,page});
     for(const c of p.controls){
      assert.ok(c.w>=46 && c.h>=46);
      assert.ok(c.left>=0&&c.right<=w&&c.top>=0&&c.bottom<=h);
      if(c.kind==='pitch'&&c.midi!==null)all.add(c.midi);
     }
     for(const [i,a] of p.controls.entries())for(const b of p.controls.slice(i+1)){
      assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
       [w,h,tool,role,area,page,roleId(a),roleId(b)].join('/'));
     }
     assert.deepEqual(p.positions.map(({atMs,endMs})=>[atMs,endMs]),[[280,900],[1050,1670],[2150,2770],[2920,3540]]);
     assert.ok(p.positions.every(c=>c.t0<c.t1&&c.rootPoint===null&&c.bassY===null));
     layouts++;targets+=p.controls.length;positions+=p.positions.length;
    }
   }
   if(tool==='pins')assert.deepEqual([...all].sort((a,b)=>a-b),
    role==='bass'?meta.bassPitches:Array.from({length:12},(_,i)=>48+i));
  }
  const pin=(d,m,role,spelling)=>put(scene,d,{kind:'pin',slot:0,role,midi:m,spelling});
  const low=pin(pin(d,43,'bass','G'),48,'root','C'),high=pin(pin(d,55,'bass','G'),60,'root','C');
  const look=a=>projectRootBass(w,h,{meta,draft:a,tool:'pins',selection:{role:'root',slot:0}},{area:'choice'}).positions[0];
  assert.deepEqual(look(low).rootPoint,look(high).rootPoint,'alternate root octave must share exact 3D chroma pocket');
  assert.ok(look(low).bassY>look(high).bassY,'actual bass octave must have literal different rail height');
  assert.deepEqual([look(low).t0,look(low).t1],[look(high).t0,look(high).t1],'draft cannot change original onset and release');
  const s=printedRootBass(meta,low);
  assert.equal(s.svg,null);
  assert.match(s.description[0],/低音 G2，根音 C；试听 C3/);
  assert.equal(s.description.length,6);
 }
}
console.log(JSON.stringify({ok:true,layouts,targets,positions,canvasFallback:true,rootClassInvariant:true,bassOctaveSpatiallyDistinct:true,blankAAndBNeutral:true}));
