export const SAMPLE_RATE=48000;
export const MONITOR_PAD=.070; // Separate, fixed monitor path; no external gain or physics enters it.
export const TRIM_MIN=-24;
export const TRIM_MAX=0;
export const TOLERANCE_DB=.45;
const fixture=(id,distance,gain,level,ref)=>Object.freeze({id,distance,gain,level,ref,simulated:true,unit:'dB SPL',metric:'LZeq,1s'});
export const BRIEFS=Object.freeze({
 guide:Object.freeze({id:'guide',title:'玻璃前厅',code:'GLASS FOYER / 01',goal:-20,inputTrim:-8,preset:-18,peak:.25,tones:Object.freeze([230,345,460]),
  bays:Object.freeze({A:fixture('A',1.4,'G1 · 外部低档',62.4,'GF-A'),B:fixture('B',3.2,'G2 · 外部高档',67.8,'GF-B')})}),
 transfer:Object.freeze({id:'transfer',title:'拱顶设备间',code:'ARCH VAULT / 02',goal:-24,inputTrim:-16,preset:-8,peak:.4,tones:Object.freeze([182,273,455]),
  bays:Object.freeze({A:fixture('A',2.8,'G4 · 外部高档',64.3,'AV-A'),B:fixture('B',1.3,'G3 · 外部低档',59.6,'AV-B')})})
});
export const toTrim=value=>Math.min(TRIM_MAX,Math.max(TRIM_MIN,Number.isFinite(value)?Math.round(value):TRIM_MIN));
export const trimLinear=db=>10**(toTrim(db)/20);
export function samplePeak(data){
 let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));return peak;
}
export function buildProbe(brief){
 const seconds=.94,n=Math.round(SAMPLE_RATE*seconds),data=new Float32Array(n);
 let peak=0;
 for(let i=0;i<n;i++){
  const t=i/SAMPLE_RATE;
  const fade=Math.min(1,t/.055,(seconds-t)/.155)*(.86+.14*Math.cos(2*Math.PI*2.2*t));
  const v=fade*(.58*Math.sin(2*Math.PI*brief.tones[0]*t)+.28*Math.sin(2*Math.PI*brief.tones[1]*t)+.14*Math.sin(2*Math.PI*brief.tones[2]*t));
  data[i]=v;peak=Math.max(peak,Math.abs(data[i]));
 }
 for(let i=0;i<n;i++)data[i]=data[i]*brief.peak/peak;
 return Object.freeze({data,sampleRate:SAMPLE_RATE,seconds,peak:samplePeak(data)});
}
export const dbfs=amplitude=>amplitude>0?20*Math.log10(amplitude):-Infinity;
export function digitalAt(asset,trim){
 const chosen=toTrim(trim),factor=trimLinear(chosen),peak=asset.peak*factor;
 return {trim:chosen,factor,peak,dbfs:dbfs(peak),monitorPeak:peak*MONITOR_PAD};
}
export function goalMatched(brief,digital){
 return Number.isFinite(digital?.dbfs)&&Math.abs(digital.dbfs-brief.goal)<=TOLERANCE_DB;
}
export function loadFixture(brief,bay,trim){
 // A fixture has exactly one archived reference setting. Missing conditions yield no reading, not a computed pressure.
 if(!Object.hasOwn(brief.bays,bay))return {ok:false,reason:'missing-record'};
 if(trim!==brief.inputTrim)return {ok:false,reason:'unmeasured-setting'};
 const x=brief.bays[bay];
 return {ok:true,record:Object.freeze({...x,brief:brief.id,trim})};
}
export function compareArchived(a,b){
 if(!a?.simulated||!b?.simulated||a.brief!==b.brief||a.id!=='A'||b.id!=='B'||a.metric!==b.metric||a.unit!==b.unit||a.trim!==b.trim||
   !Number.isFinite(a.level)||!Number.isFinite(b.level))return 'unknown';
 return a.level>b.level?'A':b.level>a.level?'B':'equal';
}
export function inspectSoundcheck(brief,asset,trim,records,reply){
 const digital=digitalAt(asset,trim),expected={};
 for(const k of ['A','B']){
  const rec=records?.[k],archived=loadFixture(brief,k,digital.trim).record;
  if(rec&&archived&&rec.brief===brief.id&&rec.ref===archived.ref&&rec.trim===digital.trim&&rec.level===archived.level&&rec.metric===archived.metric&&rec.unit===archived.unit)expected[k]=rec;
 }
 const comparison=compareArchived(expected.A,expected.B);
 const checks={digital:goalMatched(brief,digital),archive:comparison!=='unknown',units:reply?.digital==='dbfs'&&reply?.physical==='spl',
  comparison:comparison!=='unknown'&&reply?.comparison===comparison,missing:reply?.missing==='not-known',verdict:reply?.verdict==='insufficient'};
 return {pass:Object.values(checks).every(Boolean),checks,comparison,
  // "Physical reading absent" and "outside the scope of these samples" are positions about evidence, not verdicts about a listener.
  unknownPhysical:true,userAssessment:null,levelForecast:null};
}
