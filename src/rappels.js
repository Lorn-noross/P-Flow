// Rappels avec le montant (patch 17) : URSSAF, CFE, gros prélèvements, abonnements. Tout se calcule sur l'appareil, rien n'est envoyé.
// - Android, notifications autorisées : programmées à l'avance (module officiel @capacitor/local-notifications, chargé seulement là), à 9 h,
//   sans alarme exacte ; refaites à chaque ouverture et à chaque changement, donc le montant est celui de la dernière fois que Pofly a été ouvert.
// - PC, iPhone, ou notifications pas autorisées : une ligne en haut de l'appli, à partir du jour du rappel.
// Réglages propres à l'appareil : `pf-rappels` = { urs, cfe, gros, abo (true / false), seuil } ; `pf-rappels-vus-<compte>` = { id: 'AAAA-MM-JJ' (programmé
// ce jour-là, à 9 h) | 'AAAA-MM-JJ vu' (montré tout de suite) } ; `pf-rappels-bandeau-<compte>` = { id: 'ok' | jour où l'on a touché « Plus tard » }.
// Le montant n'est jamais écrit dans une notification quand le verrou de l'appli ou « Masquer les montants » est activé.
import { AB_AVANT } from './abonnements.js';

const NB = '\u00a0', HEURE = 9, LOIN = 62, URS_AVANT = 5; // jours programmés d'avance ; URSSAF : 5 jours avant
export const DEFAUT = { urs: false, cfe: false, gros: false, abo: true, seuil: 100 }, SEUILS = [50, 100, 200, 300, 500];
export function lisReglage(txt) {
  let r = null; try { r = JSON.parse(txt || 'null'); } catch (e) { /* abîmé : réglage de départ */ }
  const o = Object.assign({}, DEFAUT); if (!r || typeof r !== 'object') return o;
  for (const k of ['urs', 'cfe', 'gros', 'abo']) if (typeof r[k] === 'boolean') o[k] = r[k];
  if (SEUILS.includes(r.seuil)) o.seuil = r.seuil;
  return o;
}
// Numéro d'une notification, toujours le même pour le même rappel (entier positif sur 31 bits, comme Android le demande).
export const numero = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 2147483647; return h + 1; };
// Que faire de chaque rappel ? L : [{ id, q (jour du rappel), d (jour de l'échéance) }], vus : { id: jour }, T : aujourd'hui, h : l'heure.
// Renvoie { poser: [[rappel, 'q' | 'maintenant']], vus } : pas encore passé → le jour dit ; déjà passé mais jamais montré (réglage activé en retard) →
// maintenant ; déjà montré → rien.
// Déjà partis : montrés, ou programmés pour un moment passé. On s'en souvient deux ans.
export const partis = (vus, T, h) => Object.fromEntries(Object.entries(vus).filter(([, j]) => typeof j === 'string' && (j.length > 10 || j < T || (j === T && h >= HEURE)) && +j.slice(0, 4) >= +T.slice(0, 4) - 1));
export function planning(L, vus, T, h) {
  const poser = [], neuf = partis(vus, T, h);
  for (const r of L) {
    if (neuf[r.id] || r.d < T) continue;
    if (r.q > T || (r.q === T && h < HEURE)) { poser.push([r, 'q']); neuf[r.id] = r.q; } else { poser.push([r, 'maintenant']); neuf[r.id] = T + ' vu'; }
  }
  return { poser, vus: neuf };
}

export function creer(o) {
  const { $, S, LOCK, MASQUE, CUR, TODAY, esc, eur, eurC, sansMontant, clair, isNative, isPro, lsGet, lsSet, addM, addD, dShort, ymd, perId, perDeadline, paiementOf, urssafPeriod, entCovered, ready, monthItems, isDette, fixeDate, abos, openPay, openChoice, toast, riseIn, setView, joinFr } = o;
  let R = lisReglage(lsGet('pf-rappels')), perm = isNative ? '' : 'non', LN = null, sig = '', file = null, minut = 0;
  const lis = k => { try { const v = JSON.parse(lsGet(k) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const notif = () => isNative && perm === 'granted';
  // Une liste par compte : ce qu'on a vu avec un compte ne cache rien dans un autre, sur le même téléphone.
  const cle = k => k + '-' + (S.compte || (S.user ? S.user.uid : '')), heure = () => new Date().getHours();
  const nettoie = k => lsSet(k, JSON.stringify(partis(lis(k), TODAY, heure()))); // retirés du téléphone avant d'être partis : à refaire au retour

  /* ----- ce dont il faut prévenir ----- */
  // { id, q (jour du rappel), d (jour de l'échéance), k (sorte), t (titre), x (texte), m } ; `net` : sans aucun montant.
  function liste(net) {
    const L = [], fin = addD(TODAY, LOIN), e = n => clair(() => eur(n)), ec = n => clair(() => eurC(n)), nom = l => (net ? sansMontant(l) : String(l));
    const jour = (d, q) => (d === q ? 'Aujourd\'hui' : 'Demain');
    if (isPro() && R.urs) {
      const vu = new Set();
      for (let k = -5; k <= 1; k++) {
        const m = addM(CUR, k), id = perId(m), d = ymd(perDeadline(m)); if (vu.has(id) || d < TODAY || addD(d, -URS_AVANT) > fin) continue; vu.add(id);
        const p = paiementOf(id); if (p && p.payee) continue;
        const u = urssafPeriod(m); L.push({ id: 'urs-' + id, q: addD(d, -URS_AVANT), d, k: 'urs', m, t: u.title + (net ? '' : NB + ': ' + e(u.total)), x: 'À payer d\'ici le ' + dShort(d) + '.' + (u.base > 0 ? (net ? '' : ' Tu déclares ' + ec(u.base) + '.') : ' Déclare même si tu n\'as rien encaissé.') });
      }
    }
    if (isPro() && R.cfe) for (const y of [+TODAY.slice(0, 4), +TODAY.slice(0, 4) + 1]) { const d = y + '-12-15', q = y + '-12-05'; if (d >= TODAY && q <= fin) L.push({ id: 'cfe-' + y, q, d, k: 'cfe', t: 'CFE' + NB + ': à payer avant le 15 décembre', x: 'Ton avis est sur impots.gouv.fr, espace professionnel.' }); }
    if (R.gros) {
      const J = new Map();
      for (let m = CUR; m <= fin.slice(0, 7); m = addM(m, 1)) for (const it of monthItems(m).items) {
        if (it.type !== 'depense' || it.kind === 'entry' || it.kind === 'detv') continue; const a = Number(it.kind === 'heb' ? it.unit : it.amount) || 0; if (a < R.seuil) continue;
        for (const d of it.kind === 'heb' ? it.dates : [isDette(it) ? it.date : fixeDate(it, m)]) if (d >= TODAY && d <= fin) (J.get(d) || J.set(d, []).get(d)).push({ l: it.label, a });
      }
      for (const [d, xs] of J) {
        const q = addD(d, -1), tot = xs.reduce((s, x) => s + x.a, 0), jr = jour(d, TODAY);
        L.push({ id: 'gros-' + d, q, d, k: 'gros', t: jr + NB + ': ' + (xs.length === 1 ? nom(xs[0].l) + (net ? '' : ', ' + ec(xs[0].a)) : xs.length + ' prélèvements' + (net ? '' : ', ' + ec(tot))), x: xs.length === 1 ? 'Prélevé le ' + dShort(d) + '.' : joinFr(xs.map(x => nom(x.l) + (net ? '' : ' ' + ec(x.a)))) + '.' });
      }
    }
    if (R.abo) for (const x of abos()) {
      if (!x.alerte || x.alerte.d < TODAY || addD(x.alerte.d, -AB_AVANT) > fin) continue;
      const d = x.alerte.d, essai = x.alerte.quoi === 'essai', u = { semaine: 'par semaine', mois: 'par mois', trimestre: 'par trimestre', annee: 'par an' }[x.it.freq], prix = net ? '' : ec(Number(x.it.amount) || 0) + ' ' + u;
      L.push({ id: 'abo-' + x.it.id + '-' + d, q: addD(d, -AB_AVANT), d, k: 'abo', t: nom(x.it.label) + NB + ': ' + (essai ? 'l\'essai finit le ' : 'renouvellement le ') + dShort(d), x: essai ? (net ? 'Il devient payant ensuite.' : 'Ensuite, ' + prix + '.') : (net ? '' : prix + '. ') + 'Plus envie' + NB + '? Résilie avant.' });
    }
    return L.sort((a, b) => a.q.localeCompare(b.q) || a.id.localeCompare(b.id));
  }
  // Les montants ne sont justes que si le mois en cours et l'URSSAF à payer sont chargés (pas quand on regarde une autre année).
  const pret = () => S.ready && ready() && !!S.settings && entCovered(CUR) && entCovered(addM(CUR, -3));

  /* ----- notifications (Android) ----- */
  // Rendu dans un objet : un module Capacitor donné tel quel à une promesse serait pris lui-même pour une promesse (« then » pas prévu, tout s'arrête).
  const charge = () => (LN ? Promise.resolve({ n: LN }) : import('@capacitor/local-notifications').then(m => {
    LN = m.LocalNotifications;
    LN.addListener('localNotificationActionPerformed', a => { const v = a && a.notification && a.notification.extra && a.notification.extra.vue; if (v === 'mois' || v === 'fixes') setTimeout(() => { if (S.ready) setView(v); }, 400); });
    return { n: LN };
  }));
  // Un seul travail à la fois : tout est retiré puis reprogrammé.
  function planifie() {
    clearTimeout(minut); if (!isNative) return;
    minut = setTimeout(() => {
      if (!notif() || !pret()) return;
      const net = LOCK.on || MASQUE.on, L = liste(net), k = cle('pf-rappels-vus'), s = JSON.stringify([L, TODAY, k]); if (s === sig) return; sig = s;
      file = (file || Promise.resolve()).then(async () => {
        const { n } = await charge(), h = heure(), vus = lis(k), P = planning(L, vus, TODAY, h);
        try { Object.keys(localStorage).filter(x => x.startsWith('pf-rappels-vus-') && x !== k).forEach(nettoie); } catch (e) { /* stockage indisponible */ }
        await n.createChannel({ id: 'rappels', name: 'Rappels', description: 'URSSAF, prélèvements et abonnements', importance: 3, visibility: 0 }); // contenu caché sur l'écran verrouillé si le téléphone est réglé ainsi
        // Celui de ce matin peut arriver avec un peu de retard (alarme pas exacte) : on le laisse partir.
        await tout(n, new Set(Object.keys(vus).filter(id => vus[id] === TODAY && h >= HEURE).map(numero)));
        if (P.poser.length) await n.schedule({ notifications: P.poser.map(([r, quand]) => ({ id: numero(r.id), title: r.t, body: r.x, largeBody: r.x, channelId: 'rappels', isExactNotification: false, autoCancel: true, extra: { vue: r.k === 'abo' ? 'fixes' : 'mois' },
          // « maintenant » : montrée tout de suite, jamais programmée à quelques secondes (un autre réglage touché entre-temps l'aurait annulée).
          ...(quand === 'q' ? { schedule: { at: new Date(+r.q.slice(0, 4), +r.q.slice(5, 7) - 1, +r.q.slice(8, 10), HEURE), allowWhileIdle: true } } : {}) })) });
        lsSet(k, JSON.stringify(P.vus));
      }).catch(() => { sig = ''; });
    }, 1500);
  }
  const tout = (n, garde) => n.getPending().then(p => { const L = p.notifications.filter(x => !(garde && garde.has(x.id))).map(x => ({ id: x.id })); return L.length ? n.cancel({ notifications: L }) : null; });
  // Déconnexion : plus rien au nom de ce compte sur le téléphone. Les rappels déjà partis restent notés (sinon ils reviendraient).
  function vide() { const k = cle('pf-rappels-vus'); clearTimeout(minut); sig = ''; if (notif()) file = (file || Promise.resolve()).then(() => charge()).then(({ n }) => tout(n)).then(() => nettoie(k)).catch(() => {}); return file || Promise.resolve(); }
  const etatPerm = () => (isNative ? charge().then(({ n }) => n.checkPermissions()).then(p => { const v = p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt', neuf = v !== perm; perm = v; if (neuf) { carte(); bandeau(); planifie(); } }, () => { perm = 'non'; }) : Promise.resolve());
  function demande() { return charge().then(({ n }) => n.requestPermissions()).then(p => { perm = p.display === 'granted' ? 'granted' : 'denied'; sig = ''; carte(); bandeau(); planifie(); toast(perm === 'granted' ? 'Notifications activées' : 'Autorise Pofly dans les notifications du téléphone.', perm !== 'granted'); }, () => { /* fenêtre fermée */ }); }

  /* ----- une ligne en haut de l'appli (PC, iPhone, ou sans notifications) ----- */
  let vu = '';
  function bandeau() {
    const el = $('#rap-banner'), B = lis(cle('pf-rappels-bandeau')), r = !notif() && perm !== '' && pret() ? liste(MASQUE.on).find(x => x.q <= TODAY && x.d >= TODAY && B[x.id] !== 'ok' && B[x.id] !== TODAY) : null;
    if (!pret() && !el.hidden) return; // données en route : la ligne garde sa place
    el.hidden = !r; if (!r) { vu = ''; return; }
    o.pose(el, '<span><b>' + esc(r.t) + '</b><br>' + esc(r.x) + '</span><span class="acts"><button type="button" class="link" data-act="rap-tard" data-id="' + esc(r.id) + '">Plus tard</button>' +
      (r.k === 'urs' ? '<button type="button" class="link" data-act="rap-paye" data-m="' + esc(r.m) + '">Je l\'ai payée</button>' : '<button type="button" class="link" data-act="rap-ok" data-id="' + esc(r.id) + '">OK</button>') + '</span>');
    if (vu !== r.id) riseIn(el); vu = r.id;
  }
  function range(id, v) { const B = lis(cle('pf-rappels-bandeau')), lim = addD(TODAY, -400); for (const k of Object.keys(B)) { const j = (k.match(/\d{4}-\d{2}-\d{2}$/) || [])[0]; if (j && j < lim) delete B[k]; } B[id] = v; lsSet(cle('pf-rappels-bandeau'), JSON.stringify(B)); bandeau(); }

  /* ----- Réglages → Mon compte → Rappels ----- */
  function carte() {
    const el = $('#rap-card'); if (!el) return; const pro = isPro();
    $('#rap-hint').textContent = notif() ? 'Une notification sur ce téléphone, avec le montant.' : isNative ? 'Une notification, avec le montant. Sans autorisation, une ligne dans Pofly.' : 'Une ligne en haut de Pofly, avec le montant.';
    $('#rap-perm').hidden = !isNative || perm === 'granted' || perm === '';
    for (const k of ['urs', 'cfe', 'gros', 'abo']) { const i = $('#rap-' + k); if (i.checked !== R[k]) i.checked = R[k]; i.closest('.check').hidden = !pro && (k === 'urs' || k === 'cfe'); }
    $('#rap-seuil-field').hidden = !R.gros; $('#rap-seuil-txt').textContent = clair(() => eurC(R.seuil));
  }
  function regle(k, v) {
    R = Object.assign({}, R, { [k]: v }); lsSet('pf-rappels', JSON.stringify(R)); sig = ''; carte(); bandeau();
    if (v === true && isNative && perm !== 'granted') demande(); else planifie();
  }
  $('#rap-card').addEventListener('change', e => { const k = e.target.id.slice(4); if (k in DEFAUT) regle(k, e.target.checked); });
  function geste(a, t) {
    if (a === 'rap-tard') range(t.dataset.id, TODAY); else if (a === 'rap-ok') range(t.dataset.id, 'ok'); else if (a === 'rap-paye') openPay(t.dataset.m); else if (a === 'rap-notif') demande();
    else if (a === 'rap-seuil') openChoice({ anchor: t, label: 'À partir de', value: String(R.seuil), options: SEUILS.map(n => ({ v: String(n), label: clair(() => eurC(n)) })), onPick: v => regle('seuil', +v) });
  }
  let debut = false;
  // Appelé à chaque affichage : rien de coûteux ici (la programmation attend 1,5 s sans changement).
  function rend() { if (!debut) { debut = true; etatPerm(); } bandeau(); if (S.view === 'reglages') carte(); planifie(); }
  return { rend, geste, vide, etatPerm };
}
