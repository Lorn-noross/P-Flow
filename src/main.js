// Patch 4 : une seule police, Figtree (variable, chiffres tabulaires), à la place de trois.
import '@fontsource-variable/figtree/wght.css';
import './style.css';
import './styles.css';
import './mouvement.css';
import './look.css';

import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, signOut, GoogleAuthProvider, signInWithPopup, signInWithCredential, reload,
} from 'firebase/auth';
import {
  collection, doc, query, where, onSnapshot, setDoc, addDoc, deleteDoc, getDoc, getDocFromServer, getDocsFromServer, serverTimestamp, writeBatch,
} from 'firebase/firestore';
import { r2, trouve, calcule, phrase } from './calcul.js';
import { DETTE_MAX, detteOk, versementOk, mensAt, mensPour, echeancier, payeAu, resteAu } from './dettes.js';
import { calculeReperes, choisitRepere, niveaux, couleursAnneau, parMois } from './reperes.js';
import { NOM_MAX, MEMBRES_MAX, COMMUN, normFoyer, nomPropre, tauxPropre, parDefaut, presents, partsMois, partsTotal } from './foyer.js';
import { avanceOk, rembOk, payeur, dernierRemb, depuisMois } from './avances.js';
import { creer as creerEntreVous } from './entrevous.js';
import { abOk } from './abonnements.js';
import { creer as creerAbos } from './abos.js';
import { ACTIVITES } from './activite.js';
import { creer as creerCaf } from './caf.js';
import { creer as creerRappels } from './rappels.js';
import { registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { auth, db, isNative } from './firebase.js';
import * as Drive from './drive.js';
import { pose } from './pose.js';
import { mvOn, mvSync, initMouvement, barrePlace, placeOnglet, barreDecale, ouvre, ferme, sansRetour, passage, enPassage, blocsCaches, enCours, quandPose, verre, voile, arrive, chiffres, listesInit, suisPop, sauteVif, hautInit } from './mouvement.js';
import { initPickers, openCalendar, openChoice, openHue, popOpen, closePop, openPopover, setPopAnchor, popBox, openDays } from './pickers.js';

// Module natif de Pofly (Android) : Drive, Enregistrer sous, mises à jour, couleur des barres système.
const PFlowNative = registerPlugin('PFlowNative');

/* global __APP_VERSION__, __APP_BUILD__, __PAGES_URL__, __NOTES__, __NOTES_VERSION__ */
const RAW_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const APP_VERSION = RAW_VERSION.replace(/-beta/, ' bêta').replace(/-test(\d+)$/, ' (test $1)');
const APP_BUILD = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : '0';
const PAGES_URL = typeof __PAGES_URL__ !== 'undefined' ? __PAGES_URL__ : '';
// Nouveautés de la version (notes-de-version/<version>.md, intégrées à la construction : vite.config.js).
const NOTES = typeof __NOTES__ !== 'undefined' ? __NOTES__ : '';
const NOTES_VERSION = typeof __NOTES_VERSION__ !== 'undefined' ? __NOTES_VERSION__ : '';
// Version du format des données que cette appli sait lire et écrire (CLAUDE.md, règle n°1).
// Champ `dataVersion` de meta/settings, absent = 1. Ne monter qu'avec une conversion validée.
// Le patch 2 n'en a pas besoin : l'épargne et les fixes non mensuels sont dans de NOUVELLES collections
// (epargne, periodiques) que les anciennes versions ignorent, et les nouveaux réglages sont facultatifs.
// Patch 6 : 2 = le compte a des fixes « chaque semaine » (collection `hebdo`). Écrit seulement avec le premier fixe
// hebdo (accord du propriétaire du 29/10/2026) : les appareils pas encore à jour, qui ne les comptent pas, passent en
// lecture seule et demandent la mise à jour au lieu d'afficher des totaux faux. Aucune donnée n'est convertie.
const DATA_VERSION = 2;

/* ---------- outils ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
// Patch 5 (point 15) : signe moins typographique « − » partout (Intl écrit « - »).
// Patch 17 : montants masqués (l'œil des écrans Mois et Année ; `pf-masque` = '1', propre à l'appareil). Tout montant affiché passe par ces quatre
// fonctions (eur, eur0, n0, axLabel) : un nouvel écran est masqué sans rien faire de plus. Restent lisibles les dates, les pourcentages, la longueur
// des barres, et ce qu'on est en train de taper ou d'importer (`clair`).
const MASQUE = { on: false, clair: 0 };
const cache = () => MASQUE.on && !MASQUE.clair;
const clair = fn => { MASQUE.clair++; try { return fn(); } finally { MASQUE.clair--; } };
const POINTS = '••••', cachee = n => (r2(n) < 0 ? MINUS : '') + POINTS + '\u00a0€';
const eur = n => (cache() ? cachee(n) : EUR.format(r2(n)).replace('-', '\u2212'));
// Texte écrit par la personne (libellé, note) : « Gaz (~51 € par mois) » contient aussi un montant.
const sansMontant = t => String(t).replace(/\d[\d\s.,\u00a0\u202f]*(?:€|euros?\b)/gi, POINTS + '\u00a0€'), lib = t => (cache() ? sansMontant(t) : t), elib = t => esc(lib(t));
const eur0 = n => (cache() ? cachee(n) : EUR0.format(Math.round(n) || 0).replace('-', '\u2212'));
const NUM0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const n0 = n => (n < -0.5 ? MINUS : '') + (cache() ? '•••' : NUM0.format(Math.abs(Math.round(n)) || 0));
const pctf = n => NUM.format(n) + ' %';
const MINUS = '−';
// Patch 5 : aide du taux URSSAF, identique au premier démarrage et dans Réglages → Auto-entrepreneur (index.html).
// Patch 8 : le versement libératoire se règle à part (Réglages → Auto-entrepreneur), il n'est plus à inclure dans le taux.
const RATE_HELP = 'Artisan (ex. électricien) : tape 21,98 %, sans le versement libératoire (réglé à part). Avec l\'ACRE la première année, le taux est réduit : regarde ton espace URSSAF.';
// Patch 8 : taux du versement libératoire de l'impôt (art. 151-0 du CGI, vérifiés le 03/11/2026), payé avec l'URSSAF.
const VL_OPTS = [{ v: '0', label: 'Non' }, { v: '1', label: '1 %', hint: 'Vente, hébergement' }, { v: '1.7', label: '1,7 %', hint: 'Services, artisans' }, { v: '2.2', label: '2,2 %', hint: 'Libéral' }];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MI = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const VIEWS = ['mois', 'fixes', 'annee', 'reglages'];
const SUBS = { compte: 'Mon compte', foyer: 'Foyer', pro: 'Auto-entrepreneur', apparence: 'Apparence', donnees: 'Mes données', partage: 'Partager Pofly', idees: 'Tes idées', aide: 'Un problème\u00a0?', admin: 'Administration', apropos: 'À propos', confidentialite: 'Confidentialité', conditions: 'Conditions d\'utilisation', mentions: 'Mentions légales', outils: 'Outils libres' };
// Patch 15 : sous-pages ouvertes depuis une autre sous-page (« Textes » d'À propos) : le retour y ramène.
const SUB_DE = { confidentialite: 'apropos', conditions: 'apropos', mentions: 'apropos', outils: 'apropos' };
// Couleurs personnalisables : clé (variable CSS --c-<clé>), libellé, réservée au profil auto-entrepreneur.
// Patch 3 : + Autres revenus (sans URSSAF), Fixes (pastilles du calendrier) et Épargne (affichée si l'épargne est suivie) ;
// nouvelles clés facultatives de `couleurs`, ignorées par les versions d'avant (elles ne lisent que leurs clés).
const COLORS = [['brut', 'Revenus bruts', true], ['urssaf', 'URSSAF', true], ['autres', 'Autres revenus', true], ['net', 'Revenus nets', false],
  ['dep', 'Dépenses', false], ['fixes', 'Fixes', false], ['ep', 'Épargne', false], ['reste', 'Reste', false]];
const PRESETS = [['#2453c4', 'Bleu'], ['#7da3ff', 'Bleu clair'], ['#0e9aa7', 'Turquoise'], ['#16845a', 'Vert'], ['#4dc48b', 'Vert clair'], ['#c2810c', 'Ambre'],
  ['#e4a940', 'Jaune'], ['#e0662e', 'Orange'], ['#c23b35', 'Rouge'], ['#d9488f', 'Rose'], ['#7a5af8', 'Violet'], ['#6a7d90', 'Gris']];
const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
// Couleurs d'accentuation (réglage facultatif `accent` du compte, patch 2) : identifiant, nom, couleur claire, couleur sombre.
// Les teintes sont dans style.css (:root[data-accent=…]) ; « bleu » = couleurs par défaut.
const ACCENTS = [['bleu', 'Bleu', '#2A5BD7', '#7DA3FF'], ['violet', 'Violet', '#6B4BE0', '#A992FF'], ['rose', 'Rose', '#BD3477', '#F48CC0'],
  ['rouge', 'Rouge', '#C4362E', '#FF7A70'], ['orange', 'Orange', '#B24C17', '#FF9A5C'], ['ambre', 'Ambre', '#965E00', '#F2B84B'],
  ['vert', 'Vert', '#117A52', '#4DC48B'], ['turquoise', 'Turquoise', '#097681', '#45C8D6'], ['graphite', 'Graphite', '#3A4656', '#B9C4D2']];
const isAccent = v => ACCENTS.some(([k]) => k === v);
// Pastilles de Réglages → Apparence : reconstruites seulement quand le thème change (teintes claires / sombres),
// sinon simple mise à jour de la pastille cochée (garde le focus et l'animation de la coche).
function renderAccents() {
  const ac = $('#accents'); if (!ac || !S.settings) return;
  const dk = isDark() ? 'd' : 'l';
  if (ac.dataset.dk !== dk || !ac.firstChild) { ac.dataset.dk = dk; ac.innerHTML = accentDots(S.settings.accent, 'data-act="accent"'); return; }
  $$('[data-a]', ac).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.a === S.settings.accent)));
}
const accentDots = (cur, attr) => ACCENTS.map(([k, n, l, d]) => '<button type="button" class="dot" ' + attr + ' data-a="' + k + '" style="background:' + (isDark() ? d : l) + '" aria-label="' + n + '" aria-pressed="' + (cur === k) + '">' + ico('check') + '</button>').join('');
// Fréquences des copies automatiques sur Google Drive (en jours).
const BK_FREQ = { hebdomadaire: 7, mensuelle: 30, annuelle: 365 };
// Fixes : fréquence → nombre de mois entre deux échéances (collection `periodiques`, patch 2).
const FREQ = { mois: 1, trimestre: 3, annee: 12 };
const FREQ_LABEL = { mois: 'chaque mois', trimestre: 'chaque trimestre', annee: 'chaque année', semaine: 'chaque semaine' };
const FREQ_UNIT = { mois: '/mois', trimestre: '/trim.', annee: '/an', semaine: '/sem.' };
// Patch 6 : fixes « chaque semaine » (collection `hebdo`, jamais dans `periodiques` : une ancienne version les
// compterait à 0 et les changerait en mensuels si on les modifiait). wday : 1 = lundi … 7 = dimanche ; start : date
// du premier passage (son jour de la semaine = wday) ; end : dernier mois compté (AAAA-MM) ou null.
const WDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
// Mots des choix de fréquence (patch 3) : courts et de la même forme.
const FREQ_WORD = { mois: 'Mensuel', trimestre: 'Trimestriel', annee: 'Annuel' };
const PER_TYPES = ['depense', 'revenu', 'epargne'];
// Épargne (collection `epargne`) : champ `op` (jamais « kind », réservé à l'affichage et retiré par plain()).
const OPS = ['depot', 'retrait', 'solde'];
const pad = n => String(n).padStart(2, '0');
const NOW = new Date();
const CUR = NOW.getFullYear() + '-' + pad(NOW.getMonth() + 1);
const TODAY = CUR + '-' + pad(NOW.getDate());
const ym = (y, m) => y + '-' + pad(m);
const pYM = s => { const a = s.split('-'); return { y: +a[0], m: +a[1] }; };
const addM = (s, k) => { let { y, m } = pYM(s); m += k; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return ym(y, m); };
const mDiff = (a, b) => { const A = pYM(a), B = pYM(b); return (B.y - A.y) * 12 + (B.m - A.m); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const mLabel = s => { const { y, m } = pYM(s); return MONTHS[m - 1] + ' ' + y; };
const mShort = s => { const { y, m } = pYM(s); return MS[m - 1] + ' ' + y; };
// « d'août 2026 », « de sept. 2026 » (patch 4).
const deMS = s => { const { y, m } = pYM(s); return (/^[aeiouyàâéèêîôû]/i.test(MS[m - 1]) ? 'd\'' : 'de ') + MS[m - 1] + ' ' + y; };
const dLabel = d => { const p = d.split('-'); return (+p[2]) + ' ' + MS[+p[1] - 1]; };
// « de mars », mais « d'avril », « d'août », « d'octobre ».
const deMois = i => (/^[aeiouyàâéèêîôû]/i.test(MONTHS[i]) ? 'd\'' : 'de ') + MONTHS[i];
// « d'octobre 2026 », « à partir d'avril 2026 » (élision devant avril, août, octobre).
const deM = s => deMois(pYM(s).m - 1) + ' ' + pYM(s).y;
// « en janvier 2026 » pour un seul mois, « de janvier à mars 2026 » sinon (avertissements des fixes).
const plusRange = (a, b) => (a === b ? 'en ' + mLabel(a) : deM(a) + ' à ' + mLabel(b));
const aPartir = s => 'à partir ' + deM(s);
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* stockage indisponible */ } };
const sumOf = arr => r2(arr.reduce((a, i) => a + (Number(i.amount) || 0), 0));
const plural = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');
const joinFr = parts => parts.length <= 1 ? parts.join('') : parts.slice(0, -1).join(', ') + ' et ' + parts[parts.length - 1];
MASQUE.on = lsGet('pf-masque') === '1';
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/, YM_RE = /^\d{4}-\d{2}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Montant tapé dans un champ, calcul compris (« 12,50 + 8 ») : voir calcul.js.
const parseAmount = s => calcule(s).v;
// Patch 5 (point 15) : montant pré-rempli avec deux décimales s'il en a (« 190,80 », pas « 190,8 ») ; entier tel quel.
const NUM2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amountStr = v => (Number.isInteger(r2(v)) ? NUM : NUM2).format(v).replace(/[\s\u00a0\u202f]/g, '');

if (isNative) document.body.classList.add('native');
// Patch 9 : verrou de l'appli (voir plus bas, « verrou de l'appli »).
const LOCK_DELAY = 60000;
// out : aucun compte ouvert sur cet appareil (patch 15, pf-deconnecte = '1'). vu : Firebase a répondu une première fois.
const LOCK = { on: isNative && lsGet('pf-verrou') === '1', busy: false, away: 0, out: isNative && lsGet('pf-deconnecte') === '1', vu: false };

/* ---------- apparence (propre à chaque appareil) ---------- */
// pf-theme : auto | clair | sombre ; pf-noir : 1 ; pf-texte : grand ; pf-effets : reduits.
// Même logique que le petit script en tête de index.html (appliqué avant le premier affichage).
// pf-accent (copie locale de la couleur d'accentuation du compte) : écrite par applyColors(), lue par ce script.
// Patch 11 : fonds (pf-fond, absent = « Reflets ») et couleurs du fond uni (pf-teinte : [clé, nom, clair, sombre]).
// Halo, Lumière, Crépuscule et Soie : choisis par le propriétaire sur images (16/12/2026), à la place de Vagues, Flux et
// Bulles (jamais publiés ; une ancienne valeur de pf-fond inconnue revient à « Reflets »).
const FONDS = [['reflets', 'Reflets'], ['aurore', 'Aurore'], ['halo', 'Halo'], ['lumiere', 'Lumière'], ['crepuscule', 'Crépuscule'], ['soie', 'Soie'], ['uni', 'Uni']];
const FOND_KEYS = FONDS.map(f => f[0]);
const TEINTES = [['neutre', 'Neutre', '#F5F6F8', '#000000'], ['ardoise', 'Ardoise', '#EAEEF3', '#0E1319'], ['nuit', 'Nuit', '#E8EEF8', '#0A1020'],
  ['sauge', 'Sauge', '#EAF1EC', '#0B140F'], ['sable', 'Sable', '#F4EFE6', '#15120C'], ['lavande', 'Lavande', '#EFECF7', '#110E19'], ['rose', 'Rose', '#F7EDEF', '#170D11']];
const TEINTE_KEYS = TEINTES.map(t => t[0]);
// Patch 14 : styles (pf-style, absent = verre) et couleurs de Bulle (pf-bulle, absent = bleu ciel : [clé, nom, clair, sombre]).
const STYLES = [['verre', 'Verre'], ['relief', 'Relief'], ['bulle', 'Bulle'], ['calculette', 'Calculette']];
const STYLE_KEYS = STYLES.map(s => s[0]);
const BULLES = [['ciel', 'Bleu ciel', '#A9CBF5', '#3E6299'], ['menthe', 'Menthe', '#A3DBC0', '#2F7055'], ['lavande', 'Lavande', '#C2BAF6', '#5A4FA0'], ['perle', 'Gris perle', '#C3C9D2', '#59616D']];
const BULLE_KEYS = BULLES.map(b => b[0]);
const APP = {
  theme: ['clair', 'sombre'].includes(lsGet('pf-theme')) ? lsGet('pf-theme') : 'auto',
  noir: lsGet('pf-noir') === '1',
  texte: lsGet('pf-texte') === 'grand' ? 'grand' : 'normal',
  fond: FOND_KEYS.includes(lsGet('pf-fond')) ? lsGet('pf-fond') : 'reflets', // patch 11
  teinte: TEINTE_KEYS.includes(lsGet('pf-teinte')) ? lsGet('pf-teinte') : 'neutre',
  style: STYLE_KEYS.includes(lsGet('pf-style')) ? lsGet('pf-style') : 'verre', // patch 14
  bulle: BULLE_KEYS.includes(lsGet('pf-bulle')) ? lsGet('pf-bulle') : 'ciel',
  // Sans choix de la personne : effets réduits d'office sur les téléphones à 2 Go de mémoire ou moins.
  effets: lsGet('pf-effets') === 'reduits' || (!lsGet('pf-effets') && navigator.deviceMemory && navigator.deviceMemory <= 2) ? 'reduits' : 'normal',
};
const mq = q => (window.matchMedia ? window.matchMedia(q) : { matches: false });
const mqDark = mq('(prefers-color-scheme: dark)'), mqReduce = mq('(prefers-reduced-motion: reduce)');
const onMq = (m, fn) => { if (m.addEventListener) m.addEventListener('change', fn); else if (m.addListener) m.addListener(fn); };
const isDark = () => APP.theme === 'sombre' || (APP.theme !== 'clair' && mqDark.matches);
// Patch 14 : Relief, Bulle et Calculette ont leur propre fond, uni. Le fond choisi (et le noir absolu) est gardé pour le verre.
const enVerre = () => APP.style === 'verre';
const fondOn = () => (enVerre() ? APP.fond : 'uni');
const motionOK = () => !mqReduce.matches && APP.effets !== 'reduits';
initPickers({ motionOK, range: a => lotRange(a), today: () => new Date(), mv: () => mvOn('ouvre'), suis: p => suisPop(p) });
let lastBars = '';
function applyAppearance() {
  const d = document.documentElement, dark = isDark();
  d.setAttribute('data-scheme', dark ? 'dark' : 'light');
  const verre = enVerre(), attr = (n, v) => { if (v == null) d.removeAttribute(n); else d.setAttribute(n, v); };
  attr('data-style', verre ? null : APP.style);
  attr('data-look', verre ? '2' : null); // verre refait : jamais mélangé à un autre style (retour du 25/12/2026)
  attr('data-pal', APP.style === 'bulle' && APP.bulle !== 'ciel' ? APP.bulle : null);
  attr('data-noir', APP.noir && verre ? '' : null);
  if (APP.texte === 'grand') d.setAttribute('data-texte', 'grand'); else d.removeAttribute('data-texte');
  if (APP.effets === 'reduits') d.setAttribute('data-effets', 'reduits'); else d.removeAttribute('data-effets');
  attr('data-fond', verre && APP.fond !== 'reflets' ? APP.fond : null);
  attr('data-teinte', verre && APP.fond === 'uni' ? APP.teinte : null);
  lgStyle(); mvSync(); // goutte et lumière : seulement dans le Verre
  renderFond();
  barres();
  lastChartW = 0;
  if (S.ready) { renderChart(); requestAnimationFrame(() => positionIndicator(false)); }
  renderAccents();
}
// Couleur du haut et du bas de la page, donnée au navigateur et aux barres d'Android (thème, fond, style ou accentuation changés).
function barres() {
  const d = document.documentElement, dark = isDark();
  const cs = getComputedStyle(d);
  const top = cs.getPropertyValue('--bg-top').trim() || (dark ? '#111A2B' : '#E2E9F8');
  const bottom = cs.getPropertyValue('--bg').trim() || (dark ? '#0A0E14' : '#EEF2F8');
  const meta = $('#meta-theme'); if (meta) meta.setAttribute('content', top);
  // Android : barres du système (heure, batterie) assorties au thème choisi dans l'appli ; en bas, la couleur du
  // bas de la page (fond derrière la barre de navigation).
  const bars = top + bottom + (dark ? 'd' : 'l');
  if (isNative && bars !== lastBars) {
    lastBars = bars;
    try {
      PFlowNative.setSystemBars({ color: top, bottom, light: !dark }).then(res => {
        // Android 15+ : la page passe sous la barre d'état ; sa hauteur sert d'espace en haut (variable --sat).
        if (res && typeof res.top === 'number' && res.top >= 0) d.style.setProperty('--sat', Math.min(res.top, 120) + 'px');
      }).catch(() => {});
    } catch (e) { /* ancienne appli native */ }
  }
}
// Fondu enchaîné de toute la page (jamais un changement sec) ; navigateur sans fondu ou « Effets réduits » : tout de suite.
function fondu(go) {
  if (document.startViewTransition && motionOK()) { try { const t = document.startViewTransition(() => { sauteVif(); go(); }), rien = () => {}; t.ready.catch(rien); t.finished.catch(rien); return; } catch (e) { /* tout de suite */ } } // fondu interrompu (écran tourné, deux réglages de suite) : le réglage est appliqué quand même
  go();
}
function setAppearance(k, v) {
  APP[k] = v;
  if (k === 'theme') lsSet('pf-theme', v);
  else if (k === 'noir') lsSet('pf-noir', v ? '1' : '0');
  else if (k === 'texte') lsSet('pf-texte', v);
  else if (k === 'effets') lsSet('pf-effets', v);
  else if (k === 'fond') { lsSet('pf-fond', v); liveBgReset(); }
  else if (k === 'teinte') lsSet('pf-teinte', v);
  else if (k === 'style') { lsSet('pf-style', v); liveBgReset(); }
  else if (k === 'bulle') lsSet('pf-bulle', v);
  const go = () => { applyAppearance(); if (S.ready) renderReglages(); };
  // Patch 11 : nouveau fond ou nouvelle couleur ; patch 14 : nouveau style.
  fondu(go); // tout réglage d'apparence, thème compris
}
onMq(mqDark, () => applyAppearance());

/* ---------- animations ---------- */
// Toujours sur transform / opacity (gérées par la carte graphique, sans recalcul de la page).
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const SPRING = 'cubic-bezier(.2,1.18,.32,1)'; // léger dépassement, effet « liquide »
// Patch 6 : courbe des sorties (fermetures : bulles, fenêtres, feuille du bas, messages), ~70 % de la durée d'entrée.
// Entrées en EASE (ease-out), sorties en EASE_IN, interface en SPRING ; jamais de linéaire (sauf la ligne du
// minuteur du ⓘ, qui montre le temps qui passe).
const EASE_IN = 'cubic-bezier(.4,0,1,1)';
function anim(el, frames, opts) {
  if (!el || !el.animate || !motionOK()) return null;
  // Patch 14 (vidéo du 26/12/2026, clignotements) : ce qui apparaît part de 1 %, jamais de 0. À 0, le téléphone ne le dessine pas d'avance et il
  // manque sur les premières images.
  if (frames[0].opacity === 0 && frames.some(f => f.opacity > 0)) frames = [Object.assign({}, frames[0], { opacity: 0.01 }), ...frames.slice(1)];
  try { return lotRange(el.animate(frames, opts)); } catch (e) { return null; }
}
// Un geste = un seul départ, une fois tout dessiné (vidéos du propriétaire, 26/12/2026 : le mouvement partait, puis le téléphone dessinait le
// nouvel écran et l'image se figeait ~100 ms au milieu). À chaque toucher, tout ce qui va bouger est posé à sa place de départ, immobile ; le
// téléphone dessine ; quand il a fini (les images reviennent à leur rythme), tout part au même instant. Rien ne bougeait : l'attente ne se voit pas.
// Vidéo du 26/12/2026 (APK de test 3) : sur son téléphone, un calque neuf s'affiche vide 1 à 3 images avant d'être dessiné. Donc :
// - ce qui bouge garde son calque pour de bon (`calque`), jamais retiré à la fin d'un mouvement ;
// - ce qui arrive est dessiné à 1 % d'opacité pendant l'attente, et ne se voit qu'une fois prêt ;
// - ce qui répond au doigt (`vite`) n'attend pas : la goutte, l'icône touchée et le fond d'un choix partent tout de suite.
const LOT = { on: false, vite: false, A: [], F: [], avant: 0, n: 0, id: 0, tour: null };
const FIXE = /(^| )(mv-|tl-|tab-|seg-ind|nav-ind|blob|pan|(backdrop|tuto)( |$))/; // calque déjà posé par les feuilles de style, ou qui couperait le flou du verre posé dessus
// Un menu en verre (`.pop`) : seulement `transform`. Avec `opacity`, plus aucun verre posé dedans ne floute la page : dans le calendrier, passer de
// « Opérations » à « Dépenses » changeait sa hauteur, son fond passait sur un calque à part et on lisait la page au travers (vidéo du 27/12/2026).
const calque = e => { if (e instanceof HTMLElement && !e.style.willChange && !FIXE.test(e.className)) e.style.willChange = e.classList.contains('pop') ? 'transform' : 'transform,opacity'; };
// En attendant : l'animation est lancée, mais son départ est loin dans le futur ; on voit sa première image. Mise en pause, le téléphone
// redessinait au départ tout ce qui grossit, à sa nouvelle taille (mesuré : 250 ms d'arrêt à l'ouverture d'un calendrier).
const lotRange = a => {
  calque(a.effect.target); if (!LOT.on || LOT.vite) return a; const f = a.effect.getTiming().fill;
  a.effect.updateTiming({ fill: f === 'forwards' || f === 'both' ? 'both' : 'backwards' }); a.startTime = document.timeline.currentTime + 1e6; LOT.A.push(a);
  return a;
};
const vite = fn => { const v = LOT.vite; LOT.vite = true; try { return fn(); } finally { LOT.vite = v; } };
const auDepart = fn => { if (LOT.on) LOT.F.push(fn); else fn(); }; // au moment où tout part (titre de l'écran, bouton qui devient bulle)
// tenu : promesse à attendre en plus (doigt encore posé). Voir `anticipe` dans mouvement.js.
function lot(tenu) {
  if (LOT.on || !motionOK()) return; LOT.on = true; LOT.A = []; LOT.F = []; LOT.avant = 0; LOT.id++;
  let fini = false, clos; enCours(new Promise(ok => { clos = ok; }));
  const part = () => {
    if (fini) return; fini = true; clearTimeout(sur); LOT.on = false; LOT.tour = null;
    const n = document.timeline.currentTime, A = LOT.A.filter(a => a.startTime > n + 1e5), F = LOT.F; LOT.A = []; LOT.F = [];
    A.forEach(a => { a.pause(); a.currentTime = 0; a.play(); }); // `play` : le navigateur attend encore la fin de l'image en cours
    F.forEach(f => f());
    const L = A.map(a => [a, a.effect.getComputedTiming().endTime]).filter(x => x[1] < 1000).sort((x, y) => y[1] - x[1])[0]; if (L) enCours(L[0].finished); // le plus long du geste (le fond, plus lent, ne compte pas)
    clos();
  };
  const sur = setTimeout(part, 1000); // jamais de mouvement oublié (page masquée, téléphone très lent)
  // Quand est-ce dessiné ? Un témoin invisible (1 px) démarre avec la page changée : le navigateur le lance quand elle est prête. Deux de suite, car
  // une image d'avant peut encore être en cours de dessin. Compter les images ne suffit pas (mesuré avec tests/visuel/arrets.mjs).
  if (!LOT.t) { LOT.t = document.createElement('i'); LOT.t.className = 'mv-temoin'; LOT.t.setAttribute('aria-hidden', 'true'); document.body.appendChild(LOT.t); }
  const temoin = f => { let t = null; LOT.t.getAnimations().forEach(a => a.cancel()); try { t = LOT.t.animate([{ opacity: 0.01 }, { opacity: 0.02 }], { duration: 600 }); } catch (e) { /* tout de suite */ } const g = () => { if (t) t.cancel(); requestAnimationFrame(f); }; if (t) t.ready.then(g, g); else g(); };
  const tour = LOT.tour = () => { const n = ++LOT.n; temoin(() => temoin(() => { if (n !== LOT.n || LOT.avant) return; if (tenu && tenu.then) tenu.then(part); else part(); })); };
  tour();
}
// Il reste quelque chose à préparer : le départ attend l'appel de la fonction rendue (null : aucun départ en attente).
function retient() {
  if (!LOT.on) return null; const id = LOT.id; let f = false; LOT.avant++;
  return () => { if (f || id !== LOT.id) return; f = true; LOT.avant--; if (!LOT.avant && LOT.tour) LOT.tour(); };
}
// Le bouton touché réagit tout de suite ; l'écran est redessiné juste après cette image, puis part d'un seul coup.
function ensuite(fn) { lot(); const libre = retient(); afterPaint(() => { try { fn(); } finally { if (libre) libre(); } }); }
document.addEventListener('click', () => lot(), true);
const slideIn = (el, dir, dist) => anim(el, [{ transform: 'translateX(' + (dir * (dist || 28)) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: SPRING });
const riseIn = el => anim(el, [{ transform: 'translateY(10px) scale(.98)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: SPRING });
/* Patch 4 : passe d'animations (toujours transform / opacity, coupées par « Effets réduits »). */
// Éléments qui arrivent en cascade : seulement ceux visibles à l'écran (positions lues juste après le rendu ;
// animate() ne change pas la mise en page, donc une seule mise en page pour toute la boucle).
function cascadeIn(els, o) {
  if (!motionOK()) return;
  const H = window.innerHeight, max = (o && o.max) || 10, dy = (o && o.dy) || 14, step = (o && o.step) || 34;
  let i = 0;
  for (const el of els) {
    if (i >= max) break;
    const r = el.getBoundingClientRect();
    if (!r.height || r.bottom < 0 || r.top > H) continue;
    anim(el, [{ opacity: 0, transform: 'translateY(' + dy + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * step, easing: SPRING, fill: 'backwards' });
    i++;
  }
}
// Montant qui défile d'une valeur à l'autre (écran Année, Fixes) ; le premier affichage ne bouge pas.
const ROLL = new Map();
function rollNumber(el, key, v, fmt) {
  if (v == null) { ROLL.delete(key); return; } // en attente (« … ») : le prochain montant ne défile pas depuis celui d'une autre année
  if (el && el.classList.contains('big') && document.documentElement.hasAttribute('data-look')) poseMontant(el, (fmt || eur)(v));
  const from = ROLL.get(key); ROLL.set(key, v);
  if (!el || from == null || from === v || !motionOK()) return;
  const f = fmt || eur;
  chiffres(el, f(from), f(v), v > from ? 1 : -1, el.classList.contains('big') ? poseMontant : null);
}
// Barres qui poussent depuis la ligne du zéro (graphique de l'année, barres du calcul du mois).
function growBars(els, axis) {
  if (!motionOK()) return;
  const s = axis === 'x' ? 'scaleX(.01)' : 'scaleY(.01)'; // jamais 0 : le téléphone ne dessinerait pas la barre d'avance
  Array.from(els).slice(0, 24).forEach((el, i) => anim(el, [{ transform: s }, { transform: 'none' }], { duration: 560, delay: i * 22, easing: SPRING, fill: 'backwards' }));
}
// Menus dépliants (petite flèche : URSSAF, charges et revenus fixes, groupes, couleurs, simulateur…). Même animation partout : la flèche
// tourne ici ; le contenu apparaît, part et pousse le reste tout seul (mouvement.js). Les en-têtes sont souvent redessinés avec leur liste :
// la flèche est tournée en Web Animations (la transition CSS ne joue pas sur un élément neuf).
const chevTurn = h => (h.classList.contains('uc-line') || h.classList.contains('pc-row') || h.classList.contains('lg-head') ? 'rotate(180deg)' : 'rotate(90deg)');
// o.sel : en-tête (même sélecteur avant et après le rendu) ; o.open : ouvert après le geste ; o.apply() : change l'état et redessine ;
// o.out : sélecteur d'un autre menu que celui-ci referme (couleurs : un seul ouvert à la fois).
function foldToggle(o) {
  if (o.out && $(o.out)) requestAnimationFrame(() => { const d = $(o.out), v = d && d.querySelector('.chev'); if (v) anim(v, [{ transform: chevTurn(d) }, { transform: 'none' }], { duration: 260, easing: EASE }); });
  o.apply(); const h = $(o.sel), v = h && h.querySelector('.chev');
  if (v) anim(v, o.open ? [{ transform: 'none' }, { transform: chevTurn(h) }] : [{ transform: chevTurn(h) }, { transform: 'none' }], { duration: 300, easing: EASE });
}
const foldSel = (act, k) => '[data-act="' + act + '"]' + (k != null ? '[data-k="' + CSS.escape(k) + '"]' : '');
// Boutons à choix (segments) : pas d'effet d'appui (:active), seul le fond bouge (patch 5, retour sur l'APK 80 :
// « double palpitation »). Le texte n'est jamais agrandi ni rétréci (retour sur l'APK 153) : les lettres étaient
// redessinées à la fin du rebond, leur netteté changeait d'un coup.
// Patch 6 (retour sur l'APK 87 : « pas d'effet liquide ») : le fond du choix glisse en plus de l'ancien bouton au
// nouveau en s'étirant, comme le surlignage de la barre du bas (mêmes durée, courbe et étirement), dans tous les
// boutons à choix. Le départ est lu avant le geste (phase de capture), l'arrivée après le rendu.
// Retour sur l'APK 153 (« micro clignotement » à l'arrivée) : le fond du choix est un seul élément, gardé pour toujours
// (comme le surlignage de la barre du bas). Avant, un fond provisoire était remplacé par celui du bouton à la fin : un
// saut d'un demi-pixel à chaque fois, et plus de fond du tout si on rebasculait avant la fin.
// Posé au premier contact (ou dès l'affichage pour « Sur mon compte / Reste ») ; il suit ensuite le bouton choisi tout
// seul, avant l'affichage : taille du cadre ou du texte (ResizeObserver), choix changé (MutationObserver : en glissant si
// on vient de toucher ce cadre, sinon sans mouvement). Un rendu qui ne change pas le choix ne touche pas au trajet.
const segOn = seg => seg.querySelector(':scope > button[aria-pressed="true"]');
const segRO = window.ResizeObserver ? new ResizeObserver(es => new Set(es.map(e => e.target.closest('.seg'))).forEach(s => s && segPlace(s))) : null;
const segMO = new MutationObserver(ms => new Set(ms.map(m => m.target.closest('.seg'))).forEach(seg => {
  const ind = seg && $(':scope > .seg-ind', seg), on = ind && segOn(seg); if (!ind || on === ind._on) return;
  const slide = on && ind._on && (LOT.on || (segTap.seg === seg && performance.now() - segTap.t < 1500)) && seg.offsetWidth && motionOK(); // patch 14 : glisse aussi quand c'est un autre bouton qui change ce choix
  const f = slide ? segBox(seg, ind, true) : null; // d'où on le voit, même en plein trajet
  ind._on = on; ind.getAnimations().forEach(a => a.cancel());
  const b = segPlace(seg); if (f && b) vite(() => segSlide(seg, ind, f, b)); // il répond au doigt : pas d'attente
}));
let segTap = { seg: null, t: 0 };
// Place d'un élément dans le cadre, en fractions de pixel (offsetLeft arrondit), fenêtre encore en train de s'ouvrir
// comprise. Bouton : sa vraie taille. Fond (`vu`) : là où on le voit, même en plein trajet.
function segBox(seg, el, vu) {
  const S = seg.getBoundingClientRect(), r = el.getBoundingClientRect(), k = S.width / parseFloat(getComputedStyle(seg).width) || 1, cs = getComputedStyle(el);
  const w = vu ? r.width / k : parseFloat(cs.width) || 0, h = parseFloat(cs.height) || 0;
  return { x: ((r.left + r.right) / 2 - S.left) / k - seg.clientLeft - w / 2, y: ((r.top + r.bottom) / 2 - S.top) / k - seg.clientTop - h / 2, w, h };
}
function segPlace(seg) {
  const ind = $(':scope > .seg-ind', seg), on = segOn(seg); if (!ind) return null;
  ind.hidden = !on;
  if (!on || !seg.offsetWidth) return null;
  const b = segBox(seg, on), st = ind.style;
  st.left = b.x.toFixed(3) + 'px'; st.top = b.y.toFixed(3) + 'px'; st.width = b.w.toFixed(3) + 'px'; st.height = b.h.toFixed(3) + 'px';
  return b;
}
function segInit(seg) {
  let ind = $(':scope > .seg-ind', seg);
  if (ind || !segRO || !motionOK() || !seg.offsetWidth) return ind;
  ind = document.createElement('i');
  ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true');
  seg.prepend(ind); seg.classList.add('has-ind'); ind._on = segOn(seg); segPlace(seg);
  segRO.observe(seg); $$(':scope > button', seg).forEach(x => segRO.observe(x));
  segMO.observe(seg, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  return ind;
}
document.addEventListener('pointerdown', e => { const s = e.target.closest('.seg'); if (s) segInit(s); }, { capture: true, passive: true });
// Patch 14 : le fond de chaque choix est créé à l'arrivée de l'écran, encore invisible (`pret`, mouvement.js), jamais plus tard sous les yeux.
document.addEventListener('click', e => { const s = e.target.closest('.seg'); if (s) { segInit(s); segTap = { seg: s, t: performance.now() }; } }, true);
/* ----- patch 11 : ressorts ----- */
// Les glissements suivent un vrai ressort (masse 1, raideur k, amortissement c), calculé une seule fois : x va de 1
// (départ) à 0 (arrivée), v = sa vitesse par seconde. Les images-clés suivent la courbe du ressort (60 par seconde,
// easing linéaire entre elles), toujours en transform ; coupées par « Effets réduits » (anim()).
function springPts(k, c, x0, v0) {
  const h = 1 / 240, out = [{ t: 0, x: x0, v: v0 }];
  let x = x0, v = v0, t = 0, n = 0, m = Math.abs(x0);
  while (t < 2.5) {
    const a = -k * x - c * v; v += a * h; x += v * h; t += h; m = Math.max(m, Math.abs(x));
    if (++n % 4 === 0) { out.push({ t, x, v }); if (t > 0.12 && Math.abs(x) < 0.002 * m && Math.abs(v) < 0.04 * m) break; }
  }
  if (!x0) out.forEach(p => { p.x /= m; p.v /= m; }); // élan (départ immobile, avec une vitesse) : amplitude ramenée à 1
  const last = out[out.length - 1]; last.x = 0; last.v = 0;
  return out;
}
const SPR = {
  douce: springPts(210, 25, 1, 0), // patch 14 : agrandissements et réductions, sans rebond visible
  glisse: springPts(250, 23, 1, 0), // surlignages, pilules : ~0,5 s, dépasse à peine (~3 %)
  rebond: springPts(320, 16, 0, 1), // petit rebond d'un choix (bouton, tuile) : s'enfonce en ~70 ms puis revient
  fond: springPts(110, 19, 1, 0),   // le fond suit la navigation, plus lentement que le contenu (profondeur)
  elan: springPts(110, 15, 0, 1),   // élan qui part et revient (changement de mois)
};
function springAnim(el, pts, fn) {
  const T = pts[pts.length - 1].t;
  return anim(el, pts.map(p => ({ transform: fn(p.x, p.v), offset: p.t / T })), { duration: Math.round(T * 1000), easing: 'linear' });
}
// Goutte d'eau : s'allonge dans le sens du mouvement selon sa vitesse réelle (px/s) et s'amincit d'autant (la
// traîne s'étire derrière, l'avant reste rond : transform-origin du côté où elle va).
const drop = vpx => 1 + 0.42 * (1 - Math.exp(-Math.abs(vpx) / 1200));
const OVER = -Math.min(...SPR.glisse.map(p => p.x)); // dépassement du ressort (~3 %)
// Surlignage qui glisse de a = [début, fin] à b dans un cadre de longueur L (px, dans le sens du mouvement). Retour sur
// l'APK 152 : la goutte ne sort jamais du cadre (avant : 5 à 7 px dehors pendant ~30 ms, vu comme un clignotement).
// Au départ, la traîne reste accrochée là où elle était, au lieu de s'étirer derrière ; à l'arrivée, le dépassement
// prend au plus la moitié de la place libre. Renvoie (p, v) → [décalage, étirement par rapport à b, largeur].
function goutte(a, b, L) {
  const av = a[0] + a[1] < b[0] + b[1], f0 = av ? a[1] : a[0], f1 = av ? b[1] : b[0], back = av ? a[0] : a[1];
  const w0 = a[1] - a[0], w1 = b[1] - b[0], D = Math.abs(a[0] + a[1] - b[0] - b[1]) / 2 || 1;
  const over = Math.min(1, Math.max(0, av ? L - b[1] : b[0]) / 2 / (OVER * Math.abs(f0 - f1) || 1));
  return (p, v) => {
    const d = (f0 - f1) * (p < 0 ? p * over : p), w = w1 + (w0 - w1) * Math.max(0, p);
    const l = Math.max(1, Math.min(drop(v * D), Math.abs(f1 + d - back) / w));
    return [d, w * l / w1, 1 / Math.sqrt(l)];
  };
}
initMouvement({ enVerre, anim, lot, retient, vite, estVite: () => LOT.vite, auDepart, calque, springPts, springAnim, SPR, motionOK, setView: v => setView(v), versOnglet, segs: v => $$('.seg', v).forEach(segInit), fermer: () => closeSheet() });
hautInit();
queueMicrotask(() => listesInit(() => [S.ready, S.view, S.month, S.year, S.sub].join('|')));
const pressBounce = el => springAnim(el, SPR.rebond, p => 'scale(' + (1 - 0.08 * p).toFixed(4) + ')');
function segSlide(seg, ind, f, b) {
  if (!f.w || (Math.abs(f.x - b.x) < 1 && Math.abs(f.y - b.y) < 1)) return;
  const av = f.x + f.w / 2 < b.x + b.w / 2; // sens du mouvement : l'avant de la goutte reste rond
  ind.style.transformOrigin = (av ? '100%' : '0%') + ' 50%';
  const g = goutte([f.x, f.x + f.w], [b.x, b.x + b.w], seg.clientWidth), dy = f.y - b.y;
  springAnim(ind, SPR.glisse, (p, v) => { const [d, l, q] = g(p, v); return 'translate(' + d.toFixed(2) + 'px,' + (dy * Math.max(0, p)).toFixed(2) + 'px) scale(' + l.toFixed(4) + ',' + q.toFixed(4) + ')'; });
}
// Choix déjà pris, retouché : seul le fond rebondit.
document.addEventListener('click', e => {
  const b = e.target.closest('.seg button'), seg = b && b.closest('.seg'), ind = seg && $(':scope > .seg-ind', seg);
  if (!ind || b.disabled || b !== ind._on) return;
  requestAnimationFrame(() => { if (b === ind._on && segOn(seg) === b && !ind.getAnimations().length) { ind.style.transformOrigin = ''; pressBounce(ind); } });
});

/* ---------- écrans ---------- */
const SCREENS = ['s-boot', 's-login', 's-verify', 's-denied', 's-onboard', 'app'];
function show(id) {
  SCREENS.forEach(s => {
    // Patch 4 : l'écran de chargement ne disparaît pas d'un coup : les vagues dévoilent l'écran suivant.
    if (s === 's-boot' && id !== 's-boot') { bootReveal(); return; }
    $('#' + s).hidden = s !== id;
  });
}
// Animation d'ouverture (patch 4) : courte si tout est prêt (au moins la chute de la goutte, la première vague et,
// depuis le patch 6, l'apparition du logo : ~1,25 s après le lancement), sinon les vagues tournent en boucle tant que
// ça charge. Elle ne bloque jamais les touchers (pointer-events: none). « Effets réduits » ou « réduire les
// animations » : simple fondu.
let bootState = 'on';
function bootReveal() {
  const b = $('#s-boot');
  if (bootState !== 'on' || !b || b.hidden) return;
  bootState = 'leaving';
  const go = () => {
    if (motionOK()) {
      b.classList.add('out');
      setTimeout(() => { b.hidden = true; bootState = 'off'; }, 760);
    } else {
      const a = b.animate ? b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE_IN, fill: 'forwards' }) : null;
      const end = () => { b.hidden = true; bootState = 'off'; };
      if (a) a.finished.then(end, end); else end();
    }
  };
  // Patch 6 : au plus tôt une fois le logo apparu (première vague à ~0,5 s, logo en place à ~1,2 s).
  const wait = 1250 - performance.now();
  if (wait > 0 && motionOK()) setTimeout(go, wait); else go();
}

/* ---------- état ---------- */
const S = {
  user: null, isAdmin: false, ready: false,
  view: 'mois', month: CUR, year: NOW.getFullYear(), sub: null,
  entries: [], entriesYear: null, entriesFrom: null, entriesWant: null, unsubEntries: null,
  recurring: [], periodiques: [], epargne: [], demandes: [],
  // Patch 3 : jours des fixes (`jours/{id du fixe}`), soldes du compte courant (`soldes`), réponses « déjà passée ? » (`pointages`).
  jours: [], soldes: [], pointages: [],
  // Patch 4 : paiements de l'URSSAF (`urssaf/{période}`), rangés à part.
  urssafPay: [],
  // Patch 6 : fixes chaque semaine (`hebdo`) et catégories corrigées à la main (`categories/{libellé nettoyé}`).
  hebdo: [], categories: [], dataVersion: 1,
  // Patch 10 : dettes (`dettes`) et remboursements en plus (`dettes-versements`), rangés à part (calcul : dettes.js).
  dettes: [], dettesVers: [],
  // Patch 12 : budgets par catégorie (`budgets/{cat}`), buts d'épargne (`buts/{id}`) et notes du mois (`notes/{AAAA-MM}`), rangés à part.
  budgets: [], buts: [], notes: [],
  // Patch 13 : à qui est une opération, un fixe ou une dette (`qui/{id}`), rangé à part ; les personnes sont dans le réglage `foyer`.
  qui: [], pcOpen: new Set(),
  // Patch 17 : qui a avancé une dépense commune (`avances/{id}`), « C'est remboursé » (`remboursements`), rappels d'abonnement
  // (`abonnements/{id du fixe}`), rangés à part (calculs : avances.js, abonnements.js).
  avances: [], rembs: [], abos: [],
  settings: null, settingsExists: false, readOnly: false,
  loaded: { entries: false, recurring: false, settings: false, periodiques: false, epargne: false, jours: false, soldes: false, pointages: false, urssafPay: false, hebdo: false, categories: false, dettes: false, dettesVers: false, budgets: false, buts: false, notes: false, qui: false, avances: false, rembs: false, abos: false },
  pend: { entries: false, recurring: false, settings: false, periodiques: false, epargne: false, jours: false, soldes: false, pointages: false, urssafPay: false, hebdo: false, categories: false, dettes: false, dettesVers: false, budgets: false, buts: false, notes: false, qui: false, avances: false, rembs: false, abos: false },
  showFixed: lsGet('pf-showFixed') === '1', grouped: lsGet('pf-groupe') === '1', openGroups: new Set(),
  showEnded: false, colorOpen: null, ucOpen: false, simOpen: false, bubble: null, info: null,
  showFixedRev: lsGet('pf-showFixedRev') === '1',
  unsubs: [], allow: [], justOnboarded: false,
};
{ const h = (location.hash || '').slice(1); if (VIEWS.includes(h)) S.view = h; }

const ready = () => Object.values(S.loaded).every(Boolean);
const isPro = () => !!(S.settings && S.settings.pro);
// Patch 13 (foyer partagé) : compte ouvert, le sien ou celui d'un foyer qui a invité cette personne (`partages`).
const cuid = () => S.compte || S.user.uid, chezMoi = () => !S.compte;
const uref = (...p) => doc(db, 'users', cuid(), ...p);
const ucol = name => collection(db, 'users', cuid(), name);

function normSettings(d) {
  d = d || {};
  const taux = {};
  if (d.taux && typeof d.taux === 'object') for (const k of Object.keys(d.taux)) { const v = Number(d.taux[k]); if (isFinite(v)) taux[k] = v; }
  // Champ facultatif `vl` (patch 8) : taux du versement libératoire par année, { 'AAAA': 1.7 } ; 0 = non ; absent = repris de l'année d'avant, sinon non.
  const vl = {};
  if (d.vl && typeof d.vl === 'object') for (const k of Object.keys(d.vl)) { const v = Number(d.vl[k]); if (isFinite(v) && v >= 0 && v < 10) vl[k] = v; }
  // Champ facultatif `couleurs` (absent dans les données d'avant le patch 1) : null ou absent = couleur par défaut.
  const couleurs = {};
  if (d.couleurs && typeof d.couleurs === 'object') for (const [k] of COLORS) if (isHex(d.couleurs[k])) couleurs[k] = d.couleurs[k].toLowerCase();
  // Champ facultatif `sauvegarde` (patch 1) : copies automatiques sur Google Drive.
  const sv = d.sauvegarde && typeof d.sauvegarde === 'object' ? d.sauvegarde : {};
  const sauvegarde = { drive: sv.drive === true, frequence: BK_FREQ[sv.frequence] ? sv.frequence : 'mensuelle', derniere: Number(sv.derniere) || 0 };
  // Champ facultatif `epargne` (patch 2) : true = suivie, false = refusée, absent = pas encore choisi.
  const epargne = d.epargne === true ? true : d.epargne === false ? false : null;
  // Champ facultatif `accent` (patch 2) : couleur d'accentuation, la même sur tous les appareils.
  const accent = isAccent(d.accent) ? d.accent : 'bleu';
  // Champs facultatifs `objectif` et `objectifs` (patch 4) : ce qu'on veut garder sur son compte à la fin du mois.
  // `objectif` vaut pour tous les mois ; `objectifs` = { 'AAAA-MM': montant } pour un mois réglé à part. null = rien.
  const okAmt = v => typeof v === 'number' && isFinite(v) && v >= 0;
  const objectifs = {};
  if (d.objectifs && typeof d.objectifs === 'object') for (const k of Object.keys(d.objectifs)) if (YM_RE.test(k) && okAmt(d.objectifs[k])) objectifs[k] = r2(d.objectifs[k]);
  const objectif = okAmt(d.objectif) ? r2(d.objectif) : null;
  // Champ facultatif `rappelSolde` (patch 6) : jours du mois où l'appli demande le solde ([] = jamais, absent = le dernier jour).
  const rappelSolde = Array.isArray(d.rappelSolde) ? Array.from(new Set(d.rappelSolde.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 31))).sort((a, b) => a - b) : null;
  // Champ facultatif `foyer` (patch 13) : personnes et partage des dépenses communes (voir foyer.js).
  const foyer = normFoyer(d.foyer, ACCENTS.map(([k]) => k));
  // Champ facultatif `activite` (patch 17) : sert aux plafonds et aux chiffres pour la CAF. null = pas encore choisie.
  const activite = ACTIVITES[d.activite] ? d.activite : null;
  return { foyer, activite, pro: !!d.pro, taux, vl, periodicite: d.periodicite === 'trimestrielle' ? 'trimestrielle' : 'mensuelle', couleurs, sauvegarde, epargne, accent, objectif, objectifs, rappelSolde };
}
// Objectif de fin de mois du mois m (patch 4) : réglé pour ce mois, sinon celui de tous les mois, sinon null.
function objectifOf(m) {
  if (!S.settings) return null;
  const o = S.settings.objectifs[m];
  return o != null ? o : S.settings.objectif;
}
// Épargne affichée et comptée : choisie dans Réglages, ou des données d'épargne existent déjà (choix pas encore fait).
function epOn() {
  if (!S.settings) return false;
  if (S.settings.epargne === true) return true;
  if (S.settings.epargne === false) return false;
  return S.epargne.length > 0 || S.periodiques.some(p => p.type === 'epargne');
}
// Applique les couleurs du compte (les mêmes sur tous les appareils).
function applyColors() {
  const c = (S.settings && S.settings.couleurs) || {}, root = document.documentElement, st = root.style;
  for (const [k] of COLORS) { if (c[k]) st.setProperty('--c-' + k, c[k]); else st.removeProperty('--c-' + k); }
  if (S.settings) {
    setAccent(S.settings.accent);
    lsSet('pf-accent', S.settings.accent); // copie locale : appliquée dès l'ouverture suivante, avant la synchronisation
  }
}
function setAccent(a) {
  const root = document.documentElement;
  const v = isAccent(a) && a !== 'bleu' ? a : null;
  if (root.getAttribute('data-accent') === v) return;
  if (v) root.setAttribute('data-accent', v); else root.removeAttribute('data-accent');
  barres(); // Reflets et Halo prennent la teinte choisie, jusqu'aux barres du téléphone
}
function rateFor(y) {
  if (!isPro()) return 0;
  const t = S.settings.taux || {};
  if (t[y] != null) return t[y];
  const ks = Object.keys(t).map(Number).sort((a, b) => a - b);
  const before = ks.filter(k => k < y);
  if (before.length) return t[before[before.length - 1]];
  if (ks.length) return t[ks[0]];
  return 0;
}
// Patch 8 : versement libératoire de l'année y (repris de la dernière année réglée avant, sinon 0 : jamais d'une année suivante).
function vlFor(y) {
  if (!isPro()) return 0;
  const t = S.settings.vl || {};
  if (t[y] != null) return t[y];
  const before = Object.keys(t).map(Number).filter(k => k < y).sort((a, b) => a - b);
  return before.length ? t[before[before.length - 1]] : 0;
}
// Taux prélevé en tout (URSSAF + versement libératoire), pour tous les calculs ; `rateFor` reste le taux URSSAF saisi.
const rateTot = y => Math.round((rateFor(y) + vlFor(y)) * 1000) / 1000;

/* ---------- calculs ---------- */
// Jour du mois d'un fixe (patch 3, collection `jours`, rangé à part : jamais dans `recurring`). null = pas choisi (le 1er).
function jourOf(id) { const j = trouve(S.jours, id); const n = j && Number(j.jour); return n >= 1 && n <= 31 ? Math.floor(n) : null; }
// Date réelle d'un fixe dans le mois m (29-31 → dernier jour des mois plus courts).
function fixeDate(it, m) { const { y, m: mm } = pYM(m); const j = Math.min(jourOf(it.id) || 1, new Date(y, mm, 0).getDate()); return m + '-' + pad(j); }
// Fixes trimestriels / annuels : comptés en entier le mois où ils tombent, à partir du mois de départ.
const perStep = p => FREQ[p.freq] || 0;
function perDue(p, m) {
  const st = perStep(p);
  if (!st || !p.start || !YM_RE.test(p.start) || p.start > m || (p.end && p.end < m)) return false;
  return mDiff(p.start, m) % st === 0;
}
// Première échéance à partir du mois `from` (null si le fixe est terminé avant).
function perNext(p, from) {
  const st = perStep(p); if (!st || !p.start) return null;
  const m = firstDue(p.start, p.freq, from);
  return p.end && m > p.end ? null : m;
}
// Premier mois ≥ from dans le cycle qui commence à `anchor`.
function firstDue(anchor, freq, from) {
  const st = FREQ[freq] || 1;
  if (anchor >= from) return anchor;
  return addM(anchor, Math.ceil(mDiff(anchor, from) / st) * st);
}
// Opérations chargées : l'année affichée, plus octobre à décembre de l'année d'avant (patch 3) pour l'URSSAF
// du trimestre ou du mois précédent payée en janvier, la comparaison de janvier et le solde du compte.
// Mois dont les opérations ponctuelles sont chargées : l'année affichée, octobre à décembre d'avant, et depuis le
// dernier solde noté avant l'année (patch 5 : sinon la prévision du compte disparaissait l'année suivante).
const entCovered = m => S.entriesYear !== null && m >= (S.entriesFrom || ym(S.entriesYear - 1, 10)) && m <= ym(S.entriesYear, 12);
// Patch 6 : fixe hebdo valide, et ses dates de passage dans le mois m (à partir de son départ, jusqu'à son mois de fin).
const hebOk = h => (h.type === 'depense' || h.type === 'revenu') && Number.isInteger(h.wday) && h.wday >= 1 && h.wday <= 7 && DATE_RE.test(h.start || '') && (h.end == null || YM_RE.test(h.end)) && Number(h.amount) > 0;
const wdayOf = d => ((new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay() + 6) % 7) + 1;
function hebDates(h, m) {
  if (!hebOk(h) || h.start.slice(0, 7) > m || (h.end && h.end < m)) return [];
  const { y, m: mm } = pYM(m), n = new Date(y, mm, 0).getDate(), first = wdayOf(m + '-01'), out = [];
  for (let d = 1 + ((h.wday - first + 7) % 7); d <= n; d += 7) { const v = m + '-' + pad(d); if (v >= h.start) out.push(v); }
  return out;
}
// Premier jour de la semaine wday dans le mois m (ou après la date `from`).
const firstWday = (m, wday, from) => hebDates({ type: 'depense', amount: 1, wday, start: from || m + '-01', end: null }, m)[0] || null;
// Patch 7 (point 7) : résultats de monthItems / monthData gardés le temps d'un affichage (l'écran Année les
// demandait plus de 1 500 fois). Vidés à chaque rendu, à chaque arrivée de données et à la fin de la tâche en cours :
// jamais un résultat d'avant un changement. Les appelants ne modifient pas ces objets (yearData y ajoute seulement
// `fut` / `now`, toujours les mêmes).
const CALC = { items: new Map(), data: new Map(), dettes: null, foyer: null, queued: false };
function calcReset() { CALC.items.clear(); CALC.data.clear(); CALC.dettes = null; CALC.foyer = null; }
const afterTask = window.queueMicrotask ? f => queueMicrotask(f) : f => Promise.resolve().then(f); // vieux WebView (< 71)
function calcKeep() { if (!CALC.queued) { CALC.queued = true; afterTask(() => { CALC.queued = false; calcReset(); }); } }
// Patch 10 : chaque dette valable avec son échéancier ([{ d, e, byM }], e = voir dettes.js ; byM = mensualité par mois).
function dettes() {
  if (CALC.dettes) return CALC.dettes;
  CALC.dettes = S.dettes.filter(detteOk).map(d => { const e = echeancier(d, S.dettesVers); return { d, e, byM: new Map(e.lignes.map(l => [l.m, l])) }; });
  calcKeep();
  return CALC.dettes;
}
/* ----- foyer à plusieurs (patch 13, calcul : foyer.js) ----- */
// Personnes et attributions, relues à chaque changement. all : tout le monde, retirés compris (leurs opérations gardent leur
// nom : le passé ne change pas) ; ms : ceux du foyer aujourd'hui ; pro : auto-entrepreneurs (compte auto-entrepreneur sans
// personne marquée : la première) ; multi : il y a eu au moins deux personnes ; propre : quelqu'un a son propre taux URSSAF.
function foyer() {
  if (CALC.foyer) return CALC.foyer;
  const all = S.settings ? S.settings.foyer.membres : [], ms = all.filter(m => !m.off), par = new Map(all.map(m => [m.id, m]));
  const qui = new Map(S.qui.filter(q => q.membre === COMMUN || par.has(q.membre)).map(q => [q.id, q.membre]));
  const pros = isPro() ? ms.filter(m => m.pro).map(m => m.id) : [];
  const pro = pros.length || !isPro() || !ms.length || all.some(m => m.pro) ? pros : [ms[0].id];
  CALC.foyer = { all, ms, par, qui, pro, multi: all.length > 1, propre: isPro() && all.some(m => Object.keys(m.taux).length) };
  calcKeep();
  return CALC.foyer;
}
const foyerOn = () => foyer().ms.length > 1; // au moins deux personnes : « Qui ? » et la part de chacun ont un sens
// À qui est une opération : la personne notée, sinon commun pour une dépense ou l'épargne et la première personne pour un
// revenu (l'auto-entrepreneur s'il est soumis à l'URSSAF), d'après le foyer du jour où il a été noté. '' = commun.
function quiOf(it) {
  const f = foyer(), v = f.qui.get(it.id);
  if (v) return v === COMMUN ? '' : v;
  return it.type !== 'revenu' || it.op ? '' : parDefaut(f.all, Number(it.createdAt) || 0, it.urssaf);
}
// Taux prélevé sur un revenu : celui de sa personne si elle a le sien (seulement quand elle est notée), sinon celui du compte.
function rateQui(id, y) { const t = foyer().propre && id ? tauxPropre(foyer().par.get(id), y) : null; return t == null ? rateTot(y) : t; }
const rateIt = (it, y) => rateQui(foyer().qui.get(it.id), y);
// Part de chacun pour le mois m (null : une seule personne). Une personne retirée ne compte que les mois où elle a des opérations.
// seul : aussi les mois où une seule personne est présente (cumul de l'écran Année : sinon ils manqueraient au total).
function partsDuMois(m, seul, gens) { // gens : partager entre ces personnes-là (« Entre vous ») ; sinon, celles d'aujourd'hui
  const f = foyer(); if (!f.multi) return null;
  const d = monthData(m), y = pYM(m).y, L = [];
  for (const it of d.items) { const a = Number(it.amount) || 0, rev = it.type === 'revenu'; L.push({ t: rev ? 'rev' : 'dep', a, qui: quiOf(it), u: rev && it.urssaf && isPro() ? a * rateIt(it, y) / 100 : 0 }); }
  for (const e of d.eps.concat(d.autos)) L.push({ t: 'ep', a: (e.op === 'retrait' ? -1 : 1) * (Number(e.amount) || 0), qui: quiOf(e) });
  const ids = gens || f.all.filter(x => !x.off || L.some(l => l.qui === x.id)).map(x => x.id);
  return ids.length > (seul ? 0 : 1) ? partsMois(ids, S.settings.foyer.partage, L, d.urssaf) : null;
}
// Date jusqu'à laquelle on compte ce qui est payé : aujourd'hui pour le mois en cours, sinon la fin du mois m.
const detteRef = m => (m === CUR ? TODAY : m + '-' + pad(dimOf(m)));
function monthItems(m) {
  const c = CALC.items.get(m); if (c) return c;
  const r = monthItems0(m); CALC.items.set(m, r); calcKeep(); return r;
}
function monthItems0(m) {
  const ents = (entCovered(m) ? S.entries : anHas(m) ? AN.ents : []).filter(e => e.month === m).map(e => Object.assign({ kind: 'entry' }, e));
  const recs = S.recurring.filter(r => r.start && r.start <= m && (!r.end || r.end >= m)).map(r => Object.assign({ kind: 'rec' }, r));
  const pers = S.periodiques.filter(p => (p.type === 'depense' || p.type === 'revenu') && perDue(p, m)).map(p => Object.assign({ kind: 'per' }, p));
  // Un fixe hebdo compte autant de fois que son jour tombe dans le mois (4 ou 5) : amount = total du mois, unit = une fois.
  const hebs = [];
  for (const h of S.hebdo) { const ds = hebDates(h, m); if (ds.length) hebs.push(Object.assign({ kind: 'heb' }, h, { unit: r2(h.amount), n: ds.length, dates: ds, amount: r2(Number(h.amount) * ds.length) })); }
  // Patch 10 : la mensualité d'une dette compte comme une charge fixe ; un remboursement en plus, comme une dépense à sa date.
  const dets = [], detv = [];
  for (const { d, e, byM } of dettes()) {
    const l = byM.get(m), o = { id: d.id, type: 'depense', label: d.label, urssaf: false };
    if (l) dets.push(Object.assign({ kind: 'det', freq: 'mois' }, o, { date: l.date, amount: l.amount, createdAt: d.createdAt }));
    for (const v of e.vers) if (v.date.slice(0, 7) === m) detv.push(Object.assign({ kind: 'detv', vid: v.id }, o, { date: v.date, amount: v.amount, createdAt: v.createdAt }));
  }
  return { ents, recs, pers, hebs, dets, detv, items: ents.concat(recs, pers, hebs, dets, detv) };
}
// Chiffre d'affaires soumis à l'URSSAF du mois m.
function baseOf(m) {
  if (!isPro()) return 0;
  return r2(monthItems(m).items.reduce((a, it) => a + (it.type === 'revenu' && it.urssaf ? Number(it.amount) || 0 : 0), 0));
}
/* ----- paiements de l'URSSAF (patch 4) ----- */
// `urssaf/{période}` = { payee, date, montant, createdAt } ; période = 'AAAA-MM' (déclaration mensuelle) ou 'AAAA-T1'…'AAAA-T4'
// (trimestrielle). payee true : payée ce jour-là, ce montant réel (il remplace l'estimation partout) ; false : pas encore.
const quarterOf = m => Math.floor((pYM(m).m - 1) / 3);
const quarterMonths = m => [1, 2, 3].map(k => ym(pYM(m).y, quarterOf(m) * 3 + k));
const isQuarterly = () => !!(S.settings && S.settings.periodicite === 'trimestrielle');
const perId = m => (isQuarterly() ? pYM(m).y + '-T' + (quarterOf(m) + 1) : m);
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function paiementOf(id) {
  const p = S.urssafPay.find(x => x.id === id);
  if (!p) return null;
  if (p.payee === true && DATE_RE.test(p.date || '') && typeof p.montant === 'number' && isFinite(p.montant) && p.montant >= 0) return { id, payee: true, date: p.date, montant: r2(p.montant) };
  if (p.payee === false) return { id, payee: false };
  return null;
}
// Part du montant réellement payé qui revient au mois m (null = pas de paiement noté : on garde l'estimation).
// Trimestriel : réparti sur les 3 mois selon le chiffre d'affaires de chacun (le dernier mois prend l'arrondi).
function urssafReel(m, base) {
  if (!isPro() || !S.settings) return null;
  const p = paiementOf(perId(m));
  if (!p || !p.payee) return null;
  if (!isQuarterly()) return p.montant;
  const ms = quarterMonths(m), bases = ms.map(x => (x === m ? base : baseOf(x))), tot = r2(bases.reduce((a, b) => a + b, 0));
  const shares = tot > 0 ? bases.map(b => r2(p.montant * b / tot)) : [0, 0, p.montant];
  const last = tot > 0 ? bases.map(b => b > 0).lastIndexOf(true) : 2;
  shares[last] = r2(p.montant - shares.reduce((a, s, i) => a + (i === last ? 0 : s), 0));
  return shares[ms.indexOf(m)];
}
function monthData(m) {
  const c = CALC.data.get(m); if (c) return c;
  const r = monthData0(m); CALC.data.set(m, r); calcKeep(); return r;
}
function monthData0(m) {
  const y = pYM(m).y;
  const { ents, recs, pers, hebs, dets, detv, items } = monthItems(m);
  const rate = rateTot(y), vl = vlFor(y);
  const propre = foyer().propre; // patch 13 : quelqu'un du foyer a son propre taux
  let brut = 0, base = 0, dep = 0, estP = 0;
  for (const it of items) {
    const a = Number(it.amount) || 0;
    if (it.type === 'revenu') { brut += a; if (it.urssaf && isPro()) { base += a; if (propre) estP += a * rateIt(it, y); } } else dep += a;
  }
  brut = r2(brut); base = r2(base); dep = r2(dep);
  // Patch 4 : une fois payée, le montant réel remplace l'estimation partout (cascade, reste, écran Année, solde).
  const urssafEst = r2((propre ? estP : base * rate) / 100), reel = urssafReel(m, base);
  const urssaf = reel != null ? reel : urssafEst;
  const net = r2(brut - urssaf);
  // Épargne : dépôts (et versements automatiques) baissent le reste, les retraits le remontent.
  const on = epOn();
  const eps = on ? S.epargne.filter(e => e.month === m && (e.op === 'depot' || e.op === 'retrait')).map(e => Object.assign({ kind: 'ep' }, e)) : [];
  const autos = on ? S.periodiques.filter(p => p.type === 'epargne' && perDue(p, m)).map(p => Object.assign({ kind: 'auto' }, p)) : [];
  let epIn = 0, epOut = 0;
  for (const e of eps) { const a = Number(e.amount) || 0; if (e.op === 'retrait') epOut += a; else epIn += a; }
  for (const p of autos) epIn += Number(p.amount) || 0;
  epIn = r2(epIn); epOut = r2(epOut);
  const ep = r2(epIn - epOut);
  return { m, items, ents, recs, pers, hebs, dets, detv, eps, autos, rate, mixte: propre && Math.abs(estP - base * rate) > 0.5, vl, brut, base, urssaf, urssafEst, urssafReel: reel != null, net, dep, epIn, epOut, ep, reste: r2(net - dep - ep) };
}
// Comptes d'épargne : solde = dernier « J'ai actuellement » + dépôts − retraits notés depuis (versements automatiques compris).
// upTo (AAAA-MM) : solde à la fin de ce mois (par défaut le mois en cours).
function comptes(upTo) {
  const lim = upTo || CUR;
  const map = new Map();
  const get = l => { const k = norm(l); let c = map.get(k); if (!c) { c = { key: k, label: String(l).trim(), ev: [], autos: [] }; map.set(k, c); } return c; };
  for (const e of S.epargne) if (e.label && DATE_RE.test(e.date || '') && OPS.includes(e.op) && e.date.slice(0, 7) <= lim) get(e.label).ev.push({ d: e.date, t: Number(e.createdAt) || 0, op: e.op, a: Number(e.amount) || 0 });
  for (const p of S.periodiques) {
    if (p.type !== 'epargne' || !p.label || !perStep(p) || !YM_RE.test(p.start || '')) continue;
    const c = get(p.label), j = jourOf(p.id) || 1; c.autos.push(p);
    for (let m = p.start, i = 0; m <= lim && i < 1200; m = addM(m, perStep(p)), i++) {
      if (p.end && m > p.end) break;
      // À son vrai jour (check-up 0.2.1) : un solde noté le 5 ne doit pas avaler le versement du 7.
      c.ev.push({ d: m + '-' + pad(j > 28 ? Math.min(j, dimOf(m)) : j), t: -1, op: 'depot', a: Number(p.amount) || 0 });
    }
  }
  const out = [];
  for (const c of map.values()) {
    c.ev.sort((a, b) => a.d.localeCompare(b.d) || a.t - b.t);
    let bal = 0;
    for (const e of c.ev) { if (e.op === 'solde') bal = e.a; else if (e.op === 'retrait') bal -= e.a; else bal += e.a; }
    if (!c.ev.length && upTo) continue; // compte pas encore ouvert à cette date
    // Versements en cours ; ceux qui commencent plus tard seulement s'il n'y en a pas (le suivant remplace celui qui s'arrête).
    const vifs = c.autos.filter(p => !p.end || p.end >= lim), la = vifs.filter(p => p.start <= lim);
    out.push({ key: c.key, label: c.label, solde: r2(bal), autos: la.length ? la : vifs });
  }
  return out.sort((a, b) => b.solde - a.solde || a.label.localeCompare(b.label));
}
// Échéance de la période URSSAF qui contient le mois m (fin du mois suivant, ou du mois qui suit le trimestre).
function perDeadline(m) {
  const { y, m: mm } = pYM(m);
  if (isQuarterly()) return [new Date(y, 3, 30), new Date(y, 6, 31), new Date(y, 9, 31), new Date(y + 1, 0, 31)][quarterOf(m)];
  return new Date(y, mm + 1, 0);
}
// Période URSSAF qui contient le mois m. total = montant réel s'il est noté, sinon l'estimation (est) ;
// pay = paiement noté (ou null) ; id = identifiant du document `urssaf/{id}`.
function urssafPeriod(m) {
  const mm = pYM(m).m, id = perId(m), pay = isPro() ? paiementOf(id) : null, dl = perDeadline(m);
  if (isQuarterly()) {
    const q = quarterOf(m);
    let total = 0, base = 0, est = 0;
    for (const x of quarterMonths(m)) { const d = monthData(x); total += d.urssaf; base += d.base; est += d.urssafEst; }
    return { id, pay, title: 'URSSAF du ' + ['1er', '2e', '3e', '4e'][q] + ' trimestre', short: 'du ' + ['1er', '2e', '3e', '4e'][q] + ' trimestre', sub: MS[q * 3] + ' → ' + MS[q * 3 + 2], total: r2(total), est: r2(est), base: r2(base), dl };
  }
  const d = monthData(m);
  return { id, pay, title: 'URSSAF ' + deMois(mm - 1), short: deMois(mm - 1), sub: '', total: d.urssaf, est: d.urssafEst, base: d.base, dl, rate: d.mixte ? null : d.rate };
}

/* ---------- authentification ---------- */
let loginMode = 'login';
function setLoginMode(m) {
  loginMode = m;
  $('#l-error').textContent = ''; $('#l-info').hidden = true;
  $('#login-title').textContent = m === 'signup' ? 'Créer un compte' : m === 'reset' ? 'Mot de passe oublié' : 'Connexion';
  $('#l-pass-field').hidden = m === 'reset';
  $('#l-pass').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  $('#l-submit').textContent = m === 'signup' ? 'Créer mon compte' : m === 'reset' ? 'Envoyer le lien' : 'Se connecter';
  $('#l-switch').textContent = m === 'login' ? 'Créer un compte' : 'J\'ai déjà un compte';
  $('#l-forgot').hidden = m !== 'login';
}
function authErr(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'Email ou mot de passe incorrect.';
  if (c.includes('email-already-in-use')) return 'Un compte existe déjà avec cet email. Connecte-toi.';
  if (c.includes('weak-password')) return 'Mot de passe trop court : 6 caractères minimum.';
  if (c.includes('invalid-email')) return 'Cet email n\'est pas valide.';
  if (c.includes('too-many-requests')) return 'Trop d\'essais. Patiente quelques minutes.';
  if (c.includes('network')) return 'Pas de connexion internet.';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return '';
  if (c.includes('popup-blocked')) return 'Le navigateur a bloqué la fenêtre Google. Autorise les pop-ups pour ce site.';
  return 'Ça n\'a pas marché (' + (c || 'erreur inconnue') + ').';
}
$('#l-switch').addEventListener('click', () => setLoginMode(loginMode === 'login' ? 'signup' : 'login'));
$('#l-forgot').addEventListener('click', () => setLoginMode('reset'));
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('#l-email').value.trim(), pass = $('#l-pass').value;
  const err = $('#l-error'); err.textContent = '';
  if (!email) { err.textContent = 'Indique ton email.'; return; }
  const btn = $('#l-submit'); btn.disabled = true;
  try {
    if (loginMode === 'reset') {
      await sendPasswordResetEmail(auth, email);
      setLoginMode('login');
      const i = $('#l-info'); i.hidden = false; i.textContent = 'Si un compte existe, un lien de réinitialisation vient d\'être envoyé à ' + email + '.';
    } else if (loginMode === 'signup') {
      if (pass.length < 6) { err.textContent = 'Mot de passe trop court : 6 caractères minimum.'; return; }
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      try { await sendEmailVerification(cred.user); } catch (x) { /* renvoi possible ensuite */ }
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
    }
  } catch (x) { err.textContent = authErr(x); }
  finally { btn.disabled = false; }
});
// Connexion Google.
// Android : module natif (sélecteur de compte du système ; l'ancien sélecteur classique a été retiré par Google,
// patch 10), puis le jeton est transmis au SDK web Firebase. Chaque étape est affichée à l'écran.
let gAttempt = 0;
async function nativeGoogle() {
  const st = $('#g-status'), alt = $('#g-alt'), err = $('#l-error');
  const id = ++gAttempt;
  err.textContent = '';
  st.hidden = false; st.className = 'notice';
  st.textContent = 'Ouverture de Google…';
  alt.hidden = true;
  const timer = setTimeout(() => {
    if (id !== gAttempt) return;
    st.textContent = 'Google ne répond pas.';
    alt.hidden = false;
  }, 12000);
  try {
    const r = await FirebaseAuthentication.signInWithGoogle();
    clearTimeout(timer);
    const idToken = r && r.credential && r.credential.idToken;
    if (!idToken) throw new Error('Google n\'a pas renvoyé de jeton.');
    st.textContent = 'Compte Google reçu, connexion à Pofly…';
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    st.hidden = true; alt.hidden = true;
  } catch (x) {
    clearTimeout(timer);
    if (id !== gAttempt) return;
    const code = x && x.code ? String(x.code) : '';
    const msg = code.startsWith('auth/') ? authErr(x) : ((x && x.message) || code || 'erreur inconnue');
    st.className = 'notice err';
    st.textContent = 'La connexion Google n\'a pas abouti : ' + msg;
    alt.hidden = false;
  }
}
$('#google-btn').addEventListener('click', async () => {
  $('#l-error').textContent = '';
  if (isNative) { nativeGoogle(); return; }
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (x) {
    const code = x && x.code ? String(x.code) : '';
    if (/popup-closed|cancelled-popup/.test(code)) return;
    $('#l-error').textContent = authErr(x);
  }
});
$('#g-alt').addEventListener('click', () => nativeGoogle());
$('#login-version').textContent = 'Pofly ' + APP_VERSION;
// Toute erreur imprévue s'affiche sur l'écran de connexion au lieu de rester invisible.
function showDiag(m) { if (!$('#s-login').hidden) { const e = $('#l-error'); e.textContent = 'Erreur : ' + m; } }
window.addEventListener('error', e => showDiag(e.message || 'inconnue'));
window.addEventListener('unhandledrejection', e => showDiag((e.reason && (e.reason.message || e.reason.code)) || String(e.reason)));
$('#v-resend').addEventListener('click', async () => {
  try { await sendEmailVerification(auth.currentUser); $('#v-error').textContent = 'Email renvoyé.'; }
  catch (x) { $('#v-error').textContent = authErr(x); }
});
$('#v-done').addEventListener('click', async () => {
  const u = auth.currentUser; if (!u) return;
  try { await reload(u); } catch (x) { /* hors ligne */ }
  if (u.emailVerified) { await u.getIdToken(true); routeUser(u); }
  else $('#v-error').textContent = 'L\'email n\'est pas encore vérifié. Ouvre le lien reçu, puis réessaie.';
});
$('#d-retry').addEventListener('click', () => { if (auth.currentUser) routeUser(auth.currentUser); });

async function logout() {
  RP.vide(); // patch 17 : plus de rappel au nom de ce compte
  stopData(); stopReq();
  if (isNative) { try { await FirebaseAuthentication.signOut(); } catch (e) { /* pas de session Google native */ } }
  try { await signOut(auth); } catch (e) { /* déjà déconnecté */ }
}

// Patch 15 : message au-dessus de la connexion (compte supprimé, ou suppression à finir).
// part : suppression en cours, l'écran de connexion n'arrive qu'à la fin, après le rechargement (compteFini).
const LOGIN = { msg: '', part: false };
function loginMsg() {
  let fini = null; try { fini = sessionStorage.getItem('pf-supprime'); sessionStorage.removeItem('pf-supprime'); } catch (e) { /* rien à dire */ }
  const el = $('#l-fin'), m = LOGIN.msg || (fini ? 'Ton compte et tes données sont supprimés.' : ''); LOGIN.msg = '';
  el.textContent = m; el.hidden = !m;
  return m;
}
// Patch 15 : accueil animé, chaque fois que l'écran de connexion arrive sans compte ouvert (ouverture, déconnexion), avec
// d'autres montants (pf-accueil = numéro de la dernière scène jouée). L'écran affiché avant reste dessus pendant que
// src/accueil.js arrive ; en cas d'échec, connexion directe.
function accueil() {
  if (!motionOK()) return false;
  $('#app').hidden = true; // déconnexion : les montants partent tout de suite, même si le fichier tarde (version web)
  let pret = false;
  const direct = () => { if (pret) return; pret = true; if (!S.user) show('s-login'); }, tard = setTimeout(direct, 1500);
  import('./accueil.js').then(m => {
    clearTimeout(tard); if (pret || S.user) return; pret = true;
    const t = m.tirage(parseInt(lsGet('pf-accueil'), 10)); lsSet('pf-accueil', String(t.i));
    // L'appli s'efface et la page remonte d'abord (retour sur la « test 1 ») : à la déconnexion, la place du logo était
    // mesurée avec l'appli encore au-dessus et la page défilée, et il partait du bas de l'écran. Tout dans la même image.
    show('s-login'); window.scrollTo({ top: 0, behavior: 'instant' });
    m.jouer({ $, $$, EASE, SPRING, EASE_IN, apres: Math.max(0, 1250 - performance.now()) + 380, t });
  }, direct);
  return true;
}
onAuthStateChanged(auth, user => {
  lockCompte(user);
  if (!user) { stopData(); stopReq(); stopPartages(); commuStop(); S.user = null; if (LOGIN.part) return; setLoginMode('login'); const m = loginMsg(); if (m || !accueil()) show('s-login'); return; }
  routeUser(user);
});

async function routeUser(user) {
  S.user = user;
  stopReq();
  if (lsGet('pf-suppr-' + user.uid)) { compteReprise(user); return; } // patch 15 : suppression coupée en route
  const pwd = user.providerData.some(p => p.providerId === 'password');
  if (pwd && !user.emailVerified) { $('#v-email').textContent = user.email; $('#v-error').textContent = ''; show('s-verify'); return; }
  const email = (user.email || '').toLowerCase();
  const flag = 'pf-allowed-' + user.uid;
  let allowed = false;
  $('#d-error').textContent = '';
  try {
    const snap = await getDoc(doc(db, 'allowlist', email));
    allowed = snap.exists();
  } catch (e) {
    if (e && e.code === 'unavailable' && lsGet(flag) === '1') allowed = true;
    else if (e && e.code === 'unavailable') $('#d-error').textContent = 'Pas de connexion internet. Réessaie une fois connecté.';
  }
  if (S.user !== user) return; // changement de compte pendant la vérification
  if (!allowed) { enterDenied(user, email); return; }
  lsSet(flag, '1');
  // Propriétaire (`admins`, posé à la main dans la console) ou administrateur ajouté par lui (`administrateurs`, patch 13).
  const existe = async (p, key) => { let v; try { v = (await getDoc(doc(db, ...p))).exists(); } catch (e) { return e && e.code === 'permission-denied' ? false : lsGet(key) === '1'; } lsSet(key, v ? '1' : '0'); return v; };
  const [own, adm] = await Promise.all([existe(['admins', user.uid], 'pf-admin-' + user.uid), existe(['administrateurs', email], 'pf-admin2-' + user.uid)]);
  if (S.user !== user) return;
  S.isOwner = own; S.isAdmin = own || adm;
  stopPartages(); commuStop();
  const c = lsGet('pf-compte-' + user.uid); S.compte = c && c !== user.uid && ID_RE.test(c) ? c : null; // foyer partagé ouvert sur cet appareil
  startData();
  startPartages(user, email);
  suiviPing(user);
}

/* ---------- demande d'accès (compte pas encore autorisé) ---------- */
// La personne est connectée (son adresse est donc prouvée) : elle enregistre une demande dans
// `demandes/{son email}` ; l'administrateur la voit dans l'appli et l'accepte (ajout à `allowlist`) ou la refuse.
// Dès que l'accès est accordé, l'appli s'ouvre toute seule.
const REQ = { unsubs: [], sent: null, busy: false };
function stopReq() { REQ.unsubs.forEach(u => { try { u(); } catch (e) { /* ignoré */ } }); REQ.unsubs = []; REQ.sent = null; REQ.busy = false; }
const tsMs = v => (v && typeof v.toMillis === 'function' ? v.toMillis() : Number(v) || 0);
const dateFr = ms => { const d = new Date(ms); return isNaN(d) || !ms ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
function enterDenied(user, email) {
  $('#d-email').textContent = user.email || ''; // patch 4 : plus d'instructions de la console Firebase sur cet écran
  REQ.sent = null; renderReq('');
  show('s-denied');
  getDoc(doc(db, 'demandes', email)).then(s => { if (S.user === user && s.exists()) { REQ.sent = s.data(); renderReq(''); } }, () => {});
  try {
    REQ.unsubs.push(onSnapshot(doc(db, 'allowlist', email), snap => {
      if (snap.exists() && S.user === user && !$('#s-denied').hidden) { stopReq(); routeUser(user); }
    }, () => {}));
  } catch (e) { /* « Réessayer » reste possible */ }
}
function renderReq(msg, kind) {
  const sent = !!REQ.sent, btn = $('#req-send');
  const when = sent ? dateFr(tsMs(REQ.sent.at)) : '';
  $('#req-intro').textContent = sent
    ? 'Ta demande est envoyée' + (when ? ' (le ' + when + ')' : '') + '. Dès qu\'elle sera acceptée, Pofly s\'ouvrira tout seul ici.'
    : 'Demande l\'accès : la personne qui gère Pofly recevra ta demande dans l\'appli et pourra l\'accepter.';
  $('#req-msg-field').hidden = sent;
  btn.textContent = sent ? 'Renvoyer la demande' : 'Demander l\'accès';
  btn.className = 'btn block ' + (sent ? 'ghost' : 'primary');
  btn.disabled = REQ.busy;
  const st = $('#req-status');
  st.textContent = msg || ''; st.hidden = !msg; st.className = 'notice' + (kind ? ' ' + kind : '');
}
$('#req-send').addEventListener('click', async () => {
  const u = auth.currentUser; if (!u || REQ.busy) return;
  const email = (u.email || '').toLowerCase();
  const message = $('#req-msg').value.trim().replace(/\s+/g, ' ').slice(0, 200);
  const data = { uid: u.uid, message: REQ.sent && !message ? String(REQ.sent.message || '').slice(0, 200) : message, nom: String(u.displayName || '').slice(0, 100), at: serverTimestamp() };
  REQ.busy = true; renderReq('Envoi de la demande…');
  let timer;
  try {
    await Promise.race([setDoc(doc(db, 'demandes', email), data), new Promise((res, rej) => { timer = setTimeout(() => rej({ code: 'timeout' }), 12000); })]);
    REQ.sent = { message: data.message, at: Date.now() };
    REQ.busy = false; renderReq('Demande envoyée.', 'ok');
  } catch (e) {
    REQ.busy = false;
    const c = (e && e.code) || '';
    renderReq(c === 'timeout' ? 'Pas de connexion internet : la demande partira dès que tu seras connecté.'
      : c === 'permission-denied' ? 'La demande n\'a pas pu être envoyée. Demande directement à la personne qui t\'a donné Pofly de t\'ajouter.'
        : 'La demande n\'a pas pu être envoyée (' + (c || 'erreur') + '). Réessaie dans un moment.', 'err');
  } finally { clearTimeout(timer); }
});

/* ---------- données ---------- */
function stopData() {
  S.unsubs.forEach(u => { try { u(); } catch (e) { /* ignoré */ } });
  S.unsubs = [];
  if (S.unsubEntries) { try { S.unsubEntries(); } catch (e) { /* ignoré */ } }
  toastUndoFn = null; // « Annuler » ne doit jamais écrire dans un autre compte
  S.unsubEntries = null; S.entriesYear = null; S.entriesFrom = null; S.entriesWant = null; S.entries = []; S.recurring = []; S.periodiques = []; S.epargne = []; S.demandes = []; S.jours = []; S.soldes = []; S.pointages = []; S.urssafPay = []; S.hebdo = []; S.categories = []; S.dettes = []; S.dettesVers = []; S.budgets = []; S.buts = []; S.notes = []; S.qui = []; S.avances = []; S.rembs = []; S.abos = []; S.pcOpen.clear(); S.dataVersion = 1; anStop();
  DRAFT = null; draftUi(); tutoEnd(true);
  S.settings = null; S.allow = []; S.recues = []; S.pbs = []; S.sub = null; S.justOnboarded = false; S.bubble = null;
  S.readOnly = false; S.settingsServer = false; S.settingsSig = null; $('#outdated').hidden = true; applyColors();
  // Le message « Supprimé · Annuler » d'un compte ne reste pas affiché après la déconnexion (patch 4).
  clearTimeout(toastT); $('#toast').hidden = true;
  resetBackupState();
  S.loaded = { entries: false, recurring: false, settings: false, periodiques: false, epargne: false, jours: false, soldes: false, pointages: false, urssafPay: false, hebdo: false, categories: false, dettes: false, dettesVers: false, budgets: false, buts: false, notes: false, qui: false, avances: false, rembs: false, abos: false };
  S.ready = false;
}
function startData() {
  stopData();
  const opts = { includeMetadataChanges: true };
  S.unsubs.push(onSnapshot(uref('meta', 'settings'), opts, snap => {
    S.pend.settings = snap.metadata.hasPendingWrites;
    if (!snap.exists() && snap.metadata.fromCache) return; // attendre la réponse du serveur
    // Patch 13 : foyer partagé remis à zéro par son propriétaire : jamais de premier démarrage dans le compte d'un autre.
    if (!snap.exists() && !chezMoi()) { finPartage(); return; }
    // Patch 7 (point 8) : mêmes réglages qu'à l'instantané d'avant (seulement envoyés ou confirmés) : pas de rendu.
    const sig = snap.exists() ? JSON.stringify(snap.data()) : '';
    if (S.ready && S.settings && sig === S.settingsSig) {
      updateSync();
      if (!snap.metadata.fromCache) { S.settingsServer = true; maybeAutoBackup(); }
      return;
    }
    S.settingsSig = sig; calcReset();
    S.settingsExists = snap.exists();
    S.settings = normSettings(snap.exists() ? snap.data() : null);
    // Données écrites par une version plus récente : lecture seule, pour ne rien abîmer.
    S.dataVersion = (snap.exists() && Number(snap.data().dataVersion)) || 1;
    S.readOnly = S.dataVersion > DATA_VERSION;
    $('#outdated').hidden = !S.readOnly;
    applyColors();
    S.loaded.settings = true;
    if (S.user) ensureYearSub(); // la déclaration (mensuelle / trimestrielle) change le premier mois à charger
    document.body.classList.toggle('pro', isPro());
    if (!S.settingsExists) { openOnboarding(false); return; }
    enterApp();
    // Copie Drive automatique : seulement sur des réglages confirmés par le serveur (date de la dernière copie à jour).
    if (!snap.metadata.fromCache) { S.settingsServer = true; maybeAutoBackup(); }
  }, dbError));
  const sub = (name, key) => S.unsubs.push(onSnapshot(ucol(name), opts, snap => {
    S.pend[key] = snap.metadata.hasPendingWrites;
    if (metaOnly(snap, S.loaded[key])) { updateSync(); return; } // patch 7 : seulement envoyé / confirmé
    S[key] = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
    S.loaded[key] = true; calcReset();
    if (key === 'soldes' || key === 'avances' || key === 'rembs') ensureYearSub(); // patch 5 : la fenêtre des opérations chargées part du dernier solde ; patch 17 : et de la plus ancienne avance pas réglée
    renderSoon();
  }, dbError));
  sub('recurring', 'recurring');
  // Patch 2 : nouvelles collections (déjà couvertes par les règles users/{uid}/…), ignorées par les anciennes versions.
  sub('periodiques', 'periodiques');
  sub('epargne', 'epargne');
  // Patch 3 : nouvelles collections (couvertes par la règle users/{uid}/…), ignorées par les anciennes versions.
  sub('jours', 'jours');
  sub('soldes', 'soldes');
  sub('pointages', 'pointages');
  // Patch 4 : paiements de l'URSSAF (couverte par la règle users/{uid}/…), ignorée par les anciennes versions.
  sub('urssaf', 'urssafPay');
  // Patch 6 : fixes chaque semaine et catégories corrigées (couvertes par la règle users/{uid}/…).
  sub('hebdo', 'hebdo');
  sub('categories', 'categories');
  // Patch 10 : dettes et remboursements en plus (couverts par la règle users/{uid}/…), ignorés par les versions d'avant.
  sub('dettes', 'dettes');
  sub('dettes-versements', 'dettesVers');
  // Patch 12 : budgets, buts d'épargne et notes (couverts par la règle users/{uid}/…), ignorés par les versions d'avant.
  sub('budgets', 'budgets');
  sub('buts', 'buts');
  sub('notes', 'notes');
  // Patch 13 : à qui est chaque opération (couvert par la règle users/{uid}/…), ignoré par les versions d'avant.
  sub('qui', 'qui');
  // Patch 17 : dépenses avancées, remboursements entre vous et rappels d'abonnement (couverts par la règle users/{uid}/…), ignorés par les versions d'avant.
  sub('avances', 'avances');
  sub('remboursements', 'rembs');
  sub('abonnements', 'abos');
  if (S.isAdmin) {
    S.unsubs.push(onSnapshot(collection(db, 'allowlist'), snap => {
      S.allow = snap.docs.map(d => d.id).sort(); renderAllow();
    }, () => {}));
    // Demandes d'accès (règles Firestore du patch 2 ; sans elles, la liste reste simplement vide).
    S.unsubs.push(onSnapshot(collection(db, 'demandes'), snap => {
      S.demandes = snap.docs.map(d => Object.assign({ email: d.id }, d.data())).sort((a, b) => tsMs(a.at) - tsMs(b.at));
      renderSoon();
    }, () => {}));
    // Patch 13 : idées reçues (pastille d'Administration).
    S.unsubs.push(onSnapshot(collection(db, 'problemes'), snap => { S.pbs = snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })); renderSoon(); pbMenage(); }, () => {})); // patch 15
    S.unsubs.push(onSnapshot(collection(db, 'suggestions'), snap => { S.recues = snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })); renderSoon(); }, () => {}));
  }
  ensureYearSub();
}
/* ----- « Dépense » et « Revenu » depuis l'icône (patch 17) ----- */
// Appui long sur l'icône : Android (res/xml/shortcuts.xml → « pofly:depense »), appli web installée (manifeste → « ?ajout=depense »). Seulement ces deux
// mots, rien d'autre n'est lu. La fenêtre du + s'ouvre une fois l'appli prête, toujours après le verrou.
const AJ = { t: null, n: 0 };
function ajoutDepuis(u) { const m = /^(?:pofly:|\?ajout=)(depense|revenu)$/.exec(u || ''); if (m) { AJ.t = m[1]; AJ.n = 0; ajoutPret(); } }
function ajoutPret() {
  if (!AJ.t || !S.ready) return;
  if (isLocked() || document.hidden || $('#app').hidden || !$('#s-onboard').hidden) { if (++AJ.n < 900) setTimeout(ajoutPret, 400); else AJ.t = null; return; }
  const type = AJ.t; if (layerOpen(bg) && F.mode === 'new' && F.type === type) { AJ.t = null; return; } // déjà ouverte : on continue
  // Autre chose est ouvert : on le ferme d'abord ; ce qui était tapé attend en brouillon.
  if (layerOpen(bg) || layerOpen(pbg) || popOpen()) { if (popOpen()) closePop(true); if (layerOpen(pbg)) closePanel(); if (layerOpen(bg)) closeSheet(true); setTimeout(ajoutPret, 500); return; }
  AJ.t = null; if (S.view !== 'mois') setView('mois'); openSheet({ mode: 'new', type });
}
if (isNative) {
  CapApp.addListener('appUrlOpen', e => ajoutDepuis(e && e.url));
  // Une seule fois par ouverture : l'adresse de départ reste la même quand la page se recharge (nouveau jour).
  CapApp.getLaunchUrl().then(r => { if (r && r.url && !sessionStorage.getItem('pf-ajout')) { sessionStorage.setItem('pf-ajout', '1'); ajoutDepuis(r.url); } }).catch(() => {});
} else if (location.search) { ajoutDepuis(location.search); history.replaceState(null, '', location.pathname + location.hash); }
function enterApp() {
  if (!S.ready) {
    S.ready = true;
    setTimeout(ajoutPret, 350); // avant les Nouveautés et « Ton solde ? », qui attendent leur tour
    countEpOffer();
    if ($('#s-onboard').hidden || !OB.redo) show('app');
    maybeAutoUpdate();
    requestAnimationFrame(() => positionIndicator(false));
    // Patch 4 : pendant que les vagues dévoilent l'écran, ses blocs arrivent en cascade.
    setTimeout(() => { if (!$('#app').hidden) viewIn(S.view); }, Math.max(0, 760 - performance.now()));
    liveBgSchedule(6000); // fond vivant : première dérive quelques secondes après l'ouverture
    setTimeout(maybeNews, 700);
    // Patch 6 : rappel du solde (après les Nouveautés), visite proposée à un nouveau compte.
    setTimeout(maybeSoldeAsk, 1500);
    if (S.justOnboarded) setTimeout(tutoOffer, 1300);
  }
  render();
}
// Offre d'épargne (patch 4) : clé locale `pf-offre-ep` = 'AAAA-MM-JJ|n' (première fois vue, nombre d'ouvertures de l'appli).
const EP_OFFER_MAX = 8;
function epOffer() {
  const [d, n] = String(lsGet('pf-offre-ep') || '').split('|');
  const first = DATE_RE.test(d || '') ? d : TODAY, count = Number(n) || 0;
  return { show: count <= EP_OFFER_MAX, fresh: first >= addD(TODAY, -30) };
}
function countEpOffer() {
  if (!S.settings || S.settings.epargne !== null || epOn() || S.readOnly) return;
  const [d, n] = String(lsGet('pf-offre-ep') || '').split('|');
  lsSet('pf-offre-ep', (DATE_RE.test(d || '') ? d : TODAY) + '|' + ((Number(n) || 0) + 1));
}
function neededYear() { return S.view === 'mois' ? pYM(S.month).y : S.year; }
// Premier mois à charger pour l'année y : octobre d'avant, ou plus tôt quand le dernier solde noté avant l'année est
// plus ancien (la prévision du compte part de lui : ses opérations et l'URSSAF payée après lui doivent être là).
// Au plus 4 ans en arrière : au-delà, la prévision n'est pas affichée (on ne devine pas).
function entriesFromFor(y) {
  let from = ym(y - 1, 10);
  const L = lastSolde(ym(y - 1, 12) + '-31');
  const cap = ym(y - 4, 1), plusTot = f => { if (f < from) from = f > cap ? f : cap; };
  if (L) plusTot(soldeFrom(L.date.slice(0, 7)));
  // Patch 17 : cette année, « Entre vous » a besoin de tout ce qui a été avancé depuis le dernier remboursement.
  if (y === NOW.getFullYear() && S.avances.length) { const m = depuisMois(S.avances, dernierRemb(S.rembs)); if (m) plusTot(m); }
  return from;
}
function ensureYearSub() {
  if (!S.user) return;
  const y = neededYear(), from = entriesFromFor(y);
  if (S.entriesYear === y && S.entriesWant === from && S.unsubEntries) return;
  if (S.unsubEntries) { try { S.unsubEntries(); } catch (e) { /* ignoré */ } }
  // Même année, fenêtre élargie (solde chargé ou ajouté) : les opérations déjà là restent affichées jusqu'à la réponse.
  if (S.entriesYear !== y) { S.entriesYear = y; S.entries = []; S.loaded.entries = false; S.entriesFrom = from; }
  S.entriesWant = from;
  const q = query(ucol('entries'), where('month', '>=', from), where('month', '<=', y + '-12'));
  S.unsubEntries = onSnapshot(q, { includeMetadataChanges: true }, snap => {
    if (S.entriesYear !== y || S.entriesWant !== from) return;
    S.pend.entries = snap.metadata.hasPendingWrites;
    if (S.entriesFrom === from && metaOnly(snap, S.loaded.entries)) { updateSync(); return; } // patch 7
    S.entriesFrom = from;
    S.entries = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
    S.loaded.entries = true; calcReset(); renderSoon();
  }, dbError);
}
function dbError(e) {
  if (e && e.code === 'permission-denied' && !chezMoi()) { finPartage(); return; } // patch 13 : accès au foyer retiré
  if (e && e.code === 'permission-denied') { toast('Accès refusé par le serveur. Reconnecte-toi.', true); }
  else toast('Problème de synchronisation : ' + ((e && e.code) || 'inconnu'), true);
}
function errText(e) {
  const c = (e && e.code) || '';
  if (c === 'permission-denied') return 'Enregistrement refusé : accès non autorisé.';
  if (c === 'resource-exhausted') return 'Limite du serveur atteinte. Réessaie plus tard.';
  return 'Pas enregistré (' + (c || 'erreur') + ').';
}
// Lecture seule (données d'une version plus récente) : toute modification est refusée.
function blocked() {
  if (!S.readOnly) return false;
  toast('Mets Pofly à jour pour pouvoir modifier tes données.', true);
  return true;
}
// Écriture « optimiste » : enregistrée tout de suite sur l'appareil, envoyée dès que le réseau est là.
function write(p, okMsg) {
  Promise.resolve(p).catch(e => toast(errText(e), true));
  if (okMsg) toast(okMsg);
  updateSync();
}
const plain = o => { const c = Object.assign({}, o); delete c.id; delete c.kind; return c; };

/* ---------- premier démarrage guidé ---------- */
// 6 étapes (patch 3 : « Ton compte en banque » ajoutée ; patch 5 : « L'apparence » retirée), toutes facultatives (« Passer »). Écrit exactement les mêmes documents qu'un ajout manuel.
// Nouveau compte (meta/settings absent) : tout est écrit à la fin. « Refaire la configuration » (Réglages) :
// rien n'est supprimé, on ajoute seulement ce qui est saisi, et les réglages sont fusionnés.
// Patch 5 (point 27) : plus d'étape « L'apparence » (6 étapes) ; tout reste dans Réglages → Apparence.
const OB_STEPS = ['profil', 'revenus', 'charges', 'compte', 'epargne', 'sauvegarde'];
const OB_QUICK = {
  rev: ['Salaire', 'Aides (CAF…)', 'Pension', 'Loyer perçu'],
  dep: ['Loyer', 'Électricité', 'Internet', 'Téléphone', 'Assurance', 'Crédit', 'Abonnements'],
  ep: ['Livret A', 'LDDS', 'PEL', 'Assurance vie'],
};
const OB = { step: 0, redo: false, pro: false, rate: '', period: 'mensuelle', rev: [], dep: [], ep: null, comptes: [], solde: '', soldeNeg: false, drive: false, driveMsg: '', busy: false, accent: 'bleu' };
function openOnboarding(redo) {
  if (!redo && !$('#s-onboard').hidden && !OB.redo) return; // déjà ouvert : ne pas recommencer
  Object.assign(OB, { step: 0, redo, rev: [], dep: [], comptes: [], solde: '', soldeNeg: false, drive: false, driveMsg: '', busy: false,
    pro: redo ? isPro() : false, rate: redo && isPro() ? NUM.format(rateFor(NOW.getFullYear())) : '',
    period: redo ? S.settings.periodicite : 'mensuelle', ep: redo ? (S.settings.epargne === null ? null : epOn()) : null,
    accent: redo ? S.settings.accent : 'bleu' });
  $('#o-error').textContent = '';
  show('s-onboard');
  obRender(0);
  window.scrollTo(0, 0);
}
function obRowHtml(kind, r, i) {
  const ep = kind === 'ep';
  // Patch 3 : plus de listes natives, une pilule de choix et le calendrier maison.
  const pick = (f, txt, lbl) => '<button type="button" class="input pick" data-ob="' + f + '" aria-haspopup="dialog" aria-expanded="false" aria-label="' + lbl + ' : ' + esc(txt) + '"><span>' + esc(txt) + '</span>' + ico(f === 'start' ? 'mois' : 'down') + '</button>';
  const freq = () => pick('freq', FREQ_WORD[r.freq] || FREQ_WORD.mois, 'Fréquence');
  const sm = YM_RE.test(r.start || '') ? r.start : CUR, { y: sy, m: smm } = pYM(sm);
  const startTxt = r.jour ? (Math.min(r.jour, new Date(sy, smm, 0).getDate()) === 1 ? '1er' : Math.min(r.jour, new Date(sy, smm, 0).getDate())) + ' ' + MS[smm - 1] + ' ' + sy : cap(mLabel(sm));
  return '<div class="ob-row" data-kind="' + kind + '" data-i="' + i + '">' +
    '<input class="input" data-f="label" value="' + esc(r.label) + '" maxlength="80" placeholder="' + (ep ? 'Nom du compte' : 'À quoi ça correspond') + '" aria-label="' + (ep ? 'Nom du compte' : 'Libellé') + '">' +
    '<input class="input amt" data-f="amount" value="' + esc(r.amount) + '" inputmode="decimal" placeholder="' + (ep ? 'Solde' : '0') + ' €" aria-label="' + (ep ? 'Solde actuel' : 'Montant') + '" autocomplete="off">' +
    '<button type="button" class="icon-btn" data-ob="del" aria-label="Retirer">' + ico('close') + '</button>' +
    (ep
      ? '<div class="more"><label>Versement automatique (facultatif)<input class="input amt" data-f="auto" value="' + esc(r.auto) + '" inputmode="decimal" placeholder="0 €" autocomplete="off"></label><label>Fréquence' + freq() + '</label></div>'
      : '<div class="more"><label>Fréquence' + freq() + '</label><label>À partir de' + pick('start', startTxt, 'À partir de') + '</label></div>' +
        (kind === 'rev' && OB.pro ? '<label class="check ob-urssaf"><span>Soumis à l\'URSSAF<small>Ton chiffre d\'affaires. Pas la CAF, une pension ou un salaire.</small></span><input type="checkbox" data-f="urssaf"' + (r.urssaf ? ' checked' : '') + '></label>' : '')) +
    '</div>';
}
function existingFixes(type) {
  const xs = S.recurring.filter(r => (type === 'revenu' ? r.type === 'revenu' : r.type !== 'revenu') && (!r.end || r.end >= CUR)).map(r => Object.assign({ freq: 'mois' }, r))
    .concat(S.periodiques.filter(p => p.type === type && perStep(p) && (!p.end || p.end >= CUR)));
  return xs.length ? '<p class="ob-done">Déjà notés : ' + xs.map(x => elib(x.label) + ' (' + esc(eur(x.amount)) + FREQ_UNIT[x.freq] + ')').join(', ') + '.</p>' : '';
}
function obRender(dir) { clair(() => obRender0(dir)); } // ce qu'on tape reste lisible
function obRender0(dir) {
  const id = OB_STEPS[OB.step], box = $('#ob-step');
  const n = OB.step + 1, N = OB_STEPS.length;
  $('#ob-count').textContent = 'Étape ' + n + ' sur ' + N;
  $('#ob-bar').style.transform = 'scaleX(' + (n / N).toFixed(3) + ')';
  let h = '';
  if (id === 'profil') {
    h = '<h2>' + (OB.redo ? 'Ta configuration' : 'Bienvenue sur Pofly') + '</h2><p>Quelques questions pour préparer l\'appli. Chaque étape est facultative, et tout reste modifiable ensuite.</p>' +
      '<p class="h3">Ton profil</p><div class="choice" id="o-profile">' +
      '<button type="button" data-ob="pro" data-pro="0" aria-pressed="' + !OB.pro + '"><b>Particulier</b><span>Salaire, aides, dépenses du foyer.</span></button>' +
      '<button type="button" data-ob="pro" data-pro="1" aria-pressed="' + OB.pro + '"><b>Auto-entrepreneur</b><span>Calcul automatique de la part URSSAF sur ton chiffre d\'affaires.</span></button></div>' +
      '<div class="stack" id="o-pro"' + (OB.pro ? '' : ' hidden') + '>' +
      '<label class="field"><span>Taux URSSAF (%)</span><input class="input num" id="o-rate" inputmode="decimal" placeholder="Ex. 21,98" autocomplete="off" value="' + esc(OB.rate) + '"></label>' +
      // Patch 5 : la même phrase que dans Réglages → Auto-entrepreneur (taux 2026 : 21,2 % + 0,3 % + 0,48 %, + 1,7 %).
      '<p class="hint">' + RATE_HELP + '</p>' +
      '<div class="seg" id="o-period"><button type="button" data-ob="period" data-p="mensuelle" aria-pressed="' + (OB.period === 'mensuelle') + '">Déclaration mensuelle</button><button type="button" data-ob="period" data-p="trimestrielle" aria-pressed="' + (OB.period === 'trimestrielle') + '">Trimestrielle</button></div></div>';
  } else if (id === 'revenus' || id === 'charges') {
    const k = id === 'revenus' ? 'rev' : 'dep', rows = OB[k];
    h = '<h2>' + (k === 'rev' ? 'Tes revenus fixes' : 'Tes charges fixes') + '</h2>' +
      '<p>' + (k === 'rev' ? 'Ce qui rentre régulièrement. Touche un bouton, puis tape le montant.' : 'Ce qui part régulièrement. Touche un bouton, puis tape juste le montant.') + ' Les boutons sont des raccourcis : le nom reste modifiable.</p>' +
      (OB.redo ? existingFixes(k === 'rev' ? 'revenu' : 'depense') : '') +
      '<div class="chips">' + OB_QUICK[k].map(l => '<button type="button" data-ob="add" data-k="' + k + '" data-l="' + esc(l) + '">' + esc(l) + '</button>').join('') +
      '<button type="button" class="add" data-ob="add" data-k="' + k + '" data-l="">+ ' + (k === 'rev' ? 'Autre revenu' : 'Autre charge') + '</button></div>' +
      '<div class="ob-rows">' + rows.map((r, i) => obRowHtml(k, r, i)).join('') + '</div>';
  } else if (id === 'compte') {
    // Patch 3 : solde du compte courant (facultatif), daté d'aujourd'hui.
    const L = OB.redo ? lastSolde() : null;
    h = '<h2>Ton compte en banque</h2><p>Combien as-tu sur ton compte en banque aujourd\'hui ? L\'appli prévoira ce qu\'il te restera à la fin du mois. Facultatif : tu peux passer cette étape.</p>' +
      (L ? '<p class="ob-done">Dernier solde noté : ' + esc(eur(Number(L.montant) || 0)) + ' le ' + esc(dShort(L.date)) + '.</p>' : '') +
      '<div class="sd-row"><div class="seg sd-sign" role="group" aria-label="Signe"><button type="button" data-ob="sign" data-n="0" aria-pressed="' + !OB.soldeNeg + '">+</button><button type="button" data-ob="sign" data-n="1" aria-pressed="' + OB.soldeNeg + '">−</button></div>' +
      '<div class="amount-wrap small"><input id="o-solde" inputmode="decimal" placeholder="0,00" autocomplete="off" value="' + esc(OB.solde) + '" aria-label="Montant sur ton compte, en euros"><span>€</span></div></div>' +
      '<p class="hint">Au ' + esc(dShort(TODAY) + ' ' + TODAY.slice(0, 4)) + ' (aujourd\'hui). Touche « − » si ton compte est à découvert.</p>';
  } else if (id === 'epargne') {
    h = '<h2>Ton épargne</h2><p>Veux-tu suivre ce que tu mets de côté (Livret A, PEL…) ? Ce que tu épargnes est retiré du reste du mois.</p>' +
      '<div class="seg"><button type="button" data-ob="ep" data-v="1" aria-pressed="' + (OB.ep === true) + '">Oui, la suivre</button><button type="button" data-ob="ep" data-v="0" aria-pressed="' + (OB.ep === false) + '">Non merci</button></div>' +
      (OB.ep ? '<p class="hint">Ajoute tes comptes avec leur solde actuel. Un versement automatique (facultatif) sera compté tout seul.</p>' +
        '<div class="chips">' + OB_QUICK.ep.map(l => '<button type="button" data-ob="add" data-k="ep" data-l="' + esc(l) + '">' + esc(l) + '</button>').join('') +
        '<button type="button" class="add" data-ob="add" data-k="ep" data-l="">+ Autre compte</button></div>' +
        '<div class="ob-rows">' + OB.comptes.map((r, i) => obRowHtml('ep', r, i)).join('') + '</div>' : '');
  } else {
    h = '<h2>Sauvegarde</h2><p>Tes données sont déjà enregistrées dans ton compte. Tu peux en plus garder une copie automatique dans ton Google Drive (dossier « Pofly Sauvegardes ») : Pofly ne voit que les fichiers qu\'il crée.</p>' +
      (OB.drive ? '<p class="notice ok">Google Drive connecté : ' + (isNative ? 'une première copie sera faite à l\'ouverture de l\'appli.' : 'à l\'ouverture de l\'appli, un bandeau te proposera la première copie (un seul toucher).') + '</p>'
        : '<div><button type="button" class="btn ghost" data-ob="drive"' + (OB.busy ? ' disabled' : '') + '>Connecter Google Drive</button></div>') +
      (OB.driveMsg ? '<p class="notice err">' + esc(OB.driveMsg) + '</p>' : '') +
      '<p class="hint">Tu peux aussi le faire plus tard dans Réglages → Mes données.</p>';
    if (!isNative) Drive.prepareWeb(S.user && S.user.email).catch(() => {});
  }
  box.innerHTML = h;
  $('#ob-back').hidden = OB.step === 0 && !OB.redo;
  $('#ob-back').textContent = OB.step === 0 ? 'Annuler' : 'Retour';
  $('#ob-skip').hidden = OB.step === N - 1;
  $('#ob-next').textContent = OB.step === N - 1 ? 'C\'est parti' : 'Continuer';
  $('#ob-next').disabled = OB.busy;
  if (dir) slideIn(box, dir, 36);
}
// Lit et vérifie les lignes d'une étape ; renvoie un message d'erreur ou ''.
function obCheckRows(k) {
  const rows = OB[k === 'ep' ? 'comptes' : k];
  for (let i = rows.length - 1; i >= 0; i--) if (!rows[i].label.trim() && !String(rows[i].amount).trim() && !String(rows[i].auto || '').trim()) rows.splice(i, 1);
  for (const r of rows) {
    if (!r.label.trim()) return k === 'ep' ? 'Donne un nom à chaque compte.' : 'Écris à quoi correspond chaque montant.';
    const a = parseAmount(r.amount);
    if (k === 'ep') {
      if (String(r.amount).trim() && !(a >= 0)) return 'Solde invalide pour « ' + r.label.trim() + ' » : écris par exemple 1 200.';
      if (String(r.auto || '').trim() && !(parseAmount(r.auto) > 0)) return 'Versement invalide pour « ' + r.label.trim() + ' ».';
      if (!String(r.amount).trim() && !String(r.auto || '').trim()) return 'Indique le solde actuel de « ' + r.label.trim() + ' » (ou retire la ligne).';
    } else if (!(a > 0)) return 'Indique le montant de « ' + r.label.trim() + ' », par exemple 12,50.';
  }
  return '';
}
function obValidate() {
  const id = OB_STEPS[OB.step];
  if (id === 'profil' && OB.pro) {
    const r = parseAmount(OB.rate);
    if (!(r > 0 && r < 100)) return 'Indique ton taux URSSAF, par exemple 21,2.';
  }
  if (id === 'revenus') return obCheckRows('rev');
  if (id === 'charges') return obCheckRows('dep');
  if (id === 'epargne' && OB.ep) return obCheckRows('ep');
  if (id === 'compte' && String(OB.solde).trim() && !(parseAmount(OB.solde) >= 0)) return 'Écris le montant, par exemple 1 250,40 (ou passe l\'étape).';
  return '';
}
function obGo(step) {
  const dir = step > OB.step ? 1 : -1;
  OB.step = Math.max(0, Math.min(OB_STEPS.length - 1, step));
  $('#o-error').textContent = '';
  obRender(dir);
  window.scrollTo(0, 0);
}
function obSkip() {
  const id = OB_STEPS[OB.step];
  if (id === 'profil') {
    // Nouveau compte : particulier par défaut. « Refaire la configuration » : on garde le profil actuel.
    if (OB.redo) { OB.pro = isPro(); OB.rate = isPro() ? NUM.format(rateFor(NOW.getFullYear())) : ''; OB.period = S.settings.periodicite; }
    else { OB.pro = false; OB.rate = ''; OB.period = 'mensuelle'; }
  }
  else if (id === 'revenus') OB.rev = [];
  else if (id === 'charges') OB.dep = [];
  else if (id === 'compte') { OB.solde = ''; OB.soldeNeg = false; }
  else if (id === 'epargne') { if (!OB.redo) OB.ep = null; OB.comptes = []; }
  obGo(OB.step + 1);
}
function obFinish() {
  if (OB.busy) return;
  if (S.readOnly) { blocked(); return; }
  OB.busy = true; $('#ob-next').disabled = true; // un double appui ne doit rien enregistrer deux fois
  const now = Date.now(); let n = 0;
  const jobs = [];
  const fixe = (type, r) => {
    const amount = parseAmount(r.amount), label = r.label.trim().replace(/\s+/g, ' '), start = YM_RE.test(r.start) ? r.start : CUR;
    // Patch 3 : un revenu fixe d'auto-entrepreneur peut être « soumis à l'URSSAF » (client régulier).
    const urssaf = type === 'revenu' && OB.pro && r.urssaf === true;
    const ref = doc(ucol(r.freq === 'mois' ? 'recurring' : 'periodiques'));
    const data = r.freq === 'mois' ? { type, label, amount, urssaf, start, end: null, createdAt: now + n++ } : { type, label, amount, urssaf, freq: r.freq, start, end: null, createdAt: now + n++ };
    // Le fixe et son jour (patch 3) partent ensemble : jamais l'un sans l'autre.
    if (r.jour) { const b = writeBatch(db); b.set(ref, data); b.set(doc(ucol('jours'), ref.id), { jour: r.jour, createdAt: now }); jobs.push(b.commit()); }
    else jobs.push(setDoc(ref, data));
  };
  OB.rev.forEach(r => fixe('revenu', r));
  OB.dep.forEach(r => fixe('depense', r));
  if (OB.ep) for (const r of OB.comptes) {
    const label = r.label.trim().replace(/\s+/g, ' ');
    if (String(r.amount).trim()) jobs.push(addDoc(ucol('epargne'), { op: 'solde', label, amount: parseAmount(r.amount), date: TODAY, month: CUR, createdAt: now + n++ }));
    if (String(r.auto || '').trim()) {
      // Premier versement le mois prochain : le solde du jour inclut déjà ce mois-ci.
      jobs.push(addDoc(ucol('periodiques'), { type: 'epargne', label, amount: parseAmount(r.auto), urssaf: false, freq: FREQ[r.freq] ? r.freq : 'mois', start: addM(CUR, 1), end: null, createdAt: now + n++ }));
    }
  }
  if (String(OB.solde).trim() && parseAmount(OB.solde) >= 0) {
    const a = parseAmount(OB.solde);
    jobs.push(addDoc(ucol('soldes'), { montant: OB.soldeNeg ? -a : a, date: TODAY, createdAt: now + n++ }));
  }
  const st = { pro: OB.pro, periodicite: OB.pro ? OB.period : (OB.redo ? S.settings.periodicite : 'mensuelle') };
  const yr = NOW.getFullYear(), rate = parseAmount(OB.rate);
  if (OB.pro && (!OB.redo || !isPro() || rate !== rateFor(yr) || S.settings.taux[yr] == null)) st.taux = { [String(yr)]: rate };
  if (OB.ep !== null) st.epargne = !!OB.ep;
  if (!OB.redo ? OB.accent !== 'bleu' : OB.accent !== S.settings.accent) st.accent = OB.accent;
  if (OB.drive && !(OB.redo && bkCfg().drive)) st.sauvegarde = { drive: true, frequence: 'mensuelle', derniere: 0 };
  if (!OB.redo) { st.createdAt = serverTimestamp(); S.justOnboarded = true; lsSet('pf-nouveautes', NOTES_VERSION); }
  // Les opérations d'abord, les réglages ensuite : l'appli s'ouvre avec tout ce qui vient d'être saisi.
  jobs.push(setDoc(uref('meta', 'settings'), st, { merge: true }));
  write(Promise.all(jobs), OB.redo ? 'Configuration enregistrée' : 'Bienvenue sur Pofly');
  if (OB.redo) {
    OB.redo = false; OB.busy = false; show('app');
    S.view = 'mois'; S.sub = null; S.month = CUR; S.year = NOW.getFullYear();
    try { history.replaceState(null, '', '#mois'); } catch (e) { /* ignoré */ }
    ensureYearSub(); render(); requestAnimationFrame(() => positionIndicator(false));
  }
}
$('#s-onboard').addEventListener('click', e => {
  const b = e.target.closest('[data-ob], #ob-next, #ob-skip, #ob-back'); if (!b) return;
  const a = b.dataset.ob || b.id;
  if (a === 'ob-next') {
    const err = obValidate();
    if (err) { $('#o-error').textContent = err; return; }
    if (OB.step === OB_STEPS.length - 1) obFinish(); else obGo(OB.step + 1);
  } else if (a === 'ob-skip') obSkip();
  else if (a === 'ob-back') {
    if (OB.step > 0) obGo(OB.step - 1);
    else if (OB.redo) { OB.redo = false; applyColors(); show('app'); render(); requestAnimationFrame(() => positionIndicator(false)); }
  } else if (a === 'pro') { OB.pro = b.dataset.pro === '1'; obRender(0); if (OB.pro) { const r = $('#o-rate'); if (r) r.focus(); } }
  else if (a === 'period') { OB.period = b.dataset.p; obRender(0); }
  else if (a === 'sign') { OB.soldeNeg = b.dataset.n === '1'; $$('#ob-step [data-ob="sign"]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
  else if (a === 'ep') { OB.ep = b.dataset.v === '1'; if (!OB.ep) OB.comptes = []; obRender(0); }
  else if (a === 'add') {
    const k = b.dataset.k, list = OB[k === 'ep' ? 'comptes' : k];
    list.push(k === 'ep' ? { label: b.dataset.l, amount: '', auto: '', freq: 'mois' } : { label: b.dataset.l, amount: '', freq: 'mois', start: CUR, urssaf: false });
    obRender(0);
    const rows = $$('#ob-step .ob-row'), last = rows[rows.length - 1];
    if (last) { riseIn(last); const f = b.dataset.l ? $('[data-f="amount"]', last) : $('[data-f="label"]', last); if (f) f.focus(); }
  } else if (a === 'del') {
    const row = b.closest('.ob-row'), k = row.dataset.kind;
    OB[k === 'ep' ? 'comptes' : k].splice(+row.dataset.i, 1); obRender(0);
  } else if (a === 'freq' || a === 'start') {
    const row = b.closest('.ob-row'), k = row.dataset.kind, r = OB[k === 'ep' ? 'comptes' : k][+row.dataset.i]; if (!r) return;
    const redraw = () => { obRender(0); const nb = $('#ob-step .ob-row[data-kind="' + k + '"][data-i="' + row.dataset.i + '"] [data-ob="' + a + '"]'); if (nb) nb.focus({ preventScroll: true }); };
    if (a === 'freq') openChoice({ anchor: b, label: 'Fréquence', value: r.freq, options: Object.keys(FREQ).map(f => ({ v: f, label: FREQ_WORD[f] })), onPick: v => { r.freq = v; redraw(); } });
    else openCalendar({ anchor: b, mode: 'date', label: 'Départ du fixe', note: 'Le jour où il passe sur ton compte', value: (YM_RE.test(r.start || '') ? r.start : CUR) + '-' + pad(r.jour || 1), onPick: v => { r.start = v.slice(0, 7); r.jour = +v.slice(8, 10); redraw(); } });
  } else if (a === 'drive') { // patch 5 : plus d'étape « L'apparence » (thème, accent, texte, noir absolu)
    OB.busy = true; OB.driveMsg = '';
    const tok = driveToken(true); // tout de suite : la fenêtre Google demande un geste de l'utilisateur
    obRender(0);
    tok.then(() => { OB.drive = true; }, x => { OB.driveMsg = x && x.code === 'CANCELED' ? '' : driveErr(x); })
      .finally(() => { OB.busy = false; if (!$('#s-onboard').hidden) obRender(0); });
  }
});
$('#s-onboard').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'o-rate') { OB.rate = t.value; return; }
  if (t.id === 'o-solde') { OB.solde = t.value; return; }
  const row = t.closest('.ob-row'); if (!row || !t.dataset.f || t.type === 'checkbox') return;
  const r = OB[row.dataset.kind === 'ep' ? 'comptes' : row.dataset.kind][+row.dataset.i];
  if (r) r[t.dataset.f] = t.value;
});
$('#s-onboard').addEventListener('change', e => {
  const t = e.target;
  const row = t.closest('.ob-row'); if (!row || !t.dataset.f) return;
  const r = OB[row.dataset.kind === 'ep' ? 'comptes' : row.dataset.kind][+row.dataset.i];
  if (r) r[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
});

/* ---------- rendu ---------- */
// Patch 7 (point 8) : les arrivées de données (une dizaine de collections au démarrage, 2 instantanés par écriture)
// sont regroupées en un seul rendu par image ; un changement de métadonnées seul (envoyé, en cache) ne met à jour que
// le nuage. Un rendu direct (geste, changement d'écran) passe tout de suite et annule celui qui attendait.
let renderRaf = 0, renderTard = false;
function renderSoon() { if (!renderRaf) renderRaf = requestAnimationFrame(() => { renderRaf = 0; if (enPassage()) { if (!renderTard) { renderTard = true; quandPose(() => { renderTard = false; renderSoon(); }); } } else { lot(); render(); } }); } // données reçues en plein mouvement : dessinées juste après
// Vrai si l'instantané ne change que les métadonnées (déjà chargé, aucun document ajouté, modifié ou retiré).
const metaOnly = (snap, loaded) => loaded && typeof snap.docChanges === 'function' && snap.docChanges().length === 0;
function render() {
  if (renderRaf) { cancelAnimationFrame(renderRaf); renderRaf = 0; }
  calcReset();
  if (!S.ready) return;
  const on = epOn();
  document.body.classList.toggle('ep-on', on);
  if (S.view === 'reglages' && S.sub && (!SUBS[S.sub] || (S.sub === 'pro' && !isPro()) || (S.sub === 'admin' && !S.isAdmin))) S.sub = null;
  $$('.view').forEach(el => { el.hidden = el.id !== 'v-' + S.view; });
  $$('.side [data-act="view"]').forEach(b => { if (b.dataset.view === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  versOnglet(S.view); // une seule fonction change la barre du bas
  auDepart(renderCtx); updateSync(); renderReqBanner(); renderTutoBanner(); renderBkRemind(); draftUi();
  if (S.view === 'mois') renderMois();
  else if (S.view === 'fixes') renderFixes();
  else if (S.view === 'annee') renderAnnee();
  else renderReglages();
  RP.rend(); // patch 17
  maybeAutoBackup();
}
function updateSync() {
  let s = 'connecting', t = 'Connexion…';
  const pending = Object.values(S.pend).some(Boolean);
  if (!navigator.onLine) { s = 'off'; t = pending ? 'Hors ligne · en attente d\'envoi' : 'Hors ligne'; }
  else if (pending) { s = 'pending'; t = 'Envoi…'; }
  else if (ready()) { s = 'ok'; t = 'Synchronisé'; }
  const icon = { ok: 'cloud-ok', pending: 'cloud-up', off: 'cloud-off', connecting: 'cloud' }[s];
  // Patch 6 (point 4) : hors ligne, un bandeau le dit ; au retour du réseau, « Envoyé » une fois tout parti.
  const ob = $('#offline');
  if (ob) { const sh = s === 'off' && S.ready; if (sh && ob.hidden) { ob.hidden = false; riseIn(ob); } else if (!sh) ob.hidden = true; }
  if (s === 'off' && pending) S.offPend = true;
  else if (s === 'ok' && S.offPend) { S.offPend = false; toast('Envoyé'); }
  $$('.sync').forEach(el => {
    if (el.dataset.s === s && el.title === t) return;
    el.dataset.s = s; el.title = t;
    if (el.hasAttribute('role')) el.setAttribute('aria-label', t);
    $('.txt', el).textContent = t;
    $('use', el).setAttribute('href', '#i-' + icon);
  });
}
window.addEventListener('online', updateSync);
window.addEventListener('offline', updateSync);

// Barre du haut transparente : dès qu'on fait défiler, un léger fondu garde l'heure et la batterie lisibles.
const topBar = $('.top'), sideBar = $('.side'); // patch 7 (point 12) : même fondu en haut de la colonne de gauche (tablette, PC)
let topScrolled = false;
window.addEventListener('scroll', () => {
  const s = window.scrollY > 4;
  if (s !== topScrolled) { topScrolled = s; topBar.classList.toggle('scrolled', s); sideBar.classList.toggle('scrolled', s); }
  if (S.bubble != null) hideBubble(true); // patch 7 (point 15)
  liveBgScroll();
}, { passive: true });

/* ----- fond vivant (patch 4) ----- */
// De temps en temps (pas en continu), les deux reflets colorés du fond dérivent et respirent lentement, puis
// reviennent à leur place. Seulement quand l'appli est visible et au repos : jamais pendant un défilement, un
// changement d'écran ou de mois (mis en pause, repris après), une fenêtre ouverte ou en arrière-plan, pour ménager
// la batterie et le flou des pilules.
// transform / opacity sur des calques à part (jamais le dégradé). Coupé par « Effets réduits ».
const LIVE = { t: 0, r: 0, anims: [], last: 0 };
function liveBgSchedule(ms) { clearTimeout(LIVE.t); LIVE.t = setTimeout(liveBgRun, ms); }
function liveBgBusy() {
  return document.hidden || !S.ready || $('#app').hidden || Date.now() - LIVE.last < 1500 || popOpen() || layerOpen(bg) || layerOpen(pbg) || TUTO.on;
}
function liveBgRun() {
  if (!motionOK()) { liveBgSchedule(20000); return; }
  // Une dérive en cours (peut-être mise en pause par un défilement ou l'arrière-plan) : la reprendre si tout est calme.
  const cur = LIVE.anims.filter(a => a.playState !== 'finished');
  if (cur.length) { if (!liveBgBusy()) cur.forEach(a => { if (a.playState === 'paused') a.play(); }); liveBgSchedule(4000); return; }
  if (liveBgBusy()) { liveBgSchedule(4000); return; }
  if (fondOn() !== 'reflets') { liveBgSchedule(20000); return; } // patch 11 : les autres fonds ont leur propre mouvement
  const rnd = () => Math.random() * 2 - 1, dur = 7000 + Math.random() * 3000;
  const drift = (el, d, delay) => anim(el, [
    { transform: 'none', opacity: 1 },
    { transform: 'translate(' + (rnd() * 4).toFixed(2) + '%,' + (rnd() * 3).toFixed(2) + '%) scale(' + (1.05 + Math.random() * 0.07).toFixed(3) + ')', opacity: 0.82, offset: 0.5 },
    { transform: 'none', opacity: 1 },
  ], { duration: d, delay, easing: 'ease-in-out' });
  LIVE.anims = [drift($('.glow .b1'), dur, 0), drift($('.glow .b2'), dur * 0.9, 500)].filter(Boolean);
  liveBgSchedule(dur + 9000 + Math.random() * 9000);
}
// Patch 11 : changement de fond : la dérive en cours s'arrête en douceur, la suivante part avec le nouveau fond.
function liveBgReset() {
  LIVE.anims.forEach(a => { try { a.cancel(); } catch (e) { /* déjà finie */ } });
  LIVE.anims = [];
  liveBgSchedule(1200);
}
function liveBgScroll() {
  LIVE.last = Date.now();
  bgHold(true); // patch 11 : fonds animés en pause aussi (repris par bgHoldCheck)
  if (!LIVE.anims.length) return;
  LIVE.anims.forEach(a => { if (a.playState === 'running') a.pause(); });
  clearTimeout(LIVE.r);
  LIVE.r = setTimeout(() => { if (!liveBgBusy()) LIVE.anims.forEach(a => { if (a.playState === 'paused') a.play(); }); else liveBgScroll(); }, 1600);
}
// Patch 11 : les fonds animés (Aurore, Vagues, Flux, Bulles) tournent seulement au repos, comme le fond vivant :
// en pause (html.bg-hold) pendant un défilement, une transition, une fenêtre ouverte, la visite ou en arrière-plan.
function bgHold(on) { document.documentElement.classList.toggle('bg-hold', !!on); }
setInterval(() => { if (fondOn() !== 'reflets' && fondOn() !== 'uni') bgHold(liveBgBusy()); }, 1000);
// Chaque fond bouge à sa façon (proposé en vidéo au propriétaire le 17/12/2026). Seul Reflets suit la navigation,
// plus lentement que le contenu (effet de profondeur, comme un fond d'écran de téléphone) et prend un petit élan au
// changement de mois ; les autres restent en place et réagissent au changement de mois à leur manière (bgKick).
let bgX = null;
function bgPan(v) {
  const el = $('.glow .pan'), i = VIEWS.indexOf(v);
  if (!el || i < 0) return;
  const to = fondOn() === 'reflets' ? -16 * i : 0, from = bgX == null ? to : bgX;
  bgX = to;
  el.style.transform = to ? 'translateX(' + to + 'px)' : '';
  if (from !== to) springAnim(el, SPR.fond, p => 'translateX(' + (to + (from - to) * p).toFixed(2) + 'px)');
}
// Aller-retour lent et doux (2,4 s) pour les fonds qui restent en place.
const bgBump = (el, fn, o) => anim(el, [{ transform: fn(0), easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: fn(1), offset: 0.38, easing: 'cubic-bezier(.45,0,.3,1)' }, { transform: fn(0) }],
  Object.assign({ duration: 2400, easing: 'linear' }, o));
function bgKick(dir) {
  const f = fondOn(), fx = $('.glow .fx');
  if (f === 'reflets') {
    const el = $('.glow .pan'), x = bgX || 0;
    if (el) springAnim(el, SPR.elan, p => 'translateX(' + (x - dir * 22 * p).toFixed(2) + 'px)');
    return;
  }
  if (!fx || !motionOK()) return;
  if (f === 'halo') { // une onde part de l'anneau, comme une goutte qui tombe
    const w = document.createElement('i'); w.className = 'hk'; fx.appendChild(w);
    const a = anim(w, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(.8)', opacity: 1, offset: 0.18 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 2800, easing: 'cubic-bezier(.25,.1,.35,1)' });
    if (a) a.finished.then(() => w.remove(), () => w.remove()); else w.remove();
  } else if (f === 'crepuscule') bgBump($('.skw', fx), k => 'translateY(' + (-dir * 2.4 * k).toFixed(3) + '%)'); // le ciel monte (mois suivant) ou descend
  else if (f === 'lumiere') bgBump($('.lw', fx), k => 'rotate(' + (dir * 3 * k).toFixed(3) + 'deg)'); // les rayons tournent autour du soleil
  else if (f === 'aurore') { // les voiles ondulent et s'illuminent un instant
    bgBump($('.aw', fx), k => 'translateX(' + (-dir * 12 * k).toFixed(2) + 'px) skewX(' + (dir * 3 * k).toFixed(3) + 'deg)');
    anim($('.au-p', fx), [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: 2400, easing: 'ease-in-out' });
  } else if (f === 'soie') $$('.sw', fx).forEach((el, i) => bgBump(el, k => 'translateX(' + (-dir * 10 * k).toFixed(2) + 'px) rotate(' + (dir * 0.6 * k).toFixed(3) + 'deg)', { duration: 1900, delay: i * 110 })); // une vague passe d'un pli à l'autre
}
document.addEventListener('visibilitychange', () => {
  LIVE.anims.forEach(a => { if (document.hidden && a.playState === 'running') a.pause(); else if (!document.hidden && a.playState === 'paused' && Date.now() - LIVE.last > 1500) a.play(); });
});

/* ----- patch 11 : réfraction « goutte d'eau » ----- */
// Comme une goutte d'eau, le verre déforme ce qui passe derrière, surtout près des bords (là où la goutte est bombée),
// le centre reste presque droit : pilules du haut, barre du bas, menus et listes de choix (.pop-choice), bulles
// (.bubble, .tuto-bub), messages (.toast) et, sur le fond, les boutons ronds de l'écran Mois et les sélecteurs « Sur
// mon compte / Reste » (proposé en images le 17/12/2026). Pas sur les calendriers ni les fenêtres du bas : grandes
// surfaces de travail, où le bord déformé gênerait plus qu'il n'apporte. Petits éléments : bord bombé large ; grands
// (longue liste) : bord fin, centre aussi dépoli qu'avant. Filtre SVG (feDisplacementMap) dans
// backdrop-filter : seulement Chromium (appli Android, Chrome ou Edge sur PC) ; ailleurs (iPhone, Firefox), le verre
// reste flouté comme avant. Une carte de déplacement par taille d'élément (forme exacte, bords arrondis compris),
// calculée une fois ; rien ne bouge en continu. Coupé par « Effets réduits » (règles CSS html.lg).
const LG = { ok: false, ids: new Map(), n: 0, defs: null, ro: null, raf: 0 };
const LG_SEL = '.pill,.tab-bg,.pop-choice,.bubble,.tuto-bub,.toast:not(.err),.quick .qi,#hero-mode,#y-mode';
function lgInit() {
  try {
    const chromium = isNative || !!(navigator.userAgentData && (navigator.userAgentData.brands || []).some(b => /Chrom/i.test(b.brand)));
    if (!chromium || !window.ResizeObserver || !CSS.supports('backdrop-filter', 'url(#a) blur(1px)')) return;
  } catch (e) { return; }
  LG.ok = true;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.appendChild(svg);
  LG.defs = svg;
  LG.ro = new ResizeObserver(es => es.forEach(e => lgApply(e.target)));
  const neuf = n => n.nodeType === 1 && !/(^| )mv-/.test(n.getAttribute('class') || '') && (n.matches(LG_SEL) || (n.firstElementChild && n.querySelector(LG_SEL)));
  new MutationObserver(R => { if (!LG.raf && R.some(r => Array.from(r.addedNodes).some(neuf))) LG.raf = requestAnimationFrame(lgScan); }).observe(document.body, { childList: true, subtree: true });
  lgStyle();
  lgScan();
}
// Patch 14 : la réfraction n'existe que dans le verre. De retour au verre, les cartes de déplacement sont refaites (formes changées).
function lgStyle() {
  if (!LG.ok) return;
  const on = enVerre(), c = document.documentElement.classList;
  if (c.contains('lg') === on) return;
  c.toggle('lg', on);
  if (on) $$('[data-lg]').forEach(lgApply);
}
function lgScan() {
  LG.raf = 0;
  $$(LG_SEL).forEach(el => { if (el.dataset.lg) return; el.dataset.lg = '1'; LG.ro.observe(el); });
}
function lgApply(el) {
  if (!enVerre()) return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h || !el.isConnected) return;
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  const id = lgFilter(w, h, r, Math.min(w, h) > 140); // grand : calendriers, fenêtres du bas
  if (id) el.style.setProperty('--lg', 'url(#' + id + ')');
}
// Carte de déplacement : rouge = décalage horizontal, vert = vertical (128 = rien), bleu = bord bombé (255 au bord,
// 0 au centre). Dans le bord (un bon tiers de la hauteur), le fond est pris un peu plus vers l'intérieur, de plus en
// plus près du bord : il s'étire comme à travers une goutte. color-interpolation-filters sRGB : sinon 128 ne vaut
// plus « rien ».
function lgMap(w0, h0, r0, big) {
  // Grand élément : carte calculée en plus petit (256 px au plus, étirée par le filtre) et bord bombé fin (16 px).
  const f = Math.min(1, 256 / Math.max(w0, h0)), w = Math.max(2, Math.round(w0 * f)), h = Math.max(2, Math.round(h0 * f)), r = r0 * f;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); if (!g) return null;
  const img = g.createImageData(w, h), D = img.data;
  const cx = w / 2, cy = h / 2, ax = cx - r, ay = cy - r, b = big ? Math.max(2, 16 * f) : Math.max(5, Math.min(w, h) * 0.36);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - cx, py = y + 0.5 - cy, qx = Math.abs(px) - ax, qy = Math.abs(py) - ay;
      let d, nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { const L = Math.hypot(qx, qy) || 1; d = L - r; nx = Math.sign(px) * qx / L; ny = Math.sign(py) * qy / L; }
      else if (qx > qy) { d = qx - r; nx = Math.sign(px); } else { d = qy - r; ny = Math.sign(py); }
      const s = Math.min(1, Math.max(0, -d) / b), m = s >= 1 ? 0 : Math.pow(1 - s, 2.4), k = s >= 1 ? 0 : Math.pow(1 - s, 1.3);
      const i = (y * w + x) * 4;
      D[i] = 128 - nx * m * 127; D[i + 1] = 128 - ny * m * 127; D[i + 2] = 255 * k; D[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  try { return c.toDataURL('image/png'); } catch (e) { return null; }
}
function lgFilter(w, h, r, big) {
  const key = w + 'x' + h + 'x' + Math.round(r);
  if (LG.ids.has(key)) return LG.ids.get(key);
  if (LG.ids.size >= 48) lgEvict(); // menus et fenêtres changent de taille : on retire un filtre qui ne sert plus
  if (LG.ids.size >= 48) return null; // tous servent encore : cet élément garde le verre simple
  const map = lgMap(w, h, r, big); if (!map) return null;
  const id = 'lg' + (++LG.n), sc = Math.round(big ? Math.min(32, Math.min(w, h) * 0.4) : Math.min(w, h) * 0.4), frost = big ? 20 : 12;
  // Deux zones, comme une vraie goutte : au centre le verre reste bien dépoli (lisible) ; sur le bord bombé, le fond
  // est déformé et presque net, donc on voit la courbure. Le bleu de la carte dit où l'on passe de l'un à l'autre.
  LG.defs.insertAdjacentHTML('beforeend', '<filter id="' + id + '" x="0" y="0" width="' + w + '" height="' + h + '" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
    '<feImage href="' + map + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + sc + '" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
    '<feGaussianBlur in="d" stdDeviation="1.2" edgeMode="duplicate" result="rim"/>' +
    '<feGaussianBlur in="SourceGraphic" stdDeviation="' + frost + '" edgeMode="duplicate" result="frost"/>' +
    '<feColorMatrix in="m" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0" result="k"/>' +
    '<feComposite in="rim" in2="k" operator="in" result="a"/><feComposite in="frost" in2="k" operator="out" result="b"/>' +
    '<feComposite in="a" in2="b" operator="arithmetic" k2="1" k3="1"/></filter>');
  LG.ids.set(key, id);
  return id;
}
function lgEvict() { // le plus ancien filtre qu'aucun élément affiché n'utilise
  const used = new Set($$('[data-lg]').map(e => e.style.getPropertyValue('--lg')));
  for (const [key, id] of LG.ids) {
    if (used.has('url(#' + id + ')')) continue;
    LG.ids.delete(key); const f = document.getElementById(id); if (f) f.remove();
    return;
  }
}

/* ----- patch 11 : décor des fonds et tuiles de choix ----- */
// Soie : plis de soie flous (dessin des images validées le 16/12/2026, calculé sur la taille de l'écran). En plein
// écran, chaque pli est dessiné une fois dans son propre canevas (silkLayers), plus grand que l'écran (marges en px),
// et ondule ensuite à son rythme en transform seulement ; redessiné au changement de thème, de largeur, ou si l'écran
// grandit. L'aperçu de la tuile garde un seul canevas (silkPaint : fond, plis et fondu).
// [points de la courbe, largeur (part de l'écran), couleurs (palette ou blanc), flou, opacité en sombre, en clair]
const SILK = [
  [[-0.3, 0.05, 0.3, -0.1, 0.55, 0.45, 1.3, 0.12], 0.55, [0, 1, 2], 34, 0.55, 0.7],
  [[-0.2, 0.42, 0.25, 0.2, 0.7, 0.6, 1.25, 0.34], 0.42, [1, 2, 0], 30, 0.42, 0.6],
  [[-0.25, -0.05, 0.4, 0.22, 0.6, -0.1, 1.2, 0.3], 0.16, [0.35, 0.95], 10, 0.35, 0.8],
  [[-0.2, 0.36, 0.3, 0.16, 0.66, 0.5, 1.2, 0.3], 0.08, [0.25, 0.9], 8, 0.3, 0.7],
];
function silkGeom(vw, vh, edge) {
  const mx = edge ? Math.max(90, vw * 0.22) : 0, my = edge ? Math.max(70, vh * 0.1) : 0;
  const cw = vw + 2 * mx, ch = vh + 2 * my, q = Math.min(0.5, 600 / Math.max(cw, ch)); // tout est flou : demi-résolution suffit
  return { vw, vh, mx, my, cw, ch, q, W: Math.max(1, Math.round(cw * q)), H: Math.max(1, Math.round(ch * q)), k: Math.min(vw, vh) / 390 * q,
    X: x => (x * vw + mx) * q, Y: y => (y * vh + my) * q };
}
// Couleurs et intensité de la soie : dans style.css (--so-1 … --so-3, --so-k), comme celles des autres fonds.
function silkPal(dark) {
  const d = dark ? ['#3753C8', '#7050D2', '#2788B0'] : ['#A2B5FF', '#C6A6FF', '#9BD3DC'];
  return { P: [1, 2, 3].map(n => cssVar('--so-' + n) || d[n - 1]), k: Math.min(2, Math.max(0.2, +cssVar('--so-k') || 1)) };
}
function silkFold(g, G, i, dark, S) {
  const [pts, w, c, blur, ad, al] = SILK[i], k = S.k;
  const cols = c.length === 3 ? c.map(n => S.P[n]) : ['rgba(255,255,255,' + Math.min(1, (dark ? c[0] : c[1]) * k).toFixed(3) + ')', 'rgba(255,255,255,0)'];
  const line = t => {
    const gr = t.createLinearGradient(G.X(0), G.Y(0), G.X(1), G.Y(0.6)); cols.forEach((col, n) => gr.addColorStop(n / (cols.length - 1), col));
    t.strokeStyle = gr; t.lineWidth = w * G.vw * G.q; t.lineCap = 'round';
    t.beginPath(); t.moveTo(G.X(pts[0]), G.Y(pts[1])); t.bezierCurveTo(G.X(pts[2]), G.Y(pts[3]), G.X(pts[4]), G.Y(pts[5]), G.X(pts[6]), G.Y(pts[7])); t.stroke();
  };
  g.save(); g.globalAlpha = Math.min(1, (dark ? ad : al) * k);
  if ('filter' in g) { g.filter = 'blur(' + Math.max(0.5, blur * G.k).toFixed(1) + 'px)'; line(g); }
  else { const [t, pad] = softly(line, G.W, G.H, blur * G.k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, -pad, -pad, G.W + 2 * pad, G.H + 2 * pad); }
  g.restore();
}
function silkPaint(c, vw, vh, dark, bg) { // aperçu de la tuile
  const G = silkGeom(vw, vh, false); c.width = G.W; c.height = G.H;
  const g = c.getContext('2d');
  if (!g) return;
  g.fillStyle = bg; g.fillRect(0, 0, G.W, G.H);
  const hx = String(g.fillStyle); // le canevas l'écrit en #rrggbb : sert au fondu (transparent de la même couleur, sans gris)
  const clear = /^#[0-9a-f]{6}$/i.test(hx) ? 'rgba(' + [1, 3, 5].map(n => parseInt(hx.slice(n, n + 2), 16)) + ',0)' : 'rgba(0,0,0,0)';
  const S = silkPal(dark); SILK.forEach((f, i) => silkFold(g, G, i, dark, S));
  const fade = g.createLinearGradient(0, G.Y(0.45), 0, G.Y(0.85));
  fade.addColorStop(0, clear); fade.addColorStop(1, bg);
  g.fillStyle = fade; g.fillRect(0, 0, G.W, G.H);
}
function silkLayers(cs, vw, vh, dark) { // plein écran : un canevas transparent par pli
  const G = silkGeom(vw, vh, true), S = silkPal(dark);
  cs.forEach((c, i) => {
    c.width = G.W; c.height = G.H;
    c.style.cssText = 'left:' + (-G.mx) + 'px;top:' + (-G.my) + 'px;width:' + G.cw + 'px;height:' + G.ch + 'px';
    const g = c.getContext('2d');
    if (g && SILK[i]) silkFold(g, G, i, dark, S);
  });
}
// Safari n'a pas ctx.filter : le pli est dessiné dans une copie réduite, flouté à la main (flou « boîte » passé trois
// fois, très proche d'un flou gaussien), puis agrandi. Une seule fois par dessin du fond.
function softly(draw, W, H, sigma) {
  const f = Math.min(1, 3 / Math.max(1, sigma)), pad = Math.ceil(3 * sigma);
  const w = Math.max(1, Math.round((W + 2 * pad) * f)), h = Math.max(1, Math.round((H + 2 * pad) * f));
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const tg = t.getContext('2d'), sx = w / (W + 2 * pad), sy = h / (H + 2 * pad);
  tg.setTransform(sx, 0, 0, sy, pad * sx, pad * sy); draw(tg);
  const img = tg.getImageData(0, 0, w, h), sg = sigma * f, r = Math.max(1, Math.round((Math.sqrt(1 + 4 * sg * sg) - 1) / 2));
  blur3(img.data, w, h, r); tg.putImageData(img, 0, 0);
  return [t, pad];
}
function blur3(d, w, h, r) { // couleurs prémultipliées : pas de liseré sombre au bord des plis
  const n = w * h * 4, a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i += 4) { const al = d[i + 3] / 255; a[i] = d[i] * al; a[i + 1] = d[i + 1] * al; a[i + 2] = d[i + 2] * al; a[i + 3] = d[i + 3]; }
  for (let p = 0; p < 3; p++) { boxPass(a, b, w, h, r, 4, w * 4); boxPass(b, a, h, w, r, w * 4, 4); }
  for (let i = 0; i < n; i += 4) { const al = a[i + 3], m = al > 0 ? 255 / al : 0; d[i] = a[i] * m; d[i + 1] = a[i + 1] * m; d[i + 2] = a[i + 2] * m; d[i + 3] = al; }
}
function boxPass(src, dst, len, lines, r, st, ls) { // moyenne glissante sur chaque ligne (st : pas d'un pixel, ls : d'une ligne)
  const iw = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) {
    const o = l * ls + c;
    let acc = 0;
    for (let i = 0; i <= r && i < len; i++) acc += src[o + i * st];
    for (let i = 0; i < len; i++) {
      dst[o + i * st] = acc * iw;
      if (i + r + 1 < len) acc += src[o + (i + r + 1) * st];
      if (i - r >= 0) acc -= src[o + (i - r) * st];
    }
  }
}
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
// Lumière : grains de poussière qui flottent dans les rayons [gauche %, haut %, taille px, durée s, décalage s].
const MOTES = [[10, 16, 3, 24, -2], [22, 9, 2, 19, -11], [31, 24, 3, 27, -6], [18, 33, 2, 22, -15], [41, 15, 2.5, 25, -19],
  [47, 31, 3, 29, -4], [28, 42, 2, 21, -8], [57, 22, 2.5, 26, -13], [36, 52, 2, 23, -17], [8, 38, 2.5, 28, -21]];
function fondFx(m) {
  if (m === 'aurore') return '<div class="aw"><i class="au au1"></i><i class="au au2"></i><i class="au au3"></i><i class="au-p"></i></div>';
  if (m === 'halo') return '<i class="ha2"></i><i class="ha1"></i><i class="ha0"></i><i class="hr hr1"></i><i class="hr hr2"></i>';
  if (m === 'lumiere') return '<div class="lw"><i class="src"></i><div class="rays"><i class="lu1"></i><i class="lu2"></i><i class="lu3"></i><i class="lu4"></i><i class="lu5"></i></div>'
    + MOTES.map(o => '<i class="mo" style="left:' + o[0] + '%;top:' + o[1] + '%;width:' + o[2] + 'px;height:' + o[2] + 'px;animation-duration:' + o[3] + 's;animation-delay:' + o[4] + 's"></i>').join('') + '</div>';
  if (m === 'crepuscule') return '<div class="skw"><i class="sky"><i class="sun"></i></i></div>';
  if (m === 'soie') return SILK.map((f, i) => '<div class="sw sw' + (i + 1) + '"><canvas aria-hidden="true"></canvas></div>').join('') + '<i class="sf"></i>';
  return '';
}
function renderFond() {
  const fx = $('.glow .fx');
  if (!fx) return;
  // Soie dépend du thème (couleurs) et de la largeur de l'écran : redessinée quand l'un des deux change, ou quand l'écran
  // devient plus haut que le dessin (pas quand il rapetisse, par exemple à l'ouverture du clavier).
  const f = fondOn(), key = f === 'soie' ? ['soie', isDark() ? 'd' : 'l', innerWidth, cssVar('--so-1'), cssVar('--so-k')].join('|') : f;
  if (fx.dataset.m === key && !(f === 'soie' && innerHeight > +(fx.dataset.h || 0))) return;
  const changed = (fx.dataset.m || '').split('|')[0] !== f;
  if (changed) { fx.className = 'fx ' + f; fx.innerHTML = fondFx(f); bgX = null; bgPan(S.view); } // seul Reflets suit les onglets
  fx.dataset.m = key;
  if (f === 'soie') { silkLayers($$('canvas', fx), innerWidth, innerHeight, isDark()); fx.dataset.h = String(Math.round(innerHeight * 1.08)); }
}
let fondResizeT = 0;
window.addEventListener('resize', () => { if (fondOn() !== 'soie') return; clearTimeout(fondResizeT); fondResizeT = setTimeout(renderFond, 300); });
// Aperçu en miniature de chaque fond (tuile de Réglages → Apparence).
function fondPreview(k) {
  return k === 'soie' ? '<canvas></canvas>' : ''; // les autres aperçus sont en CSS (.fp-…)
}
const teinteOf = k => TEINTES.find(t => t[0] === k) || TEINTES[0];
const teinteName = t => (t[0] === 'neutre' ? (isDark() ? 'Noir' : 'Blanc') : t[1]);
function renderFonds() {
  const box = $('#fonds'), te = $('#teintes');
  if (!box || !te) return;
  const dk = isDark() ? 'd' : 'l', cur = teinteOf(APP.teinte), uniBg = dk === 'd' ? cur[3] : cur[2];
  if (box.dataset.dk !== dk || !box.firstChild) {
    box.dataset.dk = dk;
    box.innerHTML = FONDS.map(([k, n]) => '<button type="button" class="fond-t" data-act="fond" data-t="' + k + '" aria-pressed="' + (APP.fond === k) + '"><span class="fond-p fp-' + k + '" aria-hidden="true">' + fondPreview(k) + '</span><span>' + n + '</span></button>').join('');
  } else $$('[data-t]', box).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === APP.fond)));
  const up = $('.fp-uni', box); if (up) up.style.background = uniBg;
  const sc = $('.fp-soie canvas', box);
  const sk = dk + cssVar('--so-1') + cssVar('--so-k');
  if (sc && sc.dataset.dk !== sk) { sc.dataset.dk = sk; silkPaint(sc, 120, 90, dk === 'd', dk === 'd' ? '#0A0E14' : '#EEF2F8'); }
  // Couleurs du fond uni : mêmes pastilles que les couleurs d'accentuation ; elles apparaissent quand on choisit « Uni ».
  if (te.dataset.dk !== dk || !te.firstChild) {
    te.dataset.dk = dk;
    te.innerHTML = TEINTES.map(t => '<button type="button" class="dot" data-act="teinte" data-te="' + t[0] + '" style="background:' + (dk === 'd' ? t[3] : t[2]) + '" aria-label="' + teinteName(t) + '" aria-pressed="' + (APP.teinte === t[0]) + '">' + ico('check') + '</button>').join('');
  } else $$('[data-te]', te).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.te === APP.teinte)));
  const show = APP.fond === 'uni';
  if (te.hidden === show) { te.hidden = !show; if (show) riseIn(te); }
}

// Patch 14 : tuiles de style (aperçus en CSS, .st-…) ; avec Bulle, ses couleurs ; sans le verre, ni « Fond » ni « Noir absolu ».
function renderStyles() {
  const box = $('#styles'), bu = $('#bulles');
  if (!box || !bu) return;
  if (!box.firstChild) box.innerHTML = STYLES.map(([k, n]) => '<button type="button" class="fond-t" data-act="style" data-t="' + k + '"><span class="fond-p st-p st-' + k + '" aria-hidden="true"><b></b><i></i><i></i><i></i></span><span>' + n + '</span></button>').join('');
  $$('[data-t]', box).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === APP.style)));
  const dk = isDark() ? 'd' : 'l';
  if (bu.dataset.dk !== dk || !bu.firstChild) {
    bu.dataset.dk = dk;
    bu.innerHTML = BULLES.map(b => '<button type="button" class="dot" data-act="bulle" data-bu="' + b[0] + '" style="background:' + (dk === 'd' ? b[3] : b[2]) + '" aria-label="' + b[1] + '">' + ico('check') + '</button>').join('');
  }
  $$('[data-bu]', bu).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bu === APP.bulle)));
  const show = APP.style === 'bulle';
  if (bu.hidden === show) { bu.hidden = !show; if (show) riseIn(bu); }
  $('#fond-card').hidden = $('#noir-row').hidden = !enVerre();
}

const ico = (id, cls) => '<svg class="i' + (cls ? ' ' + cls : '') + '"><use href="#i-' + id + '"/></svg>';
// Patch 8 : « ⋯ » dans la pilule du haut des écrans Mois et Année (effacer la période affichée).
const ER_MORE = '<button class="icon-btn" data-act="er-menu" aria-label="Plus d\'actions" aria-haspopup="listbox" aria-expanded="false">' + '<svg class="i"><use href="#i-more"/></svg></button>';
let ctxHtml = '';
function renderCtx() {
  const c = $('#ctx');
  let h;
  // Pilules en verre : le titre (avec ses flèches) et, dans une sous-page des réglages, le retour.
  if (S.view === 'mois') {
    h = '<div class="pill"><button class="icon-btn" data-act="prev-month" aria-label="Mois précédent">' + ico('left') + '</button><h1><button type="button" class="mtitle" data-act="month-cal" aria-haspopup="dialog" aria-expanded="' + (CAL.open ? 'true' : 'false') + '" aria-label="' + esc(cap(mLabel(S.month))) + ', ouvrir le calendrier du mois" data-court="' + esc(cap(mShort(S.month))) + '"><span>' + esc(cap(mLabel(S.month))) + '</span>' + '<i class="mt2" aria-hidden="true"><small data-c="' + esc(cap(mLabel(S.month))) + '"></small><b></b></i>' + '</button></h1><button class="icon-btn" data-act="next-month" aria-label="Mois suivant">' + ico('right') + '</button>' + ER_MORE + '</div>';
  } else if (S.view === 'annee') {
    h = '<div class="pill"><button class="icon-btn" data-act="prev-year" aria-label="Année précédente">' + ico('left') + '</button><h1><button type="button" class="mtitle" data-act="year-pick" aria-haspopup="dialog" aria-expanded="' + (YP.open ? 'true' : 'false') + '" aria-label="' + S.year + ', choisir une autre année">' + S.year + '</button></h1><button class="icon-btn" data-act="next-year" aria-label="Année suivante">' + ico('right') + '</button>' + ER_MORE + '</div>';
  } else if (S.view === 'reglages' && S.sub && !setWide()) {
    h = '<button class="pill back" data-act="sub-back" aria-label="Retour aux réglages">' + ico('left') + '</button><div class="pill solo"><h1>' + esc(SUBS[S.sub]) + '</h1></div>';
  } else {
    h = '<div class="pill solo"><h1>' + (S.view === 'fixes' ? 'Charges et revenus fixes' : 'Réglages') + '</h1></div>';
  }
  // Retour sur l'APK 152 : pilule inchangée = gardée (recréée, son verre passait une image sans réfraction).
  if (h !== ctxHtml) {
    // Patch 14 : la pilule de verre reste la même, seul ce qu'elle contient change (recréée, elle disparaissait un instant entre deux écrans).
    const p = c.lastElementChild; ctxHtml = h;
    if (p && p.matches('.pill:not(.back)')) {
      const t = document.createElement('template'); t.innerHTML = h; const n = t.content.lastElementChild, r = t.content.querySelector('.back'), r0 = c.querySelector('.back');
      p.classList.toggle('solo', n.classList.contains('solo')); p.replaceChildren(...n.childNodes); if (r0) r0.remove(); if (r) p.before(r);
    } else c.innerHTML = h;
  }
  mt2();
  // Patch 8 : menu « ⋯ » ouvert pendant un nouveau rendu : il reste calé sur le nouveau bouton.
  const mb = popOpen() && popBox();
  if (mb && mb.querySelector('.pop-list[aria-label="Plus d\'actions"]')) setPopAnchor($('#ctx [data-act="er-menu"]'));
  // Patch 4 : choix de l'année ouvert pendant un nouveau rendu (synchronisation) : la fenêtre reste calée sur la pilule.
  const yb = YP.open && popOpen() && popBox();
  if (yb && yb.querySelector('.cal-months [data-y]') && S.view === 'annee') setPopAnchor($('#ctx .mtitle'));
}

/* ----- catégories des dépenses (patch 6) ----- */
// Le libellé reste libre : la catégorie est devinée d'après lui (mots-clés), ou corrigée d'un toucher dans la fenêtre
// de la dépense. Seules les corrections sont écrites, une par libellé nettoyé : `categories/{clé}` = { cat, createdAt }.
// Liste fixe validée le 28/10/2026 (« une personne standard, auto-entrepreneur ou non ») ; « Pro » seulement pour un
// auto-entrepreneur. Pas de couleur par catégorie (règle « une couleur par type »), sauf dans l'anneau de l'Année (choix du propriétaire, patch 12).
const CATS = [['logement', 'Logement'], ['energie', 'Énergie'], ['courses', 'Courses'], ['transport', 'Transport'], ['abonnements', 'Abonnements'],
  ['assurances', 'Assurances'], ['sante', 'Santé'], ['loisirs', 'Loisirs'], ['achats', 'Achats'], ['famille', 'Famille'], ['banque', 'Banque et crédits'],
  ['impots', 'Impôts et URSSAF'], ['pro', 'Pro'], ['autres', 'Autres']];
// Sans prototype (patch 12) : « __proto__ » ou « constructor » dans une copie piégée n'est jamais pris pour une catégorie.
const CAT_LABEL = Object.assign(Object.create(null), Object.fromEntries(CATS));
// Mots-clés (sans accents, en minuscules, séparés par des virgules), dans l'ordre où ils sont essayés :
// « assurance auto » → Assurances et « crédit auto » → Banque et crédits, avant Transport.
const CAT_WORDS = [
  ['impots', 'urssaf, impot, taxe, tresor public, dgfip, amende, cfe, prelevement a la source, sip'],
  ['banque', 'credit, pret, emprunt, banque, frais bancaire, frais bancaires, agios, cotisation carte, commission, interets, cetelem, cofidis, sofinco, oney, floa, franfinance, echeance pret'],
  ['assurances', 'assurance, mutuelle, maif, macif, matmut, axa, allianz, groupama, mma, gmf, prevoyance, harmonie mutuelle, malakoff, april, olivier assurance, leocare, luko'],
  ['logement', 'loyer, location, charges copro, copropriete, syndic, habitation, foncia, nexity, hlm, opac, logement, appartement'],
  ['energie', 'edf, engie, gaz, electricite, eau, veolia, saur, totalenergies, total energies, ekwateur, fioul, enercoop, octopus, mint energie, ohm energie, plenitude, gdf, pellets, granules'],
  ['abonnements', 'netflix, spotify, deezer, disney, canal, prime video, amazon prime, youtube, apple music, icloud, google one, free mobile, freebox, sfr, orange, bouygues, sosh, red by sfr, b and you, forfait, internet, box internet, telephone, mobile, abonnement, game pass, playstation plus, ps plus, nintendo online, chatgpt, claude, microsoft, adobe, basic fit, fitness park, keep cool, salle de sport'],
  ['sante', 'pharmacie, medecin, docteur, dentiste, kine, kinesitherapeute, ophtalmo, opticien, optique, hopital, clinique, analyses, laboratoire, labo, sante, osteo, osteopathe, psy, orthodontiste, doctolib, infirmier'],
  ['transport', 'essence, gasoil, gazoil, gazole, carburant, plein, station service, esso, bp, shell, avia, peage, autoroute, sncf, train, bus, tram, metro, ratp, t2c, uber, taxi, blablacar, parking, stationnement, garage, controle technique, vidange, pneu, norauto, feu vert, midas, speedy, voiture, moto, permis'],
  ['courses', 'courses, supermarche, carrefour, leclerc, auchan, intermarche, lidl, aldi, casino, monoprix, franprix, super u, hyper u, systeme u, netto, leader price, grand frais, picard, boulangerie, boucherie, marche, primeur, biocoop, epicerie, drive, alimentation'],
  ['loisirs', 'restaurant, restau, resto, cinema, cine, concert, bar, cafe, mcdo, mcdonald, mcdonalds, burger king, kfc, quick, pizza, sushi, kebab, uber eats, deliveroo, just eat, sortie, vacances, voyage, hotel, airbnb, booking, steam, jeu, jeux, sport, musee, parc, bowling, piscine, livre, loisir, cadeau, anniversaire'],
  ['achats', 'amazon, cdiscount, fnac, darty, boulanger, ikea, leroy merlin, castorama, brico, bricolage, decathlon, zara, kiabi, primark, vetement, chaussures, aliexpress, temu, shein, vinted, leboncoin, achat, action, gifi, electromenager, meuble'],
  ['famille', 'creche, nounou, ecole, cantine, garderie, enfant, pension alimentaire, argent de poche, babysitter, baby sitting, veterinaire, veto, animaux, croquettes, periscolaire, colonie, famille'],
  ['pro', 'materiel, outillage, outil, fournitures, comptable, expert comptable, rexel, sonepar, cged, yesss, legrand, schneider, chantier, pro, professionnel, frais pro'],
].map(([k, w]) => {
  // Mots composés d'abord (« prime video » avant « prime ») ; pluriel en -s ou -x accepté.
  const list = w.split(',').map(x => x.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  return [k, new RegExp(' (' + list.join('|') + ')(s|x)? ')];
});
// Clé d'une correction : libellé en minuscules, sans accents, chiffres ni « / » (identifiant Firestore valide).
const catKey = label => { const k = fold(label).replace(/[^a-z' -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); return k && !/^__.*__$/.test(k) ? k : null; };
const CAT_GUESS = new Map();
function guessCat(label) {
  const w = ' ' + fold(label).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const pro = isPro(), ck = w + (pro ? '1' : '0');
  if (CAT_GUESS.has(ck)) return CAT_GUESS.get(ck);
  let c = 'autres';
  for (const [k, re] of CAT_WORDS) if ((k !== 'pro' || pro) && re.test(w)) { c = k; break; }
  if (CAT_GUESS.size > 2000) CAT_GUESS.clear();
  CAT_GUESS.set(ck, c);
  return c;
}
let catMapSrc = null, catMap = new Map();
// Catégorie retenue pour ce libellé : la correction notée, sinon celle devinée.
function catFor(label) {
  if (catMapSrc !== S.categories) { catMapSrc = S.categories; catMap = new Map(S.categories.filter(x => CAT_LABEL[x.cat]).map(x => [x.id, x.cat])); }
  const k = catKey(label), c = k && catMap.get(k);
  return c && (c !== 'pro' || isPro()) ? c : guessCat(label);
}
// Patch 10 : une dette va dans « Banque et crédits » (« Crédit voiture » n'est pas du transport), sauf correction notée pour ce libellé.
const catDette = label => { catFor(label); const k = catKey(label), c = k && catMap.get(k); return c && (c !== 'pro' || isPro()) ? c : 'banque'; };
const isDette = it => it.kind === 'det' || it.kind === 'detv';
const catOf = it => (it && it.type !== 'revenu' && it.label ? (isDette(it) ? catDette(it.label) : catFor(it.label)) : null);
// Nom de la catégorie sous le libellé, sauf si c'est le même mot (« Courses » sous « Courses »).
const catTxt = it => { const k = catOf(it), t = k ? CAT_LABEL[k] : null; return t && fold(t) !== fold(it.label) ? t : null; };
const catOptions = () => CATS.filter(([k]) => k !== 'pro' || isPro()).map(([v, label]) => ({ v, label }));

/* ----- lignes d'opérations ----- */
const ROW_ACT = { entry: 'edit-entry', rec: 'edit-rec', per: 'edit-per', ep: 'edit-ep', auto: 'edit-per', heb: 'edit-heb', det: 'dette-open', detv: 'dette-open' };
const OP_LABEL = { depot: 'mis de côté', retrait: 'repris', solde: 'solde' }; // patch 5 (point 18) : un seul mot « Solde »
function rowHtml(it, rate, extraCls) {
  const isEp = it.kind === 'ep' || it.kind === 'auto';
  const isRev = !isEp && it.type === 'revenu';
  const meta = [];
  if (it.kind === 'entry' || it.kind === 'ep' || it.kind === 'detv') meta.push(dLabel(it.date));
  if (it.kind === 'detv') meta.push('payé en plus');
  if (it.kind === 'per') meta.push(FREQ_LABEL[it.freq]);
  if (it.kind === 'heb') meta.push('chaque ' + WDAYS[it.wday - 1] + (it.n > 1 ? ' · ' + it.n + ' fois' : ''));
  if (it.kind === 'ep') meta.push(OP_LABEL[it.op] || '');
  if (it.kind === 'auto') meta.push('versement automatique');
  if (isRev && isPro()) meta.push(it.urssaf ? 'URSSAF ' + MINUS + eur(it.amount * (foyer().propre ? rateIt(it, +(it.date || S.month).slice(0, 4)) : rate) / 100) : 'sans URSSAF');
  // Patch 5 (point 10) : plus d'étiquette « fixe » dans les groupes « Charges fixes » / « Revenus fixes » (le titre le
  // dit), mais le jour où il passe ; ailleurs (bulle du jour du calendrier) l'étiquette reste.
  const inGroup = extraCls === 'in-fixed';
  if (inGroup && (it.kind === 'rec' || it.kind === 'per' || it.kind === 'det')) { const j = it.kind === 'det' ? +it.date.slice(8, 10) : jourOf(it.id) || 1; meta.unshift('le ' + (j === 1 ? '1er' : j)); }
  const isFix = it.kind === 'rec' || it.kind === 'per' || it.kind === 'heb' || it.kind === 'det';
  const tag = isFix && !inGroup ? '<span class="tag">fixe</span>' : '';
  // Patch 6 : catégorie de la dépense (devinée d'après le libellé, ou corrigée), en petit sous le libellé.
  const cat = !isEp && !isRev ? catTxt(it) : null;
  const back = isEp && it.op === 'retrait';
  const sign = isEp ? (it.op === 'solde' ? '' : back ? '+' : MINUS) : isRev ? '+' : MINUS;
  // Patch 4 : icône aux couleurs choisies (comme les pastilles du calendrier) : revenus, revenus sans URSSAF,
  // dépenses, fixes et épargne ; la flèche garde le sens (rentrée ou sortie).
  // Patch 5 (points 11 et 14) : chaque type garde sa couleur partout (icône et montant) ; un revenu fixe a la
  // couleur des revenus, l'orange des Fixes ne sert qu'aux charges fixes ; le vert ne sert plus qu'au Reste.
  const fixe = !isRev && isFix;
  const icCls = isEp ? 'ep' : isRev ? (isPro() && !it.urssaf ? 'aut' : 'in') : isDette(it) ? 'dt' : fixe ? 'fix' : 'out';
  const ic = '<span class="row-ico ' + icCls + '">' + ico(isEp ? 'epargne' : isRev ? 'in' : isDette(it) ? 'calc' : 'out') + quiBadge(it) + '</span>';
  return '<button class="row' + (extraCls ? ' ' + extraCls : '') + '" data-act="' + ROW_ACT[it.kind] + '" data-id="' + esc(it.id) + '">' + ic +
    '<span class="row-main"><span class="row-label">' + elib(it.label) + tag + '</span>' +
    (meta.length || cat ? '<span class="row-meta">' + (cat ? '<span class="cat">' + esc(cat) + '</span>' + (meta.length ? ' · ' : '') : '') + esc(meta.filter(Boolean).join(' · ')) + '</span>' : '') + '</span>' +
    '<span class="row-amt' + (isEp ? ' ep' : isRev ? ' ' + icCls : '') + '">' + sign + eur(it.amount) + '</span></button>';
}
const byDate = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);

/* ----- vue Mois ----- */
let heroVal = null;
// Patch 17 : l'œil, à côté du gros chiffre (Mois : dans index.html ; Année : redessiné avec le montant).
const oeil = () => '<button type="button" class="oeil" data-act="masque" aria-pressed="' + MASQUE.on + '" aria-label="' + (MASQUE.on ? 'Montrer' : 'Masquer') + ' les montants">' + ico(MASQUE.on ? 'oeil-non' : 'oeil') + '</button>';
function masquer(on) {
  MASQUE.on = on; lsSet('pf-masque', on ? '1' : '0'); ROLL.clear();
  fondu(() => { heroVal = null; render(); }); // même fondu que les réglages d'apparence ; les montants ne défilent pas
}
// Nombre de caractères du gros chiffre (`--n`) : au-delà d'une dizaine, il rétrécit au lieu de sortir de sa colonne.
const fitBig = (el, ...vs) => { if (el) el.style.setProperty('--n', Math.max(...vs.map(v => eur(v).length))); };
// Montant masqué sur l'écran de Calculette : ses chiffres à barres ne savent faire que des tirets.
const enLcd = t => (APP.style === 'calculette' ? t.replace(POINTS, '-----') : t), grosEur = v => (MASQUE.on ? enLcd(eur(v)) : eur(v));
// Refonte du verre : les centimes en petit (même texte pour le lecteur d'écran).
function poseMontant(el, t) {
  if (MASQUE.on) t = enLcd(t);
  const i = document.documentElement.hasAttribute('data-look') ? t.indexOf(',') : -1;
  const k = i + '|' + t; if (el._pm === k && el.textContent === t) return; el._pm = k; el._txt = t; // déjà affiché : on n'y touche pas
  if (i < 0) { el.textContent = t; return; }
  const s = document.createElement('small'); s.textContent = t.slice(i); el.replaceChildren(t.slice(0, i), s);
}
// Montant rangé dans la pilule du haut quand on défile.
function mt2() { const b = $('#ctx .mt2 b'); if (!b || heroVal == null) return; fitBig(b, heroVal); b.dataset.c = eur(heroVal); b.className = $('#hero-amount').className.replace(/big|mv-\S+/g, '').trim(); }
function setHero(v) { poseHero(v); mt2(); }
function poseHero(v) {
  const el = $('#hero-amount');
  fitBig(el, v, heroVal || 0);
  if (heroVal == null || !motionOK() || heroVal === v || $('#v-mois').hidden) { poseMontant(el, eur(v)); heroVal = v; return; }
  const from = heroVal; heroVal = v; fitBig(el, v);
  if (!chiffres(el, eur(from), eur(v), v > from ? 1 : -1, poseMontant)) poseMontant(el, eur(v));
}
// Dépenses jusqu'au jour J inclus d'un mois : fixes en entier (comptés dès le début du mois) + opérations datées
// jusqu'à ce jour. Sert à comparer le mois en cours au mois d'avant « à date égale » (patch 3).
function depUntil(d, day) {
  let t = 0;
  for (const it of d.items) {
    if (it.type === 'revenu') continue;
    if ((it.kind === 'entry' || it.kind === 'detv') && +String(it.date || '').slice(8, 10) > day) continue;
    t += Number(it.amount) || 0;
  }
  return r2(t);
}
// Patch 5 : sous le gros chiffre, seulement ce qui ne se voit pas ailleurs. « Par jour » est dans la carte Fin du
// mois (un seul montant disponible), la comparaison avec le mois d'avant sous la ligne Dépenses du calcul.
function heroSubHtml(d, m) {
  if (m > CUR) return '<span>Seulement tes fixes et ce que tu as déjà noté pour ce mois.</span>';
  // Patch 3 : le message dit la vraie raison (l'épargne peut faire passer le mois en négatif sans dépenser trop).
  if (m === CUR && d.reste < 0) {
    return '<span>' + (d.ep > 0 && r2(d.net - d.dep) >= 0 ? 'Avec ce que tu as mis de côté, il manque <b>' + esc(eur(-d.reste)) + '</b> ce mois-ci'
      : 'Tes dépenses dépassent tes revenus ce mois-ci') + '</span>';
  }
  return '';
}
// Sous la ligne Dépenses du calcul : « +12 % par rapport au 23 septembre » (vide pour un mois à venir, si le mois
// d'avant n'est pas chargé ou sans dépenses).
function cmpPart(d, m) {
  const pm = addM(m, -1);
  if (m <= CUR && entCovered(pm)) { // le mois d'avant doit être chargé pour comparer
    const p = monthData(pm), mo = MONTHS[pYM(pm).m - 1];
    // Mois en cours : comparaison à date égale (« par rapport au 23 septembre »), sinon mois entiers.
    let a = d.dep, b = p.dep, ref = 'à ' + mo;
    if (m === CUR) {
      const day = NOW.getDate(), pd = Math.min(day, new Date(pYM(pm).y, pYM(pm).m, 0).getDate());
      a = depUntil(d, day); b = depUntil(p, pd); ref = 'au ' + (pd === 1 ? '1er' : pd) + ' ' + mo;
    }
    if (b > 0 && a > 0) {
      const pct = Math.round((a - b) / b * 100);
      return pct === 0 ? 'comme ' + (m === CUR ? 'au ' + ref.slice(3) : 'en ' + mo)
        : '<span class="' + (pct > 0 ? 'up' : 'down') + '">' + (pct > 0 ? '+' : MINUS) + Math.abs(pct) + ' %</span> par rapport ' + ref;
    }
  }
  return '';
}
// Sous le gros chiffre, avec un solde noté : une seule ligne « Solde du 20 octobre : X € · Mettre à jour » ;
// le point le plus bas seulement en alerte (compte qui passe sous 0).
function soldeSubHtml(sv, d, m) {
  const parts = [], end = m + '-' + pad(dimOf(m));
  // Patch 4 (retour sur l'APK 65) : le montant noté porte sa date (« Solde du 23 octobre »), pas « Aujourd'hui ».
  const L = sv.L, noted = r2(Number(L.montant) || 0), notedToday = L.date === TODAY;
  parts.push((notedToday ? 'Solde d\'aujourd\'hui' : 'Solde du ' + dShort(L.date) + (L.date.slice(0, 4) !== TODAY.slice(0, 4) ? ' ' + L.date.slice(0, 4) : '')) +
    ' : <b' + (noted < 0 ? ' class="neg"' : '') + '>' + esc(eur(noted)) + '</b>' +
    (S.readOnly ? '' : ' · <button type="button" class="link sm" data-act="solde-open">Mettre à jour</button>'));
  if (sv.today !== null && sv.today < 0) parts.push('<span class="warn">Ton compte est à découvert aujourd\'hui</span>');
  else if (sv.firstNeg) parts.push('<span class="warn">Attention : ton compte passerait sous 0 le ' + esc(dShort(sv.firstNeg)) + '</span>');
  if (sv.low !== null && sv.low < 0 && sv.lowDate !== end && sv.low < sv.end) parts.push('Point le plus bas : <b class="neg">' + esc(eur(sv.low)) + '</b> le ' + esc(dShort(sv.lowDate)));
  return parts.map(p => '<span>' + p + '</span>').join('');
}
function soldeLinkHtml(m) {
  if (m !== CUR || S.readOnly) return '';
  const L = lastSolde();
  // Patch 4 : solde trop ancien (avant octobre de l'an dernier, opérations plus chargées) : la prévision ne s'affiche
  // plus plutôt que d'être fausse ; on le dit.
  const lost = L && ready() && !soldeView(m);
  return '<span><button type="button" class="link sm" data-act="solde-open">' + (lost ? 'Note ton solde pour voir la prévision de ton compte' : L ? 'Mettre à jour mon solde' : 'Noter ce que tu as sur ton compte') + '</button></span>';
}

/* ----- petit ⓘ (patch 5) ----- */
// Pastille ronde à la couleur d'accentuation ; une seule bulle ouverte à la fois (S.info = { k, t0, dur }).
// La bulle se ferme seule après le temps de lecture (2,5 s + 0,35 s par mot, entre 6 et 12 s) ; une fine ligne
// en bas se vide pendant ce temps (immobile avec « Effets réduits », mais la bulle se ferme quand même).
// Toucher la bulle la ferme ; retoucher le ⓘ permet de relire. Un nouveau rendu (synchronisation) garde la bulle
// ouverte sans relancer le compte à rebours. Même composant pour tous les ⓘ.
let infoTimer = 0;
const infoOpen = k => !!(S.info && S.info.k === k);
const infoBtn = (k, label) => '<button type="button" class="cinfo" data-act="info" data-k="' + esc(k) + '" aria-expanded="' + infoOpen(k) + '" aria-label="Explication : ' + esc(label) + '">' + ico('i') + '</button>';
// `text` peut être une fonction : la phrase n'est calculée que si la bulle est ouverte.
const infoBubble = (k, text) => (infoOpen(k) ? '<p class="cexp" data-act="info-close" data-k="' + esc(k) + '">' + esc(typeof text === 'function' ? text() : text) + '<i class="cexp-t" aria-hidden="true"></i></p>' : '');
const infoDur = text => Math.min(12000, Math.max(6000, 2500 + 350 * String(text).trim().split(/\s+/).filter(Boolean).length));
function toggleInfo(k) {
  const again = infoOpen(k);
  // Patch 6 : retoucher le ⓘ ouvert ou en ouvrir un autre ferme la bulle avec le même fondu que le minuteur et le
  // toucher (plus de fermeture sèche) ; la nouvelle bulle s'ouvre une fois l'ancienne partie.
  const out = closeInfo(false);
  if (again) return;
  const go = () => { if (S.info) return; S.info = { k, t0: 0, dur: 0 }; render(); }; // armInfo() : à la fin du rendu (Mois, Année)
  if (out) out.then(go, go); else go();
}
// Après chaque rendu : démarre le compte à rebours d'une bulle qui vient de s'ouvrir, ou reprend sa ligne là où
// elle en était ; ferme si la bulle n'est plus à l'écran.
function armInfo() {
  if (!S.info) return;
  const el = $$('.cexp[data-k]').find(p => p.dataset.k === S.info.k);
  if (!el) { closeInfo(true); return; }
  const now = performance.now();
  if (!S.info.t0) {
    S.info.t0 = now; S.info.dur = infoDur(el.textContent);
    clearTimeout(infoTimer); infoTimer = setTimeout(() => closeInfo(false), S.info.dur);
    riseIn(el);
  }
  const rem = Math.max(0, S.info.t0 + S.info.dur - now);
  anim($('.cexp-t', el), [{ transform: 'scaleX(' + (rem / S.info.dur).toFixed(4) + ')' }, { transform: 'scaleX(0)' }], { duration: rem, easing: 'linear', fill: 'forwards' });
}
// Ferme la bulle ouverte sans tout redessiner ; `silent` = sans fondu (changement d'écran ou de mois, où tout le
// contenu glisse). Renvoie une promesse tenue à la fin du fondu (null sans fondu).
function closeInfo(silent) {
  clearTimeout(infoTimer);
  if (!S.info) return null;
  S.info = null;
  $$('.cinfo[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  const outs = [];
  $$('.cexp[data-k]').forEach(el => {
    const a = silent ? null : anim(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 200, easing: EASE_IN, fill: 'forwards' });
    if (!a) { el.remove(); return; }
    outs.push(a.finished.then(() => el.remove(), () => el.remove()));
  });
  return outs.length ? Promise.all(outs) : null;
}
// Explication d'une ligne de la cascade (petit ⓘ, patch 3) : une phrase simple, avec les vrais chiffres du mois.
function casInfoText(k, d, pro) {
  const u = pro && S.settings ? urssafPeriod(d.m) : null;
  const dl = u ? u.dl.getDate() + ' ' + MONTHS[u.dl.getMonth()] : '';
  const pay = u && u.pay && u.pay.payee ? u.pay : null;
  const T = {
    brut: 'Ce que tu as facturé ce mois-ci, avant l\'URSSAF : seulement les revenus marqués « soumis à l\'URSSAF ».',
    urssaf: pay ? (isQuarterly() ? 'Ta part de l\'URSSAF du trimestre réellement payée (' + eur(pay.montant) + ' le ' + dShort(pay.date) + '), répartie selon ce que tu as facturé chaque mois. L\'estimation était de ' + eur(d.urssafEst) + ' pour ce mois.'
      : 'Le montant que tu as réellement payé le ' + dShort(pay.date) + '. L\'estimation' + (d.mixte ? '' : ' à ' + pctf(d.rate)) + ' était de ' + eur(d.urssafEst) + '.')
      : 'Ta part URSSAF sur ce chiffre d\'affaires (' + (d.mixte ? 'chacun à son taux' : pctf(d.rate) + (d.vl ? ', impôt compris' : '')) + '). Elle est retirée dès maintenant, alors qu\'elle se paie' + (dl ? ' d\'ici le ' + dl : ' plus tard') + '.',
    autres: 'Ce que tu as reçu sans URSSAF : CAF, France Travail, pension, remboursements…',
    net: pro ? 'Ce qui te reste de tes revenus une fois l\'URSSAF retirée.' : 'Tout ce qui est rentré ce mois-ci : ce que tu as noté et tes revenus fixes.',
    dep: 'Tout ce qui est sorti ce mois-ci : tes dépenses notées et tes charges fixes.',
    ep: d.ep < 0 ? 'Ce que tu as repris de ton épargne ce mois-ci, moins ce que tu as mis de côté : cet argent revient dans ton mois.'
      : 'Ce que tu as mis de côté ce mois-ci, moins ce que tu as repris : cet argent n\'est plus disponible pour le mois.',
    reste: d.reste < 0 ? 'Ce qu\'il manque pour finir le mois : tes dépenses et ton épargne dépassent tes revenus nets.'
      : 'Ce qu\'il te reste une fois tout retiré : revenus nets, moins dépenses, moins épargne.',
  };
  return T[k] || '';
}
function cascadeHtml(d, ok, pro, on) {
  const apresDep = r2(d.net - d.dep);
  // Profil auto-entrepreneur : « Revenus bruts » = revenus soumis à l'URSSAF seulement (d.base), pour que le %
  // se lise sur la bonne somme ; les revenus sans URSSAF ont leur propre ligne (patch 3). Calculs inchangés.
  const autres = pro ? r2(d.brut - d.base) : 0;
  const lo = Math.min(0, apresDep, d.reste), hi = Math.max(pro ? d.base : d.brut, d.net, 0);
  const X = v => (hi - lo > 0 ? (v - lo) / (hi - lo) * 100 : 0);
  const bar = (cls, a, b) => {
    const x1 = X(Math.min(a, b)), x2 = X(Math.max(a, b));
    return '<span class="cb">' + (lo < 0 ? '<span class="zero" style="left:' + X(0).toFixed(2) + '%"></span>' : '') +
      (x2 - x1 > 0.01 ? '<i class="' + cls + '" style="left:' + x1.toFixed(2) + '%;width:' + (x2 - x1).toFixed(2) + '%"></i>' : '') + '</span>';
  };
  const rows = [];
  const R = (op, sw, label, v, b, k, cls, note, extra) => rows.push({ op, sw, label, v, b, k, cls, note, extra });
  if (pro) {
    const apresU = r2(d.base - d.urssaf);
    R('', 's-brut', 'Revenus bruts', d.base, bar('s-brut', 0, d.base), 'brut');
    // Patch 4 : montant réellement payé (noté avec « URSSAF payée ? ») à la place de l'estimation.
    R(MINUS, 's-urssaf', d.urssafReel || d.mixte ? 'URSSAF' : 'URSSAF (' + pctf(d.rate) + ')', d.urssaf, bar('s-urssaf', apresU, d.base), 'urssaf', '', d.urssafReel ? (isQuarterly() ? 'part du montant réel' : 'montant réel') : '');
    if (autres > 0) R('+', 's-autres', 'Autres revenus', autres, bar('s-autres', apresU, d.net), 'autres', '', 'sans URSSAF');
    R('=', 's-net', 'Revenus nets', d.net, bar('s-net', 0, d.net), 'net', 'sub');
  } else R('', 's-net', 'Revenus', d.brut, bar('s-net', 0, d.brut), 'net');
  // Patch 3 : la ligne dit la part des fixes (la liste dessous ne montre que les dépenses ponctuelles).
  const fixDep = sumOf(d.recs.concat(d.pers, d.hebs, d.dets).filter(i => i.type !== 'revenu'));
  // Patch 5 : la comparaison avec le mois d'avant (avant sous le gros chiffre) passe sous cette ligne.
  const cmp = ok ? cmpPart(d, d.m) : '';
  R(MINUS, 's-dep', 'Dépenses', d.dep, bar('s-dep', apresDep, d.net), 'dep', '', fixDep > 0 ? 'dont ' + eur(fixDep) + ' de fixes' : '', cmp ? '<small class="cmp">' + cmp + '</small>' : '');
  if (on) R(d.ep < 0 ? '+' : MINUS, 's-ep', d.ep < 0 ? 'Épargne reprise' : 'Épargne', Math.abs(d.ep), bar('s-ep', d.reste, apresDep), 'ep');
  const neg = d.reste < 0;
  R('=', neg ? 's-manque' : 's-reste', neg ? 'Il manque' : 'Reste', Math.abs(d.reste), bar(neg ? 's-manque' : 's-reste', 0, d.reste), 'reste', 'tot');
  // Patch 5 : nouveau ⓘ (pastille à la couleur d'accentuation, bulle qui se ferme seule).
  return rows.map(r => '<div' + (r.cls ? ' class="' + r.cls + '"' : '') + '><dt><span class="op">' + (r.op || '&nbsp;') + '</span><i class="sw ' + r.sw + '"></i>' +
      '<span class="cl">' + elib(r.label) + (r.note && ok ? '<small>' + esc(r.note) + '</small>' : '') + (r.extra || '') + '</span>' +
      infoBtn(r.k, r.label) + '</dt>' +
      '<dd>' + (ok ? eur(r.v) : '…') + '</dd>' + (ok ? r.b : '') +
      (ok ? infoBubble(r.k, () => casInfoText(r.k, d, pro)) : '') + '</div>').join('');
}
function renderMois() {
  const m = S.month, ok = ready(), d = monthData(m), pro = isPro(), on = epOn();
  const bt = $('#back-today');
  bt.hidden = m === CUR; bt.textContent = 'Revenir à ' + MONTHS[pYM(CUR).m - 1];
  const amt = $('#hero-amount'), fut = m > CUR;
  // Patch 3 : avec un solde noté, le mois en cours affiche « Prévu sur ton compte le 31 » (le reste du mois
  // reste dans la cascade). Mois à venir : une prévision (fixes et opérations déjà notées), en gris.
  // Patch 3 : un interrupteur permet de compter le solde noté ou non (estimation), propre à l'appareil.
  const useCompte = lsGet('pf-vue-compte') !== '0';
  const anyView = ok && m >= CUR ? soldeView(m) : null;
  const hm = $('#hero-mode');
  hm.hidden = !anyView;
  if (anyView) { $$('button', hm).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === 'compte') === useCompte))); segInit(hm); }
  const sv = useCompte && m === CUR ? anyView : null;
  // Patch 5 : mois à venir, le gros chiffre suit aussi l'interrupteur (« Prévu sur ton compte le 30 novembre »,
  // en gris) ; le reste du mois reste dans le calcul.
  const fv = useCompte && fut ? anyView : null;
  if (sv) {
    $('#hero-label').textContent = 'Prévu sur ton compte le ' + dShort(m + '-' + pad(dimOf(m)));
    amt.className = 'big' + (sv.end < 0 ? ' neg' : ' pos');
    setHero(sv.end);
    pose($('#hero-sub'), soldeSubHtml(sv, d, m));
  } else if (fv) {
    $('#hero-label').textContent = 'Prévu sur ton compte le ' + dShort(m + '-' + pad(dimOf(m)));
    amt.className = 'big fut';
    setHero(fv.end);
    pose($('#hero-sub'), heroSubHtml(d, m));
  } else {
    $('#hero-label').textContent = fut ? 'Prévu pour ' + MONTHS[pYM(m).m - 1] : 'Reste du mois';
    amt.className = 'big' + (ok ? (fut ? ' fut' : d.reste < 0 ? ' neg' : ' pos') : '');
    if (ok) setHero(d.reste); else { amt.textContent = '…'; heroVal = null; }
    pose($('#hero-sub'), ok ? heroSubHtml(d, m) + soldeLinkHtml(m) : '<span>Chargement…</span>');
  }
  pose($('#hero-oeil'), oeil()); // patch 17
  renderCascade(m, d, ok, pro, on); // patch 12 : cascade, ou face à l'an dernier
  renderParts($('#pc-card'), m, ok ? partsDuMois(m) : null, ok); // patch 13
  EV.carte(m, ok); // patch 17
  // Patch 4 : l'offre d'épargne perd son « Nouveau » au bout d'un mois, puis se range après quelques ouvertures
  // (le choix reste dans Réglages → Mon compte).
  const eo = epOffer();
  $('#ep-offer').hidden = !(ok && S.settings.epargne === null && !on && !S.readOnly && eo.show);
  $('#ep-offer-title').textContent = eo.fresh ? 'Nouveau : suis ton épargne' : 'Suis ton épargne';
  // Patch 4 : « URSSAF payée ? » et carte « Fin du mois » (objectif, épargne possible).
  // Patch 5 : un seul bloc URSSAF (la ligne du mois et la question « payée ? »).
  if (pro) { renderUrssaf(m, ok); renderUrsAsk(ok); } else $('#urs-ask').hidden = true;
  renderFinCard(m, d, useCompte && m === CUR ? anyView : null, ok);
  if (on) renderEpCard(d, ok);
  renderDetteCard(m, ok);
  renderRepere(m, ok); renderBudgetCard(m, d, ok); renderNote(m, ok); // patch 12
  refreshMonthCal();

  const lists = $('#lists');
  if (!ok) { pose(lists, '<p class="empty">Chargement…</p>'); armInfo(); return; }
  // Patch 3 : revenus et dépenses fixes rangés pareil, à part dans une ligne repliable ; les listes du mois ne
  // montrent que ce qui a été noté à la main (« ponctuels »).
  const revs = d.ents.filter(i => i.type === 'revenu').sort(byDate);
  const revR = d.recs.concat(d.pers, d.hebs).filter(i => i.type === 'revenu').sort((a, b) => b.amount - a.amount);
  const depE = d.ents.filter(i => i.type !== 'revenu').concat(d.detv).sort(byDate);
  const depR = d.recs.concat(d.pers, d.hebs, d.dets).filter(i => i.type !== 'revenu').sort((a, b) => b.amount - a.amount);
  const epI = d.eps.concat(d.autos).sort(byDate);
  let h = '';
  h += '<section class="group"><div class="group-head"><h3>Revenus ponctuels</h3><span class="sum">' + (revs.length ? '+' + eur(sumOf(revs)) : '') + '</span></div>' +
    (revs.length ? revs.map(i => rowHtml(i, d.rate)).join('') : '<p class="empty">' + (revR.length ? 'Aucun autre revenu noté pour ' + esc(mLabel(m)) + '.' : 'Aucun revenu noté pour ' + esc(mLabel(m)) + '. Ajoute-le avec <b>+</b> puis « Revenu ».') + '</p>') + '</section>';
  if (revR.length) {
    h += '<section class="group"><button class="group-head" data-act="toggle-fixed-rev" aria-expanded="' + S.showFixedRev + '"><span class="gh-left">' + ico('right', 'chev') + '<span class="h3">Revenus fixes · ' + revR.length + '</span></span><span class="sum">+' + eur(sumOf(revR)) + '</span></button>' +
      (S.showFixedRev ? revR.map(i => rowHtml(i, d.rate, 'in-fixed')).join('') : '') + '</section>';
  }
  h += '<section class="group"><div class="group-head"><h3>Dépenses ponctuelles</h3><span class="gh-tools">' +
    (depE.length > 1 ? '<button class="toggle-mini" data-act="group-toggle" aria-pressed="' + S.grouped + '" title="Regrouper par libellé" aria-label="' + (S.grouped ? 'Triées par libellé' : 'Triées par date') + '">' + ico(S.grouped ? 'group' : 'list') + '<span class="tm-t">' + (S.grouped ? 'Par libellé' : 'Par date') + '</span></button>' : '') +
    '<span class="sum">' + (depE.length ? MINUS + eur(sumOf(depE)) : '') + '</span></span></div>' +
    (depE.length ? (S.grouped ? groupedHtml(depE, d.rate) : depE.map(i => rowHtml(i, d.rate)).join('')) : '<p class="empty">Aucune dépense notée. Ajoute-la avec <b>+</b> : tu écris toi-même à quoi elle correspond.</p>') + '</section>';
  if (depR.length) {
    h += '<section class="group"><button class="group-head" data-act="toggle-fixed" aria-expanded="' + S.showFixed + '"><span class="gh-left">' + ico('right', 'chev') + '<span class="h3">Charges fixes · ' + depR.length + '</span></span><span class="sum">' + MINUS + eur(sumOf(depR)) + '</span></button>' +
      (S.showFixed ? depR.map(i => rowHtml(i, d.rate, 'in-fixed')).join('') : '') + '</section>';
  }
  // Patch 5 : le total des comptes n'est plus répété ici (il est en grand dans la carte Épargne).
  if (on && epI.length) {
    h += '<section class="group"><div class="group-head"><h3>Épargne du mois</h3><span class="sum">' + (d.ep ? (d.ep > 0 ? MINUS : '+') + eur(Math.abs(d.ep)) : '') + '</span></div>' +
      epI.map(i => rowHtml(i, d.rate)).join('') + '</section>';
  }
  pose(lists, h);
  armInfo();
}
// Dépenses regroupées par libellé : « Courses ×2 · 405 € », touchées = détail.
function groupedHtml(items, rate) {
  const map = new Map();
  for (const it of items) { const k = norm(it.label); const g = map.get(k) || { k, label: it.label, items: [] }; g.items.push(it); map.set(k, g); }
  return Array.from(map.values()).sort((a, b) => sumOf(b.items) - sumOf(a.items)).map(g => {
    if (g.items.length === 1) return rowHtml(g.items[0], rate);
    const open = S.openGroups.has(g.k);
    return '<button class="row" data-act="grp-open" data-k="' + esc(g.k) + '" aria-expanded="' + open + '"><span class="row-ico">' + ico('group') + '</span><span class="row-main"><span class="row-label">' + elib(g.label) + ' <span class="tag">×' + g.items.length + '</span></span>' +
      '<span class="row-meta">dernière le ' + esc(dLabel(g.items[0].date)) + '</span></span><span class="row-amt">' + MINUS + eur(sumOf(g.items)) + '</span></button>' +
      (open ? g.items.map(i => rowHtml(i, rate, 'child')).join('') : '');
  }).join('');
}
// Patch 5 : un seul bloc URSSAF sous les boutons d'ajout : « URSSAF d'octobre · 583 € · À payer d'ici le
// 30 novembre », dépliable (« Je l'ai payée », simulateur). Caché pour un mois à venir sans rien à payer.
function renderUrssaf(m, ok) {
  const u = urssafPeriod(m), today0 = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
  const paid = !!(u.pay && u.pay.payee);
  const past = u.dl < today0, soon = !paid && !past && u.total > 0 && (u.dl - NOW) < 15 * 864e5;
  const started = (isQuarterly() ? quarterMonths(m)[0] : m) <= CUR;
  const block = $('#urssaf-block');
  block.hidden = ok && !started && !(u.total > 0);
  block.classList.toggle('late', soon);
  const dlTxt = u.dl.getDate() + ' ' + MONTHS[u.dl.getMonth()] + ' ' + u.dl.getFullYear();
  const line = $('#urssaf-line');
  pose(line, '<span class="offer-ico urs">' + ico('calc') + '</span><span class="t"><span class="t1"><b class="ut">' + esc(u.title) + '</b><b class="ua">' + (ok ? eur(u.total) : '…') + '</b></span>' +
    '<span class="t2">' + (u.sub ? esc(u.sub) + ' · ' : '') + (paid ? 'Payée le ' + esc(dShort(u.pay.date)) : past ? 'Échéance passée' : (u.total > 0 ? 'À payer' : 'À déclarer') + ' d\'ici le ' + esc(u.dl.getDate() + ' ' + MONTHS[u.dl.getMonth()])) + '</span></span>' + ico('down', 'chev'));
  line.setAttribute('aria-expanded', String(S.ucOpen));
  $('#urssaf-card').hidden = !S.ucOpen;
  if (!S.ucOpen) return;
  // Patch 4 : payée (date et montant réels, à modifier), ou bouton pour la noter payée. Patch 5 : le montant est
  // déjà sur la ligne juste au-dessus, il n'est plus répété en grand.
  const est = r2(u.est) !== r2(u.total) ? ' (estimation : ' + eur(u.est) + ')' : '';
  pose($('#uc-info'),
    '<p class="hint">' + (ok ? (paid ? 'Montant réellement payé' + esc(est) : u.base > 0 ? 'Sur ' + eur(u.base) + " de chiffre d'affaires" + (u.rate != null ? ' à ' + pctf(u.rate) : '') : "Aucun chiffre d'affaires noté pour cette période.") : '') + '</p>' +
    (paid ? '<p class="uc-due">Payée le ' + esc(dShort(u.pay.date) + ' ' + u.pay.date.slice(0, 4)) + '</p>'
      : '<p class="uc-due' + (soon ? ' late' : '') + '">' + (past ? 'Échéance passée : ' : 'À déclarer et payer au plus tard le ') + esc(dlTxt) + '</p>') +
    // Seulement pour une période déjà commencée (on ne paie pas l'URSSAF d'un mois à venir).
    (ok && !S.readOnly && started ? '<div><button type="button" class="btn ghost sm" data-act="up-open" data-m="' + esc(m) + '">' + ico('check') + (paid ? 'Modifier le paiement' : 'Je l\'ai payée') + '</button></div>' : ''));
  $('#sim').hidden = !S.simOpen; $('#sim-btn').setAttribute('aria-expanded', String(S.simOpen));
  if (S.simOpen) calc();
}
// Patch 5 : l'explication du total passe dans un ⓘ ; « En octobre : mis de côté… » est retiré (déjà dans le calcul).
function renderEpCard(d, ok) {
  const cs = comptes(d.m), total = r2(cs.reduce((a, c) => a + c.solde, 0));
  const when = epWhen(d.m);
  pose($('#ep-card'), '<div class="ep-head"><span class="eh-l"><h3>Épargne' + (when ? ' <span class="ep-when">' + esc(when) + '</span>' : '') + '</h3>' + infoBtn('ep-card', 'Épargne') + '</span><span class="ep-total">' + (ok ? eur(total) : '…') + '</span></div>' +
    infoBubble('ep-card', 'Total de tes comptes à la fin du mois : le dernier solde noté, plus ce que tu as mis de côté, moins ce que tu as repris.') +
    (cs.length ? '<div>' + cs.map(c => {
      // Patch 12 : but d'épargne, « sur 1 500 € » et barre sous le compte (comme une dette).
      const b = butOf(c.key), bt = b ? butTxt(b, c.solde, d.m) : '';
      const row = '<button class="row" data-act="compte-open" data-k="' + esc(c.key) + '"><span class="row-ico ep">' + ico('epargne') + '</span><span class="row-main"><span class="row-label">' + elib(c.label) + '</span>' +
        (c.autos.length ? '<span class="row-meta">' + esc(c.autos.map(p => eur(p.amount) + ' ' + FREQ_LABEL[p.freq]).join(' · ')) + '</span>' : '') +
        (bt ? '<span class="row-meta">' + esc((c.autos.length && bt !== 'But atteint' ? 'But : ' : '') + bt) + '</span>' : '') + '</span><span class="row-amt">' + eur(c.solde) + (b ? '<small>sur ' + esc(eurC(b.montant)) + '</small>' : '') + '</span></button>';
      return b ? '<div class="dt-item but-item">' + row + '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, c.solde / b.montant * 100)).toFixed(1) + '%"></i></div></div>' : row;
    }).join('') + '</div>'
      : '<p class="empty">Aucun compte pour l\'instant : touche <b>Épargne</b> pour noter ce que tu as ou ce que tu mets de côté.</p>'));
}

/* ----- carte « Dettes » (patch 10) ----- */
const eurC = n => (Number.isInteger(r2(n)) ? eur0(n) : eur(n)); // « 150 € », « 149,90 € »
const pctPaye = (d, e, ref) => (d.soldee && ref >= d.soldee ? 100 : Math.min(100, Math.floor(payeAu(e, ref) / d.total * 100 + 1e-9)));
let dtShown = null; // mois pour lequel la carte était déjà affichée
// Une ligne par dette pas encore soldée à la fin du mois affiché (aujourd'hui pour le mois en cours), et celle qui se
// termine ce mois-là. Les autres restent dans Fixes → Terminés.
function renderDetteCard(m, ok) {
  const el = $('#dt-card'), ref = detteRef(m);
  const rows = !ok ? [] : dettes().map(x => Object.assign({ r: resteAu(x.d, x.e, ref) }, x))
    .filter(({ d, e, r }) => (r > 0 ? m >= CUR || d.start <= m : !!e.fin && e.fin.slice(0, 7) === m)).sort((a, b) => b.r - a.r || a.d.label.localeCompare(b.d.label));
  const was = !el.hidden && dtShown === m;
  el.hidden = !rows.length;
  if (el.hidden) { dtShown = ok ? m : dtShown; return; }
  const when = epWhen(m);
  pose(el, '<div class="ep-head"><span class="eh-l"><h3>Dettes' + (when ? ' <span class="ep-when">' + esc(when) + '</span>' : '') + '</h3>' + infoBtn('dt-card', 'Dettes') + '</span><span class="ep-total">' + eur(rows.reduce((a, x) => a + x.r, 0)) + '</span></div>' +
    infoBubble('dt-card', 'Ce qu\'il te reste à rembourser' + (m === CUR ? ' aujourd\'hui' : ' à la fin du mois') + '. Les mensualités sont déjà dans tes charges fixes.') +
    '<div>' + rows.map(({ d, e, r }) => '<div class="dt-item"><button class="row" data-act="dette-open" data-id="' + esc(d.id) + '"><span class="row-ico dt">' + ico('calc') + '</span><span class="row-main"><span class="row-label">' + elib(d.label) + '</span>' +
      '<span class="row-meta">' + esc(r > 0 ? eurC(mensAt(d, m)) + '/mois' + (e.fin ? ' · fin ' + mLabel(e.fin.slice(0, 7)) : '') : 'soldée le ' + dShort(e.fin)) + '</span></span>' +
      '<span class="row-amt">' + eur(r) + '<small>sur ' + esc(eurC(d.total)) + '</small></span></button><div class="bar"><i style="width:' + pctPaye(d, e, ref) + '%"></i></div></div>').join('') + '</div>');
  if (!was && dtShown === m) riseIn(el); // première dette : la carte apparaît comme les autres
  dtShown = m;
}
// Détail d'une dette, au même mois que la carte touchée.
function openDette(id) {
  const x = dettes().find(y => y.d.id === id); if (!x) return;
  const { d, e } = x, m = S.view === 'mois' ? S.month : CUR, ref = detteRef(m), r = resteAu(d, e, ref), paid = payeAu(e, ref), pct = pctPaye(d, e, ref);
  const left = e.lignes.filter(l => l.date > ref).length, when = epWhen(m), j = d.jour || 1, edit = !S.readOnly;
  const line = (a, b) => '<div class="meta-line"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
  const btn = (act, txt, cls) => '<div><button type="button" class="btn ' + cls + ' block" data-act="' + act + '" data-id="' + esc(d.id) + '">' + txt + '</button></div>';
  const vers = S.dettesVers.filter(v => versementOk(v) && v.dette === d.id).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  openPanel(d.label, '<div class="dt-top"><p class="eyebrow">' + esc(r > 0 ? 'Reste à payer' + (when ? ' ' + when : '') : 'Soldée' + (e.fin ? ' le ' + dShort(e.fin) + ' ' + e.fin.slice(0, 4) : '')) + '</p><p class="big">' + esc(eurC(r)) + '</p>' +
    '<div class="bar dt-bar"><i style="width:' + pct + '%"></i></div>' + line(eurC(paid) + ' payés sur ' + eurC(d.total), pct + ' %') + '</div>' +
    (r > 0 ? line('Mensualité', eurC(mensAt(d, m)) + ', le ' + (j === 1 ? '1er' : j) + ' du mois') + (e.fin ? line('Fini en', mLabel(e.fin.slice(0, 7)) + (left ? ' (' + left + ' mois)' : '')) : '') +
      '<p class="hint">La mensualité est déjà comptée dans tes fixes.</p>' : '') +
    (vers.length ? '<h3>Remboursements en plus</h3><div>' + vers.map(v => '<button class="row" data-act="dv-open" data-id="' + esc(d.id) + '" data-v="' + esc(v.id) + '"' + (edit ? '' : ' disabled') + '><span class="row-ico dt">' + ico('calc') + '</span><span class="row-main"><span class="row-label">' + esc(dShort(v.date) + ' ' + v.date.slice(0, 4)) + '</span>' + (d.soldee && v.date > d.soldee ? '<span class="row-meta">Pas compté</span>' : '') + '</span><span class="row-amt">' + eur(v.montant) + '</span></button>').join('') + '</div>' : '') +
    (edit ? (r > 0 ? btn('dv-open', 'Rembourser en plus', 'primary') : '') + btn('edit-dette', 'Modifier', 'ghost') + (d.soldee ? btn('dette-reprend', 'Reprendre', 'ghost') : r > 0 ? btn('dette-done', 'C\'est soldé', 'ghost') : '') : ''));
}
/* Remboursement en plus : `dettes-versements/{id}`, même fenêtre que « Mon compte en banque ». */
const DV = { id: null, vid: null, date: TODAY, armed: false };
// Ce qu'il reste à payer à la date `date` (avant la mensualité de ce jour-là), sans le remboursement qu'on modifie.
function resteLe(d, date, vid) {
  const e = echeancier(d, S.dettesVers.filter(v => v.id !== vid));
  return r2(d.total - e.lignes.reduce((a, l) => a + (l.date < date ? l.amount : 0), 0) - e.vers.reduce((a, v) => a + v.amount, 0));
}
function openVers(id, vid) {
  if (blocked()) return;
  const x = dettes().find(y => y.d.id === id); if (!x) return;
  const v = vid ? S.dettesVers.find(y => y.id === vid) : null;
  Object.assign(DV, { id, vid: v ? v.id : null, date: v ? v.date : TODAY, armed: false });
  openPanel(v ? 'Remboursement en plus' : 'Rembourser en plus', '<p class="hint">' + elib(x.d.label) + ' finira plus tôt, avec la même mensualité.</p>' +
    '<div class="field"><span class="field-label">Montant</span><div class="amount-wrap small"><input id="dv-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant remboursé en plus, en euros" value="' + (v ? esc(amountStr(v.montant)) : '') + '"><span>€</span></div></div>' +
    '<div class="field"><span class="field-label">Le</span><button type="button" class="input pick" data-act="dv-date" aria-haspopup="dialog" aria-expanded="false"><span id="dv-date-txt">' + esc(dayTxt(DV.date)) + '</span>' + ico('mois') + '</button></div>' +
    '<p class="error" id="dv-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="dv-save">Enregistrer</button></div>' +
    (v ? '<div><button type="button" class="btn ghost block" data-act="dv-del">Retirer ce remboursement</button></div>' : ''));
  setTimeout(() => { const a = $('#dv-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}
function saveVers() {
  if (blocked()) return;
  const x = dettes().find(y => y.d.id === DV.id); if (!x) { closePanel(); return; }
  const a = parseAmount($('#dv-amount').value), err = t => { $('#dv-error').textContent = t; };
  if (!(a > 0)) return err('Indique le montant, par exemple 500.');
  const max = resteLe(x.d, DV.date, DV.vid);
  if (r2(a) > max) return err(max > 0 ? 'Il ne reste que ' + clair(() => eurC(max)) + ' à payer.' : 'Il ne reste rien à payer à cette date.');
  addVers(x.d, r2(a), DV.date, DV.vid);
  closePanel();
}
function addVers(d, montant, date, vid) {
  const old = vid ? S.dettesVers.find(v => v.id === vid) : null, ref = old ? doc(ucol('dettes-versements'), vid) : doc(ucol('dettes-versements'));
  // Repartir du document lu : un champ ajouté par une version plus récente n'est jamais effacé.
  write(setDoc(ref, Object.assign(old ? plain(old) : { createdAt: Date.now() }, { dette: d.id, montant, date })), old ? 'Modifié' : 'Remboursement noté');
  if (!old || old.date !== date) askPassed({ id: ref.id, kind: 'entry', type: 'depense', label: d.label, amount: montant, date, createdAt: Date.now() });
}
function delVers(t) {
  if (blocked()) return;
  if (!DV.armed) { DV.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer : retirer ce remboursement'; return; }
  const old = S.dettesVers.find(v => v.id === DV.vid);
  closePanel(); if (!old) return;
  write(deleteDoc(doc(ucol('dettes-versements'), old.id)));
  toastUndo('Remboursement retiré', () => { if (!blocked()) write(setDoc(doc(ucol('dettes-versements'), old.id), plain(old)), 'Remis comme avant'); });
}
// « C'est soldé » : le reste vient d'être payé (compté aujourd'hui), ou il ne faut plus compter cette dette. Rien n'est effacé.
function detteDone(id) {
  if (blocked()) return;
  const x = dettes().find(y => y.d.id === id); if (!x) return;
  openPanel('C\'est soldé ?', '<p>Il restait <b>' + esc(eurC(resteAu(x.d, x.e, TODAY))) + '</b> à payer pour ' + elib(x.d.label) + '.</p>' +
    '<div class="btn-row"><button type="button" class="btn primary" data-act="dette-close" data-id="' + esc(id) + '" data-v="1">Je viens de les payer</button><button type="button" class="btn ghost" data-act="dette-close" data-id="' + esc(id) + '" data-v="0">Ne plus compter</button></div>' +
    '<p class="hint">« Je viens de les payer » : compté dans tes dépenses d\'aujourd\'hui.</p>');
}
function detteClose(id, paid) {
  if (blocked()) return;
  const x = dettes().find(y => y.d.id === id); closePanel(); if (!x) return;
  const r = resteAu(x.d, x.e, TODAY);
  if (paid && r > 0) { addVers(x.d, r, TODAY, null); return; }
  const set = v => setDoc(doc(ucol('dettes'), id), { soldee: v }, { merge: true });
  write(set(TODAY));
  toastUndo('Dette close', () => { if (!blocked()) write(set(null), 'Remis comme avant'); });
}

/* ---------- patch 12 : comprendre son argent ---------- */
// Type de graphique choisi, propre à l'appareil : `pf-graphes` = { zone: type }, absent = graphique d'avant.
// Zones : `top` (« Où part l'argent » : anneau), `annee` (compte mois par mois : courbe), `mois` (calcul du mois : an =
// face à l'an dernier), `cal` (calendrier du mois : dep = dépenses).
const GR = (() => { try { const o = JSON.parse(lsGet('pf-graphes') || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } })();
function setGraph(zone, v) { GR[zone] = v; lsSet('pf-graphes', JSON.stringify(GR)); }
const segPress = (sel, v) => $$(sel + ' button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
// Le bouton touché réagit tout de suite, l'écran est redessiné juste après cette image (comme « Sur mon compte / Reste »).
const afterPaint = fn => requestAnimationFrame(() => setTimeout(fn, 0));

/* ----- budgets par catégorie ----- */
// `budgets/{catégorie}` = { montant (tous les mois), mois: { 'AAAA-MM': montant } (un mois réglé à part), createdAt }.
// Les charges fixes et les dettes comptent dans leur catégorie ; l'URSSAF dans « Impôts et URSSAF », comme dans l'Année.
const montantOk = v => typeof v === 'number' && isFinite(v) && v > 0 && v <= 1e9;
const budgetOk = b => !!b && !!CAT_LABEL[b.id] && (montantOk(b.montant) || b.montant == null) &&
  (b.mois == null || (typeof b.mois === 'object' && !Array.isArray(b.mois) && Object.keys(b.mois).every(k => YM_RE.test(k) && (b.mois[k] == null || montantOk(b.mois[k]))))) &&
  (montantOk(b.montant) || Object.values(b.mois || {}).some(montantOk));
function budgetOf(k, m) {
  const b = S.budgets.find(x => x.id === k); if (!b || (k === 'pro' && !isPro())) return null;
  const o = b.mois && typeof b.mois === 'object' ? b.mois[m] : null;
  return montantOk(o) ? { max: r2(o), own: true } : montantOk(b.montant) ? { max: r2(b.montant), own: false } : null;
}
// Dépenses d'un mois par catégorie : { catégorie: total }.
function monthCats(d) {
  const o = {};
  for (const it of d.items) { const k = catOf(it); if (k) o[k] = r2((o[k] || 0) + (Number(it.amount) || 0)); }
  if (isPro() && d.urssaf > 0) o.impots = r2((o.impots || 0) + d.urssaf);
  return o;
}
let bgShown = null; // mois pour lequel la carte était déjà affichée
function renderBudgetCard(m, d, ok) {
  const el = $('#bg-card'), rows = ok ? CATS.map(([k, label]) => ({ k, label, b: budgetOf(k, m) })).filter(x => x.b) : [];
  const was = !el.hidden && bgShown === m;
  el.hidden = !rows.length;
  if (el.hidden) { bgShown = ok ? m : bgShown; return; }
  // Mêmes couleurs que l'anneau « Où part l'argent » (idée B, validée sur images le 22/12/2026).
  const cats = monthCats(d), mo = MONTHS[pYM(m).m - 1], col = couleursAnneau(rows.map(r => r.k).filter(k => k !== 'autres'));
  pose(el, '<div class="ep-head"><span class="eh-l"><h3>Budgets</h3>' + infoBtn('bg-card', 'Budgets') + '</span>' + (S.readOnly ? '' : '<button type="button" class="link" data-act="bg-open" data-k="">Ajouter</button>') + '</div>' +
    infoBubble('bg-card', 'Ce que tu prévois par mois, et ce qu\'il en reste. Tes charges fixes comptent dans leur catégorie.') +
    '<div>' + rows.map(({ k, label, b }) => {
      const v = cats[k] || 0, over = v > b.max, diff = eurC(Math.abs(b.max - v));
      return '<button type="button" class="bg-row k' + (col[k] || 0) + (over ? ' over' : '') + '" data-act="bg-open" data-k="' + k + '"' + (S.readOnly ? ' disabled' : '') + '><span class="l"><i class="sw"></i>' + esc(label) + '</span>' +
        '<span class="a">' + (over ? '<b>' + esc(diff) + '</b> de plus' : 'reste <b>' + esc(diff) + '</b>') + '</span>' +
        '<span class="bar"><i style="width:' + ((over ? b.max / v : v / b.max) * 100).toFixed(1) + '%"></i>' + (over ? '<i></i>' : '') + '</span>' +
        '<span class="m">' + esc(eurC(v) + ' sur ' + eurC(b.max)) + (b.own ? ' · seulement en ' + esc(mo) : '') + '</span></button>';
    }).join('') + '</div>');
  if (!was && bgShown === m) riseIn(el); // premier budget : la carte apparaît comme les autres
  bgShown = m;
}
const BG = { k: null, m: CUR, scope: 'tous', armed: false };
function openBudget(k) {
  if (blocked()) return;
  const m = S.view === 'mois' ? S.month : CUR, b = k ? budgetOf(k, m) : null;
  Object.assign(BG, { k: CAT_LABEL[k] ? k : null, m, scope: b && b.own ? 'mois' : 'tous', armed: false });
  openPanel('Budget', budFormHtml(b ? amountStr(b.max) : ''));
  if (BG.k) setTimeout(() => { const a = $('#bg-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}
// « D'habitude » : moyenne des 3 mois d'avant (seulement ceux qui ont des dépenses notées).
function budMoyenne(k, m) {
  const ref = m > CUR ? CUR : m, v = [1, 2, 3].map(i => addM(ref, -i)).filter(entCovered).map(monthData).filter(d => d.dep > 0).map(d => monthCats(d)[k] || 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}
const budScopeHint = () => (BG.scope === 'mois' ? 'Seulement pour ' + mLabel(BG.m) + ' : les autres mois ne changent pas.' : 'Tes charges fixes comptent aussi.');
function budFormHtml(v) {
  const { k, m } = BG, b = k ? budgetOf(k, m) : null, mo = MONTHS[pYM(m).m - 1], moy = k ? budMoyenne(k, m) : 0;
  return '<div class="field"><span class="field-label">Catégorie</span><button type="button" class="input pick" data-act="bg-cat" aria-haspopup="listbox" aria-expanded="false"><span>' + (k ? esc(CAT_LABEL[k]) : 'Choisir') + '</span>' + ico('down') + '</button></div>' +
    '<div class="field"><span class="field-label">Par mois</span><div class="amount-wrap small"><input id="bg-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Budget par mois, en euros" value="' + esc(v) + '"><span>€</span></div>' +
    (moy >= 0.5 ? '<p class="hint">D\'habitude : ' + esc(eur0(moy)) + ' par mois.</p>' : '') + '</div>' +
    '<div class="field"><span class="field-label">Pour</span><div class="seg" role="group" aria-label="Pour quels mois">' +
    '<button type="button" data-act="bg-scope" data-v="tous" aria-pressed="' + (BG.scope === 'tous') + '">Tous les mois</button>' +
    '<button type="button" data-act="bg-scope" data-v="mois" aria-pressed="' + (BG.scope === 'mois') + '">Seulement ' + esc(mo) + '</button></div>' +
    '<p class="hint" id="bg-scope-hint">' + esc(budScopeHint()) + '</p></div>' +
    '<p class="error" id="bg-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="bg-save">Enregistrer</button></div>' +
    (b ? '<div><button type="button" class="btn ghost block" data-act="bg-del">' + (b.own ? 'Retirer le budget ' + esc(deMois(pYM(m).m - 1)) : 'Retirer le budget') + '</button></div>' : '');
}
function budPickCat(t) {
  openChoice({ anchor: t, label: 'Catégorie', value: BG.k || '', options: catOptions().map(o => { const b = budgetOf(o.v, BG.m); return b ? Object.assign(o, { hint: eurC(b.max) + ' par mois' }) : o; }), onPick: k => {
    // Une catégorie qui a déjà un budget : on le modifie, jamais un deuxième.
    const b = budgetOf(k, BG.m), a = $('#bg-amount'), v = a ? a.value : '';
    Object.assign(BG, { k, scope: b && b.own ? 'mois' : b ? 'tous' : BG.scope, armed: false });
    $('#panel-body').innerHTML = budFormHtml(b ? amountStr(b.max) : v);
  } });
}
function saveBudget() {
  if (blocked()) return;
  const err = t => { $('#bg-error').textContent = t; }, a = parseAmount($('#bg-amount').value), { k, m } = BG;
  if (!k) return err('Choisis une catégorie.');
  if (!montantOk(r2(a))) return err('Indique un montant, par exemple 300.');
  const old = S.budgets.find(x => x.id === k), own = !!(old && old.mois && old.mois[m] != null);
  // « Tous les mois » depuis un mois réglé à part : ce mois-là reprend le montant de tous les mois (comme l'objectif).
  const patch = BG.scope === 'mois' ? { mois: { [m]: r2(a) } } : Object.assign({ montant: r2(a) }, own ? { mois: { [m]: null } } : {});
  write(setDoc(doc(ucol('budgets'), k), Object.assign(patch, old ? {} : { createdAt: Date.now() }), { merge: true }), 'Budget ' + CAT_LABEL[k] + ' enregistré');
  closePanel();
}
function delBudget(t) {
  if (blocked()) return;
  if (!BG.armed) { BG.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer'; return; }
  const { k, m } = BG, old = S.budgets.find(x => x.id === k); closePanel(); if (!old) return;
  const ref = doc(ucol('budgets'), k), b = budgetOf(k, m), own = !!(b && b.own), reste = (own && montantOk(old.montant)) || Object.keys(old.mois || {}).some(x => x !== m && montantOk(old.mois[x]));
  // Le mois affiché ou « tous les mois », jamais les autres mois réglés à part (comme l'objectif).
  write(!reste ? deleteDoc(ref) : setDoc(ref, own ? { mois: { [m]: null } } : { montant: null }, { merge: true }));
  toastUndo('Budget retiré', () => { if (!blocked()) write(setDoc(ref, plain(old)), 'Remis comme avant'); });
}

/* ----- but d'épargne ----- */
// `buts/{id}` = { compte (nom du compte d'épargne), montant, date 'AAAA-MM' facultative, createdAt }. Un seul par compte : on
// modifie celui qui existe ; deux appareils hors ligne en même temps → le plus récent compte.
const butOk = b => !!b && typeof b.compte === 'string' && !!b.compte.trim() && b.compte.length <= 500 && montantOk(b.montant) && (b.date == null || YM_RE.test(b.date));
const butsDe = key => S.buts.filter(b => butOk(b) && norm(b.compte) === key).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || String(a.id).localeCompare(String(b.id)));
const butOf = key => butsDe(key)[0] || null;
// Compte d'épargne renommé : son but le suit, quand plus rien d'autre ne porte l'ancien nom.
function butSuit(o, label) {
  const k = norm(o.label || ''), n = norm(label), b = k && k !== n ? butOf(k) : null;
  if (!b || butOf(n) || S.epargne.concat(S.periodiques.filter(p => p.type === 'epargne')).some(x => x.id !== o.id && norm(x.label || '') === k)) return;
  write(setDoc(doc(ucol('buts'), b.id), { compte: label }, { merge: true }));
}
// « 75 €/mois jusqu'en juin 2027 », « But atteint », ou rien (pas de date, mois passé).
function butTxt(b, solde, m) {
  if (r2(solde) >= b.montant) return 'But atteint';
  if (!b.date || m < CUR) return '';
  const p = parMois(solde, b.montant, m, b.date);
  return !p ? 'prévu pour ' + mLabel(b.date) : p.n ? eur0(p.par) + '/mois jusqu\'en ' + mLabel(b.date) : 'encore ' + eur0(p.par) + ' ce mois-ci';
}
const BT = { key: '', label: '', m: CUR, solde: 0, date: null, armed: false };
function openBut(key) {
  if (blocked()) return;
  const m = S.view === 'mois' && S.month > CUR ? S.month : CUR, c = comptes(m).find(x => x.key === key); if (!c) return;
  const b = butOf(key);
  Object.assign(BT, { key, label: c.label, m, solde: c.solde, date: b && b.date || null, armed: false });
  openPanel('But · ' + c.label, '<div class="field"><span class="field-label">À atteindre</span><div class="amount-wrap small"><input id="bt-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant à atteindre, en euros" value="' + (b ? esc(amountStr(b.montant)) : '') + '"><span>€</span></div></div>' +
    '<div class="field"><span class="field-label">Pour quand ? (facultatif)</span><button type="button" class="input pick" data-act="bt-date" aria-haspopup="dialog" aria-expanded="false"><span id="bt-date-txt"></span>' + ico('mois') + '</button>' +
    '<div><button type="button" class="link" id="bt-nodate" data-act="bt-nodate">Sans date</button></div></div>' +
    '<p class="uc-due" id="bt-info" hidden></p>' +
    '<p class="error" id="bt-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="bt-save">Enregistrer</button></div>' +
    (b ? '<div><button type="button" class="btn ghost block" data-act="bt-del">Retirer le but</button></div>' : ''));
  butInfo();
  setTimeout(() => { const a = $('#bt-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}
// Sous les champs, ce que ça donne : « Il manque 600 € : 75 € par mois jusqu'en juin 2027. »
function butInfo() { clair(() => butInfo0()); } // ce qu'on tape reste lisible
function butInfo0() {
  const a = r2(parseAmount($('#bt-amount').value)), el = $('#bt-info'), left = r2(a - BT.solde);
  $('#bt-date-txt').textContent = BT.date ? cap(mLabel(BT.date)) : 'Pas de date';
  $('#bt-nodate').parentElement.hidden = !BT.date;
  el.hidden = !(a > 0);
  if (el.hidden) return;
  const p = parMois(BT.solde, a, BT.m, BT.date);
  pose(el, left <= 0 ? 'Tu as déjà cette somme.' : 'Il manque ' + esc(eurC(left)) + (p ? (p.n ? ' : <b>' + esc(eur0(p.par)) + ' par mois</b> jusqu\'en ' + esc(mLabel(BT.date)) : ' d\'ici la fin du mois') : '') + '.');
}
function saveBut() {
  if (blocked()) return;
  const a = r2(parseAmount($('#bt-amount').value));
  if (!montantOk(a)) { $('#bt-error').textContent = 'Indique un montant, par exemple 1 000.'; return; }
  const old = butOf(BT.key), ref = old ? doc(ucol('buts'), old.id) : doc(ucol('buts'));
  write(setDoc(ref, Object.assign(old ? plain(old) : { createdAt: Date.now() }, { compte: BT.label, montant: a, date: BT.date || null })), 'But enregistré');
  closePanel();
}
function delBut(t) {
  if (blocked()) return;
  if (!BT.armed) { BT.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer'; return; }
  const olds = butsDe(BT.key); closePanel(); if (!olds.length) return;
  const all = fn => { const b = writeBatch(db); olds.slice(0, 500).forEach(o => fn(b, doc(ucol('buts'), o.id), o)); return b.commit(); };
  write(all((b, ref) => b.delete(ref)));
  toastUndo('But retiré', () => { if (!blocked()) write(all((b, ref, o) => b.set(ref, plain(o))), 'Remis comme avant'); });
}

/* ----- note du mois ----- */
// `notes/{AAAA-MM}` = { texte (500 caractères au plus), createdAt }.
const NOTE_MAX = 500;
const noteOk = n => !!n && YM_RE.test(String(n.id)) && typeof n.texte === 'string' && !!n.texte.trim() && n.texte.length <= 2000;
const noteOf = m => { const n = S.notes.find(x => x.id === m); return noteOk(n) ? n.texte : ''; };
let ntShown = null;
function renderNote(m, ok) {
  const el = $('#note-card'), t = ok ? noteOf(m) : '', was = !el.hidden && ntShown === m;
  el.hidden = !t; el.disabled = S.readOnly;
  if (t) {
    pose(el, '<span class="h3">Note du mois</span><span class="note-txt">' + elib(t).replace(/ (?=[€%:;!?»])/g, '\u00a0') + '</span>');
    if (!was && ntShown === m) riseIn(el);
  }
  if (ok) ntShown = m;
}
const NT = { m: CUR, armed: false };
function openNote(m) {
  if (blocked()) return;
  const t = noteOf(m); Object.assign(NT, { m, armed: false });
  openPanel('Note ' + deMois(pYM(m).m - 1), '<div class="field"><textarea class="input" id="nt-text" maxlength="' + Math.max(NOTE_MAX, t.length) + '" aria-label="Note du mois" placeholder="Ex. Pneus à changer avant l\'hiver">' + esc(t) + '</textarea><span class="hint note-count" id="nt-count"></span></div>' +
    '<p class="error" id="nt-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="nt-save">Enregistrer</button></div>' +
    (t ? '<div><button type="button" class="btn ghost block" data-act="nt-del">Effacer la note</button></div>' : ''));
  noteCount();
  setTimeout(() => { const a = $('#nt-text'); if (a) { a.focus({ preventScroll: true }); a.setSelectionRange(a.value.length, a.value.length); } }, 320);
}
const noteCount = () => { $('#nt-count').textContent = $('#nt-text').value.length + ' / ' + NOTE_MAX; };
function saveNote() {
  if (blocked()) return;
  const t = $('#nt-text').value.trim(), old = S.notes.find(x => x.id === NT.m);
  if (!t) { if (old) { NT.armed = true; delNote(null); } else $('#nt-error').textContent = 'Écris ta note.'; return; }
  write(setDoc(doc(ucol('notes'), NT.m), Object.assign({ texte: t }, old ? {} : { createdAt: Date.now() }), { merge: true }), 'Note enregistrée');
  closePanel();
}
function delNote(btn) {
  if (blocked()) return;
  if (!NT.armed) { NT.armed = true; btn.classList.add('armed'); btn.textContent = 'Confirmer'; return; }
  const old = S.notes.find(x => x.id === NT.m); closePanel(); if (!old) return;
  const ref = doc(ucol('notes'), old.id);
  write(deleteDoc(ref));
  toastUndo('Note effacée', () => { if (!blocked()) write(setDoc(ref, plain(old)), 'Remis comme avant'); });
}
$('#panel-body').addEventListener('input', e => {
  if (e.target.id === 'nt-text') noteCount();
  else if (e.target.id === 'bt-amount') butInfo();
});

/* ----- face à l'an dernier ----- */
// Opérations du même mois un an avant : souvent hors de la fenêtre déjà chargée (`entCovered`). On lit alors ce seul mois
// (son trimestre en déclaration trimestrielle, pour répartir l'URSSAF payée), à part de S.entries.
const AN = { from: '', to: '', ok: false, ents: [], unsub: null };
const anHas = m => AN.ok && m >= AN.from && m <= AN.to;
function anStop() {
  if (AN.unsub) { try { AN.unsub(); } catch (e) { /* ignoré */ } }
  Object.assign(AN, { from: '', to: '', ok: false, ents: [], unsub: null });
}
function ensureAn(m) {
  const pm = addM(m, -12);
  if (!S.user || !S.settings || m > CUR || entCovered(pm)) return;
  const ms = isQuarterly() ? quarterMonths(pm) : [pm], from = ms[0], to = ms[ms.length - 1];
  if (AN.unsub && AN.from === from && AN.to === to) return;
  anStop();
  Object.assign(AN, { from, to });
  AN.unsub = onSnapshot(query(ucol('entries'), where('month', '>=', from), where('month', '<=', to)), { includeMetadataChanges: true }, snap => {
    // Vide et venu de l'appareil (hors ligne) : on ne sait pas encore, on attend la réponse du serveur.
    if (AN.from !== from || AN.to !== to || metaOnly(snap, AN.ok) || (snap.metadata.fromCache && !snap.docs.length && !AN.ok)) return;
    AN.ents = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); AN.ok = true;
    calcReset(); renderSoon();
  }, () => { /* pas de comparaison, le reste de l'écran marche */ });
}
// null : rien à comparer ; { wait } : pas encore lu ; { d } : le mois de l'an dernier.
function anOf(m, ok) {
  if (!ok || m > CUR) return null;
  const pm = addM(m, -12);
  if (!entCovered(pm) && !anHas(pm)) return { wait: true };
  const d = monthData(pm);
  return d.items.length || d.eps.length || d.autos.length ? { d } : null;
}
function anHtml(d, p, pro, on) {
  const rows = [[pro ? 'Revenus nets' : 'Revenus', 's-net', 'net'], ['Dépenses', 's-dep', 'dep']].concat(on ? [['Épargne', 's-ep', 'ep']] : [], [['Reste', 's-reste', 'reste']]);
  const max = Math.max(1, ...rows.flatMap(r => [Math.abs(d[r[2]]), p ? Math.abs(p[r[2]]) : 0]));
  const bar = (cls, v, k, old) => '<span class="cb' + (old ? ' b2' : '') + '">' + (Math.abs(v) > 0.004 ? '<i class="' + (k === 'reste' && v < 0 ? 's-manque' : cls) + '" style="left:0;width:' + (Math.abs(v) / max * 100).toFixed(2) + '%"></i>' : '') + '</span>';
  return rows.map(([label, cls, k]) => {
    const a = d[k], b = p ? p[k] : 0, df = Math.round(a) - Math.round(b);
    return '<div class="' + (k === 'reste' ? 'tot' : '') + '"><dt><i class="sw ' + cls + '"></i><span class="cl">' + label + '<small>' + (!p ? '…' : df === 0 ? 'pareil' : esc(eur0(Math.abs(df))) + (df > 0 ? ' de plus' : ' de moins')) + '</small></span></dt>' +
      '<dd>' + esc(eur(a)) + '<small>' + (p ? esc(eur(b)) : '…') + '</small></dd>' + bar(cls, a, k) + bar(cls, b, k, true) + '</div>';
  }).join('');
}
// Calcul du mois : la cascade, ou ce mois-ci face au même mois un an avant.
function renderCascade(m, d, ok, pro, on) {
  ensureAn(m);
  const x = anOf(m, ok), seg = $('#casc-mode'), y = pYM(m).y;
  if (!(x && x.wait)) seg.hidden = !x; // en attente : l'interrupteur garde sa place
  if (!seg.hidden) {
    segPress('#casc-mode', GR.mois === 'an' ? 'an' : 'mois'); segInit(seg);
    $('[data-v="mois"]', seg).textContent = m === CUR ? 'Ce mois-ci' : cap(MONTHS[pYM(m).m - 1]);
    $('[data-v="an"]', seg).textContent = 'Face à ' + (y - 1);
  }
  const an = ok && !seg.hidden && !!x && GR.mois === 'an', leg = $('#an-leg');
  leg.hidden = !an;
  if (an) pose(leg, '<span><i class="sw"></i>' + esc(mLabel(m)) + (m === CUR ? ', en cours' : '') + '</span><span><i class="sw pale"></i>' + esc(mLabel(addM(m, -12))) + '</span>');
  $('#legend').classList.toggle('an', an);
  pose($('#legend'), an ? anHtml(d, x.d || null, pro, on) : cascadeHtml(d, ok, pro, on));
}

/* ----- repères ----- */
// Calculés sur l'appareil, rien d'enregistré. `pf-reperes` (propre à l'appareil) : absent = affichés, `0` = coupés,
// 'AAAA-MM' = carte de l'écran Mois masquée ce mois-là.
const repOn = () => lsGet('pf-reperes') !== '0';
const REP_FIN = ' Repère général, pas un conseil personnalisé.';
const REP_TXT = {
  logement: { t: 'Ton logement', l: 'limite : 33 %', u: 'de tes revenus', v: r => Math.round(r.v * 100) + ' %', i: p => 'Tes dépenses de logement sur tes revenus nets, ' + p + '. Un tiers : l\'usage des bailleurs, pas une loi. Les locataires du privé sont à 25 % en moyenne, aides déduites (INSEE, 2024).' },
  credits: { t: 'Tes crédits', l: 'limite : 35 %', u: 'de tes revenus', v: r => Math.round(r.v * 100) + ' %', i: p => 'Tes mensualités sur tes revenus nets, ' + p + '. 35 %, assurance comprise : la limite des banques pour un prêt immobilier (HCSF, 2026).' },
  precaution: { t: 'Ton épargne', l: 'vise 2 mois ou plus', u: 'de revenus', v: r => NUM.format(Math.floor(r.v * 10) / 10) + ' mois', i: p => 'Ton épargne, en mois de revenus nets (' + p + '). De 2 à 6 mois de côté aident à payer un imprévu (Institut national de la consommation).' },
};
// Repères sur ces mois-là (un mois sans revenu compte s'il a des dépenses ; un mois vide, non) ; épargne à la fin du dernier.
function reperesDe(ms) {
  const vus = ms.filter(entCovered), ds = vus.map(monthData).filter(d => d.net > 0 || d.dep > 0);
  if (!ds.some(d => d.net > 0)) return [];
  const last = vus[vus.length - 1];
  return calculeReperes(ds.map(d => ({ net: d.net, logement: monthCats(d).logement || 0, credits: sumOf(d.dets) })), epOn() ? r2(comptes(last).reduce((a, c) => a + c.solde, 0)) : null).map(r => Object.assign(r, { n: ds.length }));
}
const repHtml = r => '<div class="rp-line"><b>' + REP_TXT[r.k].t + '</b><span class="v">' + esc(REP_TXT[r.k].v(r)) + '<small>' + REP_TXT[r.k].u + '</small></span></div>' +
  '<div class="rp-bar"><div class="bar"><i style="width:' + r.pct.toFixed(1) + '%"></i></div><i class="tick" style="left:' + r.tick.toFixed(2) + '%"></i><span class="tl" style="left:' + r.tick.toFixed(2) + '%">' + REP_TXT[r.k].l + '</span></div>';
let rpShown = false;
function renderRepere(m, ok) {
  const el = $('#rp-card'), hid = lsGet('pf-reperes');
  const list = ok && m === CUR && repOn() && hid !== CUR ? reperesDe([3, 2, 1].map(i => addM(CUR, -i))) : [];
  const r = list.length ? choisitRepere(list, pYM(CUR).m) : null, was = rpShown;
  el.hidden = !r; rpShown = !!r;
  if (!r) return;
  pose(el, '<div class="ep-head"><span class="eh-l"><h3>Ton équilibre</h3>' + infoBtn('rep', 'Ton équilibre') + '</span><button type="button" class="link" data-act="rep-hide">Masquer</button></div>' +
    infoBubble('rep', () => REP_TXT[r.k].i(r.n === 3 ? 'moyenne des 3 derniers mois' : r.n > 1 ? 'moyenne sur ' + r.n + ' mois' : 'sur un mois') + REP_FIN) + '<div>' + repHtml(r) + '</div>');
  if (!was && repAsk) riseIn(el);
  repAsk = false;
}
let repAsk = false; // carte remise depuis les Réglages : elle apparaît comme les autres
function hideRepere() {
  const el = $('#rp-card'), a = anim(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 180, easing: EASE_IN, fill: 'forwards' });
  const end = () => { lsSet('pf-reperes', CUR); if (a) a.cancel(); closeInfo(true); renderMois(); toast('Masqué jusqu\'au mois prochain'); };
  if (a) a.finished.then(end, end); else end();
}
// Bilan de l'année affichée : les mois finis (le mois en cours seulement s'il est le seul).
function renderRepAnnee(yd, ok) {
  const el = $('#y-rep'), past = yd.counted.filter(d => !d.now).map(d => d.m), ms = past.length ? past : yd.counted.map(d => d.m);
  const list = ok && repOn() ? reperesDe(ms) : [];
  el.hidden = !list.length;
  $('#v-annee').classList.toggle('no-side', !list.length && !isPro());
  $('#y-side').hidden = !list.length && !isPro();
  if (!list.length) return;
  const per = list[0].n > 1 ? 'moyenne ' + (ms.length === 12 ? 'de l\'année' : 'des ' + list[0].n + ' mois finis') : 'sur un mois';
  pose(el, '<div class="ep-head"><span class="eh-l"><h3>Ton équilibre</h3>' + infoBtn('rep-y', 'Ton équilibre') + '</span></div>' +
    infoBubble('rep-y', () => 'Sur tes revenus nets, ' + per + '. Logement : un tiers, usage des bailleurs. Crédits : 35 %, limite des banques pour un prêt immobilier (HCSF). Épargne : 2 à 6 mois de revenus (INC).' + REP_FIN) +
    list.map(r => '<div>' + repHtml(r) + '</div>').join(''));
}

/* ----- « URSSAF payée ? » (patch 4) ----- */
// Période à demander : échéance passée depuis moins de 2 mois, pas encore notée payée, la plus ancienne d'abord.
// « Pas encore » la met de côté jusqu'au lendemain (clé locale `pf-urs-plus-tard` = 'AAAA-MM-JJ|période,période…' :
// en déclaration mensuelle, deux périodes peuvent attendre en même temps ; chacune reste mise de côté pour la journée).
function ursSnoozed() {
  const [d, ids] = String(lsGet('pf-urs-plus-tard') || '').split('|');
  return new Set(d === TODAY && ids ? ids.split(',') : []);
}
function urssafToAsk() {
  if (!isPro() || !S.settings || S.readOnly) return null;
  const snoozed = ursSnoozed(), lim = addD(TODAY, -62), seen = new Set();
  for (let k = 6; k >= 1; k--) {
    const x = addM(CUR, -k), id = perId(x);
    if (seen.has(id)) continue;
    seen.add(id);
    const dl = ymd(perDeadline(x));
    if (dl > TODAY || dl < lim || !entCovered(x) || snoozed.has(id)) continue;
    const u = urssafPeriod(x);
    if (u.pay && u.pay.payee) continue;
    if (!u.pay && !(u.total > 0)) continue; // rien d'estimé : rien à demander
    return Object.assign({ m: x }, u);
  }
  return null;
}
function renderUrsAsk(ok) {
  const el = $('#urs-ask'), u = ok && S.month === CUR ? urssafToAsk() : null;
  el.hidden = !u;
  if (!u) return;
  // Patch 5 : dans le bloc URSSAF, sous la ligne du mois : « Celle d'août (190,80 €) est payée ? ».
  pose(el, '<p><b>Celle ' + esc(u.short) + ' (' + esc(eur(u.est)) + ') est payée ?</b></p>' +
    '<div class="btn-row"><button type="button" class="btn primary sm" data-act="up-open" data-m="' + esc(u.m) + '">Oui, payée</button><button type="button" class="btn ghost sm" data-act="up-later" data-id="' + esc(u.id) + '">Pas encore</button></div>');
}
const dayTxt = v => (v === TODAY ? 'Aujourd\'hui, ' : '') + dShort(v) + ' ' + v.slice(0, 4);
const UP = { m: CUR, id: '', date: TODAY, armed: false };
function openPay(m) {
  if (blocked() || !isPro() || !YM_RE.test(m || '')) return;
  const u = urssafPeriod(m), p = u.pay && u.pay.payee ? u.pay : null, dl = ymd(u.dl);
  Object.assign(UP, { m, id: u.id, armed: false, date: p ? p.date : dl <= TODAY ? dl : TODAY });
  openPanel(u.title + (u.sub ? ' (' + u.sub + ')' : ''),
    '<p class="hint">Note ce que tu as vraiment payé : ce montant remplace l\'estimation dans tes calculs, l\'écran Année et ce qui est prévu sur ton compte.</p>' +
    '<p class="hint">Estimation : ' + esc(clair(() => eur(u.est))) + ' · échéance le ' + esc(dShort(dl) + ' ' + dl.slice(0, 4)) + '</p>' +
    '<div class="field"><span class="field-label">Montant payé</span><div class="amount-wrap small"><input id="up-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant payé, en euros" value="' + esc(amountStr(p ? p.montant : u.est)) + '"><span>€</span></div></div>' +
    '<div class="field"><span class="field-label">Payée le</span><button type="button" class="input pick" data-act="up-date" aria-haspopup="dialog" aria-expanded="false"><span id="up-date-txt">' + esc(dayTxt(UP.date)) + '</span>' + ico('mois') + '</button></div>' +
    '<p class="error" id="up-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="up-save">Enregistrer</button></div>' +
    (p ? '<div><button type="button" class="btn ghost block" data-act="up-del">Retirer ce paiement</button></div><p class="hint">Sans paiement noté, l\'appli reprend l\'estimation.</p>' : ''));
}
function savePay() {
  if (blocked()) return;
  const a = parseAmount($('#up-amount').value);
  if (!(a >= 0)) { $('#up-error').textContent = 'Indique le montant payé, par exemple 212,40.'; return; }
  const old = S.urssafPay.find(x => x.id === UP.id);
  // Fusion : un champ ajouté plus tard par une version plus récente n'est jamais effacé.
  write(setDoc(doc(ucol('urssaf'), UP.id), { payee: true, date: UP.date, montant: r2(a), createdAt: (old && Number(old.createdAt)) || Date.now() }, { merge: true }), 'Paiement de l\'URSSAF noté');
  closePanel();
}
function delPay(t) {
  if (blocked()) return;
  if (!UP.armed) { UP.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer : revenir à l\'estimation'; return; }
  const old = S.urssafPay.find(x => x.id === UP.id);
  closePanel();
  if (!old) return;
  write(deleteDoc(doc(ucol('urssaf'), old.id)));
  toastUndo('Paiement retiré', () => { if (!blocked()) write(setDoc(doc(ucol('urssaf'), old.id), plain(old)), 'Remis comme avant'); });
}
function payLater(id) {
  if (blocked() || !id) return;
  if (!paiementOf(id)) write(setDoc(doc(ucol('urssaf'), id), { payee: false, createdAt: Date.now() }, { merge: true }));
  const ids = ursSnoozed(); ids.add(id);
  lsSet('pf-urs-plus-tard', TODAY + '|' + [...ids].join(','));
  toast('D\'accord : elle reste mise de côté, je te redemande demain');
  renderMois();
}

/* ----- objectif de fin de mois et épargne possible (patch 4) ----- */
// URSSAF déjà due à la fin du mois m mais pas encore retirée de ce qui est prévu sur le compte à cette date
// (son échéance tombe après) : cet argent n'est ni à dépenser ni à mettre de côté.
// `late` = jour où une URSSAF « pas encore payée » est comptée, le même que dans soldeMoves (aujourd'hui, ou le
// lendemain si le solde est daté d'aujourd'hui).
function urssafDue(m, late) {
  if (!isPro() || !S.settings) return 0;
  const end = m + '-' + pad(dimOf(m)), lt = late || TODAY;
  let t = 0;
  for (let k = 0; k <= 3; k++) {
    const x = addM(m, -k), dl = ymd(perDeadline(x)), p = paiementOf(perId(x));
    const out = p && p.payee ? p.date : p ? (dl > lt ? dl : lt) : dl; // jour où elle quitte le compte prévu
    if (out > end) t += monthData(x).urssaf;
  }
  return r2(t);
}
// Ce qu'on peut encore dépenser ou mettre de côté dans le mois m en gardant son objectif :
// avec un solde noté, prévu le dernier jour − objectif − URSSAF due, sans jamais passer sous 0 d'ici là ;
// sans solde, le reste du mois − objectif.
function finView(m, d, sv) {
  const obj = objectifOf(m) || 0;
  if (sv) {
    const D0 = sv.L && sv.L.date, late = D0 && !(TODAY > D0) ? addD(D0, 1) : TODAY;
    const due = urssafDue(m, late), byEnd = r2(sv.end - due - obj), low = sv.low != null ? sv.low : sv.end;
    return { compte: true, obj, due, byEnd, low, lowDate: sv.lowDate, end: sv.end, avail: r2(Math.min(byEnd, low)), byLow: low < byEnd };
  }
  return { compte: false, obj, due: 0, avail: r2(d.reste - obj) };
}
// Patch 5 : un seul montant disponible, « Disponible d'ici le 31 : X € », puis « Soit ~Y € par jour » et
// « Mettre de côté » (avant, le même argent était annoncé deux fois : à dépenser ET à mettre de côté). Le calcul
// détaillé passe dans un ⓘ. Sans objectif ni épargne suivie (point 9), pas de « Disponible » ni de « Mettre de
// côté », mais « Tu peux encore dépenser ~X € par jour » reste (retour du propriétaire sur l'APK 78). Calcul inchangé.
function renderFinCard(m, d, sv, ok) {
  const el = $('#fin-card');
  el.hidden = !(ok && m >= CUR && S.settings);
  if (el.hidden) return;
  const own = S.settings.objectifs[m] != null, obj = objectifOf(m), mo = MONTHS[pYM(m).m - 1];
  let h = '<div class="ep-head"><h3>Fin du mois</h3></div>';
  if (m === CUR) {
    const f = finView(m, d, sv), can = Math.floor(f.avail), pro = isPro(), dim = dimOf(m), left = dim - NOW.getDate() + 1;
    const parts = [];
    if (f.compte) {
      parts.push('Prévu le ' + dShort(m + '-' + pad(dim)) + ' : ' + eur(f.end));
      if (f.obj) parts.push('ton objectif ' + eur(f.obj));
      if (f.due) parts.push('URSSAF à payer ' + eur(f.due));
    } else {
      parts.push('Reste du mois' + (pro ? ' (URSSAF déjà retirée)' : '') + ' : ' + eur(d.reste));
      if (f.obj) parts.push('ton objectif ' + eur(f.obj));
    }
    const how = parts.join(' − ') + (f.compte && f.byLow && can > 0 ? '. Limité par ton point le plus bas (' + eur(f.low) + ' le ' + dShort(f.lowDate) + ').' : '.');
    const info = infoBtn('fin', 'Fin du mois'), bubble = infoBubble('fin', how);
    const dispo = v => '<p>Disponible d\'ici le ' + dim + ' : <b>' + esc(eur0(v)) + '</b>' + info + '</p>';
    if (!epOn() && obj == null) {
      // Sans objectif ni épargne suivie : seulement ce qu'on peut encore dépenser par jour (comme avant le patch 5).
      if (f.avail > 0) h += '<div class="fin-ep"><p>Tu peux encore dépenser <b>~' + esc(eur0(f.avail / left)) + '</b> ' + (left > 1 ? 'par jour jusqu\'au ' + esc(dShort(m + '-' + pad(dim))) : 'aujourd\'hui') + info + '</p>' + bubble + '</div>';
    } else if (can > 0) {
      const apart = f.obj && pro ? 'Ton objectif et l\'URSSAF sont déjà mis à part.' : f.obj ? 'Ton objectif est déjà mis à part.' : pro ? 'L\'URSSAF est déjà mise à part.' : '';
      const sub = [left > 1 ? 'Soit ~' + eur0(f.avail / left) + ' par jour.' : '', apart].filter(Boolean).join(' ');
      h += '<div class="fin-ep">' + dispo(can) + bubble + (sub ? '<p class="ep-month">' + esc(sub) + '</p>' : '') +
        (epOn() && !S.readOnly ? '<div><button type="button" class="btn primary sm" data-act="ep-suggest" data-amount="' + can + '">' + ico('epargne') + 'Mettre de côté</button></div>' : '') + '</div>';
    } else if (f.compte && f.low < 0) {
      // Le compte passe sous 0 d'ici la fin du mois (le gros chiffre le signale déjà) : rien de disponible.
      h += '<div class="fin-ep"><p class="ep-month">Rien de disponible : ' + (sv.today != null && sv.today < 0 ? 'ton compte est à découvert.' : 'ton compte passerait sous 0 d\'ici la fin du mois.') + info + '</p>' + bubble + '</div>';
    } else if (f.obj > 0 && (f.compte ? f.byEnd : f.avail) < 0) {
      h += '<div class="fin-ep"><p class="neg">Pour garder ' + esc(eur(f.obj)) + ' à la fin du mois, il manque <b>' + esc(eur(-(f.compte ? f.byEnd : f.avail))) + '</b>' + info + '</p>' + bubble + '</div>';
    } else {
      h += '<div class="fin-ep">' + dispo(0) + bubble + '</div>';
    }
  }
  h += '<button class="row" data-act="obj-open" data-m="' + esc(m) + '"' + (S.readOnly ? ' disabled' : '') + '><span class="row-ico">' + ico('target') + '</span><span class="row-main">' +
    '<span class="row-label">' + (obj != null ? 'Objectif de fin de mois' : 'Fixer un objectif de fin de mois') + '</span>' +
    '<span class="row-meta">' + (obj != null ? 'À garder sur ton compte · ' + (own ? 'seulement en ' + esc(mo) : 'tous les mois') : 'Combien veux-tu garder sur ton compte à la fin du mois ?') + '</span></span>' +
    (obj != null ? '<span class="row-amt">' + esc(eur(obj)) + '</span>' : '') + '</button>';
  pose(el, h);
}
const OBJ = { m: CUR, scope: 'tous', armed: false };
function openObjectif(m) {
  if (blocked() || !YM_RE.test(m || '')) return;
  Object.assign(OBJ, { m, scope: S.settings.objectifs[m] != null ? 'mois' : 'tous', armed: false });
  openPanel('Objectif de fin de mois', objFormHtml());
  setTimeout(() => { const a = $('#obj-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}
function objScopeHint() {
  return OBJ.scope === 'mois' ? 'Seulement pour ' + mLabel(OBJ.m) + ' : les autres mois ne changent pas.'
    : 'Pour tous les mois, sauf ceux que tu as réglés à part.';
}
function objFormHtml() {
  const m = OBJ.m, cur = objectifOf(m), own = S.settings.objectifs[m] != null, mo = MONTHS[pYM(m).m - 1];
  return '<p class="hint">Combien veux-tu garder sur ton compte à la fin du mois, pour bien commencer le mois suivant ? L\'appli te dit ensuite ce que tu peux encore dépenser et mettre de côté.</p>' +
    '<div class="field"><span class="field-label">À garder sur ton compte</span><div class="amount-wrap small"><input id="obj-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant à garder, en euros" value="' + (cur != null ? esc(amountStr(cur)) : '') + '"><span>€</span></div></div>' +
    '<div class="field"><span class="field-label">Pour</span><div class="seg" role="group" aria-label="Pour quels mois">' +
    '<button type="button" data-act="obj-scope" data-v="tous" aria-pressed="' + (OBJ.scope === 'tous') + '">Tous les mois</button>' +
    '<button type="button" data-act="obj-scope" data-v="mois" aria-pressed="' + (OBJ.scope === 'mois') + '">Seulement ' + esc(mo) + '</button></div>' +
    '<p class="hint" id="obj-scope-hint">' + esc(objScopeHint()) + '</p></div>' +
    '<p class="error" id="obj-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="obj-save">Enregistrer</button></div>' +
    (cur != null ? '<div><button type="button" class="btn ghost block" data-act="obj-del">' + (own ? 'Retirer l\'objectif ' + esc(deMois(pYM(m).m - 1)) : 'Retirer l\'objectif') + '</button></div>' : '');
}
function saveObjectif() {
  if (blocked()) return;
  const a = parseAmount($('#obj-amount').value);
  if (!(a >= 0)) { $('#obj-error').textContent = 'Indique un montant, par exemple 300.'; return; }
  const m = OBJ.m;
  // « Tous les mois » depuis un mois réglé à part : ce mois-là reprend le montant de tous les mois.
  const patch = OBJ.scope === 'mois' ? { objectifs: { [m]: a } } : Object.assign({ objectif: a }, S.settings.objectifs[m] != null ? { objectifs: { [m]: null } } : {});
  write(setDoc(uref('meta', 'settings'), patch, { merge: true }), OBJ.scope === 'mois' ? 'Objectif ' + deMois(pYM(m).m - 1) + ' enregistré' : 'Objectif enregistré pour tous les mois');
  closePanel();
}
function delObjectif(t) {
  if (blocked()) return;
  if (!OBJ.armed) { OBJ.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer'; return; }
  const m = OBJ.m, own = S.settings.objectifs[m] != null;
  write(setDoc(uref('meta', 'settings'), own ? { objectifs: { [m]: null } } : { objectif: null }, { merge: true }), own ? 'Objectif ' + deMois(pYM(m).m - 1) + ' retiré' : 'Objectif retiré');
  closePanel();
}

/* ----- solde du compte courant (patch 3, point 4) ----- */
// `soldes/{id}` = { montant, date, createdAt } : « le 20 octobre j'étais à −200 € » (historique jamais effacé).
// Seul compte ce qui se passe APRÈS le dernier solde noté : opérations datées après lui, fixes à leur jour,
// versements d'épargne, URSSAF à son échéance. Une opération datée avant ou le jour du solde est déjà dedans,
// sauf si on a répondu « pas encore passée » (`pointages/{id de l'opération}` = { passee: false, … }) :
// elle compte alors aujourd'hui (ou le lendemain si le solde est daté d'aujourd'hui : elle n'y est pas encore).
const addD = (d, k) => { const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + k); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const dimOf = m => new Date(pYM(m).y, pYM(m).m, 0).getDate();
const dShort = d => (+d.slice(8, 10) === 1 ? '1er' : +d.slice(8, 10)) + '\u00a0' + MONTHS[+d.slice(5, 7) - 1];
// Dernier solde noté ; avec une date T : le dernier noté ce jour-là ou avant.
function lastSolde(T) {
  let best = null;
  for (const x of S.soldes) {
    if (!DATE_RE.test(x.date || '') || (T && x.date > T) || !isFinite(Number(x.montant))) continue;
    if (!best || x.date > best.date || (x.date === best.date && (Number(x.createdAt) || 0) > (Number(best.createdAt) || 0))) best = x;
  }
  return best;
}
const pointageOf = id => trouve(S.pointages, id);
// Mouvements du compte entre le solde (exclu) et la date T (incluse) : { 'AAAA-MM-JJ': montant signé }.
function soldeMoves(L, T) {
  const D0 = L.date, ev = {}, late = TODAY > D0 ? TODAY : addD(D0, 1);
  const put = (d, v) => { if (d > D0 && d <= T && v) ev[d] = r2((ev[d] || 0) + v); };
  const op = (id, date, v) => { if (date > D0) put(date, v); else { const p = pointageOf(id); if (p && p.passee === false) put(late, v); } };
  for (const e of S.entries) if (DATE_RE.test(e.date || '')) op(e.id, e.date, (e.type === 'revenu' ? 1 : -1) * (Number(e.amount) || 0));
  // Patch 10 : mensualités des dettes à leur date (après le solde) ; remboursements en plus comme les opérations.
  for (const { e } of dettes()) { for (const l of e.lignes) put(l.date, -l.amount); for (const v of e.vers) op(v.id, v.date, -v.amount); }
  const on = epOn();
  if (on) for (const e of S.epargne) if ((e.op === 'depot' || e.op === 'retrait') && DATE_RE.test(e.date || '')) op(e.id, e.date, (e.op === 'retrait' ? 1 : -1) * (Number(e.amount) || 0));
  const seen = new Set(), from = soldeFrom(D0.slice(0, 7));
  // Patch 4 : l'URSSAF payée compte à sa vraie date, pour son vrai montant ; « pas encore payée » compte aujourd'hui
  // (ou à l'échéance si elle est plus tard). On remonte 3 mois de plus pour une URSSAF payée en retard après le solde.
  for (let m = addM(from, -3); m < from; m = addM(m, 1)) {
    if (!isPro() || !S.settings) break;
    const id = perId(m), p = paiementOf(id);
    if (!p || seen.has(id)) continue;
    seen.add(id);
    if (p.payee) put(p.date, -p.montant);
    else if (entCovered(m)) { const u = urssafPeriod(m), dl = ymd(u.dl); put(dl > late ? dl : late, -u.total); }
  }
  for (let m = from; m <= T.slice(0, 7); m = addM(m, 1)) {
    if (m >= D0.slice(0, 7)) {
      for (const r of S.recurring) if (r.start && r.start <= m && (!r.end || r.end >= m)) put(fixeDate(r, m), (r.type === 'revenu' ? 1 : -1) * (Number(r.amount) || 0));
      for (const p of S.periodiques) {
        if (!perDue(p, m)) continue;
        if (p.type === 'epargne') { if (on) put(fixeDate(p, m), -(Number(p.amount) || 0)); }
        else if (p.type === 'depense' || p.type === 'revenu') put(fixeDate(p, m), (p.type === 'revenu' ? 1 : -1) * (Number(p.amount) || 0));
      }
      // Patch 6 : un fixe hebdo à chacune de ses dates.
      for (const h of S.hebdo) for (const d of hebDates(h, m)) put(d, (h.type === 'revenu' ? 1 : -1) * (Number(h.amount) || 0));
    }
    // URSSAF : retirée du compte à son échéance (fin du mois suivant, ou du mois suivant le trimestre) ;
    // patch 4 : à la date et au montant réels si elle est notée payée, aujourd'hui au plus tôt si « pas encore ».
    if (isPro() && S.settings) {
      const id = perId(m);
      if (!seen.has(id)) {
        seen.add(id);
        const u = urssafPeriod(m), dl = ymd(u.dl), p = u.pay;
        if (p && p.payee) put(p.date, -p.montant);
        else if (p) put(dl > late ? dl : late, -u.total);
        else put(dl, -u.total);
      }
    }
  }
  return ev;
}
// Premier mois dont les opérations comptent après un solde noté en D0m : l'URSSAF du mois d'avant (ou du trimestre
// qui le contient) se paie après lui.
function soldeFrom(D0m) {
  if (!isPro() || !S.settings) return D0m;
  const p = addM(D0m, -1);
  if (S.settings.periodicite !== 'trimestrielle') return p;
  const { y, m } = pYM(p);
  return ym(y, Math.floor((m - 1) / 3) * 3 + 1);
}
// Solde prévu jour par jour pour le mois m (depuis le dernier solde) ; null sans solde ou pour un mois d'avant.
function soldeView(m) {
  const L = lastSolde(); if (!L) return null;
  const T = m + '-' + pad(dimOf(m));
  if (T < L.date) return null;
  // Opérations chargées à partir d'octobre de l'année d'avant, ou du dernier solde noté avant l'année (4 ans au plus,
  // voir entriesFromFor) : sans les mois depuis le solde (et ceux dont l'URSSAF se paie après lui), la prévision
  // serait fausse. On ne l'affiche pas plutôt que de se tromper.
  if (!entCovered(soldeFrom(L.date.slice(0, 7))) || !entCovered(m)) return null;
  const ev = soldeMoves(L, T), dates = Object.keys(ev).sort();
  let bal = Number(L.montant) || 0, i = 0;
  const at = d => { while (i < dates.length && dates[i] <= d) bal = r2(bal + ev[dates[i++]]); return bal; };
  const from = TODAY > L.date ? TODAY : L.date;
  const out = { L, end: 0, today: null, low: null, lowDate: null, firstNeg: null };
  for (let d = (m + '-01' > L.date ? m + '-01' : L.date); d <= T; d = addD(d, 1)) {
    const b = at(d);
    if (d === TODAY) out.today = b;
    if (d >= from && d.slice(0, 7) === m) {
      if (out.low === null || b < out.low) { out.low = b; out.lowDate = d; }
      if (b < 0 && !out.firstNeg) out.firstNeg = d;
    }
  }
  out.end = at(T);
  return out;
}

// Patch 5 (point 31) : solde du compte à la fin du mois m, à partir du dernier solde noté avant cette date (mêmes
// mouvements que soldeView : opérations, fixes, épargne, URSSAF). null avant le premier solde noté, ou quand les
// opérations nécessaires ne sont pas chargées : on n'invente rien.
function compteFin(m) {
  const T = m + '-' + pad(dimOf(m)), L = lastSolde(T);
  if (!L || !entCovered(soldeFrom(L.date.slice(0, 7))) || !entCovered(m)) return null;
  const ev = soldeMoves(L, T);
  let b = Number(L.montant) || 0;
  for (const k in ev) b += ev[k];
  return r2(b);
}
// Les 12 fins de mois de l'année y, et le point de départ de l'évolution : la fin de décembre d'avant si on la
// connaît, sinon le premier solde noté dans l'année.
function compteAnnee(y) {
  const v = [];
  for (let i = 1; i <= 12; i++) v.push(compteFin(ym(y, i)));
  let start = null;
  const prev = compteFin(ym(y - 1, 12));
  if (prev != null) start = { v: prev, txt: 'depuis le 1er janvier' };
  else {
    const first = S.soldes.filter(x => DATE_RE.test(x.date || '') && x.date.slice(0, 4) === String(y) && isFinite(Number(x.montant)))
      .sort((a, b) => a.date.localeCompare(b.date) || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0))[0];
    if (first) start = { v: r2(Number(first.montant)), txt: 'depuis ton solde du ' + dShort(first.date) };
  }
  let last = -1;
  v.forEach((x, i) => { if (x != null) last = i; });
  return { v, start, last, any: last >= 0 };
}

/* ----- calendrier du mois (patch 3) ----- */
// Ouvert en touchant le nom du mois : pastilles par type d'opération, un jour touché = résumé de ses opérations
// (fixes compris, à leur jour) et « + » à cette date ; le nom du mois = les 12 mois pour sauter directement.
const CAL = { open: false, sel: null, view: 'days', y: 0, dir: 0 };
const WDAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
function dayItems(m) {
  const d = monthData(m), out = {};
  const add = (day, it) => { (out[day] = out[day] || []).push(it); };
  // Patch 5 (points 11 et 14) : factures, autres revenus (sans URSSAF), dépenses, charges fixes : chacun sa pastille ;
  // un revenu fixe a la pastille des revenus.
  const revDot = it => (isPro() && !it.urssaf ? 'aut' : 'in');
  for (const e of d.ents) add(+String(e.date).slice(8, 10), Object.assign({ dot: e.type === 'revenu' ? revDot(e) : 'out' }, e));
  for (const f of d.recs.concat(d.pers)) add(+fixeDate(f, m).slice(8, 10), Object.assign({ dot: f.type === 'revenu' ? revDot(f) : 'fix' }, f));
  for (const t of d.dets.concat(d.detv)) add(+t.date.slice(8, 10), Object.assign({ dot: t.kind === 'det' ? 'fix' : 'out' }, t));
  for (const h of d.hebs) for (const x of h.dates) add(+x.slice(8, 10), Object.assign({ dot: h.type === 'revenu' ? revDot(h) : 'fix' }, h, { amount: h.unit, n: 0 }));
  for (const e of d.eps) add(+String(e.date).slice(8, 10), Object.assign({ dot: 'ep' }, e));
  for (const a of d.autos) add(+fixeDate(a, m).slice(8, 10), Object.assign({ dot: 'ep' }, a));
  // URSSAF à payer ce mois-ci (déclaration du mois ou du trimestre précédent), le jour de l'échéance ;
  // patch 4 : le jour où elle a été payée (montant réel), même si c'est avant l'échéance ou en retard.
  if (isPro() && S.settings) {
    const seen = new Set();
    for (let k = 0; k <= 4; k++) {
      const x = addM(m, -k), id = perId(x);
      if (seen.has(id)) continue;
      seen.add(id);
      const p = paiementOf(id);
      if (!(p && p.payee) && !entCovered(x)) continue;
      const u = urssafPeriod(x), when = p && p.payee ? p.date : ymd(u.dl);
      if (when.slice(0, 7) === m && u.total > 0) add(+when.slice(8, 10), { dot: 'urs', kind: 'urs', label: u.title, paid: !!(p && p.payee), amount: u.total });
    }
  }
  return out;
}
// Patch 12 : trois morceaux (en-tête, « Opérations / Dépenses », grille) : l'interrupteur est gardé d'un rendu à l'autre.
function monthCalParts() {
  const m = S.month, { y, m: mm } = pYM(m);
  const icon = id => ico(id);
  if (CAL.view === 'months') {
    const cy = CAL.y || y;
    return { head: '<div class="cal-head"><button type="button" class="icon-btn" data-mc="prevy" aria-label="Année précédente">' + icon('left') + '</button><span class="cal-title static">' + cy + '</span><button type="button" class="icon-btn" data-mc="nexty" aria-label="Année suivante">' + icon('right') + '</button></div>', body:
      '<div class="cal-months">' + MS.map((s, i) => '<button type="button" class="cal-m' + (cy === y && i + 1 === mm ? ' sel' : '') + (ym(cy, i + 1) === CUR ? ' today' : '') + '" data-mc="m" data-m="' + ym(cy, i + 1) + '" aria-label="' + MONTHS[i] + ' ' + cy + '">' + cap(s) + '</button>').join('') + '</div>' +
      '<div class="cal-foot"><span></span><button type="button" class="link" data-mc="m" data-m="' + CUR + '">Ce mois-ci</button></div>' };
  }
  const items = ready() ? dayItems(m) : {}, n = new Date(y, mm, 0).getDate(), first = (new Date(y, mm - 1, 1).getDay() + 6) % 7;
  // Vue « Dépenses » : ce qui sort chaque jour (fixes et dettes à leur jour ; ni épargne ni URSSAF), quatre teintes.
  const dep = GR.cal === 'dep', tot = {};
  if (dep) for (const d in items) { const v = r2(items[d].reduce((a, i) => a + (i.type === 'depense' ? Number(i.amount) || 0 : 0), 0)); if (v > 0) tot[d] = v; }
  const niv = niveaux(Object.values(tot)), court = v => (cache() ? '••' : v >= 9999.5 ? Math.round(v / 1000) + 'k' : NUM0.format(Math.max(1, Math.round(v))));
  const head = '<div class="cal-head"><button type="button" class="icon-btn" data-mc="prev" aria-label="Mois précédent">' + icon('left') + '</button>' +
    '<button type="button" class="cal-title" data-mc="months" aria-label="Choisir un autre mois">' + esc(cap(mLabel(m))) + icon('down') + '</button>' +
    '<button type="button" class="icon-btn" data-mc="next" aria-label="Mois suivant">' + icon('right') + '</button></div>';
  let h = '<div class="cal-grid mcal' + (dep ? ' heat' : '') + '" role="grid">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(w => '<span class="cal-wd" aria-hidden="true">' + w + '</span>').join('');
  for (let i = 0; i < first; i++) h += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const its = items[d] || [], kinds = ['in', 'aut', 'out', 'fix', 'ep', 'urs'].filter(k => its.some(i => i.dot === k));
    const v = m + '-' + pad(d);
    h += '<button type="button" class="cal-d' + (CAL.sel === d ? ' sel' : '') + (v === TODAY ? ' today' : '') + (tot[d] ? ' hq' + niv(tot[d]) : '') + '" data-mc="day" data-d="' + d + '" aria-label="' + d + ' ' + MONTHS[mm - 1] + (dep ? (tot[d] ? ', ' + esc(eur(tot[d])) + ' de dépenses' : '') : its.length ? ', ' + plural(its.length, 'opération') : '') + '">' +
      '<span>' + d + '</span>' + (dep ? '<small>' + (tot[d] ? court(tot[d]) : '') + '</small>' : '<span class="dots" aria-hidden="true">' + kinds.map(k => '<i class="cdot d-' + k + '"></i>').join('') + '</span>') + '</button>';
  }
  h += '</div>';
  if (dep) {
    const sum = r2(Object.values(tot).reduce((a, b) => a + b, 0));
    h += '<div class="heat-leg"><span>' + (sum > 0 ? '<b>' + esc(eur(sum)) + '</b> en ' + MONTHS[mm - 1] : 'Aucune dépense') + '</span><span class="sc" aria-hidden="true">moins <i class="hq1"></i><i class="hq2"></i><i class="hq3"></i><i class="hq4"></i> plus</span></div>';
  } else h += '<div class="cal-legend" aria-hidden="true"><span><i class="cdot d-in"></i>' + (isPro() ? 'Facture' : 'Revenu') + '</span>' + (isPro() ? '<span><i class="cdot d-aut"></i>Autre revenu</span>' : '') + '<span><i class="cdot d-out"></i>Dépense</span><span><i class="cdot d-fix"></i>Charge fixe</span>' +
    (epOn() ? '<span><i class="cdot d-ep"></i>Épargne</span>' : '') + (isPro() ? '<span><i class="cdot d-urs"></i>URSSAF</span>' : '') + '</div>';
  if (CAL.sel) {
    const d = CAL.sel, its = items[d] || [], dt = new Date(y, mm - 1, d), date = m + '-' + pad(d), rate = its.length ? monthData(m).rate : 0;
    const row = it => {
      if (it.kind === 'urs') return '<div class="row static"><span class="row-ico urs">' + icon('calc') + '</span><span class="row-main"><span class="row-label">' + elib(it.label) + '</span><span class="row-meta">' + (it.paid ? 'payée ce jour-là' : 'à payer au plus tard ce jour-là') + '</span></span><span class="row-amt">' + MINUS + eur(it.amount) + '</span></div>';
      return rowHtml(it, rate);
    };
    h += '<div class="day-bubble" role="group" aria-label="' + esc(cap(WDAY[dt.getDay()]) + ' ' + d + ' ' + MONTHS[mm - 1]) + '"><p class="db-title">' + esc(cap(WDAY[dt.getDay()]) + ' ' + (d === 1 ? '1er' : d) + ' ' + MONTHS[mm - 1]) + '</p>' +
      (its.length ? '<div>' + its.map(row).join('') + '</div>' : '<p class="empty">Rien de noté ce jour-là.</p>') +
      (S.readOnly ? '' : '<button type="button" class="btn ghost sm" data-act="add-at" data-date="' + date + '">' + icon('plus') + 'Ajouter le ' + (d === 1 ? '1er' : d) + ' ' + MONTHS[mm - 1] + '</button>') + '</div>';
  }
  return { head, body: h };
}
const MC_SEG = '<div class="seg g-vue" id="mc-mode" role="group" aria-label="Ce que montre le calendrier"><button type="button" data-mc="vue" data-v="ops">Opérations</button><button type="button" data-mc="vue" data-v="dep">Dépenses</button></div>';
function fillMonthCal(box) {
  const p = monthCalParts();
  if (!$('.mc-body', box)) box.innerHTML = '<div class="mc-head"></div>' + MC_SEG + '<div class="mc-body"></div>';
  $('.mc-head', box).innerHTML = p.head; $('.mc-body', box).innerHTML = p.body;
  $('#mc-mode', box).hidden = CAL.view === 'months';
  segPress('#mc-mode', GR.cal === 'dep' ? 'dep' : 'ops');
}
function openMonthCal(anchor) {
  CAL.open = true; CAL.view = 'days'; CAL.y = 0; CAL.dir = 0;
  CAL.sel = S.month === CUR ? NOW.getDate() : null;
  const box = openPopover(anchor, '', { label: 'Calendrier du mois', width: 360, cls: 'pop-cal pop-mcal' + (isPro() ? ' pro' : ''), onClose: () => { CAL.open = false; } });
  fillMonthCal(box); setPopAnchor(anchor);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-mc]'); if (!b) return;
    const c = b.dataset.mc;
    if (c === 'vue') { // patch 12 : l'interrupteur glisse, la grille change en fondu court
      if ((GR.cal === 'dep') === (b.dataset.v === 'dep')) return;
      setGraph('cal', b.dataset.v); segPress('#mc-mode', b.dataset.v);
      afterPaint(() => refreshMonthCal());
      return;
    }
    if (c === 'prev' || c === 'next') { CAL.sel = null; CAL.dir = c === 'prev' ? -1 : 1; setMonth(addM(S.month, CAL.dir), CAL.dir); }
    else if (c === 'months') { CAL.view = 'months'; CAL.y = pYM(S.month).y; refreshMonthCal(); }
    else if (c === 'prevy' || c === 'nexty') { CAL.y += c === 'prevy' ? -1 : 1; CAL.dir = c === 'prevy' ? -1 : 1; refreshMonthCal(); }
    else if (c === 'm') { CAL.view = 'days'; CAL.sel = b.dataset.m === CUR ? NOW.getDate() : null; closePop(); if (b.dataset.m !== S.month) setMonth(b.dataset.m, b.dataset.m > S.month ? 1 : -1); }
    else if (c === 'day') { const d = +b.dataset.d; CAL.sel = CAL.sel === d ? null : d; refreshMonthCal(); const bb = popBox() && popBox().querySelector('.day-bubble'); if (bb) riseIn(bb); }
  });
}
// Redessine le calendrier ouvert (changement de mois, données arrivées) et le recale sous la pilule du mois.
function refreshMonthCal() {
  if (!CAL.open || !popOpen()) return;
  const box = popBox(); if (!box) return;
  fillMonthCal(box);
  const t = $('#ctx .mtitle'); if (t) setPopAnchor(t);
  // Changement de mois (ou d'année) depuis le calendrier : la grille glisse dans le sens choisi.
  if (CAL.dir) { anim($('.cal-grid, .cal-months', box), [{ opacity: 0, transform: 'translateX(' + (CAL.dir * 22) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: SPRING }); CAL.dir = 0; }
}

// Choix de l'année (patch 3) : touche l'année en haut de l'écran Année.
const YP = { open: false };
// Patch 8 : `o` facultatif ({ value, label, onPick }) : la même fenêtre sert à choisir l'année à effacer.
function openYearPick(anchor, o) {
  o = o || null;
  const cur = o ? o.value : S.year;
  if (!o) YP.open = true;
  const cy = NOW.getFullYear();
  let lo = Math.min(cy - 4, cur);
  const yearOf = v => { const n = parseInt(String(v || '').slice(0, 4), 10); return n > 1999 && n < 2100 ? n : null; };
  for (const v of [].concat(S.recurring.map(r => r.start), S.periodiques.map(p => p.start), S.epargne.map(e => e.date), S.soldes.map(x => x.date), S.dettes.map(x => x.start), Object.keys((S.settings && S.settings.taux) || {}))) {
    const y = yearOf(v); if (y && y < lo) lo = y;
  }
  const hi = Math.max(cy + 1, cur), ys = [];
  for (let y = lo; y <= hi; y++) ys.push(y);
  const box = openPopover(anchor, '<p class="pop-title">' + esc(o && o.label || 'Choisir l\'année') + '</p><div class="cal-months">' + ys.map(y =>
    '<button type="button" class="cal-m' + (y === cur ? ' sel' : '') + (y === cy ? ' today' : '') + '" data-y="' + y + '" aria-label="' + y + (y === cy ? ', cette année' : '') + '">' + y + '</button>').join('') + '</div>' +
    '<div class="cal-foot"><span></span><button type="button" class="link" data-y="' + cy + '">Cette année</button></div>', { label: o && o.label || 'Choisir l\'année', width: 300, cls: 'pop-cal', onClose: () => { if (!o) YP.open = false; } });
  const sel = box.querySelector('.cal-m.sel'); if (sel) sel.focus({ preventScroll: true });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-y]'); if (!b) return;
    const y = +b.dataset.y; closePop();
    if (o) { o.onPick(y); return; }
    if (y !== S.year) setYear(y, y > S.year ? 1 : -1);
  });
}

/* ----- vue Fixes ----- */
function renderFixes() {
  AB.carte(); // patch 17
  const ok = ready(), on = epOn(), pro = isPro();
  const active = x => x.start && x.start <= CUR && (!x.end || x.end >= CUR);
  const recs = S.recurring.map(r => Object.assign({ kind: 'rec', freq: 'mois' }, r));
  const pers = S.periodiques.filter(p => PER_TYPES.includes(p.type) && perStep(p) && (p.type !== 'epargne' || on)).map(p => Object.assign({ kind: 'per' }, p));
  // Patch 6 : fixes hebdo (start = mois du premier passage pour les filtres, startDate = sa date).
  const hebs = S.hebdo.filter(hebOk).map(h => Object.assign({ kind: 'heb', freq: 'semaine' }, h, { start: h.start.slice(0, 7), startDate: h.start }));
  // Patch 10 : mensualités des dettes (du premier au dernier mois payé), à modifier depuis le détail de la dette.
  const dets = dettes().filter(x => x.e.lignes.length).map(({ d, e }) => { const a = e.lignes[0].m, z = e.lignes[e.lignes.length - 1].m; return { kind: 'det', freq: 'mois', id: d.id, type: 'depense', label: d.label, start: a, end: z, jour: d.jour || 1, amount: mensAt(d, CUR < a ? a : CUR > z ? z : CUR) }; });
  const all = recs.concat(pers, hebs, dets);
  const act = all.filter(active), up = all.filter(r => r.start > CUR && !(r.end && r.end < r.start)), ended = all.filter(r => r.end && r.end < CUR && r.end >= r.start);
  const rev = act.filter(r => r.type === 'revenu'), epx = act.filter(r => r.kind === 'per' && r.type === 'epargne');
  const dep = act.filter(r => r.type !== 'revenu' && !(r.kind === 'per' && r.type === 'epargne'));
  const perMonth = x => (x.freq === 'semaine' ? (Number(x.amount) || 0) * 52 / 12 : (Number(x.amount) || 0) / (FREQ[x.freq] || 1));
  const rate = rateTot(NOW.getFullYear());
  const revM = r2(rev.reduce((a, x) => a + perMonth(x) * (pro && x.urssaf ? 1 - (foyer().propre ? rateIt(x, NOW.getFullYear()) : rate) / 100 : 1), 0));
  const depM = r2(dep.reduce((a, x) => a + perMonth(x), 0)), epM = r2(epx.reduce((a, x) => a + perMonth(x), 0));
  const left = r2(revM - depM - epM);
  const smooth = act.some(x => x.freq !== 'mois');
  pose($('#fix-totals'),
    // Patch 5 (point 22) : un résultat négatif est normal sans les factures : « il manque », sans rouge.
    '<div class="fix-main"><span>Après les fixes, ' + (ok && left < 0 ? 'il manque' : 'il te reste') + '</span><strong>' + (ok ? eur(Math.abs(left)) : '…') + '</strong><span>par mois' + (smooth ? ' (' + (act.some(x => x.freq === 'semaine') ? 'hebdos, ' : '') + 'trimestriels et annuels comptés en moyenne)' : '') + '</span>' +
    (ok && left < 0 ? '<p class="hint">' + (pro ? 'Sans tes factures ni tes revenus variables.' : 'Sans tes revenus variables.') + '</p>' : '') + '</div>' +
    '<div class="fix-small"><div><span><i class="sw s-fixes"></i>Charges fixes</span><b>' + (ok ? eur(depM) : '…') + '</b></div>' +
    '<div><span><i class="sw s-net"></i>Revenus fixes' + (pro && rev.some(x => x.urssaf) ? ' nets' : '') + '</span><b>' + (ok ? eur(revM) : '…') + '</b></div>' +
    (on ? '<div><span><i class="sw s-ep"></i>Épargne auto</span><b>' + (ok ? eur(epM) : '…') + '</b></div>' : '') + '</div>');
  if (ok) rollNumber($('#fix-totals .fix-main strong'), 'fixes', Math.abs(left)); // patch 4 : le montant défile
  const list = $('#fix-list');
  if (!ok) { pose(list, '<p class="empty">Chargement…</p>'); return; }
  const row = r => {
    const isRev = r.type === 'revenu', isEp = r.kind === 'per' && r.type === 'epargne';
    const nx = r.freq !== 'mois' && r.kind !== 'heb' && active(r) ? perNext(r, CUR) : null;
    // Patch 4 : « à partir d'août » (élision), comme partout ailleurs.
    // Patch 5 (point 21) : plus de « chaque mois » (le « /mois » le dit) ni de « depuis… » pour un fixe déjà en cours ;
    // le jour où il passe, la fin et la prochaine échéance restent.
    const j = r.kind === 'det' ? r.jour : jourOf(r.id) || 1;
    const meta = [r.kind === 'heb' ? 'chaque ' + WDAYS[r.wday - 1] : 'le ' + (j === 1 ? '1er' : j)];
    if (r.kind === 'heb' && r.startDate > TODAY) meta.push('dès le ' + dShort(r.startDate));
    else if (r.start > CUR) meta.push('à partir ' + deMS(r.start));
    if (r.end) meta.push('jusqu\'à ' + mShort(r.end));
    if (nx) meta.push(nx === CUR ? 'échéance ce mois-ci' : 'prochaine : ' + mLabel(nx));
    if (isRev && pro) meta.push(r.urssaf ? 'soumis URSSAF' : 'sans URSSAF');
    const cat = !isRev && !isEp ? catTxt(r) : null;
    // Patch 4 : charges fixes dans la couleur des Fixes, revenus et épargne dans les leurs.
    const ic = '<span class="row-ico ' + (isEp ? 'ep' : isRev ? (pro && !r.urssaf ? 'aut' : 'in') : r.kind === 'det' ? 'dt' : 'fix') + '">' + ico(isEp ? 'epargne' : isRev ? 'in' : r.kind === 'det' ? 'calc' : 'out') + quiBadge(r) + '</span>';
    return '<button class="row" data-act="' + ROW_ACT[r.kind] + '" data-id="' + esc(r.id) + '">' + ic + '<span class="row-main"><span class="row-label">' + elib(r.label) + '</span><span class="row-meta">' + (cat ? '<span class="cat">' + esc(cat) + '</span> · ' : '') + esc(meta.join(' · ')) + '</span></span>' +
      '<span class="row-amt' + (isEp ? ' ep' : isRev ? (pro && !r.urssaf ? ' aut' : ' in') : '') + '">' + (isRev ? '+' : MINUS) + eur(r.amount) + '<small>' + FREQ_UNIT[r.freq] + '</small></span></button>';
  };
  const sortA = arr => arr.slice().sort((a, b) => perMonth(b) - perMonth(a));
  // Patch 5 (point 30) : deux blocs, côte à côte sur grand écran (charges | revenus, épargne, à venir, terminés).
  let h = '<div class="fx-c1">';
  h += '<section class="group"><div class="group-head"><h3>Charges</h3><span class="sum">' + (dep.length ? MINUS + eur(depM) + '/mois' : '') + '</span></div>' + (dep.length ? sortA(dep).map(row).join('') : '<p class="empty">Aucune charge fixe pour l\'instant. Ajoute ton loyer, tes abonnements, tes crédits… avec <b>+</b>.</p>') + '</section>';
  h += '</div><div class="fx-c2">';
  if (rev.length) h += '<section class="group"><div class="group-head"><h3>Revenus</h3><span class="sum">+' + eur(rev.reduce((a, x) => a + perMonth(x), 0)) + '/mois</span></div>' + sortA(rev).map(row).join('') + '</section>';
  if (epx.length) h += '<section class="group"><div class="group-head"><h3>Épargne automatique</h3><span class="sum">' + MINUS + eur(epM) + '/mois</span></div>' + sortA(epx).map(row).join('') + '</section>';
  if (up.length) h += '<section class="group"><div class="group-head"><h3>À venir</h3></div>' + sortA(up).map(row).join('') + '</section>';
  if (ended.length) h += '<section class="group"><button class="group-head" data-act="toggle-ended" aria-expanded="' + S.showEnded + '"><span class="gh-left">' + ico('right', 'chev') + '<span class="h3">Terminés · ' + ended.length + '</span></span></button>' + (S.showEnded ? sortA(ended).map(row).join('') : '') + '</section>';
  pose(list, h + '</div>');
}

/* ----- vue Année ----- */
function yearData(y) {
  const months = [];
  for (let i = 1; i <= 12; i++) { const d = monthData(ym(y, i)); d.fut = d.m > CUR; d.now = d.m === CUR; months.push(d); }
  const counted = months.filter(d => !d.fut);
  const T = { brut: 0, base: 0, urssaf: 0, net: 0, dep: 0, ep: 0, reste: 0 };
  for (const d of counted) for (const k in T) T[k] += d[k];
  for (const k in T) T[k] = r2(T[k]);
  const n = counted.length;
  const map = new Map();
  for (const d of counted) for (const it of d.items) if (it.type !== 'revenu') {
    const k = norm(it.label); const c = map.get(k) || { k, label: it.label, total: 0, rec: false, items: [] };
    c.total += Number(it.amount) || 0; if (it.kind !== 'entry' && it.kind !== 'detv') c.rec = true; if (isDette(it)) c.dt = true; c.items.push(Object.assign({ m: d.m }, it)); map.set(k, c);
  }
  return { months, counted, n, T, avg: n ? r2(T.reste / n) : 0, avgDep: n ? r2(T.dep / n) : 0, top: Array.from(map.values()).sort((a, b) => b.total - a.total) };
}
let lastChartW = 0, YD = null, YC = null, yCpt = false;
function renderAnnee() {
  const y = S.year, ok = ready(), yd = yearData(y), T = yd.T, pro = isPro(), on = epOn();
  YD = yd;
  // Patch 5 (point 31) : interrupteur « Sur mon compte / Reste de l'année », même réglage que l'écran Mois
  // (propre à l'appareil), affiché dès qu'une fin de mois de l'année est connue grâce à un solde noté.
  YC = ok ? compteAnnee(y) : null;
  const k = $('#kpis');
  let seg = $('#y-mode', k);
  // Patch 6 : pendant le chargement d'une autre année (flèches), l'interrupteur et la vue choisie restent en place.
  const keep = !ok && !!seg;
  const was = yCpt;
  yCpt = (keep || !!(YC && YC.any)) && lsGet('pf-vue-compte') !== '0';
  // Retour sur l'APK 79 : basculer doit être aussi doux que dans l'écran Mois (même fond qui glisse, montant qui
  // défile, barres qui repoussent, tableau en fondu), pas un écran qui change d'un coup. Patch 6 : seulement un vrai
  // geste sur l'interrupteur (même année déjà affichée), jamais l'arrivée des données d'une autre année.
  const switched = ok && yShown === y && was !== yCpt && YC && YC.any && S.view === 'annee' && !S.deferYear;
  // Données arrivées après un chargement : les barres poussent comme pour une année déjà chargée (setYear).
  const arrived = ok && yWait === y && S.view === 'annee';
  yShown = ok ? y : null; yWait = ok ? null : y;
  const n = yd.n, neg = T.reste < 0;
  // Patch 5 (point 23) : mêmes mots que l'écran Mois ; « Mis de côté » et « Total épargné » réunis en une case.
  const mini = (sw, label, v, sub) => '<div class="mini"><span><i class="sw ' + sw + '"></i>' + label + '</span><b>' + (ok ? eur(v) : '…') + '</b>' + (sub && ok ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  const epTot = yd.n ? r2(comptes(yd.counted[yd.n - 1].m).reduce((a, c) => a + c.solde, 0)) : 0;
  const epSub = Math.abs(T.ep) >= 0.5 ? (T.ep > 0 ? '+' : MINUS) + eur0(Math.abs(T.ep)) + ' cette année' : '';
  const nMini = (pro ? (T.brut - T.base > 0.004 ? 4 : 3) : 1) + 1 + (on ? 1 : 0); // cases, pour des rangées pleines
  const minis = '<div class="minis n' + nMini + '">' + (pro ? mini('s-brut', 'Revenus bruts', T.base) + mini('s-urssaf', 'URSSAF', T.urssaf) + (T.brut - T.base > 0.004 ? mini('s-autres', 'Autres revenus', r2(T.brut - T.base)) : '') + mini('s-net', 'Revenus nets', T.net) : mini('s-net', 'Revenus', T.brut)) +
    mini('s-dep', 'Dépenses', T.dep) + (on ? mini('s-ep', 'Épargne', epTot, epSub) : '') + '</div>';
  // L'interrupteur reste le même élément d'un rendu à l'autre (comme dans l'écran Mois) : seul son état change, ce
  // qui garde le glissement de son fond. Le reste du haut de l'écran est redessiné après lui.
  if ((YC && YC.any) || keep) {
    if (!seg) {
      k.insertAdjacentHTML('afterbegin', '<div class="seg hero-mode" id="y-mode" role="group" aria-label="Gros chiffre : ton compte ou le reste de l\'année">' +
        '<button type="button" data-act="hero-mode" data-v="compte">Sur mon compte</button><button type="button" data-act="hero-mode" data-v="reste">Reste de l\'année</button></div>');
      seg = $('#y-mode', k);
    }
    $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === 'compte') === yCpt)));
  } else if (seg) { seg.remove(); seg = null; }
  const put = html => pose(k, html, seg);
  if (yCpt && !YC) {
    put('<p class="eyebrow">Sur ton compte' + oeil() + '</p><p class="big">…</p><p class="hero-sub"><span>Chargement…</span></p>' + minis);
  } else if (yCpt) {
    // Dernière fin de mois connue (décembre en général : prévision pour les mois à venir) et évolution depuis le
    // début de l'année (ou depuis le premier solde noté dans l'année).
    const i = YC.last, mi = ym(y, i + 1), v = YC.v[i], diff = YC.start ? r2(v - YC.start.v) : null;
    put('<p class="eyebrow">' + (mi >= CUR ? 'Prévu sur ton compte le ' : 'Sur ton compte le ') + esc(dShort(mi + '-' + pad(dimOf(mi)))) + oeil() + '</p>' +
      '<p class="big ' + (v < 0 ? 'neg' : 'pos') + '">' + grosEur(v) + '</p>' +
      '<p class="hero-sub"><span>' + (diff == null ? 'Calculé à partir des soldes que tu as notés.' : '<b' + (diff < 0 ? ' class="neg"' : '') + '>' + (diff > 0 ? '+' : diff < 0 ? MINUS : '') + esc(eur(Math.abs(diff))) + '</b> ' + esc(YC.start.txt)) + '</span></p>' + minis);
    fitBig($('#kpis .big'), v); rollNumber($('#kpis .big'), 'annee', v); // même clé dans les deux vues : le montant défile de l'un à l'autre
  } else {
    put('<p class="eyebrow">' + (neg ? 'Il manque sur l\'année' : 'Reste de l\'année') + oeil() + '</p>' +
      '<p class="big ' + (ok ? (neg ? 'neg' : 'pos') : '') + '">' + (ok ? grosEur(Math.abs(T.reste)) : '…') + '</p>' +
      '<p class="hero-sub"><span>' + (!ok ? 'Chargement…' : n === 0 ? 'L\'année ' + y + ' n\'a pas encore commencé.' : 'soit <b>' + esc(eur(yd.avg)) + '</b> par mois en moyenne, sur ' + n + ' mois') + '</span></p>' + minis);
    if (ok) { fitBig($('#kpis .big'), Math.abs(T.reste)); rollNumber($('#kpis .big'), 'annee', Math.abs(T.reste)); } else rollNumber(null, 'annee', null);
  }
  // Patch 12 : barres ou courbe, pour le compte comme pour le reste de chaque mois (même choix) ; rien sans aucune donnée.
  const gt = $('#y-chart-type'), courbe = GR.annee === 'courbe';
  if (ok) gt.hidden = !yCpt && !yd.months.some(d => d.reste);
  segPress('#y-chart-type', courbe ? 'courbe' : 'barres');
  $('#chart-title').textContent = yCpt ? 'Sur ton compte à la fin de chaque mois' : 'Reste de chaque mois';
  if (yCpt) {
    const f = YC ? YC.v.findIndex(x => x != null) : -1, futur = YC && YC.v.some((x, i) => x != null && ym(y, i + 1) > CUR);
    $('#y-period').textContent = !YC ? '' : 'Calculé à partir des soldes que tu as notés' + (f > 0 ? ' (rien avant ' + (/^[aeiouyàâéèêîôû]/i.test(MONTHS[f]) ? 'd\'' : '') + MONTHS[f] + ')' : '') + '.' + (futur ? ' Les mois à venir sont des prévisions (fixes seulement), en ' + (courbe ? 'pointillés.' : 'pâle.') : '');
    const rouge = '<span><i class="sw" style="background:var(--neg)"></i>À découvert</span>';
    pose($('#chart-legend'), '<span><i class="sw s-reste"></i>Sur ton compte</span>' + (courbe ? (futur ? '<span><i class="dash prevu"></i>Prévu</span>' : '') + (YC && YC.v.some(x => x < 0) ? rouge : '') : rouge));
  } else {
    $('#y-period').textContent = !ok || n === 0 ? '' : n === 12 ? 'Année ' + y + ' complète.' : 'De janvier à ' + MONTHS[n - 1] + ' ' + y + '. Les mois suivants sont des prévisions (fixes seulement), en ' + (courbe ? 'pointillés.' : 'pâle.');
    const manque = !courbe || (ok && yd.months.some(d => d.reste < 0));
    pose($('#chart-legend'), '<span><i class="sw s-reste"></i>Reste</span>' + (courbe && ok && yd.months.some(d => d.fut) ? '<span><i class="dash prevu"></i>Prévu</span>' : '') + (manque ? '<span><i class="sw" style="background:var(--neg)"></i>Manque</span>' : '') + (ok && yd.n ? '<span><i class="dash"></i>Reste moyen ' + esc(eur0(yd.avg)) + '</span>' : ''));
  }
  lastChartW = 0; renderChart();
  if ((switched || arrived) && !courbe) growBars($$('#chart .b-pos, #chart .b-neg'));
  S.deferYear = false; renderAnneeBottom(yd, ok, pro, on); // patch 14 : tout est dessiné avant le départ (arrivé après, le bas de l'écran figeait l'image)
  if (switched) anim($('#y-table'), [{ opacity: 0.25 }, { opacity: 1 }], { duration: 320, easing: EASE });
}
let yShown = null, yWait = null; // patch 6 : année affichée avec ses données / en attente de ses données
function renderAnneeBottom(yd, ok, pro, on) {
  const y = yd.months[0].m.slice(0, 4), T = yd.T;
  // Fonds des deux sélecteurs du haut : créés après l'arrivée de l'écran (avant : deux mises en page de plus au toucher).
  if ($('#y-mode')) segInit($('#y-mode'));
  if (!$('#y-chart-type').hidden) segInit($('#y-chart-type'));
  let rows = '';
  // Patch 3 : colonne Épargne = total sur les comptes à la fin du mois, avec le mouvement du mois en petit.
  const epTot = m => r2(comptes(m).reduce((a, c) => a + c.solde, 0));
  const epCell = d => '<td>' + n0(epTot(d.m)) + (d.ep ? '<small class="ep-mv">' + (d.ep > 0 ? '+' : MINUS) + n0(Math.abs(d.ep)) + '</small>' : '') + '</td>';
  for (const d of yd.months) {
    const cls = ['go', d.fut ? 'fut' : '', d.now ? 'now' : ''].join(' ');
    // Patch 5 (point 31) : en « Sur mon compte », la dernière colonne = solde à la fin du mois (« — » avant le premier solde noté).
    const cv = yCpt && YC ? YC.v[pYM(d.m).m - 1] : null;
    const last = yCpt ? '<td class="' + (cv == null || d.fut ? '' : cv < 0 ? 'neg' : 'pos') + '">' + (cv == null ? '—' : n0(cv)) + '</td>'
      : '<td class="' + (d.fut ? '' : (d.reste < 0 ? 'neg' : 'pos')) + '">' + n0(d.reste) + '</td>';
    rows += '<tr class="' + cls + '" data-act="goto-month" data-month="' + d.m + '"><td><button class="cell-btn" data-act="goto-month" data-month="' + d.m + '" aria-label="' + cap(MONTHS[pYM(d.m).m - 1]) + '"><span class="m-l">' + cap(MONTHS[pYM(d.m).m - 1]) + '</span><span class="m-s">' + cap(MS[pYM(d.m).m - 1]) + '</span></button>' + (d.fut ? '<small class="prev-l">prévision</small>' : '') + '</td>' +
      '<td>' + n0(d.net) + '</td><td>' + n0(d.dep) + '</td>' + (on ? epCell(d) : '') + last + '</tr>';
  }
  // Total de la colonne « Compte » : l'évolution depuis le début de l'année (ou le premier solde noté).
  const cDiff = yCpt && YC && YC.start ? r2(YC.v[YC.last] - YC.start.v) : null;
  const lastFoot = yCpt ? '<td class="' + (cDiff == null ? '' : cDiff < 0 ? 'neg' : 'pos') + '">' + (cDiff == null ? '—' : (cDiff > 0 ? '+' : '') + n0(cDiff) + '<small class="ep-mv yr">évolution</small>') + '</td>'
    : '<td class="' + (T.reste < 0 ? 'neg' : 'pos') + '">' + n0(T.reste) + '</td>';
  pose($('#y-table'), ok ? '<table><caption>Montants en euros, arrondis' + (yd.n && yd.n < 12 ? '. Total sans les prévisions' + (yCpt ? ', sauf Compte' : '') + '.' : '') + '</caption><thead><tr><th>Mois</th><th>' + (pro ? 'Nets' : 'Revenus') + '</th><th>Dépenses</th>' + (on ? '<th>Épargne<small>total</small></th>' : '') + (yCpt ? '<th>Compte<small>fin du mois</small></th>' : '<th>Reste</th>') + '</tr></thead><tbody>' + rows + '</tbody>' +
    '<tfoot><tr><td>Total</td><td>' + n0(T.net) + '</td><td>' + n0(T.dep) + '</td>' + (on ? '<td>' + (T.ep < -0.5 ? MINUS : '+') + n0(Math.abs(T.ep)) + '<small class="ep-mv yr">sur l\'année</small></td>' : '') + lastFoot + '</tr></tfoot></table>' : '<p class="empty">Chargement…</p>');
  // Où part l'argent : 6 premiers libellés + « Autres », en % du total des dépenses.
  const TOPN = 6, top = yd.top.slice(0, TOPN), rest = yd.top.slice(TOPN), tot = T.dep || 1;
  const others = rest.length ? { k: '__autres', label: 'Autres', total: rest.reduce((a, c) => a + c.total, 0), n: rest.length } : null;
  const maxT = Math.max(top.length ? top[0].total : 0, others ? others.total : 0) || 1;
  const topRow = c => '<button class="top-row" data-act="top-open" data-k="' + esc(c.k) + '"><span class="l">' + elib(c.label) + (c.n ? '<small>' + c.n + ' libellés</small>' : c.rec ? '<small>fixe</small>' : '') + '</span>' +
    '<span class="a">' + eur(c.total) + '<small>' + Math.round(c.total / tot * 100) + ' %</small></span>' +
    '<span class="bar"><i class="' + (c.rec ? 'f' : 'p') + '" style="width:' + Math.max(2, c.total / maxT * 100).toFixed(1) + '%"></i></span></button>';
  // Patch 6 : ou par catégorie (choix propre à l'appareil, `pf-top-cat`) ; l'URSSAF compte dans « Impôts et URSSAF ».
  const byCat = lsGet('pf-top-cat') === '1';
  $$('#y-top-mode button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === 'cat') === byCat)));
  const ring = byCat && GR.top === 'anneau'; // patch 12 : l'anneau est toujours par catégorie
  segPress('#y-top-type', ring ? 'anneau' : 'barres');
  $('#y-top-legend').hidden = byCat;
  if (byCat && ok) {
    const cats = yearCats(yd, pro), ctot = (T.dep + (pro ? T.urssaf : 0)) || 1, cmax = cats.length ? cats[0].total || 1 : 1;
    pose($('#y-top'), cats.length && ring ? anneauHtml(cats, ctot, yd) : cats.length ? cats.map(g => '<button class="top-row" data-act="cat-open" data-k="' + g.k + '"><span class="l">' + esc(CAT_LABEL[g.k]) +
      (g.labels.length ? '<small>' + plural(g.labels.length, 'libellé') + (g.urssaf ? ' + URSSAF' : '') + '</small>' : g.urssaf ? '<small>URSSAF</small>' : '') + '</span>' +
      '<span class="a">' + eur(g.total) + '<small>' + Math.round(g.total / ctot * 100) + ' %</small></span>' +
      '<span class="bar"><i class="p" style="width:' + Math.max(2, g.total / cmax * 100).toFixed(1) + '%"></i></span></button>').join('') : '<p class="empty">Aucune dépense sur cette période.</p>');
  } else pose($('#y-top'), !ok ? '<p class="empty">Chargement…</p>' : top.length ? top.map(topRow).join('') + (others ? topRow(others) : '') : '<p class="empty">Aucune dépense sur cette période.</p>');
  if (pro) { CAF.plafonds(yd, y); CAF.rend(); } // patch 17 : selon l'activité
  renderRepAnnee(yd, ok); // patch 12
  const pm = ok && foyer().multi ? yd.counted.map(d => partsDuMois(d.m, true)).filter(Boolean) : [];
  renderParts($('#y-pc'), y, pm.some(P => P.length > 1) ? partsTotal(pm) : null, ok); // patch 13
  $('#v-annee').classList.toggle('a-pc', !$('#y-pc').hidden);
  armInfo();
}
// Patch 12 : « Où part l'argent » en anneau : les six plus grosses catégories, le reste en gris (« Autres »).
const anneauParts = cats => {
  const vrais = cats.filter(g => g.k !== 'autres'), top = vrais.slice(0, 6), rest = vrais.slice(6).concat(cats.filter(g => g.k === 'autres'));
  return { top, rest };
};
function anneauHtml(cats, tot, yd) {
  const { top, rest } = anneauParts(cats), col = couleursAnneau(top.map(g => g.k));
  const parts = top.map(g => ({ k: g.k, l: CAT_LABEL[g.k], v: g.total, c: 'k' + col[g.k] }));
  if (rest.length) parts.push({ k: rest.length > 1 ? 'reste' : rest[0].k, l: rest.length > 1 ? 'Autres' : CAT_LABEL[rest[0].k], v: r2(rest.reduce((a, g) => a + g.total, 0)), c: 'k0' });
  const R = 84, C = 2 * Math.PI * R, gap = parts.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = parts.map(p => { const len = p.v / tot * C, h = '<circle class="' + p.c + '" data-act="cat-open" data-k="' + p.k + '" cx="110" cy="110" r="' + R + '" stroke-dasharray="' + Math.max(1, len - gap).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-at).toFixed(2) + '" transform="rotate(-90 110 110)"/>'; at += len; return h; }).join('');
  const per = yd.n === 12 ? 'en ' + yd.months[0].m.slice(0, 4) : yd.n === 1 ? 'en janvier' : 'depuis janvier';
  return '<div class="ring-wrap"><svg class="ring" width="220" height="220" viewBox="0 0 220 220" aria-hidden="true">' + arcs + '</svg><div class="ring-c"><b>' + esc(eur0(tot)) + '</b><span>' + per + '</span></div></div>' +
    parts.map(p => '<button type="button" class="ring-row" data-act="cat-open" data-k="' + p.k + '"><i class="sw ' + p.c + '"></i><span class="l">' + esc(p.l) + '</span><span class="a">' + esc(eur0(p.v)) + '</span><span class="p">' + Math.round(p.v / tot * 100) + '\u00a0%</span></button>').join('');
}
// Patch 6 : dépenses de l'année par catégorie (libellés regroupés), plus l'URSSAF pour un auto-entrepreneur.
function yearCats(yd, pro) {
  const m = new Map();
  for (const c of yd.top) { const k = c.dt ? catDette(c.label) : catFor(c.label); const g = m.get(k) || { k, total: 0, labels: [], urssaf: 0 }; g.total += c.total; g.labels.push(c); m.set(k, g); }
  if (pro && yd.T.urssaf > 0) { const g = m.get('impots') || { k: 'impots', total: 0, labels: [], urssaf: 0 }; g.total += yd.T.urssaf; g.urssaf = yd.T.urssaf; m.set('impots', g); }
  return Array.from(m.values()).map(g => Object.assign(g, { total: r2(g.total) })).sort((a, b) => b.total - a.total);
}
function openCat(k) {
  if (YD && k === 'reste') { // patch 12 : la part grise de l'anneau
    const { rest } = anneauParts(yearCats(YD, isPro()));
    openPanel('Autres', '<p class="hint">' + S.year + '</p><p class="uc-amount">' + eur(rest.reduce((a, g) => a + g.total, 0)) + '</p><div>' + rest.map(g => '<button class="top-row" data-act="cat-open" data-k="' + g.k + '"><span class="l">' + esc(CAT_LABEL[g.k]) + '</span><span class="a">' + eur(g.total) + '</span></button>').join('') + '</div>');
    return;
  }
  if (!YD || !CAT_LABEL[k]) return;
  const g = yearCats(YD, isPro()).find(x => x.k === k); if (!g) return;
  openPanel(CAT_LABEL[k], '<p class="hint">' + S.year + '</p><p class="uc-amount">' + eur(g.total) + '</p><div>' +
    g.labels.map(c => '<button class="top-row" data-act="top-open" data-k="' + esc(c.k) + '"><span class="l">' + elib(c.label) + (c.rec ? '<small>fixe</small>' : '') + '</span><span class="a">' + eur(c.total) + '</span></button>').join('') +
    (g.urssaf ? '<div class="top-row static"><span class="l">URSSAF</span><span class="a">' + eur(g.urssaf) + '</span></div>' : '') + '</div>');
}
// Patch 12 : mois par mois en courbe (compte ou reste). Trait plein jusqu'au mois en cours, pointillés pour les prévisions, en rouge
// sous 0 (le même tracé dessiné deux fois, coupé à la ligne du zéro). Les touches restent sur les mois (`.bar-g`).
function courbeSvg(all, g) {
  const pts = all.filter(Boolean); if (!pts.length) return '';
  const past = pts.filter(p => !p.fut), last = past[past.length - 1] || null, fut = pts.filter(p => p.fut);
  const f = n => n.toFixed(1), line = a => a.map((p, i) => (i ? 'L' : 'M') + f(p.x) + ' ' + f(p.y)).join('');
  const area = a => line(a) + 'L' + f(a[a.length - 1].x) + ' ' + f(g.y0) + 'L' + f(a[0].x) + ' ' + f(g.y0) + 'Z';
  const f2 = fut.length ? (last ? [last] : []).concat(fut) : [];
  const trace = () => (past.length > 1 ? '<path class="ln-a" d="' + area(past) + '"/><path class="ln" d="' + line(past) + '"/>' : '') + (f2.length > 1 ? '<path class="ln-a fut" d="' + area(f2) + '"/><path class="ln fut" d="' + line(f2) + '"/>' : '');
  const neg = pts.some(p => p.v < 0), mark = last || pts[pts.length - 1], t = eur0(mark.v), half = t.length * 3.7;
  // Montant près du point : la place où il gêne le moins (courbe, moyenne, bords), au-dessus de préférence.
  const cx = x => Math.max(g.pl + half, Math.min(g.W - g.pr - half, x));
  const gene = ([x, y]) => {
    const x0 = x - half - 3, x1 = x + half + 3, h = y - 13, b = y + 5;
    let n = (h < 0 || b > g.H - g.pb ? 99 : 0) + (g.moy != null && g.moy > h && g.moy < b ? 9 : 0);
    for (let i = 1; i < pts.length; i++) for (let t = 0, p = pts[i - 1], q = pts[i]; t <= 1; t += 0.05) { const X = p.x + (q.x - p.x) * t, Y = p.y + (q.y - p.y) * t; if (X > x0 && X < x1 && Y > h && Y < b) n++; }
    return n;
  };
  const c = half + 11, ou = [[0, -14], [0, 22], [-c, 4], [c, 4], [-c, -10], [c, -10], [-c, 20], [c, 20], [0, -34], [0, 42]].map(p => [cx(mark.x + p[0]), mark.y + p[1]]);
  const notes = ou.map(gene), [tx, ty] = ou[notes.indexOf(Math.min(...notes))];
  return '<g class="courbe" pointer-events="none">' + (neg
    ? '<clipPath id="ln-up"><rect x="0" y="0" width="' + g.W + '" height="' + f(g.y0) + '"/></clipPath><clipPath id="ln-dn"><rect x="0" y="' + f(g.y0) + '" width="' + g.W + '" height="' + f(Math.max(0, g.H - g.y0)) + '"/></clipPath>' +
      '<g clip-path="url(#ln-up)">' + trace() + '</g><g class="neg" clip-path="url(#ln-dn)">' + trace() + '</g>' : trace()) +
    '<circle class="ln-d' + (mark.v < 0 ? ' neg' : '') + '" cx="' + f(mark.x) + '" cy="' + f(mark.y) + '" r="6"/><text class="ln-v" x="' + f(tx) + '" y="' + f(ty) + '" text-anchor="middle">' + esc(t) + '</text></g>';
}
// « Où part l'argent » redessiné après un choix : fondu court, lignes en cascade.
function redrawTop() {
  ensuite(() => { if (!YD || S.view !== 'annee') return; renderAnneeBottom(YD, ready(), isPro(), epOn()); cascadeIn($$('#y-top .top-row, #y-top .ring-row'), { max: 8, dy: 8, step: 26 }); });
}
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); const n = x / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function axLabel(v) { const a = Math.abs(v), s = v < 0 ? MINUS : ''; return s + (cache() ? POINTS + ' €' : a >= 1000 ? NUM.format(a / 1000) + ' k€' : NUM.format(a) + ' €'); }
let chartGeo = null;
function renderChart() {
  if (S.view !== 'annee' || !S.ready) return;
  const host = $('#chart');
  const W = Math.floor(chartW || host.clientWidth || 600);
  if (W === lastChartW && host.firstChild) return;
  lastChartW = W;
  hideBubble();
  if (!ready()) { pose(host, ''); return; }
  const yd = YD && YD.months[0].m === ym(S.year, 1) ? YD : yearData(S.year);
  const H = W < 520 ? 210 : 250, pl = 46, pr = 8, pt = 12, pb = 26;
  const iw = W - pl - pr, ih = H - pt - pb;
  // Patch 5 (point 31) : en « Sur mon compte », barres = solde à la fin de chaque mois (aucune avant le premier solde noté).
  const cpt = yCpt && YC ? YC : null;
  const vals = cpt ? cpt.v : yd.months.map(d => d.reste), known = vals.filter(v => v != null);
  // Patch 4 : ligne pointillée = reste moyen (même grandeur que les barres), plus la moyenne des dépenses.
  const hasAvg = !cpt && yd.n > 0;
  let hi = Math.max(50, hasAvg ? yd.avg : 0, ...known), lo = Math.min(0, hasAvg ? yd.avg : 0, ...known);
  const step = niceStep((hi - lo) / 4 || 100);
  hi = Math.ceil(hi / step) * step; lo = Math.floor(lo / step) * step;
  const Y = v => pt + (hi - v) / (hi - lo) * ih;
  const gw = iw / 12, bw = Math.max(6, Math.min(26, gw * 0.56));
  let s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (cpt ? 'Solde de ton compte à la fin de chaque mois en ' : 'Reste de chaque mois en ') + S.year + '">';
  for (let v = lo; v <= hi + 0.001; v += step) {
    const yy = Math.round(Y(v)) + 0.5;
    s += '<line class="' + (Math.abs(v) < 1e-9 ? 'gl0' : 'gl') + '" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '"/>';
    s += '<text class="ax" x="' + (pl - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + axLabel(v) + '</text>';
  }
  // Les barres sont des éléments simples entre deux dessins (quadrillage dessous, moyenne dessus) : la carte graphique les fait pousser seule.
  // Dans le dessin, chaque image de l'animation recalculait la page (mesuré le 26/12/2026 : 40 fois par arrivée sur l'écran).
  let barres = '', dessus = '';
  const y0 = Y(0), courbe = GR.annee === 'courbe' && (!!cpt || vals.some(v => v));
  yd.months.forEach((d, i) => {
    const x0 = pl + i * gw, cx = x0 + gw / 2, v = vals[i] == null ? 0 : vals[i];
    const top = Y(Math.max(0, v)), h = vals[i] == null ? 0 : Math.max(v === 0 ? 0 : 1.5, Math.abs(Y(v) - y0));
    if (h > 0 && !courbe) barres += '<i class="' + (v < 0 ? 'b-neg' : 'b-pos') + (d.fut ? ' fut' : '') + '" style="left:' + (cx - bw / 2).toFixed(2) + 'px;top:' + (v < 0 ? y0 : top).toFixed(2) + 'px;width:' + bw.toFixed(2) + 'px;height:' + h.toFixed(2) + 'px;border-radius:' + Math.min(5, bw / 3).toFixed(2) + 'px"></i>';
    s += '<g class="bar-g' + (d.fut ? ' fut' : '') + '" data-act="bar" data-i="' + i + '"><title>' + esc(cap(mLabel(d.m)) + (d.fut ? ' (prévision)' : '') + (cpt ? (vals[i] == null ? ' : solde pas encore noté' : ' : sur ton compte ' + eur(v)) : ' : reste ' + eur(v))) + '</title>' +
      '<rect class="b-hit" x="' + (x0 + 1) + '" y="' + pt + '" width="' + (gw - 2) + '" height="' + (ih + pb - 2) + '" rx="8"/>' +
      '<text class="ax' + (d.now ? ' cur' : '') + '" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + (W < 520 ? MI[i] : MS[i].replace('.', '')) + '</text></g>';
  });
  if (hasAvg) {
    const ya = Math.round(Y(yd.avg)) + 0.5;
    const t = '<line class="avg-line" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + ya + '" y2="' + ya + '"/>';
    if (courbe) s += t; else dessus = '<svg class="dessus" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + t + '</svg>';
  }
  if (courbe) s += courbeSvg(vals.map((v, i) => (v == null ? null : { x: pl + i * gw + gw / 2, y: Y(v), v, fut: yd.months[i].fut })), { y0, pt, W, H, pl, pr, pb, moy: hasAvg ? Y(yd.avg) : null });
  pose(host, s + '</svg>' + (barres ? '<div class="barres" aria-hidden="true">' + barres + '</div>' : '') + dessus);
  chartGeo = { pl, gw, Y, W };
}
// Patch 12 : écran Mois en 2 colonnes, quelle colonne du haut est la plus haute (voir .a-court dans style.css).
if (window.ResizeObserver) {
  const g = $('#v-mois .month-grid'), a = $('.col-a', g), r = $('.col-r', g), ro = new ResizeObserver(() => g.classList.toggle('a-court', r.offsetHeight > a.offsetHeight + 1));
  ro.observe(a); ro.observe(r);
}
let chartW = 0;
if (window.ResizeObserver) new ResizeObserver(es => { const w = es[es.length - 1].contentRect.width; if (w > 0) chartW = w; renderChart(); }).observe($('#chart'));
// Patch 6 : `fade` = fermeture voulue (retoucher la barre, toucher à côté, Retour) : fondu en EASE_IN, l'inverse
// de l'ouverture. Sans `fade` (autre barre, nouveau rendu, changement d'écran) : cachée tout de suite.
// Patch 7 (point 15) : elle se ferme aussi d'elle-même (5 s sans geste ; gardée tant que la souris est dessus, temps
// remis à zéro si on la touche), au défilement et au redimensionnement, toujours avec ce même fondu.
let bubT = 0;
const BUB_MS = 5000;
function bubTimer() { clearTimeout(bubT); bubT = setTimeout(bubAuto, BUB_MS); }
function bubAuto() {
  const b = $('#bubble');
  if (S.bubble == null || !b || b.hidden) return;
  if (window.matchMedia && matchMedia('(hover:hover)').matches && b.matches(':hover')) { bubTimer(); return; }
  hideBubble(true);
}
function hideBubble(fade) {
  const b = $('#bubble');
  clearTimeout(bubT);
  $$('#chart .bar-g.sel').forEach(g => g.classList.remove('sel')); S.bubble = null;
  if (!b || b.hidden) return;
  if (!fade && b.dataset.out) return; // déjà en train de disparaître en fondu : on le laisse finir
  if (b.getAnimations) b.getAnimations().forEach(x => x.cancel());
  delete b.dataset.out;
  const a = fade ? anim(b, [{ opacity: 1, transform: b.style.transform }, { opacity: 0, transform: b.style.transform + ' translateY(6px) scale(.96)' }], { duration: 160, easing: EASE_IN, fill: 'forwards' }) : null;
  if (!a) { b.hidden = true; return; }
  b.dataset.out = '1';
  a.finished.then(() => { delete b.dataset.out; if (S.bubble == null) b.hidden = true; a.cancel(); }, () => { delete b.dataset.out; }); // annulée : une autre barre s'ouvre
}
$('#bubble').addEventListener('pointerdown', () => { if (S.bubble != null) bubTimer(); });
function showBubble(i) {
  if (!chartGeo || !YD) return;
  const d = YD.months[i], b = $('#bubble'), on = epOn();
  if (S.bubble === i && !b.hidden) { hideBubble(true); return; }
  hideBubble(); S.bubble = i;
  if (b.getAnimations) b.getAnimations().forEach(x => x.cancel()); // fondu de fermeture en cours : la nouvelle bulle part d'ici
  delete b.dataset.out;
  const g = $('#chart .bar-g[data-i="' + i + '"]'); if (g) g.classList.add('sel');
  const l = (k, v) => '<div class="l"><span>' + k + '</span><span>' + eur(v) + '</span></div>';
  // Patch 5 : « Repris » quand l'épargne du mois est négative (point 20), mêmes mots que l'écran Mois (point 23) ;
  // en « Sur mon compte », le solde à la fin du mois et son évolution sur le mois (point 31).
  const ep = on ? l(d.ep < 0 ? 'Repris' : 'Mis de côté', Math.abs(d.ep)) + l('Épargne', r2(comptes(d.m).reduce((a, c) => a + c.solde, 0))) : '';
  let body;
  if (yCpt) {
    const v = YC.v[i], pv = i > 0 ? YC.v[i - 1] : YC.start && YC.start.txt === 'depuis le 1er janvier' ? YC.start.v : null;
    const dv = v != null && pv != null ? r2(v - pv) : null;
    body = (v == null ? '<div class="l"><span>Pas encore de solde noté</span></div>' : l('Sur ton compte', v) +
      (dv == null ? '' : '<div class="l"><span>Sur le mois</span><span>' + (dv > 0 ? '+' : dv < 0 ? MINUS : '') + eur(Math.abs(dv)) + '</span></div>')) +
      l(isPro() ? 'Revenus nets' : 'Revenus', d.net) + l('Dépenses', d.dep);
  } else body = l(isPro() ? 'Revenus nets' : 'Revenus', d.net) + l('Dépenses', d.dep) + ep + l(d.reste < 0 ? 'Il manque' : 'Reste', Math.abs(d.reste));
  b.innerHTML = '<b>' + esc(cap(mLabel(d.m))) + (d.fut ? ' · prévision' : '') + '</b>' + body +
    '<button class="link" data-act="goto-month" data-month="' + d.m + '">Voir le mois</button>';
  b.hidden = false;
  const wrap = $('.chart-wrap'), bw = b.offsetWidth, bh = b.offsetHeight, W = wrap.clientWidth;
  const cx = chartGeo.pl + i * chartGeo.gw + chartGeo.gw / 2;
  const bv = yCpt ? (YC.v[i] || 0) : d.reste;
  const x = Math.max(0, Math.min(W - bw, cx - bw / 2)), y = Math.max(-8, chartGeo.Y(Math.max(0, bv)) - bh - 10);
  b.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  anim(b, [{ opacity: 0, transform: b.style.transform + ' translateY(6px) scale(.96)' }, { opacity: 1, transform: b.style.transform }], { duration: 220, easing: SPRING });
  bubTimer();
}

/* ----- vue Réglages ----- */
// Patch 5 (point 30) : sur grand écran (zone de contenu d'au moins 1000 px, comme la requête de conteneur du CSS),
// la liste des réglages reste à gauche et la page choisie s'affiche à droite (« Mon compte » d'office).
// Patch 6 : résultat gardé en mémoire (plus de calcul de mise en page à chaque rendu), recalculé au redimensionnement.
let wideMemo = null;
function setWide() {
  if (wideMemo != null) return wideMemo;
  const m = $('.main'); if (!m || !m.clientWidth) return false; // écran pas encore affiché : rien à retenir
  const cs = getComputedStyle(m);
  return (wideMemo = m.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) >= 1000);
}
function renderReglages() {
  const wide = setWide(), sub = S.sub || (wide ? 'compte' : null);
  $('#set-home').hidden = !!S.sub && !wide;
  Object.keys(SUBS).forEach(k => { $('#sub-' + k).hidden = sub !== k; });
  $$('#set-home [data-act="sub"]').forEach(b => { if (wide && b.dataset.sub === (SUB_DE[sub] || sub)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const email = (S.user && S.user.email) || '';
  $('#acc-email').textContent = email; $('#pb-mail').textContent = email; // patch 15 : là tout de suite, avant src/commu.js
  $('#acc-version').textContent = APP_VERSION;
  $('#sh-compte').textContent = email;
  renderFoyer(); // patch 13
  $('#sh-pro').textContent = isPro() ? (foyerOn() && foyer().pro.length ? joinFr(foyer().pro.map(id => foyer().par.get(id).nom)) + ' · taux ' : 'Taux ') + pctf(rateFor(NOW.getFullYear())) + (vlFor(NOW.getFullYear()) ? ' + impôt ' + pctf(vlFor(NOW.getFullYear())) : '') + ' · déclaration ' + S.settings.periodicite : '';
  $('#sh-apparence').textContent = (ACCENTS.find(([k]) => k === S.settings.accent) || ACCENTS[0])[1] + ' · ' + { auto: 'thème automatique', clair: 'thème clair', sombre: 'thème sombre' }[APP.theme] + (enVerre() ? (APP.noir ? ' · noir absolu' : '') : ' · ' + STYLES.find(s => s[0] === APP.style)[1]) + (APP.texte === 'grand' ? ' · grand texte' : '');
  $('#sh-donnees').textContent = bkCfg().drive ? 'Copies sur Google Drive activées' : 'Sauvegardes et export';
  $('#sh-apropos').textContent = 'Version ' + APP_VERSION;
  $('#sh-apropos-badge').hidden = !UPD.info;
  $('#sh-admin-row').hidden = !S.isAdmin;
  const neuves = S.recues.filter(x => !x.idee).length, pbs = S.pbs.filter(x => !x.regle).length, afaire = S.demandes.length + neuves + pbs; // patch 13 : idées à trier ; patch 15 : problèmes
  $('#sh-admin').textContent = plural(S.allow.length, 'personne') + ' autorisée' + (S.allow.length > 1 ? 's' : '') + (S.demandes.length ? ' · ' + plural(S.demandes.length, 'demande') : '') + (pbs ? ' · ' + plural(pbs, 'problème') : '') + (neuves ? ' · ' + plural(neuves, 'idée') : '');
  const badge = $('#sh-admin-badge'); badge.hidden = !afaire; badge.textContent = afaire;
  $('#suivi-toggle').checked = suiviOn();
  if (sub === 'idees' || sub === 'admin' || sub === 'aide') commuOpen(sub);
  if (sub === 'apropos' || SUB_DE[sub]) texteRend(sub);
  $$('#profile-seg button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.pro === '1') === isPro())));
  const rates = $('#rates');
  if (isPro() && !rates.contains(document.activeElement)) {
    const ys = new Set(Object.keys(S.settings.taux).map(Number));
    ys.add(NOW.getFullYear()); ys.add(S.year);
    rates.innerHTML = Array.from(ys).sort((a, b) => b - a).map(y => '<label class="rate-row"><b>' + y + '</b><input class="input" data-year="' + y + '" inputmode="decimal" value="' + esc(NUM.format(rateFor(y))) + '" aria-label="Taux URSSAF ' + y + '"><span class="unit">%' + (S.settings.taux[y] == null ? ' <span class="hint">(repris)</span>' : '') + '</span></label>').join('');
  }
  // Patch 8 : versement libératoire, une ligne par année (mêmes années que le taux), choix dans une liste maison.
  const vlBox = $('#vl-rates');
  if (isPro()) {
    const ys = new Set(Object.keys(S.settings.taux).concat(Object.keys(S.settings.vl || {})).map(Number));
    ys.add(NOW.getFullYear()); ys.add(S.year);
    const h = Array.from(ys).sort((a, b) => b - a).map(y => {
      const v = vlFor(y), txt = v ? pctf(v) : 'Non';
      return '<div class="rate-row"><b>' + y + '</b><button type="button" class="input pick" data-act="vl-open" data-year="' + y + '" aria-haspopup="listbox" aria-expanded="false" aria-label="Versement libératoire ' + y + ' : ' + esc(txt) + '"><span>' + esc(txt) + '</span>' + ico('down') + '</button>' +
        '<span class="unit">' + ((S.settings.vl || {})[y] == null && v ? '<span class="hint">(repris)</span>' : '') + '</span></div>';
    }).join('');
    if (vlBox.dataset.h !== h) { vlBox.innerHTML = h; vlBox.dataset.h = h; }
  }
  $$('#period-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === S.settings.periodicite)));
  $('#ep-toggle').checked = epOn();
  $('#rep-toggle').checked = repOn(); // patch 12
  $('#ep-toggle-hint').hidden = !(S.settings.epargne === false && (S.epargne.length || S.periodiques.some(p => p.type === 'epargne')));
  renderAccents();
  $$('#theme-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === APP.theme)));
  $$('#texte-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === APP.texte)));
  renderFonds(); renderStyles();
  $('#noir-toggle').checked = APP.noir;
  $('#verrou-toggle').checked = LOCK.on;
  $('#effets-toggle').checked = APP.effets === 'reduits';
  $('#export-btn').textContent = 'Ouvrir ' + S.year + ' dans un tableur';
  renderEr();
  // Patch 6 : rappel du solde, paiements URSSAF notés dans l'autre déclaration (point 3), dernier import.
  $('#rappel-txt').textContent = rappelTxt(rappelDays());
  const otherPay = S.urssafPay.filter(p => (isQuarterly() ? /^\d{4}-\d{2}$/ : /^\d{4}-T[1-4]$/).test(p.id)).length, pn = $('#period-note');
  pn.hidden = !otherPay || !isPro();
  if (otherPay) pn.textContent = plural(otherPay, 'paiement') + ' URSSAF noté' + (otherPay > 1 ? 's' : '') + ' en déclaration ' + (isQuarterly() ? 'mensuelle' : 'trimestrielle') + ' : ' + (otherPay > 1 ? 'gardés, ils reviennent' : 'gardé, il revient') + ' si tu changes à nouveau.';
  renderImpLast();
  $('#admin-card').hidden = !S.isAdmin;
  $('#req-card').hidden = !S.isAdmin;
  renderAllow();
  renderReqList();
  renderColors();
  renderBackup();
  renderUpdate();
}
function renderColors() {
  const box = $('#colors');
  if (popOpen() && $('.pop-hue')) return; // sélecteur de teinte ouvert
  const c = S.settings.couleurs;
  const html = colorKeys().map(([k, label]) => {
    const name = colorName(k, label);
    const open = S.colorOpen === k, cur = c[k] || '';
    const val = cur || rgbHex(colorRGB(k));
    // Patch 3 : une couleur déjà prise par une autre ligne (ou trop proche) est bloquée.
    const taken = open ? PRESETS.map(([hex]) => (cur === hex ? '' : takenBy(hex, k))) : [];
    // Patch 4 : « Par défaut » aussi bloqué si la couleur par défaut est déjà prise par une autre ligne.
    const defBy = open && cur ? takenBy(rgbHex(defaultRGB(k)), k) : '';
    return '<div class="color-row">' +
      '<button type="button" class="color-head" data-act="color-open" data-k="' + k + '" aria-expanded="' + open + '"><i class="sw s-' + k + '"></i><span>' + esc(name) + '</span><small>' + (cur ? 'Personnalisée' : 'Par défaut') + '</small>' + ico('right', 'chev') + '</button>' +
      (open ? '<div class="palette" role="group" aria-label="Couleur : ' + esc(name) + '">' +
        PRESETS.map(([hex, n], i) => '<button type="button" class="dot' + (taken[i] ? ' taken' : '') + '" data-act="color-set" data-k="' + k + '" data-c="' + hex + '" style="background:' + hex + '" aria-label="' + n + (taken[i] ? ', déjà prise par ' + esc(taken[i]) : '') + '"' + (taken[i] ? ' disabled title="Déjà prise par ' + esc(taken[i]) + '"' : '') + ' aria-pressed="' + (cur === hex) + '"></button>').join('') +
        '<button type="button" class="dot other" data-act="color-other" data-k="' + k + '" data-v="' + (isHex(val) ? val : '#2453c4') + '" aria-label="Autre couleur" title="Autre couleur" aria-haspopup="dialog" aria-expanded="false"></button>' +
        (cur ? '<button type="button" class="link" data-act="color-reset" data-k="' + k + '"' + (defBy ? ' disabled title="Couleur par défaut déjà prise par ' + esc(defBy) + '" aria-label="Par défaut, déjà prise par ' + esc(defBy) + '"' : '') + '>Par défaut</button>' : '') +
        '</div>' + (taken.some(Boolean) ? '<p class="hint color-note">Les couleurs barrées sont déjà prises par une autre ligne : chaque ligne garde sa couleur.</p>' : '') : '') +
      '</div>';
  }).join('');
  if (box.innerHTML !== html) box.innerHTML = html;
}
// Lignes de couleur affichées : selon le profil et l'épargne.
const colorKeys = () => COLORS.filter(([k, , proOnly]) => (!proOnly || isPro()) && (k !== 'ep' || epOn()));
const colorName = (k, label) => (k === 'net' && !isPro() ? 'Revenus' : label);
// Couleur réellement affichée pour une ligne (personnalisée ou par défaut du thème), en [r, g, b].
let colorProbe = null;
function colorRGB(k) {
  if (!colorProbe) { colorProbe = document.createElement('i'); colorProbe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden'; document.body.append(colorProbe); }
  colorProbe.style.color = 'var(--c-' + k + ')';
  const m = getComputedStyle(colorProbe).color.match(/\d+(\.\d+)?/g) || [0, 0, 0];
  return m.slice(0, 3).map(Number);
}
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Couleur par défaut du thème pour une ligne (sans la couleur personnalisée), en [r, g, b].
function defaultRGB(k) {
  const st = document.documentElement.style, cur = st.getPropertyValue('--c-' + k);
  if (cur) st.removeProperty('--c-' + k);
  const rgb = colorRGB(k);
  if (cur) st.setProperty('--c-' + k, cur);
  return rgb;
}
const rgbHex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
// Écart perçu entre deux couleurs (« redmean ») : en dessous de 60, on les confond facilement.
function colorGap(a, b) {
  const r = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt((2 + r / 256) * dr * dr + 4 * dg * dg + (2 + (255 - r) / 256) * db * db);
}
// Nom de l'autre ligne qui a déjà cette couleur (ou une trop proche), sinon ''.
function takenBy(hex, k) {
  if (!isHex(hex)) return '';
  const c = hexRGB(hex);
  for (const [o, label] of colorKeys()) if (o !== k && colorGap(c, colorRGB(o)) < 60) return colorName(o, label);
  return '';
}
function setColor(k, v) {
  if (blocked()) { applyColors(); renderColors(); return; }
  if (!COLORS.some(([x]) => x === k) || (v !== null && !isHex(v))) return;
  const by = v ? takenBy(v, k) : takenBy(rgbHex(defaultRGB(k)), k);
  if (by) { toast('Cette couleur est déjà prise par « ' + by + ' » : choisis-en une autre.', true); applyColors(); renderColors(); return; }
  write(setDoc(uref('meta', 'settings'), { couleurs: { [k]: v ? v.toLowerCase() : null } }, { merge: true }));
}
// « Autre couleur » : sélecteur de teinte maison (patch 3). Aperçu en direct, enregistrement quand on valide.
function pickOtherColor(btn) {
  const k = btn.dataset.k, root = document.documentElement;
  openHue({ anchor: btn, value: btn.dataset.v, label: 'Autre couleur',
    check: hex => { const by = takenBy(hex, k); return by ? 'Trop proche de la couleur de « ' + by + ' »' : ''; },
    onInput: hex => root.style.setProperty('--c-' + k, hex),
    onPick: hex => setColor(k, hex),
    onCancel: () => applyColors() });
}
// Patch 13 : seul le propriétaire retire quelqu'un (un administrateur ajouté pourrait sinon lui couper l'accès).
function renderAllow() {
  if (!S.isAdmin) return;
  const me = ((S.user && S.user.email) || '').toLowerCase();
  $('#allow-list').innerHTML = S.allow.length ? S.allow.map(e => '<div class="allow-row"><span>' + esc(e) + '</span>' +
    (e === me ? '<span class="hint">toi</span>' : !S.isOwner ? '' : '<button class="btn ghost sm danger" data-act="allow-del" data-email="' + esc(e) + '">Retirer</button>') + '</div>').join('') : '<p class="empty">Aucun email pour l\'instant.</p>';
}
$('#allow-form').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('#allow-email').value.trim().toLowerCase();
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v)) { toast('Email invalide.', true); return; }
  write(setDoc(doc(db, 'allowlist', v), { addedAt: serverTimestamp() }), v + ' peut maintenant utiliser Pofly');
  $('#allow-email').value = '';
});
// Demandes d'accès (administrateur) : bandeau en haut de l'appli et liste dans Réglages → Administration.
const armedReq = new Set();
function reqActions(r) {
  return '<span class="acts"><button class="btn primary sm" data-act="req-accept" data-email="' + esc(r.email) + '">Accepter</button>' +
    '<button class="btn ghost sm danger" data-act="req-refuse" data-email="' + esc(r.email) + '">' + (armedReq.has(r.email) ? 'Confirmer le refus' : 'Refuser') + '</button></span>';
}
function renderReqBanner() {
  const b = $('#req-banner');
  if (!S.isAdmin || !S.demandes.length) { b.hidden = true; return; }
  const r = S.demandes[0], more = S.demandes.length - 1;
  pose(b, '<span>' + ico('bell') + ' <b>' + esc(r.email) + '</b> demande l\'accès' + (r.message ? ' : « ' + esc(r.message) + ' »' : '') +
    (more ? ' <button class="link" data-act="sub-admin">et ' + plural(more, 'autre demande') + '</button>' : '') + '</span>' + reqActions(r));
  b.hidden = false;
}
function renderReqList() {
  if (!S.isAdmin) return;
  $('#req-list').innerHTML = S.demandes.length ? S.demandes.map(r => '<div class="req-row"><span class="who"><b>' + esc(r.email) + '</b>' +
    (r.nom ? '<small>' + esc(r.nom) + '</small>' : '') + (r.message ? '<small>« ' + esc(r.message) + ' »</small>' : '') + (tsMs(r.at) ? '<small>le ' + esc(dateFr(tsMs(r.at))) + '</small>' : '') + '</span>' + reqActions(r) + '</div>').join('')
    : '<p class="empty">Aucune demande en attente. Partage Pofly : la personne pourra demander l\'accès depuis l\'appli.</p>';
}
function calc() { clair(() => calc0()); } // ce qu'on tape reste lisible
function calc0() {
  if (!isPro()) return;
  const y = NOW.getFullYear(), rate = rateTot(y), vl = vlFor(y);
  $('#c-rate').textContent = 'Avec ton taux ' + y + ' : ' + pctf(rate) + (vl ? ', impôt compris' : '');
  const b = parseAmount($('#c-brut').value);
  $('#c-out1').innerHTML = b > 0 ? 'URSSAF <b>' + MINUS + eur(b * rate / 100) + '</b> · il te reste <b>' + eur(b - r2(b * rate / 100)) + '</b>' : 'Tape un montant brut pour voir ce qu\'il te reste.';
  const o = parseAmount($('#c-obj').value), th = parseAmount($('#c-th').value);
  if (o > 0 && rate < 100) {
    const ca = r2(o / (1 - rate / 100));
    $('#c-out2').innerHTML = 'Il faut facturer <b>' + eur(ca) + '</b> par mois' + (th > 0 ? ', soit <b>' + NUM.format(Math.ceil(ca / th * 10) / 10) + ' h</b> à ' + eur(th) + '/h' : '') + '.';
    $('#c-out2').hidden = false;
  } else $('#c-out2').hidden = true; // patch 5 (point 26) : plus de message qui ressemble à un résultat
}
['#c-brut', '#c-obj', '#c-th'].forEach(id => $(id).addEventListener('input', calc));
$('#rates').addEventListener('change', e => {
  const inp = e.target.closest('input[data-year]'); if (!inp) return;
  const v = parseAmount(inp.value), y = inp.dataset.year;
  if (blocked()) { inp.value = NUM.format(rateFor(+y)); return; }
  if (!(v >= 0 && v < 100)) { toast('Taux invalide : écris par exemple 21,2', true); inp.value = NUM.format(rateFor(+y)); return; }
  write(setDoc(uref('meta', 'settings'), { taux: { [y]: v } }, { merge: true }), 'Taux ' + y + ' : ' + pctf(v));
});
$('#rates').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
// Patch 8 : choix du versement libératoire d'une année (`vl` écrit avec merge : les autres années et réglages restent).
function openVl(btn) {
  const y = btn.dataset.year, cur = vlFor(+y);
  openChoice({ anchor: btn, label: 'Versement libératoire ' + y, value: String(cur), options: VL_OPTS, onPick: v => {
    const n = Number(v);
    if (blocked() || !VL_OPTS.some(o => o.v === v) || n === cur && (S.settings.vl || {})[y] != null) return;
    write(setDoc(uref('meta', 'settings'), { vl: { [y]: n } }, { merge: true }), n ? 'Impôt ' + y + ' : ' + pctf(n) : 'Sans versement libératoire en ' + y);
  } });
}
$('#rep-toggle').addEventListener('change', e => { lsSet('pf-reperes', e.target.checked ? '1' : '0'); repAsk = e.target.checked; toast(e.target.checked ? 'Équilibre affiché' : 'Équilibre masqué'); });
$('#ep-toggle').addEventListener('change', e => {
  if (blocked()) { e.target.checked = epOn(); return; }
  write(setDoc(uref('meta', 'settings'), { epargne: e.target.checked }, { merge: true }), e.target.checked ? 'Épargne activée' : 'Épargne désactivée');
});
$('#noir-toggle').addEventListener('change', e => setAppearance('noir', e.target.checked));
$('#effets-toggle').addEventListener('change', e => setAppearance('effets', e.target.checked ? 'reduits' : 'normal'));

/* ---------- export (version PC) ---------- */
function exportCsv() {
  if (!ready()) return;
  const y = S.entriesYear;
  // Patch 7 (point 9) : un libellé qui commence par =, +, -, @ (fréquent dans les relevés importés) serait lu comme une
  // formule par le tableur : une apostrophe devant le garde en texte.
  const q = s => '"' + String(s).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
  const n = v => String(r2(v)).replace('.', ',');
  // Patch 13 : dernière colonne « Qui » quand le foyer a plusieurs personnes.
  const fy = foyer().multi, who = it => { const m = foyer().par.get(quiOf(it)); return fy ? ';' + (m ? q(m.nom) : 'Commun') : ''; };
  // Patch 17 : « Payé par » quand quelqu'un a avancé une dépense commune.
  const av = fy && S.avances.length > 0, nomDe = id => { const m = foyer().par.get(id); return m ? m.nom : '?'; };
  const paye = (it, m) => { if (!av) return ''; const p = it.type === 'depense' && !isDette(it) && !quiOf(it) ? payeur(trouve(S.avances, it.id), m) : null; return ';' + (p ? q(nomDe(p.membre)) : ''); };
  const lines = ['Date;Mois;Type;Libellé;Montant;Soumis URSSAF;URSSAF;Fixe' + (fy ? ';Qui' : '') + (av ? ';Payé par' : '')];
  for (let i = 1; i <= 12; i++) {
    const d = monthData(ym(y, i)); if (d.m > CUR) break;
    // Patch 7 (point 9) : URSSAF payée notée → le montant réel, réparti selon chaque revenu (le dernier prend l'arrondi).
    const subj = d.items.filter(it => it.type === 'revenu' && it.urssaf && isPro()), share = new Map();
    const est = it => (Number(it.amount) || 0) * rateIt(it, y) / 100, tot = subj.reduce((a, it) => a + est(it), 0);
    if (d.urssafReel && d.base > 0) {
      let left = d.urssaf;
      subj.forEach((it, k) => { const v = k === subj.length - 1 ? r2(left) : r2(d.urssaf * (tot > 0 ? est(it) / tot : (Number(it.amount) || 0) / d.base)); share.set(it, v); left = r2(left - v); });
    }
    for (const it of d.items) {
      const rev = it.type === 'revenu', u = rev && it.urssaf && isPro();
      lines.push([it.kind === 'entry' || isDette(it) ? it.date : it.kind === 'heb' ? it.dates[0] : fixeDate(it, d.m), d.m, rev ? 'Revenu' : 'Dépense', q(it.label), n(it.amount), u ? 'oui' : 'non', n(!u ? 0 : share.has(it) ? share.get(it) : est(it)), it.kind === 'entry' ? 'non' : it.kind === 'det' ? 'dette' : it.kind === 'detv' ? 'dette (en plus)' : it.kind === 'rec' ? 'oui' : it.kind === 'heb' ? 'chaque ' + WDAYS[it.wday - 1] + ' (' + it.n + ' fois)' : FREQ_LABEL[it.freq]].join(';') + who(it) + paye(it, d.m));
    }
    for (const it of d.eps.concat(d.autos)) {
      lines.push([it.kind === 'ep' ? it.date : fixeDate(it, d.m), d.m, it.op === 'retrait' ? 'Épargne reprise' : 'Épargne', q(it.label), n(it.amount), 'non', '0', it.kind === 'auto' ? FREQ_LABEL[it.freq] : 'non'].join(';') + who(it) + (av ? ';' : ''));
    }
  }
  // Patch 12 : budgets, notes et buts en fin de fichier, sans date (jamais pris pour des opérations si on réimporte le fichier).
  const plus = (m, type, label, v) => lines.push(['', m, type, q(label), v == null ? '' : n(v), '', '', ''].join(';') + (fy ? ';' : '') + (av ? ';' : ''));
  for (let i = 1; i <= 12; i++) {
    const m = ym(y, i); if (m > CUR) break;
    for (const [k] of CATS) { const b = budgetOf(k, m); if (b) plus(m, 'Budget', CAT_LABEL[k], b.max); }
    const t = noteOf(m); if (t) plus(m, 'Note', t.replace(/\s+/g, ' '), null);
  }
  for (const c of epOn() ? comptes() : []) { const b = butOf(c.key); if (b) plus(b.date || '', 'But d\'épargne', c.label, b.montant); }
  if (fy) for (const r of S.rembs.filter(r => rembOk(r) && r.date.slice(0, 4) === String(y)).sort((a, b) => a.date.localeCompare(b.date))) r.lignes.forEach(l => plus(r.date.slice(0, 7), 'Remboursement entre vous', nomDe(l.de) + ' à ' + nomDe(l.a) + ', le ' + dShort(r.date), l.montant));
  // Patch 6 : aussi sur Android, avec « Enregistrer sous » (module natif).
  if (isNative) {
    PFlowNative.saveFile({ name: 'pofly-' + y + '.csv', data: '﻿' + lines.join('\r\n'), mime: 'text/csv' })
      .then(() => toast('Tableur enregistré'), e => { if (!(e && e.code === 'CANCELED')) toast('Le tableur n\'a pas pu être enregistré.', true); });
    return;
  }
  const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = 'pofly-' + y + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- fenêtres : ouverture et fermeture animées ---------- */
const isWide = () => window.innerWidth >= 700;
// Patch 14 : la fenêtre et son verre (un calque à part) bougent ensemble.
// Le voile (assombrissement de la page) s'anime seul : posé sur le fond qui contient la fenêtre, le fondu coupait le flou du verre pour de bon,
// et le texte de la page se lisait à travers (patch 17 : fenêtres ouvertes toutes seules, comme « Nouveautés » ou « Ton solde ? »).
const animVoile = (back, sheet, k, o) => anim(voile(sheet) || back, k, o);
function animFen(sheet, k, o) { const g = verre(sheet); if (g) anim(g, k, o); return anim(sheet, k, o); }
// Une fenêtre qui s'ouvre ne répond pas encore : un deuxième toucher sur le « + » tombait sur « Enregistrer », qui arrive à la même place (message
// d'erreur et clavier ; vidéo du propriétaire, 26/12/2026). La croix, elle, répond toujours. Un toucher commencé trop tôt est ignoré en entier.
const SOURD = 320; // temps qu'elle met à arriver
$$('.backdrop').forEach(b => {
  let tot = false; const croix = e => e.target.closest('.sheet-head .icon-btn');
  for (const t of ['pointerdown', 'mousedown', 'click']) b.addEventListener(t, e => {
    if (t === 'pointerdown') tot = !croix(e) && performance.now() < b._pret;
    else if (t === 'click' && !e.detail) return; // clavier
    if (tot) { e.stopPropagation(); if (t !== 'pointerdown') e.preventDefault(); if (t === 'click') tot = false; }
  }, true);
});
function openLayer(back, sheet) {
  back.getAnimations && back.getAnimations().forEach(a => a.cancel());
  sheet.getAnimations && sheet.getAnimations().forEach(a => a.cancel());
  delete back.dataset.closing; back.style.pointerEvents = '';
  back.hidden = false;
  const mv = ouvre(back, sheet); back._pret = Infinity; auDepart(() => { back._pret = performance.now() + SOURD; }); if (mv) return mv;
  animVoile(back, sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
  return animFen(sheet, isWide()
    ? [{ transform: 'translateY(18px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }]
    : [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: isWide() ? 300 : 380, easing: SPRING });
}
function closeLayer(back, sheet, fromY) {
  if (back.hidden || back.dataset.closing) return;
  const mv = ferme(back, sheet, fromY), a = mv || animFen(sheet, isWide()
    ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(12px) scale(.98)', opacity: 0 }]
    : [{ transform: fromY ? 'translateY(' + fromY + 'px)' : 'none' }, { transform: 'translateY(100%)' }], { duration: 220, easing: EASE_IN, fill: 'forwards' });
  if (!a) { back.hidden = true; return; }
  const b = mv ? null : animVoile(back, sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: EASE_IN, fill: 'forwards' });
  back.dataset.closing = '1'; back.style.pointerEvents = 'none';
  a.finished.then(() => {
    if (!back.dataset.closing) return; // rouverte entre-temps
    back.hidden = true; delete back.dataset.closing; back.style.pointerEvents = '';
    a.cancel(); if (b) b.cancel(); const g = verre(sheet); if (g) g.getAnimations().forEach(x => x.cancel());
  }, () => {});
}
const layerOpen = back => !back.hidden && !back.dataset.closing;
// Page immobile derrière une fenêtre. PC (retour du 26/12/2026, « le + se décale à droite ») : retirer la barre de défilement élargissait la page
// de quelques pixels ; elle reste donc en place, et la molette ne fait défiler que la fenêtre.
const fige = on => { document.body.style.overflow = on && innerWidth <= document.documentElement.clientWidth ? 'hidden' : ''; };
$$('.backdrop').forEach(b => b.addEventListener('wheel', e => {
  if (e.ctrlKey) return;
  for (let n = e.target; n && n !== b; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
  e.preventDefault();
}, { passive: false }));

/* ---------- panneau d'information (nouveautés, détails) ---------- */
const pbg = $('#panel-bg'), panel = $('#panel');
let panelFocus = null;
function openPanel(title, html) {
  if (mvOn('listes') && layerOpen(pbg)) { // déjà ouverte : elle change de contenu et de taille en douceur, sans se rouvrir
    $('#panel-title').textContent = lib(title); $('#panel-body').innerHTML = html; panel.scrollTop = 0; return;
  }
  panelFocus = document.activeElement;
  $('#panel-title').textContent = lib(title);
  $('#panel-body').innerHTML = html;
  panel.scrollTop = 0;
  openLayer(pbg, panel);
  fige(true);
  panel.focus({ preventScroll: true }); // pour le clavier et les lecteurs d'écran, sans cadre de focus sur le bouton
}
function closePanel() {
  if (LOGIN.part) return; // suppression du compte en cours : la fenêtre reste, l'appli dessous est déjà vidée
  soldeAsk = false;
  closeLayer(pbg, panel);
  setTimeout(renderTutoBanner, 260);
  if (!layerOpen(bg)) fige(false);
  if (panelFocus && panelFocus.focus && document.contains(panelFocus)) { try { panelFocus.focus(); } catch (e) { /* ignoré */ } }
}
$('#panel-close').addEventListener('click', closePanel);
pbg.addEventListener('click', e => { if (e.target === pbg) closePanel(); });
function epWhen(m) { return m === CUR ? '' : (m < CUR ? 'à la fin ' : 'prévu à la fin ') + deMois(pYM(m).m - 1) + ' ' + pYM(m).y; }
function openCompte(key, m) {
  m = m || CUR; // même mois que la carte Épargne touchée
  const c = (m === CUR ? comptes() : comptes(m)).find(x => x.key === key); if (!c) return;
  const evs = S.epargne.filter(e => norm(e.label) === key).map(e => Object.assign({ kind: 'ep' }, e)).sort(byDate);
  const autos = S.periodiques.filter(p => p.type === 'epargne' && norm(p.label) === key);
  openPanel(c.label, '<p class="hint">' + esc(m === CUR ? 'Solde estimé' : cap(epWhen(m))) + '</p><p class="uc-amount">' + eur(c.solde) + '</p>' +
    (autos.length ? '<h3>Versements automatiques</h3><div>' + autos.map(p => '<button class="row" data-act="edit-per" data-id="' + esc(p.id) + '"><span class="row-ico ep">' + ico('epargne') + '</span><span class="row-main"><span class="row-label">' + esc(cap(FREQ_LABEL[p.freq])) + '</span><span class="row-meta">' + esc('depuis ' + mShort(p.start) + (p.end ? ' · jusqu\'à ' + mShort(p.end) : '')) + '</span></span><span class="row-amt ep">' + eur(p.amount) + '</span></button>').join('') + '</div>' : '') +
    '<h3>Opérations</h3>' + (evs.length ? '<div>' + evs.map(compteRow).join('') + '</div>' : '<p class="empty">Aucune opération notée.</p>') +
    // Patch 12 : but d'épargne (un seul par compte).
    (S.readOnly ? '' : '<div><button type="button" class="btn ghost block" data-act="bt-open" data-k="' + esc(key) + '">' + ico('target') + (butOf(key) ? 'Modifier le but' : 'Fixer un but') + '</button></div>'));
}
// Patch 5 (point 20) : dans le détail d'un compte, les signes vus du compte (« Mis de côté +100 € », « Repris −200 € »,
// « Solde 1 500 € ») et chaque ligne nommée par l'opération (le nom du compte est déjà le titre).
function compteRow(e) {
  const lab = { depot: 'Mis de côté', retrait: 'Repris', solde: 'Solde' }[e.op] || 'Opération';
  const sign = e.op === 'depot' ? '+' : e.op === 'retrait' ? MINUS : '';
  return '<button class="row" data-act="' + ROW_ACT.ep + '" data-id="' + esc(e.id) + '"><span class="row-ico ep">' + ico('epargne') + '</span><span class="row-main"><span class="row-label">' + lab + '</span>' +
    '<span class="row-meta">' + esc(dLabel(e.date)) + '</span></span><span class="row-amt ep">' + sign + eur(e.amount) + '</span></button>';
}
function openTop(k) {
  if (!YD) return;
  if (k === '__autres') {
    const rest = YD.top.slice(6);
    openPanel('Autres dépenses', '<div>' + rest.map(c => '<button class="top-row" data-act="top-open" data-k="' + esc(c.k) + '"><span class="l">' + elib(c.label) + '</span><span class="a">' + eur(c.total) + '</span></button>').join('') + '</div>');
    return;
  }
  const c = YD.top.find(x => x.k === k); if (!c) return;
  const items = c.items.slice().sort((a, b) => b.m.localeCompare(a.m) || byDate(a, b));
  const rowFor = it => it.kind === 'entry' || it.kind === 'detv' ? rowHtml(it, 0)
    : '<button class="row" data-act="' + ROW_ACT[it.kind] + '" data-id="' + esc(it.id) + '"><span class="row-ico ' + (it.kind === 'det' ? 'dt">' + ico('calc') : 'fix">' + ico('out')) + quiBadge(it) + '</span><span class="row-main"><span class="row-label">' + elib(it.label) + '<span class="tag">fixe</span></span><span class="row-meta">' + esc(cap(mLabel(it.m))) + '</span></span><span class="row-amt">' + MINUS + eur(it.amount) + '</span></button>';
  openPanel(c.label, '<p class="hint">' + S.year + ' · ' + plural(items.length, 'opération') + '</p><p class="uc-amount">' + eur(c.total) + '</p>' +
    '<div>' + items.map(rowFor).join('') + '</div>');
}

/* ---------- nouveautés après une mise à jour ---------- */
function mdToHtml(md) {
  const out = []; let inList = false;
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  for (const raw of String(md).split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    const m = line.match(/^(\s*)- (.*)$/);
    if (m) { if (!inList) { out.push('<ul>'); inList = true; } out.push('<li' + (m[1].length >= 2 ? ' class="sub"' : '') + '>' + inline(m[2]) + '</li>'); continue; }
    if (inList) { out.push('</ul>'); inList = false; }
    if (/^##\s/.test(line) || line.trim() === '---') continue; // le titre est dans l'en-tête du panneau
    if (/^###\s/.test(line)) out.push('<h3>' + inline(line.replace(/^###\s*/, '')) + '</h3>');
    else if (line.trim()) out.push('<p>' + inline(line) + '</p>');
  }
  if (inList) out.push('</ul>');
  return out.join('');
}
const verLabel = v => String(v || '').replace(/-beta/, ' bêta').replace(/-test(\d+)$/, ' (test $1)');
function showNews() {
  if (!NOTES) { toast('Pas de notes pour cette version.'); return; }
  const vu = verNum(lsGet('pf-nouveautes')), cur = verNum(NOTES_VERSION);
  newsFrom = vu && vu < cur ? vu : cur - 1; // patch 13 : la mini-visite part de la dernière version vue ici
  const visite = S.ready && TUTO_NEWS.some(v => verNum(v) > newsFrom && (v !== '0.1.9' || isNative));
  openPanel('Nouveautés · Pofly ' + verLabel(NOTES_VERSION), mdToHtml(NOTES) + (visite ? '<div class="news-go"><button type="button" class="btn primary block" data-act="tuto-news">Montre-moi</button></div>' : ''));
  lsSet('pf-nouveautes', NOTES_VERSION);
}
// Une seule fois par appareil, à la première ouverture d'une nouvelle version (pas après la création du compte).
function maybeNews() {
  if (!NOTES || !NOTES_VERSION || !S.ready || lsGet('pf-nouveautes') === NOTES_VERSION) return;
  if (S.justOnboarded || !$('#s-onboard').hidden) { lsSet('pf-nouveautes', NOTES_VERSION); return; }
  if (layerOpen(bg)) { setTimeout(maybeNews, 1500); return; }
  showNews();
}

/* ---------- feuille d'ajout / modification ---------- */
const F = { mode: 'new', type: 'depense', op: 'depot', freq: 'once', orig: null, ctx: CUR, armed: false, uTouched: false, jour: null, datePicked: false, cat: null, sig0: '', know: 'mens', memo: null, freq0: 'once', qui: null, qui0: null, quiTouched: false, pp: null, ppTouched: false, ab: null, abFin: null, abTouched: false };
const bg = $('#sheet-bg'), form = $('#sheet');
const COL = { 'edit-entry': 'entries', 'edit-rec': 'recurring', 'edit-per': 'periodiques', 'edit-ep': 'epargne', 'edit-heb': 'hebdo', 'edit-dette': 'dettes' };
let lastFocus = null;
const isFixe = () => F.mode === 'edit-rec' || F.mode === 'edit-per' || F.mode === 'edit-heb';
const LISTS = () => ({ 'edit-entry': S.entries, 'edit-rec': S.recurring, 'edit-per': S.periodiques, 'edit-ep': S.epargne, 'edit-heb': S.hebdo, 'edit-dette': S.dettes });
// Champ ou calendrier déjà touché pendant que la fenêtre s'ouvre : le curseur y reste, il ne repart pas sur le montant.
const fieldTaken = () => { const e = document.activeElement; return popOpen() || (e !== $('#f-amount') && form.contains(e) && e.matches('input:not([type="checkbox"])')); };
// Au doigt (demande du propriétaire, 25/12/2026) : la fenêtre s'ouvre sans clavier, on voit d'abord tous les réglages ; il vient quand on
// touche un champ. Avec une souris (PC), le curseur va toujours sur le montant.
const curseurAuto = () => matchMedia('(hover:hover) and (pointer:fine)').matches;
function curseurMontant(tout) {
  if (!layerOpen(bg) || fieldTaken()) return;
  if (!curseurAuto()) { F.sel = tout; if (!form.contains(document.activeElement)) form.focus({ preventScroll: true }); return; }
  const a = $('#f-amount'); a.focus({ preventScroll: true }); if (tout) a.select();
}
// Premier toucher du montant d'une opération déjà notée : tout est sélectionné, il suffit de taper le nouveau.
$('#f-amount').addEventListener('click', e => { if (F.sel) { F.sel = false; e.target.select(); } });
function openSheet(o) {
  if (blocked()) return;
  if (popOpen()) closePop();
  if (layerOpen(pbg)) closePanel();
  lastFocus = document.activeElement;
  // Patch 6 : brouillon réduit en pilule (point 8) : tout ce qui était tapé revient tel quel.
  if (o.restore) {
    const d = o.restore, orig = d.F.mode === 'new' ? null : o.orig || LISTS()[d.F.mode].find(x => x.id === d.F.orig.id);
    if (d.F.mode !== 'new' && !orig) { DRAFT = null; draftUi(true); toast('Cette opération n\'existe plus : brouillon abandonné.'); return; }
    Object.assign(F, d.F, { orig, armed: false });
    DRAFT = null; // repris : s'il est réduit à nouveau, c'est un nouveau brouillon
    $('#f-amount').value = d.v.amount; $('#f-label').value = d.v.label; $('#f-date').value = d.v.date; $('#f-start').value = d.v.start;
    $('#f-urssaf').checked = d.v.urssaf; $('#f-epstart').value = d.v.epstart; $('#f-mens').value = d.v.mens;
    $('#f-error').textContent = '';
    const op = openLayer(bg, form);
    fige(true);
    syncSheet(); catUi(); draftUi();
    const fa = () => curseurMontant(false);
    if (op) op.finished.then(fa, () => {}); else setTimeout(fa, 60);
    return;
  }
  F.mode = o.mode; F.armed = false; F.uTouched = false; F.jour = null; F.datePicked = false; F.cat = null; F.know = 'mens'; F.memo = null; F.qui = F.qui0 = null; F.quiTouched = false; F.pp = null; F.ppTouched = false; F.ab = F.abFin = null; F.abTouched = false; $('#f-mens').value = ''; F.ctx = o.date && DATE_RE.test(o.date) ? o.date.slice(0, 7) : S.view === 'mois' ? S.month : CUR;
  $('#f-error').textContent = '';
  let start = F.ctx;
  if (o.mode === 'new') {
    F.orig = null;
    F.type = o.type === 'epargne' && !epOn() ? 'depense' : (o.type || 'depense');
    F.op = 'depot'; F.freq = o.rec ? 'mois' : 'once';
    // Patch 4 : « Mettre de côté » pré-remplit le montant proposé.
    $('#f-amount').value = o.amount > 0 ? amountStr(o.amount) : ''; $('#f-label').value = ''; $('#f-epstart').value = '';
    $('#f-date').value = o.date && DATE_RE.test(o.date) ? o.date : F.ctx === CUR ? TODAY : F.ctx + '-01';
    if (o.date) F.datePicked = true;
    $('#f-urssaf').checked = true;
  } else {
    const it = LISTS()[o.mode].find(x => x.id === o.id);
    if (!it) return;
    F.orig = it;
    if (o.mode === 'edit-dette') { F.type = 'dette'; F.op = 'depot'; F.freq = 'mois'; if (YM_RE.test(it.start || '')) start = it.start; F.jour = it.jour || null; $('#f-mens').value = amountStr(mensAt(it, F.ctx > start ? F.ctx : start)); }
    else if (o.mode === 'edit-ep') { F.type = 'epargne'; F.op = OPS.includes(it.op) ? it.op : 'depot'; F.freq = 'once'; }
    else if (o.mode === 'edit-per') { F.type = PER_TYPES.includes(it.type) ? it.type : 'depense'; F.op = 'depot'; F.freq = FREQ[it.freq] ? it.freq : 'mois'; }
    else { F.type = it.type === 'revenu' ? 'revenu' : 'depense'; F.op = 'depot'; F.freq = o.mode === 'edit-rec' ? 'mois' : o.mode === 'edit-heb' ? 'semaine' : 'once'; }
    $('#f-amount').value = amountStr(o.mode === 'edit-dette' ? it.total : it.amount);
    $('#f-label').value = it.label || '';
    // Fixe hebdo : la date du premier passage (son jour de la semaine) est dans le champ date.
    $('#f-date').value = DATE_RE.test(it.date || '') ? it.date : o.mode === 'edit-heb' && DATE_RE.test(it.start || '') ? it.start : TODAY;
    if (isFixe() && YM_RE.test(it.start || '')) start = it.start;
    if (isFixe()) F.jour = jourOf(it.id);
    $('#f-urssaf').checked = !!it.urssaf;
  }
  $('#f-start').value = start;
  guessQui(); F.qui0 = F.qui; // patch 13
  if (mvOn('ouvre')) { bg._vol = {}; bg.hidden = false; delete bg.dataset.closing; syncSheet(); catUi(); } // taille finale connue avant de partir du bouton
  const opening = openLayer(bg, form);
  fige(true);
  syncSheet(); catUi(); draftUi();
  F.sig0 = sheetSig();
  // Le clavier s'ouvre une fois la fenêtre en place : les deux mouvements ne se gênent pas.
  F.sel = false;
  const focusAmount = () => curseurMontant(o.mode !== 'new' || o.amount > 0);
  if (opening) opening.finished.then(focusAmount, () => {}); else setTimeout(focusAmount, 60);
}
// soft : fermeture « en passant » (toucher le fond, glisser vers le bas, Retour d'Android, Échap) : si quelque chose
// a été tapé, la fenêtre est réduite en brouillon (patch 6, point 8) au lieu d'être perdue. fromY : départ du glissement.
function closeSheet(soft, fromY) {
  closeSuggest();
  if (soft === true && layerOpen(bg) && sheetTyped()) {
    if (DRAFT) toast('Brouillon précédent remplacé');
    DRAFT = { F: Object.assign({}, F, { orig: F.orig ? { id: F.orig.id, month: F.orig.month || null } : null }), v: sheetVals() };
  }
  closeLayer(bg, form, fromY);
  if (!layerOpen(pbg)) fige(false);
  if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* ignoré */ } }
  setTimeout(() => draftUi(true), 240); // la pilule arrive une fois la fenêtre descendue
}
/* ----- brouillon du + (patch 6, point 8) ----- */
// Un seul brouillon, gardé en mémoire (rien dans Firestore) : une pilule au-dessus de la barre du bas le rouvre.
let DRAFT = null;
const sheetVals = () => ({ amount: $('#f-amount').value, label: $('#f-label').value, date: $('#f-date').value, start: $('#f-start').value, urssaf: $('#f-urssaf').checked, epstart: $('#f-epstart').value, mens: $('#f-mens').value });
const sheetSig = () => JSON.stringify([F.type, F.op, F.freq, F.jour, F.cat, F.know, F.qui, F.pp, F.ab, F.abFin, sheetVals()]);
function sheetTyped() {
  if (F.mode === 'new') return !!($('#f-amount').value.trim() || $('#f-label').value.trim() || (F.type === 'dette' && $('#f-mens').value.trim()));
  return sheetSig() !== F.sig0;
}
function draftUi(animate) {
  const p = $('#draft'); if (!p) return;
  const show = !!DRAFT && !layerOpen(bg) && S.ready && !$('#app').hidden;
  if (!show) { if (!p.hidden) { const a = animate ? anim(p, [{ opacity: 1, transform: 'translateX(-50%)' }, { opacity: 0, transform: 'translateX(-50%) translateY(8px) scale(.96)' }], { duration: 180, easing: EASE_IN, fill: 'forwards' }) : null; if (a) a.finished.then(() => { p.hidden = true; a.cancel(); }, () => {}); else p.hidden = true; } return; }
  const a = parseAmount(DRAFT.v.amount), l = DRAFT.v.label.trim();
  $('#draft-txt').textContent = ['Brouillon', a > 0 ? eur(a) : '', l].filter(Boolean).join(' · ');
  if (p.hidden) { p.hidden = false; if (animate) anim(p, [{ opacity: 0, transform: 'translateX(-50%) translateY(10px) scale(.98)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 380, easing: SPRING }); }
}
// Patch 17 : l'opération modifiée peut être d'une année qui n'est plus chargée (on a changé d'année entre-temps). Elle est alors relue, au lieu
// de dire à tort qu'elle n'existe plus.
function draftOpen() {
  const d = DRAFT; if (!d) return;
  const loin = d.F.mode === 'edit-entry' && !entCovered(d.F.orig.month || '') && !S.entries.some(x => x.id === d.F.orig.id);
  if (!loin) { openSheet({ restore: d }); return; }
  getDoc(doc(ucol('entries'), d.F.orig.id)).then(x => { if (DRAFT === d) openSheet({ restore: d, orig: x.exists() ? Object.assign({ id: x.id }, x.data()) : null }); }, () => toast('Pas de réseau : réessaie une fois connecté.', true));
}
function draftDrop() {
  const d = DRAFT; if (!d) return;
  DRAFT = null; draftUi(true);
  toastUndo('Brouillon abandonné', () => { DRAFT = d; draftUi(true); });
}
// Glisser la fenêtre vers le bas (téléphone) : depuis la barre de prise ou le titre.
(function sheetDrag() {
  let y0 = 0, dy = 0, on = false, pid = null, t0 = 0;
  form.addEventListener('pointerdown', e => {
    if (isWide() || e.button > 0 || !e.target.closest('.grab, .sheet-head') || e.target.closest('button, input')) return;
    on = true; y0 = e.clientY; dy = 0; pid = e.pointerId; t0 = performance.now();
    try { form.setPointerCapture(pid); } catch (x) { /* ignoré */ }
  });
  form.addEventListener('pointermove', e => {
    if (!on || e.pointerId !== pid) return;
    dy = Math.max(0, e.clientY - y0);
    form.style.transform = dy ? 'translateY(' + dy + 'px)' : ''; const g = verre(form); if (g) g.style.transform = form.style.transform;
  });
  const end = e => {
    if (!on || e.pointerId !== pid) return;
    on = false;
    const v = dy / Math.max(1, performance.now() - t0), from = dy;
    form.style.transform = ''; dy = 0; const g = verre(form); if (g) g.style.transform = '';
    if (from > 110 || (from > 40 && v > 0.6)) closeSheet(true, from);
    else if (from) animFen(form, [{ transform: 'translateY(' + from + 'px)' }, { transform: 'none' }], { duration: 380, easing: SPRING });
  };
  form.addEventListener('pointerup', end);
  form.addEventListener('pointercancel', end);
})();
// Patch 6 : catégorie affichée dans la fenêtre (choisie, sinon celle retenue pour ce libellé, « auto »).
function catUi() {
  AB.champ(); // patch 17
  if (F.type !== 'depense') return;
  const l = $('#f-label').value.trim(), c = F.cat || (l ? catFor(l) : null);
  $('#f-cat-txt').textContent = c ? CAT_LABEL[c] + (F.cat ? '' : ' · auto') : 'Selon le libellé';
}
$('#f-cat').addEventListener('click', e => {
  const l = $('#f-label').value.trim();
  openChoice({ anchor: e.currentTarget, label: 'Catégorie', value: F.cat || (l ? catFor(l) : ''), options: catOptions(), onPick: v => { F.cat = v; catUi(); } });
});
$('#f-label').addEventListener('input', () => { if (!F.cat) catUi(); });
// À l'enregistrement d'une dépense : une catégorie choisie différente de celle retenue est notée pour ce libellé.
function saveCat(label) {
  if (!F.cat || !CAT_LABEL[F.cat]) return;
  const k = catKey(label);
  if (!k || catFor(label) === F.cat) return;
  write(setDoc(doc(ucol('categories'), k), { cat: F.cat, createdAt: Date.now() }, { merge: true }));
}
// Un champ qui apparaît ou part (choix du type, de la fréquence…) : mouvement.js s'en charge.
// muet : ne pas rouvrir les libellés proposés (on vient d'en choisir un).
function syncSheet(muet) {
  const t = F.type, isNew = F.mode === 'new', ep = t === 'epargne', rev = t === 'revenu', fixe = isFixe(), dt = t === 'dette';
  // Type : les trois en ajout (épargne si elle est suivie) ; en modification, on reste dans la même famille.
  const showEp = isNew && epOn();
  $('#type-seg').hidden = F.mode === 'edit-dette' || F.mode === 'edit-ep' || (F.mode === 'edit-per' && ep);
  $('#type-seg [data-type="epargne"]').hidden = !showEp;
  // Patch 10 : « Dette » en ajout seulement (une opération déjà notée ne devient pas une dette).
  $('#type-seg [data-type="dette"]').hidden = !isNew;
  $('#type-seg').classList.toggle('seg4', isNew && showEp); $('#type-seg').classList.toggle('seg3', isNew && !showEp);
  $$('#type-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === t)));
  $('#op-seg').hidden = !ep || F.mode === 'edit-per';
  $$('#op-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.op === F.op)));
  // Fréquence : une fois / chaque semaine / mois / trimestre / année (dépôts d'épargne seulement pour l'épargne).
  // Patch 6 : « Semaine » pour une dépense ou un revenu ; un fixe hebdo garde sa fréquence (rangé à part, `hebdo`).
  if (ep && F.op !== 'depot') F.freq = 'once';
  if (ep && F.freq === 'semaine') F.freq = 'once';
  const heb = F.mode === 'edit-heb';
  const canFreq = (isNew || fixe) && !heb && !dt && !(ep && F.op !== 'depot');
  if (fixe && !heb && (F.freq === 'once' || F.freq === 'semaine')) F.freq = 'mois';
  $('#f-freq-field').hidden = !canFreq;
  $('#freq-seg [data-f="once"]').hidden = fixe;
  $('#freq-seg [data-f="semaine"]').hidden = fixe || ep;
  const nf = $$('#freq-seg button').filter(b => !b.hidden).length;
  ['seg3', 'seg4', 'seg5'].forEach(c => $('#freq-seg').classList.toggle(c, c === 'seg' + nf));
  // Fixe avec une date de fin : sa fréquence ne change pas (sinon il pourrait repartir ou perdre une échéance).
  const ended = fixe && !!F.orig.end;
  $$('#freq-seg button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.f === F.freq)); b.disabled = !!ended && b.dataset.f !== F.freq; });
  const once = F.freq === 'once';
  whenUi();
  // Patch 10 : dette. « La durée » seulement tant qu'aucune mensualité n'est passée (après, on change la mensualité).
  $('#f-know-field').hidden = !dt || (!isNew && F.orig.start < F.ctx);
  $('#f-mens-field').hidden = !dt;
  if (dt) {
    const du = F.know === 'duree';
    $$('#know-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === F.know)));
    $('#f-mens-label').textContent = du ? 'Durée' : 'Mensualité'; $('#f-mens-unit').textContent = du ? 'mois' : '€';
    $('#f-mens').placeholder = du ? '24' : '0,00'; $('#f-mens').setAttribute('aria-label', du ? 'Durée en mois' : 'Mensualité en euros');
  }
  $('#f-label-label').textContent = dt ? 'Nom' : ep ? 'Sur quel compte' : 'À quoi ça correspond';
  $('#f-label').placeholder = dt ? 'Crédit voiture, canapé en 10 fois…' : ep ? 'Livret A, PEL, tirelire…' : rev ? 'Salaire, facture client, CAF…' : 'Loyer, courses, plein d\'essence…';
  $('#f-amount-label').textContent = dt ? 'Total à rembourser' : ep && F.op === 'solde' ? 'Montant actuellement sur le compte' : 'Montant';
  guessQui(); quiUi(); EV.champ(); // patch 13 : « Qui ? » ; patch 17 : « Payé par »
  $('#f-urssaf-row').hidden = !rev || !quiPro();
  $('#f-cat-field').hidden = t !== 'depense'; AB.champ();
  accountsUi();
  $('#sheet-title').textContent = dt ? (isNew ? 'Nouvelle dette' : 'Modifier la dette') : isNew ? (ep ? 'Épargne' : once ? 'Nouvelle opération' : 'Nouveau fixe')
    : fixe ? (ep ? 'Modifier le versement' : 'Modifier le fixe') : F.mode === 'edit-ep' ? 'Modifier l\'épargne' : 'Modifier';
  // Patch 3 : un fixe déjà compté dans des mois passés s'arrête (le passé ne change pas) ; le supprimer le retire
  // aussi de ces mois-là, donc ce bouton passe après « Arrêter » et le dit clairement.
  const st0 = fixe || F.mode === 'edit-dette' ? String(F.orig.start || '').slice(0, 7) : ''; // fixe hebdo : départ = une date
  const hist = (fixe || F.mode === 'edit-dette') && YM_RE.test(st0) && st0 < CUR;
  const del = $('#f-delete'); del.hidden = isNew; del.classList.remove('armed'); F.armed = false;
  del.textContent = hist ? 'Supprimer aussi des mois passés' : 'Supprimer';
  const stop = $('#f-stop');
  if (fixe) { stop.hidden = !!F.orig.end && dejaRepris(F.orig); stop.textContent = F.orig.end ? 'Reprendre' : 'Arrêter après ' + MONTHS[pYM(F.ctx).m - 1]; }
  else stop.hidden = true;
  stop.classList.toggle('lead', hist);
  sheetHints();
  updatePreview();
  // Les suggestions dépendent du type (dépense, revenu ou compte d'épargne).
  if (!muet && document.activeElement === $('#f-label')) suggest(); else closeSuggest();
}
// Patch 3 : « Soumis à l'URSSAF » reprend le choix du dernier revenu de même libellé (une CAF reste « sans URSSAF »).
// null = libellé jamais utilisé pour un revenu (la case reste cochée d'office). Rien de nouveau n'est enregistré.
function urssafFor(label) {
  const k = fold(label); if (!k) return null;
  let best = null, t = -Infinity;
  for (const arr of [S.entries, S.recurring, S.periodiques, S.hebdo]) for (const it of arr) {
    if (it.type !== 'revenu' || fold(it.label) !== k) continue;
    const ti = Number(it.createdAt) || 0;
    if (ti >= t) { t = ti; best = !!it.urssaf; }
  }
  return best;
}
function guessUrssaf() {
  if (F.mode !== 'new' || F.type !== 'revenu' || F.uTouched || !quiPro()) return;
  const g = urssafFor($('#f-label').value);
  const v = g === null ? true : g;
  if ($('#f-urssaf').checked !== v) { $('#f-urssaf').checked = v; updatePreview(); }
}
// Phrases sous le formulaire d'un fixe. « Ce changement compte à partir de… » seulement quand quelque chose qui compte a changé
// (montant, type, URSSAF ou fréquence), pas dès qu'on ouvre le fixe pour le regarder (patch 3).
// Déjà repris (ou remplacé par un nouveau montant) : le reprendre encore le compterait deux fois.
const dejaRepris = o => [S.recurring, S.periodiques, S.hebdo].some(L => L.some(x => x.id !== o.id && x.type === o.type && fold(x.label) === fold(o.label) && (!x.end || x.end >= CUR) && String(x.start || '').slice(0, 7) > o.end));
const repriseTxt = o => dejaRepris(o) ? 'Il a déjà repris\u00a0: un fixe du même nom compte aujourd\'hui. ' : 'Reprendre : compte de nouveau ' + aPartir(reprise()) + (o.end >= addM(reprise(), -1) ? '. ' : ', les mois d\'arrêt restent vides. ');
function sheetHints() { clair(() => sheetHints0()); } // ce qu'on tape reste lisible
function sheetHints0() {
  const hint = $('#f-hint'), hints = [];
  if (F.type === 'dette') detteHints(hints);
  else
  if (F.mode === 'edit-heb' && F.orig) {
    // Patch 6 : fixe hebdo. Même principe que les autres fixes : un changement en cours de route garde le passé.
    const o = F.orig, st0 = (o.start || '').slice(0, 7), a = parseAmount($('#f-amount').value), nd = $('#f-date').value;
    const urs = F.type === 'revenu' && quiPro() && $('#f-urssaf').checked;
    const changed = (a > 0 && a !== Number(o.amount)) || F.type !== o.type || urs !== !!o.urssaf;
    if (changed && st0 < F.ctx && (!o.end || o.end >= F.ctx) && nd === o.start) hints.push('Ce changement compte ' + aPartir(F.ctx) + '. Les mois d\'avant gardent ' + eur(o.amount) + ' par semaine.');
    if (DATE_RE.test(nd) && nd !== o.start) hints.push('Départ le ' + dShort(nd) + ' : les semaines d\'avant ' + (nd > o.start ? 'ne comptent plus.' : 'comptent aussi.'));
    if (st0 < CUR && !o.end) hints.push('Arrêter : garde le passé. Supprimer : l\'efface aussi depuis ' + mShort(st0) + '.');
    if (o.end) hints.push(repriseTxt(o).trim());
  } else if (isFixe() && F.orig) {
    const o = F.orig, ended = !!o.end;
    const hist = YM_RE.test(o.start || '') && o.start < CUR;
    const a = parseAmount($('#f-amount').value);
    const urs = F.type === 'revenu' && quiPro() && $('#f-urssaf').checked;
    const changed = (a > 0 && a !== Number(o.amount)) || F.type !== (o.type === 'revenu' ? 'revenu' : o.type) || urs !== !!o.urssaf
      || (F.mode === 'edit-per' && F.freq !== o.freq) || (F.mode === 'edit-rec' && F.freq !== 'mois');
    // Scission seulement si le mois de départ ne change pas (sinon le fixe est réécrit avec le nouveau départ).
    if (changed && o.start < F.ctx && (!o.end || o.end >= F.ctx) && $('#f-start').value === o.start) {
      const ns = F.mode === 'edit-rec' && F.freq === 'mois' ? F.ctx : firstDue(o.start, F.freq, F.ctx);
      hints.push('Ce changement compte ' + aPartir(ns) + '. Les mois d\'avant gardent ' + eur(o.amount) + '.');
    }
    if (ended) hints.push(repriseTxt(o) + (dejaRepris(o) ? '' : 'Pour changer sa fréquence, reprends-le d\'abord.'));
    // Le calendrier choisit le jour ET le mois de départ : prévenir si le mois de départ change (patch 3).
    const ns = $('#f-start').value;
    // Patch 4 : trimestriel ou annuel, c'est tout le cycle qui se décale (pas seulement le premier mois).
    const cyc = (f, st, en) => (f === 'annee' ? cycleTxt(st, f) : (en ? 'en ' : '') + joinFr(cycleTxt(st, f).split(', ')));
    if (YM_RE.test(ns) && YM_RE.test(o.start || '') && ns !== o.start && (F.freq === 'trimestre' || F.freq === 'annee')) {
      // « Au lieu de » seulement si l'ancien fixe était déjà trimestriel ou annuel (un mensuel n'a pas de cycle).
      const was = o.freq === 'trimestre' || o.freq === 'annee' ? cyc(o.freq, o.start, false) : '';
      const now = cyc(F.freq, ns, true);
      hints.push('Attention : ce fixe tombera désormais ' + now + (was && 'en ' + was !== now && was !== now ? ' (au lieu de ' + was + ')' : '') + ', ' + aPartir(ns) + '.' +
        (ns > o.start ? ' Il ne comptera plus ' + plusRange(o.start, addM(ns, -1)) + '.' : ' Il comptera aussi les mois d\'avant.'));
    } else if (YM_RE.test(ns) && YM_RE.test(o.start || '') && ns !== o.start) {
      hints.push(ns > o.start ?'Attention : le départ passe ' + deM(o.start) + ' à ' + mLabel(ns) + '. Ce fixe ne comptera plus ' + plusRange(o.start, addM(ns, -1)) + '. Pour garder ' + (o.start === addM(ns, -1) ? 'ce mois' : 'ces mois') + ', choisis un jour en ' + mLabel(o.start) + '.'
        : 'Le départ passe ' + deM(o.start) + ' à ' + mLabel(ns) + ' : ce fixe comptera aussi les mois d\'avant.');
    }
    // Patch 5 (point 19) : une seule ligne.
    if (hist && !ended) hints.push('Arrêter : garde le passé. Supprimer : l\'efface aussi depuis ' + mShort(o.start) + '.');
  }
  hint.hidden = !hints.length; hint.textContent = hints.join(' ');
}
// Patch 3 : comptes d'épargne existants en pilules (une faute de frappe créait un autre compte qui repartait de 0).
// Un nom qui n'est pas encore un compte = nouveau compte : on propose de noter ce qu'il y a déjà dessus.
function accountsUi() {
  const box = $('#f-accounts'), ep = F.type === 'epargne', field = $('#f-epstart-field');
  if (!ep) { box.hidden = true; field.hidden = true; return; }
  const cs = comptes().map(c => c.label).sort((a, b) => a.localeCompare(b, 'fr'));
  const cur = fold($('#f-label').value);
  const known = cs.some(l => fold(l) === cur);
  box.innerHTML = cs.map(l => '<button type="button" data-acc="' + esc(l) + '" aria-pressed="' + (fold(l) === cur) + '">' + esc(l) + '</button>').join('') +
    '<button type="button" class="new" data-acc="" aria-pressed="' + (!!cur && !known) + '">+ Nouveau compte</button>';
  box.hidden = false;
  field.hidden = !(F.mode === 'new' && F.op !== 'solde' && cur && !known);
}
$('#f-accounts').addEventListener('click', e => {
  const b = e.target.closest('button[data-acc]'); if (!b) return;
  const lab = $('#f-label');
  lab.value = b.dataset.acc; accountsUi();
  if (!b.dataset.acc) lab.focus();
});
function cycleTxt(start, freq) {
  if (freq === 'annee') return 'chaque ' + MONTHS[pYM(start).m - 1];
  if (freq !== 'trimestre') return '';
  const m0 = pYM(start).m - 1;
  return [0, 3, 6, 9].map(k => MS[(m0 + k) % 12]).join(', ');
}
// Phrase sous un nouveau fixe (patch 3, retour du 23/10/2026) : la fréquence et la date sont déjà affichées au-dessus,
// donc rien pour un fixe mensuel ou annuel ; pour un trimestriel, seulement les mois où il tombe.
function fixeTxt(m) {
  if (F.freq !== 'trimestre') return '';
  const ms = cycleTxt(m, 'trimestre').split(', ');
  const t = 'Tombe en ' + ms.slice(0, -1).join(', ') + ' et ' + ms[ms.length - 1];
  return t.endsWith('.') ? t : t + '.'; // patch 5 (point 16) : « juil. » finit déjà par un point
}
// Patch 10 : la dette telle qu'elle est tapée dans la fenêtre (null tant qu'il manque un montant), et ce qui ne va pas.
// F.memo : ce qui était tapé avant de changer « La mensualité / La durée », remis tel quel si rien n'a bougé depuis.
const memoOk = () => !!F.memo && F.memo.out === $('#f-mens').value && F.memo.total === $('#f-amount').value;
function detteForm() {
  // « La durée » affichée mais pas touchée : c'est toujours la mensualité tapée qui compte (150 €, pas 142,86 €).
  const typed = F.know === 'duree' && memoOk() ? parseAmount(F.memo.v) : 0;
  const total = parseAmount($('#f-amount').value), x = typed > 0 ? typed : parseAmount($('#f-mens').value), start = $('#f-start').value, o = F.mode === 'edit-dette' ? F.orig : null;
  if (!(total > 0) || !(x > 0) || !YM_RE.test(start)) return null;
  const n = F.know === 'duree' && !(typed > 0) ? Math.max(1, Math.round(x)) : 0;
  if (n > DETTE_MAX) return { trop: true };
  const mens = n ? mensPour(r2(total), n) : r2(x);
  const d = Object.assign(o ? plain(o) : {}, { label: $('#f-label').value.trim().replace(/\s+/g, ' ') || '…', total: r2(total), start });
  if (F.jour) d.jour = F.jour;
  // Mensualité changée en cours de route : les mois d'avant gardent l'ancienne (`paliers`), comme un fixe.
  // Début corrigé en même temps : toute la dette est recalculée avec la nouvelle (« Les mois passés changent aussi »).
  if (!o || F.ctx <= start || (start !== o.start && mens !== mensAt(o, F.ctx))) { d.mensualite = mens; if (o && (F.ctx > start || mens !== mensAt(o, start))) delete d.paliers; }
  else if (mens !== mensAt(o, F.ctx)) d.paliers = (o.paliers || []).filter(p => p.des < F.ctx).concat({ des: F.ctx, mensualite: mens });
  const e = echeancier(Object.assign({ id: o ? o.id : '' }, d), o ? S.dettesVers : []);
  return { d, e, mens, trop: e.trop };
}
function detteHints(hints) {
  const f = detteForm(), o = F.mode === 'edit-dette' ? F.orig : null, st = $('#f-start').value;
  if (o) {
    if (f && f.d && st === o.start && o.start < F.ctx && f.mens !== mensAt(o, F.ctx)) hints.push('Ce changement compte ' + aPartir(F.ctx) + '. Les mois d\'avant gardent ' + eurC(mensAt(o, F.ctx)) + '.');
    // Total plus petit que ce qui est déjà payé : des mensualités passées disparaîtraient, on le dit.
    const paid = detteOk(o) ? payeAu(echeancier(o, S.dettesVers), TODAY) : 0;
    if (f && f.d && f.d.total < paid) hints.push('Tu as déjà payé ' + eurC(paid) + ' : les mois passés changent aussi.');
    else if (st !== o.start) hints.push('Les mois passés changent aussi.');
    return;
  }
  // Déjà notée dans les fixes (même nom) : elle compterait deux fois.
  const k = fold($('#f-label').value), fx = k && S.recurring.concat(S.periodiques).find(r => r.type === 'depense' && fold(r.label) === k && (!r.end || r.end >= CUR));
  if (fx) hints.push('« ' + fx.label + ' » est déjà dans tes fixes : arrête-le, sinon il compte deux fois.');
  if (st < CUR) hints.push('Les mois passés changeront aussi. Sinon, tape ce qu\'il te reste et la prochaine mensualité.');
}
$('#know-seg').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]'); if (!b || b.dataset.k === F.know) return;
  // Ce qui est tapé est converti : 150 € par mois ↔ 24 mois.
  const f = detteForm(), v = $('#f-mens').value, back = memoOk() ? F.memo.v : null;
  F.know = b.dataset.k;
  const out = back != null ? back : f && f.d && !f.trop ? (F.know === 'duree' ? String(f.e.lignes.length) : amountStr(f.mens)) : '';
  $('#f-mens').value = out; F.memo = { v, out, total: $('#f-amount').value };
  syncSheet();
});
function updatePreview() { clair(() => updatePreview0()); } // ce qu'on tape reste lisible
function updatePreview0() {
  calcUi(); EV.apercu(parseAmount($('#f-amount').value)); // patch 17
  const p = $('#f-preview'), a = parseAmount($('#f-amount').value);
  if (F.type === 'dette') {
    const f = detteForm();
    p.hidden = !f || f.trop || !f.e.fin;
    if (!p.hidden) p.innerHTML = '<b>' + esc(F.know === 'duree' ? eurC(f.mens) + ' par mois' : f.e.lignes.length + ' mois') + '</b> · fini en <b>' + esc(mLabel(f.e.fin.slice(0, 7))) + '</b>';
    return;
  }
  const once = F.freq === 'once';
  const date = once || F.freq === 'semaine' ? ($('#f-date').value || TODAY) : (($('#f-start').value || CUR) + '-01');
  const m = date.slice(0, 7), y = +date.slice(0, 4) || NOW.getFullYear();
  const say = h => { p.hidden = false; p.innerHTML = h; };
  if (F.type === 'revenu' && quiPro() && $('#f-urssaf').checked) {
    const rate = F.qui ? rateQui(F.qui, y) : rateTot(y);
    say(a > 0 ? 'URSSAF ' + pctf(rate) + ' : <b>' + MINUS + eur(a * rate / 100) + '</b> · il te reste <b>' + eur(a - r2(a * rate / 100)) + '</b>' : 'Tape le montant brut : le net et la part URSSAF s\'affichent ici.');
  } else if (F.type === 'epargne') {
    if (F.op === 'solde') say('Le compte est fixé à ce montant au ' + esc(DATE_RE.test(date) ? dLabel(date) : '') + ' ; ce que tu mets de côté ou reprends ensuite s\'y ajoute. Le reste du mois ne change pas.');
    else if (F.op === 'retrait') say('Repris : ce montant redonne de l\'argent au reste ' + esc(deMois(pYM(m).m - 1)) + '.');
    else if (once) say('Mis de côté : ce montant est retiré du reste ' + esc(deMois(pYM(m).m - 1)) + '.');
    else if (fixeTxt(m)) say(esc(fixeTxt(m))); else p.hidden = true;
  } else if (F.freq === 'semaine' && DATE_RE.test(date)) {
    // Patch 6 : combien de fois ce mois-ci (4 ou 5), et le total.
    const n = hebDates({ type: 'depense', amount: 1, wday: wdayOf(date), start: date, end: null }, m).length;
    say(esc(cap(WDAYS[wdayOf(date) - 1]) + ' : ' + n + ' fois en ' + MONTHS[pYM(m).m - 1]) + (a > 0 ? ', soit <b>' + esc(eur(a * n)) + '</b>' : '') + '.');
  } else if (!once && F.mode === 'new' && fixeTxt(m)) {
    say(esc(fixeTxt(m)));
  } else p.hidden = true;
}
/* ----- calcul dans le montant (patch 17) ----- */
// « 12,50 + 8 » : le résultat s'affiche à droite des touches, c'est lui qui est enregistré. Les touches sont là parce que le clavier des nombres
// d'un téléphone n'a pas toujours les signes.
function calcUi() { const c = calcule($('#f-amount').value), o = $('#f-calc'); o.textContent = c.calcul && !isNaN(c.v) ? '= ' + eur(c.v) : ''; }
$('#f-signes').addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); }); // le clavier reste ouvert
$('#f-signes').addEventListener('click', e => {
  const b = e.target.closest('button[data-s]'), i = $('#f-amount'); if (!b) return;
  const v = i.value, p = document.activeElement === i && i.selectionStart === i.selectionEnd && i.selectionEnd ? i.selectionEnd : v.length;
  const avant = v.slice(0, p).replace(/[\s+\-\u2212*xX\u00d7/:\u00f7]+$/, ''), apres = v.slice(p).trimStart();
  F.sel = false; i.focus({ preventScroll: true }); if (!avant) return;
  i.value = avant + ' ' + b.dataset.s + ' ' + apres; i.setSelectionRange(avant.length + 3, avant.length + 3); i.dispatchEvent(new Event('input', { bubbles: true }));
});
$('#type-seg').addEventListener('click', e => { const b = e.target.closest('button[data-type]'); if (!b) return;
  // Patch 5 (point 17) : « Facture » tapé en Revenu ne devient pas un compte d'épargne « Facture » (et inversement).
  if ((F.type === 'epargne') !== (b.dataset.type === 'epargne')) $('#f-label').value = '';
  // Patch 10 : une dette revient chaque mois ; on retrouve la fréquence d'avant (et le jour choisi) en quittant « Dette ».
  if (b.dataset.type === 'dette' && F.type !== 'dette') {
    const d = $('#f-date').value; F.freq0 = F.freq;
    if ((F.freq === 'once' || F.freq === 'semaine') && DATE_RE.test(d)) { $('#f-start').value = d.slice(0, 7); F.jour = F.datePicked ? +d.slice(8, 10) : null; }
    F.freq = 'mois';
  } else if (F.type === 'dette' && b.dataset.type !== 'dette') {
    F.freq = F.freq0;
    if ((F.freq === 'once' || F.freq === 'semaine') && F.jour) $('#f-date').value = $('#f-start').value + '-' + pad(Math.min(F.jour, dimOf($('#f-start').value)));
  }
  F.type = b.dataset.type; if (F.type === 'epargne' && F.freq !== 'once' && F.op !== 'depot') F.op = 'depot'; syncSheet(); guessUrssaf(); });
$('#op-seg').addEventListener('click', e => { const b = e.target.closest('button[data-op]'); if (!b) return; F.op = b.dataset.op; syncSheet(); });
$('#freq-seg').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]'); if (!b || b.disabled) return;
  const was = F.freq; F.freq = b.dataset.f;
  // Patch 6 : « Semaine » garde la date choisie (son jour de la semaine) ; d'un fixe mensuel, elle reprend son départ.
  const dated = f => f === 'once' || f === 'semaine';
  if (F.mode === 'new' && dated(F.freq) && !dated(was)) {
    const st = $('#f-start').value || CUR, { y, m } = pYM(st);
    if (F.jour) $('#f-date').value = st + '-' + pad(Math.min(F.jour, new Date(y, m, 0).getDate()));
    else if (F.freq === 'semaine' && !DATE_RE.test($('#f-date').value)) $('#f-date').value = st === CUR ? TODAY : st + '-01';
  } else if (F.mode === 'new' && dated(was) && dated(F.freq)) {
    // une fois ↔ semaine : même date
  } else if (F.mode === 'new' && was === 'semaine' && !dated(F.freq)) {
    const d = $('#f-date').value;
    if (DATE_RE.test(d)) { $('#f-start').value = d.slice(0, 7); F.jour = F.datePicked ? +d.slice(8, 10) : null; }
  } else if (F.mode === 'new' && was === 'once' && F.freq !== 'once') {
    const d = $('#f-date').value;
    if (DATE_RE.test(d)) { $('#f-start').value = d.slice(0, 7); F.jour = F.datePicked ? +d.slice(8, 10) : null; }
  } else if (F.mode === 'new' && was !== 'once' && F.freq === 'once' && F.jour) {
    const st = $('#f-start').value, { y, m } = pYM(st);
    $('#f-date').value = st + '-' + pad(Math.min(F.jour, new Date(y, m, 0).getDate()));
  }
  syncSheet();
});
['#f-amount', '#f-date', '#f-mens'].forEach(id => $(id).addEventListener('input', () => { updatePreview(); if (F.type === 'dette') $('#f-error').textContent = ''; if (isFixe() || F.type === 'dette') sheetHints(); }));
$('#f-label').addEventListener('input', () => { if (F.type === 'dette') sheetHints(); });
// Date ou départ : calendrier maison (patch 3, plus de sélecteur natif). Pour un fixe, le jour choisi est celui
// où il passe sur le compte (facultatif ; sans choix, il compte le 1er).
function whenUi() {
  const once = F.freq === 'once', lbl = $('#f-when-label'), txt = $('#f-when-txt');
  if (F.freq === 'semaine') {
    const d = $('#f-date').value;
    lbl.textContent = 'Chaque semaine, dès le';
    txt.textContent = DATE_RE.test(d) ? cap(WDAYS[wdayOf(d) - 1]) + ' ' + dShort(d) + ' ' + d.slice(0, 4) : 'Choisir le jour';
  } else if (once) {
    const d = $('#f-date').value;
    lbl.textContent = 'Date';
    txt.textContent = DATE_RE.test(d) ? (d === TODAY ? 'Aujourd\'hui, ' : '') + (+d.slice(8, 10) === 1 ? '1er' : +d.slice(8, 10)) + ' ' + MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : 'Choisir une date';
  } else {
    const st = $('#f-start').value || CUR, { y, m } = pYM(st);
    const per = F.freq === 'trimestre' || F.freq === 'annee';
    lbl.textContent = F.type === 'dette' ? 'Première mensualité' : per ? 'Première échéance' : 'À partir de';
    const j = F.jour ? Math.min(F.jour, new Date(y, m, 0).getDate()) : null;
    txt.textContent = (j ? (j === 1 ? '1er' : j) + ' ' + MONTHS[m - 1] + ' ' + y : cap(mLabel(st))) + (j || F.type === 'epargne' ? '' : ' · choisis le jour');
  }
}
$('#f-when').addEventListener('click', e => {
  const once = F.freq === 'once', st = $('#f-start').value || CUR;
  if (F.freq === 'semaine') {
    openCalendar({ anchor: e.currentTarget, mode: 'date', label: 'Premier passage', value: $('#f-date').value, note: 'Son jour de la semaine revient chaque semaine',
      onPick: v => { $('#f-date').value = v; F.datePicked = true; whenUi(); updatePreview(); if (isFixe()) sheetHints(); } });
    return;
  }
  openCalendar({
    anchor: e.currentTarget, mode: 'date', label: once ? 'Date de l\'opération' : F.type === 'dette' ? 'Première mensualité' : 'Départ du fixe',
    value: once ? $('#f-date').value : st + '-' + pad(F.jour || 1),
    note: once ? '' : F.type === 'dette' ? 'Le jour où elle passe sur ton compte' : (F.type === 'epargne' ? 'Le jour du versement' : 'Le jour où il passe sur ton compte'),
    onPick: v => {
      if (F.freq === 'once') { $('#f-date').value = v; F.datePicked = true; whenUi(); updatePreview(); }
      else { $('#f-start').value = v.slice(0, 7); F.jour = +v.slice(8, 10); whenUi(); if (isFixe()) syncSheet(); else { updatePreview(); if (F.type === 'dette') sheetHints(); } }
    },
  });
});
$('#f-urssaf').addEventListener('change', () => { F.uTouched = true; updatePreview(); if (isFixe()) sheetHints(); });
$('#sheet-close').addEventListener('click', () => closeSheet());
bg.addEventListener('click', e => { if (e.target === bg) closeSheet(true); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || popOpen()) return;
  if (TUTO.on) tutoEnd();
  else if (layerOpen(pbg)) closePanel(); else if (layerOpen(bg)) closeSheet(true); else if (S.bubble != null) hideBubble(true);
});

form.addEventListener('submit', e => {
  e.preventDefault();
  if (blocked()) { closeSheet(); return; }
  const err = m => { $('#f-error').textContent = m; };
  const amount = parseAmount($('#f-amount').value);
  let label = $('#f-label').value.trim().replace(/\s+/g, ' ');
  const once = F.freq === 'once', ep = F.type === 'epargne';
  // Épargne : « Epargne » tapé pour le compte « Épargne » va sur ce compte (sinon un autre compte repartirait de 0).
  const known = ep && label ? comptes().find(c => fold(c.label) === fold(label)) : null;
  if (known && F.mode === 'new') label = known.label;
  const date = $('#f-date').value, startSel = $('#f-start').value, week = F.freq === 'semaine';
  // « courses 45 » dans le libellé, montant vide : on remplit, sans enregistrer (la personne voit le montant avant).
  const ph = phraseDe(); if (ph) { rempli(ph); if (!F.cat) catUi(); syncSheet(true); return err('Vérifie le montant, puis enregistre.'); }
  if (!(amount > 0 || (ep && F.op === 'solde' && amount === 0))) return err('Indique un montant supérieur à 0, par exemple 12,50.');
  if (F.type === 'dette') { // patch 10
    if (!label) return err('Donne-lui un nom, par exemple Crédit voiture.');
    if (!(parseAmount($('#f-mens').value) > 0)) return err(F.know === 'duree' ? 'Indique la durée en mois, par exemple 24.' : 'Indique la mensualité, par exemple 150.');
    if (!YM_RE.test($('#f-start').value)) return err('Choisis la première mensualité.');
    const f = detteForm();
    if (!f || f.trop || !detteOk(f.d)) return err(f && f.trop ? 'Plus de 50 ans : vérifie le total et la mensualité.' : 'Vérifie les montants.');
    const o = F.mode === 'edit-dette' ? F.orig : null, dref = o ? doc(ucol('dettes'), o.id) : doc(ucol('dettes')), dq = liens(dref.id, { type: 'dette' }, selF());
    closeSheet();
    // Document entier, reparti de celui qui a été lu (plain) : un champ ajouté par une version plus récente est gardé.
    write(setAvecQui(dref, Object.assign(f.d, { label, createdAt: (o && o.createdAt) || Date.now() }), dq), o ? 'Modifié' : 'Dette ajoutée');
    return;
  }
  if (!label) return err(ep ? 'Indique le compte, par exemple Livret A.' : 'Écris à quoi correspond ce montant.');
  if ((once || week) && !DATE_RE.test(date)) return err(week ? 'Choisis le jour du premier passage.' : 'Choisis une date.');
  if (!once && !week && !YM_RE.test(startSel)) return err('Choisis le mois de départ.');
  const type = F.type, urssaf = type === 'revenu' && quiPro() && $('#f-urssaf').checked;
  const qs = selF(), ma = AB.manque(qs); if (ma) return err(ma); // patch 13 : à qui ; patch 17 : payé par, abonnement
  const mode = F.mode, o = F.orig, cm = F.ctx, f = F.freq, jour = once ? null : F.jour;
  const month = once || week ? date.slice(0, 7) : startSel;
  if (type === 'depense') saveCat(label); // patch 6 : catégorie corrigée pour ce libellé
  closeSheet();
  if (mode === 'new') {
    // Nouveau compte : ce qu'il y a déjà dessus devient un « J'ai actuellement » juste avant l'opération (patch 3).
    // Les deux écritures partent ensemble (writeBatch) : jamais le dépôt sans le solde de départ.
    const st = $('#f-epstart').value.trim(), stA = parseAmount(st), pre = [];
    if (ep && F.op !== 'solde' && st && stA >= 0 && !known) {
      const d0 = once ? date : TODAY; // versement automatique : ce qu'il y a dessus aujourd'hui
      pre.push([doc(ucol('epargne')), { op: 'solde', label, amount: stA, date: d0, month: d0.slice(0, 7), createdAt: Date.now() - 1 }]);
    }
    if (ep && once) {
      const ref = doc(ucol('epargne')), data = { op: F.op, label, amount, date, month, createdAt: Date.now() };
      const q = F.op === 'solde' ? [] : liens(ref.id, { op: F.op, type: 'epargne' }, qs);
      const msg = F.op === 'solde' ? 'Solde enregistré' : F.op === 'retrait' ? 'Retrait noté' : 'Mis de côté';
      if (pre.length) { const b = writeBatch(db); pre.forEach(([r, d]) => b.set(r, d)); b.set(ref, data); lie(b, q); write(b.commit(), msg); }
      else write(setAvecQui(ref, data, q), msg);
      if (F.op !== 'solde' && epOn()) askPassed({ id: ref.id, op: F.op, label, amount, date, createdAt: Date.now() });
    }
    else if (ep) addFixe('periodiques', { type: 'epargne', label, amount, urssaf: false, freq: f, start: month, end: null, createdAt: Date.now() }, jour, 'Versement automatique ajouté ' + aPartir(month), pre, qs);
    else if (once) {
      const ref = doc(ucol('entries'));
      write(setAvecQui(ref, { type, label, amount, urssaf, date, month, createdAt: Date.now() }, liens(ref.id, { type, urssaf }, qs)), (S.view === 'mois' && month !== S.month) ? 'Enregistré en ' + mLabel(month) : 'Enregistré');
      askPassed({ id: ref.id, kind: 'entry', type, label, amount, date, createdAt: Date.now() });
    }
    else if (week) addHebdo({ type, label, amount, urssaf, wday: wdayOf(date), start: date, end: null, createdAt: Date.now() }, 'Fixe ajouté : chaque ' + WDAYS[wdayOf(date) - 1] + ' dès le ' + dShort(date), qs);
    else if (f === 'mois') addFixe('recurring', { type, label, amount, urssaf, start: month, end: null, createdAt: Date.now() }, jour, 'Fixe ajouté ' + aPartir(month), null, qs);
    else addFixe('periodiques', { type, label, amount, urssaf, freq: f, start: month, end: null, createdAt: Date.now() }, jour, 'Fixe ajouté : ' + FREQ_LABEL[f] + ' ' + aPartir(month), null, qs);
  } else if (mode === 'edit-entry') {
    // Repartir du document lu : un champ ajouté par une version plus récente n'est jamais effacé.
    write(setAvecQui(doc(ucol('entries'), o.id), Object.assign(plain(o), { type, label, amount, urssaf, date, month, createdAt: o.createdAt || Date.now() }), liens(o.id, { type, urssaf }, qs)), 'Modifié');
    // Déplacée à une autre date : si elle tombe avant le dernier solde noté, demander si elle était déjà passée.
    if (date !== o.date) askPassed({ id: o.id, kind: 'entry', type, label, amount, date, createdAt: o.createdAt || 0, moved: true });
  } else if (mode === 'edit-ep') {
    butSuit(o, label);
    write(setAvecQui(doc(ucol('epargne'), o.id), Object.assign(plain(o), { op: F.op, label, amount, date, month, createdAt: o.createdAt || Date.now() }), F.op === 'solde' ? [] : liens(o.id, { op: F.op, type: 'epargne' }, qs)), 'Modifié');
    if (date !== o.date && F.op !== 'solde' && epOn()) askPassed({ id: o.id, op: F.op, label, amount, date, createdAt: o.createdAt || 0, moved: true });
  } else if (mode === 'edit-heb') {
    saveHebdo(o, { type, label, amount, urssaf, start: date }, cm, qs);
  } else {
    saveFixe(o, COL[mode], f, { type, label, amount, urssaf, start: startSel }, cm, jour, qs);
  }
});
// Patch 6 : premier fixe hebdo → `dataVersion` 2 dans les réglages, dans la même écriture (les appareils pas à jour
// passent en lecture seule au lieu d'oublier ces fixes ; accord du propriétaire du 29/10/2026).
function addHebdo(data, msg, qs) {
  const b = writeBatch(db), ref = doc(ucol('hebdo')), q = liens(ref.id, data, qs);
  b.set(ref, data);
  lie(b, q);
  if (S.dataVersion < 2) b.set(uref('meta', 'settings'), { dataVersion: 2 }, { merge: true });
  write(b.commit(), msg);
}
// Modifier un fixe hebdo : comme les autres fixes, un nouveau montant en cours de route garde le passé (l'ancien
// s'arrête au mois d'avant, un nouveau prend le relais au premier passage du mois) ; changer le jour de départ le réécrit.
function saveHebdo(o, vals, cm, qs) {
  const ref = doc(ucol('hebdo'), o.id), st0 = o.start.slice(0, 7);
  const started = st0 < cm && (!o.end || o.end >= cm);
  const valueChanged = vals.amount !== Number(o.amount) || vals.type !== o.type || vals.urssaf !== !!o.urssaf;
  const nd = Object.assign({}, vals, { wday: wdayOf(vals.start) });
  if (vals.start === o.start && valueChanged && started) {
    const ns = firstWday(cm, o.wday) || cm + '-01';
    const b = writeBatch(db), nref = doc(ucol('hebdo')), q = liens(nref.id, vals, qs, o.id);
    b.set(ref, Object.assign(plain(o), { label: vals.label, end: addM(cm, -1) }));
    lie(b, q); // patch 13 : le nouveau fixe garde sa personne
    b.set(nref, Object.assign(plain(o), nd, { start: ns, end: o.end || null, createdAt: Date.now() }));
    write(b.commit(), 'Nouveau montant dès le ' + dShort(ns));
  } else write(setAvecQui(ref, Object.assign(plain(o), nd), liens(o.id, vals, qs)), 'Modifié');
}
// Solde du compte (patch 3) : fenêtre pour noter ce qu'on a sur son compte, avec l'historique (jamais effacé).
const SD = { neg: false, date: TODAY };
function openSolde() {
  if (blocked()) return;
  SD.neg = false; SD.date = TODAY;
  openPanel('Mon compte en banque', soldeFormHtml());
  setTimeout(() => { const a = $('#sd-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}
function soldeFormHtml() {
  const hist = S.soldes.filter(x => DATE_RE.test(x.date || '')).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  return '<p class="hint">Note ce que tu as sur ton compte courant : l\'appli prévoit ce qu\'il restera à la fin du mois, avec tes fixes, tes opérations et l\'URSSAF à son échéance.</p>' +
    '<div class="field"><span class="field-label">Montant sur ton compte</span>' +
    '<div class="sd-row"><div class="seg sd-sign" role="group" aria-label="Signe"><button type="button" data-act="sd-sign" data-n="0" aria-pressed="' + !SD.neg + '">+</button><button type="button" data-act="sd-sign" data-n="1" aria-pressed="' + SD.neg + '">−</button></div>' +
    '<div class="amount-wrap small"><input id="sd-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Montant sur ton compte, en euros"><span>€</span></div></div>' +
    '<p class="hint">« − » si ton compte est à découvert.</p></div>' +
    '<div class="field"><span class="field-label">Le</span><button type="button" class="input pick" data-act="sd-date" aria-haspopup="dialog" aria-expanded="false"><span id="sd-date-txt">' + esc((SD.date === TODAY ? 'Aujourd\'hui, ' : '') + dShort(SD.date) + ' ' + SD.date.slice(0, 4)) + '</span>' + ico('mois') + '</button></div>' +
    '<p class="error" id="sd-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="sd-save">Enregistrer</button></div>' +
    (hist.length ? '<h3>Soldes déjà notés</h3><div>' + hist.slice(0, 24).map(x => '<div class="row static"><span class="row-main"><span class="row-label">' + esc(dShort(x.date) + ' ' + x.date.slice(0, 4)) + '</span></span><span class="row-amt' + (Number(x.montant) < 0 ? ' neg' : '') + '">' + esc(eur(Number(x.montant) || 0)) + '</span></div>').join('') + '</div>' : '');
}
function saveSolde() {
  if (blocked()) return;
  const a = parseAmount($('#sd-amount').value);
  if (!(a >= 0)) { $('#sd-error').textContent = 'Indique le montant, par exemple 1 250,40.'; return; }
  const montant = SD.neg ? -a : a, date = SD.date;
  const pend = pendingOps(date);
  write(addDoc(ucol('soldes'), { montant, date, createdAt: Date.now() }), 'Solde enregistré');
  // Patch 4 : une URSSAF « pas encore payée » l'a peut-être été depuis (le nouveau solde la contiendrait) :
  // la question « URSSAF payée ? » revient tout de suite au lieu d'attendre le lendemain.
  if (lsGet('pf-urs-plus-tard')) lsSet('pf-urs-plus-tard', '');
  closePanel();
  // Les opérations « pas encore passées » d'avant ce nouveau solde : reposer la question.
  if (pend.length) setTimeout(() => askPending(pend, date), 420);
}
// Opérations marquées « pas encore passées » datées jusqu'à d.
function pendingOps(d) {
  const out = [];
  for (const p of S.pointages) {
    if (p.passee !== false) continue;
    let e = S.entries.find(x => x.id === p.id) || S.epargne.find(x => x.id === p.id);
    if (!e) { const v = S.dettesVers.find(x => x.id === p.id && versementOk(x)), t = v && S.dettes.find(x => x.id === v.dette); if (t) e = { id: v.id, type: 'depense', label: t.label, amount: v.montant, date: v.date }; }
    if (e && e.op !== 'solde' && DATE_RE.test(e.date || '') && e.date <= d) out.push(e); // un « J'ai actuellement » ne passe pas sur le compte
  }
  return out;
}
const opTxt = e => elib(e.label) + ' · ' + esc(dShort(e.date)) + ' · ' + (e.op ? (e.op === 'solde' ? '' : e.op === 'retrait' ? '+' : MINUS) : e.type === 'revenu' ? '+' : MINUS) + esc(eur(e.amount));
// La question remplace le message « Enregistré » (il passerait sur ses boutons) ; patch 6 : il part en fondu.
const hideToast = () => { const t = $('#toast'); if (!toastUndoFn && !t.hidden) { clearTimeout(toastT); hideToastSoft(); } };
function askPending(list, d) {
  hideToast();
  openPanel('Déjà passées sur ton compte ?', '<p class="hint">Ces opérations n\'étaient pas encore passées sur ton compte. Le sont-elles au ' + esc(dShort(d)) + '\u00a0?</p>' +
    '<div class="pt-list">' + list.map(e => '<div class="pt-row" data-id="' + esc(e.id) + '"><span>' + opTxt(e) + '</span><span class="btn-row"><button type="button" class="btn ghost sm" data-act="pt" data-v="1" data-id="' + esc(e.id) + '">Oui</button><button type="button" class="btn ghost sm" data-act="pt" data-v="0" data-id="' + esc(e.id) + '">Pas encore</button></span></div>').join('') + '</div>');
}
// Question après l'ajout (ou le déplacement) d'une opération datée avant ou le jour du dernier solde.
function askPassed(op) {
  const L = lastSolde();
  // Appelée juste après l'ajout ou le déplacement : tout solde déjà noté est antérieur à ce geste.
  if (!L || !op || !op.id || !DATE_RE.test(op.date || '') || op.date > L.date) return;
  setTimeout(() => (hideToast(), openPanel('Déjà passée sur ton compte ?',
    '<p>' + opTxt(op) + '</p><p class="hint">Tu as noté ton solde le ' + esc(dShort(L.date)) + '. Cette opération était-elle déjà passée sur ton compte à ce moment-là ?</p>' +
    '<div class="btn-row"><button type="button" class="btn primary" data-act="pt" data-v="1" data-id="' + esc(op.id) + '" data-close="1">Oui, déjà passée</button><button type="button" class="btn ghost" data-act="pt" data-v="0" data-id="' + esc(op.id) + '" data-close="1">Non, pas encore</button></div>' +
    '<p class="hint">« Pas encore » : elle sera retirée de ce qui est prévu sur ton compte.</p>')), 420);
}
function setPointage(id, passee) {
  if (blocked()) return;
  write(setDoc(doc(ucol('pointages'), id), { passee, createdAt: Date.now() }, { merge: true }));
}
// Nouveau fixe (identifiant connu d'avance pour ranger son jour à part, collection `jours`, patch 3).
// pre : écritures liées envoyées avec (solde de départ d'un nouveau compte d'épargne).
function addFixe(col, data, jour, msg, pre, qs) {
  const ref = doc(ucol(col)), linked = pre || [], q = liens(ref.id, data, qs);
  if (jour || q.length || linked.length) {
    const b = writeBatch(db);
    linked.forEach(([r, d]) => b.set(r, d));
    b.set(ref, data);
    if (jour) b.set(doc(ucol('jours'), ref.id), { jour, createdAt: Date.now() });
    lie(b, q);
    write(b.commit(), msg);
  } else write(setDoc(ref, data), msg);
}
// Fixes (chaque mois → `recurring` ; trimestre, année et épargne automatique → `periodiques`).
// Un changement de montant ou de fréquence en cours de route (mois de départ inchangé) garde le passé :
// l'ancien s'arrête au mois d'avant et un nouveau prend le relais (même principe qu'avant le patch 2).
// Changer le mois de départ réécrit le fixe avec ce nouveau départ (comme avant le patch 2). Les deux écritures partent
// ensemble (writeBatch) : jamais l'une sans l'autre. Aucun fixe n'est supprimé par une modification.
function saveFixe(o, src, f, vals, cm, jour, qs) {
  // Patch 3 : le jour du fixe (jours/{id}) suit le fixe ; un nouveau document créé en cours de route le reprend.
  const j = jour || jourOf(o.id);
  // Fusion : un champ ajouté plus tard à `jours` par une version plus récente n'est jamais effacé.
  // Patch 13 : la personne aussi.
  const setJour = (b, id) => { lie(b, liens(id, vals, qs, o.id)); if (j && (id !== o.id || j !== jourOf(o.id))) b.set(doc(ucol('jours'), id), id === o.id && jourOf(o.id) ? { jour: j } : { jour: j, createdAt: Date.now() }, { merge: true }); };
  const dst = vals.type === 'epargne' || f !== 'mois' ? 'periodiques' : 'recurring';
  const moved = dst !== src;
  const past = o.start < cm;
  const started = past && (!o.end || o.end >= cm);
  const startChanged = vals.start !== o.start;
  const valueChanged = vals.amount !== o.amount || vals.type !== o.type || vals.urssaf !== !!o.urssaf || (src === 'periodiques' && f !== o.freq);
  const withFreq = (d, ff) => { if (dst === 'periodiques') d.freq = ff; else delete d.freq; return d; };
  const oldRef = doc(ucol(src), o.id);
  if (!moved) {
    if (vals.type === 'epargne') butSuit(o, vals.label);
    // Versement d'épargne dont seul le jour change (0.2.1) : les versements passés gardent leur jour, sinon ils passeraient
    // de l'autre côté d'un solde déjà noté (comptés deux fois ou perdus). Le nouveau jour part du prochain versement.
    if (!startChanged && !valueChanged && vals.type === 'epargne' && (j || 1) !== (jourOf(o.id) || 1)) {
      const de = cm > CUR ? cm : fixeDate(o, CUR) <= TODAY ? addM(CUR, 1) : CUR, ns = firstDue(o.start, f, de);
      if (ns > o.start && (!o.end || o.end >= ns)) {
        const b = writeBatch(db), nref = doc(ucol(dst));
        b.set(oldRef, Object.assign(plain(o), { label: vals.label, end: addM(ns, -1) }));
        b.set(nref, withFreq(Object.assign(plain(o), vals, { start: ns, end: o.end || null, createdAt: Date.now() }), f));
        setJour(b, nref.id);
        write(b.commit(), 'Nouveau jour ' + aPartir(ns));
        return;
      }
    }
    if (!startChanged && valueChanged && started) {
      const ns = dst === 'recurring' ? cm : firstDue(o.start, f, cm);
      const b = writeBatch(db), nref = doc(ucol(dst));
      b.set(oldRef, Object.assign(plain(o), { label: vals.label, end: addM(cm, -1) }));
      b.set(nref, withFreq(Object.assign(plain(o), vals, { start: ns, end: o.end || null, createdAt: Date.now() }), f));
      setJour(b, nref.id);
      write(b.commit(), 'Nouveau montant ' + aPartir(ns));
    } else {
      const b = writeBatch(db);
      b.set(oldRef, withFreq(Object.assign(plain(o), vals), f));
      setJour(b, o.id);
      write(b.commit(), 'Modifié');
    }
    return;
  }
  // Changement de collection (chaque mois ↔ trimestre / année) : le passé reste compté tel qu'il était.
  // L'ancien document est gardé et arrêté juste avant le nouveau (s'il n'avait pas commencé, il s'arrête
  // avant son début : il ne compte plus nulle part, mais rien n'est effacé).
  const ns = started ? firstDue(vals.start, f, cm) : vals.start;
  const nd = withFreq(Object.assign(plain(o), vals, { start: ns, end: o.end && o.end >= ns ? o.end : null, createdAt: Date.now() }), f);
  const b = writeBatch(db), nref = doc(ucol(dst));
  b.set(nref, nd);
  b.set(oldRef, Object.assign(plain(o), { end: past ? addM(cm, -1) : addM(o.start, -1) }));
  setJour(b, nref.id);
  write(b.commit(), 'Modifié : ' + FREQ_LABEL[f] + ' ' + aPartir(ns));
}
$('#f-delete').addEventListener('click', () => {
  if (blocked()) { closeSheet(); return; }
  const b = $('#f-delete');
  if (!F.armed) { F.armed = true; b.classList.add('armed'); b.textContent = isFixe() || F.mode === 'edit-dette' ? 'Confirmer : retirer de tous les mois' : 'Confirmer la suppression'; return; }
  const o = F.orig, mode = F.mode, col = COL[mode]; sansRetour(bg); closeSheet();
  if (mode === 'edit-dette') { // patch 10 : la dette et ses remboursements en plus, ensemble ; « Annuler » remet tout
    const vs = S.dettesVers.filter(v => v.dette === o.id), all = [['dettes', o]].concat(vs.map(v => ['dettes-versements', v])), jobs = fn => { const b = writeBatch(db); all.slice(0, 500).forEach(([c, x]) => fn(b, doc(ucol(c), x.id), x)); return b.commit(); };
    write(jobs((b, r) => b.delete(r)));
    toastUndo('Dette supprimée', () => { if (!blocked()) write(jobs((b, r, x) => b.set(r, plain(x))), 'Remis comme avant'); });
    return;
  }
  // Patch 17 : « qui l'a payé » part et revient avec l'opération (resté seul, il ferait relire tous les mois depuis cette date).
  const av = trouve(S.avances, o.id), tous = [[doc(ucol(col), o.id), plain(o)]].concat(av ? [[doc(ucol('avances'), av.id), plain(av)]] : []), ensemble = fn => { const b = writeBatch(db); tous.forEach(x => fn(b, x)); return b.commit(); };
  write(av ? ensemble((b, x) => b.delete(x[0])) : deleteDoc(tous[0][0]));
  // « Annuler » pendant 5 s : le document revient à l'identique (même identifiant, tous ses champs, même inconnus).
  toastUndo(mode === 'edit-rec' || mode === 'edit-per' ? 'Fixe supprimé' : 'Supprimé', () => {
    if (blocked()) return;
    write(av ? ensemble((b, x) => b.set(x[0], x[1])) : setDoc(...tous[0]), 'Remis comme avant');
  });
});
// Mois où un fixe arrêté recommence : ce mois-ci (ou celui qu'on regarde, s'il est plus tard).
const reprise = () => (F.ctx > CUR ? F.ctx : CUR);
// Patch 17 : les mois d'arrêt ne recomptent pas (avant, « Reprendre » retirait seulement la fin, et tous ces mois revenaient d'un coup). Le fixe
// arrêté reste tel qu'il est ; un nouveau, identique, prend le relais, avec son jour, sa personne et tout ce qui le suit. Arrêté ce mois-ci ou le
// mois dernier : rien n'a manqué, il continue simplement.
function reprendre(o, col) {
  const m = reprise(), heb = col === 'hebdo', ref = doc(ucol(col), o.id);
  if (o.end >= addM(m, -1)) { write(setDoc(ref, Object.assign(plain(o), { end: null })), 'Repris'); return; }
  const ns = heb ? firstWday(m, o.wday) || m + '-01' : col === 'periodiques' ? firstDue(o.start, o.freq, m) : m;
  const b = writeBatch(db), nref = doc(ucol(col)), j = jourOf(o.id);
  b.set(nref, Object.assign(plain(o), { start: ns, end: null, createdAt: Date.now() }));
  if (j) b.set(doc(ucol('jours'), nref.id), { jour: j, createdAt: Date.now() });
  lie(b, liens(nref.id, o, { qui: null, pp: null, once: false, mois: m }, o.id));
  write(b.commit(), 'Repris ' + (heb ? 'dès le ' + dShort(ns) : aPartir(ns)));
}
$('#f-stop').addEventListener('click', () => {
  if (blocked()) { closeSheet(); return; }
  const o = F.orig, cm = F.ctx, col = COL[F.mode]; closeSheet();
  const st0 = String(o.start || '').slice(0, 7); // fixe hebdo : départ = une date
  if (o.end) reprendre(o, col);
  else { const end = cm < st0 ? st0 : cm; write(setDoc(doc(ucol(col), o.id), Object.assign(plain(o), { end })), 'Arrêté après ' + mLabel(end)); }
});

/* ---------- suggestions de libellés (dans la fenêtre, sous le champ) ---------- */
const fold = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lab = $('#f-label'), sug = $('#f-suggest');
const SG = { items: [], active: -1 };
// Libellés déjà utilisés pour ce type (ou comptes d'épargne), du plus fréquent au plus récent.
function labelPool(type) {
  const m = new Map();
  const add = it => {
    const k = fold(it.label); if (!k) return;
    const c = m.get(k) || { l: it.label, n: 0, t: 0 };
    c.n++; c.t = Math.max(c.t, Number(it.createdAt) || 0); m.set(k, c);
  };
  if (type === 'epargne') { S.epargne.forEach(add); S.periodiques.filter(p => p.type === 'epargne').forEach(add); }
  else { [S.entries, S.recurring, S.periodiques, S.hebdo].forEach(arr => arr.filter(it => it.type === type).forEach(add)); }
  return Array.from(m.values()).sort((a, b) => b.n - a.n || b.t - a.t);
}
function suggest() {
  if (F.type === 'dette') { closeSuggest(); return; }
  if (F.type === 'epargne') { closeSuggest(); accountsUi(); return; } // les comptes sont en pilules (patch 3)
  const q = fold(lab.value), pool = labelPool(F.type);
  let list;
  if (!q) list = pool.slice(0, 5);
  else {
    const starts = [], has = [];
    for (const c of pool) { const k = fold(c.l); if (k === q) continue; if (k.startsWith(q)) starts.push(c); else if (k.includes(q)) has.push(c); }
    list = starts.concat(has).slice(0, 6);
  }
  // Patch 17 : « courses 45 », écrit ou dicté avec le micro du clavier : proposé en premier tant que le montant est vide.
  const ph = phraseDe(pool); if (ph) list = [ph].concat(list.slice(0, 3));
  SG.items = list.map(c => (c.a ? c : c.l)); SG.active = -1;
  if (!list.length) { closeSuggest(); return; }
  sug.innerHTML = list.map((c, i) => '<li role="option" id="sg-' + i + '" data-i="' + i + '" aria-selected="false">' + (c.a ? '<span><b>' + esc(c.l) + '</b><small>Touche pour remplir le montant</small></span><span class="r">' + clair(() => eur(c.a)) + '</span>' : esc(c.l)) + '</li>').join('');
  sug.hidden = false;
  lab.setAttribute('aria-expanded', 'true'); lab.removeAttribute('aria-activedescendant');
  keepFocusVisible();
}
function closeSuggest() {
  sug.hidden = true; sug.innerHTML = ''; SG.items = []; SG.active = -1;
  lab.setAttribute('aria-expanded', 'false'); lab.removeAttribute('aria-activedescendant');
}
function moveSuggest(d) {
  const n = SG.items.length; if (!n) return;
  const m = n + 1; // positions : -1 (le texte tapé), puis 0 … n-1
  SG.active = (((SG.active + 1 + d) % m) + m) % m - 1;
  $$('li', sug).forEach((li, i) => { li.classList.toggle('on', i === SG.active); li.setAttribute('aria-selected', String(i === SG.active)); });
  if (SG.active >= 0) { lab.setAttribute('aria-activedescendant', 'sg-' + SG.active); $('#sg-' + SG.active).scrollIntoView({ block: 'nearest' }); }
  else lab.removeAttribute('aria-activedescendant');
}
function pickSuggest(i) {
  const v = SG.items[i]; if (v == null) return;
  if (v.a) rempli(v); else lab.value = v;
  closeSuggest(); if (!F.cat) catUi(); guessUrssaf(); syncSheet(true); // comme si on l'avait tapé : catégorie, « Qui ? » et URSSAF suivent
}
// Libellé avec un montant dedans : { l, a }, avec l'orthographe déjà utilisée pour ce libellé. null : rien à proposer.
function phraseDe(pool) {
  if ($('#f-amount').value.trim() || F.type === 'epargne' || F.type === 'dette') return null;
  const p = phrase(lab.value); if (!p) return null;
  const k = fold(p.l), c = (pool || labelPool(F.type)).find(x => fold(x.l) === k); return { l: c ? c.l : cap(p.l), a: p.a };
}
function rempli(p) { lab.value = p.l; $('#f-amount').value = amountStr(p.a); updatePreview(); }
lab.addEventListener('focus', suggest);
lab.addEventListener('input', () => { suggest(); guessUrssaf(); });
lab.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== lab) closeSuggest(); }, 150));
lab.addEventListener('keydown', e => {
  if (sug.hidden) { if (e.key === 'ArrowDown') { e.preventDefault(); suggest(); } return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); moveSuggest(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveSuggest(-1); }
  else if (e.key === 'Enter' && SG.active >= 0) { e.preventDefault(); pickSuggest(SG.active); }
  else if (e.key === 'Escape') { e.stopPropagation(); closeSuggest(); }
});
// Garder le clavier ouvert quand on touche une suggestion ; le choix se fait au « clic »
// (un glissement pour faire défiler la fenêtre ne choisit rien).
sug.addEventListener('pointerdown', e => e.preventDefault());
sug.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) pickSuggest(+li.dataset.i); });

/* ---------- clavier : la fenêtre d'ajout reste au-dessus ---------- */
// Android 15 et plus (affichage bord à bord) : le clavier recouvre l'appli sans la redimensionner ;
// sa hauteur vient du module natif Keyboard. Navigateurs (iPhone, Chrome) : visualViewport.
// On garde le plus grand des deux recouvrements, jamais leur somme : c'est le même clavier.
const KB = { native: 0, base: window.innerHeight, cover: -1, open: null, top: -1 };
const isEditable = el => !!el && ((el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|color|file)$/.test(el.type)) || el.tagName === 'TEXTAREA' || el.isContentEditable);
function kbUpdate() {
  const vv = window.visualViewport;
  let top = 0, cover = 0;
  // Seulement avec un champ actif (pas de clavier sans champ), et pas pendant un zoom au doigt.
  if (vv && vv.scale < 1.01 && isEditable(document.activeElement)) {
    top = Math.max(0, vv.offsetTop);
    cover = Math.max(0, window.innerHeight - vv.offsetTop - vv.height);
  }
  // Hauteur annoncée par Android, moins ce que la fenêtre a déjà perdu (anciens Android qui la redimensionnent).
  const nat = Math.max(0, KB.native - Math.max(0, KB.base - window.innerHeight));
  cover = Math.round(Math.max(cover, nat));
  if (cover < 2) cover = 0;
  const root = document.documentElement, topPx = Math.round(top);
  if (cover !== KB.cover) root.style.setProperty('--kb', cover + 'px');
  if (topPx !== KB.top) root.style.setProperty('--kb-top', topPx + 'px');
  const open = cover > 0 || (KB.base - window.innerHeight > 120 && isEditable(document.activeElement));
  if (open !== KB.open) root.classList.toggle('kb-open', open);
  const changed = cover !== KB.cover || open !== KB.open;
  KB.cover = cover; KB.open = open; KB.top = topPx;
  if (open && changed) keepFocusVisible();
}
// Fait apparaître le champ actif (et ses suggestions) au-dessus du clavier.
function keepFocusVisible() {
  requestAnimationFrame(() => {
    const a = document.activeElement;
    if (!isEditable(a)) return;
    a.scrollIntoView({ block: 'nearest' });
    if (a === lab && !sug.hidden) sug.scrollIntoView({ block: 'nearest' });
  });
}
window.addEventListener('resize', () => {
  wideMemo = null;
  if (!KB.native && !isEditable(document.activeElement)) KB.base = window.innerHeight;
  kbUpdate();
  positionIndicator(false);
  if (S.bubble != null) hideBubble(true); // patch 7 (point 15) : même fondu qu'une fermeture voulue
  if (S.view === 'reglages' && S.ready) { const w = setWide(); if (w !== lastSetWide) { lastSetWide = w; render(); } } // patch 5
});
let lastSetWide = null;
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', kbUpdate);
  window.visualViewport.addEventListener('scroll', kbUpdate);
}
document.addEventListener('focusin', e => {
  if (!isEditable(e.target)) return;
  setTimeout(() => { kbUpdate(); if (document.documentElement.classList.contains('kb-open')) keepFocusVisible(); }, 60);
});
if (isNative) {
  const setKb = h => { KB.native = Math.max(0, Number(h) || 0); kbUpdate(); };
  try {
    Keyboard.addListener('keyboardWillShow', i => setKb(i && i.keyboardHeight)).catch(() => {});
    Keyboard.addListener('keyboardDidShow', i => setKb(i && i.keyboardHeight)).catch(() => {});
    Keyboard.addListener('keyboardWillHide', () => setKb(0)).catch(() => {});
    Keyboard.addListener('keyboardDidHide', () => setKb(0)).catch(() => {});
  } catch (e) { /* module clavier absent : on garde le calcul par visualViewport */ }
}
// Tests uniquement (tests/vite.config.js) : simule le clavier d'Android 15, qui recouvre sans redimensionner.
/* global __PFLOW_TEST__ */
if (typeof __PFLOW_TEST__ !== 'undefined') window.__REPOS__ = () => !enPassage() && !$$('.backdrop').some(b => !b.hidden && performance.now() < b._pret) && !$('.mv-g,.mv-passe') && !blocsCaches(); // l'écran demandé est là, plus rien de l'ancien
if (typeof __PFLOW_TEST__ !== 'undefined') window.__pfSetKeyboard = h => { KB.native = h; kbUpdate(); };

/* ---------- navigation ---------- */
let indX = null, indN = 0, indDx = 0; // indDx : la barre vient de changer de largeur (Réglages)
// Surlignage de l'onglet actif : il glisse et s'étire légèrement pendant le mouvement (effet « liquide »).
// `cible` : onglet touché, avant même que l'écran change (la réponse au doigt n'attend rien).
function positionIndicator(animate, cible) {
  if (!cible) positionNavIndicator(animate); // tablette et PC (patch 4)
  const bar = $('.tabbar'), ind = $('.tab-ind');
  if (!bar || !ind || !bar.offsetWidth) return;
  const b = cible || $('[aria-current="page"]', bar) || $('[data-view="' + S.view + '"]', bar); if (!b) return; // l'onglet que montre la barre : il change dès l'appui, avant l'écran
  const { x, w } = placeOnglet(b), vol = animate && indX != null && ind.getAnimations().some(a => a.playState === 'running') ? ind.getBoundingClientRect() : null, ici = vol ? (vol.left + vol.right) / 2 - bar.getBoundingClientRect().left - bar.clientLeft - w / 2 + indDx : indX; indDx = 0;
  ind.style.width = w + 'px';
  if (barrePlace(x, w, animate)) { indX = x; return; }
  ind.style.left = x + 'px'; ind.style.transform = ''; // la place dans `left`, le chemin dans l'animation : la place se corrige en route (barreRO)
  if (animate && indX != null && Math.abs(indX - x) > 0.05) {
    const x0 = ici, n = ++indN, g = goutte([x0, x0 + w], [x, x + w], bar.clientWidth);
    ind.style.transformOrigin = (x > x0 ? '100%' : '0%') + ' 50%';
    const a = springAnim(ind, SPR.glisse, (p, v) => { const [d, l, q] = g(p, v); return 'translateX(' + d.toFixed(2) + 'px) scale(' + l.toFixed(4) + ',' + q.toFixed(4) + ')'; });
    if (a) a.finished.then(() => { if (indN === n) ind.style.transformOrigin = ''; }, () => {});
  }
  indX = x;
}
// Photo du propriétaire (26/12/2026) : bulle décalée après Réglages. Sur PC, la barre de défilement apparaît ou disparaît selon l'écran, donc la
// barre du bas change de largeur juste après le calcul. Dès qu'elle change, la place est reprise, même en plein mouvement.
if (window.ResizeObserver) new ResizeObserver(() => { if (S.ready) positionIndicator(false); }).observe($('.tabbar'));
// Patch 4 : tablette et PC, menu de gauche en pilule verticale avec le même surlignage « liquide » qui glisse.
let navY = null;
function positionNavIndicator(animate) {
  const nav = $('.side .nav'), ind = $('.nav-ind');
  if (!nav || !ind || !nav.offsetWidth) return;
  const b = $('.side .nav [data-view="' + S.view + '"]'); if (!b) return;
  const y = b.offsetTop, h = b.offsetHeight;
  ind.style.height = h + 'px';
  ind.style.transform = 'translateY(' + y + 'px)';
  if (animate && navY != null && navY !== y) {
    const y0 = navY, g = goutte([y0, y0 + h], [y, y + h], nav.clientHeight);
    ind.style.transformOrigin = '50% ' + (y > y0 ? '100%' : '0%');
    const a = springAnim(ind, SPR.glisse, (p, v) => { const [d, l, q] = g(p, v); return 'translateY(' + (y + d).toFixed(2) + 'px) scale(' + q.toFixed(4) + ',' + l.toFixed(4) + ')'; });
    if (a) a.finished.then(() => { if (navY === y) ind.style.transformOrigin = ''; }, () => {});
  }
  navY = y;
}
// Patch 4 : entrer dans Réglages (ou en sortir) resserre (ou élargit) la pilule du bas, avec un léger effet
// « liquide » : FLIP en transform seulement (le fond en scaleX, les onglets en translateX), positions lues
// une fois avant le mouvement. Renvoie le décalage du bord gauche de la barre (pour le surlignage).
function morphTabbar(apply) {
  const bar = $('.tabbar'), bg = $('.tab-bg');
  if (!bar || !bg || !bar.offsetWidth || !motionOK()) { apply(); return 0; }
  const tabs = $$('.tabbar button[data-view]');
  const r0 = bg.getBoundingClientRect(), t0 = tabs.map(t => t.getBoundingClientRect().left);
  apply();
  const r1 = bg.getBoundingClientRect();
  if (Math.abs(r1.width - r0.width) < 1) return 0;
  const sx = r0.width / r1.width;
  springAnim(bg, SPR.glisse, p => 'scaleX(' + (1 + (sx - 1) * p).toFixed(4) + ')'); // patch 11 : même ressort que les surlignages
  if (mvOn('barre')) { barreDecale(r0.left - r1.left, tabs.map((t, i) => t0[i] - t.getBoundingClientRect().left)); return r0.left - r1.left; } // patch 14 : onglets et goutte partent ensemble
  tabs.forEach((t, i) => {
    const dx = t0[i] - t.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) springAnim(t, SPR.glisse, p => 'translateX(' + (dx * p).toFixed(2) + 'px)');
  });
  return r0.left - r1.left;
}
// La barre du bas passe à l'onglet v : largeur, repère, couleurs. Au toucher, elle le fait dès l'appui (mouvement.js), avant que l'écran soit prêt.
function versOnglet(v) {
  const bar = $('.tabbar'), b = $('[data-view="' + v + '"]', bar); if (!b || (bar.dataset.view === v && b.hasAttribute('aria-current'))) return;
  const dx = morphTabbar(() => { bar.dataset.view = v; });
  if (indX != null) { indX += dx; indDx = dx; } // le surlignage part de là où il était à l'écran
  positionIndicator(true, b); // avant le rendu : la position des onglets se lit sans recalcul de la page
  $$('[data-act="view"]', bar).forEach(x => { if (x === b) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
}
function setView(v) {
  const from = VIEWS.indexOf(S.view), to = VIEWS.indexOf(v);
  if (S.view === v && !(v === 'reglages' && S.sub)) { window.scrollTo({ top: 0, behavior: motionOK() ? 'smooth' : 'auto' }); return; }
  liveBgScroll(); // fond vivant : même pause que pendant un défilement, le temps de la transition
  const de = $('#v-' + S.view);
  S.view = v; S.sub = null; S.deferYear = v === 'annee';
  bgPan(v);
  closeInfo(true);
  try { history.replaceState(null, '', '#' + v); } catch (e) { /* ignoré */ }
  hideBubble();
  versOnglet(v); positionNavIndicator(true);
  const dv = to >= from ? 1 : -1;
  passage(de, dv, mv => {
    ensureYearSub(); render(); window.scrollTo(0, 0);
    if (mv) arrive($('#v-' + v), dv);
    barres2(v);
  }, false, de !== $('#v-' + v)); // d'une sous-page vers la liste des Réglages : c'est le même écran, réécrit
}
// Patch 4 : à l'ouverture de l'appli, les blocs arrivent en cascade et les barres poussent.
function viewIn(v) {
  const V = '#v-' + v + ' ';
  cascadeIn($$(v === 'reglages' ? V + '.set-list button' : V + '.hero, ' + V + '.card, ' + V + '.page-intro'));
  barres2(v);
}
function barres2(v) {
  if (v === 'annee') growBars($$('#chart .b-pos, #chart .b-neg'));
  if (v === 'mois') growBars($$('#legend .cb i'), 'x');
}
function setSub(name, dir) {
  passage(setWide() ? null : $('#v-reglages'), dir, mv => {
    S.sub = name;
    render(); window.scrollTo(0, 0);
    if (mv) arrive($('#v-reglages'), dir, 46);
    else if (setWide()) riseIn($('#sub-' + (name || 'compte'))); // patch 5 : la liste reste à gauche ; patch 6 : même apparition qu'une carte
  });
}
function setMonth(m, dir, vite) {
  if (dir) { liveBgScroll(); bgKick(dir); } // fond vivant en pause pendant le glissement ; patch 11 : petit élan du fond
  closeInfo(true);
  S.month = m; S.year = pYM(m).y; // tout de suite : deux touchers rapides avancent de deux mois
  const g = $('#v-mois .month-grid');
  passage(dir && S.view === 'mois' ? g : null, dir, mv => {
    g.style.opacity = g.style.transform = '';
    ensureYearSub(); render();
    if (!dir) return;
    auDepart(() => slideIn($('#ctx h1'), dir, 14));
    if (mv) arrive($('#v-mois'), dir, vite ? 120 : 56);
    growBars($$('#legend .cb i'), 'x');
  }, vite);
}
function setYear(y, dir) {
  S.year = y;
  passage(dir ? $('#v-annee') : null, dir, mv => {
    S.deferYear = !!dir; ensureYearSub(); render();
    if (!dir) return;
    if (mv) arrive($('#v-annee'), dir, 56);
    auDepart(() => slideIn($('#ctx h1'), dir, 14)); growBars($$('#chart .b-pos, #chart .b-neg'));
  });
}
// Glisser à gauche / à droite sur l'écran Mois pour changer de mois.
(function swipeMonths() {
  const host = $('#v-mois');
  let x0 = 0, y0 = 0, dx = 0, on = false, lock = null, pid = null, until = 0, t0 = 0;
  const grid = () => $('#v-mois .month-grid');
  host.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !S.ready || e.target.closest('input,select,textarea,label,#sim')) return;
    on = true; lock = null; dx = 0; t0 = e.timeStamp; x0 = e.clientX; y0 = e.clientY; pid = e.pointerId;
  });
  host.addEventListener('pointermove', e => {
    if (!on || e.pointerId !== pid) return;
    const ddx = e.clientX - x0, ddy = e.clientY - y0;
    if (lock === null) {
      if (Math.abs(ddx) > 12 && Math.abs(ddx) > Math.abs(ddy) * 1.4) { lock = 'x'; liveBgScroll(); } // le mois a déjà son calque (mouvement.css) : il suit le doigt sans être redessiné
      else if (Math.abs(ddy) > 12) { on = false; return; }
    }
    if (lock === 'x') { dx = ddx; if (motionOK()) { const st = grid().style; st.transform = 'translateX(' + dx + 'px)'; st.opacity = (1 - Math.min(0.55, Math.abs(dx) / innerWidth * 0.8)).toFixed(3); } }
  });
  const end = cancel => e => {
    if (!on || e.pointerId !== pid) return;
    on = false;
    if (lock !== 'x') return;
    until = Date.now() + 400; // le « clic » qui suit le glissement ne doit rien ouvrir
    const g = grid(), d = dx, s = d < 0 ? 1 : -1;
    if (!motionOK()) { if (!cancel && Math.abs(d) > 70) setMonth(addM(S.month, s), s); return; } // effets réduits : le mois n'a pas suivi le doigt
    if (!cancel && (Math.abs(d) > 90 || (Math.abs(d) > 24 && Math.abs(d) / (e.timeStamp - t0) > 0.45))) { g.dataset.mv = '1'; setMonth(addM(S.month, s), s, true); return; }
    g.style.transform = ''; g.style.opacity = '';
    springAnim(g, SPR.glisse, p => 'translateX(' + (d * p).toFixed(2) + 'px)');
  };
  host.addEventListener('pointerup', end(false));
  host.addEventListener('pointercancel', end(true));
  host.addEventListener('click', e => { if (Date.now() < until) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
const armedAllow = new Set();
document.addEventListener('click', e => {
  if (S.bubble != null && !e.target.closest('#bubble, #chart .bar-g')) hideBubble(true);
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act;
  if (a === 'logout') { logout(); return; }
  if (a === 'inv-oui') { invOui(t); return; } // patch 13 : aussi pendant le premier démarrage guidé
  if (a === 'inv-non') { invNon(t); return; }
  if (/^(texte|contact)-/.test(a)) { texteAct(a, t); return; } // patch 15 : aussi sur l'écran de connexion
  if (!S.ready) return;
  if (a === 'view') setView(t.dataset.view);
  else if (a === 'prev-month') setMonth(addM(S.month, -1), -1);
  else if (a === 'next-month') setMonth(addM(S.month, 1), 1);
  else if (a === 'masque') masquer(!MASQUE.on);
  else if (a === 'ab-tout') AB.detail();
  else if (a.startsWith('rap-')) RP.geste(a, t);
  else if (a === 'activite' || a.startsWith('caf-')) CAF.geste(a, t);
  else if (a === 'ev-detail') EV.detail();
  else if (a === 'ev-regle') EV.regler();
  else if (a === 'ev-retire') EV.retirer(t);
  else if (a === 'today') setMonth(CUR, S.month < CUR ? 1 : -1);
  else if (a === 'prev-year') setYear(S.year - 1, -1);
  else if (a === 'next-year') setYear(S.year + 1, 1);
  else if (a === 'year-pick') openYearPick(t);
  else if (a === 'hero-mode') {
    // Patch 5 : même choix en Mois et en Année. Le bouton change tout de suite (son fond part avec lui),
    // puis l'écran est redessiné juste après cette image : le rendu ne retarde plus la réaction du bouton.
    const v = t.dataset.v;
    lsSet('pf-vue-compte', v === 'reste' ? '0' : '1');
    $$('.hero-mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    ensuite(render);
  }
  else if (a === 'add') openSheet({ mode: 'new', rec: S.view === 'fixes' });
  else if (a === 'add-type') openSheet({ mode: 'new', type: t.dataset.type });
  else if (a === 'month-cal') { if (CAL.open && popOpen()) closePop(); else openMonthCal(t); }
  else if (a === 'add-at') openSheet({ mode: 'new', date: t.dataset.date });
  else if (a === 'solde-open') openSolde();
  else if (a === 'sd-sign') { SD.neg = t.dataset.n === '1'; $$('[data-act="sd-sign"]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); }
  else if (a === 'sd-date') openCalendar({ anchor: t, mode: 'date', label: 'Date du solde', max: TODAY, value: SD.date, onPick: v => { SD.date = v; $('#sd-date-txt').textContent = (v === TODAY ? 'Aujourd\'hui, ' : '') + dShort(v) + ' ' + v.slice(0, 4); } });
  else if (a === 'sd-save') { if (soldeAsk) lsSet('pf-solde-plus-tard', TODAY + '|fin'); saveSolde(); }
  else if (a === 'sd-later') closePanel(); // reposée demain (une seule fois), voir maybeSoldeAsk
  else if (a === 'rappel-open') {
    openDays({ anchor: t, value: rappelDays(), label: 'Jours du rappel', note: '29, 30, 31 : le dernier jour des mois plus courts.', onPick: v => {
      if (blocked() || JSON.stringify(v) === JSON.stringify(rappelDays())) return;
      write(setDoc(uref('meta', 'settings'), { rappelSolde: v }, { merge: true }), v.length ? 'Rappel : ' + rappelTxt(v).toLowerCase() : 'Rappel du solde désactivé');
    } });
  }
  else if (a === 'tuto-start') tutoStart();
  else if (a === 'tuto-news') tutoStart(newsFrom);
  else if (a === 'tuto-later') { closePanel(); toast('Didacticiel : Réglages → Mon compte'); }
  else if (a === 'tuto-hide') { lsSet('pf-tuto', 'vu'); TUTO.banner = false; renderTutoBanner(); }
  else if (a === 'bk-remind-later') { bkRemindSet(30); renderBkRemind(); }
  else if (a === 'bk-remind-go') { bkRemindSet(30); renderBkRemind(); if (S.view !== 'reglages') setView('reglages'); setSub('donnees', 1); }
  else if (a === 'imp-col') impColPick(t);
  else if (a === 'imp-sheet') openChoice({ anchor: t, label: 'Feuille', value: String(IMP.sheet), options: IMP.sheets.map((x, i) => ({ v: String(i), label: x.name || 'Feuille ' + (i + 1), hint: plural(x.rows.length, 'ligne') })), onPick: async v => { IMP.sheet = +v; impGuess(); try { await impLoadHave(); } catch (e) { toast(e.message || OFFLINE_MSG, true); } impRedraw(); } });
  else if (a === 'imp-sign') {
    IMP.positive = t.dataset.v === 'revenu' ? 'revenu' : 'depense'; impOps();
    $$('[data-act="imp-sign"]').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
    const r = $('#imp-trest'); if (r) r.innerHTML = impTableRest(); else impRedraw();
  }
  else if (a === 'imp-all') { const on = t.dataset.v === '1'; $$('#imp-rest .imp-line').forEach(r => { const l = IMP.plan.lines[+r.dataset.i]; if (l) l.on = on; r.classList.toggle('off', !on); const c = $('input[type="checkbox"]', r); if (c) c.checked = on; }); }
  else if (a === 'imp-urs') { const l = IMP.plan && IMP.plan.lines[+t.dataset.i]; if (l) { l.urs = !l.urs; t.setAttribute('aria-pressed', String(l.urs)); } }
  else if (a === 'imp-go') impGo();
  else if (a === 'imp-undo') {
    if (!t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = 'Confirmer : retirer tout ce qui a été importé'; return; }
    impUndo(false);
  }
  // Patch 4 : URSSAF payée, objectif de fin de mois, épargne possible.
  else if (a === 'up-open') openPay(t.dataset.m);
  else if (a === 'up-later') payLater(t.dataset.id);
  else if (a === 'up-date') {
    const ms = isQuarterly() ? quarterMonths(UP.m)[0] : UP.m;
    openCalendar({ anchor: t, mode: 'date', label: 'Date du paiement', min: ms + '-01', max: TODAY, value: UP.date, onPick: v => { UP.date = v; $('#up-date-txt').textContent = dayTxt(v); } });
  }
  else if (a === 'up-save') savePay();
  else if (a === 'up-del') delPay(t);
  else if (a === 'obj-open') openObjectif(t.dataset.m);
  else if (a === 'obj-scope') { OBJ.scope = t.dataset.v === 'mois' ? 'mois' : 'tous'; $$('[data-act="obj-scope"]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); $('#obj-scope-hint').textContent = objScopeHint(); }
  else if (a === 'obj-save') saveObjectif();
  else if (a === 'obj-del') delObjectif(t);
  else if (a === 'ep-suggest') openSheet({ mode: 'new', type: 'epargne', amount: Number(t.dataset.amount) });
  else if (a === 'pt') {
    setPointage(t.dataset.id, t.dataset.v === '1');
    if (t.dataset.close) closePanel();
    else { const row = t.closest('.pt-row'); if (row) { row.classList.add('done'); $$('button', row).forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', String(b === t)); }); } }
  }
  else if (a === 'edit-entry' || a === 'edit-rec' || a === 'edit-per' || a === 'edit-ep' || a === 'edit-heb') openSheet({ mode: a, id: t.dataset.id });
  // Patch 10 : dettes.
  else if (a === 'dette-open') openDette(t.dataset.id);
  else if (a === 'edit-dette') openSheet({ mode: a, id: t.dataset.id });
  else if (a === 'dv-open') openVers(t.dataset.id, t.dataset.v);
  else if (a === 'dv-date') openCalendar({ anchor: t, mode: 'date', label: 'Date du remboursement', value: DV.date, onPick: v => { DV.date = v; $('#dv-date-txt').textContent = dayTxt(v); } });
  else if (a === 'dv-save') saveVers();
  else if (a === 'dv-del') delVers(t);
  else if (a === 'dette-done') detteDone(t.dataset.id);
  else if (a === 'dette-close') detteClose(t.dataset.id, t.dataset.v === '1');
  else if (a === 'dette-reprend') { if (!blocked()) { closePanel(); write(setDoc(doc(ucol('dettes'), t.dataset.id), { soldee: null }, { merge: true }), 'Reprise'); } }
  else if (a === 'toggle-fixed') foldToggle({ sel: foldSel(a), open: !S.showFixed, apply: () => { S.showFixed = !S.showFixed; lsSet('pf-showFixed', S.showFixed ? '1' : '0'); renderMois(); } });
  else if (a === 'toggle-fixed-rev') foldToggle({ sel: foldSel(a), open: !S.showFixedRev, apply: () => { S.showFixedRev = !S.showFixedRev; lsSet('pf-showFixedRev', S.showFixedRev ? '1' : '0'); renderMois(); } });
  else if (a === 'info') toggleInfo(t.dataset.k); // patch 5 : petit ⓘ
  else if (a === 'info-close') closeInfo(false);
  else if (a === 'toggle-ended') foldToggle({ sel: foldSel(a), open: !S.showEnded, apply: () => { S.showEnded = !S.showEnded; renderFixes(); } });
  else if (a === 'group-toggle') { S.grouped = !S.grouped; lsSet('pf-groupe', S.grouped ? '1' : '0'); renderMois(); }
  else if (a === 'grp-open') { const k = t.dataset.k; foldToggle({ sel: foldSel(a, k), open: !S.openGroups.has(k), apply: () => { if (S.openGroups.has(k)) S.openGroups.delete(k); else S.openGroups.add(k); renderMois(); } }); }
  else if (a === 'urssaf-toggle') foldToggle({ sel: '#urssaf-line', open: !S.ucOpen, apply: () => { S.ucOpen = !S.ucOpen; renderMois(); } });
  else if (a === 'sim-toggle') foldToggle({ sel: '#sim-btn', open: !S.simOpen, apply: () => { S.simOpen = !S.simOpen; renderMois(); if (S.simOpen) $('#c-brut').focus(); } });
  else if (a === 'ep-offer') {
    if (blocked()) return;
    const yes = t.dataset.v === '1';
    write(setDoc(uref('meta', 'settings'), { epargne: yes }, { merge: true }), yes ? 'Épargne activée : ajoute-la avec le bouton Épargne' : 'C\'est noté. Tu pourras l\'activer dans Réglages → Mon compte.');
  } else if (a === 'compte-open') openCompte(t.dataset.k, S.view === 'mois' ? S.month : CUR);
  else if (a === 'bar') showBubble(+t.dataset.i);
  else if (a === 'top-open') openTop(t.dataset.k);
  else if (a === 'cat-open') openCat(t.dataset.k);
  else if (a === 'top-mode') {
    lsSet('pf-top-cat', t.dataset.v === 'cat' ? '1' : '0');
    $$('#y-top-mode button').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
    if (t.dataset.v !== 'cat') segPress('#y-top-type', 'barres');
    else if (GR.top === 'anneau') segPress('#y-top-type', 'anneau');
    redrawTop();
  }
  // Patch 12 : types de graphique, budgets, buts, notes, repères.
  else if (a === 'g-top') {
    const ring = t.dataset.v === 'anneau'; setGraph('top', t.dataset.v); segPress('#y-top-type', t.dataset.v);
    if (ring) { lsSet('pf-top-cat', '1'); segPress('#y-top-mode', 'cat'); }
    redrawTop();
  }
  else if (a === 'g-annee') { setGraph('annee', t.dataset.v); segPress('#y-chart-type', t.dataset.v); ensuite(() => { if (S.view !== 'annee') return; renderAnnee(); if (t.dataset.v !== 'courbe') growBars($$('#chart .b-pos, #chart .b-neg')); }); }
  else if (a === 'casc-mode') { setGraph('mois', t.dataset.v); segPress('#casc-mode', t.dataset.v); ensuite(() => { if (S.view !== 'mois') return; closeInfo(true); renderMois(); growBars($$('#legend .cb i'), 'x'); }); }
  else if (a === 'bg-open') openBudget(t.dataset.k || null);
  else if (a === 'bg-cat') budPickCat(t);
  else if (a === 'bg-scope') { BG.scope = t.dataset.v === 'mois' ? 'mois' : 'tous'; $$('[data-act="bg-scope"]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); $('#bg-scope-hint').textContent = budScopeHint(); }
  else if (a === 'bg-save') saveBudget();
  else if (a === 'bg-del') delBudget(t);
  else if (a === 'bt-open') openBut(t.dataset.k);
  else if (a === 'bt-date') openCalendar({ anchor: t, mode: 'month', label: 'But : pour quand ?', min: CUR + '-01', value: BT.date || addM(CUR, 6), onPick: v => { BT.date = v; butInfo(); } });
  else if (a === 'bt-nodate') { BT.date = null; butInfo(); }
  else if (a === 'bt-save') saveBut();
  else if (a === 'bt-del') delBut(t);
  else if (a === 'note-open') openNote(S.month);
  else if (a === 'nt-save') saveNote();
  else if (a === 'nt-del') delNote(t);
  else if (a === 'rep-hide') hideRepere();
  // Patch 13 : foyer.
  else if (a === 'pc-open') pcToggle(t);
  else if (a === 'mb-add') openMembre(null);
  else if (a === 'mb-open') openMembre(t.dataset.id);
  else if (a === 'mb-coul') { MB.couleur = t.dataset.v; $$('#mb-coul .dot').forEach(b => b.setAttribute('aria-pressed', String(b === t))); }
  else if (a === 'mb-pro') { MB.pro = t.dataset.v === '1'; $$('#mb-pro button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); const x = $('#mb-taux-field'); if (x.hidden === MB.pro) { x.hidden = !MB.pro; if (MB.pro) riseIn(x); } $('#mb-error').textContent = ''; }
  else if (a === 'mb-save') saveMembre();
  else if (a === 'mb-del') delMembre(t);
  else if (a === 'partage') setPartage(t.dataset.v);
  else if (a === 'sp-open') compteOpen(x => x.open()).catch(() => {}); // déjà dit par compteOpen
  else if (/^sp-(copie|go)$/.test(a)) { if (CP.api) CP.api[a.slice(3)](t); }
  else if (/^(id|ad|pb)-/.test(a)) { if (CM.api) CM.api.act(a, t); }
  else if (a === 'iv-open') openInviter();
  else if (a === 'iv-qui') { $$('#iv-qui button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); $('[data-act="iv-go"]').dataset.id = t.dataset.v; }
  else if (a === 'iv-go') inviter(t);
  else if (a === 'iv-del') retirerAcces(t);
  else if (a === 'inv-voir') { const x = PT.recus.find(i => i.id === t.dataset.id); if (x) openInvit(x); }
  else if (a === 'compte') ouvrirCompte(t.dataset.v || null, t.dataset.v ? 'Foyer partagé ouvert' : 'Ton compte est ouvert');
  else if (a === 'fy-quitter') quitterFoyer(t);
  else if (a === 'draft-open') { draftOpen(); }
  else if (a === 'draft-del') draftDrop();
  else if (a === 'goto-month') { hideBubble(); S.month = t.dataset.month; S.year = pYM(S.month).y; setView('mois'); }
  else if (a === 'sub') setSub(t.dataset.sub, 1);
  else if (a === 'sub-back') setSub(SUB_DE[S.sub] || null, -1);
  else if (a === 'sub-admin') { if (S.view !== 'reglages') setView('reglages'); setSub('admin', 1); }
  else if (a === 'theme') setAppearance('theme', t.dataset.t);
  else if (a === 'fond') { const f = t.dataset.t; if (FOND_KEYS.includes(f) && f !== APP.fond) { pressBounce($('.fond-p', t)); setAppearance('fond', f); } }
  else if (a === 'style') { const s = t.dataset.t; if (STYLE_KEYS.includes(s) && s !== APP.style) { pressBounce($('.fond-p', t)); setAppearance('style', s); } }
  else if (a === 'bulle') { const b = t.dataset.bu; if (BULLE_KEYS.includes(b) && b !== APP.bulle) setAppearance('bulle', b); }
  else if (a === 'teinte') { const f = t.dataset.te; if (TEINTE_KEYS.includes(f) && f !== APP.teinte) setAppearance('teinte', f); }
  else if (a === 'accent') {
    const ac = t.dataset.a;
    if (!isAccent(ac) || ac === S.settings.accent || blocked()) return;
    fondu(() => setAccent(ac)); // tout de suite, sans attendre l'enregistrement
    write(setDoc(uref('meta', 'settings'), { accent: ac }, { merge: true }), 'Couleur d\'accentuation : ' + (ACCENTS.find(([k]) => k === ac) || [])[1]);
  }
  else if (a === 'texte') setAppearance('texte', t.dataset.t);
  else if (a === 'news') showNews();
  else if (a === 'redo-setup') { if (!blocked()) openOnboarding(true); }
  else if (a === 'export') exportCsv();
  // mises à jour
  else if (a === 'upd-check') { if (!needNet()) checkUpdate(true); }
  else if (a === 'upd-auto-open') openUpdAuto(t);
  else if (a === 'vl-open') openVl(t);
  // Patch 8 : effacer des données.
  else if (a === 'er-mode') { if (t.dataset.v in { jour: 1, mois: 1, annee: 1 }) { ER.mode = t.dataset.v; renderEr(); } }
  else if (a === 'er-pick') erPick(t);
  else if (a === 'er-open') openErase(ER.mode, erVal(ER.mode));
  else if (a === 'er-reset') openErase('tout', '');
  else if (a === 'er-do') eraseGo(t);
  else if (a === 'er-menu') openErMenu(t);
  else if (a === 'upd-get') getUpdate();
  else if (a === 'upd-reload') location.reload();
  // sauvegardes (Drive : driveBackup / driveList / drivePick demandent le jeton dès le clic)
  else if (a === 'backup-export') { if (!needNet()) exportBackup(); }
  else if (a === 'drive-connect' || a === 'drive-now' || a === 'drive-due') { if (!needNet()) driveBackup(true, false); }
  else if (a === 'drive-list') { if (!needNet()) driveList(); }
  else if (a === 'drive-list-close') { BK.list = null; renderBackup(); }
  else if (a === 'drive-pick') { if (!needNet()) drivePick(t.dataset.id); }
  else if (a === 'drive-freq') {
    const f = t.dataset.f;
    if (BK_FREQ[f] && f !== bkCfg().frequence && !blocked()) write(setDoc(uref('meta', 'settings'), { sauvegarde: { frequence: f } }, { merge: true }));
  } else if (a === 'drive-stop') {
    if (!t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = 'Confirmer : arrêter les copies sur Drive'; return; }
    if (!blocked()) write(setDoc(uref('meta', 'settings'), { sauvegarde: { drive: false } }, { merge: true }), 'Copies sur Google Drive arrêtées (les anciennes restent sur ton Drive)');
    BK.due = false; BK.list = null;
  } else if (a === 'restore-go') { if (BK.plan) applyRestore(BK.plan); }
  else if (a === 'restore-cancel') { BK.plan = null; renderBackup(); }
  else if (a === 'color-open') {
    const k = t.dataset.k, prev = S.colorOpen, open = prev !== k;
    foldToggle({ sel: foldSel(a, k), open, out: open && prev ? foldSel(a, prev) : null,
      apply: () => { S.colorOpen = open ? k : null; renderColors(); } });
  }
  else if (a === 'color-set') setColor(t.dataset.k, t.dataset.c);
  else if (a === 'color-other') pickOtherColor(t);
  else if (a === 'color-reset') setColor(t.dataset.k, null);
  else if (a === 'colors-reset') {
    if (!Object.keys(S.settings.couleurs).length || blocked()) return;
    write(setDoc(uref('meta', 'settings'), { couleurs: Object.fromEntries(COLORS.map(([k]) => [k, null])) }, { merge: true }), 'Couleurs par défaut');
  }
  else if (a === 'period') { if (S.settings.periodicite !== t.dataset.p && !blocked()) write(setDoc(uref('meta', 'settings'), { periodicite: t.dataset.p }, { merge: true }), t.dataset.p === 'mensuelle' ? 'Déclaration mensuelle' : 'Déclaration trimestrielle'); }
  else if (a === 'profile') {
    const pro = t.dataset.pro === '1';
    if (pro === isPro() || blocked()) return;
    const patch = { pro };
    if (pro && !Object.keys(S.settings.taux).length) patch.taux = { [String(NOW.getFullYear())]: 21.2 };
    write(setDoc(uref('meta', 'settings'), patch, { merge: true }), pro ? 'Profil auto-entrepreneur : vérifie ton taux URSSAF' : 'Profil particulier');
  } else if (a === 'allow-del') {
    if (!S.isOwner) return;
    const em = t.dataset.email;
    if (!armedAllow.has(em)) { armedAllow.add(em); t.textContent = 'Confirmer'; t.classList.add('armed'); return; }
    armedAllow.delete(em);
    write(deleteDoc(doc(db, 'allowlist', em)), em + ' retiré');
  } else if (a === 'req-accept') {
    const em = t.dataset.email; if (!S.isAdmin || !em) return;
    armedReq.delete(em);
    write(Promise.all([setDoc(doc(db, 'allowlist', em), { addedAt: serverTimestamp() }), deleteDoc(doc(db, 'demandes', em))]), em + ' peut maintenant utiliser Pofly');
  } else if (a === 'req-refuse') {
    const em = t.dataset.email; if (!S.isAdmin || !em) return;
    if (!armedReq.has(em)) { armedReq.add(em); renderReqBanner(); renderReqList(); return; }
    armedReq.delete(em);
    write(deleteDoc(doc(db, 'demandes', em)), 'Demande de ' + em + ' refusée');
  }
});
// PC : flèches gauche / droite pour changer de mois (ou d'année).
document.addEventListener('keydown', e => {
  const ae = document.activeElement;
  if (!S.ready || $('#app').hidden || popOpen() || layerOpen(bg) || layerOpen(pbg) || isEditable(ae) || (ae && ae.tagName === 'SELECT') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const d = e.key === 'ArrowLeft' ? -1 : 1;
  if (S.view === 'mois') setMonth(addM(S.month, d), d);
  else if (S.view === 'annee') setYear(S.year + d, d);
});

let toastT = null, toastUndoFn = null, toastOut = null;
// Patch 4 : le message arrive comme une goutte (petit rebond) et repart en douceur ; un message qui en remplace
// un autre fait juste un petit rebond.
function toast(msg, isErr) {
  const t = $('#toast'); toastUndoFn = null; t.textContent = msg; t.classList.toggle('err', !!isErr); t.classList.remove('undo');
  if (toastOut) { toastOut.cancel(); toastOut = null; }
  if (t.hidden) { t.hidden = false; anim(t, [{ transform: 'translateX(-50%) translateY(14px) scale(.82)', opacity: 0 }, { transform: 'translateX(-50%) scale(1.03)', opacity: 1, offset: 0.6 }, { transform: 'translateX(-50%)', opacity: 1 }], { duration: 420, easing: EASE }); }
  else anim(t, [{ transform: 'translateX(-50%) scale(.95)' }, { transform: 'translateX(-50%)' }], { duration: 320, easing: SPRING });
  clearTimeout(toastT); toastT = setTimeout(hideToastSoft, isErr ? 5000 : 2200);
}
function hideToastSoft() {
  const t = $('#toast'); toastUndoFn = null;
  const a = anim(t, [{ transform: 'translateX(-50%)', opacity: 1 }, { transform: 'translateX(-50%) translateY(10px) scale(.94)', opacity: 0 }], { duration: 200, easing: EASE_IN, fill: 'forwards' });
  if (!a) { t.hidden = true; return; }
  toastOut = a;
  a.finished.then(() => { if (toastOut === a) { t.hidden = true; a.cancel(); toastOut = null; } }, () => {});
}
// Message avec un bouton « Annuler » (patch 3), visible 5 secondes.
function toastUndo(msg, fn) {
  toast(msg);
  const t = $('#toast');
  toastUndoFn = fn;
  t.classList.add('undo');
  t.innerHTML = '<span>' + esc(msg) + '</span><button type="button" class="toast-undo">Annuler</button>';
  clearTimeout(toastT); toastT = setTimeout(hideToastSoft, 5000);
}
$('#toast').addEventListener('click', e => {
  if (!e.target.closest('.toast-undo') || !toastUndoFn) return;
  const fn = toastUndoFn; toastUndoFn = null; clearTimeout(toastT);
  $('#toast').hidden = true; fn();
});

/* ---------- appli Android : retour et mises à jour ---------- */
if (isNative) {
  CapApp.addListener('backButton', () => {
    if (TUTO.on) { tutoEnd(); return; }
    if (popOpen()) { closePop(); return; }
    if (layerOpen(pbg)) { closePanel(); return; }
    if (layerOpen(bg)) { closeSheet(true); return; }
    if (!$('#s-onboard').hidden) {
      if (OB.step > 0) obGo(OB.step - 1);
      else if (OB.redo) { OB.redo = false; applyColors(); show('app'); render(); requestAnimationFrame(() => positionIndicator(false)); }
      else CapApp.exitApp();
      return;
    }
    if (S.ready && S.view === 'reglages' && S.sub) { setSub(SUB_DE[S.sub] || null, -1); return; }
    if (S.ready && S.view !== 'mois') { setView('mois'); return; }
    CapApp.exitApp();
  });
}
/* ---------- mises à jour ---------- */
// Android (patch 10) : l'appli prévient, le téléchargement se fait dans le navigateur (page telecharger.html, adresse fixe
// dans le module natif). Elle n'installe plus rien elle-même : Play Protect classait Pofly « appli dangereuse »,
// sans doute à cause de la permission REQUEST_INSTALL_PACKAGES. Navigateur : il suffit de recharger la page.
// Vérification automatique à l'ouverture, selon l'intervalle choisi (réglage propre à chaque appareil).
// Patch 4 : « une fois par mois » (30 jours) ; une valeur inconnue retombe sur « jour ».
const UPD_FREQ = { ouverture: 0, jour: 864e5, semaine: 7 * 864e5, mois: 30 * 864e5, jamais: Infinity };
const UPD_FREQ_LABEL = { ouverture: 'À chaque ouverture', jour: 'Une fois par jour', semaine: 'Une fois par semaine', mois: 'Une fois par mois', jamais: 'Jamais' };
const UPD = { state: 'idle', info: null, msg: '', manual: false }; // info : nouvelle version connue, sinon null
const updAuto = () => { const v = lsGet('pf-maj-auto'); return v in UPD_FREQ ? v : 'jour'; };
function maybeAutoUpdate() {
  const f = UPD_FREQ[updAuto()];
  if (f === Infinity || UPD.state === 'checking') return;
  if (Date.now() - (Number(lsGet('pf-maj-last')) || 0) < f) return;
  checkUpdate(false);
}
async function checkUpdate(manual) {
  if (!PAGES_URL) return;
  UPD.manual = manual; UPD.state = 'checking'; UPD.msg = ''; renderUpdate();
  try {
    const res = await fetch(PAGES_URL + 'version.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const v = await res.json();
    lsSet('pf-maj-last', String(Date.now()));
    if (Number(v.build) > Number(APP_BUILD)) {
      UPD.info = v; UPD.state = 'available';
    } else { UPD.info = null; UPD.state = 'none'; }
  } catch (e) {
    UPD.state = manual ? 'error' : UPD.info ? 'available' : 'idle';
    UPD.msg = 'Impossible de vérifier : vérifie ta connexion internet.';
  }
  renderUpdate();
}
async function getUpdate() {
  if (!isNative) return;
  try { await PFlowNative.openUpdatePage(); }
  catch (e) { UPD.state = 'error'; UPD.msg = 'Aucun navigateur trouvé sur ce téléphone.'; renderUpdate(); }
}
function renderUpdate() {
  const v = UPD.info ? verLabel(UPD.info.version) : '';
  // Bandeau en haut de l'appli (reste en place pendant une nouvelle vérification)
  const b = $('#update');
  const bh = UPD.info ? '<span>Pofly ' + esc(v) + ' est disponible.</span>' + (isNative ? '<button class="link" data-act="upd-get">Télécharger</button>' : '<button class="link" data-act="upd-reload">Recharger</button>') : '';
  b.innerHTML = bh; b.hidden = !bh;
  const badge = $('#sh-apropos-badge'); if (badge) badge.hidden = !UPD.info;
  // Réglages → À propos → Mises à jour
  const st = $('#upd-status');
  if (!st) return;
  let t = '', act = '';
  if (UPD.state === 'checking') t = 'Recherche d\'une mise à jour…';
  else if (UPD.state === 'none') t = UPD.manual ? 'Tu as la dernière version.' : '';
  else if (UPD.state === 'available') t = 'Pofly ' + v + ' est disponible.' + (isNative ? ' Il se télécharge dans ton navigateur.' : '');
  else if (UPD.state === 'error') t = UPD.msg;
  if (UPD.info) act = isNative ? '<button class="btn primary" data-act="upd-get">Télécharger</button>' : '<button class="btn primary" data-act="upd-reload">Recharger la page</button>';
  st.textContent = t; st.hidden = !t;
  $('#upd-actions').innerHTML = act;
  $('#upd-check').disabled = UPD.state === 'checking';
  $('#upd-auto-txt').textContent = UPD_FREQ_LABEL[updAuto()];
}
// Choix de la fréquence de vérification (patch 4) : une ligne qui ouvre un petit menu en verre (pilule de choix),
// même clé `pf-maj-auto` et mêmes valeurs qu'avant (réglage propre à l'appareil, rien dans Firestore).
function openUpdAuto(btn) {
  openChoice({ anchor: btn, label: 'Vérification automatique', value: updAuto(), options: Object.keys(UPD_FREQ).map(v => ({ v, label: UPD_FREQ_LABEL[v] })),
    onPick: v => { if (v in UPD_FREQ) { lsSet('pf-maj-auto', v); renderUpdate(); } } });
}
if (isNative) CapApp.addListener('appStateChange', st => { if (st && st.isActive) { checkDay(); if (S.ready) maybeAutoUpdate(); } });

/* ---------- patch 9 : verrou de l'appli (Android) ---------- */
// Réglage de l'appareil pf-verrou = '1'. À l'ouverture et au retour après plus d'une minute ailleurs : empreinte,
// visage ou code du téléphone (PFlowNative.authenticate). Écran caché dès qu'on quitte l'appli (applis récentes,
// setPrivacy). Le petit script de index.html pose html.locked avant le premier affichage. Rien dans Firestore.
if (!LOCK.on || LOCK.out) document.documentElement.classList.remove('locked');
const isLocked = () => document.documentElement.classList.contains('locked');
function lockShow() {
  if (isLocked()) return;
  $('#lk-error').textContent = '';
  document.documentElement.classList.add('locked');
}
function lockHide() {
  if (!isLocked()) return;
  const el = $('#s-lock');
  const a = anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: EASE_IN });
  const done = () => document.documentElement.classList.remove('locked');
  if (a) a.finished.then(done, done); else done();
}
async function lockAsk() {
  if (LOCK.busy) return;
  LOCK.busy = true; $('#lk-error').textContent = '';
  let r = null;
  try { r = await PFlowNative.authenticate({ title: 'Déverrouiller Pofly' }); } catch (e) { r = null; }
  // Le retour du système (fenêtre d'empreinte ou de code) arrive avant appStateChange : on attend un peu.
  setTimeout(() => { LOCK.busy = false; }, 600);
  if (r && r.ok) { lockHide(); return true; }
  if (r && r.reason === 'none') { lockHide(); toast('Aucun verrouillage d\'écran sur ce téléphone.', true); return true; }
  $('#lk-error').textContent = 'Pas déverrouillé. Réessaie.';
  return false;
}
$('#lk-btn').addEventListener('click', () => { lockAsk(); });
if (LOCK.on && !LOCK.out) {
  PFlowNative.setPrivacy({ hide: true }).catch(() => {});
  lockAsk();
}
// Patch 15 (retour sur l'APK 174) : sans compte ouvert, rien à protéger, donc ni verrou ni aperçu caché ; il revient tout
// seul à la connexion, sans être demandé (on vient de prouver qui on est). Compte retrouvé au démarrage alors que
// l'appareil le croyait fermé : verrou quand même, avant d'afficher quoi que ce soit. Le réglage pf-verrou ne change pas.
function lockCompte(user) {
  if (!isNative) return;
  const debut = !LOCK.vu, out = LOCK.out;
  LOCK.vu = true; LOCK.out = !user;
  if (user) lsDel('pf-deconnecte'); else lsSet('pf-deconnecte', '1');
  if (!LOCK.on || out === LOCK.out) return;
  LOCK.away = 0;
  PFlowNative.setPrivacy({ hide: !!user }).catch(() => {});
  if (!user) lockHide(); else if (debut) { lockShow(); lockAsk(); }
}
// Retour de l'APK de test 124 : plus d'écran du verrou qui clignote au retour rapide. L'aperçu des applis récentes
// est caché en natif (setPrivacy) ; après ~1 min dehors, la page est cachée en natif et l'écran du verrou posé avant
// qu'elle réapparaisse (PFlowNativePlugin.handleOnResume). Ici : seulement redemander le déverrouillage.
if (isNative) CapApp.addListener('appStateChange', st => {
  if (!LOCK.on || LOCK.out || LOCK.busy || !st) return;
  if (!st.isActive) { if (!isLocked()) LOCK.away = Date.now(); return; }
  if (!LOCK.away) return;
  const t = Date.now() - LOCK.away; LOCK.away = 0;
  if (t >= LOCK_DELAY) { lockShow(); lockAsk(); }
});
// Page cachée en natif pendant l'absence (voir ci-dessus) : redemander tout de suite.
window.addEventListener('pf-locked', () => { if (LOCK.out) lockHide(); else if (LOCK.on) { LOCK.away = 0; lockAsk(); } });
async function setVerrou(on) {
  const box = $('#verrou-toggle');
  if (!isNative) { box.checked = false; return; }
  if (on) {
    // Essai tout de suite : on n'active que si le téléphone sait déverrouiller.
    let r = null;
    LOCK.busy = true;
    try { r = await PFlowNative.authenticate({ title: 'Activer le verrou' }); } catch (e) { r = null; }
    setTimeout(() => { LOCK.busy = false; }, 600);
    if (!r || !r.ok) {
      box.checked = false;
      toast(r && r.reason === 'none' ? 'Mets d\'abord un verrouillage d\'écran sur ton téléphone.' : 'Verrou non activé.', true);
      return;
    }
  }
  LOCK.on = on; box.checked = on;
  if (on) lsSet('pf-verrou', '1'); else { try { localStorage.removeItem('pf-verrou'); } catch (e) { /* stockage indisponible */ } }
  PFlowNative.setPrivacy({ hide: on }).catch(() => {});
  toast(on ? 'Verrou activé' : 'Verrou désactivé');
  RP.rend(); // patch 17 : les rappels déjà programmés perdent (ou retrouvent) leur montant
}
$('#verrou-toggle').addEventListener('change', e => setVerrou(e.target.checked));
// Patch 7 (point 6) : NOW, CUR et TODAY sont pris au démarrage. Une appli restée en mémoire garderait l'ancienne date
// après minuit (mois en cours, « Disponible d'ici le 31 », solde du jour, rappels). Au retour dans l'appli, si le jour
// a changé : on recharge, mais jamais avec une fenêtre ouverte ou un brouillon du + (gardé seulement en mémoire) :
// on attend qu'ils soient fermés.
let dayT = 0;
const dayBusy = () => popOpen() || layerOpen(bg) || layerOpen(pbg) || !!DRAFT || TUTO.on || !$('#s-onboard').hidden || isEditable(document.activeElement);
function checkDay() {
  clearTimeout(dayT);
  if (document.hidden || ymd(new Date()) === TODAY) return;
  if (dayBusy()) { dayT = setTimeout(checkDay, 2000); return; }
  location.reload();
}
document.addEventListener('visibilitychange', checkDay);
// Patch 17 : sur PC, une fenêtre laissée ouverte et visible toute la nuit ne « revient » jamais : elle restait sur la veille. Un seul
// rendez-vous, juste après minuit, et un coup d'œil quand on reprend la fenêtre (PC sorti de veille). Pas sur le téléphone : son écran s'éteint.
if (!isNative) { window.addEventListener('focus', checkDay); setTimeout(checkDay, new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + 1, 0, 0, 5) - NOW); }

/* ---------- sauvegardes : fichier et Google Drive ---------- */
// Une sauvegarde contient tout le compte. La restaurer remet seulement ce qui manque :
// rien n'est écrasé ni supprimé (CLAUDE.md, règle n°1). Les réglages ne sont pas modifiés.
// Format 2 (patch 2) : ajoute `periodiques` et `epargne` ; les sauvegardes format 1 se restaurent toujours.
// Format 3 (patch 3) : ajoute `jours` (jour d'un fixe), `soldes` (compte courant) et `pointages`
// (« déjà passée sur ton compte ? ») ; les versions d'avant ignorent simplement ces listes.
// Format 4 (patch 4) : ajoute `urssaf` (paiements de l'URSSAF), ignorée de même par les versions d'avant.
// Format 5 (patch 6) : ajoute `hebdo` (fixes chaque semaine) et `categories` (catégories corrigées). Son `dataVersion`
// est celui du compte (2 seulement s'il a des fixes hebdo) : une sauvegarde sans fixe hebdo se restaure encore sur une
// version d'avant, qui ignore ces deux listes.
// Format 6 (patch 10) : ajoute `dettes` et `dettes-versements`, ignorées de même par les versions d'avant.
// Format 7 (patch 12) : ajoute `budgets`, `buts` et `notes`, ignorées de même par les versions d'avant.
// Format 8 (patch 13) : ajoute `qui` (à qui est chaque opération), ignorée de même ; les personnes du foyer sont dans `settings`,
// remises seulement si le compte n'en a pas encore.
// Format 9 (patch 17) : ajoute `avances`, `remboursements` et `abonnements`, ignorées de même par les versions d'avant.
const BK = { busy: false, status: '', err: false, due: false, triedAuto: false, list: null, plan: null, link: null };
const BK_COLS = ['entries', 'recurring', 'periodiques', 'epargne', 'jours', 'soldes', 'pointages', 'urssaf', 'hebdo', 'categories', 'dettes', 'dettes-versements', 'budgets', 'buts', 'notes', 'qui', 'avances', 'remboursements', 'abonnements'];
// Déconnexion / changement de compte : on oublie tout (jeton Google, restauration en attente…).
function resetBackupState() {
  Object.assign(BK, { busy: false, status: '', err: false, due: false, triedAuto: false, list: null, plan: null, link: null });
  Drive.resetAccount();
}
// Patch 13 : dans le foyer de quelqu'un d'autre, jamais de copie sur Google Drive (elle est réglée par le propriétaire du compte).
const bkCfg = () => (chezMoi() && S.settings && S.settings.sauvegarde) || { drive: false, frequence: 'mensuelle', derniere: 0 };
const plainVal = v => (v && typeof v.toMillis === 'function' ? v.toMillis() : v);
const cleanDoc = d => { const o = {}; for (const k of Object.keys(d)) o[k] = plainVal(d[k]); return o; };
const pad2 = n => String(n).padStart(2, '0');
function bkName() {
  const d = new Date();
  return 'pofly-sauvegarde-' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '-' + pad2(d.getHours()) + 'h' + pad2(d.getMinutes()) + '.json';
}
// Toujours lu sur le serveur, jamais dans le cache de l'appareil (qui peut être incomplet hors ligne) :
// une sauvegarde partielle, ou une restauration qui croirait manquants des documents existants, est impossible.
const OFFLINE_MSG = 'Il faut être connecté à internet pour cette action.';
async function fromServer(p) {
  try { return await p; } catch (e) { throw (e && (e.code === 'unavailable' || e.code === 'failed-precondition')) ? new Error(OFFLINE_MSG) : e; }
}
// Patch 8 : lecture du compte entier sur le serveur (réglages + toutes les collections), partagée par la sauvegarde
// et l'effacement (qui garde les documents tels quels pour « Annuler »).
// `de` = compte lu (par défaut celui qui est ouvert) : un effacement s'arrête si un autre est ouvert entre-temps.
async function readAccount(de = cuid()) {
  const [st, ...cols] = await fromServer(Promise.all([getDocFromServer(doc(db, 'users', de, 'meta', 'settings'))].concat(BK_COLS.map(c => getDocsFromServer(collection(db, 'users', de, c))))));
  return { de, st, cols: Object.fromEntries(BK_COLS.map((c, i) => [c, cols[i].docs])) };
}
function backupFrom(acc) {
  const st = acc.st;
  const dv = st.exists() ? Math.max(1, Math.min(DATA_VERSION, Number(st.data().dataVersion) || 1)) : 1;
  // `app` garde l'ancien nom, jamais affiché : les versions d'avant le patch 15 refusent un fichier qui en porte un autre.
  // La lecture accepte déjà les deux ; à écrire « Pofly » quand plus personne n'a une version d'avant la 0.2.3.
  const o = { app: 'P-Flow', format: 9, dataVersion: dv, appVersion: RAW_VERSION, exportedAt: new Date().toISOString(), settings: st.exists() ? cleanDoc(st.data()) : null };
  BK_COLS.forEach(c => { o[c] = acc.cols[c].map(d => Object.assign({ id: d.id }, cleanDoc(d.data()))); });
  return o;
}
async function buildBackup() { return backupFrom(await readAccount()); }
function validItem(it, kind) {
  if (!it || typeof it !== 'object') return false;
  // Clé d'une correction de catégorie = libellé nettoyé (espaces et apostrophes permis) : contrôle à part.
  if (kind === 'categories') return typeof it.id === 'string' && catKey(it.id) === it.id && !!CAT_LABEL[it.cat];
  if (!ID_RE.test(String(it.id))) return false;
  if (kind === 'jours') return Number.isInteger(it.jour) && it.jour >= 1 && it.jour <= 31;
  if (kind === 'soldes') return typeof it.montant === 'number' && isFinite(it.montant) && DATE_RE.test(it.date);
  if (kind === 'pointages') return typeof it.passee === 'boolean';
  if (kind === 'hebdo') return hebOk(it) && typeof it.label === 'string' && !!it.label.trim() && typeof it.amount === 'number' && isFinite(it.amount);
  if (kind === 'dettes') return detteOk(it);
  if (kind === 'dettes-versements') return versementOk(it) && ID_RE.test(it.dette);
  if (kind === 'budgets') return budgetOk(it);
  if (kind === 'buts') return butOk(it);
  if (kind === 'notes') return noteOk(it);
  if (kind === 'qui') return typeof it.membre === 'string' && ID_RE.test(it.membre);
  if (kind === 'avances') return avanceOk(it);
  if (kind === 'remboursements') return rembOk(it);
  if (kind === 'abonnements') return abOk(it);
  if (kind === 'urssaf') return /^\d{4}-(\d{2}|T[1-4])$/.test(it.id) && (it.payee === false || (it.payee === true && typeof it.montant === 'number' && isFinite(it.montant) && it.montant >= 0 && DATE_RE.test(it.date)));
  // Patch 9 (sécurité) : montant et libellé dans des bornes raisonnables (fichier piégé ou abîmé).
  const amt = typeof it.amount === 'number' && isFinite(it.amount) && Math.abs(it.amount) <= 1e9;
  if (typeof it.label !== 'string' || !it.label.trim() || it.label.length > 500) return false;
  if (kind === 'epargne') return OPS.includes(it.op) && amt && (it.amount > 0 || (it.op === 'solde' && it.amount === 0)) && DATE_RE.test(it.date) && YM_RE.test(it.month);
  if (!amt || !(it.amount > 0)) return false;
  if (kind === 'periodiques') return PER_TYPES.includes(it.type) && !!FREQ[it.freq] && YM_RE.test(it.start) && (it.end == null || YM_RE.test(it.end));
  if (it.type !== 'revenu' && it.type !== 'depense') return false;
  if (kind === 'entries') return DATE_RE.test(it.date) && YM_RE.test(it.month);
  return YM_RE.test(it.start) && (it.end == null || YM_RE.test(it.end));
}
function parseBackup(text) {
  let o = null;
  try { o = JSON.parse(text); } catch (e) { /* pas du JSON */ }
  if (!o || !['P-Flow', 'Pofly'].includes(o.app) || !Array.isArray(o.entries) || !Array.isArray(o.recurring)) throw new Error('Ce fichier n\'est pas une sauvegarde Pofly.');
  if ((Number(o.dataVersion) || 1) > DATA_VERSION) throw new Error('Cette sauvegarde vient d\'une version plus récente de Pofly : mets l\'appli à jour pour la restaurer.');
  const r = { when: o.exportedAt, invalid: 0 };
  for (const c of BK_COLS) {
    const arr = Array.isArray(o[c]) ? o[c] : [];
    if (arr.length > 100000) throw new Error('Ce fichier est trop gros pour être une sauvegarde Pofly.');
    r[c] = arr.filter(x => validItem(x, c));
    r.invalid += arr.length - r[c].length;
  }
  // Patch 13 : personnes du foyer, nettoyées (jamais le réglage brut du fichier).
  const fy = normFoyer(o.settings && o.settings.foyer, ACCENTS.map(([k]) => k));
  fy.membres = fy.membres.slice(0, 40);
  r.foyer = fy.membres.length ? fy : null;
  return r;
}
async function planRestore(bk, source) {
  const de = cuid();
  const snaps = await fromServer(Promise.all(BK_COLS.map(c => getDocsFromServer(ucol(c)))));
  const plan = { de, source, when: bk.when, invalid: bk.invalid, total: {}, add: {}, foyer: bk.foyer && !S.settings.foyer.membres.length ? bk.foyer : null };
  BK_COLS.forEach((c, i) => { const have = new Set(snaps[i].docs.map(d => d.id)); plan.total[c] = bk[c].length; plan.add[c] = bk[c].filter(x => !have.has(x.id)); });
  return plan;
}
// « 4 opérations, 3 fixes et 2 opérations d'épargne » (les catégories vides sont omises, sauf les deux premières).
function countTxt(n) {
  const parts = [plural(n.entries, 'opération'), plural(n.recurring + n.periodiques, 'fixe')];
  if (n.epargne) parts.push(plural(n.epargne, 'opération') + ' d\'épargne');
  if (n.soldes) parts.push(plural(n.soldes, 'solde') + ' du compte');
  const det = (n.jours || 0) + (n.pointages || 0) + (n.qui || 0) + (n.avances || 0) + (n.abonnements || 0);
  if (det) parts.push(plural(det, 'détail') + ' (jours des fixes, opérations pointées' + (n.qui ? ', à qui elles sont' : '') + (n.avances ? ', qui a payé' : '') + (n.abonnements ? ', abonnements' : '') + ')');
  if (n.urssaf) parts.push(plural(n.urssaf, 'paiement') + ' de l\'URSSAF');
  if (n.hebdo) parts.push(plural(n.hebdo, 'fixe') + ' chaque semaine');
  if (n.categories) parts.push(plural(n.categories, 'catégorie') + ' corrigée' + (n.categories > 1 ? 's' : ''));
  if (n.dettes || n['dettes-versements']) parts.push(plural(n.dettes, 'dette') + (n['dettes-versements'] ? ' (' + plural(n['dettes-versements'], 'remboursement') + ' en plus)' : ''));
  if (n.budgets) parts.push(plural(n.budgets, 'budget'));
  if (n.buts) parts.push(plural(n.buts, 'but') + ' d\'épargne');
  if (n.notes) parts.push(plural(n.notes, 'note'));
  if (n.remboursements) parts.push(plural(n.remboursements, 'remboursement') + ' entre vous');
  return joinFr(parts);
}
function applyRestore(plan) {
  if (blocked()) return;
  if (plan.de !== cuid()) { BK.plan = null; renderBackup(); return; } // plan calculé pour un autre compte
  const strip = o => { const c = {}; for (const k of Object.keys(o)) if (k !== 'id' && !k.startsWith('__')) c[k] = o[k]; return c; };
  const jobs = [];
  for (const c of BK_COLS) for (const x of plan.add[c]) jobs.push(setDoc(doc(ucol(c), x.id), strip(x)));
  // Patch 6 : des fixes hebdo remis → le compte passe en version 2 (comme à l'ajout du premier fixe hebdo).
  if (plan.add.hebdo && plan.add.hebdo.length && S.dataVersion < 2) jobs.push(setDoc(uref('meta', 'settings'), { dataVersion: 2 }, { merge: true }));
  if (plan.foyer) jobs.push(setDoc(uref('meta', 'settings'), { foyer: { partage: plan.foyer.partage, membres: Object.fromEntries(plan.foyer.membres.map(({ id, ...m }) => [id, m])) } }, { merge: true })); // patch 13
  const n = Object.fromEntries(BK_COLS.map(c => [c, plan.add[c].length]));
  write(Promise.all(jobs), plan.foyer && !Object.values(n).some(Boolean) ? 'Personnes du foyer remises' : countTxt(n) + ' remis');
  BK.plan = null; renderBackup();
}
function fmtWhen(iso) {
  const d = new Date(iso); if (isNaN(d)) return 'date inconnue';
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' à ' + pad2(d.getHours()) + 'h' + pad2(d.getMinutes());
}
function setBk(msg, err, keepLink) { BK.status = msg || ''; BK.err = !!err; if (!keepLink) BK.link = null; renderBackup(); }
function driveErr(e) { return (e && e.message) || 'Google Drive est indisponible pour le moment.'; }

// Fichier : exporter (téléchargement sur PC, « Enregistrer sous » sur Android).
// Enregistre le fichier : « Enregistrer sous » sur Android (refus → erreur CANCELED), téléchargement ailleurs.
// Renvoie true si un lien de secours est gardé (navigateur).
async function saveBackupFile(text, name) {
  if (isNative) { await PFlowNative.saveFile({ name, data: text, mime: 'application/json' }); return false; }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  // Si le navigateur n'a pas lancé le téléchargement (iPhone notamment), un lien reste proposé une minute.
  BK.link = { url, name };
  setTimeout(() => { URL.revokeObjectURL(url); if (BK.link && BK.link.url === url) { BK.link = null; renderBackup(); } }, 60000);
  return true;
}
async function exportBackup() {
  if (!ready()) return;
  setBk('Préparation de la sauvegarde…');
  try {
    const text = JSON.stringify(await buildBackup(), null, 1), name = bkName();
    if (await saveBackupFile(text, name)) {
      setBk('Sauvegarde prête : ' + name, false, true);
      bkRemindSet(60); renderBkRemind();
      return;
    }
    setBk('Sauvegarde enregistrée : ' + name);
    bkRemindSet(60); renderBkRemind();
  } catch (e) {
    setBk(e && e.code === 'CANCELED' ? '' : (e && e.message === OFFLINE_MSG ? OFFLINE_MSG : 'La sauvegarde n\'a pas pu être enregistrée.'), !(e && e.code === 'CANCELED'));
  }
}
// Fichier : importer (le fichier choisi est seulement lu, puis on montre ce qui sera remis).
$('#import-file').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (blocked()) return;
  setBk('Lecture du fichier…');
  try {
    if (f.size > 20e6) throw new Error('Ce fichier est trop gros pour être une sauvegarde Pofly.');
    BK.plan = await planRestore(parseBackup(await f.text()), 'fichier');
    setBk('');
  } catch (x) { BK.plan = null; setBk(x.message || 'Ce fichier n\'a pas pu être lu.', true); }
});

// Google Drive. ATTENTION : dans un clic, appeler driveToken() avant tout « await » (fenêtre Google).
const driveToken = interactive => Drive.getToken({ native: isNative, plugin: PFlowNative, interactive, hint: S.user && S.user.email });
async function driveBackup(interactive, auto) {
  if (BK.busy || !ready() || !chezMoi()) return false;
  if (S.readOnly) { if (!auto) blocked(); return false; }
  BK.busy = true;
  const de = cuid(); // patch 13 : un foyer peut être ouvert pendant l'attente de Google, la copie reste celle de son propre compte
  const tok = driveToken(interactive); // tout de suite : garde le geste de l'utilisateur
  if (!auto) setBk('Sauvegarde sur Google Drive…');
  try {
    await tok;
    if (!S.user || cuid() !== de) return false;
    const f = await Drive.upload(bkName(), JSON.stringify(await buildBackup()));
    if (!S.user || cuid() !== de) return false;
    write(setDoc(uref('meta', 'settings'), { sauvegarde: { drive: true, frequence: bkCfg().frequence, derniere: Date.now() } }, { merge: true }));
    BK.due = false; BK.list = null;
    setBk('Sauvegarde faite sur Google Drive' + (f && f.name ? ' : ' + f.name : '') + '.');
    if (auto) toast('Sauvegarde automatique faite sur Google Drive');
    return true;
  } catch (e) {
    if (auto) { BK.due = true; BK.status = ''; } else {
      setBk(driveErr(e), true);
      // Lancé depuis le bandeau : le message doit se voir partout ailleurs que dans « Mes données ».
      if (!(S.view === 'reglages' && S.sub === 'donnees')) toast(driveErr(e), true);
    }
    return false;
  } finally { BK.busy = false; renderBackup(); }
}
function maybeAutoBackup() {
  if (BK.triedAuto || !S.settingsServer || !ready() || !chezMoi()) return; // réessayé à chaque affichage tant que tout n'est pas chargé
  const c = bkCfg();
  if (!c.drive || S.readOnly) return;
  BK.triedAuto = true;
  if (Date.now() - c.derniere < BK_FREQ[c.frequence] * 864e5) { BK.due = false; renderBackup(); return; }
  if (isNative) driveBackup(false, true); // sans fenêtre si l'accès est déjà accordé
  else { BK.due = true; Drive.prepareWeb(S.user && S.user.email).catch(() => {}); renderBackup(); }
}
async function driveList() {
  if (BK.busy) return;
  BK.busy = true;
  const tok = driveToken(true);
  setBk('Recherche de tes sauvegardes sur Google Drive…');
  try {
    await tok;
    BK.list = await Drive.list(); BK.plan = null;
    setBk(BK.list.length ? '' : 'Aucune sauvegarde dans ton Google Drive pour l\'instant.');
  } catch (e) { setBk(driveErr(e), true); } finally { BK.busy = false; renderBackup(); }
}
async function drivePick(id) {
  if (BK.busy || blocked()) return;
  BK.busy = true;
  const tok = driveToken(true);
  setBk('Lecture de la sauvegarde…');
  try {
    await tok;
    BK.plan = await planRestore(parseBackup(await Drive.download(id)), 'Google Drive');
    BK.list = null; setBk('');
  } catch (e) { setBk(driveErr(e), true); } finally { BK.busy = false; renderBackup(); }
}
function renderBackup() {
  const box = $('#drive-box'); if (!box || !S.settings) return;
  const c = bkCfg();
  if (!isNative) Drive.prepareWeb(S.user && S.user.email).catch(() => {});
  let h;
  if (!c.drive) {
    h = '<p class="hint">Copie automatique de tes données dans ton Google Drive, dans un dossier « Pofly Sauvegardes ». Pofly ne voit que les fichiers qu\'il crée, rien d\'autre de ton Drive.</p>' +
      '<div><button class="btn ghost" data-act="drive-connect"' + (BK.busy ? ' disabled' : '') + '>Connecter Google Drive</button></div>';
  } else {
    h = '<div class="meta-line"><span>Dernière copie sur Drive</span><b>' + (c.derniere ? esc(fmtWhen(c.derniere)) : 'pas encore') + '</b></div>' +
      '<div class="seg seg3" role="group" aria-label="Fréquence des copies">' +
      [['hebdomadaire', 'Chaque semaine'], ['mensuelle', 'Chaque mois'], ['annuelle', 'Chaque année']].map(([k, l]) => '<button type="button" data-act="drive-freq" data-f="' + k + '" aria-pressed="' + (c.frequence === k) + '">' + l + '</button>').join('') + '</div>' +
      '<div class="btn-row"><button class="btn ghost" data-act="drive-now"' + (BK.busy ? ' disabled' : '') + '>Sauvegarder maintenant</button>' +
      '<button class="btn ghost" data-act="drive-list"' + (BK.busy ? ' disabled' : '') + '>Restaurer depuis Drive</button></div>' +
      '<div><button class="link" data-act="drive-stop">Arrêter les copies sur Drive</button></div>';
  }
  if (box.innerHTML !== h) box.innerHTML = h;
  const st = $('#backup-status');
  st.innerHTML = esc(BK.status) + (BK.link && !BK.err ? ' <a href="' + BK.link.url + '" download="' + esc(BK.link.name) + '">Si le téléchargement n\'a pas commencé, touche ici.</a>' : '');
  st.hidden = !BK.status; st.classList.toggle('err', BK.err);
  // Liste des sauvegardes Drive
  const l = $('#drive-list');
  l.hidden = !(BK.list && BK.list.length);
  l.innerHTML = BK.list && BK.list.length ? '<p class="h3">Choisis une sauvegarde</p>' + BK.list.map(f => '<button class="row" data-act="drive-pick" data-id="' + esc(f.id) + '"><span class="row-main"><span class="row-label">' + esc(fmtWhen(f.createdTime)) + '</span><span class="row-meta">' + esc(f.name) + '</span></span><span class="row-amt">' + (Number(f.size) ? Math.max(1, Math.round(f.size / 1024)) + ' Ko' : '') + '</span></button>').join('') + '<div><button class="link" data-act="drive-list-close">Fermer</button></div>' : '';
  // Confirmation de restauration
  const p = $('#restore-panel'), plan = BK.plan;
  p.hidden = !plan;
  if (plan) {
    const n = Object.fromEntries(BK_COLS.map(c => [c, plan.add[c].length])), total = Object.values(n).reduce((a, b) => a + b, 0);
    p.innerHTML = '<p><b>Sauvegarde du ' + esc(fmtWhen(plan.when)) + '</b> (' + esc(plan.source) + ')</p>' +
      '<p class="hint">Elle contient ' + countTxt(plan.total) + '.' + (plan.invalid ? ' ' + plural(plan.invalid, 'ligne illisible') + ' ignorée' + (plan.invalid > 1 ? 's' : '') + '.' : '') + '</p>' +
      (total || plan.foyer ? '<p>À remettre dans ton compte : <b>' + (total ? countTxt(n) : '') + (plan.foyer ? (total ? ', plus ' : '') + 'les personnes du foyer' : '') + '</b> qui manquent. Ce qui est déjà dans ton compte ne change pas, et rien n\'est supprimé.</p>' +
        '<div class="btn-row"><button class="btn primary" data-act="restore-go">Remettre ce qui manque</button><button class="btn ghost" data-act="restore-cancel">Annuler</button></div>'
        : '<p>Ton compte contient déjà tout ce qu\'il y a dans cette sauvegarde.</p><div><button class="btn ghost" data-act="restore-cancel">Fermer</button></div>');
  }
  // Bandeau « copie à faire » (navigateur, ou Android sans autorisation)
  const due = $('#backup-due');
  due.hidden = !(BK.due && c.drive && S.ready);
}

/* ---------- rappel du solde (patch 6, point 6) ---------- */
// Les jours choisis (Réglages → Mon compte, réglage synchronisé `rappelSolde`), à l'ouverture : « Ton solde ? ».
// « Plus tard » : reposée une seule fois, le lendemain. Rien si un solde est déjà noté ce jour-là.
// Sur l'appareil, `pf-solde-plus-tard` = 'AAAA-MM-JJ' (posée ce jour-là, à reposer demain) ou 'AAAA-MM-JJ|fin' (plus rien).
const rappelDays = () => (S.settings && Array.isArray(S.settings.rappelSolde) ? S.settings.rappelSolde : [31]);
function isRappelDay(d) { const day = +d.slice(8, 10), n = dimOf(d.slice(0, 7)); return rappelDays().some(x => Math.min(x, n) === day); }
function rappelTxt(ds) {
  if (!ds.length) return 'Jamais';
  return cap(joinFr(ds.map(x => (x === 31 ? 'le dernier jour' : 'le ' + (x === 1 ? '1er' : x))))) + ' du mois';
}
let soldeAsk = false;
function maybeSoldeAsk() {
  if (!S.ready || S.readOnly || !S.loaded.soldes || !S.settings || !$('#s-onboard').hidden || $('#app').hidden || S.justOnboarded) return;
  if (TUTO.on || layerOpen(bg) || layerOpen(pbg) || popOpen()) { setTimeout(maybeSoldeAsk, 2500); return; }
  const [d, fin] = String(lsGet('pf-solde-plus-tard') || '').split('|'), yest = addD(TODAY, -1);
  if (d === TODAY || S.soldes.some(x => x.date === TODAY)) return;
  const catchup = !isRappelDay(TODAY);
  // Patch 17 : le rattrapage d'hier ne vaut que si hier était un jour choisi (« Jamais » réglé entre-temps : la question ne revient pas).
  if (catchup && !(d === yest && !fin && isRappelDay(yest) && !S.soldes.some(x => x.date === yest))) return;
  lsSet('pf-solde-plus-tard', TODAY + (catchup ? '|fin' : ''));
  soldeAsk = true; SD.neg = false; SD.date = TODAY;
  openPanel('Ton solde ?', '<div class="sd-row"><div class="seg sd-sign" role="group" aria-label="Signe"><button type="button" data-act="sd-sign" data-n="0" aria-pressed="true">+</button><button type="button" data-act="sd-sign" data-n="1" aria-pressed="false">−</button></div>' +
    '<div class="amount-wrap small"><input id="sd-amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Ton solde, en euros"><span>€</span></div></div>' +
    '<p class="error" id="sd-error" role="alert"></p>' +
    '<div class="btn-row"><button type="button" class="btn ghost" data-act="sd-later">Plus tard</button><button type="button" class="btn primary" data-act="sd-save">Valider</button></div>');
  setTimeout(() => { const a = $('#sd-amount'); if (a) a.focus({ preventScroll: true }); }, 320);
}

/* ---------- hors ligne (patch 6, point 4) ---------- */
// Déjà gardé sur l'appareil et envoyé au retour du réseau (cache Firestore) : un bandeau le dit, puis « Envoyé ».
// Ce qui a besoin d'internet (Google Drive, copie, mises à jour, import) le dit au lieu d'échouer.
function needNet() { if (navigator.onLine) return false; toast('Pas de réseau : réessaie une fois connecté.', true); return true; }

/* ---------- foyer : personnes, « Qui ? » et part de chacun (patch 13) ---------- */
// Initiale d'une personne ; deux lettres si quelqu'un d'autre a la même (Camille, Chloé → Ca, Ch).
function initiale(m) {
  const a = Array.from(m.nom), k = fold(a[0]);
  return foyer().all.some(x => x.id !== m.id && fold(Array.from(x.nom)[0]) === k) ? a.slice(0, 2).join('') : a[0].toUpperCase();
}
const avatar = (id, cls) => { const m = foyer().par.get(id), t = m ? initiale(m) : ''; return m ? '<span class="av av-' + m.couleur + (t.length > 1 ? ' duo' : '') + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + esc(t) + '</span>' : '<span class="av' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + ico('foyer') + '</span>'; };
// Pastille au coin de l'icône d'une ligne : à qui elle est (rien = commun, ou une seule personne).
function quiBadge(it) {
  const f = foyer(); if (!f.multi) return '';
  const m = f.par.get(quiOf(it));
  return m && (m.off || f.ms.length > 1) ? avatar(m.id, 'b') + '<span class="vh">' + esc(m.nom) + '</span>' : '';
}
const pcPct = x => Math.round(x * 100) + '\u00a0%';
// Carte « Part de chacun » : la même dans Mois (un mois) et dans Année (cumul depuis janvier). Toucher une personne = le détail.
const pcShown = new WeakMap();
function renderParts(el, k, P, ok) {
  const was = !el.hidden && pcShown.get(el) === String(k);
  if (!ok && !el.hidden) return; // données en route : la carte garde sa place
  el.hidden = !P;
  pcShown.set(el, String(k));
  if (!P) return;
  const line = (op, sw, l, v, cls) => '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt><span class="op">' + (op || '&nbsp;') + '</span><i class="sw ' + sw + '"></i><span class="cl">' + l + '</span></dt><dd>' + eur(v) + '</dd></div>';
  const key = el.id, items = P.map(p => {
    const m = foyer().par.get(p.id), kk = key + ':' + p.id, open = S.pcOpen.has(kk), neg = p.reste < 0;
    const tot = Math.max(p.nets, r2(p.commun + p.perso + Math.max(0, p.ep))) || 1, seg = (c, v) => (v / tot > 0.004 ? '<i class="' + c + '" style="flex:' + (v / tot).toFixed(4) + '"></i>' : '');
    const det = open ? '<dl class="cascade">' + line('', 's-net', isPro() ? 'Revenus nets' : 'Revenus', p.nets) + line(MINUS, 'b-com', 'Sa part du commun' + (p.part != null ? '<small>' + pcPct(p.part) + '</small>' : ''), p.commun) + line(MINUS, 's-dep', 'Dépenses perso', p.perso) +
      (epOn() ? line(p.ep < 0 ? '+' : MINUS, 's-ep', p.ep < 0 ? 'Épargne reprise' : 'Épargne', Math.abs(p.ep)) : '') + line('=', neg ? 's-manque' : 's-reste', neg ? 'Il manque' : 'Reste', Math.abs(p.reste), 'tot') + '</dl>' : '';
    return '<div class="pc-item"><button type="button" class="row pc-row" data-act="pc-open" data-k="' + esc(kk) + '" aria-expanded="' + open + '">' + avatar(p.id) + '<span class="row-main"><span class="row-label">' + esc(m.nom) + '</span><span class="row-meta">' + esc(eur0(p.nets)) + ' de revenus</span></span>' +
      '<span class="row-amt' + (neg ? ' neg' : '') + '">' + eur(Math.abs(p.reste)) + '<small>' + (neg ? 'il manque' : 'reste') + '</small></span>' + ico('down', 'chev') + '</button>' +
      '<div class="bar" aria-hidden="true">' + seg('b-com', p.commun) + seg('b-per', p.perso) + seg('b-ep', p.ep) + seg('b-res', p.reste) + '</div>' + det + '</div>';
  }).join('');
  pose(el, '<div class="ep-head"><span class="eh-l"><h3>Part de chacun</h3>' + infoBtn(key, 'Part de chacun') + '</span></div>' +
    infoBubble(key, 'Ce qu\'il reste à chacun\u00a0: ses revenus, moins ses dépenses, son épargne et sa part du commun. Le partage se règle dans Réglages → Foyer.') +
    '<div class="pc-items">' + items + '</div><div class="mini-legend pc-leg"><span><i class="sw b-com"></i>Commun</span><span><i class="sw b-per"></i>Perso</span>' + (epOn() ? '<span><i class="sw b-ep"></i>Épargne</span>' : '') + '<span><i class="sw b-res"></i>Reste</span></div>');
  if (!was) riseIn(el);
}
function pcToggle(t) {
  const k = t.dataset.k, open = !S.pcOpen.has(k);
  foldToggle({ sel: foldSel('pc-open', k), open,
    apply: () => { if (open) S.pcOpen.add(k); else S.pcOpen.delete(k); if (S.view === 'mois') renderMois(); else if (S.view === 'annee') render(); } });
}

/* ----- « Qui ? » dans la fenêtre d'ajout ----- */
// F.qui : personne choisie ('' = commun), null = pas de foyer. Proposé d'après la dernière opération du même libellé.
function guessQui() {
  if (!foyerOn()) { F.qui = null; return; }
  if (F.mode !== 'new' || F.quiTouched) { if (F.qui == null || (F.qui && !foyer().par.has(F.qui))) F.qui = quiOf(F.orig || { id: '', type: F.type, createdAt: Date.now() }); return; }
  const l = fold($('#f-label').value), rev = F.type === 'revenu', ep = F.type === 'epargne';
  let best = null, t = -Infinity;
  if (l) for (const arr of ep ? [S.epargne, S.periodiques] : F.type === 'dette' ? [S.dettes] : [S.entries, S.recurring, S.periodiques, S.hebdo]) for (const it of arr) {
    if (fold(it.label) !== l || (!ep && F.type !== 'dette' && (it.type === 'revenu') !== rev) || (ep && arr === S.periodiques && it.type !== 'epargne')) continue;
    const ti = Number(it.createdAt) || 0; if (ti >= t) { t = ti; best = it; }
  }
  // Foyer partagé (patch 13) : sur le téléphone d'une personne invitée, un revenu est d'abord le sien.
  const moi = !best && rev ? moiInvite() : '';
  const q = moi || quiOf(best || { id: '', type: rev ? 'revenu' : 'depense', urssaf: rev && isPro(), createdAt: Date.now() });
  F.qui = q && foyer().par.get(q).off ? '' : q;
}
// Le revenu de cette personne peut être soumis à l'URSSAF. Une opération déjà soumise le reste tant qu'on ne change pas la personne.
const quiPro = () => isPro() && (F.qui == null || foyer().pro.includes(F.qui) || (F.mode !== 'new' && !!F.orig && !!F.orig.urssaf && F.qui === F.qui0));
// Choix d'une personne : « Commun », puis chacun (« Qui ? », « Payé par »).
function segGens(seg, ms, v) {
  const sig = JSON.stringify(ms.map(m => [m.id, m.nom, m.couleur]));
  if (seg.dataset.sig !== sig) { // mêmes boutons gardés : le fond du choix glisse
    seg.dataset.sig = sig; seg.classList.remove('has-ind'); seg.classList.toggle('haut', ms.length > 2);
    seg.innerHTML = [['', 'Commun']].concat(ms.map(m => [m.id, m.nom])).map(([id, nom]) => '<button type="button" data-q="' + esc(id) + '">' + avatar(id, 's') + '<span>' + esc(nom) + '</span></button>').join('');
  }
  $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === v)));
}
function quiUi() {
  const box = $('#f-qui-field'), seg = $('#qui-seg');
  box.hidden = F.qui == null || (F.type === 'epargne' && F.op === 'solde');
  if (box.hidden) return;
  const ms = foyer().ms.slice(), cur = foyer().par.get(F.qui); if (cur && cur.off) ms.push(cur);
  segGens(seg, ms, F.qui);
}
$('#qui-seg').addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (!b) return; F.qui = b.dataset.q; F.quiTouched = true; syncSheet(); });
$('#f-label').addEventListener('input', () => { if (F.mode !== 'new' || F.quiTouched || F.qui == null) return; const q = F.qui, p = F.pp; guessQui(); if (F.qui !== q) syncSheet(); else { EV.champ(); if (F.pp !== p) updatePreview(); } });
// Attribution à écrire avec l'opération `id` ([référence, données], ou null si rien ne change). `it` : l'opération enregistrée ;
// `from` : celle qu'elle remplace (un fixe coupé en deux garde sa personne, même si le foyer n'est plus affiché).
function quiDoc(id, it, sel, from) {
  const had = S.qui.find(x => x.id === id), data = v => [doc(ucol('qui'), id), had ? { membre: v } : { membre: v, createdAt: Date.now() }];
  const o = F.orig, seul = quiOf(Object.assign({}, it, { id, createdAt: o && o.id === id ? o.createdAt : Date.now() })); // sans rien écrire
  if (sel == null) {
    if (!from || from === id || !o || o.id !== from) return null;
    const v = quiOf(o); return v === seul && !S.qui.some(x => x.id === from) ? null : data(v || COMMUN);
  }
  const m = foyer().par.get(sel);
  if (seul === sel && (had || !(m && Object.keys(m.taux).length))) return null; // déjà ce qui s'affiche
  return data(sel || COMMUN);
}
// Patch 17 : tout ce qui est rangé à part et suit l'opération ou le fixe `id` : sa personne, qui l'a payé. [[référence, données], …]
// `sel` : ce qui est choisi dans la fenêtre (selF, lu avant de la fermer) ; `from` : le fixe qu'il remplace.
const selF = () => ({ qui: F.qui, pp: F.pp, ab: F.ab, abFin: F.abFin, freq: F.freq, once: F.freq === 'once', mois: EV.moisOp() });
function liens(id, it, sel, from) {
  return [quiDoc(id, it, sel.qui, from), it.type === 'depense' && EV.ecrit(id, sel.pp, from, sel.once, sel.mois), it.type === 'depense' && !sel.once && AB.ecrit(id, sel, from, sel.freq)].filter(Boolean);
}
const lie = (b, L) => L.forEach(([r, d]) => b.set(r, d, { merge: true }));
// Écrit un document avec ce qui le suit, ensemble (jamais l'un sans l'autre).
function setAvecQui(ref, data, q) {
  if (!q.length) return setDoc(ref, data);
  const b = writeBatch(db); b.set(ref, data); lie(b, q); return b.commit();
}

// « Entre vous » (patch 17) : src/entrevous.js.
const EV = creerEntreVous({ $, S, F, CUR, TODAY, esc, elib, eur, ico, pose, riseIn, addM, dShort, MONTHS, pYM, foyer, foyerOn, quiOf, monthData, partsDuMois, presents, isDette, fixeDate, entCovered, avatar, segGens, infoBtn, infoBubble, openPanel, closePanel, blocked, write, toastUndo, plain, ucol, doc, setDoc, deleteDoc, fold, clair, r2, syncSheet: () => syncSheet(), ROW_ACT });

// Abonnements (patch 17) : src/abos.js.
const AB = creerAbos({ $, S, F, CUR, TODAY, esc, elib, eur, ico, pose, riseIn, addM, addD, dShort, hebOk, hebDates, perNext, fixeDate, catFor, foyer, quiOf, quiBadge, infoBtn, infoBubble, openPanel, openCalendar, ucol, doc, ready, cap, ROW_ACT });

// Plafonds et chiffres pour la CAF (patch 17) : src/caf.js.
const CAF = creerCaf({ $, S, CUR, esc, eur0, eurC, cap, clair, ico, pose, mLabel, addM, infoBtn, infoBubble, openPanel, layerOpen: () => layerOpen(pbg), openChoice, openCalendar, blocked, write, toast, foyer, quiOf, monthItems, entCovered, ucol, uref, setDoc, query, where, getDocs: getDocsFromServer, avatar }); // lu sur le serveur : hors ligne, le téléphone pourrait n'avoir que la moitié du mois

// Rappels (patch 17) : src/rappels.js.
const RP = creerRappels({ $, S, LOCK, MASQUE, CUR, TODAY, esc, eur, eurC, sansMontant, clair, isNative, isPro, lsGet, lsSet, addM, addD, dShort, ymd, perId, perDeadline, paiementOf, urssafPeriod, entCovered, ready, monthItems, isDette, fixeDate, abos: () => AB.liste(), openPay: m => openPay(m), openChoice, toast, riseIn, setView: v => setView(v), joinFr, pose });

/* ----- Réglages → Foyer ----- */
const COUL_ORDRE = ['rose', 'turquoise', 'ambre', 'violet', 'vert', 'orange', 'bleu', 'rouge', 'graphite'];
const tauxMembre = (m, y) => { const t = tauxPropre(m, y); return t == null ? rateFor(y) : t; };
function renderFoyer() {
  const f = foyer(), n = f.ms.length, y = NOW.getFullYear();
  renderPartages();
  $('#sh-foyer').textContent = attente().length ? 'Invitation reçue' : n ? (chezMoi() ? '' : 'Partagé · ') + f.ms.map(m => m.nom).join(', ') : 'Vous êtes plusieurs\u00a0?';
  $('#fy-vide').hidden = n > 0; $('#fy-gens').hidden = !n; $('#fy-partage').hidden = n < 2;
  if (!n) return;
  $('#fy-list').innerHTML = f.ms.map(m => '<button type="button" class="row" data-act="mb-open" data-id="' + esc(m.id) + '">' + avatar(m.id) + '<span class="row-main"><span class="row-label">' + esc(m.nom) + '</span><span class="row-meta">' +
    esc(f.pro.includes(m.id) ? 'Auto-entrepreneur · URSSAF ' + pctf(tauxMembre(m, y)) : 'Particulier') + '</span></span>' + ico('right', 'chev') + '</button>').join('');
  $('#fy-add').hidden = n >= MEMBRES_MAX;
  const p0 = f.pro.length ? f.par.get(f.pro[0]) : f.ms[0];
  $('#fy-note').textContent = n < 2 ? 'Ajoute une autre personne pour voir la part de chacun.'
    : 'Sans «\u00a0Qui\u00a0?\u00a0»\u00a0: les revenus vont à ' + f.ms[0].nom + (p0.id !== f.ms[0].id ? ' (soumis à l\'URSSAF\u00a0: à ' + p0.nom + ')' : '') + ', les dépenses en commun.';
  if (n < 2) return;
  const partage = S.settings.foyer.partage;
  $$('#partage-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === partage)));
  $('#partage-hint').textContent = partage === 'egal' ? 'Chacun paie la même part.' : 'Qui gagne plus paie plus, d\'après les revenus nets du mois.';
  const P = ready() && entCovered(CUR) ? partsDuMois(CUR) : null, box = $('#fy-part'), com = P ? r2(P.reduce((a, p) => a + p.commun, 0)) : 0;
  box.hidden = !P || !com;
  if (!box.hidden) box.innerHTML = '<span class="hint">En ' + MONTHS[pYM(CUR).m - 1] + '</span>' + P.map(p => '<div class="r"><span class="l">' + avatar(p.id, 's') + esc(f.par.get(p.id).nom) + '</span><span class="p">' + pcPct(p.part) + '</span><span class="a">' + eur(p.commun) + '</span></div>').join('');
}
// Patch 15 : un problème réglé s'efface 90 jours après (promis dans « Confidentialité »), dès qu'un administrateur ouvre
// l'appli. Une fois par ouverture : refusé ou coupé, il recommence à la suivante.
const PB = { garde: 90, fait: false };
function pbMenage() {
  const vieux = S.pbs.filter(p => p.regle && Date.now() - tsMs(p.regle) > PB.garde * 864e5); if (PB.fait || !vieux.length || !navigator.onLine) return;
  PB.fait = true; const b = writeBatch(db); vieux.slice(0, 400).forEach(p => b.delete(doc(db, 'problemes', p.id))); b.commit().catch(() => {});
}
/* ----- idées, votes et administration (patch 13) : src/commu.js, chargé à l'ouverture de l'écran ----- */
const CM = { load: null, api: null, ko: 0 };
// Un morceau chargé à la demande n'arrive pas : hors ligne ou, appli web laissée ouverte pendant une mise à jour, fichiers remplacés
// (patch 17 : le message disait « hors ligne » dans les deux cas). Depuis, public/sw.js les garde d'avance.
const morceauKo = () => toast(isNative || !navigator.onLine ? 'Écran indisponible hors ligne.' : 'Pofly a été mis à jour\u00a0: recharge la page.', true);
function commuStop() { if (CM.api) CM.api.stop(); }
function commuOpen(sub) {
  if (CM.api) { CM.api.open(sub); return; }
  if (CM.load || Date.now() - CM.ko < 1e4) return;
  CM.load = import('./commu.js').then(m => {
    CM.api = m.creer({ db, S, $, $$, esc, ico, toast, write, errText, needNet, openPanel, closePanel, openChoice, tsMs, dateFr, verLabel, MONTHS, today: () => TODAY, MAIL_RE, version: /^\d/.test(RAW_VERSION) ? RAW_VERSION : '0.0.0', plateforme });
    if (S.ready) render();
  }, () => { CM.load = null; CM.ko = Date.now(); morceauKo(); });
}
['#id-texte', '#pb-texte'].forEach(s => $(s).addEventListener('input', () => { if (CM.api) CM.api.compteur(); }));
$('#adm-form').addEventListener('submit', e => { e.preventDefault(); if (CM.api && CM.api.ajouterAdmin($('#adm-email').value.trim().toLowerCase())) $('#adm-email').value = ''; });
// Suivi : version, type d'appareil, mois de création du compte et dernier jour d'ouverture ; une écriture par jour au plus.
// Se coupe dans À propos (`pf-suivi` = 0) : la ligne de l'appareil est alors effacée.
const suiviOn = () => lsGet('pf-suivi') !== '0';
const plateforme = () => (isNative ? 'android' : /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android|Mobile/.test(navigator.userAgent) ? 'mobile' : 'pc');
function suiviPing(user) {
  const p = plateforme(), key = 'pf-suivi-' + user.uid, sig = TODAY + '|' + RAW_VERSION;
  if (!suiviOn() || lsGet(key) === sig || !/^\d/.test(RAW_VERSION)) return;
  const c = new Date((user.metadata && user.metadata.creationTime) || NaN);
  setDoc(doc(db, 'stats', user.uid + '_' + p), { jour: TODAY, version: RAW_VERSION, plateforme: p, cree: ymd(isNaN(c) ? new Date() : c).slice(0, 7) }).then(() => lsSet(key, sig), () => {});
}
$('#suivi-toggle').addEventListener('change', e => {
  const on = e.target.checked, u = S.user; if (!u) return;
  lsSet('pf-suivi', on ? '1' : '0'); lsDel('pf-suivi-' + u.uid);
  if (on) suiviPing(u); else write(deleteDoc(doc(db, 'stats', u.uid + '_' + plateforme())), 'Suivi coupé et effacé');
});

/* ----- textes légaux et contact (patch 15) : src/textes.js, chargé en arrivant dans À propos ou d'un toucher sur l'écran de connexion ----- */
const TX = { load: null, m: null };
function texteOpen(f) {
  if (TX.m) { f(TX.m); return; }
  if (!TX.load) TX.load = import('./textes.js').then(m => (TX.m = m));
  TX.load.then(f, () => { TX.load = null; morceauKo(); });
}
function texteRend(k) {
  texteOpen(m => {
    if (k === 'apropos') return; // seulement chargé d'avance : la page suivante arrive déjà écrite
    const el = $('#sub-' + k), sig = setWide() ? 'large' : 'seul'; if (el.dataset.sig === sig) return;
    // PC et tablette : la liste reste à gauche et la barre du haut dit « Réglages » ; le titre et le retour sont ici.
    el.dataset.sig = sig;
    el.innerHTML = (sig === 'large' ? '<div class="lg-tete"><button type="button" class="pill back" data-act="sub-back" aria-label="Retour à À propos">' + ico('left') + '</button><h2>' + esc(SUBS[k]) + '</h2></div>' : '') + m.rendu(k, 's', '', ico);
  });
}
function texteAct(a, t) {
  const k = t.dataset.k;
  if (a === 'texte-pli') {
    // L'état se lit sur les en-têtes de cette page : chaque page garde son paragraphe ouvert.
    const boite = t.closest('.lg-fold'), open = t.getAttribute('aria-expanded') !== 'true', autre = $$('.lg-head[aria-expanded="true"]', boite).find(h => h !== t), prev = autre ? autre.dataset.k : '';
    foldToggle({ sel: foldSel(a, k), open, out: open && prev ? foldSel(a, prev) : null,
      apply: () => { // mêmes en-têtes gardés : seuls les textes entrent et sortent
        const neuf = document.createElement('template'); neuf.innerHTML = TX.m.rendu(k.split('-')[1], k[0], open ? k : '', ico);
        $$('.lg-head', boite).forEach(h => { const n = neuf.content.querySelector('[data-k="' + h.dataset.k + '"]'); h.setAttribute('aria-expanded', n.getAttribute('aria-expanded')); if (h.nextElementSibling) h.nextElementSibling.remove(); if (n.nextElementSibling) h.after(n.nextElementSibling); });
      } });
  } else if (a === 'texte-voir') texteOpen(m => { openPanel(m.TEXTES[k].t, m.rendu(k, 'p', '', ico)); });
  else if (a === 'texte-licences') fetch('./licences.txt').then(r => (r.ok ? r.text() : Promise.reject(r.status))).then(x => openPanel('Licences', '<pre class="lg-lic">' + esc(x) + '</pre>'), () => toast('Écran indisponible hors ligne.', true));
  else if (a === 'contact-aide') texteOpen(m => openPanel('Un problème pour te connecter\u00a0?', '<p>Écris-nous depuis l\'email de ton compte et dis-nous ce qui bloque.</p><p><b>' + m.CONTACT + '</b></p><div class="btn-row"><a class="btn primary" href="mailto:' + m.CONTACT + '?subject=' + encodeURIComponent('Pofly\u00a0: connexion') + '">Écrire un email</a><button type="button" class="btn ghost" data-act="contact-copie">Copier l\'adresse</button></div>'));
  else if (a === 'contact-copie') navigator.clipboard.writeText(TX.m.CONTACT).then(() => toast('Adresse copiée'), () => toast('Copie impossible. Note l\'adresse.', true));
}

/* ----- supprimer son compte (patch 15) : src/compte.js, chargé à l'ouverture de la fenêtre ----- */
const CP = { load: null, api: null };
function compteOpen(f) {
  if (CP.api) return Promise.resolve(f(CP.api));
  if (!CP.load) CP.load = import('./compte.js').then(m => (CP.api = m.creer({ db, S, PT, $, esc, isNative, lsGet, lsSet, joinFr, authErr, needNet, blocked, openPanel, layerOpen: () => layerOpen(pbg), riseIn, readAccount, backupFrom, saveBackupFile, bkName, BK, erPlan, erTxt, accepte, OFFLINE_MSG,
    fermer() { LOGIN.part = true; stopReq(); stopData(); stopPartages(); commuStop(); }, couper(u) { if (S.user === u) compteReprise(u); else compteCoupe(u); }, nettoyer: compteFini })));
  return CP.load.then(f, e => { CP.load = null; morceauKo(); throw e; });
}
$('#panel-body').addEventListener('input', e => { if (e.target.id === 'sp-confirm' && CP.api) CP.api.saisie(); });
// Compte supprimé : plus rien à son nom sur l'appareil (l'apparence reste), puis l'appli repart de l'écran de connexion.
function compteFini(uid) {
  const parti = Promise.race([RP.vide(), new Promise(ok => setTimeout(ok, 800))]);
  try { Object.keys(localStorage).filter(k => k.startsWith('pf-') && k.includes(uid)).concat(ER_LOCAL, 'pf-invit', 'pf-tuto', 'pf-accent').forEach(lsDel); } catch (e) { /* stockage indisponible */ }
  try { sessionStorage.setItem('pf-supprime', '1'); } catch (e) { /* le message ne s'affichera pas */ }
  parti.then(() => location.reload());
}
// Coupée en route : elle finit ici. Connexion trop ancienne ou réseau perdu : se reconnecter suffit pour finir.
function compteReprise(user) {
  LOGIN.part = true;
  compteOpen(x => x.reprendre(user)).catch(() => compteCoupe(user));
}
// Pas finie : retour à la connexion, qui le dit. Firebase a parfois déjà fermé la session lui-même (S.user vide) :
// sans cela, l'ancien écran resterait affiché et plus aucun bouton ne répondrait.
function compteCoupe(user) {
  LOGIN.part = false; if (layerOpen(pbg)) closePanel();
  if (S.user && S.user !== user) return;
  LOGIN.msg = 'Reconnecte-toi pour finir la suppression de ton compte.';
  if (S.user) logout(); else { setLoginMode('login'); loginMsg(); show('s-login'); }
}

/* ----- foyer partagé : chacun sur son téléphone (patch 13, niveau 2) ----- */
// Les données restent dans le compte du propriétaire (`users/{son uid}`) : rien n'est copié ni déplacé. Une fiche
// `partages/{uid du propriétaire}_{email invité}` = { de, email, nom, membre, at, invite } donne l'accès (firestore.rules) :
// créée et retirée par le propriétaire, acceptée par l'invité (`invite` = son uid). Le compte ouvert est retenu sur
// l'appareil (`pf-compte-<uid>`). Les versions d'avant ouvrent toujours le compte de la personne.
const PT = { unsubs: [], recus: [], envoyes: [], busy: false, retry: 0 };
const MAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const pid = (uid, email) => uid + '_' + email;
const accepte = x => !!S.user && x.invite === S.user.uid;
const attente = () => PT.recus.filter(x => !accepte(x));
const ficheOuverte = () => (chezMoi() ? null : PT.recus.find(x => x.de === S.compte && accepte(x)) || null);
function moiInvite() { const x = ficheOuverte(), m = x && foyer().par.get(x.membre); return m && !m.off ? m.id : ''; }
function stopPartages() { PT.unsubs.forEach(u => { try { u(); } catch (e) { /* ignoré */ } }); clearTimeout(PT.retry); PT.unsubs = []; PT.recus = []; PT.envoyes = []; PT.busy = false; S.compte = null; document.body.classList.remove('invite'); }
function startPartages(user, email) {
  const docs = snap => snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })).filter(x => typeof x.de === 'string' && typeof x.email === 'string' && x.id === pid(x.de, x.email));
  document.body.classList.toggle('invite', !chezMoi());
  PT.unsubs.push(onSnapshot(query(collection(db, 'partages'), where('email', '==', email)), snap => {
    PT.recus = docs(snap);
    if (!chezMoi() && !ficheOuverte() && !snap.metadata.fromCache) { finPartage(); return; }
    offreFoyer(); renderSoon();
  }, () => {})); // règles pas encore recopiées : pas de foyer partagé, le reste marche comme avant
  PT.unsubs.push(onSnapshot(query(collection(db, 'partages'), where('de', '==', user.uid)), snap => { PT.envoyes = docs(snap); renderSoon(); }, () => {}));
}
// Ouvre un autre compte (id d'un foyer, ou null = le sien) : tout est relu, rien n'est copié de l'un à l'autre.
function ouvrirCompte(id, msg) {
  if (!S.user || S.compte === id) return;
  if (layerOpen(pbg)) closePanel(); if (layerOpen(bg)) closeSheet();
  OB.redo = false; BK.plan = null; BK.list = null; ER.plan = null; // rien de commencé dans un compte ne finit dans l'autre
  S.compte = id; if (id) lsSet('pf-compte-' + S.user.uid, id); else lsDel('pf-compte-' + S.user.uid);
  document.body.classList.toggle('invite', !!id);
  S.month = CUR; S.year = pYM(CUR).y;
  startData();
  if (msg) toast(msg);
}
function finPartage() { if (!chezMoi()) ouvrirCompte(null, 'Ce foyer n\'est plus partagé\u00a0: te voilà sur ton compte'); }
// Invitation reçue : proposée une fois à l'ouverture, puis elle attend dans Réglages → Foyer.
function offreFoyer() {
  const x = attente().find(i => lsGet('pf-invit') !== i.id + '|' + tsMs(i.at)); if (!x) return;
  clearTimeout(PT.retry);
  if ((!S.ready && $('#s-onboard').hidden) || TUTO.on || layerOpen(bg) || layerOpen(pbg) || popOpen()) { PT.retry = setTimeout(offreFoyer, 1500); return; }
  lsSet('pf-invit', x.id + '|' + tsMs(x.at));
  openInvit(x);
}
const nomFoyer = x => 'Foyer de ' + (nomPropre(x.nom) || 'quelqu\'un');
function openInvit(x) {
  openPanel('Foyer partagé', '<div class="inv-top"><span class="av" aria-hidden="true">' + ico('foyer') + '</span><p><b>' + esc(nomPropre(x.nom) || 'Quelqu\'un') + '</b> t\'invite dans son foyer.</p></div>' +
    '<p class="hint">Vous verrez et modifierez le même compte, chacun sur son téléphone. Le tien reste à part.</p><p class="error" id="inv-error" role="alert"></p>' +
    '<div class="btn-row"><button type="button" class="btn ghost" data-act="inv-non" data-id="' + esc(x.id) + '">Refuser</button><button type="button" class="btn primary" data-act="inv-oui" data-id="' + esc(x.id) + '">Rejoindre</button></div>');
}
// Attend la réponse du serveur (l'accès en dépend). Renvoie true si c'est fait.
async function ptWrite(btn, p, errId) {
  PT.busy = true; btn.disabled = true;
  let ok = false, timer;
  try { await Promise.race([p(), new Promise((r, rej) => { timer = setTimeout(() => rej({ code: 'timeout' }), 12000); })]); ok = true; }
  catch (e) { const el = $(errId), c = (e && e.code) || ''; if (el) el.textContent = c === 'timeout' || c === 'unavailable' ? 'Pas de réseau. Réessaie.' : 'Refusé par le serveur. Réessaie plus tard.'; }
  clearTimeout(timer); PT.busy = false; btn.disabled = false;
  return ok;
}
async function invOui(btn) {
  const x = PT.recus.find(i => i.id === btn.dataset.id); if (!x || PT.busy || needNet()) return;
  if (await ptWrite(btn, () => setDoc(doc(db, 'partages', x.id), { invite: S.user.uid }, { merge: true }), '#inv-error')) ouvrirCompte(x.de, 'Bienvenue dans le foyer');
}
function invNon(btn) {
  const x = PT.recus.find(i => i.id === btn.dataset.id); if (!x || needNet()) return;
  if (layerOpen(pbg)) closePanel();
  write(deleteDoc(doc(db, 'partages', x.id)), 'Invitation refusée');
}
function quitterFoyer(btn) {
  const x = ficheOuverte(); if (!x || needNet()) return;
  if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'Confirmer\u00a0: quitter ce foyer'; return; }
  ouvrirCompte(null, 'Tu as quitté ce foyer');
  Promise.resolve(deleteDoc(doc(db, 'partages', x.id))).catch(e => toast(errText(e), true));
}
function openInviter() {
  if (blocked() || !chezMoi()) return;
  const f = foyer(), ms = f.ms.slice(1).filter(m => !PT.envoyes.some(x => x.membre === m.id));
  if (!ms.length) return;
  openPanel('Inviter', (ms.length > 1 ? '<div class="field"><span class="field-label">Qui\u00a0?</span><div class="seg qui' + (ms.length > 2 ? ' haut' : '') + '" id="iv-qui" role="group" aria-label="Qui\u00a0?">' + ms.map((m, i) => '<button type="button" data-act="iv-qui" data-v="' + esc(m.id) + '" aria-pressed="' + !i + '">' + avatar(m.id, 's') + '<span>' + esc(m.nom) + '</span></button>').join('') + '</div></div>' : '') +
    '<div class="field"><label class="field-label" for="iv-mail">' + (ms.length > 1 ? 'Son adresse email' : 'Adresse email de ' + esc(ms[0].nom)) + '</label><input class="input" id="iv-mail" type="email" autocomplete="off" autocapitalize="none" placeholder="email@exemple.fr"></div>' +
    '<p class="hint">Celle de son compte Pofly' + (S.isAdmin ? ' (son accès s\'ouvre en même temps)' : ' (il lui faut déjà un accès)') + '. L\'invitation s\'affichera à l\'ouverture de l\'appli.</p>' +
    '<p class="hint">Cette personne verra et modifiera <b>tout ton compte</b>. Tu peux arrêter quand tu veux.</p>' +
    '<p class="error" id="iv-error" role="alert"></p><div><button type="button" class="btn primary block" data-act="iv-go" data-id="' + esc(ms[0].id) + '">Inviter</button></div>');
  setTimeout(() => { const i = $('#iv-mail'); if (i && layerOpen(pbg)) i.focus({ preventScroll: true }); }, 320);
}
async function inviter(btn) {
  if (PT.busy || blocked() || !chezMoi() || needNet()) return;
  const email = $('#iv-mail').value.trim().toLowerCase(), m = foyer().par.get(btn.dataset.id), err = t => { $('#iv-error').textContent = t; };
  if (!m) return;
  if (!MAIL_RE.test(email) || email.length > 254) return err('Écris son adresse email.');
  if (email === (S.user.email || '').toLowerCase()) return err('C\'est ta propre adresse.');
  if (PT.envoyes.some(x => x.email === email)) return err('Cette adresse est déjà invitée.');
  err('');
  const ref = doc(db, 'partages', pid(S.user.uid, email)), data = { de: S.user.uid, email, nom: foyer().ms[0].nom, membre: m.id, at: serverTimestamp() };
  if (!await ptWrite(btn, () => setDoc(ref, data), '#iv-error')) return;
  closePanel();
  const plus = S.isAdmin && !S.allow.includes(email); // l'administrateur ouvre aussi l'accès à Pofly
  if (plus) write(setDoc(doc(db, 'allowlist', email), { addedAt: serverTimestamp() }));
  toast(m.nom + (plus ? '\u00a0: invitation prête, accès à Pofly ouvert' : '\u00a0: invitation prête'));
}
function retirerAcces(btn) {
  const x = PT.envoyes.find(i => i.id === btn.dataset.id); if (!x || needNet()) return;
  if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'Confirmer'; return; }
  write(deleteDoc(doc(db, 'partages', x.id)), 'Accès retiré');
}
function renderPartages() {
  const f = foyer(), att = attente(), acc = PT.recus.filter(accepte), moi = chezMoi();
  // Côté invité : quel compte est ouvert, invitations en attente
  $('#fy-compte').hidden = !att.length && !acc.length;
  $('#fy-invits').innerHTML = att.map(x => '<div class="req-row"><span class="who"><b>' + esc(nomPropre(x.nom) || 'Quelqu\'un') + '</b><small>t\'invite dans son foyer</small></span><span class="acts"><button type="button" class="btn primary sm" data-act="inv-voir" data-id="' + esc(x.id) + '">Voir</button></span></div>').join('');
  const seg = $('#fy-compte-seg'), sig = JSON.stringify(acc.map(x => [x.de, x.nom]));
  seg.hidden = !acc.length;
  if (seg.dataset.sig !== sig) { seg.dataset.sig = sig; seg.classList.remove('has-ind'); seg.classList.toggle('haut', acc.length > 1); seg.innerHTML = '<button type="button" data-act="compte" data-v="">Mon compte</button>' + acc.map(x => '<button type="button" data-act="compte" data-v="' + esc(x.de) + '"><span>' + esc(nomFoyer(x)) + '</span></button>').join(''); }
  $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === (S.compte || ''))));
  $('#fy-quitter').hidden = moi;
  // Côté propriétaire : qui peut modifier depuis son téléphone
  const tel = $('#fy-tel'), libres = f.ms.slice(1).filter(m => !PT.envoyes.some(x => x.membre === m.id));
  tel.hidden = !moi || (f.ms.length < 2 && !PT.envoyes.length);
  if (tel.hidden) return;
  $('#fy-tel-list').innerHTML = PT.envoyes.map(x => { const m = f.par.get(x.membre); return '<div class="req-row">' + (m ? avatar(m.id) : '') + '<span class="who"><b>' + esc(m ? m.nom : x.email) + '</b><small>' + esc(x.email) + '</small><small>' + (x.invite ? 'Connecté au foyer' : 'Invitation pas encore acceptée') + '</small></span><span class="acts"><button type="button" class="btn ghost sm danger" data-act="iv-del" data-id="' + esc(x.id) + '">Retirer</button></span></div>'; }).join('');
  $('#fy-tel-add').hidden = !libres.length;
}
function setPartage(v) {
  if (blocked() || (v !== 'egal' && v !== 'revenus') || v === S.settings.foyer.partage) return;
  $$('#partage-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  write(setDoc(uref('meta', 'settings'), { foyer: { partage: v } }, { merge: true }), v === 'egal' ? 'Parts égales' : 'Selon les revenus');
}
const MB = { id: null, couleur: 'rose', pro: false };
// Un autre auto-entrepreneur utilise déjà le taux du compte : cette personne a le sien, à part.
const mbPropre = () => { const m = foyer().par.get(MB.id); return !!(m && Object.keys(m.taux).length) || foyer().pro.some(id => id !== MB.id && !Object.keys(foyer().par.get(id).taux).length); };
function openMembre(id) {
  if (blocked()) return;
  const f = foyer(), m = id ? f.par.get(id) : null, pris = f.ms.filter(x => x.id !== id).map(x => x.couleur);
  if (id && !m) return;
  MB.id = id || null; MB.pro = m ? f.pro.includes(m.id) : !f.ms.length && isPro();
  MB.couleur = m ? m.couleur : COUL_ORDRE.find(c => !pris.includes(c)) || COUL_ORDRE[0];
  const y = NOW.getFullYear(), t = tauxPropre(m, y), v = t != null ? t : mbPropre() ? null : S.settings.taux[y] != null || isPro() ? rateFor(y) : null;
  openPanel(m ? m.nom : f.ms.length ? 'Ajouter une personne' : 'Commence par toi',
    '<div class="field"><label class="field-label" for="mb-nom">Prénom ou surnom</label><input class="input" id="mb-nom" maxlength="' + NOM_MAX + '" autocomplete="off" value="' + esc(m ? m.nom : '') + '"></div>' +
    '<div class="field"><span class="field-label">Couleur</span><div class="palette accents" id="mb-coul" role="group" aria-label="Couleur">' + ACCENTS.map(([k, n, l, d]) => { const p = f.ms.find(x => x.id !== id && x.couleur === k); return '<button type="button" class="dot' + (p ? ' taken' : '') + '" data-act="mb-coul" data-v="' + k + '" style="background:' + (isDark() ? d : l) + '" aria-pressed="' + (k === MB.couleur) + '"' + (p ? ' disabled' : '') + ' aria-label="' + n + (p ? ', prise par ' + esc(p.nom) : '') + '">' + ico('check') + '</button>'; }).join('') + '</div></div>' +
    '<div class="field"><span class="field-label">Profil</span><div class="seg" id="mb-pro" role="group" aria-label="Profil"><button type="button" data-act="mb-pro" data-v="0" aria-pressed="' + !MB.pro + '">Particulier</button><button type="button" data-act="mb-pro" data-v="1" aria-pressed="' + MB.pro + '">Auto-entrepreneur</button></div></div>' +
    '<div class="field" id="mb-taux-field"' + (MB.pro ? '' : ' hidden') + '><span class="field-label">Taux URSSAF</span><div class="rate-row"><b>' + y + '</b><input class="input" id="mb-taux" inputmode="decimal" autocomplete="off" placeholder="21,2" value="' + (v == null ? '' : esc(NUM.format(v))) + '" aria-label="Taux URSSAF ' + y + '"><span class="unit">%</span></div>' + (mbPropre() ? '<p class="hint">Versement libératoire compris.</p>' : '') + '</div>' +
    '<p class="error" id="mb-error" role="alert"></p>' +
    '<div><button type="button" class="btn primary block" data-act="mb-save">Enregistrer</button></div>' + (m ? '<div><button type="button" class="btn ghost danger block" data-act="mb-del">Retirer du foyer</button></div>' : ''));
  if (!m) setTimeout(() => { const i = $('#mb-nom'); if (i && layerOpen(pbg)) i.focus({ preventScroll: true }); }, 320);
}
function saveMembre() {
  if (blocked()) return;
  const err = t => { $('#mb-error').textContent = t; }, f = foyer(), y = NOW.getFullYear(), nom = nomPropre($('#mb-nom').value);
  if (!nom) return err('Écris un prénom ou un surnom.');
  if (f.ms.some(m => m.id !== MB.id && fold(m.nom) === fold(nom))) return err('Ce prénom est déjà pris\u00a0: ajoute une lettre.');
  if (!MB.id && f.ms.length >= MEMBRES_MAX) return err(MEMBRES_MAX + ' personnes au plus.');
  // Ajouter quelqu'un qui avait été retiré : il retrouve ses opérations.
  const back = MB.id ? null : f.all.find(m => m.off && fold(m.nom) === fold(nom)), id = MB.id || (back ? back.id : doc(ucol('qui')).id);
  const m = { nom, couleur: MB.couleur, pro: MB.pro }, patch = {};
  if (MB.pro) {
    const v = parseAmount($('#mb-taux').value);
    if (!(v >= 0 && v < 100)) return err('Indique le taux URSSAF, par exemple 21,2.');
    if (mbPropre()) m.taux = { [y]: v }; else if (v !== rateFor(y) || S.settings.taux[y] == null) patch.taux = { [y]: v };
  }
  // Le compte devient auto-entrepreneur dès que quelqu'un l'est. Jamais l'inverse ici : l'URSSAF de tous les mois passés disparaîtrait.
  if (!MB.pro && isPro() && !f.pro.some(x => x !== id)) return err('Ton compte est auto-entrepreneur. Pour changer\u00a0: Mon compte → Profil.');
  if (MB.pro && !isPro()) patch.pro = true;
  const avant = f.par.get(id), now = Date.now();
  if (avant && avant.pro && !MB.pro) m.proFin = now; // ses revenus d'avant restent à son nom
  if (MB.pro && (avant ? !avant.pro && !f.pro.includes(id) : f.all.length)) m.proDebut = now; // les revenus d'avant restent à qui les avait
  if (back) { m.off = false; m.retour = now; } else if (!MB.id) m.createdAt = now;
  // `merge` : les autres personnes et les champs inconnus restent.
  patch.foyer = { membres: { [id]: m } };
  closePanel();
  write(setDoc(uref('meta', 'settings'), patch, { merge: true }), MB.id ? 'Enregistré' : nom + (f.ms.length ? ' fait partie du foyer' : '\u00a0: enregistré'));
}
function delMembre(t) {
  if (blocked()) return;
  const m = foyer().par.get(MB.id); if (!m) return;
  const acces = PT.envoyes.filter(x => x.membre === m.id && chezMoi());
  if (!t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = acces.length ? 'Confirmer\u00a0: son accès s\'arrête aussi' : 'Confirmer\u00a0: ses opérations restent à son nom'; return; }
  closePanel();
  acces.forEach(x => write(deleteDoc(doc(db, 'partages', x.id))));
  const at = Date.now(), set = off => write(setDoc(uref('meta', 'settings'), { foyer: { membres: { [m.id]: off ? { off, retire: at } : { off, retour: at } } } }, { merge: true }));
  set(true);
  toastUndo(m.nom + ' ne fait plus partie du foyer', () => { if (!blocked()) { set(false); toast('Remis comme avant'); } });
}

/* ---------- didacticiel (patch 6, point 9) ---------- */
// Visite sur la vraie appli : l'élément expliqué reste visible dans un « trou » du voile, une bulle en verre (même
// verre que les fenêtres maison) l'explique. Rien n'est écrit : « déjà vu » est gardé sur l'appareil (`pf-tuto` :
// 'propose' = proposé une fois, 'vu' = lancé ou refusé). Toujours relançable depuis Réglages → Mon compte.
const TUTO = { on: false, i: 0, steps: [], rect: null, banner: false, raf: 0, seq: 0 };
const visEl = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const firstVis = sels => { for (const q of sels) { const el = $$(q).find(visEl); if (el) return el; } return null; };
// t : texte de la visite complète ; d : version où c'est arrivé ; n : texte de la mini-visite (sinon t).
// Règle du propriétaire (23/12/2026) : chaque nouveauté ajoute son étape ici, avec sa version. Une carte cachée sur un compte
// vide (budget, note, foyer…) s'explique sur le bouton qui la crée.
function tutoSteps(depuis) {
  const plus = ['.side-add', '.tabbar .fab'], regl = ['.nav [data-view="reglages"]', '.tabbar [data-view="reglages"]'];
  const st = [
    { el: ['#v-mois .hero'], t: $('#hero-mode').hidden ? 'Ici, ce qu\'il te reste ce mois-ci.' : 'Ici, ce qu\'il te reste ce mois-ci. L\'interrupteur montre ton compte en banque ou le reste du mois.' },
    { el: ['#hero-oeil .oeil'], d: '0.2.5', t: 'Touche l\'œil pour cacher tous les montants. Touche-le encore pour les revoir.' },
    { el: plus, d: '0.2.0', t: 'Le +\u00a0: note une dépense, un revenu ou une dette. Glisse la fenêtre vers le bas pour voir un autre écran\u00a0: elle t\'attend en brouillon.', n: 'Une dette\u00a0? Touche + puis «\u00a0Dette\u00a0»\u00a0: Pofly compte les mensualités et te dit quand elle est finie.' },
    { el: plus, d: '0.2.5', t: 'Dans le montant, tape un calcul\u00a0: 12,50\u00a0+\u00a08. Ou écris «\u00a0courses 45\u00a0» dans le libellé.' + (isNative ? ' Appuie longtemps sur l\'icône de Pofly pour ouvrir Dépense ou Revenu.' : '') },
    foyerOn() ? { el: plus, d: '0.2.2', t: 'Dans le +, «\u00a0Qui\u00a0?\u00a0» dit à qui c\'est\u00a0: une personne, ou commun.' } : null,
    foyerOn() ? { el: ['#ev-card'].concat(plus), d: '0.2.5', t: 'Une dépense commune\u00a0? Dans le +, «\u00a0Payé par\u00a0» dit qui l\'a avancée. «\u00a0Entre vous\u00a0» compte combien rendre.' } : null,
    { el: ['#ctx .pill'], d: '0.2.1', t: 'Change de mois avec les flèches. Touche le nom du mois\u00a0: son calendrier montre aussi tes dépenses jour par jour.', n: 'Touche le nom du mois\u00a0: son calendrier montre aussi tes dépenses jour par jour.' },
    { el: ['#ctx [data-act="er-menu"]'], d: '0.2.1', t: 'Les trois points\u00a0: ajoute un budget ou une note, ou efface le mois.', n: 'Les trois points\u00a0: ajoute un budget ou une note du mois.' },
    // Retour sur l'APK 90 : étapes dans l'ordre de la page (URSSAF, puis le calcul), la visite ne fait que descendre.
    isPro() ? { el: ['#urssaf-block'], t: 'Ton URSSAF du mois. Note-la payée ici.' } : null,
    { el: ['#legend .cinfo'], t: 'Touche un ⓘ pour savoir d\'où vient un montant.' },
    { el: ['#pc-card'], d: '0.2.2', t: 'La part de chacun\u00a0: ce qu\'il paie et ce qu\'il lui reste. Touche un prénom pour le détail.' },
    { el: ['#ep-card'], d: '0.2.1', t: 'Ton épargne. Touche un compte pour lui donner un but.' },
    { el: ['#lists'], t: 'Tes opérations, avec leur catégorie. Touche-en une pour la modifier.' },
    { el: ['.nav [data-view="fixes"]', '.tabbar [data-view="fixes"]'], t: 'Fixes\u00a0: ce qui revient chaque semaine, mois ou année.' },
    { el: ['.nav [data-view="fixes"]', '.tabbar [data-view="fixes"]'], d: '0.2.5', t: 'Fixes → Abonnements\u00a0: ce qu\'ils coûtent par mois et par an. Pofly te prévient avant un renouvellement.' },
    { el: ['.nav [data-view="annee"]', '.tabbar [data-view="annee"]'], d: '0.2.1', t: 'Année\u00a0: ton bilan, et où part ton argent, en barres, en courbe ou en anneau.' },
    isPro() ? { el: ['.nav [data-view="annee"]', '.tabbar [data-view="annee"]'], d: '0.2.5', t: 'Année\u00a0: choisis ton activité pour avoir les bons plafonds. «\u00a0Chiffres pour la CAF\u00a0» donne les montants à recopier.' } : null,
    { el: regl, d: isNative ? '0.1.9' : null, t: 'Réglages\u00a0: couleurs, rappel du solde, sauvegarde, import, ' + (isNative ? 'verrou ' : '') + 'et partage.', n: 'Réglages → Mon compte\u00a0: verrouille Pofly avec ton empreinte.' },
    { el: regl, d: '0.2.5', t: 'Réglages → Mon compte → Rappels\u00a0: ' + (isNative ? 'une notification' : 'une ligne en haut de l\'écran') + ' avant ' + (isPro() ? 'l\'URSSAF et ' : '') + 'les gros prélèvements, avec le montant.' },
    { el: regl, d: '0.2.4', t: 'Change le style de Pofly dans Réglages → Apparence\u00a0: Verre, Relief, Bulle ou Calculette.' },
    mvOn('barre') ? { el: ['.tabbar .tab-bg', '.tabbar'], d: '0.2.4', t: 'Glisse le doigt sur la barre du bas\u00a0: la goutte te suit jusqu\'à l\'écran voulu.' } : null,
    foyerOn() ? (chezMoi() ? { el: regl, d: '0.2.2', t: 'Réglages → Foyer\u00a0: invite les autres, vous modifiez le même compte, chacun sur son téléphone.' } : null)
      : { el: regl, d: '0.2.2', t: 'Vous êtes plusieurs\u00a0? Dans Réglages → Foyer, ajoute chaque personne\u00a0: la part de chacun, qui doit combien à qui, et chacun sur son téléphone.' },
    { el: regl, d: '0.2.2', t: 'Une idée\u00a0? Réglages → Tes idées\u00a0: propose-la et vote pour les prochaines nouveautés.' },
    { el: regl, d: '0.2.3', t: 'Un souci\u00a0? Écris-nous dans Réglages → «\u00a0Un problème\u00a0?\u00a0». Ton compte se supprime dans Mon compte. Confidentialité et conditions\u00a0: À propos.' },
    S.isAdmin ? { el: regl, d: '0.2.2', t: 'Réglages → Administration\u00a0: accès, problèmes, idées reçues, votes et suivi de l\'appli.' } : null,
  ];
  if (!isNative) st.forEach(x => { if (x) x.t = x.t.replace('import, et', 'import et'); });
  return st.filter(x => x && (!depuis || (x.d && verNum(x.d) > depuis))).filter(x => firstVis(x.el)).map(x => (depuis && x.n ? Object.assign(x, { t: x.n }) : x));
}
// Mini-visite après une mise à jour (accord du propriétaire, 23/12/2026) : seulement ce qui est arrivé depuis la dernière
// version vue sur cet appareil. Rouverte depuis « À propos » : les nouveautés de cette version.
const verNum = v => { const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v || ''); return m ? m[1] * 1e6 + m[2] * 1e3 + +m[3] : 0; };
const TUTO_NEWS = ['0.1.9', '0.2.0', '0.2.1', '0.2.2', '0.2.3', '0.2.4', '0.2.5']; // versions qui ont au moins une étape (0.1.9 : Android seulement)
let newsFrom = 0;
function tutoStart(depuis) {
  if (!S.ready || TUTO.on) return;
  if (popOpen()) closePop(true);
  if (layerOpen(pbg)) closePanel();
  if (layerOpen(bg)) closeSheet(true);
  if (!depuis) lsSet('pf-tuto', 'vu');
  TUTO.banner = false; renderTutoBanner();
  liveBgScroll(); // retour sur l'APK 91 : fond vivant en pause pendant toute la visite (il fait recalculer le flou des pilules)
  const go = () => {
    TUTO.steps = tutoSteps(depuis); if (!TUTO.steps.length) return;
    TUTO.on = true; TUTO.i = 0; TUTO.rect = null;
    const o = $('#tuto'); o.hidden = false;
    anim(o, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
    tutoShow(1);
  };
  if (S.view !== 'mois' || S.month !== CUR) { S.month = CUR; S.year = pYM(CUR).y; setView('mois'); quandPose(go); } // l'écran est arrivé : mesuré en route, le cadre se posait à côté (tablette lente)
  else { window.scrollTo(0, 0); setTimeout(go, 80); }
}
// Retour sur l'APK 90 (« changement trop brusque », « saut vers le bas ») : d'une étape à l'autre, la bulle part en
// fondu, la page défile en douceur et le trou glisse en même temps jusqu'au nouvel élément (même courbe que le
// surlignage de la barre du bas), puis la bulle revient en ressort. Le trou change de taille image par image (left / top
// / width / height d'un seul élément fixe, sans enfant) : un `scale` réduirait aussi son ombre, qui ne couvrirait plus
// tout l'écran pendant le mouvement.
// Retour sur l'APK 91 (« micro-à-coups » pendant les étapes 1 à 6, pas les 6 à 9 qui ne font pas défiler) : la page
// ne défile plus image par image (défilement réel = événements, en-tête collant et flou des pilules recalculés à chaque
// image). Elle saute d'un coup à sa place finale et son contenu, décalé d'autant, revient en `transform` (animation
// gérée par la carte graphique, même courbe et même durée que le trou) ; le fond vivant est en pause pendant la visite.
const bezier = (x1, y1, x2, y2) => t => {
  let u = t;
  for (let k = 0; k < 8; k++) {
    const x = ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u - t;
    const dx = (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
    if (Math.abs(x) < 1e-5 || !dx) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }
  return ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
};
const GLIDE = bezier(0.3, 0.8, 0.25, 1); // = 'cubic-bezier(.3,.8,.25,1)' du surlignage de la barre du bas
function tutoRect(r, dy) {
  const p = 8, vw = innerWidth, vh = innerHeight, top = r.top - dy, bot = r.bottom - dy;
  const x = Math.max(4, r.left - p), y = Math.max(4, top - p);
  return { x, y, w: Math.min(vw - 4, r.right + p) - x, h: Math.min(vh - 4, bot + p) - y };
}
function tutoHole(R) { Object.assign($('#tuto .tuto-hole').style, { left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' }); }
function tutoShow(dir) {
  const s = TUTO.steps[TUTO.i], el = s && firstVis(s.el);
  if (!el) { tutoEnd(); return; }
  cancelAnimationFrame(TUTO.raf);
  const seq = ++TUTO.seq, bub = $('#tuto .tuto-bub');
  // Défilement voulu : centré, ou sous la barre du haut si l'élément est grand ; rien pour la barre du bas / latérale.
  const r = el.getBoundingClientRect(), vh = innerHeight;
  let dy = 0;
  if (!el.closest('.tabbar, .side, .top')) {
    const topBar = $('.top').getBoundingClientRect().bottom;
    const want = r.height > vh * 0.5 ? r.top - topBar - 12 : r.top + r.height / 2 - vh / 2;
    const max = Math.max(0, document.documentElement.scrollHeight - vh);
    dy = Math.round(Math.max(0, Math.min(max, scrollY + want)) - scrollY);
  }
  const y0 = scrollY, R = tutoRect(r, dy), prev = TUTO.rect;
  TUTO.rect = R;
  const done = out => {
    if (seq !== TUTO.seq || !TUTO.on) return;
    if (out) out.cancel();
    tutoHole(R); tutoText(); tutoBubble(R);
    if (dir) riseIn(bub);
    bub.querySelector('[data-tuto="next"]').focus({ preventScroll: true });
  };
  if (!prev || !dir || !motionOK()) { if (dy) window.scrollTo(0, y0 + dy); done(null); return; }
  const out = anim(bub, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px) scale(.97)' }], { duration: 160, easing: EASE_IN, fill: 'forwards' });
  const D = 460 + Math.min(340, Math.abs(dy) * 0.5);
  if (dy) {
    // Contenu qui défile (bandeaux et écran affiché ; pas l'en-tête collant ni ce qui est fixe).
    const moving = $$('.main > :not(.top)').filter(visEl);
    window.scrollTo(0, y0 + dy);
    moving.forEach(m => anim(m, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: D, easing: 'cubic-bezier(.3,.8,.25,1)' }));
  }
  const t0 = performance.now(), lerp = (a, b, e) => a + (b - a) * e;
  const frame = now => {
    if (seq !== TUTO.seq || !TUTO.on) return;
    const p = Math.min(1, (now - t0) / D), e = GLIDE(p);
    tutoHole({ x: lerp(prev.x, R.x, e), y: lerp(prev.y, R.y, e), w: lerp(prev.w, R.w, e), h: lerp(prev.h, R.h, e) });
    if (p < 1) TUTO.raf = requestAnimationFrame(frame); else done(out);
  };
  TUTO.raf = requestAnimationFrame(frame);
}
function tutoText() {
  $('#tuto-t').textContent = TUTO.steps[TUTO.i].t;
  $('#tuto-n').textContent = (TUTO.i + 1) + ' sur ' + TUTO.steps.length;
  const bub = $('#tuto .tuto-bub');
  bub.querySelector('[data-tuto="prev"]').hidden = TUTO.i === 0;
  bub.querySelector('[data-tuto="next"]').textContent = TUTO.i === TUTO.steps.length - 1 ? 'Terminer' : 'Suivant';
}
// Bulle sous l'élément, ou au-dessus s'il n'y a pas la place.
function tutoBubble(R) {
  const bub = $('#tuto .tuto-bub'), vw = innerWidth, vh = innerHeight;
  const bw = Math.min(340, vw - 24); bub.style.width = bw + 'px';
  const bh = bub.offsetHeight;
  const y = R.y + R.h + 12 + bh <= vh - 12 ? R.y + R.h + 12 : R.y - 12 - bh >= 12 ? R.y - 12 - bh : Math.max(12, vh - bh - 12);
  const x = Math.max(12, Math.min(vw - bw - 12, R.x + R.w / 2 - bw / 2));
  bub.style.left = Math.round(x) + 'px'; bub.style.top = Math.round(y) + 'px';
}
function tutoEnd(silent) {
  if (!TUTO.on) return;
  TUTO.on = false; cancelAnimationFrame(TUTO.raf);
  const o = $('#tuto');
  const a = silent ? null : anim(o, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE_IN, fill: 'forwards' });
  if (a) a.finished.then(() => { if (!TUTO.on) o.hidden = true; a.cancel(); }, () => {}); else o.hidden = true;
}
$('#tuto').addEventListener('click', e => {
  const b = e.target.closest('[data-tuto]'); if (!b) return;
  const c = b.dataset.tuto;
  if (c === 'skip') tutoEnd();
  else if (c === 'prev' && TUTO.i > 0) { TUTO.i--; tutoShow(-1); }
  else if (c === 'next') { if (TUTO.i >= TUTO.steps.length - 1) tutoEnd(); else { TUTO.i++; tutoShow(1); } }
});
window.addEventListener('resize', () => { if (TUTO.on) tutoShow(0); });
// Comptes existants : un bandeau discret une seule fois (après les Nouveautés). Nouveau compte : proposé à l'arrivée.
function renderTutoBanner() {
  const b = $('#tuto-banner'); if (!b) return;
  const news = !NOTES || lsGet('pf-nouveautes') === NOTES_VERSION, st = lsGet('pf-tuto');
  if (st === null && S.ready && !S.readOnly && news && !S.justOnboarded && !layerOpen(pbg) && !$('#app').hidden) { lsSet('pf-tuto', 'propose'); TUTO.banner = true; }
  const show = TUTO.banner && !TUTO.on;
  if (show && b.hidden) { b.hidden = false; riseIn(b); } else if (!show) b.hidden = true;
}
// Patch 7 (point 10) : rappel de sauvegarde pour les comptes sans copie automatique sur Google Drive, une ligne
// discrète au plus une fois par mois. Sur l'appareil, `pf-copie-<uid>` = 'AAAA-MM-JJ' : date à partir de laquelle elle
// s'affiche (posée à J+14 la première fois qu'il y a des données) ; « Plus tard » ou « Sauvegarder » : J+30 ;
// une sauvegarde faite : J+60.
const bkrKey = () => 'pf-copie-' + (S.user ? S.user.uid : '');
function bkRemindSet(days) { if (S.user) lsSet(bkrKey(), addD(ymd(new Date()), days)); }
function renderBkRemind() {
  const b = $('#bk-remind'); if (!b) return;
  let show = false;
  if (S.ready && S.user && ready() && !S.readOnly && chezMoi() && !bkCfg().drive && !TUTO.on && !TUTO.banner && $('#offline').hidden &&
    (S.entries.length || S.recurring.length || S.periodiques.length || S.hebdo.length || S.epargne.length || S.dettes.length)) {
    const v = lsGet(bkrKey());
    if (!DATE_RE.test(v || '')) bkRemindSet(14); else show = TODAY >= v;
  }
  if (show && b.hidden) { b.hidden = false; riseIn(b); } else if (!show) b.hidden = true;
}
function tutoOffer() {
  if (!S.ready || lsGet('pf-tuto') !== null || layerOpen(bg) || layerOpen(pbg)) return;
  lsSet('pf-tuto', 'propose');
  openPanel('Bienvenue sur Pofly', '<p>On fait le tour en 1 minute ?</p><div class="btn-row"><button type="button" class="btn ghost" data-act="tuto-later">Plus tard</button><button type="button" class="btn primary" data-act="tuto-start">Oui</button></div>');
}

/* ---------- import d'un tableau ou d'un relevé de banque (patch 6, points 1 et 1 bis) ---------- */
// Tout se fait sur l'appareil. L'import ne fait qu'AJOUTER des documents (jamais modifier ni supprimer ce qui existe) ;
// la liste de ce qu'il a créé est gardée sur l'appareil (`pf-import-<uid>`) pour « Annuler le dernier import ».
// Identifiants calculés d'après chaque ligne : réimporter le même fichier ne crée aucun doublon.
// Relevé : chaque ligne est d'abord rapprochée de ce qui est déjà noté (opération à ±3 jours, fixe du mois, URSSAF
// payée, épargne), pour ne jamais compter deux fois ; puis les fixes repérés, puis le reste, à cocher.
let IMPORTER = null;
const loadImporter = () => IMPORTER || (IMPORTER = import('./importer.js').catch(() => { IMPORTER = null; morceauKo(); return null; }));
const IMP = { I: null, kind: null, name: '', sheets: null, sheet: 0, g: null, positive: 'depense', rows: null, ops: [], bad: 0, needSign: false, balance: null, have: null, urs: false, plan: null, busy: false };
const impLogKey = () => 'pf-import-' + (S.user ? cuid() : '');
async function impFile(input, kind) {
  const f = input.files && input.files[0]; input.value = '';
  if (!f || blocked() || needNet() || IMP.busy) return;
  IMP.busy = true; toast('Lecture du fichier…');
  try {
    const I = await loadImporter(); if (!I) return;
    const res = await I.readImport(f);
    Object.assign(IMP, { I, kind, name: f.name, sheets: null, sheet: 0, g: null, rows: null, positive: 'depense', balance: null, have: null, urs: false, plan: null });
    if (res.kind === 'ops') Object.assign(IMP, { ops: res.ops, bad: 0, needSign: false, balance: res.balance });
    else { IMP.sheets = res.sheets; IMP.sheet = Math.max(0, res.sheets.findIndex(x => x.rows.length >= 2)); impGuess(); }
    await impLoadHave();
    hideToast();
    impOpen();
  } catch (e) { toast((e && e.message) || 'Ce fichier n\'a pas pu être lu.', true); }
  finally { IMP.busy = false; }
}
function impGuess() { IMP.rows = IMP.sheets[IMP.sheet].rows; IMP.g = IMP.I.guessColumns(IMP.rows); impOps(); }
function impOps() {
  const r = IMP.I.rowsToOps(IMP.rows, IMP.g, IMP.positive);
  Object.assign(IMP, { ops: r.ops, bad: r.bad, needSign: IMP.kind === 'table' && r.needSign });
  if (IMP.kind === 'bank') IMP.balance = IMP.g.map.balance >= 0 ? IMP.I.balanceOf(r.ops) : null;
}
// Opérations déjà notées autour des dates du fichier (lues sur le serveur : jamais une liste incomplète).
async function impLoadHave() {
  const ms = IMP.ops.map(o => o.date.slice(0, 7)).sort();
  if (!ms.length) { IMP.have = { ids: new Set(), list: [] }; return; }
  const snap = await fromServer(getDocsFromServer(query(ucol('entries'), where('month', '>=', addM(ms[0], -1)), where('month', '<=', addM(ms[ms.length - 1], 1)))));
  const list = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
  IMP.have = { ids: new Set(list.map(x => x.id)), list };
}
function impOpen() {
  if (!IMP.ops.length) { toast('Aucune opération trouvée dans ce fichier' + (IMP.g ? ' : vérifie les colonnes.' : '.'), true); if (!IMP.g) return; }
  if (IMP.kind === 'bank') IMP.plan = impBankPlan();
  openPanel(IMP.kind === 'bank' ? 'Importer un relevé' : 'Importer un tableau', clair(() => (IMP.kind === 'bank' ? impBankHtml() : impTableHtml())));
}
function impRedraw() {
  const body = $('#panel-body'), y = panel.scrollTop;
  if (IMP.kind === 'bank') IMP.plan = impBankPlan();
  body.innerHTML = clair(() => (IMP.kind === 'bank' ? impBankHtml() : impTableHtml()));
  panel.scrollTop = y;
}
// Colonnes devinées, modifiables (CSV, Excel).
function impColName(i) {
  const g = IMP.g; if (i < 0) return 'Aucune';
  const r = IMP.rows.slice(g.head + 1).find(x => x[i] !== '' && x[i] != null), v = r ? String(r[i]).slice(0, 22) : '';
  return g.names[i] + (v ? ' · « ' + v + ' »' : '');
}
function impColsHtml() {
  if (!IMP.g) return '';
  const M = IMP.g.map, dc = M.amount < 0 && (M.debit >= 0 || M.credit >= 0 || IMP.g.dc);
  const row = (k, lbl) => '<div class="field imp-col"><span class="field-label">' + lbl + '</span><button type="button" class="input pick" data-act="imp-col" data-k="' + k + '" aria-haspopup="listbox" aria-expanded="false"><span>' + esc(impColName(M[k])) + '</span>' + ico('down') + '</button></div>';
  return (IMP.sheets && IMP.sheets.length > 1 ? '<div class="field imp-col"><span class="field-label">Feuille</span><button type="button" class="input pick" data-act="imp-sheet" aria-haspopup="listbox" aria-expanded="false"><span>' + esc(IMP.sheets[IMP.sheet].name || 'Feuille ' + (IMP.sheet + 1)) + '</span>' + ico('down') + '</button></div>' : '') +
    '<div class="imp-cols">' + row('date', 'Date') + row('label', 'Libellé') + (dc ? row('debit', 'Débit') + row('credit', 'Crédit') : row('amount', 'Montant')) + '</div>';
}
function impColPick(t) {
  const k = t.dataset.k, M = IMP.g.map;
  const opts = IMP.g.names.map((n, i) => ({ v: String(i), label: impColName(i) }));
  if (k === 'amount') opts.push({ v: 'dc', label: 'Deux colonnes : débit et crédit' });
  if (k === 'debit' || k === 'credit') opts.unshift({ v: '-1', label: 'Aucune' }), opts.push({ v: 'amt', label: 'Une seule colonne Montant' });
  openChoice({ anchor: t, label: t.closest('.imp-col').querySelector('.field-label').textContent, value: String(M[k]), options: opts, width: 300, onPick: async v => {
    if (v === 'dc') { M.amount = -1; IMP.g.dc = true; }
    else if (v === 'amt') { M.debit = -1; M.credit = -1; IMP.g.dc = false; }
    else { const i = +v; for (const kk of Object.keys(M)) if (kk !== k && M[kk] === i && i >= 0) M[kk] = -1; M[k] = i; }
    impOps();
    try { await impLoadHave(); } catch (e) { toast(e.message || OFFLINE_MSG, true); }
    impRedraw();
  } });
}
const impRowHtml = (label, date, amount) => '<div class="row static"><span class="row-main"><span class="row-label">' + esc(label) + '</span><span class="row-meta">' + esc(dShort(date) + ' ' + date.slice(0, 4)) + '</span></span><span class="row-amt' + (amount > 0 ? ' in' : '') + '">' + (amount > 0 ? '+' : MINUS) + eur(Math.abs(amount)) + '</span></div>';
function impTableLines() {
  const ids = IMP.I.lineIds(IMP.ops, 'imt');
  return IMP.ops.map((o, i) => {
    const rev = o.amount > 0, a = Math.abs(o.amount), label = o.label.replace(/\s+/g, ' ').trim().slice(0, 80);
    const dup = IMP.have.ids.has(ids[i]) || IMP.have.list.some(e => e.date === o.date && Math.abs(Number(e.amount) - a) < 0.005 && (e.type === 'revenu') === rev && fold(e.label) === fold(label));
    return { id: ids[i], date: o.date, amount: o.amount, label, dup };
  });
}
function impTableHtml() {
  return '<p class="hint">' + esc(IMP.name) + ' · ' + plural(IMP.ops.length, 'opération') + '</p>' + impColsHtml() +
    (IMP.needSign ? '<div class="field"><span class="field-label">Ces montants sont des</span><div class="seg" id="imp-sign"><button type="button" data-act="imp-sign" data-v="depense" aria-pressed="' + (IMP.positive !== 'revenu') + '">Dépenses</button><button type="button" data-act="imp-sign" data-v="revenu" aria-pressed="' + (IMP.positive === 'revenu') + '">Revenus</button></div></div>' : '') +
    '<div id="imp-trest">' + impTableRest() + '</div>';
}
// Sous « Dépenses / Revenus » : redessiné seul quand on change de sens (le .seg est gardé, sa transition se joue).
function impTableRest() {
  const L = impTableLines(), add = L.filter(l => !l.dup), dups = L.length - add.length;
  const notes = [dups ? plural(dups, 'ligne') + ' déjà dans Pofly' : '', IMP.bad ? plural(IMP.bad, 'ligne') + ' sans date, libellé ou montant' : ''].filter(Boolean);
  return (isPro() && add.some(l => l.amount > 0) ? '<label class="check"><span>Revenus soumis à l\'URSSAF<small>Ton chiffre d\'affaires. Pas la CAF ni un salaire.</small></span><input type="checkbox" data-imp="urs"' + (IMP.urs ? ' checked' : '') + '></label>' : '') +
    (add.length ? '<h3>Aperçu</h3><div>' + add.slice(0, 6).map(l => impRowHtml(l.label, l.date, l.amount)).join('') + '</div>' + (add.length > 6 ? '<p class="hint">Et ' + plural(add.length - 6, 'autre') + '.</p>' : '') : '') +
    (notes.length ? '<p class="hint">' + esc(notes.join(' · ')) + '.</p>' : '') +
    '<div><button type="button" class="btn primary block" data-act="imp-go"' + (add.length ? '' : ' disabled') + '>' + (add.length ? 'Ajouter ' + plural(add.length, 'opération') : 'Rien à ajouter') + '</button></div>';
}
const perTxt = id => (/T\d$/.test(id) ? 'du ' + ['1er', '2e', '3e', '4e'][+id.slice(-1) - 1] + ' trimestre ' + id.slice(0, 4) : deM(id));
// Relevé : rapprochement ligne par ligne (les choix déjà faits à l'écran sont gardés d'un calcul à l'autre).
function impBankPlan() {
  const I = IMP.I, ids = I.lineIds(IMP.ops, 'imb'), old = IMP.plan, pro = isPro(), accts = epOn() ? comptes() : [];
  const lines = IMP.ops.map((o, i) => {
    const label = I.cleanLabel(o.label) || o.label.slice(0, 40), prev = old && old.lines.find(x => x.id === ids[i]);
    return { i, id: ids[i], date: o.date, amount: o.amount, raw: o.label, label: prev ? prev.label : label, key: catKey(label), st: 'add', on: prev ? prev.on : true, urs: prev ? prev.urs : false };
  });
  const usedE = new Set(), usedF = new Set(), near = (a, b) => Math.abs(new Date(a) - new Date(b)) <= 3 * 864e5 + 3600e3;
  const versN = S.dettesVers.filter(v => versementOk(v) && S.dettes.some(d => d.id === v.dette));
  const holds = (x, raw) => { const k = fold(x.label); return k.length >= 4 && fold(raw).includes(k); };
  for (const l of lines) {
    const rev = l.amount > 0, a = Math.abs(l.amount), m = l.date.slice(0, 7);
    if (IMP.have.ids.has(l.id) || S.epargne.some(x => x.id === l.id)) { l.st = 'known'; l.op = l.id; continue; }
    const e = IMP.have.list.find(x => !usedE.has(x.id) && DATE_RE.test(x.date || '') && near(x.date, l.date) && Math.abs(Number(x.amount) - a) < 0.005 && (x.type === 'revenu') === rev);
    if (e) { usedE.add(e.id); l.st = 'known'; l.op = e.id; continue; }
    // Remboursement en plus d'une dette : reconnu comme une opération (± 3 jours, même en changeant de mois).
    const dv = rev ? null : versN.find(x => !usedE.has(x.id) && near(x.date, l.date) && Math.abs(x.montant - a) < 0.005);
    if (dv) { usedE.add(dv.id); l.st = 'known'; l.op = dv.id; continue; }
    const fx = monthItems(m);
    let hit = null;
    for (const x of fx.recs.concat(fx.pers, fx.dets)) { const k = x.id + '|' + m; if (!usedF.has(k) && (x.type === 'revenu') === rev && (Math.abs(Number(x.amount) - a) < 0.005 || holds(x, l.raw))) { hit = k; break; } }
    if (!hit) for (const x of fx.hebs) { if ((x.type === 'revenu') !== rev || !(Math.abs(x.unit - a) < 0.005 || holds(x, l.raw))) continue; const d = x.dates.find(dd => near(dd, l.date) && !usedF.has(x.id + '|' + dd)); if (d) { hit = x.id + '|' + d; break; } }
    if (hit) { usedF.add(hit); l.st = 'known'; continue; }
    if (pro && !rev && /urssaf/.test(fold(l.raw))) {
      l.pid = perId(addM(m, -1)); // payée ce mois-ci : la période d'avant (mois ou trimestre)
      const p = paiementOf(l.pid);
      if (p && p.payee) { l.st = 'known'; continue; }
      if (!lines.some(o => o !== l && o.st === 'urs' && o.pid === l.pid)) { l.st = 'urs'; continue; }
    }
    const fr = fold(l.raw), c = accts.find(x => x.label.length >= 3 && fr.includes(fold(x.label)));
    if (c) { l.st = 'ep'; l.acc = c.label; }
  }
  const actives = S.recurring.concat(S.periodiques, S.hebdo, dettes().map(({ d, e }) => ({ type: 'depense', label: d.label, end: e.fin ? e.fin.slice(0, 7) : null }))).filter(r => !r.end || r.end >= CUR);
  const dmax = lines.reduce((a, l) => (l.date > a ? l.date : a), '');
  const fixes = I.detectFixes(lines.filter(l => l.st === 'add').map(l => ({ i: l.i, date: l.date, amount: l.amount, key: l.key, label: l.label })), dmax)
    .filter(f => !actives.some(r => (r.type === 'revenu') === (f.type === 'revenu') && (fold(r.label) === fold(f.label) || catKey(r.label) === f.key)))
    .map(f => { const p = old && old.fixes.find(x => x.key === f.key && x.start === f.start); return Object.assign(f, { on: p ? p.on : true }); });
  let solde = null;
  const Ls = lastSolde();
  if (IMP.balance && (!Ls || IMP.balance.date > Ls.date)) solde = { montant: IMP.balance.montant, date: IMP.balance.date, on: old && old.solde ? old.solde.on : true };
  return { lines, fixes, solde, askSolde: !solde && !!dmax && (!Ls || dmax > Ls.date), dmax };
}
function impRestHtml() {
  const P = IMP.plan, inFix = new Set(), pro = isPro();
  P.fixes.forEach(f => { if (f.on) f.idx.forEach(i => inFix.add(i)); });
  const rest = P.lines.filter(l => l.st === 'add' && !inFix.has(l.i)).sort((a, b) => b.date.localeCompare(a.date));
  if (!rest.length) return '';
  return '<div class="group-head"><h3>Opérations · ' + rest.length + '</h3><span class="gh-tools"><button type="button" class="link" data-act="imp-all" data-v="1">Tout</button><button type="button" class="link" data-act="imp-all" data-v="0">Rien</button></span></div>' +
    '<div class="imp-lines">' + rest.map(l => '<div class="imp-line' + (l.on ? '' : ' off') + '" data-i="' + l.i + '">' +
      '<input class="input imp-lab" data-imp="lab" data-i="' + l.i + '" value="' + esc(l.label) + '" maxlength="80" aria-label="Libellé">' +
      '<span class="imp-meta">' + esc(dShort(l.date)) + ' · <b class="' + (l.amount > 0 ? 'in' : '') + '">' + (l.amount > 0 ? '+' : MINUS) + esc(eur(Math.abs(l.amount))) + '</b>' +
      (pro && l.amount > 0 ? '<button type="button" class="tag imp-urs" data-act="imp-urs" data-i="' + l.i + '" aria-pressed="' + l.urs + '">URSSAF</button>' : '') + '</span>' +
      '<label class="check imp-sw"><input type="checkbox" data-imp="l" data-i="' + l.i + '"' + (l.on ? ' checked' : '') + ' aria-label="Ajouter cette opération"></label></div>').join('') + '</div>';
}
function impBankHtml() {
  const P = IMP.plan, L = P.lines;
  if (!L.length) return '<p class="hint">' + esc(IMP.name) + '</p>' + impColsHtml() + '<p class="notice">Aucune opération lue : vérifie les colonnes.</p>';
  const d0 = L.reduce((a, l) => (l.date < a ? l.date : a), L[0].date), d1 = P.dmax;
  const known = L.filter(l => l.st === 'known').length, urs = L.filter(l => l.st === 'urs'), eps = L.filter(l => l.st === 'ep');
  const sw = (attr, on, title, sub) => '<label class="check"><span>' + esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><input type="checkbox" ' + attr + (on ? ' checked' : '') + '></label>';
  let h = '<p class="hint">' + esc(IMP.name) + ' · du ' + esc(dShort(d0)) + ' au ' + esc(dShort(d1) + ' ' + d1.slice(0, 4)) + ' · ' + plural(L.length, 'ligne') + '</p>' + impColsHtml();
  if (P.solde) h += '<h3>Solde du compte</h3>' + sw('data-imp="solde"', P.solde.on, eur(P.solde.montant) + ' le ' + dShort(P.solde.date), 'Ce qui est prévu sur ton compte repart de là.');
  else if (P.askSolde) h += '<h3>Solde du compte</h3><div class="field"><span class="field-label">Ton solde le ' + esc(dShort(d1)) + ' (facultatif)</span><div class="amount-wrap small"><input id="imp-solde" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Solde en euros"><span>€</span></div><p class="hint">« − » devant si tu es à découvert.</p></div>';
  if (known) h += '<p class="notice">' + plural(known, 'ligne') + ' déjà dans Pofly : rien à ajouter.</p>';
  if (urs.length) h += '<h3>URSSAF payée</h3>' + urs.map(l => sw('data-imp="l" data-i="' + l.i + '"', l.on, 'URSSAF ' + perTxt(l.pid) + ' : ' + eur(Math.abs(l.amount)), 'payée le ' + dShort(l.date))).join('');
  if (eps.length) h += '<h3>Épargne</h3>' + eps.map(l => sw('data-imp="l" data-i="' + l.i + '"', l.on, l.acc + ' : ' + (l.amount < 0 ? 'mis de côté ' : 'repris ') + eur(Math.abs(l.amount)), dShort(l.date))).join('');
  if (P.fixes.length) h += '<h3>Fixes repérés</h3>' + P.fixes.map((f, k) => sw('data-imp="fix" data-k="' + k + '"', f.on, f.label + ' : ' + (f.type === 'revenu' ? '+' : MINUS) + eur(f.amount), 'le ' + (f.day === 1 ? '1er' : f.day) + ' de chaque mois, depuis ' + mShort(f.start))).join('');
  h += '<div id="imp-rest">' + impRestHtml() + '</div>';
  return h + '<div><button type="button" class="btn primary block" data-act="imp-go">Ajouter</button></div>';
}
$('#panel-body').addEventListener('change', e => {
  const t = e.target, k = t.dataset && t.dataset.imp; if (!k) return;
  if (k === 'urs') { IMP.urs = t.checked; return; }
  const P = IMP.plan; if (!P) return;
  if (k === 'solde' && P.solde) P.solde.on = t.checked;
  else if (k === 'l') { const l = P.lines[+t.dataset.i]; if (l) { l.on = t.checked; const r = t.closest('.imp-line'); if (r) r.classList.toggle('off', !t.checked); } }
  else if (k === 'fix') {
    const f = P.fixes[+t.dataset.k]; if (!f) return;
    f.on = t.checked;
    const box = $('#imp-rest'); box.innerHTML = clair(impRestHtml);
    if (!t.checked) cascadeIn($$('.imp-line', box).filter(x => f.idx.includes(+x.dataset.i)), { max: 8, dy: 8, step: 26 });
  }
});
$('#panel-body').addEventListener('input', e => {
  const t = e.target; if (!(t.dataset && t.dataset.imp === 'lab') || !IMP.plan) return;
  const l = IMP.plan.lines[+t.dataset.i]; if (l) l.label = t.value;
});
// Écritures par lots (500 au plus par lot dans Firestore) ; ce qui est créé est noté pour pouvoir l'annuler.
function impWrite(list, msg) {
  const refs = [];
  const jobs = [];
  for (let k = 0; k < list.length; k += 400) {
    const b = writeBatch(db);
    // prev : le document tel qu'il était avant l'import (s'il existait), remis tel quel par « Annuler ».
    for (const [col, id, data, merge, prev] of list.slice(k, k + 400)) { const r = id ? doc(ucol(col), id) : doc(ucol(col)); if (merge) b.set(r, data, { merge: true }); else b.set(r, data); refs.push(prev ? [col, r.id, prev] : [col, r.id]); }
    jobs.push(b.commit());
  }
  lsSet(impLogKey(), JSON.stringify({ at: Date.now(), refs }));
  write(Promise.all(jobs));
  toastUndo(msg, () => impUndo(true));
  closePanel(); renderImpLast();
}
async function impGo() {
  if (blocked() || needNet() || IMP.busy) return;
  const now = Date.now(), pro = isPro(), list = [];
  let n = 0;
  if (IMP.kind === 'table') {
    for (const l of impTableLines()) if (!l.dup) {
      const rev = l.amount > 0;
      list.push(['entries', l.id, { type: rev ? 'revenu' : 'depense', label: l.label, amount: Math.abs(l.amount), urssaf: rev && pro && IMP.urs, date: l.date, month: l.date.slice(0, 7), createdAt: now + n++ }]);
    }
  } else {
    const P = IMP.plan, inFix = new Set();
    P.fixes.forEach(f => { if (f.on) f.idx.forEach(i => inFix.add(i)); });
    let sd = null;
    if (P.solde && P.solde.on) { list.push(['soldes', null, { montant: P.solde.montant, date: P.solde.date, createdAt: now + n++ }]); sd = P.solde.date; }
    else if (P.askSolde && $('#imp-solde') && $('#imp-solde').value.trim()) {
      const a = IMP.I.parseNum($('#imp-solde').value);
      if (a == null) { toast('Solde : indique un montant, par exemple 1 250,40.', true); return; }
      list.push(['soldes', null, { montant: a, date: P.dmax, createdAt: now + n++ }]); sd = P.dmax;
    }
    // Opération retrouvée dans le relevé mais notée « pas encore passée » : elle est dans le nouveau solde,
    // donc passée (sinon elle serait comptée deux fois dans ce qui est prévu sur le compte).
    if (sd) for (const l of P.lines) if (l.st === 'known' && l.op && l.date <= sd) { const p = pointageOf(l.op); if (p && p.passee === false) list.push(['pointages', l.op, { passee: true, createdAt: now + n++ }, true, plain(p)]); }
    for (const l of P.lines) {
      if (!l.on) continue;
      const a = Math.abs(l.amount), month = l.date.slice(0, 7);
      if (l.st === 'urs' && !(paiementOf(l.pid) && paiementOf(l.pid).payee)) { const old = S.urssafPay.find(x => x.id === l.pid); list.push(['urssaf', l.pid, { payee: true, date: l.date, montant: a, createdAt: now + n++ }, true, old ? plain(old) : null]); }
      else if (l.st === 'ep') list.push(['epargne', l.id, { op: l.amount < 0 ? 'depot' : 'retrait', label: l.acc, amount: a, date: l.date, month, createdAt: now + n++ }]);
      else if (l.st === 'add' && !inFix.has(l.i)) list.push(['entries', l.id, { type: l.amount > 0 ? 'revenu' : 'depense', label: (l.label || '').trim().slice(0, 80) || l.raw.slice(0, 80), amount: a, urssaf: pro && l.amount > 0 && l.urs, date: l.date, month, createdAt: now + n++ }]);
    }
    for (const f of P.fixes) if (f.on) {
      const id = doc(ucol('recurring')).id;
      list.push(['recurring', id, { type: f.type, label: f.label, amount: f.amount, urssaf: false, start: f.start, end: null, createdAt: now + n++ }]);
      if (f.day > 1) list.push(['jours', id, { jour: f.day, createdAt: now }]);
    }
  }
  if (!list.length) { toast('Rien de coché à ajouter.'); return; }
  // Copie de sécurité sur Google Drive avant l'import, si les copies Drive sont activées (sans attendre plus de 8 s).
  const de = cuid();
  if (bkCfg().drive) { IMP.busy = true; toast('Copie de tes données sur Google Drive…'); try { await Promise.race([driveBackup(false, true), new Promise(r => setTimeout(r, 8000))]); } finally { IMP.busy = false; } }
  if (!S.user || cuid() !== de) return; // un autre compte a été ouvert entre-temps
  const nE = list.filter(x => x[0] === 'entries').length, nF = list.filter(x => x[0] === 'recurring').length;
  impWrite(list, [nE ? plural(nE, 'opération') : '', nF ? plural(nF, 'fixe') : ''].filter(Boolean).join(' et ') + (nE + nF ? ' ajouté' + (nE + nF > 1 ? 's' : '') : 'Import fait'));
}
function impLast() { try { const o = JSON.parse(lsGet(impLogKey()) || 'null'); return o && Array.isArray(o.refs) && o.refs.length ? o : null; } catch (e) { return null; } }
function impUndo(now) {
  const o = impLast(); if (!o || blocked()) return;
  const jobs = [];
  // Créé par l'import : retiré ; déjà là avant (URSSAF « pas encore », pointage) : remis tel qu'il était.
  for (let k = 0; k < o.refs.length; k += 400) { const b = writeBatch(db); o.refs.slice(k, k + 400).forEach(([c, id, prev]) => { const r = doc(ucol(c), id); if (prev && typeof prev === 'object') b.set(r, prev); else b.delete(r); }); jobs.push(b.commit()); }
  lsSet(impLogKey(), '');
  write(Promise.all(jobs), now ? 'Import annulé' : 'Dernier import annulé');
  renderImpLast();
}
function renderImpLast() {
  const box = $('#imp-last'); if (!box) return;
  const o = impLast();
  box.hidden = !o;
  if (o) { const d = new Date(o.at); box.innerHTML = '<p class="hint">Dernier import le ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' : ' + plural(o.refs.length, 'élément') + '.</p><div><button type="button" class="btn ghost danger" data-act="imp-undo">Annuler le dernier import</button></div>'; }
}
$('#imp-table').addEventListener('change', e => impFile(e.target, 'table'));
$('#imp-bank').addEventListener('change', e => impFile(e.target, 'bank'));

/* ---------- effacer des données (patch 8) ---------- */
// Un jour, un mois, une année (Réglages → Mes données, ou « ⋯ » en haut des écrans Mois et Année), ou tout remettre à
// zéro. Règle n°1 : rien ne doit se perdre par erreur.
// - Tout est relu sur le serveur juste avant (`readAccount`, comme une sauvegarde), jamais depuis S.entries (seule une
//   fenêtre des opérations est chargée).
// - Une copie complète du compte est faite avant (Google Drive si activé, sinon fichier) ; si elle échoue, rien n'est effacé.
// - Une période : opérations (`entries`), épargne (`epargne`), remboursements en plus d'une dette (`dettes-versements`,
//   patch 10 ; les dettes restent, comme les fixes) et soldes notés (`soldes`) datés dedans, leurs `pointages`
//   `qui` (patch 13) et `avances` (patch 17), `remboursements` entre vous datés dedans, paiements URSSAF (`urssaf`) des périodes entièrement comprises et notes (`notes`, patch 12) des mois compris. Jamais les
//   fixes (`recurring`, `periodiques`, `hebdo`, `jours`), les catégories corrigées, les budgets ni les buts d'épargne. « Annuler » réécrit les documents tels qu'ils étaient (gardés en mémoire).
// - Tout remettre à zéro : toutes les collections de `users/{uid}`, puis `meta/settings` en dernier (→ premier démarrage
//   guidé) ; jamais `allowlist`, `admins` ni `demandes`. « SUPPRIMER » à taper. Retour possible par « Remettre une copie ».
// Effacements par lots de 500 au plus (limite de writeBatch). Rien à changer dans firestore.rules.
const ER = { mode: 'mois', jour: null, mois: null, annee: null, busy: false, plan: null, req: 0 };
const ER_LOCAL = ['pf-urs-plus-tard', 'pf-solde-plus-tard', 'pf-offre-ep']; // + pf-import-<uid> ; l'apparence de l'appareil reste
function erVal(mode) { return mode === 'jour' ? ER.jour || TODAY : mode === 'mois' ? ER.mois || CUR : String(ER.annee || NOW.getFullYear()); }
function erLabel(kind, v) { return kind === 'jour' ? 'le ' + dShort(v) + ' ' + v.slice(0, 4) : kind === 'mois' ? mLabel(v) : v; }
function renderEr() {
  if (!$('#er-card')) return;
  $$('#er-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ER.mode)));
  const v = erVal(ER.mode);
  $('#er-txt').textContent = cap(erLabel(ER.mode, v).replace(/^le /, ''));
  $('#er-pick').setAttribute('aria-label', 'Période à effacer : ' + erLabel(ER.mode, v));
}
function erPick(btn) {
  const v = erVal(ER.mode), done = x => { ER[ER.mode] = x; renderEr(); };
  if (ER.mode === 'annee') openYearPick(btn, { value: +v, label: 'Année à effacer', onPick: y => done(String(y)) });
  else openCalendar({ anchor: btn, mode: ER.mode === 'jour' ? 'date' : 'month', label: ER.mode === 'jour' ? 'Jour à effacer' : 'Mois à effacer', value: v, onPick: done });
}
// Ce qui sera effacé, d'après le compte lu sur le serveur : [[collection, document lu], …].
function erPlan(acc, kind, v) {
  const del = [], pick = (c, f) => acc.cols[c].forEach(d => { if (f(d.data(), d.id)) del.push([c, d]); });
  if (kind === 'tout') { BK_COLS.forEach(c => pick(c, () => true)); return { kind, v, del, settings: acc.st.exists() }; }
  const inP = x => typeof x === 'string' && x.startsWith(v), key = o => kind === 'jour' ? o.date : o.month;
  pick('entries', o => inP(key(o)));
  pick('epargne', o => inP(key(o)));
  pick('soldes', o => inP(o.date));
  pick('dettes-versements', o => inP(o.date));
  // URSSAF : seulement les périodes entièrement comprises (un mois dans un mois ; mois et trimestres dans une année).
  if (kind !== 'jour') pick('notes', (o, id) => inP(id)); // patch 12 ; les budgets et les buts restent, comme les fixes
  if (kind !== 'jour') pick('urssaf', (o, id) => kind === 'mois' ? id === v : id.startsWith(v + '-'));
  const ops = new Set(del.filter(([c]) => c === 'entries' || c === 'epargne' || c === 'dettes-versements').map(([, d]) => d.id));
  pick('pointages', (o, id) => ops.has(id));
  pick('qui', (o, id) => ops.has(id)); // patch 13 ; les personnes du foyer restent
  // Patch 17 ; les abonnements restent, comme les fixes. Le dernier « C'est remboursé » reste aussi s'il a réglé des dépenses qu'on garde : sinon elles
  // seraient dues une deuxième fois.
  const lis = c => acc.cols[c].map(d => Object.assign({ id: d.id }, d.data())), R = dernierRemb(lis('remboursements')), garde = R && depuisMois(lis('avances').filter(a => !ops.has(a.id)), null);
  pick('avances', (o, id) => ops.has(id)); pick('remboursements', (o, id) => inP(o.date) && !(garde && id === R.id && garde <= R.date.slice(0, 7)));
  // Dette finie grâce à un remboursement effacé : ses mensualités reprendraient, on le dit avant.
  const gone = new Set(del.filter(([c]) => c === 'dettes-versements').map(([, d]) => d.id)), rep = [];
  if (gone.size) {
    const all = acc.cols['dettes-versements'].map(x => Object.assign({ id: x.id }, x.data())), left = all.filter(x => !gone.has(x.id));
    acc.cols.dettes.map(x => Object.assign({ id: x.id }, x.data())).filter(detteOk).forEach(d => { const r = vs => resteAu(d, echeancier(d, vs), TODAY); if (!(r(all) > 0) && r(left) > 0) rep.push(d.label.trim()); });
  }
  return { kind, v, del, rep, settings: false };
}
function erTxt(del, tout) {
  const n = {}; for (const [c] of del) n[c] = (n[c] || 0) + 1;
  const fx = (n.recurring || 0) + (n.periodiques || 0) + (n.hebdo || 0), p = [];
  if (n.entries) p.push(plural(n.entries, 'opération'));
  if (tout && fx) p.push(plural(fx, 'fixe'));
  if (tout && n.dettes) p.push(plural(n.dettes, 'dette'));
  if (n['dettes-versements']) p.push(plural(n['dettes-versements'], 'remboursement') + ' de dette');
  if (n.epargne) p.push(plural(n.epargne, 'mouvement') + ' d\'épargne');
  if (n.soldes) p.push(plural(n.soldes, 'solde') + ' noté' + (n.soldes > 1 ? 's' : ''));
  if (n.urssaf) p.push(plural(n.urssaf, 'paiement') + ' URSSAF');
  if (n.notes) p.push(plural(n.notes, 'note'));
  if (n.remboursements) p.push(plural(n.remboursements, 'remboursement') + ' entre vous');
  if (tout && n.budgets) p.push(plural(n.budgets, 'budget'));
  if (tout && n.buts) p.push(plural(n.buts, 'but') + ' d\'épargne');
  if (tout) p.push('tes réglages');
  return joinFr(p);
}
function erHtml(p) {
  const tout = p.kind === 'tout', empty = !p.del.length && !(tout && p.settings), drive = bkCfg().drive;
  if (empty) return '<p>Rien à effacer ici.</p>' + (tout ? '' : '<p class="hint">Les fixes restent : arrête-les dans Fixes.</p>');
  return '<p>Seront effacés : <b>' + esc(erTxt(p.del, tout)) + '</b>.</p>' +
    (p.rep && p.rep.length ? '<p class="hint">' + (p.rep.length > 1 ? 'Dettes plus soldées' : 'Dette plus soldée') + ' : <b>' + esc(joinFr(p.rep)) + '</b>. Les mensualités reprendront.</p>' : '') +
    (tout ? '<p class="hint">Tu restes connecté et tu repars du premier démarrage.</p>' : '<p class="hint">Les fixes restent : arrête-les dans Fixes.</p>') +
    '<p class="hint">Copie de tout ton compte avant (' + (drive ? 'Google Drive' : 'fichier') + ')' + (tout ? ' : pour revenir en arrière, « Remettre une copie ».' : '.') + '</p>' +
    (tout ? '<div class="field"><span class="field-label">Tape SUPPRIMER pour confirmer</span><input class="input" id="er-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SUPPRIMER"></div>' : '') +
    '<p class="error" id="er-error" role="alert"></p>' +
    '<div><button type="button" class="btn danger armed block" data-act="er-do"' + (tout ? ' disabled' : '') + '>' + (tout ? 'Tout effacer' : 'Effacer') + '</button></div>';
}
// Ouvre la fenêtre : le récapitulatif chiffré arrive après la lecture du compte (bloc qui monte, comme une carte).
// Le bloc reprend les espacements des autres fenêtres (`.panel-body` : 12 px entre chaque ligne, champ et bouton).
async function openErase(kind, v) {
  if (blocked() || ER.busy || needNet() || (kind === 'tout' && !chezMoi())) return;
  const req = ++ER.req; ER.plan = null;
  openPanel(kind === 'tout' ? 'Tout remettre à zéro' : 'Effacer ' + erLabel(kind, v), '<div id="er-body" class="panel-body"><p class="hint">Chargement…</p></div>');
  let html;
  try { const acc = await readAccount(); if (req !== ER.req) return; ER.plan = erPlan(acc, kind, v); html = erHtml(ER.plan); }
  catch (e) { if (req !== ER.req) return; html = '<p class="error">' + esc(e && e.message === OFFLINE_MSG ? OFFLINE_MSG : 'Lecture impossible pour le moment. Réessaie.') + '</p>'; }
  const box = $('#er-body'); if (!box || !layerOpen(pbg)) return;
  box.innerHTML = html; riseIn(box);
  if (kind === 'tout') { const i = $('#er-confirm'); if (i) i.focus({ preventScroll: true }); }
}
const erConfirmed = () => { const i = $('#er-confirm'); return !!i && i.value.trim().toUpperCase() === 'SUPPRIMER'; };
$('#panel-body').addEventListener('input', e => {
  if (e.target.id !== 'er-confirm') return;
  const b = $('[data-act="er-do"]'); if (b && !ER.busy) b.disabled = !erConfirmed();
});
// « Effacer » : le jeton Google est demandé tout de suite (avant tout await : la fenêtre Google exige le clic).
function eraseGo(btn) {
  const p = ER.plan; if (!p || ER.busy || blocked() || needNet()) return;
  if (p.kind === 'tout' && !erConfirmed()) { $('#er-error').textContent = 'Tape SUPPRIMER pour confirmer.'; return; }
  const tok = bkCfg().drive ? driveToken(true) : null;
  if (tok) tok.catch(() => {}); // erreur lue plus bas
  eraseRun(p.kind, p.v, tok, btn);
}
async function eraseRun(kind, v, tok, btn) {
  ER.busy = true; btn.disabled = true; btn.textContent = 'Copie en cours…';
  const err = $('#er-error'); if (err) err.textContent = '';
  let plan = null, step = 'copie';
  try {
    // 1. Relire le compte juste avant : la copie et l'effacement portent exactement sur ce qui est là maintenant.
    const acc = await readAccount(), garde = () => { if (!S.user || cuid() !== acc.de) throw new Error('compte changé'); };
    garde(); plan = erPlan(acc, kind, v);
    if (!plan.del.length && !plan.settings) { ER.busy = false; closePanel(); toast('Rien à effacer'); return; }
    // 2. La copie de tout le compte. Si elle échoue (ou si « Enregistrer sous » est refusé), rien n'est effacé.
    const text = JSON.stringify(backupFrom(acc), null, 1), name = bkName();
    if (tok) { await tok; await Drive.upload(name, text); BK.list = null; }
    else await saveBackupFile(text, name);
    garde();
    // 3. Effacer : les collections d'abord, les réglages en dernier (un autre appareil passe alors au premier démarrage).
    step = 'effacement'; btn.textContent = 'Effacement…';
    // Patch 13 : tout remettre à zéro coupe aussi l'accès des personnes invitées, avant d'effacer.
    if (kind === 'tout' && PT.envoyes.length) { const b = writeBatch(db); PT.envoyes.forEach(x => b.delete(doc(db, 'partages', x.id))); await b.commit(); }
    for (let k = 0; k < plan.del.length; k += 500) {
      garde(); const b = writeBatch(db);
      plan.del.slice(k, k + 500).forEach(([c, d]) => b.delete(doc(ucol(c), d.id)));
      await b.commit();
    }
    if (kind === 'tout') {
      garde(); if (plan.settings) await deleteDoc(uref('meta', 'settings'));
      ER_LOCAL.concat(impLogKey(), 'pf-rappels-vus-' + cuid(), 'pf-rappels-bandeau-' + cuid()).forEach(lsDel);
    }
    ER.busy = false; ER.plan = null;
    closePanel();
    if (kind === 'tout') toast('Tout est effacé. Une copie a été faite.');
    else { const done = plan; toastUndo('Effacé : ' + erTxt(done.del, false), () => eraseUndo(done)); }
  } catch (e) {
    ER.busy = false;
    // La copie a échoué : rien n'est effacé. Effacement coupé en route : la copie est faite, on peut réessayer.
    const msg = e && e.code === 'CANCELED' ? 'Copie non enregistrée : rien n\'a été effacé.'
      : e && e.message === OFFLINE_MSG ? OFFLINE_MSG
      : step === 'copie' ? (tok ? driveErr(e) + ' ' : 'La copie a échoué. ') + 'Rien n\'a été effacé.'
      : 'Effacement interrompu. Ta copie est faite : réessaie.';
    const er = $('#er-error');
    if (er && layerOpen(pbg)) { er.textContent = msg; btn.textContent = kind === 'tout' ? 'Tout effacer' : 'Effacer'; btn.disabled = kind === 'tout' && !erConfirmed(); }
    else toast(msg, true);
  }
}
// « Annuler » (une période) : remet chaque document tel qu'il a été lu juste avant l'effacement.
function eraseUndo(plan) {
  if (blocked()) return;
  const jobs = [];
  for (let k = 0; k < plan.del.length; k += 500) {
    const b = writeBatch(db);
    plan.del.slice(k, k + 500).forEach(([c, d]) => b.set(doc(ucol(c), d.id), d.data()));
    jobs.push(b.commit());
  }
  write(Promise.all(jobs), 'Remis comme avant');
}
function openErMenu(btn) {
  const kind = S.view === 'annee' ? 'annee' : 'mois', v = kind === 'annee' ? String(S.year) : S.month;
  // Patch 12 : dans l'écran Mois, on ajoute ici un budget ou une note (sans eux, aucune carte de plus).
  const plus = kind === 'mois' && !S.readOnly && ready() ? [{ v: 'budget', label: 'Ajouter un budget' }, { v: 'note', label: noteOf(v) ? 'Modifier la note' : 'Écrire une note' }] : [];
  openChoice({ anchor: btn, width: 264, label: 'Plus d\'actions', value: '', options: plus.concat([{ v: 'er', label: 'Effacer ' + (kind === 'annee' ? v : mLabel(v)) }]),
    onPick: x => { if (x === 'budget') openBudget(null); else if (x === 'note') openNote(v); else openErase(kind, v); } });
}

/* ---------- partage ---------- */
const LINKS = { apk: (PAGES_URL || location.href.split('#')[0].replace(/[^/]*$/, '')) + 'telecharger.html', web: PAGES_URL || location.href.split('#')[0] };
$('#share-apk').textContent = LINKS.apk;
$('#share-web').textContent = LINKS.web;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const txt = LINKS[b.dataset.copy];
  try { await navigator.clipboard.writeText(txt); toast('Lien copié'); }
  catch (x) { const el = $('#share-' + b.dataset.copy); const r = document.createRange(); r.selectNodeContents(el); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
});

/* ---------- appli web (iPhone, PC) : fonctionnement hors ligne ---------- */
if (!isNative && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}

applyAppearance();
lgInit(); // patch 11 : réfraction « goutte d'eau » (Chromium seulement)
setLoginMode('login');
