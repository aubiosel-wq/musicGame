import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {counterpointPathEntries as entries} from '../src/counterpoint-path.js';
test('five pedagogical stages and optional pure notation map to registered lessons only',()=>{
 const route=entries(FIELD_STUDIES,'counterpoint-gallery');
 assert.deepEqual(route.map(n=>n.id),['species-counterpoint','counterpoint-gallery','species-counterpoint','suspension-workshop','florid-counterpoint','tie-engraving']);
 assert.deepEqual(route.map(n=>n.href),['./species-counterpoint.html#sc-species-one',null,'./species-counterpoint.html#sc-species-four','./suspension-workshop.html','./florid-counterpoint.html','./tie-engraving.html']);
 assert.equal(route[5].optional,true);
 assert.match(route[5].note,/不是第四类/);
 assert.match(route[3].label,/第四类局部/);
});
test('route keeps native sections and never creates a link to an unregistered scene',()=>{
 const r=entries(FIELD_STUDIES.filter(x=>x.id!=='florid-counterpoint'),'species-counterpoint');
 assert.ok(!r.some(n=>n.id==='florid-counterpoint'));
 assert.deepEqual(r.filter(n=>n.here).map(n=>n.href),['#sc-species-one','#sc-species-four']);
 assert.deepEqual(entries([],''),[]);
});
