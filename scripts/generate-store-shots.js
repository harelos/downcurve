#!/usr/bin/env node
// Halflife 3.0: Google Play phone screenshots (1080x1920 PNG, opaque), made from the REAL app in this
// folder, served at its own address (https://harelos.github.io/downcurve/) from disk. Nothing goes online:
// every other request is refused, Play Billing is stubbed only to show the Pro screens.
//
// Play set (lead = the glowing decay curve + "Last Safe Cup Today: 2:15 PM"):
//   01-curve-last-safe-cup.png  live curve, "21mg at 11:00 PM — Clear for sleep", Last Safe Cup Today: 2:15 PM
//   02-late-cold-brew.png       same day after a 4 PM cold brew: "Likely to hurt deep sleep"
//   03-one-tap.png              the 6 one-tap drinks, -1h pressed, drink added
//   04-your-half-life.png       Pro: half-life slider (fast 3.5 h - slow 7 h)
//   05-sleep-insights.png       Pro: 14 morning check-ins vs bedtime mg + 30-day history
// No ratings, reviews or badges on the images (Google Play preview-asset guidelines).
//
// Usage:   node scripts/generate-store-shots.js [outDir]        (default: store/screenshots)
// Needs:   playwright or playwright-core (NODE_PATH or PW_MODULE=<path>), and Chromium (CHROME=<path>).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'store', 'screenshots'));
const HOST = 'https://harelos.github.io/downcurve/';
const FONT = process.env.SHOT_FONT || path.join(ROOT, 'scripts', 'inter-latin.woff2');
const TZ = 'America/New_York';

function loadPlaywright() {
  const tries = [process.env.PW_MODULE, 'playwright', 'playwright-core'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('Playwright not found: npm i -D playwright-core, or set PW_MODULE=/path/to/playwright-core');
}

// ---- the seeded phone (clock: New York, Thu 14 Jan 2027) ----
const DAY = '2027-01-14';
const at = (hhmm, dayOffset = 0) => new Date(new Date(`${DAY}T${hhmm}:00-05:00`).getTime() + dayOffset * 86400000).getTime();
// 7:30 espresso + 9:05 drip coffee => 21mg left at 11 PM, last safe cup 2:15 PM (standard 5 h half-life)
const MORNING = [{ name: 'Espresso', mg: 63, t: at('07:30') }, { name: 'Drip Coffee', mg: 95, t: at('09:05') }];
function history() { // 29 earlier days for the 30-day history and 14 morning check-ins (Pro shots only)
  const pattern = [[['Drip Coffee', 95, '08:10'], ['Espresso', 63, '13:30']], [['Drip Coffee', 95, '08:00'], ['Cold Brew', 200, '15:45']],
    [['Matcha', 70, '09:00']], [['Drip Coffee', 95, '07:50'], ['Drip Coffee', 95, '11:30']], [['Espresso', 63, '08:20'], ['Energy Drink', 160, '16:30']],
    [['Drip Coffee', 95, '08:30'], ['Diet Cola', 46, '14:00']], [['Cold Brew', 200, '10:00']]];
  const drinks = [];
  for (let d = 29; d >= 1; d--) for (const [name, mg, hm] of pattern[d % pattern.length]) drinks.push({ name, mg, t: at(hm, -d) });
  return drinks;
}
function sleepLog(drinks) { // score from bedtime caffeine (same 5 h formula as the app), one honest-looking spread
  const lvl = (t) => drinks.reduce((s, d) => (t >= d.t ? s + d.mg * Math.pow(0.5, (t - d.t) / 3600000 / 5) : s), 0);
  const out = [];
  for (let d = 13; d >= 0; d--) {
    const bed = at('23:00', -d - 1); const mg = Math.round(lvl(bed));
    const s = mg < 50 ? [4, 5, 4, 4, 5][d % 5] : [2, 3, 2, 3][d % 4];
    const key = new Date(at('12:00', -d)).toLocaleDateString('en-CA', { timeZone: TZ });
    out.push({ d: key, s, mg });
  }
  return out;
}

const PLAY = (pro) => `window.getDigitalGoodsService = async () => ({
  getDetails: async ids => ids.filter(i => i === 'pro_yearly').map(i => ({ itemId: i, price: { currency: 'USD', value: '14.99' } })),
  listPurchases: async () => ${pro ? "[{ itemId: 'pro_yearly', purchaseToken: 'store-shot' }]" : '[]'} });`;

const SHOTS = [
  {
    file: '01-curve-last-safe-cup.png', now: '12:40', drinks: MORNING,
    title: 'Will this coffee <b>wreck your sleep?</b>', sub: 'See exactly how much caffeine is left at bedtime, and your last safe cup.',
    expect: { verdict: /^21mg at 11:00 PM — Clear for sleep$/, pill: /^Last Safe Cup Today: 2:15 PM$/ },
    async prep() {},
  },
  {
    file: '02-late-cold-brew.png', now: '16:20', drinks: [...MORNING, { name: 'Cold Brew', mg: 200, t: at('16:00') }],
    title: 'See what a late cold brew <b>does to tonight</b>', sub: 'One afternoon drink, and the curve shows it before your head hits the pillow.',
    expect: { verdict: /Likely to hurt deep sleep$/ },
    async prep() {},
  },
  {
    file: '03-one-tap.png', now: '12:40', drinks: MORNING,
    title: 'Log a drink in <b>one tap</b>', sub: 'Espresso to energy drinks. Forgot one? Tap −1h or −2h first.',
    expect: { verdict: /at 11:00 PM — /, toast: /Matcha at 11:40 AM/ },
    async prep(page) {
      await page.evaluate(() => { const w = document.querySelector('.when'); window.scrollTo(0, w.getBoundingClientRect().top + window.scrollY - 250); });
      await page.click('.when button[data-off="1"]');
      await page.click('.preset[data-mg="70"]');
      await page.evaluate(() => { const c = document.querySelector('.chart-card'); window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 10); });
    },
  },
  {
    file: '04-your-half-life.png', now: '12:40', drinks: MORNING, pro: true,
    title: 'Fast or slow metabolizer? <b>Tune it to you.</b>', sub: 'Pro: set your own caffeine half-life, from 3.5 to 7 hours.',
    expect: { verdict: /at 11:00 PM — / },
    async prep(page) {
      await page.click('#fHalflife');
      await page.waitForSelector('#hlRange');
      await page.evaluate(() => { const r = document.getElementById('hlRange'); r.value = '6.5'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    },
  },
  {
    file: '05-sleep-insights.png', now: '15:10', drinks: null, pro: true,
    title: 'See what caffeine <b>does to your sleep</b>', sub: 'Pro: a 1-tap morning check-in, then your sleep score on low vs high caffeine nights.',
    expect: { verdict: /at 11:00 PM — / },
    async prep(page) {
      await page.click('#fInsights');
      await page.waitForSelector('#insights:not(.hidden) .duo');
      await page.evaluate(() => { const e = document.getElementById('fInsights'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 12); });
    },
  },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

async function main() {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(OUT, { recursive: true });
  const raw = fs.mkdtempSync(path.join(os.tmpdir(), 'halflife-shots-'));
  const font = 'data:font/woff2;base64,' + fs.readFileSync(FONT).toString('base64');
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--headless=new'] });
  const report = [];
  try {
    for (const shot of SHOTS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: TZ, serviceWorkers: 'block', colorScheme: 'dark' });
      await ctx.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (!u.href.startsWith(HOST)) return route.abort();
        const rel = decodeURIComponent(u.pathname.slice(new URL(HOST).pathname.length)) || 'index.html';
        const f = path.join(ROOT, rel);
        if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: 'not found' });
        return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.clock.install({ time: at(shot.now) });
      await page.addInitScript(PLAY(!!shot.pro));
      await page.goto(HOST);
      const past = history();
      const drinks = shot.drinks || [...past, ...MORNING, { name: 'Matcha', mg: 70, t: at('12:30') }];
      const sleep = shot.pro ? sleepLog([...past, ...MORNING]) : [];
      await page.evaluate(([d, s]) => {
        localStorage.clear();
        localStorage.setItem('dc_drinks', JSON.stringify(d));
        localStorage.setItem('dc_bedtime', JSON.stringify('23:00'));
        localStorage.setItem('dc_sleep', JSON.stringify(s));
        localStorage.setItem('dc_halflife', JSON.stringify(5));
        localStorage.setItem('tbg_halflife_review', JSON.stringify('done'));
      }, [drinks, sleep]);
      await page.reload();
      // Android draws Roboto; the server has none, so Inter (same family of shapes) stands in.
      await page.addStyleTag({ content: `@font-face{font-family:ShotSans;src:url(${font}) format('woff2');font-weight:400 800}body,button,input{font-family:ShotSans,sans-serif!important}` });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      if (shot.pro && !(await page.evaluate(() => window.Billing.isPro()))) throw new Error(shot.file + ': Pro did not switch on');
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.clock.runFor(300);
      await shot.prep(page);
      await page.clock.runFor(200);
      const seen = await page.evaluate(() => ({
        verdict: document.getElementById('verdict').textContent, pill: document.getElementById('safeTxt').textContent,
        toast: (document.querySelector('.toast span') || {}).textContent || '', paywall: !!document.querySelector('.pw-ov.open'),
      }));
      for (const [k, re] of Object.entries(shot.expect)) if (!re.test(seen[k])) throw new Error(`${shot.file}: ${k} = "${seen[k]}" does not match ${re}`);
      if (seen.paywall) throw new Error(shot.file + ': the paywall is open');
      if (errors.length) throw new Error(shot.file + ': page error ' + errors[0]);
      await page.screenshot({ path: path.join(raw, shot.file) });
      report.push({ file: shot.file, verdict: seen.verdict, pill: seen.pill });
      await ctx.close();
    }
    const css = `@font-face{font-family:I;src:url(${font}) format('woff2');font-weight:400 800}
html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:radial-gradient(900px 640px at 50% -6%,rgba(56,189,248,.22),rgba(11,15,20,0) 70%),radial-gradient(800px 600px at 100% 100%,rgba(99,102,241,.16),rgba(11,15,20,0) 70%),#0B0F14}
.cap{position:absolute;left:70px;right:70px;top:104px;text-align:center}
h1{margin:0;font:800 70px/1.08 I,sans-serif;letter-spacing:-.025em;color:#E8EEF5}
h1 b{font-weight:800;color:#38BDF8;text-shadow:0 0 36px rgba(56,189,248,.55)}
p{margin:24px auto 0;max-width:880px;font:500 34px/1.4 I,sans-serif;color:#94A3B8}
.ph{position:absolute;left:180px;top:420px;width:720px;height:1440px;border-radius:56px;overflow:hidden;border:2px solid rgba(56,189,248,.22);box-shadow:0 40px 120px rgba(0,0,0,.65),0 0 90px -20px rgba(56,189,248,.35)}
.ph img{display:block;width:720px;height:1440px}`;
    const frame = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const fp = await frame.newPage();
    for (const shot of SHOTS) {
      const img = 'data:image/png;base64,' + fs.readFileSync(path.join(raw, shot.file)).toString('base64');
      await fp.setContent(`<!doctype html><html><head><style>${css}</style></head><body><div class="cap"><h1>${shot.title}</h1><p>${shot.sub}</p></div><div class="ph"><img src="${img}"></div></body></html>`);
      await fp.evaluate(() => document.fonts.ready);
      await fp.waitForTimeout(150);
      await fp.screenshot({ path: path.join(OUT, shot.file) });
    }
    await frame.close();
  } finally {
    await browser.close();
    fs.rmSync(raw, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ out: OUT, shots: report }, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
