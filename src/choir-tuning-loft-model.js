const take=(id,title,tonic,register,spatial,drift,voice,fixed,control)=>Object.freeze({
 id,title,tonic,register:Object.freeze(register),spatial:Object.freeze(spatial.map(Object.freeze)),drift:Object.freeze(drift),
 voice,fixed,control,
});
export const ROUNDS=Object.freeze({
 guide:take('guide','晨排 · 同度',67,[0,0,-5],[[-2.1,4.8],[2.1,4.8],[0,6.5]],[-24,0,0],0,1,2),
 transfer:take('transfer','夜排 · 八度',63,[0,-12,7],[[-2.2,5.7],[2.27,4.2],[0,8.0]],[0,27,0],1,0,2),
});
export const SEATS=Object.freeze([[-2.5,2.75],[0,1.35],[2.5,2.75]].map(Object.freeze));
export const SEAT_NAMES=Object.freeze(['左翼近听','中央参考席','右翼近听']);
export const NAMES=Object.freeze(['甲','乙','丙']);
export const DURATION=3.4;
const valid=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export const pitch=(midi,cents=0)=>440*2**((midi-69+cents/100)/12);
export const basePitch=(r,voice)=>pitch(r.tonic+r.register[voice]);
export const correction=(draft,voice)=>draft?.voice===voice&&valid(draft.cents,-40,40)?draft.cents:0;
export function study(r,draft){
 const validDraft=valid(draft?.voice,0,2)&&valid(draft?.cents,-40,40);
 const proposed=r.register.map((_,i)=>r.drift[i]+correction(draft,i));
 const partial=i=>r.register[i]===-12?2:1;
 const peak=(i,a)=>partial(i)*pitch(r.tonic+r.register[i],a[i]);
 const before=peak(r.voice,r.drift)-peak(r.fixed,r.drift), after=peak(r.voice,proposed)-peak(r.fixed,proposed);
 return {pass:validDraft&&draft.voice===r.voice&&Math.abs(proposed[r.voice])<=2,
  validDraft,partial:partial(r.voice),referencePartial:partial(r.fixed),before,after,voice:r.voice,fixed:r.fixed,residual:proposed[r.voice]};
}
function mixGain(sound,seat){
 const dx=sound[0]-seat[0],dz=sound[1]-seat[1],distance=Math.hypot(dx,dz);
 return {distance,gain:1/(1+.28*distance),pan:Math.max(-.82,Math.min(.82,dx/(1.8+dz)))};
}
export function plan(r,selection,draft,adjusted=false){
 const seat=valid(selection?.seat,0,2)?selection.seat:1;
 const voices=[...new Set(selection?.voices??[])].filter(i=>valid(i,0,2)).sort();
 return {duration:DURATION,seat,events:voices.map(i=>{
  const cent=r.drift[i]+(adjusted?correction(draft,i):0),f=pitch(r.tonic+r.register[i],cent);
  const {distance,gain,pan}=mixGain(r.spatial[i],SEATS[seat]);
  // Voice-like harmonics used only for comparison, not a vocal technique model.
  const weights=r.register[i]===-12?[.59,1,.30]:[1,.31,.14];
  return {i,f,distance,gain,pan,partials:weights.map((w,h)=>{return {f:(h+1)*f,amp:.11*gain*w};})};
 })};
}
