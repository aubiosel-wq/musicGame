import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for(const [file,namespace] of [
 ['provenance-independence-archive','pia'],
 ['occlusion-routing-corridor','orc'],
]){
 test(file+' uses one reciprocal native scene route without replacing game controls',()=>{
  const html=readFileSync(new URL('../'+file+'.html',import.meta.url),'utf8');
  const anchor=id=>(html.match(new RegExp('<a\\b[^>]*\\bid="'+id+'"[^>]*>','gu'))??[]);
  const entry=anchor(namespace+'-stage-entry'),back=anchor(namespace+'-stage-return');
  assert.equal(entry.length,1);assert.equal(back.length,1);
  assert.match(entry[0],new RegExp('href="#'+namespace+'-stage-title"','u'));
  assert.match(back[0],new RegExp('href="#'+namespace+'-stage-entry"','u'));
  assert.equal((html.match(new RegExp('<h2\\b[^>]*\\bid="'+namespace+'-stage-title"[^>]*tabindex="-1"','gu'))??[]).length,1);
  assert.ok(html.indexOf(entry[0])<html.indexOf('data-'+namespace+'-study'));
  assert.ok(html.indexOf('id="'+namespace+'-arrival"')<html.indexOf('id="'+namespace+'-canvas"'));
  assert.doesNotMatch(entry[0]+back[0],/on(?:click|keydown)=|target=|download|javascript:/iu);
 });
}
