/* Scope-local counters, not a degree coverage metric.
   Usage: node qa/core-outcomes.cjs --scope OVT-CORE-2026.12-v1 */
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const ledger = JSON.parse(readFileSync(resolve(__dirname, '../docs/core-outcomes.json'), 'utf8'));
const args = process.argv.slice(2);
const scope = args[0] === '--scope' && args.length === 2 ? args[1] : null;
if (scope !== ledger.scope.id) {
  console.error('Use the exact frozen product scope: --scope ' + ledger.scope.id);
  process.exitCode = 2;
} else {
  const atLeastSoftware = (status) =>
    ledger.statusOrder.indexOf(status) >= ledger.statusOrder.indexOf('software-assessed');
  console.log(JSON.stringify({
    scope: ledger.scope.id,
    softwareAssessedNumerator: ledger.outcomes.filter((outcome) => atLeastSoftware(outcome.status)).length,
    frozenCoreDenominator: ledger.scope.fixedOutcomeCount,
  }));
}
