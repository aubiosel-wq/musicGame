// Invented rate units for equal-length slots; neither rates nor subtotals are device readings.
// Numeric 0 is an observed zero; null is an unobserved slot, not a zero.
const lane=(id,slots)=>Object.freeze({id,slots:Object.freeze(slots)});
const scenario=(id,label,a,b)=>Object.freeze({
  id,label,lanes:Object.freeze([lane('a',a),lane('b',b)]),
});

export const CASES=Object.freeze([
  scenario('guide','同峰异长 · 引导',[4,4,0,0],[4,4,4,0]),
  scenario('transfer','缺格档案 · 迁移',[4,4,0,0,0],[2,2,2,2,null]),
]);

const fields=Object.freeze(['a','b','relation','unknown']);
const notGraded=Object.freeze({
  pass:false,checks:Object.freeze({a:false,b:false,relation:false,unknown:false}),
});

function ownValues(draft){
  if(!draft||typeof draft!=='object'||Array.isArray(draft)
    ||![Object.prototype,null].includes(Object.getPrototypeOf(draft))
    ||Reflect.ownKeys(draft).length!==fields.length)return null;
  const descriptors=fields.map(k=>Object.getOwnPropertyDescriptor(draft,k));
  if(descriptors.some(d=>!d||!Object.hasOwn(d,'value')))return null;
  return descriptors.map(d=>d.value);
}

function evidence({slots}){
  let subtotal=0,missing=false;
  for(const rate of slots){
    if(rate===null)missing=true;
    else subtotal+=rate;
  }
  return {subtotal,missing};
}

/**
 * a/b are observed subtotals; relation compares exact full records, not those subtotals.
 * An unknown relation with incomplete evidence does not imply all orderings are possible.
 * A draft's blank value cannot satisfy even a true numeric zero.
 */
export function gradeExposure(caseId,draft){
  const sample=CASES.find(c=>c.id===caseId);
  const submitted=sample&&ownValues(draft);
  if(!submitted)return notGraded;

  const [a,b]=sample.lanes.map(evidence);
  const unknown=a.missing?(b.missing?'both':'a'):(b.missing?'b':'none');
  const relation=unknown!=='none'?'unknown':
    a.subtotal<b.subtotal?'lt':a.subtotal>b.subtotal?'gt':'eq';
  const checks=Object.freeze({
    a:submitted[0]===a.subtotal,
    b:submitted[1]===b.subtotal,
    relation:submitted[2]===relation,
    unknown:submitted[3]===unknown,
  });
  return Object.freeze({pass:Object.values(checks).every(Boolean),checks});
}
