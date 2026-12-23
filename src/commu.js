// Idées, votes et espace administrateur (patch 13). Chargé à la demande (import() depuis main.js) : rien au démarrage.
// Chemins hors de `users/{uid}`, contrôlés par firestore.rules (tentatives d'intrusion : tests/securite/regles.mjs) :
//   suggestions/{uid}_{jour}_{1..3} = { uid, texte, at, idee? } : idée envoyée, lue par son auteur et les administrateurs ;
//   idees/{id} = { titre, texte, statut: 'vote' | 'encours' | 'fait', at } : nouveautés prévues, écrites par un administrateur ;
//   idees/{id}/votes/{uid} = { at } : une voix par personne ; total par requête count() ;
//   stats/{uid}_{appareil} = { jour, version, plateforme, cree } : suivi, sans montant, libellé, email ni nom ;
//   administrateurs/{email} = { at } : ajoutés et retirés par le propriétaire seul ;
//   problemes/{uid}_{jour}_{1..3} (patch 15) = { uid, texte, version, plateforme, at, email?, regle? } : « Un problème ? », lu
//     par son auteur et les administrateurs ; `email` seulement si la personne veut une réponse, retiré quand c'est réglé ;
//     message effacé 90 jours après « Réglé ».
import { collection, doc, query, where, onSnapshot, setDoc, deleteDoc, deleteField, updateDoc, getDoc, getDocs, getCountFromServer, serverTimestamp, writeBatch } from 'firebase/firestore';

export const TEXTE_MAX = 300, TITRE_MAX = 80, PAR_JOUR = 3, PB_MAX = 500, PB_GARDE = 90;
export const STATUTS = [['vote', 'Au vote'], ['encours', 'En cours'], ['fait', 'Fait']];
const statutTxt = s => (STATUTS.find(x => x[0] === s) || STATUTS[0])[1];

/* ---------- calculs purs (tests/commu.mjs) ---------- */
const VIDES = new Set('les des une par sur est pas que qui son ses mes mon tes ton aux car ici ces cet oui non ils lui moi toi avec dans pour plus moins mais sans sous chez leur leurs cette ceux elle elles nous vous votre notre mettre mettez faire fait ajouter ajoute ajout avoir etre serait sera peut pouvoir pourrait faudrait faut bien aussi comme quand tout tous toute toutes appli application pflow pofly flow chaque entre depuis juste vraiment merci bonjour salut quelque chose voir'.split(' '));
export function motsDe(t) {
  const s = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return new Set(s.split(/[^a-z0-9]+/).filter(w => w.length > 2 && !VIDES.has(w)).map(w => w.replace(/(s|x)$/, '').slice(0, 6)));
}
export function proches(a, b) {
  const n = Math.min(a.size, b.size); if (!n) return false;
  let c = 0; for (const w of a) if (b.has(w)) c++;
  return c / n >= 0.5;
}
// Idées proches ensemble (mots en commun), calculé sur l'appareil. Les plus demandées d'abord, puis les plus anciennes.
export function regrouper(list) {
  const G = [];
  for (const x of list) {
    const m = motsDe(x.texte), hit = G.filter(g => g.some(y => proches(m, y.m)));
    const g = [{ x, m }].concat(...hit);
    for (const h of hit) G.splice(G.indexOf(h), 1);
    G.push(g);
  }
  return G.map(g => g.map(y => y.x).sort((a, b) => a.t - b.t)).sort((a, b) => b.length - a.length || a[0].t - b[0].t);
}
const jours = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
export const cmpVersion = (a, b) => { const p = v => String(v).split(/[.-]/).slice(0, 3).map(Number), x = p(a), y = p(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
// Totaux du suivi : jamais une personne en particulier. rows : lignes de `stats` ; auj : 'AAAA-MM-JJ'.
export function resume(rows, auj) {
  const ok = rows.filter(r => r && /^\d{4}-\d{2}-\d{2}$/.test(r.jour) && typeof r.plateforme === 'string' && r.id.endsWith('_' + r.plateforme));
  const P = new Map();
  for (const r of ok) { const u = r.id.slice(0, -r.plateforme.length - 1), o = P.get(u) || { jour: '', cree: r.cree }; if (r.jour > o.jour) o.jour = r.jour; if (/^\d{4}-\d{2}$/.test(r.cree || '')) o.cree = r.cree; P.set(u, o); }
  const depuis = n => Array.from(P.values()).filter(o => jours(o.jour, auj) < n).length, recents = ok.filter(r => jours(r.jour, auj) < 30);
  const compte = k => { const m = new Map(); for (const r of recents) m.set(String(r[k]), (m.get(String(r[k])) || 0) + 1); return Array.from(m); };
  const mois = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(+auj.slice(0, 4), +auj.slice(5, 7) - 6 + i, 1)); return d.toISOString().slice(0, 7); });
  return { total: P.size, sem: depuis(7), mois30: depuis(30), versions: compte('version').sort((a, b) => cmpVersion(b[0], a[0])), appareils: compte('plateforme').sort((a, b) => b[1] - a[1]), nouveaux: mois.map(m => [m, Array.from(P.values()).filter(o => o.cree === m).length]) };
}
// Téléchargements de chaque APK publiée (compteur public de GitHub) : seulement ce qui a la bonne forme.
export function telechargements(releases) {
  if (!Array.isArray(releases)) return [];
  return releases.filter(r => r && /^v\d+\.\d+\.\d+(-[a-z]+)?$/.test(r.tag_name) && Array.isArray(r.assets))
    .map(r => [r.tag_name.slice(1), r.assets.filter(a => a && /\.apk$/.test(a.name)).reduce((s, a) => s + (Number(a.download_count) || 0), 0)]).sort((a, b) => cmpVersion(b[0], a[0]));
}
export const idJour = (uid, ms, n) => uid + '_' + Math.floor(ms / 864e5) + '_' + n;

/* ---------- écrans ---------- */
// c : ce que main.js prête (base, état, petites fonctions d'affichage).
export function creer(c) {
  const { db, S, $, $$, esc, ico, toast, write, errText, needNet, openPanel, closePanel, openChoice, tsMs, dateFr, verLabel, MONTHS, today, MAIL_RE, version, plateforme } = c;
  const M = { unsubs: [], idees: [], votes: new Map(), miennes: [], pret: false, refus: false, busy: new Set(), pbs: [], aide: false, stats: null, dl: null, admins: [], lu: 0, vu: 0, edit: null };
  const uid = () => S.user.uid, ref = (...p) => doc(db, ...p), propre = (t, n) => String(t || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const lire = snap => snap.docs.map(d => Object.assign({}, d.data(), { id: d.id }));
  const redraw = () => { renderIdees(); renderAdmin(); };
  const poster = (p, data) => { let t; return Promise.race([setDoc(p, data), new Promise((r, rej) => { t = setTimeout(() => rej({ code: 'unavailable' }), 12000); })]).finally(() => clearTimeout(t)); };
  function stop() { M.unsubs.forEach(u => { try { u(); } catch (e) { /* ignoré */ } }); M.unsubs = []; M.pbs = []; M.on = M.aide = false; M.idees = []; M.votes.clear(); M.miennes = []; M.pret = false; M.refus = false; M.stats = null; M.dl = null; M.admins = []; M.busy.clear(); M.lu = M.vu = 0; }
  function start() {
    if (M.on || !S.user) return;
    M.on = true;
    const non = () => { M.refus = true; redraw(); }; // règles pas encore recopiées dans la console, ou accès retiré
    M.unsubs.push(onSnapshot(collection(db, 'idees'), snap => { M.idees = lire(snap).filter(x => typeof x.titre === 'string' && x.titre); M.pret = true; redraw(); compter(); }, non));
    M.unsubs.push(onSnapshot(query(collection(db, 'suggestions'), where('uid', '==', uid())), snap => { M.miennes = lire(snap).sort((a, b) => tsMs(b.at) - tsMs(a.at)); redraw(); }, () => {}));
    if (S.isOwner) M.unsubs.push(onSnapshot(collection(db, 'administrateurs'), snap => { M.admins = snap.docs.map(d => d.id).sort(); renderAdmin(); }, () => {}));
  }
  // Total et voix de la personne, une fois par nouveauté.
  // Relu à l'ouverture de l'écran s'il date de plus d'une minute, sans effacer ce qui est affiché.
  function compter(relire) {
    if (relire) { if (Date.now() - M.vu < 6e4) relire = false; else M.vu = Date.now(); }
    for (const x of M.idees) {
      if (M.busy.has(x.id) || (M.votes.has(x.id) && !relire)) continue;
      if (!M.votes.has(x.id)) M.votes.set(x.id, { n: null, moi: false });
      Promise.all([getCountFromServer(collection(db, 'idees', x.id, 'votes')), getDoc(ref('idees', x.id, 'votes', uid()))]).then(([n, d]) => { if (M.busy.has(x.id)) return; M.votes.set(x.id, { n: n.data().count, moi: d.exists() }); redraw(); }, () => {});
    }
  }
  const voix = x => M.votes.get(x.id) || { n: null, moi: false };
  const rang = { encours: 0, vote: 1, fait: 2 };
  const tri = () => M.idees.slice().sort((a, b) => (rang[a.statut] ?? 1) - (rang[b.statut] ?? 1) || (voix(b).n || 0) - (voix(a).n || 0) || tsMs(b.at) - tsMs(a.at));

  function renderIdees() {
    const box = $('#id-list'); if (!box || $('#sub-idees').hidden) return;
    const L = tri();
    box.innerHTML = M.refus ? '<p class="empty">Pas encore disponible. Reviens bientôt.</p>' : !M.pret ? '<p class="empty">Chargement…</p>' : !L.length ? '<p class="empty">Rien au vote pour l\'instant.</p>'
      : L.map(x => { const v = voix(x), fait = x.statut === 'fait'; return '<div class="id-row"><span class="who"><b>' + esc(x.titre) + '</b>' + (x.texte ? '<small>' + esc(x.texte) + '</small>' : '') + (x.statut !== 'vote' ? '<small><span class="tag' + (fait ? '' : ' prev') + '">' + statutTxt(x.statut) + '</span></small>' : '') + '</span>' +
        '<button type="button" class="chip vote" data-act="id-vote" data-id="' + esc(x.id) + '" aria-pressed="' + v.moi + '"' + (fait ? ' disabled' : '') + ' aria-label="' + (v.moi ? 'Retirer ma voix' : 'Voter') + '\u00a0: ' + esc(x.titre) + '">' + ico('up') + '<span>' + (v.n == null ? '–' : v.n) + '</span></button></div>'; }).join('');
    $('#id-miennes').hidden = !M.miennes.length;
    $('#id-miennes-list').innerHTML = M.miennes.map(s => { const x = s.idee && M.idees.find(i => i.id === s.idee); return '<div class="req-row"><span class="who"><span>' + esc(s.texte) + '</span><small>' + (x ? statutTxt(x.statut) + '\u00a0: ' + esc(x.titre) : 'Envoyée' + (tsMs(s.at) ? ' le ' + esc(dateFr(tsMs(s.at))) : '')) + '</small></span><span class="acts"><button type="button" class="btn ghost sm danger" data-act="id-suppr" data-id="' + esc(s.id) + '">Supprimer</button></span></div>'; }).join('');
  }
  async function voter(btn) {
    const x = M.idees.find(i => i.id === btn.dataset.id), v = x && voix(x); if (!x || v.n == null || M.busy.has(x.id) || needNet()) return;
    M.busy.add(x.id);
    const moi = !v.moi, r = ref('idees', x.id, 'votes', uid());
    M.votes.set(x.id, { n: Math.max(0, v.n + (moi ? 1 : -1)), moi }); redraw();
    try { await (moi ? setDoc(r, { at: serverTimestamp() }) : deleteDoc(r)); }
    catch (e) { M.votes.set(x.id, v); redraw(); toast(errText(e), true); }
    M.busy.delete(x.id);
  }
  async function envoyer(btn) {
    const t = $('#id-texte'), texte = propre(t.value, TEXTE_MAX), err = m => { $('#id-error').textContent = m; };
    err('');
    if (texte.length < 5) return err('Écris ton idée en quelques mots.');
    if (M.busy.has('envoi') || needNet()) return;
    const now = Date.now(), n = [1, 2, 3].find(k => !M.miennes.some(s => s.id === idJour(uid(), now, k)));
    if (!n) return err('Trois idées par jour au plus\u00a0: reviens demain.');
    M.busy.add('envoi'); btn.disabled = true;
    try { await poster(ref('suggestions', idJour(uid(), now, n)), { uid: uid(), texte, at: serverTimestamp() }); t.value = ''; compteur(); toast('Merci\u00a0! Idée envoyée'); }
    catch (e) { err(e && e.code === 'permission-denied' ? 'Pas envoyée. Vérifie la date de ton appareil et réessaie.' : 'Pas envoyée. Réessaie plus tard.'); }
    M.busy.delete('envoi'); btn.disabled = false;
  }
  function compteur() { $('#id-nb').textContent = $('#id-texte').value.length + ' / ' + TEXTE_MAX; $('#pb-nb').textContent = $('#pb-texte').value.length + ' / ' + PB_MAX; }

  /* ----- « Un problème ? » (patch 15) ----- */
  function startAide() {
    if (M.aide || !S.user) return;
    M.aide = true;
    M.unsubs.push(onSnapshot(query(collection(db, 'problemes'), where('uid', '==', uid())), snap => { M.pbs = lire(snap).sort((a, b) => tsMs(b.at) - tsMs(a.at)); renderAide(); }, () => {}));
  }
  function renderAide() {
    if ($('#sub-aide').hidden) return;
    $('#pb-mail').textContent = S.user.email || '';
    $('#pb-miens').hidden = !M.pbs.length;
    $('#pb-list').innerHTML = M.pbs.map(p => { const ms = tsMs(p.regle || p.at); return '<div class="req-row"><span class="who"><span>' + esc(p.texte) + '</span><small>' + (p.regle ? 'Réglé' : 'Envoyé') + (ms ? ' le ' + esc(dateFr(ms)) : '') + '</small></span><span class="acts"><button type="button" class="btn ghost sm danger" data-act="pb-suppr" data-id="' + esc(p.id) + '">Supprimer</button></span></div>'; }).join('');
  }
  async function envoyerPb(btn) {
    const t = $('#pb-texte'), texte = propre(t.value, PB_MAX), err = m => { $('#pb-error').textContent = m; };
    err('');
    if (texte.length < 5) return err('Décris le problème en quelques mots.');
    if (M.busy.has('pb') || needNet()) return;
    const now = Date.now(), n = [1, 2, 3].find(k => !M.pbs.some(s => s.id === idJour(uid(), now, k)));
    if (!n) return err('Trois messages par jour au plus\u00a0: reviens demain.');
    const d = { uid: uid(), texte, version, plateforme: plateforme(), at: serverTimestamp() };
    if ($('#pb-rep').checked && S.user.email) d.email = S.user.email.toLowerCase();
    M.busy.add('pb'); btn.disabled = true;
    try { await poster(ref('problemes', idJour(uid(), now, n)), d); t.value = ''; compteur(); toast('Merci\u00a0! Message envoyé'); }
    catch (e) { err(e && e.code === 'permission-denied' ? 'Pas envoyé. Vérifie la date de ton appareil et réessaie.' : 'Pas envoyé. Réessaie plus tard.'); }
    M.busy.delete('pb'); btn.disabled = false;
  }
  // Administrateur : répondre ouvre son appli d'email ; « Réglé » retire l'adresse et garde le message 90 jours.
  const APP_COURT = { android: 'Android', pc: 'PC', iphone: 'iPhone', mobile: 'Android (navigateur)' };
  const lienMail = p => 'mailto:' + encodeURIComponent(p.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Pofly\u00a0: ton message') + '&body=' + encodeURIComponent('\n\n«\u00a0' + p.texte + '\u00a0»');
  function renderPbs() {
    const L = S.pbs.filter(p => !p.regle && typeof p.texte === 'string').sort((a, b) => tsMs(b.at) - tsMs(a.at));
    $('#ad-pbs').innerHTML = L.length ? L.map(p => { const rep = typeof p.email === 'string' && MAIL_RE.test(p.email), ms = tsMs(p.at); return '<div class="req-row"><span class="who"><span>«\u00a0' + esc(p.texte) + '\u00a0»</span><small>' + esc([verLabel(String(p.version || '')), APP_COURT[p.plateforme] || '', ms ? dateFr(ms) : ''].filter(Boolean).join(' · ')) + (rep ? '' : ' · sans réponse demandée') + '</small></span><span class="acts">' +
      (rep ? '<a class="btn primary sm" href="' + esc(lienMail(p)) + '">Répondre</a>' : '') + '<button type="button" class="btn ghost sm" data-act="ad-regle" data-id="' + esc(p.id) + '">Réglé</button></span></div>'; }).join('') : '<p class="empty">Aucun problème en attente.</p>';
  }
  function menage() {
    const vieux = S.pbs.filter(p => p.regle && Date.now() - tsMs(p.regle) > PB_GARDE * 864e5); if (!vieux.length || !navigator.onLine) return;
    const b = writeBatch(db); vieux.slice(0, 400).forEach(p => b.delete(ref('problemes', p.id))); b.commit().catch(() => {}); // sinon à la prochaine ouverture
  }
  const arme = (btn, txt) => { if (btn.classList.contains('armed')) return true; btn.classList.add('armed'); btn.textContent = txt; return false; };

  /* ----- administrateur ----- */
  const ligne = (l, v) => '<div class="meta-line"><span>' + esc(l) + '</span><b>' + v + '</b></div>';
  const barres = L => { const max = Math.max(1, ...L.map(x => x[1])); return L.map(([l, n]) => '<div class="top-row static"><span class="l">' + esc(l) + '</span><span class="a">' + n + '</span><span class="bar" aria-hidden="true"><i style="width:' + Math.round(n / max * 100) + '%"></i></span></div>').join(''); };
  const APPAREIL = { android: 'Appli Android', pc: 'PC', iphone: 'iPhone et iPad', mobile: 'Android, dans le navigateur' };
  const groupes = () => regrouper(S.recues.filter(s => !s.idee && typeof s.texte === 'string').map(s => ({ id: s.id, texte: s.texte, t: tsMs(s.at) })));
  function renderAdmin() {
    const box = $('#ad-suivi'); if (!box || !S.isAdmin || $('#sub-admin').hidden) return;
    renderPbs();
    const G = groupes();
    $('#ad-idees').innerHTML = G.length ? G.map(g => '<div class="req-row"><span class="who">' + (g.length > 1 ? '<b>' + g.length + ' idées proches</b>' : '') + g.map(x => '<span>«\u00a0' + esc(x.texte) + '\u00a0»</span>').join('') + '</span><span class="acts"><button type="button" class="btn primary sm" data-act="ad-publier" data-g="' + esc(g[0].id) + '">Mettre au vote</button>' +
      (M.idees.length ? '<button type="button" class="btn ghost sm" data-act="ad-joindre" data-g="' + esc(g[0].id) + '">Joindre</button>' : '') + '<button type="button" class="btn ghost sm danger" data-act="ad-suppr" data-g="' + esc(g[0].id) + '">Supprimer</button></span></div>').join('') : '<p class="empty">Aucune idée en attente.</p>';
    $('#ad-copier').hidden = !G.length;
    const L = tri();
    $('#ad-votes').innerHTML = L.length ? L.map(x => { const v = voix(x), n = S.recues.filter(s => s.idee === x.id).length; return '<button type="button" class="top-row" data-act="ad-edit" data-id="' + esc(x.id) + '"><span class="l">' + esc(x.titre) + '<small>' + statutTxt(x.statut) + (n ? ' · ' + n + (n > 1 ? ' idées' : ' idée') : '') + '</small></span><span class="a">' + (v.n == null ? '–' : v.n + ' voix') + '</span></button>'; }).join('') : '<p class="empty">Rien au vote.</p>';
    const R = M.stats && resume(M.stats, today());
    box.innerHTML = ligne('Personnes autorisées', S.allow.length) + (R ? ligne('Actives sur 7 jours', R.sem) + ligne('Actives sur 30 jours', R.mois30) + ligne('Appareils', R.appareils.reduce((a, x) => a + x[1], 0)) : '<p class="empty">' + (M.stats === false ? 'Suivi indisponible.' : 'Chargement…') + '</p>');
    $('#ad-detail').hidden = !R || !R.total;
    if (R && R.total) {
      $('#ad-versions').innerHTML = barres(R.versions.map(([v, n]) => [verLabel(v), n]));
      $('#ad-appareils').innerHTML = barres(R.appareils.map(([p, n]) => [APPAREIL[p] || p, n]));
      $('#ad-nouveaux').innerHTML = barres(R.nouveaux.map(([m, n]) => [MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4), n]).reverse());
    }
    $('#ad-dl').innerHTML = M.dl ? (M.dl.length ? barres(M.dl.slice(0, 8).map(([v, n]) => [verLabel(v), n])) : '<p class="empty">Aucun téléchargement.</p>') : '<p class="empty">' + (M.dl === false ? 'GitHub ne répond pas.' : 'Chargement…') + '</p>';
    $('#ad-admins-card').hidden = !S.isOwner;
    $('#ad-admins').innerHTML = M.admins.length ? M.admins.map(e => '<div class="allow-row"><span>' + esc(e) + '</span><button type="button" class="btn ghost sm danger" data-act="ad-admin-del" data-email="' + esc(e) + '">Retirer</button></div>').join('') : '<p class="empty">Toi seulement.</p>';
  }
  function chargerSuivi() {
    if (!S.isAdmin || Date.now() - M.lu < 6e4) return;
    M.lu = Date.now();
    getDocs(collection(db, 'stats')).then(s => { M.stats = lire(s); renderAdmin(); }, () => { M.stats = false; renderAdmin(); });
    fetch('https://api.github.com/repos/Lorn-noross/P-Flow/releases?per_page=100', { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => (r.ok ? r.json() : Promise.reject(new Error('http')))).then(j => { M.dl = telechargements(j); renderAdmin(); }, () => { M.dl = false; renderAdmin(); });
  }
  // Nouvelle entrée au vote (depuis un groupe d'idées, ou libre) ou modification d'une entrée.
  function openIdee(x, g) {
    M.edit = { id: x ? x.id : null, at: x ? x.at : null, statut: x ? x.statut : 'vote', g: g ? g.map(s => s.id) : [] };
    openPanel(x ? 'Modifier' : 'Mettre au vote', '<div class="field"><label class="field-label" for="ad-titre">Titre</label><input class="input" id="ad-titre" maxlength="' + TITRE_MAX + '" autocomplete="off" value="' + esc(x ? x.titre : g ? propre(g[0].texte, TITRE_MAX) : '') + '"></div>' +
      '<div class="field"><label class="field-label" for="ad-texte">Détail (facultatif)</label><textarea class="input" id="ad-texte" maxlength="' + TEXTE_MAX + '">' + esc(x ? x.texte : '') + '</textarea></div>' +
      '<div class="seg seg3" id="ad-statut" role="group" aria-label="Où ça en est">' + STATUTS.map(([k, l]) => '<button type="button" data-act="ad-statut" data-v="' + k + '" aria-pressed="' + (k === M.edit.statut) + '">' + l + '</button>').join('') + '</div>' +
      '<p class="error" id="ad-error" role="alert"></p><div><button type="button" class="btn primary block" data-act="ad-save">Enregistrer</button></div>' + (x ? '<div><button type="button" class="btn ghost danger block" data-act="ad-del">Supprimer</button></div>' : ''));
  }
  const ranger = (b, ids, idee) => ids.forEach(id => b.set(ref('suggestions', id), { idee }, { merge: true }));
  function saveIdee() {
    const titre = propre($('#ad-titre').value, TITRE_MAX), e = M.edit; if (!e || needNet()) return;
    if (!titre) { $('#ad-error').textContent = 'Écris un titre.'; return; }
    const r = e.id ? ref('idees', e.id) : doc(collection(db, 'idees')), b = writeBatch(db);
    b.set(r, { titre, texte: propre($('#ad-texte').value, TEXTE_MAX), statut: e.statut, at: e.at || serverTimestamp() });
    ranger(b, e.g, r.id);
    closePanel(); write(b.commit(), 'Enregistré');
  }
  async function delIdee(btn) {
    const e = M.edit; if (!e || !e.id || needNet() || !arme(btn, 'Confirmer la suppression')) return;
    closePanel();
    try { // les voix d'abord : supprimer un document ne supprime pas ce qu'il contient
      const v = (await getDocs(collection(db, 'idees', e.id, 'votes'))).docs.map(d => ref('idees', e.id, 'votes', d.id));
      for (let i = 0; i < v.length; i += 400) { const b = writeBatch(db); v.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
      const b = writeBatch(db); b.delete(ref('idees', e.id)); ranger(b, S.recues.filter(s => s.idee === e.id).map(s => s.id), ''); await b.commit();
      M.votes.delete(e.id); toast('Supprimé');
    } catch (x) { toast(errText(x), true); }
  }
  function act(a, t) {
    const g = t.dataset.g ? groupes().find(x => x.some(s => s.id === t.dataset.g)) : null;
    if (a === 'id-vote') voter(t);
    else if (a === 'id-envoyer') envoyer(t);
    else if (a === 'id-suppr') { if (needNet() || !arme(t, 'Confirmer')) return; write(deleteDoc(ref('suggestions', t.dataset.id)), 'Idée supprimée'); }
    else if (a === 'pb-envoyer') envoyerPb(t);
    else if (a === 'pb-suppr') { if (needNet() || !arme(t, 'Confirmer')) return; write(deleteDoc(ref('problemes', t.dataset.id)), 'Message supprimé'); }
    else if (!S.isAdmin) return;
    else if (a === 'ad-regle') { if (!needNet()) write(updateDoc(ref('problemes', t.dataset.id), { regle: serverTimestamp(), email: deleteField() }), 'Réglé'); }
    else if (a === 'ad-publier') { if (g) openIdee(null, g); }
    else if (a === 'ad-nouvelle') openIdee(null, null);
    else if (a === 'ad-edit') { const x = M.idees.find(i => i.id === t.dataset.id); if (x) openIdee(x); }
    else if (a === 'ad-statut') { M.edit.statut = t.dataset.v; $$('#ad-statut button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); }
    else if (a === 'ad-save') saveIdee();
    else if (a === 'ad-del') delIdee(t);
    else if (a === 'ad-joindre') { if (g) openChoice({ anchor: t, label: 'Joindre à', value: '', options: tri().map(x => ({ v: x.id, label: x.titre })), onPick: v => { if (needNet()) return; const b = writeBatch(db); ranger(b, g.map(x => x.id), v); write(b.commit(), 'Jointe'); } }); }
    else if (a === 'ad-suppr') { if (!g || needNet() || !arme(t, 'Confirmer')) return; const b = writeBatch(db); g.forEach(x => b.delete(ref('suggestions', x.id))); write(b.commit(), 'Supprimé'); }
    else if (a === 'ad-copier') navigator.clipboard.writeText(groupes().map(x => x.map(s => '- ' + s.texte).join('\n')).join('\n\n')).then(() => toast('Idées copiées'), () => toast('Copie impossible ici.', true));
    else if (a === 'ad-admin-del') { if (!S.isOwner || needNet() || !arme(t, 'Confirmer')) return; write(deleteDoc(ref('administrateurs', t.dataset.email)), 'Retiré'); }
  }
  function ajouterAdmin(email) {
    if (!S.isOwner || needNet()) return;
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email) || email === (S.user.email || '').toLowerCase()) { toast('Email invalide.', true); return; }
    const b = writeBatch(db); b.set(ref('administrateurs', email), { at: serverTimestamp() });
    if (!S.allow.includes(email)) b.set(ref('allowlist', email), { addedAt: serverTimestamp() });
    write(b.commit(), email + ' est administrateur'); return true;
  }
  function open(sub) {
    if (sub === 'aide') { startAide(); renderAide(); return; }
    start(); if (sub === 'admin') { chargerSuivi(); menage(); } redraw(); compter(true); }
  return { open, stop, act, compteur, ajouterAdmin, renderIdees, renderAdmin };
}
