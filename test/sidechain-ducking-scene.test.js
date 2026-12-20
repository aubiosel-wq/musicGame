import test from 'node:test';
import a from 'node:assert/strict';
import {getStudy,emptyDraft,update,auditionPlan} from '../src/sidechain-ducking-model.js';
import {projectSidechainDucking,hitSidechainDucking,drawSidechainDucking} from '../src/sidechain-ducking-scene.js';
const make=(id,out)=>Object.entries({source:'cue',keyOutput:out,attackMs:80,releaseMs:140,limitDb:9})
 .reduce((d,[type,value])=>update(id,d,{type,value}),emptyDraft(id));
function draw(s,view){
 const shape=projectSidechainDucking(268,444,s,view),lines=[];let points=[];
 const ctx={beginPath(){points=[];},moveTo(x,y){points.push([x,y]);},lineTo(x,y){points.push([x,y]);},
  arc(){},stroke(){lines.push({s:this.strokeStyle,p:[...points]});},setLineDash(){},fill(){},save(){},restore(){},
  rect(){},clip(){},closePath(){},fillText(){},fillRect(){},strokeRect(){},createLinearGradient(){return {addColorStop(){}};}};
 drawSidechainDucking(ctx,shape,s,view);return {shape,lines};
}
test('the same physical socket swaps public acoustic choices and preselecting it does not install a cable',()=>{
 const one=getStudy('guide'),two=getStudy('transfer');
 for(const viewpoint of ['stage','trace']){
  const s=projectSidechainDucking(268,444,one,{viewpoint}),t=projectSidechainDucking(268,444,two,{viewpoint});
  const aa=s.targets.find(x=>x.value==='cue'),ab=t.targets.find(x=>x.value==='decoy');
  a.deepEqual([aa.x,aa.y],[ab.x,ab.y]);
  a.deepEqual(hitSidechainDucking(s,aa.x+22,aa.y+22),{kind:'port',value:'cue'});
  a.deepEqual(hitSidechainDucking(t,ab.x+22,ab.y+22),{kind:'port',value:'decoy'});
 }
 const cold=emptyDraft('guide'),pre=draw(one,{selectedPort:'cue',draft:cold,plan:auditionPlan('guide',cold)});
 a.ok(!pre.lines.some(x=>x.s==='#a5e5e0'||x.s==='#e6b6d3'));
 a.ok(pre.lines.some(x=>x.s==='#f4ca93'));
});
test('authored detector/monitor roles stay separate, and the cursor takes the same time as the linear dB trace',()=>{
 const study=getStudy('guide'),silent=make('guide','silent'),sent=make('guide','mix');
 const view={draft:silent,plan:auditionPlan('guide',silent,'mix'),play:{scope:'cue',elapsedMs:680,visual:false}};
 const {lines}=draw(study,view);
 a.ok(lines.some(x=>x.s==='#a5e5e0'));a.ok(!lines.some(x=>x.s==='#e6b6d3'));
 const active=draw(study,{...view,draft:sent,plan:auditionPlan('guide',sent,'mix')});
 a.ok(active.lines.some(x=>x.s==='#e6b6d3'));
 const curve=lines.find(x=>x.s==='#bbdff4').p,t=lines.find(x=>x.s==='#fff0bc').p;
 a.equal(curve[34][0],t[0][0]); // signed 680ms / 20ms = halfway down.
 a.equal(curve[34][1],344+43*(4.5/12));
 a.equal(curve[40][1],344+43*(9/12));
});
