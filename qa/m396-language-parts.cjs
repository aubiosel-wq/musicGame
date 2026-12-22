'use strict';
// Scoped DOM language-of-parts regression, not proof of assistive speech output.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createServer } = require('node:http');
const { readFile, realpath } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const port = Number(process.env.QA_PORT || 0);
const built = process.env.QA_STATIC_DIR;
const tree = process.env.QA_TREE || resolve(__dirname, '..');
const baseline = process.env.QA_M396_BASELINE === '1'; // exact pre-fix tree only
const words = ['一の糸', '二の糸', '三の糸', '本調子', '二上り', '三下り',
  'ほんちょうし', 'にあがり', 'さんさがり', 'さわり'];
const labels = [['station-middle', '二の糸 · 中弦'], ['station-upper', '三の糸 · 高弦'],
  ['station-probe', '挑一条证据弦'], ['play-reference', '听本調子']];
const mediaTypes = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const poll = { polling: 25, timeout: 6000 };
// Independent SHA-256 of exact M395 body.textContent for each settled state.
// This checks text and whitespace even inside columns/details currently hidden.
const expected = {
  guideBefore: [27, 'ff1ef1528ea9770a1d8503f73384742c05c08b4d41787da4c9bd07a54eecb8f4'],
  guideHint: [27, 'ff1ef1528ea9770a1d8503f73384742c05c08b4d41787da4c9bd07a54eecb8f4'],
  guideEnd: [27, 'f69c311a53e4a2fcc55748d4e0053a1fa12a18f6891209234bdb5f3ca30f44cd'],
  guideFoil: [32, '7f124271964233438dc93811911908c80e65e85af0a15f367a6968031b4d14fb'],
  guidePass: [32, 'e3b0c094df1c316c8fd0845bc7194271829dfe1c0708edbe67dde6fed2889a07'],
  transferBefore: [26, '7d0d5ed3aff2d5e314b7afeabae1d9b156cd308e3d0b018aaf65d721b753afee'],
  transferPass: [31, '8593d556df34eb34fc06eefcb4bb121a86c1d986b7f737c6477f29afb47caee9'],
  transferPlaying: [32, '50c2d9a25358e506556ff295f030cca65209295b9eeca13ad8047a5ce6e9df87'],
  transferEnd: [32, '1d87cf0b5925f1dfb45e6492f02195549bb84e4921fe682da061010cb3d170db'],
  companionOpen: [1, '19b34bc322b48fe5c97586e73f08bbe80ef74519aeae3a62ea711082a88f4a3e'],
};

async function serve() {
  const root = await realpath(built || tree);
  const server = createServer(async (req, res) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (path === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(root, '.' + path));
      if (!file.startsWith(root + sep)) return res.writeHead(404).end();
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': mediaTypes[extname(file)] || 'application/octet-stream',
        'Content-Length': body.length, 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((yes, no) => server.close(err => err ? no(err) : yes())),
  };
}

function watch() {
  HTMLCanvasElement.prototype.getContext = () => null;
  const log = window.m396Log = { input: [], starts: [], ends: [], stops: [] };
  for (const event of ['keydown', 'click']) document.addEventListener(event, e => {
    if (e.isTrusted) log.input.push([event, e.key || '', e.target.id || e.target.localName]);
  }, true);
  const proto = AudioBufferSourceNode.prototype, { start, stop } = proto, records = new WeakMap();
  proto.start = function (...args) {
    const result = start.apply(this, args), id = log.starts.length;
    records.set(this, id);
    log.starts.push({ id, frames: this.buffer.length, rate: this.buffer.sampleRate });
    this.addEventListener('ended', e => log.ends.push({ id, trusted: e.isTrusted }), { once: true });
    return result;
  };
  proto.stop = function (...args) {
    const result = stop.apply(this, args);
    if (records.has(this)) log.stops.push(records.get(this));
    return result;
  };
}

async function exercise(page, origin) {
  const $ = id => page.locator('#st-' + id);
  const rows = {};
  let trusted = 0;
  async function enter(node, id, focus = true) {
    const count = await page.evaluate(() => m396Log.input.length);
    await node.press('Enter');
    const events = await page.evaluate(n => m396Log.input.slice(n), count);
    assert.deepEqual(events, [['keydown', 'Enter', id], ['click', '', id]], 'trusted Enter on ' + id);
    if (focus) assert.ok(await node.evaluate(e => e === document.activeElement), 'focus changed at ' + id);
    trusted++;
  }
  const press = (id, focus) => enter($(id), 'st-' + id, focus);
  async function take(name, language, required) {
    const record = await page.evaluate(terms => {
      const root = document.documentElement, hits = [], mixed = [];
      const allJapanese = Array.from(document.querySelectorAll('body [lang]'))
        .filter(n => n.lang.toLowerCase().split('-')[0] === 'ja')
        .map(n => [n.localName, n.lang, n.textContent, n.parentElement.closest('[lang]')?.lang]);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode, el = node.parentElement;
        if (!el || el.closest('script,style')) continue;
        const re = new RegExp(terms.join('|'), 'g');
        const lang = el.closest('[lang]')?.lang;
        const region = el.closest('[id]')?.id || (el.closest('.srw-context') ? 'srw-context' : null);
        const closed = el.closest('details:not([open])');
        const visible = !el.closest('[hidden]') && Boolean(el.getClientRects().length)
          && (!closed || Boolean(closed.querySelector(':scope > summary')?.contains(el)));
        const matches = [...node.textContent.matchAll(re)];
        for (const m of matches) hits.push([m[0], region, lang, visible]);
        if (/[\u3400-\u9fff]/.test(node.textContent.replace(re, ''))) mixed.push(lang);
      }
      return { root: root.lang, hits, allJapanese, mixed, plain: document.body.textContent };
    }, words);
    assert.equal(record.root, language);
    for (const [word, region] of required) assert.ok(record.hits.some(r => r[0] === word
      && r[1] === region && r[3]), name + ' did not expose ' + word + ' in ' + region);
    assert.ok(record.hits.length >= required.length && record.mixed.includes(language), name);
    assert.ok(record.mixed.every(s => s === language), name + ' Chinese neighbors lost root language');
    if (baseline) {
      assert.equal(record.allJapanese.length, 0, 'baseline must be the uncorrected source');
      assert.ok(record.hits.every(row => row[2] === language));
    } else {
      assert.ok(record.allJapanese.length > 0, name + ': expected Japanese language markup');
      for (const [tag, lang, text, parent] of record.allJapanese)
        assert.ok(tag === 'span' && lang === 'ja' && words.includes(text) && parent === language,
          name + ': not a narrowly scoped Japanese span: ' + JSON.stringify([tag, lang, text, parent]));
      for (const row of record.hits) assert.equal(row[2], 'ja', name + ': ' + JSON.stringify(row));
    }
    const digest = createHash('sha256').update(record.plain).digest('hex');
    assert.deepEqual([record.hits.length, digest], expected[name], name + ' did not preserve M395 text or term count');
    if (!baseline) assert.equal(record.allJapanese.length, record.hits.length, name + ': one annotation per term');
    rows[name] = { visible: record.hits.filter(row => row[3]).length, total: record.hits.length,
      ja: record.hits.filter(row => row[2] === 'ja').length, text: digest };
  }
  const nameOf = async (id, label) => assert.equal(
    await page.getByRole('button', { name: label, exact: true }).getAttribute('id'), 'st-' + id);
  const hidden = async () => {
    for (const id of ['grades', 'result', 'first']) assert.ok(await $(id).isHidden(), id);
    for (const id of ['grade-middle', 'grade-upper', 'grade-probe', 'result', 'first'])
      assert.equal(await $(id).textContent(), '', 'premature reveal ' + id);
    assert.equal(await $('result').getAttribute('data-midi'), null);
    assert.equal(await $('result').getAttribute('data-intervals'), null);
    assert.equal(await $('receipt').getAttribute('data-state'), 'idle');
  };
  const grade = async (state, first, axes, midi) => {
    assert.equal(await $('receipt').getAttribute('data-state'), state);
    assert.equal(await $('receipt').getAttribute('data-first'), first);
    assert.ok(await $('grades').isVisible() && await $('result').isVisible());
    assert.equal(await $('result').getAttribute('data-midi'), midi);
    assert.deepEqual(await $('grades').locator('li').evaluateAll(ns => ns.map(n => n.dataset.correct)), axes);
  };
  const sameLive = () => page.evaluate(() => ['audio', 'feedback'].every((id, i) => {
    const e = document.getElementById('st-' + id);
    return e === window.m396Live[i] && e.getAttribute('role') === 'status'
      && e.closest('[lang]').lang === 'zh-CN';
  }));

  assert.equal((await page.goto(origin + '/shamisen-tuning-studio.html')).status(), 200);
  await $('choice-middle-home').waitFor();
  assert.ok(await $('fallback').isVisible() && await $('stage').isHidden());
  assert.equal(await page.locator('.st-panel[aria-labelledby="st-desk-title"]').count(), 1);
  assert.equal(await page.locator('.st-listen[aria-labelledby="st-audio-title"]').count(), 1);
  assert.equal(await $('receipt').getAttribute('aria-labelledby'), 'st-receipt-title');
  assert.equal(await $('options-middle').getAttribute('role'), 'group');
  assert.equal(await $('options-middle').getAttribute('aria-label'), '调整中弦');
  await page.evaluate(() => { window.m396Live = ['audio', 'feedback'].map(id => document.getElementById('st-' + id)); });
  for (const [id, label] of labels) await nameOf(id, label);
  assert.ok(await $('assess').isDisabled());
  assert.equal(await $('station-middle').getAttribute('aria-pressed'), 'true');
  await hidden();
  await take('guideBefore', 'zh-CN', [['二上り', 'st-case-title'], ['一の糸', 'st-task'],
    ['二の糸', 'st-station-middle'], ['本調子', 'st-play-reference'], ['本調子', 'st-audio']]);
  await enter($('hint').locator('summary'), 'summary');
  assert.ok(await $('hint').getAttribute('open') !== null);
  await take('guideHint', 'zh-CN', [['二上り', 'st-hint'], ['三の糸', 'st-hint']]);
  await press('play-reference');
  await page.waitForFunction(() => document.getElementById('st-audio').dataset.state === 'ended', null, poll);
  assert.equal(await $('audio').textContent(), '本調子参考已完整播放。试听不计分。');
  assert.equal(await $('audio').getAttribute('data-heard-reference'), '1');
  assert.ok(await sameLive());
  await hidden();
  await take('guideEnd', 'zh-CN', [['本調子', 'st-audio']]);

  await press('choice-middle-up-whole');
  await press('station-upper');
  await press('choice-upper-home');
  await press('station-probe');
  assert.equal(await $('options-probe').getAttribute('aria-label'), '单比哪条弦足够？');
  for (const [id, label] of [['one', '只比一の糸'], ['two', '只比二の糸'], ['three', '只比三の糸']])
    await nameOf('choice-probe-' + id, label);
  await press('choice-probe-one');
  await press('assess');
  await grade('retry', 'retry', ['1', '1', '0'], '60,67,72');
  await take('guideFoil', 'zh-CN', [['一の糸', 'st-draft-probe'], ['二の糸', 'st-grade-probe']]);
  await press('choice-probe-two');
  await press('assess');
  await grade('pass', 'retry', ['1', '1', '1'], '60,67,72');
  assert.ok(await sameLive());
  await take('guidePass', 'zh-CN', [['二の糸', 'st-grade-middle'], ['三の糸', 'st-grade-upper'],
    ['二の糸', 'st-grade-probe'], ['本調子', 'st-feedback']]);

  await press('transfer');
  assert.ok(await $('hint').isHidden() && await $('assess').isDisabled());
  assert.equal(await $('hint').getAttribute('open'), null);
  assert.equal(await $('audio').getAttribute('data-heard'), '0');
  await hidden();
  await take('transferBefore', 'zh-CN', [['三下り', 'st-case-title'], ['本調子', 'st-task'],
    ['二の糸', 'st-station-middle'], ['本調子', 'st-audio']]);
  await press('choice-middle-home');
  await press('station-upper');
  await press('choice-upper-down-whole');
  await press('station-probe');
  await press('choice-probe-three');
  await press('assess');
  await grade('pass', 'pass', ['1', '1', '1'], '62,67,72');
  await take('transferPass', 'zh-CN', [['三の糸', 'st-draft-probe'], ['三の糸', 'st-grade-probe'],
    ['本調子', 'st-feedback']]);
  await press('play-reference');
  await page.waitForFunction(() => document.getElementById('st-audio').dataset.state === 'playing', null, poll);
  assert.ok(await sameLive());
  await take('transferPlaying', 'zh-CN', [['本調子', 'st-audio']]);
  await page.waitForFunction(() => document.getElementById('st-audio').dataset.state === 'ended', null, poll);
  assert.equal(await $('audio').getAttribute('data-heard-reference'), '1');
  assert.equal(await $('audio').getAttribute('data-scope'), 'reference');
  assert.ok(await sameLive());
  await take('transferEnd', 'zh-CN', [['本調子', 'st-audio']]);
  const audible = await page.evaluate(() => ({ starts: m396Log.starts, ends: m396Log.ends, stops: m396Log.stops }));
  assert.deepEqual(audible, {
    starts: [{ id: 0, frames: 74880, rate: 48000 }, { id: 1, frames: 80640, rate: 48000 }],
    ends: [{ id: 0, trusted: true }, { id: 1, trusted: true }], stops: [],
  }, 'both native audio references must finish naturally');

  const companion = page.getByRole('link', { name: '关联练习：三味线余韵', exact: true });
  await companion.press('Enter');
  await page.waitForURL(origin + '/shamisen-resonance-witness.html');
  const context = page.locator('details.srw-context');
  assert.equal(await context.getAttribute('open'), null);
  await enter(context.locator('summary'), 'summary');
  assert.ok(await context.getAttribute('open') !== null);
  assert.ok(await context.getByRole('link', { name: '上方落语三味线示例', exact: true }).isVisible());
  assert.ok(await context.getByRole('link', { name: '文乐三味线说明', exact: true }).isVisible());
  await take('companionOpen', 'zh-Hans', [['さわり', 'srw-context']]);
  return { rows, trustedKeyboardActivations: trusted, naturalAudioEnds: audible.ends.length,
    frames: audible.starts.reduce((n, s) => n + s.frames, 0), liveRegionIdentity: true, noCanvas: true };
}

(async () => {
  assert.ok(['chromium', 'webkit'].includes(engine) && Number.isInteger(port) && port >= 0 && port <= 65535);
  assert.ok(!baseline || !built, 'baseline provenance requires old source tree');
  const server = await serve();
  let browser;
  try {
    browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}) });
    const context = await browser.newContext({ viewport: { width: 320, height: 760 },
      reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage(), faults = [];
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => faults.push(e.message));
    page.on('response', r => { if (r.status() >= 400) faults.push(r.status() + ' ' + r.url()); });
    await context.route('**/*', route => {
      const request = route.request();
      if (['GET', 'HEAD'].includes(request.method()) && new URL(request.url()).origin === server.origin)
        return route.continue();
      faults.push('outside request ' + request.url());
      return route.abort();
    });
    await page.addInitScript(watch);
    const report = await exercise(page, server.origin);
    assert.deepEqual(faults, []);
    console.log(JSON.stringify({ engine, version: browser.version(), treeKind: built ? 'build' : 'source',
      baseline, ...report, nativeSpeechVerified: false }));
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
