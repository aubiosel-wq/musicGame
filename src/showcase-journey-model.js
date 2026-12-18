export const JOURNEY_KEY='overtone-showcase-journey-v1';
export const STOPS=Object.freeze([
  {id:'contour-relay',file:'contour-relay.html',verb:'听出轮廓',title:'听辨席',detail:'在不同音区辨认旋律的上行、下行与同音。'},
  {id:'tie-engraving',file:'tie-engraving.html',verb:'写清延音',title:'排谱席',detail:'在新的复合拍里，让同一长音跨过小节而不重起。'},
  {id:'arrangement-atelier',file:'arrangement-atelier.html',verb:'交接主题',title:'合奏席',detail:'把不变的旋律交给新组合，安排可以实际发声的伴奏。'},
]);
export const tokenOK=t=>typeof t==='string'&&/^[a-f0-9]{24}$/.test(t);
export function readShowcase(raw){
  try{
    const x=typeof raw==='string'?JSON.parse(raw):raw;
    if(!tokenOK(x?.token)||!Array.isArray(x.done)||x.done.length>STOPS.length)return null;
    if(!x.done.every((id,i)=>id===STOPS[i].id))return null;
    return {token:x.token,done:x.done.slice()};
  }catch{return null;}
}
export function newShowcase(token){return tokenOK(token)?{token,done:[]}:null;}
export function recordShowcase(state,token,room){
  const saved=readShowcase(state);
  if(!saved||saved.token!==token||STOPS[saved.done.length]?.id!==room)return saved;
  return {token,done:[...saved.done,room]};
}
export function nextShowcase(state){
  const saved=readShowcase(state),stop=saved&&STOPS[saved.done.length];
  return stop?{...stop,href:'/'+stop.file+'?showcase='+saved.token}:null;
}
