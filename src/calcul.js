// Petits calculs communs à toute l'appli (patch 17) : une seule façon d'arrondir. Avant, trois fichiers avaient la leur, et le même
// montant pouvait tomber à un centime d'écart d'un écran à l'autre.
// Au centime le plus proche, un demi-centime monte toujours (1,005 → 1,01), même quand l'ordinateur le garde en 1,00499999… ;
// un montant négatif s'arrondit comme son contraire ; jamais « −0 ». Pas utilisé par importer.js : ses arrondis servent à
// reconnaître une ligne déjà importée, ils ne doivent pas changer.
export const r2 = n => { const x = Number(n) || 0, v = Math.round(Math.abs(x) * 100 + 1e-7) / 100; return x < 0 && v ? -v : v; };
// Retrouver un document par son identifiant dans une liste lue dans Firestore. L'index est fait une fois par liste (chaque arrivée de
// données en crée une neuve) : l'écran Année parcourait toute la liste à chaque opération.
const INDEX = new WeakMap();
export function trouve(liste, id) {
  let m = INDEX.get(liste);
  if (!m) INDEX.set(liste, m = new Map(liste.map(x => [x.id, x])));
  return m.get(id) || null;
}
