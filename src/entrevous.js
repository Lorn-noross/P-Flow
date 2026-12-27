// « Entre vous » (patch 17) : qui a avancé une dépense commune, combien rendre pour être quittes. L'écran seulement ; le calcul est dans
// avances.js. Trois morceaux : « Payé par » dans la fenêtre du +, la carte de l'écran Mois (mois en cours), et son détail.
import { COMMUN } from './foyer.js';
import { trouve } from './calcul.js';
import { payeur, avecPalier, avanceOk, rembOk, dernierRemb, depuisMois, quittes } from './avances.js';

const NB = '\u00a0';
// o : ce que main.js prête (état, base, petites fonctions d'affichage).
export function creer(o) {
  const { $, S, F, CUR, TODAY, esc, elib, eur, ico, pose, riseIn, addM, dShort, MONTHS, pYM, foyer, foyerOn, quiOf, monthData, partsDuMois, isDette, fixeDate, entCovered, avatar, infoBtn, infoBubble, openPanel, closePanel, blocked, write, toastUndo, plain, ucol, doc, setDoc, deleteDoc, fold, clair, r2, ROW_ACT } = o;
  const nom = id => { const m = foyer().par.get(id); return m ? m.nom : '?'; };

  /* ----- le compte ----- */
  // Dépenses communes avancées depuis le dernier « C'est remboursé », et ce que chacun doit. null : personne n'a rien avancé.
  function etat() {
    if (!foyerOn() || !S.avances.length && !S.rembs.length) return null;
    const R = dernierRemb(S.rembs), L = [], debut = depuisMois(S.avances, R);
    for (let m = debut; m && m <= CUR; m = addM(m, 1)) {
      if (!entCovered(m)) return null; // pas encore chargé : on n'affiche rien plutôt qu'un compte faux
      const P = partsDuMois(m, true) || [], poids = Object.fromEntries(P.map(p => [p.id, p.part]));
      for (const it of monthData(m).items) {
        if (it.type !== 'depense' || isDette(it) || quiOf(it)) continue;
        const p = payeur(trouve(S.avances, it.id), m); if (!p || !foyer().par.has(p.membre)) continue;
        const dates = it.kind === 'entry' ? [it.date] : it.kind === 'heb' ? it.dates : [fixeDate(it, m)];
        for (const d of dates) L.push({ it, date: d, amount: Number(it.kind === 'heb' ? it.unit : it.amount) || 0, membre: p.membre, at: p.at, poids });
      }
    }
    const Q = quittes(L, R, TODAY); return R || Q.ops.length ? Object.assign({ R }, Q) : null;
  }
  const phrase = d => '<b>' + esc(nom(d.de)) + '</b> doit à <b>' + esc(nom(d.a)) + '</b>';
  const depuis = E => (E.R ? 'Depuis le ' + dShort(E.R.date) : E.ops.length ? 'Depuis le ' + dShort(E.ops.map(l => l.date).sort()[0]) : '');

  /* ----- la carte (Mois) ----- */
  let vue = false;
  function carte(m, ok) {
    const el = $('#ev-card'); if (!ok && !el.hidden) return; // données en route : la carte garde sa place
    const E = ok && m === CUR ? etat() : null; el.hidden = !E; if (!E) { vue = false; return; }
    pose(el, '<div class="ep-head"><span class="eh-l"><h3>Entre vous</h3>' + infoBtn('ev', 'Entre vous') + '</span></div>' +
      infoBubble('ev', 'Les dépenses communes que l\'un de vous a payées, partagées comme dans « Part de chacun ». Dans le +, choisis « Payé par ».') +
      (E.du.length ? E.du.map(d => '<div class="row static">' + avatar(d.de) + '<span class="row-main"><span class="row-label">' + phrase(d) + '</span><span class="row-meta">' + esc(depuis(E)) + '</span></span><span class="ep-total">' + eur(d.montant) + '</span></div>').join('')
        : '<p class="hint">' + 'Vous êtes quittes.' + (E.R ? ' Dernier remboursement le ' + esc(dShort(E.R.date)) + '.' : '') + '</p>') +
      '<div class="btn-row">' + (E.du.length && !S.readOnly ? '<button type="button" class="btn primary sm" data-act="ev-regle">C\'est remboursé</button>' : '') + '<button type="button" class="btn ghost sm" data-act="ev-detail">Détail</button></div>');
    if (!vue) riseIn(el); vue = true;
  }
  /* ----- le détail ----- */
  const DT = { armed: false };
  function detail() {
    const E = etat(); if (!E) return; DT.armed = false;
    const gens = E.gens.slice().sort((a, b) => b.paye - a.paye), rembs = S.rembs.filter(rembOk).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
    const ligne = l => '<button type="button" class="row" data-act="' + ROW_ACT[l.it.kind] + '" data-id="' + esc(l.it.id) + '"><span class="row-ico ' + (l.it.kind === 'entry' ? 'out' : 'fix') + '">' + ico('out') + avatar(l.membre, 'b') + '</span><span class="row-main"><span class="row-label">' + elib(l.it.label) + '</span><span class="row-meta">' + esc(dShort(l.date) + ' · payé par ' + nom(l.membre)) + '</span></span><span class="row-amt">' + eur(l.amount) + '</span></button>';
    const ops = E.ops.slice().sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
    openPanel('Entre vous', (E.du.length ? '<div class="dt-top">' + E.du.map(d => '<p class="eyebrow">' + phrase(d) + '</p><p class="big" style="--n:' + eur(d.montant).length + '">' + eur(d.montant) + '</p>').join('') + '</div>' : '<p>Vous êtes quittes.</p>') +
      (gens.length ? '<div class="qt">' + gens.map(g => '<div class="r">' + avatar(g.id) + '<span><b>' + esc(nom(g.id)) + '</b><small>Sa part' + NB + ': ' + eur(g.part) + '</small></span><span class="row-amt">' + eur(g.paye) + '<small>avancés</small></span></div>').join('') + '</div>' : '') +
      (E.du.length && !S.readOnly ? '<div><button type="button" class="btn primary block" data-act="ev-regle">C\'est remboursé</button></div>' : '') +
      (ops.length ? '<h3>Dépenses avancées</h3><div>' + ops.slice(0, 60).map(ligne).join('') + '</div>' : '') +
      (rembs.length ? '<h3>Déjà remboursé</h3><div>' + rembs.slice(0, 12).map(r => r.lignes.map(l => '<div class="row static"><span class="row-ico">' + ico('check') + '</span><span class="row-main"><span class="row-label">' + esc(dShort(r.date) + (r.date.slice(0, 4) === TODAY.slice(0, 4) ? '' : ' ' + r.date.slice(0, 4))) + '</span><span class="row-meta">' + esc(nom(l.de) + ' à ' + nom(l.a)) + '</span></span><span class="row-amt">' + eur(l.montant) + '</span></div>').join('')).join('') + '</div>' +
        (S.readOnly ? '' : '<div><button type="button" class="btn ghost block" data-act="ev-retire" data-id="' + esc(rembs[0].id) + '">Retirer le dernier remboursement</button></div>') : ''));
  }
  // « C'est remboursé » : tout ce qui est compté aujourd'hui est réglé. « Annuler » pendant 5 s ; plus tard, « Retirer » dans le détail.
  function regler() {
    if (blocked()) return; const E = etat(); if (!E || !E.du.length) return;
    const ref = doc(ucol('remboursements')); closePanel();
    write(setDoc(ref, { date: TODAY, lignes: E.du, createdAt: Date.now() })); toastUndo('Vous êtes quittes', () => { if (!blocked()) write(deleteDoc(ref), 'Remis comme avant'); });
  }
  function retirer(t) {
    if (blocked()) return; const r = S.rembs.find(x => x.id === t.dataset.id); if (!r) return;
    if (!DT.armed) { DT.armed = true; t.classList.add('armed'); t.textContent = 'Confirmer' + NB + ': retirer ce remboursement'; return; }
    closePanel(); write(deleteDoc(doc(ucol('remboursements'), r.id))); toastUndo('Remboursement retiré', () => { if (!blocked()) write(setDoc(doc(ucol('remboursements'), r.id), plain(r)), 'Remis comme avant'); });
  }

  /* ----- « Payé par » dans la fenêtre du + ----- */
  // F.pp : '' = argent commun (rien à rendre), id = cette personne, null = sans objet (pas de foyer, ou dépense de quelqu'un).
  const concerne = () => F.type === 'depense' && F.qui === '' && foyerOn();
  // Mois à partir duquel ça compte : celui de l'opération ; pour un fixe, ce mois-ci (ou son départ, s'il est plus tard) : le passé ne change pas.
  function moisOp() {
    const m = (F.freq === 'once' || F.freq === 'semaine' ? $('#f-date') : $('#f-start')).value.slice(0, 7);
    return F.freq === 'once' || (F.mode === 'new' && m > CUR) ? m : CUR;
  }
  function devine() {
    if (!concerne()) { F.pp = null; return; }
    if (F.ppTouched && F.pp != null) return;
    let p = null;
    if (F.mode !== 'new') p = payeur(trouve(S.avances, F.orig.id), F.mode === 'edit-entry' ? F.orig.month : CUR);
    else { // comme la dernière dépense du même libellé
      const l = fold($('#f-label').value); let best = null;
      if (l) for (const L of [S.entries, S.recurring, S.periodiques, S.hebdo]) for (const it of L) if (it.type === 'depense' && fold(it.label) === l && (!best || (Number(it.createdAt) || 0) >= (Number(best.createdAt) || 0))) best = it;
      p = best && payeur(trouve(S.avances, best.id), best.month || CUR);
    }
    F.pp = p && foyer().par.has(p.membre) && (F.mode !== 'new' || !foyer().par.get(p.membre).off) ? p.membre : '';
  }
  function champ() {
    devine(); const box = $('#f-pp-field'), seg = $('#pp-seg'); box.hidden = F.pp == null; if (box.hidden) return;
    const ms = foyer().ms.slice(), cur = foyer().par.get(F.pp); if (cur && cur.off) ms.push(cur);
    o.segGens(seg, ms, F.pp);
  }
  $('#pp-seg').addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (!b) return; F.pp = b.dataset.q; F.ppTouched = true; o.syncSheet(); });
  // Juste sous le choix : « Alex devra 21,40 € à Camille. »
  function apercu(a) { const t = texte(a), p = $('#f-pp-txt'); p.hidden = !t; if (t) p.innerHTML = t; }
  function texte(a) {
    if (!F.pp || F.type !== 'depense') return null;
    const m = moisOp(), autres = (partsDuMois(m > CUR ? CUR : m, true) || []).filter(p => p.id !== F.pp && p.part > 0), quand = F.freq === 'once' ? '' : ', à chaque fois, dès ' + MONTHS[pYM(m).m - 1];
    if (!autres.length) return null;
    if (autres.length === 1) return esc(nom(autres[0].id)) + ' devra ' + (a > 0 ? '<b>' + esc(clair(() => eur(r2(a * autres[0].part)))) + '</b>' : 'sa part') + ' à ' + esc(nom(F.pp)) + quand + '.';
    return 'Chacun devra sa part à ' + esc(nom(F.pp)) + quand + '.';
  }
  // Écriture à faire avec l'opération ou le fixe `id` ([référence, données], ou null si rien ne change). `depuis` : le fixe qu'il remplace.
  function ecrit(id, sel, depuisId, unique, mois) {
    const a = trouve(S.avances, id), vieux = a || (depuisId && depuisId !== id ? trouve(S.avances, depuisId) : null), ok = avanceOk(vieux) ? vieux : null, ref = doc(ucol('avances'), id), at = Date.now();
    if (unique) {
      if (sel == null || (!a && !sel)) return null; const v = sel || COMMUN;
      if (a && a.membre === v && a.mois === mois) return null;
      return [ref, Object.assign({ membre: v, mois }, a && a.membre !== COMMUN ? {} : { createdAt: at })]; // changé de personne : la date où elle a été notée reste (déjà réglée ou non)
    }
    const p = ok && payeur(ok, mois), avant = p ? p.membre : '';
    if (sel == null || sel === avant) return !a && ok && ok.paliers ? [ref, { paliers: ok.paliers, createdAt: at }] : null; // le nouveau fixe garde sa personne
    return [ref, Object.assign({ paliers: avecPalier(ok, mois, sel || COMMUN, at) }, a ? {} : { createdAt: at })];
  }
  return { carte, detail, regler, retirer, champ, apercu, ecrit, moisOp };
}
