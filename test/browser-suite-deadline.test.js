import test from 'node:test';
import assert from 'node:assert/strict';
import helpers from '../qa/browser-suite-deadline.cjs';
const {fixtureDeadline}=helpers;
test('the multi-room smoke watchdog scales separately from individual playable fixtures',()=>{
 assert.equal(fixtureDeadline('spotting-room.cjs',70),90_000);
 assert.equal(fixtureDeadline('timing-calibration.cjs',200),90_000);
 assert.equal(fixtureDeadline('smoke-field-studies.cjs',10),90_000);
 assert.equal(fixtureDeadline('smoke-field-studies.cjs',70),198_000);
 assert.equal(fixtureDeadline('smoke-field-studies.cjs',5_000),360_000);
 assert.throws(()=>fixtureDeadline('smoke-field-studies.cjs',NaN));
});
