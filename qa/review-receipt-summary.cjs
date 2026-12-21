'use strict';

const {readRun} = require('./review-shard-state.cjs');

const schema = 'overtone-review-receipt-summary-v1';
const limitation = 'This checks one stationary supplied pack for internal consistency. Its scope is the declared plan; a matching manifest pin does not authenticate log or receipt origin, prove the fixture list matches Git, or prove all attempts were supplied. Pending starts and incomplete results with null logs have no verified raw log. The browser version is the runner probe, not a per-fixture measurement. This does not verify device, learner, teaching, degree or AAA acceptance.';
const usage = 'usage: node qa/review-receipt-summary.cjs <pack-dir> [--expect-manifest <sha256>]';

function summarize(directory, expectedManifestHash) {
  const {plan,manifestHash,results,pending,notRun,counts,firstRed,status} = readRun(directory,expectedManifestHash);
  const {head,tree,build,engine,engineVersion,scope,fixtures} = plan;
  if (!['all','selected'].includes(scope) || (scope === 'all' && fixtures[0] !== 'smoke-field-studies.cjs'))
    throw Error('Invalid strict runner scope or fixture plan');
  const firstNonPass = results.find(row => row.status !== 'passed') ??
    (pending ? {...pending,status:'pending'} :
      notRun.length ? {index:results.length,fixture:notRun[0],status:'unrun'} : null);
  return {schema, limitation, status, manifestHash, manifestPinVerified:expectedManifestHash !== undefined,
    plan:{head,tree,build,engine,engineVersion,scope,fixtures}, planned:fixtures.length,
    counts,pending,notRun,firstRed,firstNonPass,results};
}

function main(args) {
  try {
    if (args.length === 1 && ['-h','--help'].includes(args[0])) {
      console.log(usage);
      return 0;
    }
    if (!(args[0] && !args[0].startsWith('--') &&
      (args.length === 1 || (args.length === 3 && args[1] === '--expect-manifest'))))
      throw Error(usage);
    const receipt = summarize(args[0],args[2]);
    console.log(JSON.stringify(receipt,null,2));
    return {passed:0,failed:1,'not-tested':3}[receipt.status];
  } catch (e) {
    console.log(JSON.stringify({schema,limitation,status:'invalid',reason:e.code ?? e.message},null,2));
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = {summarize};
