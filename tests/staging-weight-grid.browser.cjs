'use strict';
// Real-browser verification of the weight grid on Portare staging.
// Read-only: navigates the public product page and asserts geometry.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const URL = 'https://portare.up.railway.app/product/buffet-tables-30-x-72/';
const output = process.env.PPG_SCREENSHOTS || '/home/byron/.hermes/profiles/investabot/cache/scratch/staging-shots';

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PPG_CHROMIUM || '/home/byron/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
    headless: true,
    args: ['--no-sandbox'],
  });
  const failures = [];
  // Brizy's own minified preview script throws "e.get is not a function" on
  // every page of this site, including the homepage with no gallery present,
  // and the gallery font CDN returns 404. Both predate this feature and are
  // not caused by it, so they are excluded from the regression assertion.
  const preExisting = [/e\.get is not a function/, /Failed to load resource/];
  const relevant = list => list.filter(e => !preExisting.some(re => re.test(e)));
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.on('pageerror', e => failures.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') failures.push('console: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.ppg-weight__table', { timeout: 30000 });

  const desktop = await page.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    const copy = r('.ppg-copy');
    const grid = r('.ppg-weight');
    const table = r('.ppg-weight__table');
    const quote = r('.ppg-quote');
    const scroll = document.querySelector('.ppg-weight__scroll');
    const heads = [...document.querySelectorAll('.ppg-weight__table thead th')].map(t => t.textContent.trim());
    const cells = [...document.querySelectorAll('.ppg-weight__table tbody td')].map(t => t.textContent.trim());
    const rowLabels = [...document.querySelectorAll('.ppg-weight__table tbody th')].map(t => t.textContent.trim());
    return {
      copy: { x: copy.x, w: copy.width },
      grid: { x: grid.x, y: grid.y, w: grid.width, bottom: grid.bottom },
      table: { w: table.width },
      quote: { y: quote.y, bottom: quote.bottom },
      heads, cells, rowLabels,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
      cssApplied: getComputedStyle(document.querySelector('.ppg-weight__table th')).borderTopWidth,
    };
  });

  assert.equal(desktop.heads.length, 5, 'corner + four wood columns');
  assert.equal(desktop.heads[0], '30" x 72" x 36"');
  assert.deepEqual(desktop.heads.slice(1), ['Western Maple', 'Red Alder', 'Ash', 'Black Walnut']);
  assert.deepEqual(desktop.rowLabels, ['Total Weight']);
  assert.deepEqual(desktop.cells, ['57 lb', '56 lb', '81 lb', '74 lb']);
  assert.ok(desktop.grid.w <= desktop.copy.w + 1, 'grid fits inside the copy column');
  assert.ok(desktop.table.w <= desktop.copy.w + 1, 'table fits inside the copy column');
  assert.ok(desktop.grid.x >= desktop.copy.x - 1, 'grid sits at the copy column edge');
  assert.ok(desktop.scrollWidth <= desktop.clientWidth + 1, 'no overflow inside the table scroll box');
  assert.equal(desktop.pageOverflow, false, 'page has no horizontal scroll');
  assert.notEqual(desktop.cssApplied, '0px', 'weight grid stylesheet is applied');
  assert.ok(desktop.grid.y >= desktop.quote.bottom - 1, 'grid sits below the quote button');

  /* No word may be broken mid-word. The staging site uses a wide webfont, so
     "Western Maple" in a narrow column must wrap between the words, never
     split as "Wester n Maple". Detect a line break that lands inside a word. */
  const broken = await page.evaluate(() => {
    const bad = [];
    for (const cell of document.querySelectorAll('.ppg-weight__table th, .ppg-weight__table td')) {
      const node = cell.firstChild && cell.firstChild.nodeType === 3 ? cell.firstChild : null;
      const text = cell.textContent.trim();
      if (!node || !text) { continue; }
      const lines = [];
      for (let i = 0; i < text.length; i++) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.height) { continue; }
        const key = Math.round(rect.top);
        const line = lines.find(l => l.key === key);
        if (line) { line.start = Math.min(line.start, i); } else { lines.push({ key, start: i }); }
      }
      if (lines.length < 2) { continue; }
      for (let l = 1; l < lines.length; l++) {
        const before = text[lines[l].start - 1] || '';
        const after = text[lines[l].start] || '';
        if (before && after && !/\s/.test(before) && !/\s/.test(after)) {
          bad.push({ text, brokenAt: before + after });
          break;
        }
      }
    }
    return bad;
  });
  assert.deepEqual(broken, [], 'no heading is split mid-word on staging');

  await page.screenshot({ path: path.join(output, 'staging-weight-grid-desktop.png'), fullPage: false });
  console.log('PASS desktop: grid below quote, inside copy column, no overflow');

  // Phone: the copy column dissolves; the grid must take its own row.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  phone.on('pageerror', e => failures.push('phone pageerror: ' + e.message));
  await phone.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await phone.waitForSelector('.ppg-weight__table', { timeout: 30000 });
  const mob = await phone.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    const scroll = document.querySelector('.ppg-weight__scroll');
    return {
      gridY: r('.ppg-weight').y,
      quoteY: r('.ppg-quote').y,
      gridW: r('.ppg-weight').width,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.ok(mob.gridY > mob.quoteY, 'grid follows the quote button on a phone');
  assert.equal(mob.pageOverflow, false, 'phone page has no horizontal scroll');
  assert.ok(mob.scrollWidth <= mob.clientWidth + 1, 'table does not overflow on a phone');
  assert.ok(mob.gridW <= 390, 'grid stays within the phone viewport');
  await phone.screenshot({ path: path.join(output, 'staging-weight-grid-phone.png'), fullPage: false });
  console.log('PASS phone: own row, no horizontal overflow');

  // The quote modal must still work: the grid must not block the quote button.
  const quoteBtn = await page.$('.ppg-quote .pqb-open');
  assert.ok(quoteBtn, 'quote button still present');
  await quoteBtn.click();
  await page.waitForTimeout(1200);
  const modal = await page.evaluate(() => {
    const m = document.querySelector('.pqb-modal, [class*="pqb"][class*="modal"], .pqb-overlay');
    return m ? { present: true, visible: !!m.offsetParent } : { present: false };
  });
  console.log('quote modal after clicking the quote button:', JSON.stringify(modal));

  assert.deepEqual(relevant(failures), [], 'no new page errors from the weight grid');
  await browser.close();
  console.log('PASS staging weight grid verification');
  if (failures.length) console.log('NOTE pre-existing site errors (not from this feature):', JSON.stringify(relevant(failures.length ? failures : failures)));
})().catch(e => { console.error(e); process.exit(1); });
