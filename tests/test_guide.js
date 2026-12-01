// Guide d'utilisation (bouton « ? ») : il parle de tout ce qui a changé fin novembre 2026
// (rôle équipe, historique protégé, motifs, saisie rapide des calculs, carrousel, recettes du
// Labo, PDF, allergènes, outils, plus de fenêtre au changement de jour) et a une partie
// « Pour l'équipe ».
// Lancer : node --test tests/test_guide.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const doc = new JSDOM(html).window.document;
const guide = doc.getElementById('helpOverlay');
const texte = (id) => guide.querySelector(`#${id}`).textContent.replace(/\s+/g, ' ');

test('chaque lien du sommaire mène à une partie du guide', () => {
  const liens = [...guide.querySelectorAll('.guide-toc a')];
  assert.ok(liens.length >= 18);
  liens.forEach((a) => assert.ok(guide.querySelector(a.getAttribute('href')), a.getAttribute('href')));
});

test('partie « Pour l’équipe » : ce qu’Anaïs et Sarah peuvent faire, en tutoyant', () => {
  const t = texte('g-pour-equipe');
  assert.match(t, /Anaïs, Sarah/);
  assert.match(t, /Stock.*Historique.*Recettes/);
  assert.match(t, /« Production »/);
  assert.match(t, /« Plaquage »/);
  assert.match(t, /Saisie rapide des calculs/);
  assert.match(t, /Tu ne peux pas effacer une ligne de l'historique/);
});

test('les nouveautés sont toutes expliquées', () => {
  const tout = guide.textContent.replace(/\s+/g, ' ');
  const attendus = [
    [/Elles ne peuvent pas supprimer une ligne de l'historique du stock ni utiliser « Tout effacer »/, 'historique protégé'],
    [/Chaque ligne dit qui l'a fait et à quelle heure/, 'qui a fait quoi'],
    [/Tout ce qu'on ajoute .* est noté « Production »/, 'motif Production'],
    [/Le motif revient à « Plaquage » à chaque nouveau retrait/, 'Plaquage par défaut'],
    [/« Saisie rapide des calculs » en haut de la Bibliothèque/, 'bouton de la Bibliothèque'],
    [/La croix × efface une ligne .* le stock et l'historique du stock ne changent pas/, 'effacer une ligne de Production'],
    [/glisse la carte du doigt .* touche l'un des deux points/, 'carrousel du Magasin'],
    [/celle du Labo, pour la pâtisserie, est vide au départ/, 'recettes du Labo séparées'],
    [/« PDF » télécharge une fiche/, 'PDF des fiches'],
    [/allergènes/, 'allergènes'],
    [/Levain/, 'levain'],
    [/Produit en croix/, 'produit en croix'],
    [/eau de coulage/, 'température de coulage'],
    [/sans fenêtre ni question/, 'plus de fenêtre au changement de jour'],
  ];
  attendus.forEach(([re, sujet]) => assert.match(tout, re, sujet));
  assert.doesNotMatch(tout, /Nouvelle journée/, 'ancien nom de la partie');
});
