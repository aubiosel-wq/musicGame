import {MOVES} from './technique-gallery-model.js';
const eye=[1.2,7.3,-14.5],dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),unit=v=>v.map(n=>n/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),x=t=>-5.61+t*1.40;
export function mountTechnique(canvas,fallback,pick){
  let g;
  try{g=canvas.getContext('2d');}catch{/* native alternative */}
  if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
  let w=0,h=0,dpr=1,state={},hit=[];
  const p=v=>{
    const q=v.map((a,i)=>a-eye[i]),m=Math.min(w/15,h/7.8)*Math.hypot(...eye)/Math.max(2,dot(q,f));
    return [w*.5+m*dot(q,r),h*.53-m*dot(q,u)];
  };
  function shape(ps,color,stroke=0){
    g.beginPath();ps.map(p).forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));
    if(stroke){g.strokeStyle=color;g.lineWidth=stroke;g.lineCap='round';g.stroke();}
    else{g.closePath();g.fillStyle=color;g.fill();}
  }
  function box(x,y,z,dx,dy,dz,c){
    const a=[[x-dx,y,z-dz],[x+dx,y,z-dz],[x+dx,y,z+dz],[x-dx,y,z+dz]],b=a.map(([x,y,z])=>[x,y+dy,z]);
    shape([a[0],a[1],b[1],b[0]],c[1]);shape([a[1],a[2],b[2],b[1]],c[2]);shape(b,c[0]);
  }
  function label(t,pos,ink){
    g.font='700 '+Math.max(8,Math.min(14,w*.027))+'px ui-monospace,monospace';g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;g.fillText(t,...p(pos));
  }
  function draw(){
    if(!w||!h)return;
    g.setTransform(dpr,0,0,dpr,0,0);hit=[];
    const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#251e38');gr.addColorStop(.48,'#524662');gr.addColorStop(1,'#37334e');g.fillStyle=gr;g.fillRect(0,0,w,h);
    shape([[-14,-.08,-9],[14,-.08,-9],[14,-.08,9],[-14,-.08,9]],'#443a53');
    for(let i=-14;i<14;i+=.7)shape([[i,0,-8],[i,0,7]],'#86778c61',.72);
    for(let i=-8;i<7;i+=.7)shape([[-14,0,i],[14,0,i]],'#86778c61',.72);
    for(const side of [-1,1]){
      const xx=side*6.21;
      box(xx,.0,3.27,.28,4.31,.34,['#b6a0a5','#756381','#57506d']);
      shape([[xx,.30,2.90],[xx,4.10,2.90]],'#ecc39f',1.55);
    }
    shape([[-6.2,4.31,3.19],[-3.8,5.08,3.19],[0,5.35,3.19],[3.8,5.08,3.19],[6.2,4.31,3.19]],'#dba996',1.6);
    for(const [j,id] of (state.ids??[]).entries()){
      const z=j===0?1.63:-1.2,y=j===0?.50:.20,m=MOVES[id],total=m.beats??8;
      box(-.06,0,z,6.11,y,.99,['#6d637e','#514561','#625373']);
      for(const a of [-.37,.29])shape([[x(0),y+.014,z+a],[x(total),y+.014,z+a]],'#b7a2bb88',1);
      for(let k=0;k<total;k++){
        const xx=x(k)+.23,q=p([xx,y+.055,z-.78]),mark=state.selection[id]?.beat===k;
        if(mark){
          const lg=g.createRadialGradient(q[0],q[1],0,q[0],q[1],w*.068);lg.addColorStop(0,'#ffdcaf93');lg.addColorStop(1,'transparent');
          g.fillStyle=lg;g.fillRect(q[0]-w*.068,q[1]-w*.068,w*.136,w*.136);
        }
        box(xx,y,z-.76,.27,.036,.13,[mark?'#ffdbab':'#9f8fa4','#6f6480','#655477']);
        label(String(k%4+1),[xx,y+.06,z-.78],'#262034');hit.push({x:q[0],y:q[1],id,k});
      }
      for(const [v,co,shift] of [['high','#d7b8f3',.28],['low','#a6ded2',-.35]])for(const n of m[v]){
        const a=x(n.at),b=x(n.at+n.dur),zz=z+shift+(n.midi-(v==='high'?68:55))*.014;
        box((a+b)*.5,y+.013,zz,Math.max(.031,(b-a)*.5-.027),.12,.088,[co,'#655875','#776b8a']);
      }
      label(j===0?'A':'B',[-5.90,y+.04,z+.69],'#fff2d8');
    }
  }
  function resize(){const t=canvas.getBoundingClientRect();w=t.width;h=t.height;if(!w||!h)return;
    dpr=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);draw();}
  canvas.addEventListener('click',e=>{
    const box=canvas.getBoundingClientRect(),px=e.clientX-box.left,py=e.clientY-box.top;
    const q=hit.map(o=>({...o,d:Math.hypot(o.x-px,o.y-py)})).sort((a,b)=>a.d-b.d)[0];if(q&&q.d<Math.max(13,w*.037))pick(q.id,q.k);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
  resize();return {paint(s){state=s;draw();}};
}
