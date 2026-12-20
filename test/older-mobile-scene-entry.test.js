import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const pages=[
 ['live-settlement-exchange','lse','route-title','station'],
 ['shamisen-resonance-witness','srw','stage-title','transport']
];
for(const [page,ns,heading,skip] of pages)test(page+' uses distinct native links for scene and original skip',()=>{
 const html=readFileSync(new URL('../'+page+'.html',import.meta.url),'utf8');
 const seek=id=>(html.match(new RegExp('<a\\b[^>]*\\bid="'+id+'"[^>]*>','gu'))??[]);
 const e=seek(ns+'-stage-entry'),b=seek(ns+'-stage-return');
 assert.equal(e.length,1);assert.equal(b.length,1);
 assert.match(e[0],new RegExp('href="#'+ns+'-'+heading+'"','u'));
 assert.match(b[0],new RegExp('href="#'+ns+'-stage-entry"','u'));
 assert.match(html,new RegExp('<h2\\b[^>]*id="'+ns+'-'+heading+'"[^>]*tabindex="-1"','u'));
 assert.match(html,new RegExp('<a\\b[^>]*class="'+ns+'-skip"[^>]*href="#'+ns+'-'+skip+'"','u'));
 assert.ok(html.indexOf(e[0])<html.indexOf('data-'+ns+'-study'));
 assert.ok(html.indexOf(b[0])<html.indexOf('id="'+ns+'-canvas"'));
 assert.doesNotMatch(e[0]+b[0],/on(?:click|keydown)=|target=|download|javascript:/iu);
});
