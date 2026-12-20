'use strict';

const { execFileSync } = require('node:child_process');

function snapshot(root, runGit = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })) {
  const commit = runGit(['rev-parse', '--verify', 'HEAD^{commit}']).trim();
  const tree = runGit(['rev-parse', '--verify', 'HEAD^{tree}']).trim();
  if (![commit, tree].every(value => /^[0-9a-f]{40}$/.test(value))) throw Error('Unexpected Git object format');
  const clean = runGit(['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']) === '';
  return { commit, tree, clean };
}

async function probe(root, env = process.env, dependencies = {}) {
  const git = dependencies.snapshot ?? snapshot;
  const before = git(root);
  if (!before.clean) throw Error('Review evidence requires a clean checkout; place logs outside the repository');
  const engine = env.QA_BROWSER || 'chromium';
  if (!['chromium', 'webkit'].includes(engine)) throw Error('Unsupported review engine: ' + engine);
  const pw = dependencies.playwright ?? require('playwright');
  // The legacy full suite contains fixture-specific launch options. Capture
  // the driver probe only, never claim that every fixture used these options.
  const browser = await pw[engine].launch({headless: true,
    ...(env.BROWSER_EXECUTABLE ? {executablePath: env.BROWSER_EXECUTABLE} : {})});
  let engineVersion;
  try { engineVersion = browser.version(); }
  finally { await browser.close(); }
  if (typeof engineVersion !== 'string' || engineVersion.trim() === '') throw Error('Browser returned no version');
  return {
    provenance: { ...before, engine, engineVersion },
    ensureUnchanged() {
      const after = git(root);
      if (!after.clean || after.commit !== before.commit || after.tree !== before.tree)
        throw Error('Checkout changed during browser review; do not certify this run');
    }
  };
}

module.exports = { snapshot, probe };
