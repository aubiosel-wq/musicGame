// Idealized room geometry: free-field amplitude ~1/r plus one specular image path.
// Reflector is the z=0 wall; no other reflections, absorption curve, directional
// microphone, phase calibration, occupancy, or hardware ratings are implied.
export const SPEED=343, NEAR=.5, LOW_HZ=55, DETAIL_HZ=225, SAMPLE_REFERENCE=-16;
export const clamp=(n,min,max)=>Math.min(max,Math.max(n,min));
export const linear=(db)=>10**(db/20);
export const decibels=(amplitude)=>amplitude>0?20*Math.log10(amplitude):-Infinity;
const frozen=(obj)=>Object.freeze(obj);
export const ROOMS=frozen({
 practice:frozen({id:'tracking', name:'近场录音间', width:7, depth:5, reflection:.52, maxEcho:-13,
   headroom:frozen([-18,-10]), pan:frozen([-.12,.12]), lowMax:-10, detailMin:-1.8}),
 transfer:frozen({id:'annex', name:'玻璃副控间', width:8, depth:5.5, reflection:.71, maxEcho:-17,
   headroom:frozen([-21,-12]), pan:frozen([.27,.57]), lowMax:-14, detailMin:-1.45}),
});
export function initialSettings(id){
 return id==='transfer'
  ? {source:[3.3,1.05],mic:[5.00,.95],gain:0,cutoff:48,pan:0}
  : {source:[2.65,1.15],mic:[4.05,.95],gain:0,cutoff:48,pan:-.35};
}
export function roomPoint(x,z,room) {
 return [Math.round(clamp(x,.25,room.width-.25)*20)/20,Math.round(clamp(z,.25,room.depth-.25)*20)/20];
}
export function estimatePaths(room,source,mic,reference=SAMPLE_REFERENCE){
 const geometricDistance=Math.hypot(mic[0]-source[0],mic[1]-source[1]);
 const reflectedDistance=Math.hypot(mic[0]-source[0],mic[1]+source[1]);
 const directAmp=linear(reference)/Math.max(NEAR,geometricDistance);
 const echoAmp=room.reflection*linear(reference)/Math.max(NEAR,reflectedDistance);
 const extra=reflectedDistance-geometricDistance;
 const wallX=source[0]+(mic[0]-source[0])*source[1]/(source[1]+mic[1]);
 return {
  distance:geometricDistance,reflectedDistance,wallX,directAmp,echoAmp,
  directDb:decibels(directAmp), echoDb:decibels(echoAmp/directAmp),
  delayMs:Math.max(0,extra)/SPEED*1000,
 };
}
export function highPassDb(hz,cutoff){
 // Analog Butterworth magnitude (second order). The player separately asks
 // its digital Web Audio BiquadFilterNode for the actual frequency response.
 return -10*Math.log10(1+(cutoff/hz)**4);
}
export function maxPanChannel(pan){
 const angle=(clamp(pan,-1,1)+1)*Math.PI/4;
 return Math.max(Math.cos(angle),Math.sin(angle));
}
export function summarize(room,settings){
 const paths=estimatePaths(room,settings.source,settings.mic);
 return {
  paths, lowDb:highPassDb(LOW_HZ,settings.cutoff), detailDb:highPassDb(DETAIL_HZ,settings.cutoff),
  peakDb:decibels((paths.directAmp+paths.echoAmp)*linear(settings.gain)*maxPanChannel(settings.pan)),
 };
}
export function gradeRoom(room,settings){
 const {paths,peakDb,lowDb,detailDb}=summarize(room,settings);
 const checks=[
  {id:'spacing',pass:paths.distance>=NEAR},
  {id:'echo',pass:paths.echoDb<=room.maxEcho},
  {id:'peak',pass:peakDb>=room.headroom[0]&&peakDb<=room.headroom[1]},
  {id:'low',pass:lowDb<=room.lowMax},
  {id:'detail',pass:detailDb>=room.detailMin},
  {id:'pan',pass:settings.pan>=room.pan[0]&&settings.pan<=room.pan[1]},
 ];
 return {checks,pass:checks.every(check=>check.pass)};
}
export function sourceSamples(rate,duration=2.85){
 const samples=new Float32Array(Math.round(rate*duration));
 const attacks=[0,.36,.80,1.30,1.72,2.26];
 const notes=[225,270,252,225,300,252];
 let peak=0;
 for(let i=0;i<samples.length;i++){
  const t=i/rate,w=2*Math.PI*t;
  let signal=.31*Math.sin(w*LOW_HZ)+.043*Math.sin(w*110);
  for(const [j, onset] of attacks.entries()){
   const dt=t-onset;
   if(dt<0||dt>.29)continue;
   const f=notes[j], envelope=(1-Math.exp(-dt*160))*Math.exp(-dt*(j%2===1?7.4:10.8));
   signal+=envelope*(.65*Math.sin(2*Math.PI*f*dt)+.28*Math.sin(4*Math.PI*f*dt)+.14*Math.sin(6*Math.PI*f*dt));
  }
  signal*=Math.min(1,t/.055,(duration-t)/.055);
  samples[i]=signal;
  peak=Math.max(peak,Math.abs(signal));
 }
 if(peak>0)for(let i=0;i<samples.length;i++)samples[i]/=peak;
 return samples;
}
