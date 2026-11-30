// Tâches → « Tâches effectuées » → Production : le responsable peut effacer une ligne,
// avec confirmation, sans toucher au stock. L'équipe ne voit pas la croix.
// Lancer : node --test tests/test_production.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chargerAppli } = require('./charger-appli.js');
const { donneesDemo } = require('./donnees-demo.js');

async function ouvrir(t, opts = {}) {
  const d = donneesDemo();
  const a = await chargerAppli({ etat: d.state, labo: d.labo, recettes: d.recettes, ...opts });
  t.after(() => a.window.close());
  await a.pause(60);
  return { a, d, w: a.window, doc: a.window.document };
}
const etat = (a) => JSON.parse(a.fake.docs.get('boulangerie/state').state);
const labo = (a) => JSON.parse(a.fake.docs.get('boulangerie/labo').state);

test('responsable : croix seulement sur les lignes Production, confirmation, stock intact', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('tasks')");
  const croix = doc.querySelectorAll('#histoTachesList .tdel');
  assert.equal(croix.length, 1, 'une seule ligne Production dans les données de démo');
  assert.match(croix[0].closest('.task-histo-entry').textContent, /Laminer/);

  // Refus de la confirmation : rien ne change
  let question = '';
  w.confirm = (q) => { question = q; return false; };
  const nbEcritures = a.fake.writes.length;
  croix[0].click();
  await a.pause(40);
  assert.match(question, /Le stock ne change pas/);
  assert.equal(a.fake.writes.length, nbEcritures, 'aucune écriture si on annule');
  assert.equal(w.eval('S.histoTaches.length'), 2);

  // Confirmation : la ligne part, le reste ne bouge pas
  w.confirm = () => true;
  doc.querySelector('#histoTachesList .tdel').click();
  await a.pause(40);
  const s = etat(a);
  assert.deepEqual(s.histoTaches.map((h) => h.id), ['ht_1'], 'seule la ligne Production est effacée');
  assert.deepEqual(s.products, d.state.products, 'stock inchangé');
  assert.deepEqual(s.history, d.state.history, 'historique du stock inchangé');
  assert.equal(doc.querySelectorAll('#histoTachesList .tdel').length, 0);
  assert.deepEqual(a.erreurs, []);
});

test('une ligne qui n’est pas « Production » ne peut pas être effacée', async (t) => {
  const { a, w } = await ouvrir(t);
  w.confirm = () => true;
  w.eval("delHistoTache('ht_1')");
  await a.pause(40);
  assert.equal(w.eval('S.histoTaches.length'), 2);
});

test('ancienne ligne sans identifiant : effacée quand même, et la bonne', async (t) => {
  const d = donneesDemo();
  d.state.histoTaches.push({ text: 'Façonner les baguettes', cat: 'production', date: d.state.histoTaches[0].date, time: '04:00' });
  const a = await chargerAppli({ etat: d.state, labo: d.labo, recettes: d.recettes });
  t.after(() => a.window.close());
  await a.pause(60);
  const w = a.window;
  w.confirm = () => true;
  w.eval("openModule('fournil');sw('tasks')");
  const boutons = [...w.document.querySelectorAll('#histoTachesList .tdel')];
  boutons.find((b) => /Façonner/.test(b.closest('.task-histo-entry').textContent)).click();
  await a.pause(40);
  assert.deepEqual(etat(a).histoTaches.map((h) => h.text), ['Commander la farine T65', 'Laminer la pâte à croissant']);
});

test('Labo : même croix sur les lignes Production, stock du Labo intact', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  w.confirm = () => true;
  w.eval("openModule('labo');swL('ltasks')");
  const croix = doc.querySelectorAll('#lHistoTachesList .tdel');
  assert.equal(croix.length, 1);
  croix[0].click();
  await a.pause(40);
  const l = labo(a);
  assert.deepEqual(l.histoTaches, []);
  assert.deepEqual(l.products, d.labo.products);
});

test('équipe : pas de croix, et la fonction ne fait rien', async (t) => {
  const d = donneesDemo();
  const a = await chargerAppli({
    etat: d.state, labo: d.labo, recettes: d.recettes,
    utilisateur: { uid: 'leaUid000001', email: 'lea@exemple.fr' },
    docs: { 'membres/leaUid000001': { prenom: 'Léa', role: 'equipe' } },
  });
  t.after(() => a.window.close());
  await a.pause(60);
  const w = a.window;
  w.confirm = () => true;
  assert.equal(w.fournilAcces.role(), 'equipe');
  w.eval('renderHistoTaches()');
  assert.equal(w.document.querySelectorAll('#histoTachesList .tdel').length, 0);
  const nb = a.fake.writes.length;
  w.eval("delHistoTache('ht_2')");
  await a.pause(40);
  assert.equal(a.fake.writes.length, nb, 'aucune écriture');
});
