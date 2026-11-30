// Recettes du Labo séparées de celles du Fournil : Labo → Recettes ouvre sa propre
// bibliothèque (boulangerie/recettes-labo, même format), vide au départ, avec les mêmes
// outils. Les recettes du Fournil (boulangerie/recettes) ne bougent jamais.
// Lancer : node --test tests/test_recettes_labo.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chargerAppli } = require('./charger-appli.js');
const { donneesDemo } = require('./donnees-demo.js');

const ing = (id, name, qtyG) => ({ id, name, qtyG });
const PATISSERIE = [
  { id: 'p1', name: 'Pâte sucrée', ingredients: [ing('a', 'Farine T55', 500), ing('b', 'Beurre', 250), ing('c', 'Sucre glace', 190)], notes: 'Sabler', tb: null },
];
const fichierGrigne = (recipes) => JSON.stringify({
  app: 'grigne', version: 2, exportedAt: '2026-11-30T08:00:00.000Z', recipeCount: recipes.length,
  recipes: recipes.map((r) => ({ ...r, ingredients: r.ingredients.map((i) => ({ ...i, unit: 'g' })) })), history: [],
});

async function ouvrir(t, opts = {}) {
  const d = donneesDemo();
  const a = await chargerAppli({ etat: d.state, labo: d.labo, recettes: d.recettes, ...opts });
  t.after(() => a.window.close());
  await a.pause(40);
  a.window.confirm = () => true;
  return { a, d, w: a.window, doc: a.window.document };
}
const recettesLabo = (a) => { const x = a.fake.docs.get('boulangerie/recettes-labo'); return x ? JSON.parse(x.recipes) : null; };

test('le Labo a sa bibliothèque, vide au départ ; celle du Fournil est inchangée', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  const fournilAvant = a.fake.docs.get('boulangerie/recettes').recipes;
  w.eval("openModule('fournil');sw('recettes')");
  await a.pause(20);
  assert.equal(doc.querySelector('#panel-library .screen-title').textContent, 'Bibliothèque');
  const texteFournil = doc.getElementById('rc-library-view').textContent;
  assert.ok(d.recettes.every((r) => texteFournil.includes(r.name)), 'recettes du Fournil affichées');

  w.eval("openModule('labo');swL('recettes')");
  await a.pause(20);
  assert.equal(doc.querySelector('#panel-library .screen-title').textContent, 'Bibliothèque du Labo');
  assert.equal(doc.getElementById('tab-recettes').dataset.bibliotheque, 'labo');
  const texteLabo = doc.getElementById('rc-library-view').textContent;
  assert.match(texteLabo, /Ta bibliothèque est vide/, 'aucune recette du Fournil dans le Labo');
  assert.ok(!texteLabo.includes('Pâte à pizza'));
  assert.equal(recettesLabo(a), null, 'rien n’est créé tant qu’on n’ajoute rien');

  // Retour au Fournil : ses recettes reviennent
  w.eval("openModule('fournil');sw('recettes')");
  await a.pause(20);
  assert.ok(d.recettes.every((r) => doc.getElementById('rc-library-view').textContent.includes(r.name)));
  assert.equal(a.fake.docs.get('boulangerie/recettes').recipes, fournilAvant, 'document du Fournil intact');
  assert.deepEqual(a.erreurs, []);
});

test('import dans le Labo : écrit dans boulangerie/recettes-labo, jamais dans les recettes du Fournil', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  const fournilAvant = a.fake.docs.get('boulangerie/recettes').recipes;
  w.eval("openModule('labo');swL('recettes')");
  await a.pause(20);
  await a.choisirFichier(fichierGrigne(PATISSERIE), 'patisserie.json');
  assert.match(a.zone().textContent, /1 recette à ajouter, 0 déjà présente/);
  await a.confirmer();
  assert.deepEqual(recettesLabo(a).map((r) => r.name), ['Pâte sucrée']);
  assert.equal(a.fake.docs.get('boulangerie/recettes').recipes, fournilAvant, 'Fournil intact');
  assert.equal(a.ecrituresRecettes().length, 0, 'aucune écriture des recettes du Fournil');
  assert.match(doc.getElementById('rc-library-view').textContent, /Pâte sucrée/);

  // Export depuis le Labo : seulement ses recettes, nom de fichier à part
  const f = await a.exporter();
  assert.match(f.nom, /^fournil-labo-recettes-\d{4}-\d{2}-\d{2}\.json$/);
  assert.deepEqual(JSON.parse(f.texte).recipes.map((r) => r.name), ['Pâte sucrée']);

  // Le Fournil ne voit pas la recette du Labo
  w.eval("openModule('fournil');sw('recettes')");
  await a.pause(20);
  assert.doesNotMatch(doc.getElementById('rc-library-view').textContent, /Pâte sucrée/);
  const f2 = await a.exporter();
  assert.match(f2.nom, /^fournil-recettes-\d{4}-\d{2}-\d{2}\.json$/);
  assert.ok(!JSON.parse(f2.texte).recipes.some((r) => r.name === 'Pâte sucrée'));
});

test('recettes du Labo déjà enregistrées : lues au démarrage, calcul possible sur elles', async (t) => {
  const { a, w, doc } = await ouvrir(t, { docs: { 'boulangerie/recettes-labo': { recipes: JSON.stringify(PATISSERIE) } } });
  w.eval("openModule('labo');swL('recettes')");
  await a.pause(20);
  assert.match(doc.getElementById('rc-library-view').textContent, /Pâte sucrée/);
  doc.querySelector('#tab-recettes [data-tab=calculator]').click();
  await a.pause(20);
  const options = [...doc.querySelectorAll('#panel-calculator select option')].map((o) => o.textContent);
  assert.ok(options.some((o) => /Pâte sucrée/.test(o)), 'la recette du Labo se choisit dans le calcul');
  assert.ok(!options.some((o) => /Baguette/.test(o)), 'pas les recettes du Fournil');
  assert.deepEqual(a.erreurs, []);
});

test('une mise à jour du Labo reçue pendant qu’on est dans le Fournil ne change pas son écran', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('recettes')");
  w.rcApplyRemote({ recipes: JSON.stringify(PATISSERIE) }, 'labo');
  await a.pause(20);
  const texte = doc.getElementById('rc-library-view').textContent;
  assert.doesNotMatch(texte, /Pâte sucrée/);
  assert.ok(d.recettes.every((r) => texte.includes(r.name)));
  w.eval("openModule('labo');swL('recettes')");
  await a.pause(20);
  assert.match(doc.getElementById('rc-library-view').textContent, /Pâte sucrée/);
});

test('équipe : recettes du Fournil comme avant, aucune lecture des recettes du Labo', async (t) => {
  const d = donneesDemo();
  const a = await chargerAppli({
    etat: d.state, labo: d.labo, recettes: d.recettes,
    utilisateur: { uid: 'leaUid000001', email: 'lea@exemple.fr' },
    docs: { 'membres/leaUid000001': { prenom: 'Léa', role: 'equipe' }, 'boulangerie/recettes-labo': { recipes: JSON.stringify(PATISSERIE) } },
  });
  t.after(() => a.window.close());
  await a.pause(60);
  const w = a.window;
  w.eval("sw('recettes')");
  await a.pause(20);
  const texte = w.document.getElementById('rc-library-view').textContent;
  assert.ok(d.recettes.every((r) => texte.includes(r.name)), 'recettes du Fournil visibles');
  assert.doesNotMatch(texte, /Pâte sucrée/);
  assert.ok(!a.fake.refus.some((r) => r.path === 'boulangerie/recettes-labo'), 'aucun accès tenté');
  w.eval("swL('recettes')"); // refusé à l'équipe
  await a.pause(20);
  assert.doesNotMatch(w.document.getElementById('rc-library-view').textContent, /Pâte sucrée/);
});
