// « Chiffres pour la CAF » et type d'activité (patch 17), l'écran seulement ; le calcul est dans activite.js.
import { r2 } from './calcul.js';
import { ACTIVITES, seuils, moisCaf, netCaf } from './activite.js';

const NB = '\u00a0';
export function creer(o) {
  const { $, S, CUR, esc, eur0, eurC, cap, clair, ico, pose, mLabel, addM, infoBtn, infoBubble, openPanel, layerOpen, openChoice, openCalendar, blocked, write, toast, foyer, quiOf, monthItems, entCovered, ucol, uref, setDoc, query, where, getDocs, avatar } = o;
  const A = { mois: CUR, qui: '', plus: [], lu: new Set() };
  // Auto-entrepreneurs du foyer (un seul, ou pas de foyer : ['']).
  const pros = () => { const p = foyer().pro; return p.length > 1 ? p : ['']; };
  const choisie = id => { const m = id && foyer().par.get(id); return (m && m.activite) || S.settings.activite; };
  const activite = id => choisie(id) || 'services';
  const nom = id => { const m = foyer().par.get(id); return m ? m.nom : ''; };
  function choisir(btn, id, apres) {
    if (blocked()) return;
    openChoice({ anchor: btn, label: 'Ton activité', value: choisie(id) || '', options: Object.keys(ACTIVITES).map(k => ({ v: k, label: ACTIVITES[k].l, hint: 'Abattement de ' + ACTIVITES[k].ab + NB + '%' })), onPick: v => {
      write(setDoc(uref('meta', 'settings'), id ? { foyer: { membres: { [id]: { activite: v } } } } : { activite: v }, { merge: true }), 'Activité' + NB + ': ' + ACTIVITES[v].l); if (apres) apres(v);
    } });
  }

  /* ----- plafonds (Année), selon l'activité ; un jeu par auto-entrepreneur ----- */
  function plafonds(yd, y) {
    const P = pros(), base = id => r2(yd.counted.reduce((a, d) => a + d.items.reduce((b, it) => b + (it.type === 'revenu' && it.urssaf && (!id || quiOf(it) === id) ? Number(it.amount) || 0 : 0), 0), 0));
    const barre = (l, v, max) => { const p = v / max; return '<div class="meter ' + (p >= 1 ? 'over' : p >= 0.8 ? 'warn' : '') + '"><div class="meter-top"><b>' + l + '</b><span>' + eurC(v) + ' / ' + clair(() => eurC(max)) + '</span></div><div class="bar"><i style="width:' + Math.min(100, Math.max(p * 100, v > 0 ? 1.5 : 0)).toFixed(1) + '%"></i></div></div>'; };
    pose($('#y-meters'), P.map(id => { const s = seuils(activite(id), y), v = base(id), q = id ? ' · ' + esc(nom(id)) : ''; return barre('Franchise de TVA' + q, v, s.tva) + barre('Plafond micro' + q, v, s.micro); }).join(''));
    const s = seuils(activite(P[0]), y), e = n => clair(() => eur0(n));
    pose($('#y-meters-note'), (P.length > 1 ? '' : esc(ACTIVITES[activite('')].l) + ' · <button type="button" class="link" data-act="activite">' + (choisie('') ? 'Changer' : 'Choisir') + '</button><br>') +
      'Au-delà ' + (P.length > 1 ? 'du premier seuil' : 'de ' + e(s.tva)) + ', la TVA s\'applique l\'année suivante.' + infoBtn('tva', 'Franchise de TVA') +
      infoBubble('tva', 'Calculé sur les revenus marqués «' + NB + 'soumis à l\'URSSAF' + NB + '». ' + P.map(id => { const x = seuils(activite(id), y); return (id ? nom(id) + ', ' : '') + ACTIVITES[activite(id)].l.toLowerCase() + NB + ': au-delà de ' + e(x.tva) + ' sur l\'année, la TVA s\'applique au 1er janvier suivant' + NB + '; au-delà de ' + e(x.majore) + ', dès le dépassement.'; }).join(' ')));
  }

  /* ----- chiffres pour la CAF ----- */
  // Chiffre d'affaires encaissé d'un mois. Mois pas chargé (l'année d'avant) : ses opérations sont lues à part.
  function brut(m, id) {
    const la = entCovered(m), it = monthItems(m).items.filter(x => la || x.kind !== 'entry').concat(la ? [] : A.plus.filter(e => e.month === m));
    return r2(it.reduce((a, x) => a + (x.type === 'revenu' && x.urssaf && (!id || quiOf(x) === id) ? Number(x.amount) || 0 : 0), 0));
  }
  function charge(ms) {
    const loin = ms.filter(m => !entCovered(m) && !A.lu.has(m)); if (!loin.length) return null;
    return getDocs(query(ucol('entries'), where('month', '>=', loin[0]), where('month', '<=', loin[loin.length - 1]))).then(s => {
      loin.forEach(m => A.lu.add(m)); A.plus = A.plus.filter(e => !loin.includes(e.month)).concat(s.docs.map(d => Object.assign({ id: d.id }, d.data())));
    });
  }
  function ouvre() { const P = pros(); if (!P.includes(A.qui)) A.qui = P[0]; A.mois = CUR; A.lu.clear(); A.plus = []; openPanel('Chiffres pour la CAF', '<div id="caf-body" class="panel-body"></div>'); rend(); }
  function rend() {
    const el = $('#caf-body'); if (!el) return;
    const ms = moisCaf(A.mois), att = charge(ms), act = choisie(A.qui), P = pros();
    if (att) att.then(rend, () => { const e = $('#caf-err'); if (e) e.textContent = 'Lecture impossible pour le moment. Réessaie.'; });
    const v = n => '<button type="button" data-act="caf-copie" data-v="' + n + '" aria-label="Copier ' + esc(eur0(n)) + '">' + (att ? '…' : esc(eur0(n))) + ico('copie') + '</button>', b = ms.map(m => (att ? 0 : brut(m, A.qui)));
    pose(el, (P.length > 1 ? '<div class="seg qui" id="caf-qui" role="group" aria-label="Pour qui">' + P.map(id => '<button type="button" data-act="caf-qui" data-q="' + esc(id) + '" aria-pressed="' + (id === A.qui) + '">' + avatar(id, 's') + '<span>' + esc(nom(id)) + '</span></button>').join('') + '</div>' : '') +
      '<div class="field"><span class="field-label">Tu déclares en</span><button type="button" class="input pick" data-act="caf-mois" aria-haspopup="dialog"><span>' + esc(cap(mLabel(A.mois))) + '</span>' + ico('mois') + '</button></div>' +
      '<div class="field"><span class="field-label">Ton activité</span><button type="button" class="input pick" data-act="caf-act" aria-haspopup="listbox"><span>' + (act ? esc(ACTIVITES[act].l) + ' · ' + ACTIVITES[act].ab + NB + '%' : 'Choisir') + '</span>' + ico('down') + '</button></div>' +
      (act ? '<div class="caf-tab"><div class="caf-r"><span>La CAF demande</span><span>Net</span><span>Brut</span></div>' + ms.map((m, i) => '<div class="caf-r"><b>' + esc(cap(mLabel(m).split(' ')[0])) + (m.slice(0, 4) !== A.mois.slice(0, 4) ? ' <small>' + m.slice(0, 4) + '</small>' : '') + '</b>' + v(netCaf(b[i], act)) + v(Math.round(b[i])) + '</div>').join('') + '</div><p class="error" id="caf-err" role="alert"></p>' +
        '<p class="hint">Touche un montant pour le copier. Net' + NB + ': après l\'abattement de ' + ACTIVITES[act].ab + NB + '%.</p><p class="notice">Seulement ce que tu as encaissé. Vérifie sur caf.fr avant de valider.</p>' : '<p class="hint">L\'abattement en dépend.</p>') +
      '<div><a class="btn ghost block" href="https://www.caf.fr/" target="_blank" rel="noopener">Ouvrir caf.fr</a></div>');
  }
  function geste(a, t) {
    if (a === 'caf-open') ouvre();
    else if (a === 'caf-qui') { A.qui = t.dataset.q; rend(); }
    else if (a === 'caf-mois') openCalendar({ anchor: t, mode: 'month', label: 'Tu déclares en', min: '2025-03-01', max: addM(CUR, 3) + '-01', value: A.mois, onPick: v => { A.mois = v; rend(); } });
    else if (a === 'caf-act') choisir(t, A.qui);
    else if (a === 'caf-copie') { if (t.textContent === '…') return; navigator.clipboard.writeText(t.dataset.v).then(() => toast('Copié'), () => toast('Copie impossible. Note le montant.', true)); }
    else if (a === 'activite') choisir(t, '');
  }
  return { plafonds, geste, rend: () => { if ($('#caf-body') && layerOpen()) rend(); } };
}
