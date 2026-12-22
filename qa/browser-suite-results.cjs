'use strict';

const timing = require('./first-player-timing-receipt.cjs');

// Keep the default fail-fast behavior. A cumulative audit may continue past
// a failure, but missing, timed-out and failed fixtures never become passes.
function classifyFixture(result, name) {
  if (result.error) {
    return { outcome: result.error.code === 'ETIMEDOUT' ? 'timeout' : 'error',
      detail: result.error.code || 'unknown' };
  }
  if (result.signal) return { outcome: 'signal', detail: result.signal };
  if (timing.isTimingFixture(name) && result.status === 2 && timing.hasTimingMarker(result.raw,result.engine))
    return { outcome: 'incomplete', detail: 2 };
  if (result.status !== 0) return { outcome: 'failed', detail: result.status };
  return { outcome: 'passed' };
}

async function runFixtures(names, runOne, report, keepGoing = false) {
  const checks = [];
  for (const name of names) {
    let result;
    try { result = await runOne(name); }
    catch (error) { result = { error }; }
    const row = { name, ...classifyFixture(result, name) };
    checks.push(row);
    report(row);
    if (row.outcome !== 'passed' && !keepGoing) break;
  }
  return {
    checks,
    notRun: names.slice(checks.length),
    ok: checks.length === names.length && checks.every(({ outcome }) => outcome === 'passed')
  };
}

module.exports = { classifyFixture, runFixtures };
