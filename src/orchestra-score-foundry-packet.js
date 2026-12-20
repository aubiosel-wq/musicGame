// Deterministic ZIP with stored UTF-8 entries (APPNOTE file layout).
// Only flat names produced by our orchestra exporter are accepted.
const TABLE=Uint32Array.from({length:256},(_,n)=>{
 for(let j=0;j<8;j++)n=n&1?(n>>>1)^0xedb88320:n>>>1;
 return n>>>0;
});
function crc32(bytes){
 let state=0xffffffff;
 for(const b of bytes)state=(state>>>8)^TABLE[(state^b)&255];
 return (state^0xffffffff)>>>0;
}
function header(length,signature){
 const bytes=new Uint8Array(length),view=new DataView(bytes.buffer);
 view.setUint32(0,signature,true);
 return {bytes,u16:(o,n)=>view.setUint16(o,n,true),u32:(o,n)=>view.setUint32(o,n,true)};
}
export function createOrchestraPacketZip(files){
 if(!Array.isArray(files)||files.length!==25)throw Error('The orchestra packet needs 25 entries');
 const labels=['00-conductor-transposed.musicxml',...Array.from({length:23},(_,i)=>{
  const n=String(i+1).padStart(2,'0');return n+'-P'+n+'.musicxml';
 }),'manifest.json'];
 if(files.some((f,i)=>f?.name!==labels[i]))throw Error('Missing, misplaced or unnumbered orchestra entry');
 const encoder=new TextEncoder(),local=[],directory=[],names=new Set();
 let offset=0,dirSize=0;
 for(const {name,content} of files){
  if(typeof name!=='string'||!(/^(?:(?:[0-9]{2}-P[0-9]{2}|00-conductor-transposed)\.musicxml|manifest\.json)$/.test(name))||
   names.has(name)||typeof content!=='string'||content.length>1024*1024)throw Error('Invalid local packet entry');
  names.add(name);
  const n=encoder.encode(name),d=encoder.encode(content),crc=crc32(d);
  const h=header(30,0x04034b50);h.u16(4,20);h.u16(6,0x0800);h.u16(12,0x21);h.u32(14,crc);h.u32(18,d.length);h.u32(22,d.length);h.u16(26,n.length);
  local.push(h.bytes,n,d);
  const c=header(46,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x0800);c.u16(14,0x21);c.u32(16,crc);c.u32(20,d.length);c.u32(24,d.length);
  c.u16(28,n.length);c.u32(42,offset);directory.push(c.bytes,n);
  offset+=h.bytes.length+n.length+d.length;dirSize+=c.bytes.length+n.length;
 }
 const e=header(22,0x06054b50);e.u16(8,files.length);e.u16(10,files.length);e.u32(12,dirSize);e.u32(16,offset);
 return new Blob([...local,...directory,e.bytes],{type:'application/zip'});
}
