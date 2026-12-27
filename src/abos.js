// Abonnements (patch 17), l'écran seulement ; le calcul est dans abonnements.js. Un abonnement est un fixe de dépense de la catégorie
// « Abonnements » : rien à ressaisir. Trois morceaux : la carte de l'écran Fixes, son détail, et « Me prévenir avant » dans la fenêtre d'un fixe.
import { trouve } from './calcul.js';
import { AB_AVANT, abOk, abDefaut, surUnAn, totaux } from './abonnements.js';

const NB = '\u00a0', CAT = 'abonnements', BIENTOT = 45; // la carte montre ce qui se renouvelle d'ici 45 jours
export function creer(o) {
  const { $, S, F, CUR, TODAY, esc, elib, eur, ico, pose, riseIn, addM, addD, dShort, hebOk, hebDates, perNext, fixeDate, catFor, foyer, quiOf, quiBadge, infoBtn, infoBubble, openPanel, openCalendar, ucol, doc, ready, ROW_ACT } = o;
  const UNITE = { semaine: '/sem.', mois: '/mois', trimestre: '/trim.', annee: '/an' };

  // Prochain prélèvement à partir d'aujourd'hui (null : plus aucun).
  function prochain(it) {
    if (it.kind === 'heb') { for (let m = it.start.slice(0, 7) > CUR ? it.start.slice(0, 7) : CUR, i = 0; i < 3; i++, m = addM(m, 1)) { const d = hebDates(it, m).find(x => x >= TODAY); if (d) return d; } return null; }
    const pas = m => (it.kind === 'per' ? perNext(it, m) : it.end && m > it.end ? null : m);
    let m = pas(it.start > CUR ? it.start : CUR); if (m && fixeDate(it, m) < TODAY) m = pas(addM(m, 1));
    return m ? fixeDate(it, m) : null;
  }
  const reglage = it => { const a = trouve(S.abos, it.id); return abOk(a) ? { rappel: a.rappel, fin: a.fin || null } : abDefaut(it.freq); };
  // Abonnements en cours ou à venir, avec leur prochaine date et ce dont prévenir : { it, d, essai (fin de l'essai pas encore passée), alerte: { d, quoi } | null }.
  function liste() {
    const L = S.recurring.map(r => Object.assign({ kind: 'rec', freq: 'mois' }, r)).concat(S.periodiques.map(p => Object.assign({ kind: 'per' }, p)), S.hebdo.filter(hebOk).map(h => Object.assign({ kind: 'heb', freq: 'semaine' }, h)));
    return L.filter(x => x.type === 'depense' && x.start && (!x.end || (x.end >= CUR && x.end >= x.start.slice(0, 7))) && catFor(x.label) === CAT).map(it => {
      const d = prochain(it), g = reglage(it), essai = g.rappel === 'essai' && g.fin >= TODAY ? g.fin : null;
      return { it, d, essai, alerte: essai ? { d: essai, quoi: 'essai' } : g.rappel === 'renouv' && d ? { d, quoi: 'renouv' } : null };
    });
  }
  const enCours = x => x.it.start.slice(0, 7) <= CUR && !x.essai; // pendant l'essai, on ne paie pas encore
  const quand = x => (x.alerte ? (x.alerte.quoi === 'essai' ? 'Essai jusqu\'au ' + dShort(x.alerte.d) : 'Renouvellement le ' + dShort(x.alerte.d)) : x.d ? (x.it.kind === 'heb' ? 'prochain le ' + dShort(x.d) : 'le ' + dShort(x.d).split(NB)[0]) : 'dernier mois');
  function ligne(x, an) {
    const m = foyer().multi ? foyer().par.get(quiOf(x.it)) : null, a = Number(x.it.amount) || 0;
    return '<button type="button" class="row" data-act="' + ROW_ACT[x.it.kind] + '" data-id="' + esc(x.it.id) + '"><span class="row-ico fix">' + ico(x.alerte ? 'bell' : 'fixes') + quiBadge(x.it) + '</span><span class="row-main"><span class="row-label">' + elib(x.it.label) + '</span><span class="row-meta">' + esc(o.cap((m && an ? m.nom + ' · ' : '') + quand(x))) + '</span></span>' +
      '<span class="row-amt">' + eur(a) + '<small>' + UNITE[x.it.freq] + (an && x.it.freq !== 'annee' ? ' · ' + eur(surUnAn(a, x.it.freq)) + '/an' : '') + '</small></span></button>';
  }
  const parDate = (a, b) => String(a.alerte.d).localeCompare(b.alerte.d);

  /* ----- la carte (Fixes) ----- */
  let vue = false; // écran déjà affiché : la carte n'apparaît d'elle-même que là (sinon elle arrive avec lui)
  function carte() {
    const el = $('#ab-card'), ok = ready(), was = !el.hidden, la = vue; if (!ok && was) return;
    const L = ok ? liste() : [], C = L.filter(enCours); el.hidden = !L.length; vue = ok; if (!L.length) return;
    const T = totaux(C.map(x => x.it)), bientot = L.filter(x => x.alerte && x.alerte.d <= addD(TODAY, BIENTOT)).sort(parDate).slice(0, 3);
    pose(el, '<div class="ep-head"><span class="eh-l"><h3>Abonnements</h3>' + infoBtn('abo', 'Abonnements') + '</span><span class="ep-total">' + eur(T.mois) + '<small>/mois</small></span></div>' +
      infoBubble('abo', 'Tes fixes de la catégorie «' + NB + 'Abonnements' + NB + '». Il en manque un' + NB + '? Ouvre-le et change sa catégorie.') +
      '<p class="hint">' + C.length + ' abonnement' + (C.length > 1 ? 's' : '') + ' · ' + esc(eur(T.an)) + ' par an</p>' + bientot.map(x => ligne(x)).join('') +
      '<div><button type="button" class="btn ghost sm" data-act="ab-tout">Voir tout</button></div>');
    if (!was && la) riseIn(el);
  }
  /* ----- le détail ----- */
  function detail() {
    const L = liste(), C = L.filter(enCours).sort((a, b) => surUnAn(b.it.amount, b.it.freq) - surUnAn(a.it.amount, a.it.freq)), V = L.filter(x => !enCours(x)), T = totaux(C.map(x => x.it));
    openPanel('Abonnements', '<div class="dt-top"><p class="eyebrow">Chaque mois, en moyenne</p><p class="big" style="--n:' + eur(T.mois).length + '">' + eur(T.mois) + '</p><div class="meta-line"><span>Sur un an</span><b>' + eur(T.an) + '</b></div></div>' +
      (C.length ? '<div>' + C.map(x => ligne(x, true)).join('') + '</div>' : '') + (V.length ? '<h3>À venir</h3><div>' + V.map(x => ligne(x, true)).join('') + '</div>' : '') +
      '<p class="hint">Pofly te prévient ' + AB_AVANT + ' jours avant une fin d\'essai ou un renouvellement. Touche un abonnement pour le régler.</p>');
  }

  /* ----- « Me prévenir avant » dans la fenêtre d'un fixe ----- */
  // F.ab : 'non' | 'essai' | 'renouv', null = pas un abonnement. F.abFin : fin de l'essai.
  function concerne() { const l = $('#f-label').value.trim(); return F.type === 'depense' && F.freq !== 'once' && (F.cat || (l ? catFor(l) : '')) === CAT; }
  function champ() {
    if (!concerne()) F.ab = null;
    else if (!F.abTouched || F.ab == null) { const g = reglage({ id: F.orig ? F.orig.id : '', freq: F.freq }); F.ab = g.rappel; F.abFin = g.fin; }
    const on = F.ab != null; $('#f-ab-field').hidden = !on; $('#f-abfin-field').hidden = F.ab !== 'essai'; $('#f-ab-hint').hidden = true; if (!on) return;
    $('#ab-seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === F.ab)));
    $('#f-abfin-txt').textContent = F.abFin ? dShort(F.abFin) + ' ' + F.abFin.slice(0, 4) : 'Choisir le jour';
    if (F.ab === 'essai' && F.abFin) { const r = addD(F.abFin, -AB_AVANT); $('#f-ab-hint').hidden = false; $('#f-ab-hint').textContent = r > TODAY ? 'Rappel le ' + dShort(r) + ', ' + AB_AVANT + ' jours avant.' : F.abFin >= TODAY ? 'Rappel dès maintenant.' : 'Cet essai est fini.'; }
  }
  $('#ab-seg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; F.ab = b.dataset.v; F.abTouched = true; champ(); });
  $('#f-abfin').addEventListener('click', e => openCalendar({ anchor: e.currentTarget, mode: 'date', label: 'Fin de l\'essai', min: TODAY, value: F.abFin || addD(TODAY, 30), onPick: v => { F.abFin = v; F.abTouched = true; $('#f-error').textContent = ''; champ(); } }));
  // « Fin d'essai » sans sa date : on la demande.
  const manque = sel => (sel.ab === 'essai' && !sel.abFin ? 'Choisis la fin de l\'essai.' : '');
  // Écriture à faire avec le fixe `id` ([référence, données], ou null) ; `depuisId` : le fixe qu'il remplace.
  function ecrit(id, sel, depuisId, freq) {
    const a = trouve(S.abos, id), vieux = a || (depuisId && depuisId !== id ? trouve(S.abos, depuisId) : null), ok = abOk(vieux) ? vieux : null, ref = doc(ucol('abonnements'), id);
    if (sel.ab == null) return !a && ok ? [ref, { rappel: ok.rappel, fin: ok.fin || null, createdAt: Date.now() }] : null;
    const fin = sel.ab === 'essai' ? sel.abFin : null, avant = ok ? { rappel: ok.rappel, fin: ok.fin || null } : abDefaut(freq);
    if (sel.ab === avant.rappel && fin === (avant.fin || null) && (a || !ok)) return null;
    return [ref, Object.assign({ rappel: sel.ab, fin }, a ? {} : { createdAt: Date.now() })];
  }
  return { carte, detail, champ, manque, ecrit, liste, prochain };
}
