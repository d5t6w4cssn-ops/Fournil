// Motifs du stock (1er décembre 2026) : tout ajout de produit (Fournil, Labo) est « Production »
// et apparaît dans Tâches → Production ; un retrait est « Plaquage » par défaut, modifiable.
// Les matières premières et les anciennes lignes d'historique ne changent pas.
// Lancer : node --test tests/test_motifs.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chargerAppli } = require('./charger-appli.js');
const { donneesDemo } = require('./donnees-demo.js');
const E = require('../assets/js/equipe-donnees.js');

async function ouvrir(t, opts = {}) {
  const d = donneesDemo();
  const a = await chargerAppli({ etat: d.state, labo: d.labo, recettes: d.recettes, ...opts });
  t.after(async () => { await a.pause(400); a.window.close(); });
  await a.pause(60);
  a.window.confirm = () => true;
  return { a, d, w: a.window, doc: a.window.document };
}
const etat = (a) => JSON.parse(a.fake.docs.get('boulangerie/state').state);
const labo = (a) => JSON.parse(a.fake.docs.get('boulangerie/labo').state);
const fen = (doc) => doc.getElementById('mStockFenetre');
const production = (doc, id = 'histoTachesList') => [...doc.querySelectorAll(`#${id} .task-histo-entry`)]
  .filter((e) => e.querySelector('.cat-production')).map((e) => e.textContent.replace(/\s+/g, ' ').trim());

test('Fournil : saisie normale, réappro et bouton + → motif Production, visibles dans Tâches', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('stock')");
  // saisie normale (crayon)
  w.eval("openCorrect('croissant')");
  doc.getElementById('mc-stock').value = '12';
  w.eval('saveCorrect()');
  // bouton + deux fois : une seule ligne regroupée
  doc.querySelector('.stock-rapide[data-id="brioche"] [data-sens="1"]').click();
  doc.querySelector('.stock-rapide[data-id="brioche"] [data-sens="1"]').click();
  await a.pause(30);
  const h = etat(a).history;
  assert.deepEqual([h[0].type, h[0].motif, h[0].delta], ['ajustement', 'production', 2]);
  assert.deepEqual([h[1].type, h[1].motif, h[1].qty], ['recharge', 'production', 12]);
  assert.ok(h[1].t > 0);
  // anciennes lignes : inchangées (aucun motif ajouté)
  assert.deepEqual(h.slice(2), d.state.history, 'historique existant intact');

  w.eval("sw('histo')");
  const histo = doc.getElementById('histoList').textContent;
  assert.match(histo, /📦 Production/);
  assert.match(histo, /Rechargé/, 'les anciennes lignes gardent leur libellé');

  w.eval("sw('tasks')");
  const p = production(doc);
  assert.equal(p.length, 3, 'la ligne de tâche existante + les deux ajouts');
  assert.match(p[0], /Stock \+ 2 .*Brioche/);
  assert.match(p[1], /Stock \+ 12 .*Croissant/);
  assert.match(p[2], /Tâche .*Laminer/);
  assert.deepEqual(a.erreurs, []);
});

test('Fournil : saisie rapide, + Production, − Plaquage par défaut et modifiable', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('stock')");
  doc.getElementById('saisieTexte').value = '10 croissants, moins 3 brioches, moins 2 viennoises';
  doc.querySelector('#saisieRapide .saisie-apercu-btn').click();
  const lignes = [...doc.querySelectorAll('#saisieRapide .saisie-ligne')];
  assert.equal(lignes.length, 3);
  assert.match(lignes[0].textContent, /Motif : Production/);
  const choix = lignes.slice(1).map((li) => li.querySelector('select[data-champ=motif]'));
  assert.deepEqual(choix.map((s) => s.value), ['plaquage', 'plaquage'], 'Plaquage par défaut');
  choix[1].value = 'casse';
  choix[1].dispatchEvent(new w.Event('change'));
  doc.querySelector('#saisieRapide [data-action=valider]').click();
  await a.pause(30);
  const h = etat(a).history[0];
  assert.equal(h.type, 'saisie');
  assert.deepEqual(h.lignes.map((l) => [l.name, l.delta, l.motif]), [['Croissant', 10, 'production'], ['Brioche', -3, 'plaquage'], ['Viennoise', -2, 'casse']]);
  w.eval("sw('histo')");
  assert.match(doc.getElementById('histoList').textContent, /−3 Brioche \(plaquage\)/);
  w.eval("sw('tasks')");
  const p = production(doc);
  assert.ok(p.some((x) => /Stock \+ 10 .*Croissant/.test(x)), 'seul l’ajout va dans Production');
  assert.ok(!p.some((x) => /Brioche|Viennoise/.test(x)));

  // nouvelle saisie : le choix revient à Plaquage
  doc.getElementById('saisieTexte').value = 'moins 1 brioche';
  doc.querySelector('#saisieRapide .saisie-apercu-btn').click();
  assert.equal(doc.querySelector('#saisieRapide select[data-champ=motif]').value, 'plaquage');
});

test('Retrait avec motif : Plaquage par défaut à chaque ouverture, autres motifs gardés ; bouton − = Plaquage', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('stock')");
  const ouvrirRetrait = () => doc.querySelector('.stock-rapide[data-id="brioche"] .stock-motif').click();
  ouvrirRetrait();
  const motif = fen(doc).querySelector('#srMotif');
  assert.equal(motif.value, 'plaquage');
  assert.deepEqual([...motif.options].map((o) => o.textContent), ['Plaquage', 'Perte', 'Casse', 'Don', 'Dégustation', 'Autre']);
  fen(doc).querySelector('#srQte').value = '2';
  motif.value = 'perte';
  fen(doc).querySelector('[data-action=retirer]').click();
  await a.pause(20);
  assert.equal(etat(a).history[0].motif, 'perte');
  ouvrirRetrait();
  assert.equal(fen(doc).querySelector('#srMotif').value, 'plaquage', 'revient à Plaquage');
  fen(doc).querySelector('#srQte').value = '1';
  fen(doc).querySelector('[data-action=retirer]').click();
  await a.pause(20);
  assert.equal(etat(a).history[0].motif, 'plaquage');
  doc.querySelector('.stock-rapide[data-id="croissant"] [data-sens="-1"]').click();
  await a.pause(20);
  const h = etat(a).history[0];
  assert.deepEqual([h.type, h.delta, h.motif], ['ajustement', -1, 'plaquage']);
  w.eval("sw('histo')");
  const txt = doc.getElementById('histoList').textContent;
  assert.match(txt, /Retiré · Plaquage/);
  assert.match(txt, /➖ Plaquage/);
  w.eval("sw('tasks')");
  assert.equal(production(doc).length, 1, 'aucun retrait dans Production');
});

test('+ puis − sur le même produit : la ligne regroupée suit le sens (Production puis Plaquage)', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('stock')");
  const b = (s) => doc.querySelector(`.stock-rapide[data-id="croissant"] [data-sens="${s}"]`);
  b(1).click(); b(-1).click(); b(-1).click();
  await a.pause(30);
  const h = etat(a).history[0];
  assert.deepEqual([h.delta, h.motif], [-1, 'plaquage']);
});

test('matières premières : comme avant (pas de motif, pas dans Production, pas de Plaquage)', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  w.eval("FournilStock.ajuster('matieres','m_1',1)");
  await a.pause(20);
  const h = etat(a).history[0];
  assert.equal(h.motif, undefined);
  w.eval("FournilStock.retirerAvecMotif('matieres','m_1')");
  const opts = [...fen(doc).querySelectorAll('#srMotif option')].map((o) => o.value);
  assert.deepEqual(opts, ['perte', 'casse', 'don', 'degustation', 'autre']);
  w.eval("openModule('fournil');sw('tasks')");
  assert.equal(production(doc).length, 1);
});

test('Labo : saisie normale et + → Production dans les tâches du Labo ; − Plaquage', async (t) => {
  const { a, d, w, doc } = await ouvrir(t);
  w.eval("openModule('labo');swL('lstock')");
  w.eval("openLaboCorrect('lp_1')");
  doc.getElementById('mc-stock').value = '6';
  w.eval('saveCorrect()');
  await a.pause(20);
  w.eval("FournilStock.ajuster('labo','lp_2',1)");
  w.eval("FournilStock.ajuster('labo','lp_3',-1)");
  await a.pause(20);
  const h = labo(a).history;
  assert.deepEqual(h.slice(0, 3).map((x) => [x.type, x.motif]), [['ajustement', 'plaquage'], ['ajustement', 'production'], ['recharge', 'production']]);
  assert.deepEqual(h.slice(3), d.labo.history);
  w.eval("swL('ltasks')");
  const p = production(doc, 'lHistoTachesList');
  assert.equal(p.length, 3, 'tâche existante + 2 ajouts');
  assert.ok(p.some((x) => /Stock \+ 6 .*Tarte aux fraises/.test(x)));
  assert.ok(p.some((x) => /Stock \+ 1 .*Éclair au café/.test(x)));
  assert.ok(!p.some((x) => /Flan/.test(x)));
});

test('Tâches : effacer une ligne venue du stock la cache seulement (stock et historique intacts)', async (t) => {
  const { a, w, doc } = await ouvrir(t);
  w.eval("openModule('fournil');sw('stock')");
  w.eval("openCorrect('croissant')");
  doc.getElementById('mc-stock').value = '5';
  w.eval('saveCorrect()');
  await a.pause(20);
  const avant = etat(a);
  w.eval("sw('tasks')");
  let question = '';
  w.confirm = (q) => { question = q; return true; };
  const ligne = [...doc.querySelectorAll('#histoTachesList .task-histo-entry')].find((e) => /Croissant/.test(e.textContent));
  ligne.querySelector('.tdel').click();
  await a.pause(30);
  assert.match(question, /le stock et l'historique du stock ne changent pas/);
  const apres = etat(a);
  assert.deepEqual(apres.history, avant.history, 'historique du stock intact');
  assert.deepEqual(apres.products, avant.products, 'stock intact');
  assert.deepEqual(apres.productionCachee, [avant.history[0].id]);
  assert.ok(!production(doc).some((x) => /Croissant/.test(x)));
  w.eval("sw('histo')");
  assert.match(doc.getElementById('histoList').textContent, /Production/);
});

test('équipe (données migrées) : ses ajouts sont « Production », acceptés, et apparaissent chez le responsable', async (t) => {
  const d = donneesDemo();
  const m = E.preparerMigration({ state: { state: JSON.stringify(d.state) }, recettes: { recipes: JSON.stringify(d.recettes), calcHistory: '[]' } }, { maintenant: Date.now() });
  const docs = { 'boulangerie/state': m.state, 'boulangerie/stock': m.stock, 'boulangerie/labo': { state: JSON.stringify(d.labo) }, 'boulangerie/recettes': { recipes: JSON.stringify(d.recettes) }, 'membres/leaUid000001': { prenom: 'Léa', role: 'equipe' } };
  const a = await chargerAppli({ docs, utilisateur: { uid: 'leaUid000001', email: 'lea@exemple.fr' } });
  t.after(async () => { await a.pause(400); a.window.close(); });
  await a.pause(60);
  const w = a.window;
  const doc = w.document;
  w.eval("sw('stock')");
  w.eval("openCorrect('croissant')");
  doc.getElementById('mc-stock').value = '20';
  w.eval('saveCorrect()');
  await a.pause(30);
  doc.querySelector('.stock-rapide[data-id="brioche"] .stock-motif').click();
  assert.equal(fen(doc).querySelector('#srMotif').value, 'plaquage');
  fen(doc).querySelector('#srQte').value = '1';
  fen(doc).querySelector('[data-action=retirer]').click();
  await a.pause(40);
  assert.deepEqual(a.fake.refus, [], 'aucune écriture refusée');
  const s = E.docVersStock(a.fake.docs.get('boulangerie/stock'));
  const miennes = s.history.filter((h) => h.par === 'Léa');
  assert.deepEqual(miennes.map((h) => [h.type, h.motif]).sort(), [['recharge', 'production'], ['retrait', 'plaquage']]);
  assert.equal(a.fake.writes.filter((x) => x.path === 'boulangerie/state').length, 0, 'l’équipe n’écrit pas les tâches');

  // le responsable ouvre l'appli : la ligne de Léa est dans Tâches → Production
  const b = await chargerAppli({ docs: Object.fromEntries([...a.fake.docs.entries()]) });
  t.after(async () => { await b.pause(400); b.window.close(); });
  await b.pause(60);
  b.window.eval("openModule('fournil');sw('tasks')");
  const p = production(b.window.document);
  assert.ok(p.some((x) => /Stock \+ 20 .*Croissant par Léa/.test(x)), p.join(' | '));
});
