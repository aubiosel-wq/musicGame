// Context chips are physical editing targets, while the lower score scale is
// unwarped. Scenery and light never contribute to grading or audio.
import {italianLinkEventKind} from './italian-phrase-link-studio-audio.js';
export const PHRASE_LINK_BANK_SIZE=4;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const target=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectItalianPhraseLink(w,h,view={}){
 const study=view.study??{},rail=view.rail==='next'?'next':'cut',slots=rail==='next'?study.onsetSlots:study.endSlots,bank=view.timeBank??0;
 const times=(slots??[]).slice(bank*PHRASE_LINK_BANK_SIZE,(bank+1)*PHRASE_LINK_BANK_SIZE);
 const words=[target('word','a',w*.25,107,72,48),target('word','la',w*.75,107,72,48)];
 const markers=[target('rail','cut',w*.17,218,62,45),target('rail','next',w*.83,218,62,45)];
 const releases=[target('release','one',w/2-33,270,56,44),target('release','two',w/2+33,270,56,44)];
 const ticks=times.map((t,i)=>target('tick',t,times.length===1?w/2:24+(w-48)*i/(times.length-1),h-45));
 const left=24,right=w-17,atX=t=>left+(right-left)*t/Math.max(1,study.durationMs??1500);
 return {w,h,words,markers,releases,ticks,targets:[...words,...markers,...releases,...ticks],left,right,atX,clockTop:h-165,clockBottom:h-91,rail};
}
export function hitItalianPhraseLink(p,x,y){return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);}
const act=(e,t)=>e&&Number.isFinite(t)&&e.atMs<=t&&t<e.atMs+e.durationMs;
function path(c,points,fill,stroke,width=1,dash=[]){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function rect(c,x,y,w,h,fill,stroke,r=7){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function label(c,t,x,y,color='#fff0d1',s=11,weight=650,align='center'){
 c.textAlign=align;c.fillStyle=color;c.font=weight+' '+s+'px system-ui,sans-serif';c.fillText(t,x,y);
}
function tile(c,t,name,active,alternate=false){
 rect(c,t.left,t.top+4,t.w,t.h+1,'#182a35a9',null);
 rect(c,t.left,t.top,t.w,t.h,active?'#f2c998':alternate?'#46535e':'#506865',active?'#ffdfaa':'#91a5a2');
 label(c,name,t.x,t.y+4,active?'#353042':'#f8efde',t.kind==='word'?18:11,710);
}
function desk(c,w){
 const dye=c.createLinearGradient(w*.2,47,w*.75,291);dye.addColorStop(0,'#526865');dye.addColorStop(.48,'#3e736a');dye.addColorStop(1,'#2f4b59');
 path(c,[[w*.26,47],[w*.74,47],[w-6,294],[7,294]],dye,'#9ec0ae');
 path(c,[[7,294],[w-6,294],[w-12,301],[13,301]],'#273743','#6d8a8a');
 for(let i=-6;i<=6;i++)path(c,[[w*.50+i*w*.039,49],[w*.50+i*w*.078,293]],null,i%3?'#b0cbc132':'#98ada05b');
 for(const f of [.14,.28,.46,.66,.83,.96]){
  const y=47+246*f,x=w*.26*(1-f);path(c,[[x,y],[w-x,y]],null,'#b3c4b244');
 }
 for(const sign of [-1,1]){
  const x=w*.5+sign*w*.28,side=x+sign*8;
  path(c,[[x-3,58],[x+3,58],[side+12,178],[side-11,178]],'#354e57','#a0b4a75e');
 }
}
function lantern(c,x,y,active,color){
 if(active){
  const halo=c.createRadialGradient(x,y,1,x,y,20);halo.addColorStop(0,color+'99');halo.addColorStop(1,color+'00');
  c.fillStyle=halo;c.fillRect(x-20,y-20,40,40);
 }
 c.beginPath();c.arc(x,y,5.3,0,2*Math.PI);c.fillStyle=active?color:'#647471';c.fill();
 c.strokeStyle='#dfc399';c.lineWidth=1;c.stroke();
}
export function drawItalianPhraseLink(c,p,v){
 const {w,h,left,right,atX,clockTop,clockBottom}=p,s=v.study,ms=v.playMs;
 const events=v.plan?.events??[],vowels=events.filter(e=>italianLinkEventKind(e)==='vowel'),bursts=events.filter(e=>italianLinkEventKind(e)==='burst'),
  piano=events.filter(e=>italianLinkEventKind(e)==='piano'),context=events.find(e=>italianLinkEventKind(e)==='context');
 const closure=v.plan?.closure,closed=Number.isFinite(ms)&&closure?.durationMs>0&&closure.startMs<=ms&&ms<closure.endMs;
 const liveRelease=bursts.some(e=>act(e,ms)),clk=c.createLinearGradient(0,0,0,h);
 clk.addColorStop(0,'#273a44');clk.addColorStop(.43,'#415f63');clk.addColorStop(1,'#253749');c.fillStyle=clk;c.fillRect(0,0,w,h);
 label(c,'跨词排练 / 词牌落在前，谱钟走原路',w/2,26,'#f7e2b5',11);
 desk(c,w);
 const word=v.playing?v.plan?.context?.token:v.selectedWord;
 const noun=s.noun??'';
 const plateTop=148,plateW=Math.min(w*.54,270),plateX=(w-plateW)*.50;
 if(word){
  const from=p.words.find(t=>t.value===word);
  if(from)path(c,[[from.x,from.y+27],[from.x+(w/2-from.x)*.61,140],[w/2,155]],null,'#f0cc9291',1.8,[4,3]);
 }
 for(const t of p.words)tile(c,t,t.value,v.selectedWord===t.value);
 label(c,'介词牌',p.words[0].x,74,'#dce9d8',10);
 label(c,'定冠词牌',p.words[1].x,74,'#dce9d8',10);
 rect(c,plateX-3,plateTop+5,plateW+6,40,'#263c45','#75999a');
 rect(c,plateX,plateTop,plateW,36,'#424f50','#c0ac8b');
 label(c,word?word+' '+noun:'选词牌 → '+noun,w/2,plateTop+23,'#ffedc8',14,720);
 label(c,v.playing?'当前试听':'书面预览 · '+(v.wordPending?'待写入':'不念词牌'),w/2,plateTop+54,'#e5ddd0',9);
 if(act(context,ms))lantern(c,w/2,138,true,'#b1ecd6');
 const mx=w/2,gateW=w*.25,gateY=211;
 path(c,[[mx-gateW/2-5,gateY+25],[mx-gateW/2,gateY-8],[mx,gateY-18],[mx+gateW/2,gateY-8],[mx+gateW/2+5,gateY+25]],'#425867','#b4ae98');
 const spread=closed?3:gateW*.22;
 path(c,[[mx-gateW/2,gateY+22],[mx-gateW/2+4,gateY-6],[mx-spread,gateY-9],[mx-spread,gateY+22]],closed?'#846a58':'#4d696a','#d6c3a8');
 path(c,[[mx+spread,gateY+22],[mx+spread,gateY-9],[mx+gateW/2-4,gateY-6],[mx+gateW/2,gateY+22]],closed?'#846a58':'#4d696a','#d6c3a8');
 if(liveRelease)lantern(c,mx,gateY+9,true,'#ffdda0');
 label(c,closed?'闭塞':liveRelease?'释放':'词界',mx,gateY+19,'#fff0cf',9);
 for(const [i,t] of p.markers.entries()){
  tile(c,t,t.value==='cut'?'前元音':'后元音',v.rail===t.value,true);
  lantern(c,t.x,t.bottom+11,act(vowels[i],ms),i===0?'#9ee9d3':'#efc692');
 }
 for(const a of p.releases)tile(c,a,a.value==='one'?'一次':'两次',v.selectedRelease===a.value,true);
 c.fillStyle='#263c4d';c.fillRect(0,clockTop,w,clockBottom-clockTop+11);
 label(c,(v.mode==='fixed'?'固定谱钟':v.mode==='b'?'B · 语境与闭塞':'A · 语境与闭塞'),left,clockTop+14,'#e6e0c8',10,670,'left');
 const y=clockBottom-23,py=clockBottom-5;
 path(c,[[left,y],[right,y]],null,'#819eab');path(c,[[left,py],[right,py]],null,'#819eab');
 if(closure?.durationMs>0){c.fillStyle='#d0a96339';c.fillRect(atX(closure.startMs),clockTop+22,atX(closure.endMs)-atX(closure.startMs),y-clockTop-16);}
 const writtenBeat=s.vowels?.[1]?.atMs;if(Number.isFinite(writtenBeat)){
  const x=atX(writtenBeat);path(c,[[x,clockTop+16],[x,clockBottom+4]],null,'#e9ce9d',1.35,[3,3]);
 }
 for(const [i,e]of vowels.entries()){
  const x=atX(e.atMs),X=atX(e.atMs+e.durationMs),ink=i===0?'#a7ead6':'#f4cc9b';
  path(c,[[x,y],[X,y]],null,ink,act(e,ms)?5.8:3.6);
  if(X-x>23)label(c,'/'+(e.symbol??(e.vowel==='e'?'ɛ':e.vowel))+'/',(x+X)/2,y-6,ink,9);
 }
 for(const e of piano){const x=atX(e.atMs);rect(c,x-2.5,py-2.5,5,5,act(e,ms)?'#efecff':'#a8bad9',null,1);}
 if(context){const x=atX(context.atMs);c.beginPath();c.arc(x,y-14,3.4,0,2*Math.PI);c.fillStyle=act(context,ms)?'#d5fff1':'#96c0af';c.fill();}
 for(const e of bursts){
  const x=atX(e.atMs);path(c,[[x,y-5],[x+4,y],[x,y+5],[x-4,y]],act(e,ms)?'#fff1b6':'#e8ac83','#574c4a');
 }
 if(Number.isFinite(ms)){const x=atX(clamp(ms,0,s.durationMs));path(c,[[x,clockTop+19],[x,clockBottom+6]],null,'#fff0b7',1.4);}
 for(const q of p.ticks)tile(c,q,'t'+q.value,v.selectedTick===q.value,true);
 label(c,(p.rail==='next'?'下一元音开始':'前元音结束')+' · 预选不写入',mx,h-9,'#eee1ce',10);
}
