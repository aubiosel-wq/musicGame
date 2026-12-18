import{PARTS,VOICES,noteName,rhythmName}from'./keyboard-voicelab-model.js';
const ns='http://www.w3.org/2000/svg', staffOrder=['high','inner','bass'];
const pitchStep=p=>Math.floor(p/12)*7+[0,0,1,1,2,3,3,4,4,5,5,6][p%12];
function el(tag,a={},txt){
 const e=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;return e;
}
const path=(d,extra={})=>el('path',{d,fill:'none',stroke:'#26354e','stroke-width':1.8,'stroke-linecap':'round',...extra});
const txt=(x,y,t,a={})=>el('text',{x,y,fill:'#26354e','font-size':11,...a},t);
function stave(svg,part,n,events){
 const base=62+n*67,clef=part==='high'?'treble':'bass',zero=clef==='treble'?64:43;
 svg.append(txt(6,base-16,VOICES[part].label,{'font-weight':'bold'}));
 for(let j=0;j<5;j++)svg.append(path('M65 '+(base-j*8)+' H492',{'stroke-width':.85}));
 if(clef==='treble')svg.append(path('M73 '+(base-1)+' c-17 -15 13 -13 14 -27 c2 -10 -8 -12 -7 1 l7 33 c2 10 -10 10 -11 4 c0 -2 3 -3 4 -1 M89 '+(base-10)+' c6 -12 -7 -18 -13 -10 c-4 4 0 10 4 9'));
 else{svg.append(path('M69 '+(base-31)+' c9 -10 21 -2 14 8 c-3 5 -10 10 -16 11'));svg.append(el('circle',{cx:89,cy:base-29,r:1.5,fill:'#26354e'}),el('circle',{cx:89,cy:base-21,r:1.5,fill:'#26354e'}));}
 svg.append(txt(101,base-19,'4',{'font-size':17,'font-weight':'bold'}),txt(101,base-4,'4',{'font-size':17,'font-weight':'bold'}),path('M492 '+base+' v-32'));
 events.forEach(e=>{
  const at=e.at%4,x=127+at*95;
  if(e.pitch===null){
   const y=base-16;
   if(e.len===1)svg.append(path('M'+(x+2)+' '+(y-11)+' l-4 7 l5 4 l-6 6 l6 5'));
   else svg.append(path('M'+(x-2)+' '+(y-4)+' q4 5 10 -3 l-7 17'),el('circle',{cx:x-3,cy:y-5,r:2.8,fill:'#26354e'}));
   return;
  }
  const dy=pitchStep(e.pitch)-pitchStep(zero),y=base-dy*4;
  for(let j=-2;j>=dy;j-=2)svg.append(path('M'+(x-10)+' '+(base-j*4)+' h20',{'stroke-width':1.1}));
  for(let j=10;j<=dy;j+=2)svg.append(path('M'+(x-10)+' '+(base-j*4)+' h20',{'stroke-width':1.1}));
  const head=el('ellipse',{cx:x,cy:y,rx:6.2,ry:3.7,transform:'rotate(-20 '+x+' '+y+')',fill:e.len===2?'#f3eae1':'#26354e',stroke:'#26354e','stroke-width':1.45});
  const down=dy>=4,sx=x+(down?-5.5:5.5),top=y+(down?26:-27);svg.append(head,path('M'+sx+' '+y+' V'+top,{'stroke-width':1.25}));
  if(e.len===.5)svg.append(path('M'+sx+' '+top+' q7 '+(down?-6:6)+' 7 '+(down?-13:13),{'stroke-width':2.1}));
  svg.append(txt(x,base+15,noteName(e.pitch),{'font-size':9,'text-anchor':'middle'}));
 });
}
export function drawNotation(score,host,table){
 host.replaceChildren();table.replaceChildren();
 for(let bar=0;bar<2;bar++){
  const frame=el('svg',{viewBox:'0 0 501 215','aria-hidden':'true',class:'kv-notation'});frame.append(txt(8,14,'0'+(bar+1)+' / 4⁄4',{'font-weight':'bold'}));
  staffOrder.forEach((v,i)=>stave(frame,v,i,score.voices[v].filter(e=>Math.floor(e.at/4)===bar)));host.append(frame);
 }
 for(const v of staffOrder){
  const div=document.createElement('section'),h=document.createElement('h3'),list=document.createElement('ol');h.textContent=VOICES[v].label;div.append(h,list);
  for(const e of score.voices[v]){
   const li=document.createElement('li'),bar=1+Math.floor(e.at/4),beat=1+Math.floor(e.at%4);
   li.textContent='第 '+bar+' 小节，第 '+beat+' 拍'+(e.at%1?'后半':'拍头')+'：'+rhythmName(e.len)+(e.pitch===null?'休止':'音符 '+noteName(e.pitch));list.append(li);
  }table.append(div);
 }
}
