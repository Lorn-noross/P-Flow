// Faux Firestore en mémoire, utilisé UNIQUEMENT par les tests (tests/vite.config.js).
// Il n'est jamais inclus dans l'appli publiée. Données de départ : window.__PFLOW_SEED__
// ({ "chemin/du/document": { champs } }). État lisible par le test : window.__PFLOW_DB__.
const store = new Map();
const listeners = new Set();
const SERVER_TS = { __serverTimestamp: true };
let writes = 0;
let ids = 0;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const refus = ((typeof window !== 'undefined' && window.__PFLOW_REFUSE__) || []).slice(), interdit = path => refus.some(p => path.startsWith(p)), REFUS = () => Object.assign(new Error('refusé'), { code: 'permission-denied' });
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

const seed = (typeof window !== 'undefined' && window.__PFLOW_SEED__) || {};
for (const [p, d] of Object.entries(seed)) store.set(p, clone(d));
if (typeof window !== 'undefined') {
  window.__PFLOW_DB__ = {
    dump: () => Object.fromEntries(Array.from(store, ([k, v]) => [k, clone(v)])),
    writes: () => writes,
    // Simule une écriture faite par un autre appareil (ex. l'administrateur qui accepte une demande).
    set: (path, data) => { store.set(path, clone(data)); notify(); },
    del: path => { store.delete(path); notify(); },
    // Patch 13 : le serveur refuse désormais tout ce qui commence par ce chemin (accès retiré à distance).
    refuse: prefix => { refus.push(prefix); setTimeout(() => { for (const l of Array.from(listeners)) if (listeners.has(l) && interdit(l.ref.path)) { listeners.delete(l); if (l.err) l.err(REFUS()); } }, 0); },
  };
}

export function initializeFirestore() { return { fake: true }; }
export function persistentLocalCache() { return {}; }
export function persistentMultipleTabManager() { return {}; }
// Patch 15
export async function terminate() {}
export async function clearIndexedDbPersistence() { window.localStorage.setItem('faux-cache-vide', '1'); }
const EFFACE = { __deleteField: true };
export function deleteField() { return EFFACE; }
export async function updateDoc(ref, data) {
  if (interdit(ref.path) || !store.has(ref.path)) throw REFUS();
  const o = Object.assign({}, store.get(ref.path));
  for (const k of Object.keys(data)) if (data[k] === EFFACE) delete o[k]; else o[k] = resolve(data[k], k);
  store.set(ref.path, o); writes++; notify();
}
export function serverTimestamp() { return SERVER_TS; }

const newId = () => 'gen' + (++ids);
export function collection(db, ...parts) { return { type: 'collection', path: parts.join('/') }; }
// Comme le vrai Firestore, une référence connaît son identifiant (`ref.id`), même créée sans identifiant.
const ref = path => ({ type: 'doc', path, id: path.split('/').pop() });
export function doc(base, ...parts) {
  if (base && base.type === 'collection') return ref(base.path + '/' + (parts[0] || newId()));
  return ref(parts.join('/'));
}
export function where(field, op, value) { return { field, op, value }; }
export function query(coll, ...filters) { return { type: 'query', path: coll.path, filters }; }

function match(d, f) {
  const v = d[f.field];
  if (f.op === '>=') return v >= f.value;
  if (f.op === '<=') return v <= f.value;
  if (f.op === '==') return v === f.value;
  throw new Error('Opérateur non géré par le faux Firestore : ' + f.op);
}
function snapFor(ref) {
  const metadata = { hasPendingWrites: false, fromCache: false };
  if (ref.type === 'doc') {
    const d = store.get(ref.path);
    return { id: ref.path.split('/').pop(), exists: () => d !== undefined, data: () => clone(d), metadata };
  }
  const docs = [];
  for (const [k, d] of store) {
    if (!k.startsWith(ref.path + '/')) continue;
    const id = k.slice(ref.path.length + 1);
    if (id.includes('/')) continue;
    if (ref.filters && !ref.filters.every(f => match(d, f))) continue;
    docs.push({ id, data: () => clone(d) });
  }
  // `__PFLOW_VIDE__` : hors ligne, une recherche jamais faite sur l'appareil revient vide, « du cache ».
  if (window.__PFLOW_VIDE__ && ref.filters && window.__PFLOW_VIDE__(ref.filters)) return { docs: [], size: 0, metadata: { hasPendingWrites: false, fromCache: true } };
  return { docs, size: docs.length, metadata };
}
export async function getDoc(ref) { if (interdit(ref.path)) throw REFUS(); return snapFor(ref); }
export async function getDocs(ref) { if (interdit(ref.path)) throw REFUS(); return snapFor(ref); }
export async function getCountFromServer(ref) { if (window.__PFLOW_OFFLINE__) throw Object.assign(new Error('offline'), { code: 'unavailable' }); const n = snapFor(ref).size; return { data: () => ({ count: n }) }; }
export async function getDocFromServer(ref) { if (window.__PFLOW_OFFLINE__) throw Object.assign(new Error('offline'), { code: 'unavailable' }); return snapFor(ref); }
export async function getDocsFromServer(ref) { if (interdit(ref.path)) throw REFUS(); if (window.__PFLOW_OFFLINE__) throw Object.assign(new Error('offline'), { code: 'unavailable' }); return snapFor(ref); }
// Comme le vrai Firestore, une collection écoutée dit ce qui a changé depuis l'instantané d'avant (`docChanges()` :
// vide quand rien n'a changé dans ses documents, ce que l'appli traite comme un simple changement de métadonnées).
function snapForListener(l) {
  const snap = snapFor(l.ref);
  if (l.ref.type === 'doc') return snap;
  const cur = new Map(snap.docs.map(d => [d.id, JSON.stringify(d.data())])), prev = l.prev, ch = [];
  l.prev = cur;
  for (const [id, v] of cur) if (!prev || prev.get(id) !== v) ch.push({ type: prev && prev.has(id) ? 'modified' : 'added', doc: { id } });
  if (prev) for (const id of prev.keys()) if (!cur.has(id)) ch.push({ type: 'removed', doc: { id } });
  snap.docChanges = () => ch;
  return snap;
}
export function onSnapshot(ref, opts, next, err) {
  if (typeof opts === 'function') { err = next; next = opts; }
  const l = { ref, next, err, prev: null };
  listeners.add(l);
  if (interdit(ref.path)) { setTimeout(() => { if (listeners.delete(l) && err) err(REFUS()); }, 0); return () => { listeners.delete(l); }; }
  // `__PFLOW_LENT__` : réponse du serveur lente (ms) pour une recherche (les opérations d'une année).
  setTimeout(() => { if (listeners.has(l)) next(snapForListener(l)); }, (ref.filters && window.__PFLOW_LENT__) || 0);
  return () => { listeners.delete(l); };
}
function notify() {
  setTimeout(() => { for (const l of Array.from(listeners)) if (listeners.has(l)) l.next(snapForListener(l)); }, 0);
}

// Comme le vrai Firestore : une valeur `undefined` est refusée (sinon un bug passerait inaperçu).
function resolve(v, path) {
  if (v === undefined) throw new Error('Valeur undefined refusée pour le champ ' + path);
  if (v === SERVER_TS) return Date.now();
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) o[k] = resolve(v[k], path + '.' + k); return o; }
  return v;
}
function deepMerge(a, b) {
  const o = Object.assign({}, a);
  for (const k of Object.keys(b)) o[k] = isObj(b[k]) && isObj(o[k]) ? deepMerge(o[k], b[k]) : b[k];
  return o;
}
export async function setDoc(ref, data, opt) {
  if (interdit(ref.path)) throw REFUS();
  const v = resolve(data, ref.path);
  store.set(ref.path, opt && opt.merge ? deepMerge(store.get(ref.path) || {}, v) : v);
  writes++;
  notify();
}
export async function addDoc(coll, data) {
  const ref = doc(coll);
  await setDoc(ref, data);
  return { id: ref.path.split('/').pop(), path: ref.path };
}
// Écritures groupées : toutes appliquées ensemble au commit, comme le vrai Firestore.
export function writeBatch() {
  const ops = [];
  return {
    set(ref, data, opt) { ops.push(() => { const v = resolve(data, ref.path); store.set(ref.path, opt && opt.merge ? deepMerge(store.get(ref.path) || {}, v) : v); }); return this; },
    delete(ref) { ops.push(() => { store.delete(ref.path); }); return this; },
    // Patch 15 : `__PFLOW_ATTENTE__` = serveur lent (une promesse) ; `__PFLOW_COUPE__` = n : le réseau tombe à la n-ième écriture groupée.
    async commit() {
      if (window.__PFLOW_ATTENTE__) await window.__PFLOW_ATTENTE__;
      if (window.__PFLOW_COUPE__ > 0 && --window.__PFLOW_COUPE__ === 0) window.__PFLOW_OFFLINE__ = window.__PFLOW_COUPEE__ = true;
      if (window.__PFLOW_COUPEE__) throw Object.assign(new Error('offline'), { code: 'unavailable' });
      ops.forEach(f => f()); writes += ops.length; notify(); },
  };
}
export async function deleteDoc(ref) {
  if (interdit(ref.path)) throw REFUS();
  store.delete(ref.path);
  writes++;
  notify();
}
