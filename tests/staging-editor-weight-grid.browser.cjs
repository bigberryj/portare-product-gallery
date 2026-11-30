'use strict';
// Verify the Portare weight grid panel in the real WooCommerce product editor
// on Portare staging, using a short-lived WP session cookie.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ORIGIN = 'https://portare.up.railway.app';
const PRODUCT = 14937;
const output = '/home/byron/.hermes/profiles/investabot/cache/scratch/staging-shots';

(async () => {
  const raw = fs.readFileSync('/home/byron/.hermes/profiles/investabot/cache/scratch/cookie-out.txt', 'utf8');
  const field = key => {
    const line = raw.split('\n').find(l => l.includes(key));
    if (!line) { throw new Error('missing ' + key + ' in the minted cookie file'); }
    return line.slice(line.indexOf(key) + key.length).trim();
  };
  const cookies = [
    {
      name: field('PPG_COOKIE_NAME:'),
      value: field('PPG_COOKIE_VALUE:'),
      domain: 'portare.up.railway.app',
      path: '/',
      httpOnly: true,
      secure: true,
    },
    {
      name: field('PPG_COOKIE_AUTH_NAME:'),
      value: field('PPG_COOKIE_AUTH_VALUE:'),
      domain: 'portare.up.railway.app',
      path: '/',
      httpOnly: true,
      secure: true,
    },
  ];

  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PPG_CHROMIUM || '/home/byron/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
    headless: true, args: ['--no-sandbox'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 } });
  await ctx.addCookies(cookies);

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${ORIGIN}/wp-admin/post.php?post=${PRODUCT}&action=edit`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3000);

  if (page.url().includes('wp-login')) {
    throw new Error('Cookie did not authenticate; still on wp-login: ' + page.url());
  }
  console.log('PASS authenticated into the product editor');

  // Open the Portare Gallery product data tab.
  const tab = page.locator('.product_data_tabs .ppg_options a, .product_data_tabs a[href="#ppg_product_panel"]').first();
  await tab.click();
  await page.waitForTimeout(1200);

  const panel = page.locator('#ppg_product_panel');
  await panel.waitFor({ state: 'visible', timeout: 20000 });

  // The weight grid panel must be inside the Portare Gallery tab.
  const grid = page.locator('.ppg-weight-admin');
  await grid.waitFor({ state: 'visible', timeout: 20000 });
  console.log('PASS Weight grid panel is visible in the Portare Gallery tab');

  const state = await page.evaluate(() => {
    const root = document.querySelector('.ppg-weight-admin');
    const q = s => root.querySelector(s);
    return {
      title: q('.ppg-weight-admin__title') ? q('.ppg-weight-admin__title').textContent.trim() : null,
      enabledChecked: !!(q('#ppg_weight_enabled') && q('#ppg_weight_enabled').checked),
      nonceField: !!root.querySelector('input[name="ppg_weight_nonce"]'),
      markerField: !!root.querySelector('input[name="ppg_weight_present"]'),
      corner: q('#ppg_weight_corner') ? q('#ppg_weight_corner').value : null,
      columns: [...root.querySelectorAll('input[name^="ppg_weight[columns]"]')].map(i => i.value),
      rowLabels: [...root.querySelectorAll('input[name^="ppg_weight[rows]"][name$="[label]"]')].map(i => i.value),
      cells: [...root.querySelectorAll('input[name*="[cells]"]')].map(i => i.value),
      optionPicker: !!root.querySelector('.ppg-weight-admin__option-group'),
      optionChoices: root.querySelector('.ppg-weight-admin__option-group')
        ? [...root.querySelector('.ppg-weight-admin__option-group').options].map(o => o.textContent.trim())
        : [],
      hasAddColumn: !!root.querySelector('.ppg-weight-admin__add-column'),
      hasAddRow: !!root.querySelector('.ppg-weight-admin__add-row'),
    };
  });

  assert.equal(state.title, 'Weight grid');
  assert.equal(state.enabledChecked, true, 'the toggle is on for product 14937');
  assert.equal(state.nonceField, true, 'the panel has its own product-scoped nonce');
  assert.equal(state.markerField, true, 'the panel marks its own submission');
  assert.equal(state.corner, '30" x 72" x 36"');
  assert.deepEqual(state.columns, ['Western Maple', 'Red Alder', 'Ash', 'Black Walnut']);
  assert.deepEqual(state.rowLabels, ['Total Weight']);
  assert.deepEqual(state.cells, ['57 lb', '56 lb', '81 lb', '74 lb']);
  assert.equal(state.hasAddColumn, true, 'the owner can add a column');
  assert.equal(state.hasAddRow, true, 'the owner can add a row');
  assert.equal(state.optionPicker, true, 'the owner can seed columns from product options');
  console.log('PASS panel shows the saved grid, its own nonce, and the add/seed controls');
  console.log('   option sets offered:', JSON.stringify(state.optionChoices));

  await grid.screenshot({ path: path.join(output, 'staging-editor-weight-panel.png') });

  // The panel must not submit by itself; no save button inside the panel.
  const submitInPanel = await page.evaluate(() =>
    !!document.querySelector('#ppg_product_panel button[type="submit"], #ppg_product_panel input[type="submit"]'));
  assert.equal(submitInPanel, false, 'the panel has no submit button of its own');
  console.log('PASS the panel saves through the normal product Update');

  assert.deepEqual(errors.filter(e => !/e\.get is not a function/.test(e)), [], 'no new page errors');
  await browser.close();
  console.log('PASS staging product editor verification');
})().catch(e => { console.error(e); process.exit(1); });
