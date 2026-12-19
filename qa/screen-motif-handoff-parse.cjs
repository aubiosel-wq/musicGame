// Bounded independent parser for the explicit-status format this exporter writes.
// Not a general validator for all legal MIDI files.
'use strict';
const A = require('node:assert/strict');
function parseHandoffMidi(input) {
  const bytes=Buffer.from(input);
  A.ok(bytes.length<8192&&bytes.length>=38,'unexpected size');
  A.equal(bytes.toString('ascii',0,4),'MThd');
  A.equal(bytes.readUInt32BE(4),6);
  A.equal(bytes.readUInt16BE(8),1);
  A.equal(bytes.readUInt16BE(10),3);
  A.equal(bytes.readUInt16BE(12),480);
  let cursor=14;
  const tracks=[];
  for(let i=0;i<3;i++){
    A.equal(bytes.toString('ascii',cursor,cursor+4),'MTrk');
    let left=cursor+8, end=left+bytes.readUInt32BE(cursor+4), tick=0;
    A.ok(end<=bytes.length&&end>left);
    const trace=[];
    function byte(){A.ok(left<end,'event overreads declared track boundary');return bytes[left++];}
    function vlq(){
      let out=0;
      for(let j=0;j<4;j++){
        const x=byte();if(j===0)A.notEqual(x,128,'noncanonical leading zero');
        out=128*out+(x&127);
        if(x<128)return out;
      }
      throw Error('oversize delta');
    }
    while(left<end){
      tick+=vlq();const status=byte();
      if(status===255) {
        const meta=byte(),size=vlq();A.ok(left+size<=end);
        const payload=bytes.subarray(left,left+size);left+=size;
        trace.push({kind:'meta',meta,tick,payload});
        if(meta===47){A.equal(size,0);A.equal(left,end,'track end must be final');break;}
        continue;
      }
      A.ok(status>=128&&status<240,'unexpected status');
      const kind=status>>4,channel=status&15,note=byte(),velocity=kind===12?null:byte();
      A.ok(note<=127&&(velocity===null||velocity<=127),'malformed channel data');
      trace.push({kind,channel,tick,note,velocity});
    }
    A.deepEqual([trace.at(-1)?.kind,trace.at(-1)?.meta],['meta',47]);
    cursor=end;tracks.push(trace);
  }
  A.equal(cursor,bytes.length,'bytes after final track');
  return tracks;
}
function nearHalfTick(tick,ms) { return 2*Math.abs(tick*500000 - Math.round(ms*1000)*480)<=500000; }
module.exports={parseHandoffMidi,nearHalfTick};
