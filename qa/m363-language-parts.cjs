// Tests explicit language-of-parts markup in three existing rooms. This is
// DOM/functional browser evidence, not an actual screen-reader speech result.
'use strict';
const A = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve, sep, extname } = require('node:path');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const P = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const port = Number(process.env.QA_PORT || 7484);
const tree = process.env.QA_TREE || resolve(__dirname, '..');
const base = 'http://127.0.0.1:' + port;
const baseline = process.env.QA_M363_BASELINE === '1';
const built = process.env.QA_STATIC_DIR ? resolve(process.env.QA_STATIC_DIR) : null;
const FR = 'french-word-boundary-route';
const IT = 'italian-stop-diction-studio';
const DE = 'german-lyric-bridge';
const cases = {
  [FR]: [['les hommes', 'les harpes'], ['les hiboux', 'les hivers']],
  [IT]: [['fato', 'fatto'], ['tuta', 'tutta']],
  [DE]: [['bieten', 'bitten'], ['füllen', 'fühlen']],
};
const prefixes = { [FR]: 'fwr-', [IT]: 'ids-', [DE]: 'glb-' };
const set = (p, room) => name => p.locator('#' + prefixes[room] + name);
const cleanChinese = /[\u3400-\u9fff]/;

async function newRoom(b, room, noCanvas) {
  const p = await b.newPage({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(6500);
  const pageErrors = [], outside = [], badResponses = [];
  p.on('pageerror', e => pageErrors.push(e.message));
  p.on('response', r => {
    if (r.status() > 399 && r.url().startsWith(base + '/') && !r.url().endsWith('/favicon.ico'))
      badResponses.push([r.status(), r.url()]);
  });
  await p.route('**/*', r => {
    if (r.request().url().startsWith(base + '/')) return r.continue();
    outside.push(r.request().url()); return r.abort();
  });
  if (noCanvas) await p.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  A.equal((await p.goto(base + '/' + room + '.html')).status(), 200);
  const q = set(p, room);
  const choice = room === FR ? 'lane' : room === IT ? 'take' : 'word';
  await q(choice).locator('option').nth(1).waitFor({ state: 'attached' });
  A.equal(await p.locator('html').getAttribute('lang'), 'zh-CN');
  A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (noCanvas) {
    await q('fallback').waitFor({ state: 'visible' });
    A.ok(await q('canvas').isHidden());
  } else await q('canvas').waitFor({ state: 'visible' });
  return { p, q, choice, close: async () => {
    A.deepEqual(pageErrors, []);
    A.deepEqual(outside, []);
    A.deepEqual(badResponses, []);
    await p.close();
  } };
}

async function options(q, key, language, words, values, labels = words) {
  A.deepEqual(await q(key).locator('option').evaluateAll(ns => ns.map(n => [
    n.value, n.textContent, n.getAttribute('lang'), n.childNodes.length,
  ])), labels.map((text, i) => [values[i], text, language, 1]));
  A.ok(words.every((text, i) => labels[i].includes(text) && !cleanChinese.test(labels[i])));
}

async function mixed(target, language, words) {
  const observed = await target.evaluate((node, language) => ({
    plain: node.textContent,
    containerLang: node.closest('[lang]')?.getAttribute('lang'),
    parts: Array.from(node.querySelectorAll('[lang]'), n => [n.localName, n.getAttribute('lang'), n.textContent]),
    residual: (() => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[lang]').forEach(n => n.remove());
      return copy.textContent;
    })(),
  }), language);
  A.equal(observed.containerLang, 'zh-CN');
  A.deepEqual(observed.parts, words.map(word => ['span', language, word]), observed.plain);
  A.match(observed.residual, cleanChinese);
  for (const word of words) {
    A.ok(observed.plain.includes(word), observed.plain);
    A.ok(!observed.residual.includes(word), 'unmarked duplicate ' + word + ': ' + observed.plain);
  }
}

async function oldMark(b, room) {
  const r = await newRoom(b, room, true), { q, choice } = r;
  try {
    const words = cases[room][0];
    const got = await q(choice).locator('option').evaluateAll(ns => ns.map(n => [n.textContent, n.getAttribute('lang')]));
    A.equal(got.length, words.length);
    words.forEach((word, i) => {
      A.ok(got[i][0].includes(word));
      A.equal(got[i][1], null, 'this invocation is specifically the uncorrected tree');
    });
    const target = room === IT ? q('brief') : q('selection');
    A.equal(await target.locator('[lang]').count(), 0);
    A.match(await target.innerText(), new RegExp(words[0]));
    return { options: got, example: await target.innerText(), explicitLanguageParts: 0 };
  } finally { await r.close(); }
}

async function frenchDraft(q, lane, note) {
  await q('lane').selectOption(lane);
  await q('decision').selectOption(note == null ? 'no-link' : 'link');
  if (note != null) await q('placement').selectOption(String(note));
  await q('commit').press('Enter');
  A.equal(await q('rows').locator('[data-lane="' + lane + '"]').getAttribute('data-start'), note == null ? null : String(note));
}

async function french(b) {
  const r = await newRoom(b, FR, true), { p, q } = r;
  try {
    await p.locator('.fwr-reading > summary').press('Enter');
    const state = async (index, selected) => {
      const words = cases[FR][index];
      await options(q, 'lane', 'fr', words, ['a', 'b']);
      await mixed(q('selection'), 'fr', [words[selected]]);
      for (const [part, word] of words.entries()) await mixed(q('rows').locator('li').nth(part), 'fr', [word]);
      A.ok(await q('score-text').locator('li').first().isVisible());
      await mixed(q('score-text').locator('li').first(), 'fr', [words[selected]]);
    };
    const hidden = async () => {
      A.ok(await q('lexical-panel').isHidden());
      A.equal(await q('lexical-data').textContent(), '');
    };
    await state(0, 0); await hidden();
    await frenchDraft(q, 'a', 716); await frenchDraft(q, 'b', null);
    await q('check').press('Enter');
    A.equal(await q('result').getAttribute('data-pass'), null, 'metadata cannot count as revealed answer/evidence');
    await p.evaluate(() => {
      const target = document.querySelector('#fwr-selection');
      window.__m363SelectionMutations = 0;
      new MutationObserver(changes => window.__m363SelectionMutations += changes.length)
        .observe(target, { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await q('lexical-toggle').press('Enter');
    const reveal = q('lexical-data').locator('li');
    A.ok(await q('lexical-panel').isVisible());
    await mixed(reveal.nth(0), 'fr', ['les hommes', 'h muet']);
    await mixed(reveal.nth(1), 'fr', ['les harpes', 'h aspiré']);
    A.equal(await q('lexical-data').locator('a').count(), 2);
    A.equal(await p.evaluate(() => window.__m363SelectionMutations), 0, 'lexical reflection reannounced unchanged selection');
    await q('check').press('Enter');
    A.equal(await q('result').getAttribute('data-pass'), 'true');
    await q('lexical-toggle').press('Enter'); await hidden();
    await q('play-bare').press('Enter');
    await p.waitForFunction(() => /正在试听|播放完毕/.test(document.querySelector('#fwr-audio').textContent));
    await mixed(q('audio'), 'fr', ['les harpes']);
    await p.waitForFunction(() => document.querySelector('#fwr-audio').textContent.includes('播放完毕'));
    await mixed(q('audio'), 'fr', ['les harpes']);
    await q('transfer').press('Enter');
    await state(1, 0); await hidden();
    await frenchDraft(q, 'a', null); await frenchDraft(q, 'b', 636);
    await q('check').press('Enter');
    A.equal(await q('result').getAttribute('data-pass'), null);
    await q('lexical-toggle').press('Enter');
    await mixed(reveal.nth(0), 'fr', ['les hiboux', 'h aspiré']);
    await mixed(reveal.nth(1), 'fr', ['les hivers', 'h muet']);
    await q('check').press('Enter');
    A.equal(await q('result').getAttribute('data-pass'), 'true');
    await state(1, 1);
    return { noCanvas: true, lexicalGateUnchanged: true, unmodifiedSelectionNotReannounced: true, taggedNativeNaturalAudioStatus: true, guideAndTransfer: true };
  } finally { await r.close(); }
}

async function italian(b) {
  const r = await newRoom(b, IT, true), { p, q } = r;
  try {
    const state = async index => {
      const words = cases[IT][index];
      await options(q, 'take', 'it', words, ['a', 'b'], words.map((s, i) => (i ? 'B' : 'A') + ' · ' + s));
      A.equal(await q('take').getAttribute('aria-describedby'), 'ids-take-key');
      A.match(await q('take-key').innerText(), /A 短闭塞.*B 长闭塞/);
      await mixed(q('brief'), 'it', words);
      for (const [i, take] of ['a','b'].entries())
        await mixed(q('trajectories').locator('[data-take="' + take + '"] h3'), 'it', [words[i]]);
      A.deepEqual(await q('source').locator('li[data-vowel]').evaluateAll(ns => ns.map(n =>
        [n.dataset.vowel, n.dataset.midi, n.dataset.atMs])),
        index === 0 ? [['a', '60', '0'], ['o', '62', '880']] : [['u', '65', '0'], ['a', '64', '920']]);
    };
    await state(0);
    for (const [index, setup] of [[0, { cuts: [14, 11], next: 16 }], [1, { cuts: [18, 14], next: 20 }]]) {
      if (index === 1) { await q('transfer').press('Enter'); await state(index); }
      for (const [i, take] of ['a','b'].entries()) {
        await q('take').selectOption(take);
        await q('cut').selectOption(String(setup.cuts[i]));
        await q('next').selectOption(String(setup.next));
        await q('release').selectOption('one');
        await q('commit').press('Enter');
        A.equal(await q('trajectories').locator('[data-take="' + take + '"]').getAttribute('data-next-tick'), String(setup.next));
      }
      await q('check').press('Enter');
      A.equal(await q('result').getAttribute('data-reason'), 'listen', 'language markup cannot bypass listening gate');
      for (const take of ['a','b']) {
        await q('play-' + take).press('Enter');
        await p.waitForFunction(take => document.querySelector('#ids-play-proof').dataset[take + 'Complete'] === 'true', take);
      }
      await q('check').press('Enter');
      A.equal(await q('result').getAttribute('data-pass'), 'true', await q('feedback').innerText());
      await state(index);
    }
    return { noCanvas: true, untouchedNotation: true, syntheticEvidenceGateUnchanged: true, guideAndTransfer: true };
  } finally { await r.close(); }
}

async function german(b) {
  const r = await newRoom(b, DE, true), { p, q } = r;
  try {
    const state = async (i, selected) => {
      const words = cases[DE][i];
      const gloss = i === 0 ? ['提供', '请求'] : ['装满', '感受'];
      await options(q, 'word', 'de', words, ['0', '1']);
      A.equal(await q('word').getAttribute('aria-describedby'), 'glb-word-gloss');
      A.match(await q('word-gloss').innerText(), new RegExp(gloss[selected]));
      A.equal(await q('word-gloss').locator('[lang]').count(), 0);
      await mixed(q('selection'), 'de', [words[selected]]);
      A.deepEqual(await q('rows').locator('li > strong[lang=de]').allTextContents(), words);
    };
    await state(0, 0);
    await q('word').selectOption('1');
    await state(0, 1);
    await q('source').press('Enter');
    await p.waitForFunction(() => document.querySelector('#glb-audio').textContent.includes('正在试听'));
    await mixed(q('audio'), 'de', ['bitten']);
    await q('stop').press('Enter');
    A.ok(await q('source').evaluate(n => n === document.activeElement));
    A.equal(await q('audio').locator('[lang]').count(), 0, 'generic stop notice must be untagged Chinese');
    for (const [index, marks] of [[0, [['iː', 20], ['ɪ', 22]]], [1, [['ʏ', 14], ['yː', 18]]]]) {
      if (index === 1) { await q('transfer').press('Enter'); await state(index, 0); }
      for (const [j, [ipa, bridge]] of marks.entries()) {
        await q('word').selectOption(String(j));
        for (const [kind, v] of [['ipa', ipa], ['carry', 'continue'], ['bridge', bridge]]) {
          await q('kind').selectOption(kind); await q('choice').selectOption(String(v)); await q('commit').press('Enter');
        }
        A.equal(await q('rows').locator('li[data-word="' + j + '"]').getAttribute('data-bridge'), String(bridge));
        await state(index, j);
      }
      await q('check').press('Enter');
      A.equal(await q('result').getAttribute('data-pass'), 'true');
      for (const [j, word] of cases[DE][index].entries())
        await mixed(q('feedback').locator('li').nth(j), 'de', [word]);
    }
    return { noCanvas: true, nativeChineseGlossRemainsSeparate: true, mixedAudioStatusAndFocusReturn: true, guideAndTransfer: true };
  } finally { await r.close(); }
}

async function stagePreview(b, room) {
  const r = await newRoom(b, room, false), { q, p } = r;
  try {
    await q('canvas').scrollIntoViewIfNeeded();
    await p.waitForFunction(id => document.getElementById(id).getBoundingClientRect().top < innerHeight
      && document.getElementById(id).height > 150, prefixes[room] + 'canvas');
    const isFrench = room === FR;
    const status = q(isFrench ? 'preview' : 'hover'), key = isFrench ? 'lane' : 'word';
    const before = await q(key).inputValue();
    await q('canvas').press(isFrench ? '3' : 'ArrowLeft');
    await mixed(status, isFrench ? 'fr' : 'de', [cases[room][0][0]]);
    await q('canvas').press('ArrowRight');
    await mixed(status, isFrench ? 'fr' : 'de', [cases[room][0][1]]);
    A.equal(await q(key).inputValue(), before, 'canvas preview must not mutate live selection');
    await q(key).focus();
    A.equal(await status.locator('[lang]').count(), 0);
    return true;
  } finally { await r.close(); }
}

async function host() {
  if (built) {
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
    const s = createServer(async (request, response) => {
      try {
        const url = new URL(request.url, base).pathname;
        if (url === '/favicon.ico') { response.writeHead(204).end(); return; }
        const path = resolve(built, '.' + (url === '/' ? '/index.html' : url));
        if (!path.startsWith(built + sep)) { response.writeHead(404).end(); return; }
        const data = await readFile(path);
        response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }).end(data);
      } catch { response.writeHead(404).end(); }
    });
    s.listen(port, '127.0.0.1');
    await once(s, 'listening');
    return async () => { await new Promise(done => s.close(done)); };
  }
  const s = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: tree });
  const exited = once(s, 'exit');
  A.ok(await Promise.race([once(s.stdout, 'data').then(([c]) => String(c).includes(base)), exited.then(() => false)]),
    'local room server failed');
  return async () => { if (s.exitCode === null && s.signalCode === null) { s.kill(); await exited; } };
}

(async () => {
  A.ok(Object.hasOwn({ chromium: true, webkit: true }, engine));
  A.ok(Number.isInteger(port) && port >= 1025 && port <= 65535);
  const closeHost = await host();
  let b;
  try {
    b = await P[engine].launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}) });
    const result = {};
    if (baseline) {
      for (const room of [FR, IT, DE]) result[room] = await oldMark(b, room);
    } else {
      for (const [name, check] of [[FR, french], [IT, italian], [DE, german]]) result[name] = await check(b);
      for (const room of [FR, DE]) result[room].taggedCanvasPreviewsWithoutSelection = await stagePreview(b, room);
    }
    console.log(JSON.stringify({ engine, version: b.version(), baseline, treeKind: built ? 'build' : 'source', result,
      scope: 'Language metadata, legitimate controls and existing evidence gating, not assistive speech output.' }));
  } finally {
    await b?.close();
    await closeHost();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
