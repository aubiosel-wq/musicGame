'use strict';

// Partition the exact canonical inventory before executing any fixtures. A
// partition is only a plan; it does not certify a commit or any browser result.
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {parseInventoryBytes} = require('./review-shard-union.cjs');

const usage = 'usage: node qa/review-regression-plan.cjs --inventory <inventory.json> --group-size <1..12>';
const check = (ok, message) => { if (!ok) throw Error(message); };

function makePlan(inventoryBytes, groupSize) {
  check(Number.isSafeInteger(groupSize) && groupSize >= 1 && groupSize <= 12, 'Group size must be 1..12');
  const {plannedFixtures,rooms} = parseInventoryBytes(inventoryBytes);
  const entries = Object.values(rooms), assigned = entries.flat().length;
  const groups = [];
  for (let firstIndex = 0; firstIndex < plannedFixtures.length; firstIndex += groupSize) {
    const fixtures = plannedFixtures.slice(firstIndex,firstIndex + groupSize);
    groups.push({id:'g' + String(groups.length).padStart(4,'0'),firstIndex,lastIndexExclusive:firstIndex + fixtures.length,fixtures});
  }
  return {schema:'overtone-review-regression-partition-v1',
    inventorySha256:createHash('sha256').update(inventoryBytes).digest('hex'),
    planned:plannedFixtures.length, roomCount:entries.length, roomFixtureCount:assigned,
    campusFixtureCount:plannedFixtures.length - assigned, groupSize, groups};
}

function main(args) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) { console.log(usage); return 0; }
  try {
    check(args.length === 4 && args[0] === '--inventory' && args[1] && !args[1].startsWith('--') &&
      args[2] === '--group-size' && /^(?:[1-9]|1[012])$/.test(args[3]),usage);
    console.log(JSON.stringify(makePlan(readFileSync(args[1]),Number(args[3])),null,2));
    return 0;
  } catch (e) {
    console.error('Review regression partition: ' + e.message);
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = {makePlan};
