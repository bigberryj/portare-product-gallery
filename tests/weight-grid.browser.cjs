'use strict';
// Real Chromium. Standalone fixture, no WordPress claims.
// Verifies the weight grid fits the narrow copy column without widening the
// gallery, and that it stays usable on a phone.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const output = process.env.PPG_SCREENSHOTS || path.join(__dirname, 'artifacts');
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (error, buffer) => {
    if (error) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
    res.end(buffer);
      });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/tests/fixtures/weight-grid.html`;
  const browser = await chromium.launch({ executablePath: process.env.PPG_CHROMIUM || '/home/byron/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome', headless: true, args: ['--no-sandbox'] });
  fs.mkdirSync(output, { recursive: true });
  const failures = [];

  /* Desktop: the grid must live inside the copy column and must not widen it. */
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', error => failures.push(error.message));
  try {
    await page.goto(url);
    await page.waitForSelector('.ppg-weight__table');
    const layout = await page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      const copy = box('.ppg-copy');
      const grid = box('.ppg-weight');
      const table = box('.ppg-weight__table');
      const scroll = document.querySelector('.ppg-weight__scroll');
      return {
        copy: { x: copy.x, w: copy.width },
        grid: { x: grid.x, w: grid.width, right: grid.right },
        table: { w: table.width },
        scrollWidth: scroll.scrollWidth,
        clientWidth: scroll.clientWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        columns: document.querySelectorAll('.ppg-weight__table thead th').length,
        rows: document.querySelectorAll('.ppg-weight__table tbody tr').length,
        corner: document.querySelector('.ppg-weight__corner').textContent.trim(),
        firstCell: document.querySelector('.ppg-weight__table tbody td').textContent.trim(),
        copyWidthPercent: getComputedStyle(document.querySelector('.ppg')).getPropertyValue('--ppg-copy-width').trim(),
      };
    });
    assert.equal(layout.columns, 5, 'corner plus four wood columns');
    assert.equal(layout.rows, 1, 'one weight row');
    assert.equal(layout.corner, '30" x 72" x 36"');
    assert.equal(layout.firstCell, '57 lb');
    assert.equal(layout.copyWidthPercent, '305px');
    // The grid must not push the copy column wider than its configured share.
    assert.ok(layout.grid.w <= layout.copy.w + 1, 'grid fits inside the copy column');
    assert.ok(layout.grid.x >= layout.copy.x - 1, 'grid starts at the copy column edge');
    assert.ok(layout.table.w <= layout.copy.w + 1, 'table fits inside the copy column');
    assert.ok(layout.scrollWidth <= layout.clientWidth + 1, 'table does not overflow its scroll box');
    assert.equal(layout.overflow, false, 'page does not scroll horizontally');
    /* No word may be broken mid-word. A heading such as "Western Maple" in a
       narrow cell must wrap between the words, never split as "Wester n
       Maple". Detect a line break that lands inside a word. */
    const broken = await page.evaluate(() => {
      const bad = [];
      for (const cell of document.querySelectorAll('.ppg-weight__table th, .ppg-weight__table td')) {
        const node = cell.firstChild && cell.firstChild.nodeType === 3 ? cell.firstChild : null;
        const text = cell.textContent.trim();
        if (!node || !text) { continue; }
        // Map every character to the line box it was painted in.
        const lines = [];
        for (let i = 0; i < text.length; i++) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          if (!rect.height) { continue; }
          const key = Math.round(rect.top);
          const line = lines.find(l => l.key === key);
          if (line) { line.end = i; } else { lines.push({ key, start: i, end: i }); }
        }
        if (lines.length < 2) { continue; }
        // A break is mid-word when the character before and after it are both
        // word characters (not a space).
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
    assert.deepEqual(broken, [], 'no heading is split mid-word');

    await page.screenshot({ path: path.join(output, 'weight-grid-desktop.png'), fullPage: true });
    console.log('PASS desktop grid fits the copy column / no horizontal overflow');
  } finally {
    await page.close();
  }

  /* Phone: the copy column dissolves, so the grid takes its own row. */
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  phone.on('pageerror', error => failures.push(error.message));
  try {
    await phone.goto(url);
    await phone.waitForSelector('.ppg-weight__table');
    const layout = await phone.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      const grid = box('.ppg-weight');
      const quote = box('.ppg-quote');
      const title = box('.ppg-title');
      const scroll = document.querySelector('.ppg-weight__scroll');
      return {
        grid: { y: grid.y, w: grid.width },
        quote: { y: quote.y },
        title: { y: title.y },
        scrollWidth: scroll.scrollWidth,
        clientWidth: scroll.clientWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    assert.equal(layout.overflow, false, 'phone page does not scroll horizontally');
    assert.ok(layout.grid.y > layout.quote.y, 'grid follows the quote button on a phone');
    assert.ok(layout.grid.y > layout.title.y, 'grid follows the title on a phone');
    assert.ok(layout.scrollWidth <= layout.clientWidth + 1, 'table does not overflow on a phone');
    assert.ok(layout.grid.w <= 390, 'grid stays within the phone viewport');
    await phone.screenshot({ path: path.join(output, 'weight-grid-phone.png'), fullPage: true });
    console.log('PASS phone grid keeps its own row / no horizontal overflow');
  } finally {
    await phone.close();
  }

  /* Small phone: the narrowest supported viewport. */
  const small = await browser.newPage({ viewport: { width: 320, height: 568 } });
  small.on('pageerror', error => failures.push(error.message));
  try {
    await small.goto(url);
    await small.waitForSelector('.ppg-weight__table');
    const overflow = await small.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, '320px page does not scroll horizontally');
    console.log('PASS 320px viewport has no horizontal overflow');
  } finally {
    await small.close();
  }

  assert.deepEqual(failures, [], 'no page errors');
  await browser.close();
  console.log('PASS weight grid browser checks');
})().catch(error => { console.error(error); process.exit(1); });
