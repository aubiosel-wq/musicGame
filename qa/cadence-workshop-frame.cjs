'use strict';

// The HTML default bitmap is already 300x150. Width alone is not a render
// receipt, and scrollIntoView does not deliver Resize/Intersection observers.
async function paintedCadenceFrame(page,{bitmap=true}={}){
 const canvas=page.locator('#cad-canvas');
 await canvas.scrollIntoViewIfNeeded();
 // Check and capture in the same browser task. Never compare an empty default
 // canvas or a previous-size frame. Retain exact PNG bytes when requested.
 const handle=await page.waitForFunction(bitmap=>{
  const el=document.getElementById('cad-canvas');
  if(!el||el.hidden||document.hidden||(document.fonts&&document.fonts.status!=='loaded'))return false;
  const r=el.getBoundingClientRect(),w=el.clientWidth,h=el.clientHeight;
  if(r.right<=0||r.left>=innerWidth||r.bottom<=0||r.top>=innerHeight||w<245||h<486)return false;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr))return false;
  if(el.getContext('2d')?.getImageData(0,0,1,1).data[3]!==255)return false;
  return {width:el.width,height:el.height,logical:[w,h],cssRect:[r.width,r.height],png:bitmap?el.toDataURL():null};
 },bitmap,{polling:25,timeout:5000});
 try{return await handle.jsonValue();}finally{await handle.dispose();}
}

// Returning to an existing size after an offscreen control action can briefly
// leave a same-size, valid-looking bitmap from the previous view. Force an
// intervening real browser size/paint so the next exact-size read must come
// from the current view. This is test-only and never alters a room's drawing.
async function freshCadenceFrame(page){
 const viewport=page.viewportSize();
 if(!viewport)throw Error('Cadence frame comparison needs a controlled viewport');
 const home=await paintedCadenceFrame(page,{bitmap:false});
 try{
  await page.setViewportSize({...viewport,width:viewport.width+8});
  const neighbor=await paintedCadenceFrame(page,{bitmap:false});
  if(neighbor.width===home.width&&neighbor.height===home.height)
   throw Error('Cadence neighboring viewport did not change actual bitmap dimensions');
 }finally{await page.setViewportSize(viewport);}
 const frame=await paintedCadenceFrame(page);
 if(frame.width!==home.width||frame.height!==home.height||
    frame.logical.some((x,i)=>x!==home.logical[i])||frame.cssRect.some((x,i)=>x!==home.cssRect[i]))
  throw Error('Cadence viewport did not restore original bitmap dimensions');
 return frame;
}

module.exports={paintedCadenceFrame,freshCadenceFrame};
