// Patch 12 : calculs purs (aucun accès au compte ni à l'écran), testés seuls par `node tests/reperes.mjs`.
// - repères pour gérer son argent (table datée et sourcée, à revérifier chaque janvier) ;
// - teintes du calendrier des dépenses, couleurs de l'anneau, mois restants d'un but d'épargne.

// Repères généraux (vérifiés le 22/12/2026), jamais un conseil personnalisé, un produit ni une banque.
// - logement : un tiers des revenus, usage des bailleurs, pas une loi ; locataires du privé : 25,4 % en moyenne, aides
//   déduites (INSEE, enquête Logement 2023-2024, Insee Première n° 2128, insee.fr/fr/statistiques/9053584) ;
// - credits : 35 % des revenus, assurance comprise, norme des banques pour un prêt immobilier (décision D-HCSF-2021-7,
//   maintenue le 15/09/2026) ;
// - precaution : 2 à 6 mois de revenus (INC et Banque de France, inc-conso.fr).
export const REPERES = {
  logement: { max: 1 / 3 },
  credits: { max: 0.35 },
  precaution: { min: 2, max: 6 },
};

// mois : [{ net, logement, credits }] (mois finis, avec des revenus ou des dépenses) ; epargne : total des comptes, null = pas suivie.
// Renvoie [{ k, v, ok, pct, tick }] : valeur, dans le repère ou non, longueur de la barre et place du trait (0 à 100).
export function calculeReperes(mois, epargne) {
  const n = mois.length, net = mois.reduce((a, x) => a + x.net, 0);
  if (!n || !(net > 0)) return [];
  const out = [], part = (k, somme) => {
    if (!(somme > 0)) return;
    const v = somme / net, max = REPERES[k].max;
    out.push({ k, v, ok: Math.round(v * 100) <= Math.round(max * 100), pct: Math.min(100, v * 100), tick: max * 100 });
  };
  part('logement', mois.reduce((a, x) => a + x.logement, 0));
  part('credits', mois.reduce((a, x) => a + x.credits, 0));
  if (epargne != null && epargne > 0) {
    const v = epargne / (net / n), P = REPERES.precaution;
    out.push({ k: 'precaution', v, ok: v >= P.min, pct: Math.min(100, v / P.max * 100), tick: P.min / P.max * 100 });
  }
  return out;
}
// Un seul repère à la fois : le premier qui sort du repère, sinon chacun son tour, un par mois.
export const choisitRepere = (liste, tour) => liste.find(r => !r.ok) || liste[tour % liste.length] || null;

// Calendrier des dépenses : quatre teintes, par quarts des jours où il y a une dépense (un gros loyer n'éteint pas le reste).
export function niveaux(montants) {
  const v = montants.filter(x => x > 0).sort((a, b) => a - b), q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  const cuts = v.length ? [q(0.25), q(0.5), q(0.75)] : [];
  return x => (x > 0 && v.length ? 1 + cuts.filter(c => x >= c).length : 0);
}

// Anneau : une couleur par catégorie, toujours la même (choix du propriétaire, 22/12/2026). Huit couleurs lisibles ensemble
// (--k1 à --k8 dans style.css) : au-delà de six parts, le reste est en gris. Les huit catégories les plus courantes ont la
// leur ; les cinq autres partagent, et prennent la première couleur libre si elle est déjà prise à l'écran.
const TEINTE = { logement: 1, transport: 2, courses: 3, impots: 4, loisirs: 5, achats: 6, abonnements: 7, banque: 8 };
const TEINTE2 = { assurances: 7, energie: 8, sante: 5, famille: 4, pro: 2 };
export function couleursAnneau(cles) {
  const pris = new Set(cles.map(k => TEINTE[k]).filter(Boolean)), out = {};
  for (const k of cles) {
    let c = TEINTE[k] || TEINTE2[k] || 1;
    if (!TEINTE[k]) { if (pris.has(c)) c = [1, 2, 3, 4, 5, 6, 7, 8].find(x => !pris.has(x)) || c; pris.add(c); }
    out[k] = c;
  }
  return out;
}

// But d'épargne : combien par mois, de `ref` (mois affiché, déjà commencé) à `date`. n = nombre de mois après `ref`.
// { par, n } ; n = 0 : tout reste à mettre ce mois-ci ; null = pas de date, date passée ou but atteint.
export function parMois(solde, montant, ref, date) {
  if (!date || date < ref || !(montant > solde)) return null;
  const n = (+date.slice(0, 4) - +ref.slice(0, 4)) * 12 + (+date.slice(5, 7) - +ref.slice(5, 7));
  return { n, par: Math.ceil((montant - solde) / Math.max(1, n) - 1e-9) };
}
