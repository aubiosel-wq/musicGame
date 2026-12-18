// Synthetic editorial slates, in integer zero-origin frames. No media or grade transport.
const f=Object.freeze;
export const FPS=24,FRAME_LIMIT=1;
export const DESKS=f(['sync','spot','delivery']);
export const REASONS=f({
 verified:'两处留验来自当前锁定版，残差均合规',
 revision:'C 的留验只有旧版，不能确认为当前锁定版',
 endpoints:'首尾相合就可以，不用独立留验',
 audio:'配乐试听好听即可，不用锁定版本',
});
const event=(id,frame,label,cue=false)=>f({id,frame,label,cue});
const witness=(id,marker,version,frame,delta,role)=>f({id,marker,version,frame,delta,role});
const reels=f({
 r07:f({
  id:'r07',reel:'R07',title:'雨门夜班',version:'R07-L03',frames:f([24,96,144,216]),
  shots:f(['栏灯','发车台','雨门']),quiet:f([108,132]),quietLabel:'对讲机交接；对白从此开始，直到门铃停歇',
  events:f([
   event('light',60,'黄灯罩扣紧',true),event('prop',72,'扶手反光'),
   event('cart',96,'电车越过标线',true),event('talk',108,'对讲对白开始'),
   event('idle',120,'镜面起雾，不加新提示'),event('endTalk',132,'对白窗结束'),
   event('gate',144,'雨门完全打开',true),event('last',180,'雨帘落回暗处'),
  ]),
  witnesses:f([
   witness('b-old','B','R07-L02',90,0,'留验'),
   witness('b-lock','B','R07-L03',96,1,'留验'),
   witness('c-lock','C','R07-L03',144,-1,'留验'),
   witness('c-fit','C','R07-L03',144,0,'拟合，不作留验'),
  ]),
  review:f({B:'b-lock',C:'c-lock'}),verdict:'ready',reason:'verified',
 }),
 r11:f({
  id:'r11',reel:'R11',title:'蓝棚回收',version:'R11-L05',frames:f([18,78,132,198]),
  shots:f(['纸箱','回收轨','顶棚']),quiet:f([96,120]),quietLabel:'调度员读回收编号，只有这段需要留白',
  events:f([
   event('strap',42,'纸箱系扣合拢',true),event('stain',60,'地面水印一闪'),
   event('rail',78,'回收轨抵达画边',true),event('talk',96,'读号开始'),
   event('shine',108,'顶部反光经过'),event('endTalk',120,'读号结束'),
   event('neutral',132,'剪辑切进顶棚，不加新提示'),event('roll',156,'卷棚轴锁止',true),
  ]),
  witnesses:f([
   witness('b-locked','B','R11-L05',78,-1,'留验'),
   witness('b-fit','B','R11-L05',78,0,'拟合，不作留验'),
   witness('c-before','C','R11-L04',138,0,'留验'),
   witness('c-front','C','R11-L05',132,0,'拟合，不作留验'),
  ]),
  review:f({B:'b-locked',C:'c-before'}),verdict:'hold',reason:'revision',
 }),
});
export const REELS=reels;
export const sec=frame=>Number(frame/FPS).toFixed(3)+' s';
export const fresh=()=>({review:{B:'',C:''},cues:{},silence:[null,null],verdict:'',reason:''});
export const shots=reel=>reel.frames.slice(0,-1).map((start,i)=>({name:reel.shots[i],start,end:reel.frames[i+1]}));
export const targets=reel=>reel.events.filter(x=>x.cue);
export function witnessStatus(reel,label,id){
 const row=reel.witnesses.find(x=>x.id===id&&x.marker===label);
 if(!row)return 'missing';
 if(row.role!=='留验')return 'fitting';
 if(row.version!==reel.version)return 'version';
 const expected=reel.frames[label==='B'?1:2];
 if(row.frame!==expected)return 'frame';
 return Math.abs(row.delta)<=FRAME_LIMIT?'matched':'tolerance';
}
export const nightWindow=(frame,[a,b])=>Number.isInteger(frame)&&frame>=a&&frame<b;
export function check(reel,draft){
 const sB=witnessStatus(reel,'B',draft?.review?.B),sC=witnessStatus(reel,'C',draft?.review?.C);
 const reviewB=draft?.review?.B===reel.review.B;
 const reviewC=draft?.review?.C===reel.review.C;
 const locked=reviewB&&reviewC&&sB==='matched'&&sC==='matched';
 const holdEvidence=reviewB&&reviewC&&sB==='matched'&&sC==='version';
 const silent=draft?.silence?.[0]===reel.quiet[0]&&draft?.silence?.[1]===reel.quiet[1];
 const allowed=targets(reel),cues=allowed.map(e=>{
  const chosen=draft?.cues?.[e.id];
  return {id:e.id,fit:chosen===e.frame,quiet:nightWindow(chosen,reel.quiet)};
 });
 const pairMatches=cues.every(x=>x.fit&&!x.quiet);
 const resolution=draft?.verdict===reel.verdict&&draft?.reason===reel.reason&&
  (reel.verdict==='ready'?locked:holdEvidence);
 const pass=reviewB&&reviewC&&silent&&pairMatches&&resolution;
 return {pass,reviewB,reviewC,witnesses:{B:sB,C:sC},locked,holdEvidence,silent,cues,pairMatches,resolution,
  disposition:pass?reel.verdict:null,mayIssue:pass&&reel.verdict==='ready'};
}
export function makePacket(reel,draft){
 if(!check(reel,draft).mayIssue)return null;
 return {
  schema:'overtone-s06-ref-slate-v1',scope:'original synthetic example, timing metadata only',
  reel:reel.reel,pictureVersion:reel.version,fps:FPS,originFrame:0,disposition:'READY',
  cuts:reel.frames.slice(),pictureStart:reel.frames[0],pictureOutExclusive:reel.frames.at(-1),
  evidence:['B','C'].map(marker=>{
   const x=reel.witnesses.find(w=>w.id===draft.review[marker]);
   return {marker,version:x.version,frame:x.frame,residualFrames:x.delta,independent:true};
  }),
  cueIntent:targets(reel).map(e=>({frame:draft.cues[e.id],what:e.label})),
  silence:{startInclusive:draft.silence[0],endExclusive:draft.silence[1]},
 };
}
