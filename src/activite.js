// Type d'activité d'un auto-entrepreneur (patch 17) : plafonds, et chiffres à recopier pour la CAF. Calcul pur (testé seul par tests/activite.mjs).
// Réglage facultatif `activite` = 'vente' | 'services' | 'liberal' (absent : pas encore choisie, comptée comme « services », comme avant) ; dans un
// foyer avec plusieurs auto-entrepreneurs, chacun peut avoir la sienne : `foyer.membres.{id}.activite`.
// **À revérifier chaque janvier.** Vérifié en ligne le 27/12/2026 : plafonds 2026-2028 (economie.gouv.fr, bpifrance-creation.fr) et franchise de TVA,
// inchangée en 2027 ; abattements de la CAF et des impôts 71, 50 et 34 % (caf.fr).
import { r2 } from './calcul.js';
export const ACTIVITES = { vente: { l: 'Vente, hébergement', ab: 71 }, services: { l: 'Services et artisanat', ab: 50 }, liberal: { l: 'Activité libérale', ab: 34 } };
// Seuils de l'année y : { tva (la TVA s'applique l'année d'après), majore (dès le dépassement), micro }.
export function seuils(act, y) {
  const vente = act === 'vente';
  return Object.assign(+y >= 2025 ? (vente ? { tva: 85000, majore: 93500 } : { tva: 37500, majore: 41250 }) : vente ? { tva: 91900, majore: 101000 } : { tva: 36800, majore: 39100 },
    { micro: +y >= 2026 ? (vente ? 203100 : 83600) : vente ? 188700 : 77700 });
}
const pad = n => String(n).padStart(2, '0');
const moins = (m, k) => { const n = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 - k; return Math.floor(n / 12) + '-' + pad(n % 12 + 1); };
// Les trois mois sur lesquels porte la déclaration faite le mois M : décalés d'un mois depuis mars 2025 (en novembre : juillet, août et septembre).
export const moisCaf = M => [moins(M, 4), moins(M, 3), moins(M, 2)];
// Ce que la CAF appelle le net : le chiffre d'affaires après l'abattement forfaitaire, à l'euro.
export const netCaf = (brut, act) => Math.round(r2(brut * (100 - ACTIVITES[act].ab) / 100));
