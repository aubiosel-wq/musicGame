const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const mandatory=[['intro',24],['guided-research',4],['thesis',4],['read-english',2],['intro-seminar',4],['musicology-lecture',12],['musicology-seminar',4],['intermediate-harmony',4],['solfege-a',8]];
const elective=[['advanced-harmony',4,4],['research-related-foundations',12,20],['study-trip',2,2],['non-english-reading',4,4],['secondary-performance',4,4],['department-performance',4,4]];
const areas=['western-history','japan-history','asia-history','aesthetics','theory','ethnomusicology'];
const text=value=>typeof value==='string'&&value.trim().length>0;
function audit(data,registered){
 assert.equal(data.id,'TUA-MUSICOLOGY-2026');
 assert.equal(data.catalog,'2026');
 assert.deepEqual(data.sourcePages,{printed:42,pdfOneBased:46});
 assert.equal(data.completeDegreeCoverage,null,'Course-table scope is not degree coverage');
 assert.equal(data.gameCredit,0,'No game activity awards degree credit');
 for(const source of Object.values(data.sources)){
  const u=new URL(source);
  assert.equal(u.protocol,'https:');
  assert.match(u.hostname,/(^|\.)geidai\.ac\.jp$/);
 }
 assert.equal(new URL(data.sources.curriculum).hash,'#page=46');
 const {credits:c,commonBreakdown:g}=data;
 assert.deepEqual(c,{requiredSpecialist:66,electiveSpecialist:28,generalEducation:16,language:14,total:124});
 assert.equal(c.requiredSpecialist+c.electiveSpecialist+c.generalEducation+c.language,c.total);
 assert.deepEqual(data.required.map(({id,credits})=>[id,credits]),mandatory);
 assert.equal(data.required.reduce((n,x)=>n+x.credits,0),c.requiredSpecialist);
 assert.deepEqual(data.specialistElectiveGroups.map(({id,range})=>[id,...range]),elective);
 assert.deepEqual(g,{generalChoiceRange:[8,16],foundationsOptionCredits:8,languageI:10,languageII:4});
 assert.equal(g.languageI+g.languageII,c.language);
 assert.deepEqual(data.areas.map(({id})=>id),areas);
 assert.ok(data.notes.length&&data.notes.every(text));
 assert.ok(text(data.scope));
 const references=new Set(),sets=[data.required,data.areas],counts=sets.map(rows=>{
  const s={partial:0,gap:0,external:0};
  for(const x of rows){
   assert.ok(text(x.focus??x.skill)&&text(x.unverified));
   assert.ok(Object.hasOwn(s,x.status));
   s[x.status]++;
   if(x.status==='partial'){assert.ok(registered.has(x.room),'Missing registered room '+x.room);references.add(x.room);}
   else {assert.equal(x.room,null,'Open gaps and real academic work cannot be certified by a route');}
  }
  return s;
 });
 for(const key of ['guided-research','thesis'])assert.equal(data.required.find(x=>x.id===key).status,'external');
 return {scope:data.id,catalogYear:data.catalog,requirements:counts[0],directions:counts[1],
  uniqueSoftwareRoomReferences:references.size,degreeCoverage:null,gameCredit:0};
}
async function run(root=resolve(__dirname,'..')){
 const {FIELD_STUDIES}=await import(pathToFileURL(resolve(root,'src/field-studies.js')).href);
 return audit(JSON.parse(readFileSync(resolve(root,'docs/geidai-musicology-2026.json'),'utf8')),
  new Set(FIELD_STUDIES.map(({id})=>id)));
}
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={audit,run};
