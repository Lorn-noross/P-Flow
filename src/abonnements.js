// Abonnements (patch 17). Calcul pur, sans écran ni base de données (testé seul par tests/abonnements.mjs).
// Un abonnement est un fixe de dépense rangé dans la catégorie « Abonnements » (devinée d'après son libellé, ou choisie).
// `users/{uid}/abonnements/{id du fixe}` = { rappel: 'non' | 'essai' | 'renouv', fin 'AAAA-MM-JJ' | null (fin de l'essai), createdAt } : quand
// prévenir. Rangé à part (les versions d'avant l'ignorent). Absent : prévenu avant un renouvellement par trimestre ou par an, pas chaque mois.
import { r2 } from './calcul.js';
const YMD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const AB_RAPPELS = ['non', 'essai', 'renouv'], AB_AVANT = 3; // jours d'avance
export const abOk = a => !!a && typeof a === 'object' && AB_RAPPELS.includes(a.rappel) && (a.fin == null || YMD.test(a.fin)) && (a.rappel !== 'essai' || a.fin != null);
export const abDefaut = freq => ({ rappel: freq === 'trimestre' || freq === 'annee' ? 'renouv' : 'non', fin: null });
// Combien de fois par an, d'où le total sur un an et la moyenne par mois.
export const PAR_AN = { semaine: 52, mois: 12, trimestre: 4, annee: 1 };
export const surUnAn = (amount, freq) => r2((Number(amount) || 0) * (PAR_AN[freq] || 0));
export function totaux(L) { const an = r2(L.reduce((a, x) => a + surUnAn(x.amount, x.freq), 0)); return { an, mois: r2(an / 12) }; }
