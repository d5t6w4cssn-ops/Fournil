// Carrousel « Base / jour » ↔ « Commande du jour » des cartes du Magasin, sur un téléphone
// imité (vrai Chromium, écran tactile, 390 px) avec de vrais gestes du doigt :
// glisser dans les deux sens, toucher les points, la page défile toujours, − / + marchent.
// Lancer : node --test tests/test_carrousel.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { donneesDemo } = require('./donnees-demo.js');

const RACINE = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

async function ouvrir() {
  const srv = http.createServer((req, res) => {
    const f = path.join(RACINE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const origine = `http://127.0.0.1:${srv.address().port}`;
  const d = donneesDemo();
  const docs = { 'boulangerie/state': { state: JSON.stringify(d.state) }, 'boulangerie/labo': { state: JSON.stringify(d.labo) }, 'boulangerie/recettes': { recipes: JSON.stringify(d.recettes) } };
  const fake = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.route('**/*', (r) => (r.request().url().startsWith(origine) ? r.continue() : r.abort()));
  await ctx.addInitScript(`var module={exports:{}};${fake};window.firebase=module.exports.createFakeFirebase(${JSON.stringify(docs)}).firebase;`);
  const page = await ctx.newPage();
  await page.goto(`${origine}/index.html`);
  await page.waitForFunction(() => document.getElementById('homeScreen').style.display === 'flex');
  const cdp = await ctx.newCDPSession(page);
  const fermer = async () => { await browser.close(); srv.close(); };
  return { page, cdp, fermer };
}

/** Glisse un doigt de (x0, y0) à (x1, y1), en plusieurs petits pas comme un vrai geste. */
async function glisser(page, cdp, x0, y0, x1, y1) {
  const pas = 12;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= pas; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / pas, y: y0 + ((y1 - y0) * i) / pas }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(700); // fin de l'aimantation
}

const vue = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  const pts = [...el.closest('.mcard-carousel').querySelectorAll('.mcard-dot')];
  return { position: Math.round(el.scrollLeft / el.clientWidth), point: pts.findIndex((p) => p.classList.contains('active')) };
}, sel);

for (const [module, ouvrirJs, sel] of [
  ['Fournil', "openModule('fournil');sw('magasin')", '#slides-croissant'],
  ['Labo', "openModule('labo');swL('lmagasin')", '#lMagasinList .mcard-slides'],
]) {
  test(`${module} : glisser dans les deux sens, points cliquables, page qui défile, − / + qui marchent`, { timeout: 120000 }, async () => {
    const { page, cdp, fermer } = await ouvrir();
    try {
      await page.evaluate(ouvrirJs);
      await page.waitForTimeout(200);
      const boite = await page.locator(sel).first().boundingBox();
      const y = boite.y + boite.height / 2;
      const gauche = boite.x + 30;
      const droite = boite.x + boite.width - 30;

      assert.deepEqual(await vue(page, sel), { position: 0, point: 0 });
      await glisser(page, cdp, droite, y, gauche, y);
      assert.deepEqual(await vue(page, sel), { position: 1, point: 1 }, 'glisser vers la gauche → Commande du jour');
      await glisser(page, cdp, gauche, y, droite, y);
      assert.deepEqual(await vue(page, sel), { position: 0, point: 0 }, 'glisser vers la droite → retour à Base / jour');

      // Les points
      await page.locator(sel).first().locator('xpath=..').locator('.mcard-dot').nth(1).tap();
      await page.waitForTimeout(700);
      assert.deepEqual(await vue(page, sel), { position: 1, point: 1 }, 'point de droite');
      await page.locator(sel).first().locator('xpath=..').locator('.mcard-dot').nth(0).tap();
      await page.waitForTimeout(700);
      assert.deepEqual(await vue(page, sel), { position: 0, point: 0 }, 'point de gauche');

      // Le doigt qui monte sur la carte fait défiler la page
      await page.evaluate(() => { document.body.style.minHeight = '3000px'; });
      const avant = await page.evaluate(() => window.scrollY + (document.scrollingElement || document.documentElement).scrollTop);
      await glisser(page, cdp, boite.x + boite.width / 2, y + 40, boite.x + boite.width / 2 + 5, y - 160);
      const apres = await page.evaluate(() => window.scrollY + (document.scrollingElement || document.documentElement).scrollTop);
      assert.ok(apres > avant, `la page défile (${avant} → ${apres})`);
      assert.deepEqual(await vue(page, sel), { position: 0, point: 0 }, 'pas de changement de vue en défilant');

      // + touche bien la quantité
      const champ = page.locator(sel).first().locator('.mc-in').first();
      const v0 = Number(await champ.inputValue());
      await page.locator(sel).first().locator('.mc-btn').nth(1).tap();
      assert.equal(Number(await champ.inputValue()), v0 + 1, 'le + marche');
      await page.locator(sel).first().locator('.mc-btn').nth(0).tap();
      assert.equal(Number(await champ.inputValue()), v0, 'le − marche');
    } finally {
      await fermer();
    }
  });
}
