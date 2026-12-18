export const RATE=24000, CHANNELS=2, FRAMES=180000, WINDOW_SECONDS=.5, WINDOWS=15;
export const METRICS=Object.freeze({hum:20,click:13,music:25,attack:13});
const cleanRoom=(id,label,asset,sha256,hum,level,clicks)=>Object.freeze({id,label,asset,sha256,hum,level,clicks:Object.freeze(clicks.map(([time,amp,polarity])=>Object.freeze({time,amp,polarity})))});
export const ROOMS=Object.freeze({
  guided:cleanRoom('guided','Aria · 咏叹调片段','/assets/restoration-bench-aria.wav','0fb0f1bde671d9d49d4ab8357c221386d04b776488397f706b005464a7986979',50,.020,[
    [1.342,.27,1],[3.232,.23,-1],[5.840,.255,1],
  ]),
  transfer:cleanRoom('transfer','Variatio 1 · 第一变奏片段','/assets/restoration-bench-variation1.wav','ba74957586463412b6d3af8a5489c6b58ac3bc1e7da95bdd6480e7c80bf58c49',60,.028,[
    [.808,.30,-1],[2.831,.28,1],[4.600,.32,1],[5.020,.294,-1],
  ]),
});
const shape=[.26,-.37,1,-.55,.29,-.16,.06];
const ascii=(view,from,len)=>String.fromCharCode(...Array.from({length:len},(_,i)=>view.getUint8(from+i)));
const finiteAudio=(channels)=>Array.isArray(channels)&&channels.length===CHANNELS&&channels.every(data=>data instanceof Float32Array&&data.length===FRAMES);

export function decodePCM16(bytes){
  const view=new DataView(bytes instanceof ArrayBuffer?bytes:bytes.buffer,bytes.byteOffset??0,bytes.byteLength);
  if(view.byteLength<44||ascii(view,0,4)!=='RIFF'||ascii(view,8,4)!=='WAVE'||view.getUint32(4,true)+8!==view.byteLength)throw new Error('Invalid RIFF size/type');
  let fmt=null,pcm=null;
  for(let cursor=12;cursor+8<=view.byteLength;){
    const chunk=ascii(view,cursor,4),length=view.getUint32(cursor+4,true),start=cursor+8;
    if(start+length>view.byteLength)throw new Error('Truncated WAV chunk');
    if(chunk==='fmt '){
      if(length<16||fmt)throw new Error('Invalid WAV format chunk');
      fmt={type:view.getUint16(start,true),channels:view.getUint16(start+2,true),sampleRate:view.getUint32(start+4,true),
        byteRate:view.getUint32(start+8,true),align:view.getUint16(start+12,true),bits:view.getUint16(start+14,true)};
    }
    if(chunk==='data'){
      if(pcm)throw new Error('Duplicate PCM chunk');
      pcm={start,length};
    }
    cursor=start+length+length%2;
  }
  if(!fmt||!pcm||fmt.type!==1||fmt.channels!==2||fmt.bits!==16||fmt.sampleRate!==RATE||fmt.align!==4||fmt.byteRate!==RATE*4||pcm.length!==FRAMES*4)throw new Error('Unsupported PCM fixture');
  const channels=[new Float32Array(FRAMES),new Float32Array(FRAMES)];
  for(let i=0;i<FRAMES;i++){
    channels[0][i]=view.getInt16(pcm.start+i*4,true)/32768;
    channels[1][i]=view.getInt16(pcm.start+i*4+2,true)/32768;
  }
  return {...fmt,channelCount:fmt.channels,frames:FRAMES,duration:FRAMES/RATE,channels};
}
export function exportWave(audio){
  if(!finiteAudio(audio))throw new Error('Invalid export shape');
  const bytes=new ArrayBuffer(44+FRAMES*4),w=new DataView(bytes);
  const put=(at,id)=>Array.from(id,(c,i)=>w.setUint8(at+i,c.charCodeAt(0)));
  put(0,'RIFF');w.setUint32(4,bytes.byteLength-8,true);put(8,'WAVE');
  put(12,'fmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);w.setUint16(22,2,true);w.setUint32(24,RATE,true);
  w.setUint32(28,RATE*4,true);w.setUint16(32,4,true);w.setUint16(34,16,true);put(36,'data');w.setUint32(40,FRAMES*4,true);
  for(let frame=0;frame<FRAMES;frame++)for(let side=0;side<2;side++){
    const s=audio[side][frame];
    if(!Number.isFinite(s)||s>1||s< -1)throw new Error('Invalid or clipped restoration samples');
    w.setInt16(44+frame*4+side*2,Math.min(32767,Math.round(s*32768)),true);
  }
  return bytes;
}
export function distort(clean,room){
  if(!finiteAudio(clean))throw new Error('Unsupported clean array shape');
  return clean.map((source,side)=>{
    const output=source.slice(),exact=side===0?room.level:room.level*.86,phase=side===0?.36:.68;
    for(let i=0;i<FRAMES;i++){
      const fade=Math.min(1,i/(RATE*.055),(FRAMES-1-i)/(RATE*.055));
      output[i]+=fade*exact*Math.sin(2*Math.PI*room.hum*i/RATE+phase);
    }
    for(const click of room.clicks){
      const center=Math.round(click.time*RATE),amp=click.amp*click.polarity*(side===0?1:-.78);
      for(const [i,weight] of shape.entries())output[center+i-3]+=amp*weight;
    }
    return output;
  });
}
function crackAt(audio,i){
  const [l,r]=audio;
  return Math.max(Math.abs(l[i]-(l[i-1]+l[i+1])*.5),Math.abs(r[i]-(r[i-1]+r[i+1])*.5));
}
export function spot(audio,window){
  if(!Number.isInteger(window)||window<0||window>=WINDOWS)return null;
  const width=RATE*WINDOW_SECONDS,start=Math.max(14,window*width+5),end=Math.min(FRAMES-14,(window+1)*width-5);
  let peak=0,frame=start;
  for(let i=start;i<end;i++){
    const amount=crackAt(audio,i);
    if(amount>peak){peak=amount;frame=i;}
  }
  return {frame,peak};
}
function heal(audio,frame,width){
  for(const channel of audio){
    const begin=Math.max(0,frame-width-1),end=Math.min(FRAMES-1,frame+width+1);
    const a=channel[begin],b=channel[end];
    // Fill from adjacent observed samples only; the clean exercise reference
    // is never read by the repair operator.
    const span=end-begin, left=Math.max(0,begin-2), right=Math.min(FRAMES-1,end+2);
    const da=(a-channel[left])/(begin-left||1),db=(channel[right]-b)/(right-end||1);
    for(let k=begin+1;k<end;k++){
      const t=(k-begin)/span;
      if(width>64){channel[k]=a+t*(b-a);continue;}
      const t2=t*t,t3=t2*t;
      channel[k]=(2*t3-3*t2+1)*a+(t3-2*t2+t)*span*da+(-2*t3+3*t2)*b+(t3-t2)*span*db;
    }
  }
}
function filter(samples,f,q,low=false){
  const omega=2*Math.PI*f/RATE,cos=Math.cos(omega),alpha=Math.sin(omega)/(2*q);
  const a0=1+alpha,a1=-2*cos/a0,a2=(1-alpha)/a0;
  const b0=(low?(1-cos)/2:1)/a0,b1=(low?1-cos:-2*cos)/a0,b2=b0;
  let x1=0,x2=0,y1=0,y2=0;
  const output=new Float32Array(samples.length);
  for(let i=0;i<samples.length;i++){
    const x=samples[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
    output[i]=y;x2=x1;x1=x;y2=y1;y1=y;
  }
  return output;
}
export function restore(raw,{frequency=0,intensity='balanced',patch='precise',windows=[],lowpass=false}={}){
  if(!finiteAudio(raw))throw new Error('Unsupported source audio');
  const widths={precise:4,medium:8,wide:Math.round(RATE*.065)};
  const wet=raw.map(channel=>channel.slice()),patched=[];
  for(const window of new Set(windows)){
    const picked=spot(raw,window);
    if(!picked||picked.peak<.105)continue;
    heal(wet,picked.frame,widths[patch]??4);patched.push({window,frame:picked.frame});
  }
  const q={balanced:18,veryNarrow:38,broad:3.5}[intensity]??18;
  const output=wet.map(channel=>{
    let data=channel;
    if(frequency===50||frequency===60)data=filter(filter(data,frequency,q).reverse(),frequency,q).reverse();
    if(lowpass)data=filter(filter(data,1200,.72,true).reverse(),1200,.72,true).reverse();
    return data;
  });
  return {audio:output,patched};
}
function normAt(audio,f,clean=null,step=1){
  const a=2*Math.PI*f*step/RATE,stepC=Math.cos(a),stepS=Math.sin(a);
  const start=Math.round(RATE*.18),end=FRAMES-start;
  let sums=0;
  for(let ch=0;ch<CHANNELS;ch++){
    let x=0,y=0,c=1,s=0,count=0;
    for(let i=start;i<end;i+=step){
      const diff=audio[ch][i]-(clean?.[ch][i]??0);
      x+=diff*c;y+=diff*s;const prior=c;c=c*stepC-s*stepS;s=s*stepC+prior*stepS;count++;
    }
    sums+=(x*x+y*y)*4/(count*count);
  }
  return Math.sqrt(sums/CHANNELS);
}
const ratio=(a,b)=>20*Math.log10((a+1e-10)/(b+1e-10));
function energy(clean,after,frames,derivative=false){
  let target=0,residual=0;
  for(const [start,end] of frames)for(let ch=0;ch<2;ch++)for(let i=start;i<end;i++){
    const a=clean[ch][i]-(derivative?clean[ch][i-1]:0),b=after[ch][i]-(derivative?after[ch][i-1]:0);
    target+=a*a;residual+=(a-b)**2;
  }
  return [Math.sqrt(target),Math.sqrt(residual)];
}
export function transientRanges(clean){
  const len=48,windows=[];
  for(let i=RATE*.13;i<FRAMES-RATE*.13-len;i+=len){
    let e=0;
    for(let ch=0;ch<2;ch++)for(let f=i;f<i+len;f++)e+=(clean[ch][f]-clean[ch][f-1])**2;
    windows.push({i,e});
  }
  const selected=[];
  for(const {i} of windows.sort((a,b)=>b.e-a.e)){
    if(selected.every(j=>Math.abs(i-j)>RATE*.17))selected.push(i);
    if(selected.length===14)break;
  }
  return selected.map(i=>[i-Math.round(RATE*.012),i+Math.round(RATE*.014)]);
}
export function evaluateRestoration(room,clean,raw,after){
  if(![clean,raw,after].every(finiteAudio))throw new Error('Invalid score audio shape');
  const ranges=room.clicks.map(({time})=>{const at=Math.round(time*RATE);return [at-11,at+12];});
  const outside=[[1,ranges[0][0]],...ranges.slice(1).map((range,i)=>[ranges[i][1],range[0]]),[ranges.at(-1)[1],FRAMES]];
  const hum=ratio(normAt(raw,room.hum,clean),normAt(after,room.hum,clean));
  const clicks=ranges.map(spike=>ratio(energy(clean,raw,[spike])[1],energy(clean,after,[spike])[1]));
  const music=ratio(...energy(clean,after,outside));
  const attacks=transientRanges(clean).map(range=>ratio(...energy(clean,after,[range],true)));
  const click=Math.min(...clicks),attack=Math.min(...attacks);
  const peak=after.reduce((high,channel)=>channel.reduce((top,value)=>Math.max(top,Math.abs(value)),high),0);
  const checks={hum:hum>=METRICS.hum,click:click>=METRICS.click,music:music>=METRICS.music,attack:attack>=METRICS.attack,peak:Number.isFinite(peak)&&peak<.9995};
  return {hum,click,music,attack,peak,clicks,attacks,checks,passed:Object.values(checks).every(Boolean)};
}
export function outline(audio){
  const chunks=240;
  return Array.from({length:chunks},(_,i)=>{
    const begin=Math.floor(i*FRAMES/chunks),end=Math.floor((i+1)*FRAMES/chunks);
    let low=0,high=0;
    for(let n=begin;n<end;n++){
      const value=(audio[0][n]+audio[1][n])*.5;low=Math.min(low,value);high=Math.max(high,value);
    }
    return {low,high};
  });
}
export function spectrum(audio){
  return Array.from({length:39},(_,i)=>({hz:32+i,level:20*Math.log10(normAt(audio,32+i,null,9)+1e-8)}));
}
