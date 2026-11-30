// Point d'entrée du module Recettes de Fournil : les écrans de Grigne (copiés sans
// modification dans recettes/src/ui) branchés sur boulangerie/recettes par state.js.
// Même section #tab-recettes pour le Fournil et le Labo, mais chacun sa bibliothèque
// (state.js : boulangerie/recettes et boulangerie/recettes-labo).
import { state, init, applyRemote, isEditing, onSaveStatus, appliquerCalculs, bibliotheque, choisirBibliotheque } from './state.js';
import { renderLibrary } from './ui/library.js';
import { renderCalculator } from './ui/calculator.js';
import { renderTB } from './ui/tb.js';
import { renderLevain } from './ui/levain.js';
import { renderHydra } from './ui/hydra.js';
import { renderCroix } from './ui/cross.js';
import { renderEchange } from './echange.js';
import { renderSaisieCalculs } from './saisie-calculs.js';

const TABS = ['library', 'calculator', 'tb', 'levain', 'hydra', 'croix'];
const RENDERERS = {
  library: renderLibrary,
  calculator: renderCalculator,
  tb: renderTB,
  levain: renderLevain,
  hydra: renderHydra,
  croix: renderCroix,
};

const root = document.getElementById('tab-recettes');

function render() {
  if (!root) return;
  const labo = bibliotheque() === 'labo';
  root.dataset.bibliotheque = bibliotheque();
  const titre = document.querySelector('#panel-library .screen-title');
  if (titre) titre.textContent = labo ? 'Bibliothèque du Labo' : 'Bibliothèque';
  root.querySelectorAll('.tabs [role=tab]').forEach((b) => {
    const active = b.dataset.tab === state.tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
    b.tabIndex = active ? 0 : -1;
  });
  TABS.forEach((t) => {
    const panel = document.getElementById(`panel-${t}`);
    if (panel) panel.hidden = t !== state.tab;
  });
  RENDERERS[state.tab]();
  if (state.tab === 'library') renderEchange(render);
  if (state.tab === 'calculator') renderSaisieCalculs(render);
}

function setupTabs() {
  const buttons = [...root.querySelectorAll('.tabs [role=tab]')];
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => {
      state.tab = b.dataset.tab;
      render();
    });
    b.addEventListener('keydown', (e) => {
      const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      let next = null;
      if (e.key in keys) next = (i + keys[e.key] + buttons.length) % buttons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      if (next === null) return;
      e.preventDefault();
      buttons[next].focus();
      buttons[next].click();
    });
  });
}

if (root) {
  onSaveStatus((ok) => {
    const w = document.getElementById('rc-save-warn');
    if (w) w.hidden = ok;
  });
  setupTabs();
  // Accès direct à la saisie rapide des calculs depuis la Bibliothèque : elle se trouve
  // en haut du Calculateur, où on ne la voyait pas.
  root.querySelectorAll('[data-vers-saisie]').forEach((b) => b.addEventListener('click', () => {
    state.tab = 'calculator';
    render();
    const champ = document.getElementById('rcSaisieTexte');
    if (champ) { if (champ.scrollIntoView) champ.scrollIntoView({ block: 'center' }); champ.focus(); }
  }));
  init();
  render();
  // Appelé par le script principal de Fournil à chaque nouvelle version de
  // boulangerie/recettes (écoute temps réel, bouton Actualiser). Pendant la saisie
  // d'une recette, on met les données à jour sans redessiner le formulaire.
  // nom : 'fournil' (boulangerie/recettes, par défaut) ou 'labo' (boulangerie/recettes-labo).
  window.rcApplyRemote = (data, nom = 'fournil') => {
    applyRemote(data, nom);
    if (!isEditing()) render();
  };
  // Onglet Recettes du Fournil ('fournil') ou du Labo ('labo') : ouvre sa bibliothèque.
  window.rcChoisirBibliotheque = (nom) => {
    if (choisirBibliotheque(nom)) render();
  };
  // Calculs partagés (rôle « équipe », assets/js/acces.js) : liste reçue, ou null.
  window.rcAppliquerCalculs = (liste) => {
    appliquerCalculs(liste);
    if (!isEditing() && state.tab === 'calculator') render();
  };
  // Pour les autres modules (ex. ouverture de l'onglet) : redessine l'écran en cours.
  window.rcRender = render;
}
