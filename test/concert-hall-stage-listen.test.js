import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../concert-hall.html',import.meta.url),'utf8');
const first=id=>html.indexOf('id="'+id+'"');
test('one existing listen transport sits with the stage legend before the exercise console',()=>{
 const legend=first('hall-phase'),controls=first('hall-listen-controls'),play=first('hall-listen'),
  voiceA=first('hall-voice-a'),voiceB=first('hall-voice-b'),console=html.indexOf('class="hall-console"');
 assert.ok(legend>0&&legend<controls&&controls<play&&play<voiceA&&voiceA<voiceB&&voiceB<console);
 for(const id of ['hall-listen-controls','hall-listen','hall-voice-a','hall-voice-b'])
  assert.equal(html.match(new RegExp('id="'+id+'"','g')).length,1,id);
 assert.match(html,/id="hall-listen"[^>]*aria-describedby="hall-instructions"/);
});
test('later exercise-only actions are after the stage controls and start hidden',()=>{
 for(const id of ['hall-conduct-controls']){
  assert.ok(first(id)>first('hall-voice-b'));
  assert.match(html,new RegExp('id="'+id+'"[^>]*hidden'));
 }
});
