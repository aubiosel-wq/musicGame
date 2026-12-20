import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import checker from '../qa/geidai-musicology-crosswalk.cjs';
const data=()=>JSON.parse(readFileSync(new URL('../docs/geidai-musicology-2026.json',import.meta.url),'utf8'));
const routes=d=>new Set([...d.required,...d.areas].map(x=>x.room).filter(Boolean));
test('catalog course rows and six research directions are independent, with no academic credit or denominator',async()=>{
 const report=await checker.run();
 assert.deepEqual(report.requirements,{partial:6,gap:1,external:2});
 assert.deepEqual(report.directions,{partial:3,gap:3,external:0});
 assert.equal(report.uniqueSoftwareRoomReferences,8);
 assert.equal(report.degreeCoverage,null);
 assert.equal(report.gameCredit,0);
});
test('a room cannot silently replace thesis supervision or a recorded gap',()=>{
 const d=data();
 d.required.find(x=>x.id==='thesis').room='harmony-forge';
 assert.throws(()=>checker.audit(d,routes(d)),/real academic work/);
 d.required.find(x=>x.id==='thesis').status='partial';
 assert.throws(()=>checker.audit(d,routes(d)),/external/);
});
test('different credit accounting and arbitrary-room evidence are rejected',()=>{
 const d=data();d.credits.requiredSpecialist=124;
 assert.throws(()=>checker.audit(d,routes(d)));
 const valid=data(); const good=routes(valid);good.delete('inner-voice-chamber');
 assert.throws(()=>checker.audit(valid,good),/Missing registered room/);
 valid.completeDegreeCoverage=100;
 assert.throws(()=>checker.audit(valid,routes(valid)),/degree coverage/);
});
