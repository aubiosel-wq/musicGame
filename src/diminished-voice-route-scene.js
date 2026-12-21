// One ordered rail per voice. Vertical offset is a local, linear view of the
// pitch change (not the absolute register). Selection is a separate operation.
const voiceIds = ['low','lower','upper','high'];
export const diminishedStops = Object.freeze(voiceIds.map((voice,i)=>
  Object.freeze({voice,x:.44,y:.245+i*.18})));

export function diminishedHit(x,y,width,height){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!(width>0&&height>0)||x<.05||x>.96)return null;
  const i=Math.round((y-diminishedStops[0].y)/.18);
  const s=diminishedStops[i];
  if(!s||Math.abs(y-s.y)>Math.min(.089,Math.max(.08,22/height)))return null;
  return s.voice;
}

export function paintDiminished(ctx,width,height,{voices,voice,targets,continuity}){
  if(!(width>0&&height>0))return;
  const c=ctx,min=Math.min(width,height),label=Math.max(11,min*.043);
  const XY=(x,y)=>[x*width,y*height];
  const ribbon=(pts,fill,stroke=null,weight=1)=>{
    c.beginPath();
    pts.forEach(([x,y],i)=>{const a=XY(x,y);if(i)c.lineTo(...a);else c.moveTo(...a);});
    if(fill){c.closePath();c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke();}
  };
  const line=(pts,color,size=1)=>ribbon(pts,null,color,size);
  const ball=(x,y,radius,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(...XY(x,y),radius,0,Math.PI*2);c.fill();
  };
  const write=(txt,x,y,{color='#eaf3f0',size=label,weight=600,align='center',max=width}={})=>{
    c.font=weight+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;
    c.fillStyle=color;c.fillText(txt,...XY(x,y),max);
  };
  const wash=c.createLinearGradient(0,0,width,height);
  wash.addColorStop(0,'#193b4c');wash.addColorStop(.53,'#152f43');wash.addColorStop(1,'#141f2b');
  c.fillStyle=wash;c.fillRect(0,0,width,height);
  const lamp=c.createRadialGradient(width*.53,height*.15,0,width*.53,height*.15,height*.86);
  lamp.addColorStop(0,'#9fc6b44d');lamp.addColorStop(1,'#2c344f00');
  c.fillStyle=lamp;c.fillRect(0,0,width,height);

  // A fixed joint in the floor puts both tasks on the identical time axis.
  // Every slab has top and front faces, giving the pitch route solid depth.
  ribbon([[.045,.14],[.94,.14],[.985,.94],[.015,.94]],'#1a3343','#4d7283',1);
  for(let i=1;i<10;i++){
    const x=i/10;
    line([[.045+.895*x,.14],[.015+.97*x,.94]],'#557b894d');
  }
  for(let i=1;i<14;i++){
    const y=.14+.8*(i/14)**1.55;
    line([[.045-(y-.14)*.038,y],[.94+(y-.14)*.056,y]],'#557b894d');
  }
  ribbon([[.494,.14],[.54,.14],[.567,.94],[.471,.94]],'#192a3a','#759e9c',1);

  function slab(x0,x1,y0,y1,palette,h=.024){
    const slant=.014,front=.013;
    const a=[x0,y0],b=[x1,y1],d=[x0+slant,y0-h],e=[x1+slant,y1-h];
    ribbon([a,b,[x1,y1+front],[x0,y0+front]],palette.face,palette.rim,1);
    ribbon([b,e,[e[0],e[1]+front],[b[0],b[1]+front]],palette.side,palette.rim,1);
    ribbon([a,b,e,d],palette.top,palette.rim,Math.max(1,min*.0035));
  }
  const palettes={
    source:{top:'#536f88',side:'#35526b',face:'#263c52',rim:'#92b7c4'},
    focus:{top:'#b6925a',side:'#81674d',face:'#5d4c42',rim:'#ffe2aa'},
    route:{top:'#4a857b',side:'#346457',face:'#214b4a',rim:'#abe2c5'},
    blank:{top:'#304b5c',side:'#293e50',face:'#1d3142',rim:'#618592'},
  };

  write('中间实音',.263,.069,{color:'#fae6bd',size:label*1.06,weight:760});
  write('接缝',.516,.069,{color:'#d6e8e0',size:label*.86,weight:740});
  write('目标实音',.785,.069,{color:'#c1f0d7',size:label*1.06,weight:760});
  for(const row of diminishedStops){
    const spec=voices.find(v=>v.id===row.voice);
    if(!spec)continue;
    const y=row.y, active=row.voice===voice, target=targets[row.voice];
    const delta=target?target.midi-spec.center.midi:null;
    const endY=delta===null?y:y-delta*.0075;
    const tied=row.voice==='high'&&continuity==='hold'&&delta===0;
    const invalid=row.voice==='high'&&continuity==='hold'&&delta!==null&&delta!==0;
    if(active)ribbon([[.03,y-.075],[.965,y-.075],[.965,y+.064],[.03,y+.064]],'#f4ca6e0d','#f9d186',Math.max(1,min*.004));

    write({low:'低',lower:'中低',upper:'中高',high:'高'}[row.voice],.095,y-.011,
      {color:active?'#ffe8af':'#d6e8e7',size:label*.91,max:width*.16,weight:740});
    if(tied){
      slab(.166,.913,y,y,active?palettes.focus:palettes.route);
      write('持续',.518,y-.047,{color:'#eafcdd',size:label*.9,weight:740});
    }else{
      slab(.166,.478,y,y,active?palettes.focus:palettes.source);
      if(target){
        slab(.554,.729,y,endY,active?palettes.focus:palettes.route);
        slab(.729,.913,endY,endY,active?palettes.focus:palettes.route);
        if(!invalid&&(row.voice!=='high'||continuity==='attack'))ball(.557,y-.016,Math.max(2,min*.013),'#efffeb');
        if(row.voice==='high'&&continuity==='attack')
          write('新起',.535,y-.050,{color:'#ffdeb0',size:label*.86,weight:740});
        if(invalid)
          write('不能续接',.522,y-.05,{color:'#ffdeb0',size:label*.82,weight:740});
      }else{
        line([[.546,y],[.718,y]],'#7596a7',1.2);
        slab(.729,.913,y,y,palettes.blank);
      }
    }
    write(spec.center.name,.312,y-.047,{color:'#f3f7ee',weight:730,max:width*.22});
    if(target){
      write(target.name,.826,endY-.047,{color:'#f0ffee',weight:730,max:width*.21});
      const sign=delta>0?'↑ '+delta:delta<0?'↓ '+Math.abs(delta):'= 0';
      write(sign,.675,y+.042,{color:'#cae7e0',size:label*.86,max:width*.22});
    }else write('未写',.823,y-.047,{color:'#bbced2',size:label*.9});
  }
  write('左为已给和弦 · 右为写入草稿',.5,.955,{color:'#bed6d8',size:label*.84,max:width*.9});
}
