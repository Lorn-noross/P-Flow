// Accueil animé (patch 15, version B « Ton argent » validée le 23/12/2026) : quatre opérations arrivent, se rejoignent,
// « Il te reste » défile, le logo l'aspire, puis rejoint sa place, le nom monte lettre par lettre et la connexion arrive en
// cascade. Chaque fois que l'écran de connexion arrive sans compte ouvert, avec d'autres montants ; chargé à la demande par
// main.js. Un toucher la passe. Montants inventés. Seulement `transform` et `opacity` (et la couleur du logo, un court
// fondu) ; jamais jouée avec « Effets réduits ».
const WATER = 'cubic-bezier(.2,.7,.3,1)', NB = '\u00a0', HAUT = 122; // HAUT : le logo aspire le montant depuis au-dessus
const PLACES = [[-168, -190], [-4, -88], [-172, 22], [-22, 130]];
// Une scène = quatre opérations tirées au hasard ; « Il te reste » est toujours leur vrai total.
const R = (a, b, pas = 1) => Math.round((a + Math.random() * (b - a)) / pas) * pas;
const SCENES = [
  () => [['Salaire', 'brut', R(1450, 2350, 10)], ['Loyer', 'dep', -R(480, 760, 10)], ['Courses', 'dep', -R(58, 146)], ['Essence', 'dep', -R(38, 84)]],
  () => { const f = R(1100, 2400, 10); return [['Facture', 'brut', f], ['Matériel', 'dep', -R(70, 260)], ['Assurance', 'dep', -R(32, 78)], ['URSSAF', 'urssaf', -Math.round(f * .22)]]; },
  () => [['Salaire', 'brut', R(1450, 2350, 10)], ['Crédit', 'dep', -R(140, 290, 5)], ['Électricité', 'dep', -R(54, 118)], ['Épargne', 'ep', -R(50, 250, 10)]],
  () => [['Vente', 'brut', R(620, 1480, 5)], ['Internet', 'dep', -R(20, 42)], ['Restaurant', 'dep', -R(24, 68)], ['Cadeau', 'dep', -R(25, 90, 5)]],
  () => [['Salaire', 'brut', R(1450, 2350, 10)], ['Loyer', 'dep', -R(480, 760, 10)], ['Téléphone', 'dep', -R(10, 32)], ['Vacances', 'ep', -R(60, 240, 10)]],
];
const euros = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, NB) + NB + '€';
// Jamais deux fois de suite la même scène (`avant` : numéro de la dernière jouée).
export function tirage(avant) { let i = Math.floor(Math.random() * (SCENES.length - 1)); if (i >= avant) i++; const ops = SCENES[i](); return { i, ops, reste: ops.reduce((t, o) => t + o[2], 0) }; }

// apres : temps laissé à l'écran de chargement pour s'ouvrir (ms). t : le tirage.
export function jouer({ $, $$, EASE, SPRING, EASE_IN, apres, t: { ops, reste } }) {
  $$('.accueil').forEach(e => e.click()); // reconnecté puis déconnecté très vite : jamais deux à la fois
  const ecran = $('#s-login'), ov = document.createElement('div'), live = [];
  ov.className = 'accueil'; ov.setAttribute('aria-hidden', 'true');
  ov.innerHTML = '<i class="ac-ring"></i>'.repeat(3) + ops.map(([l, c, n]) => '<div class="ac-pill"><span>' + l + '</span><b style="color:var(--c-' + c + ')">' + (n < 0 ? '−' : '+') + NB + euros(n) + '</b></div>').join('') + '<div class="ac-left"><span>Il te reste</span><b>' + euros(reste) + '</b></div>';
  ecran.append(ov); // posé avant de rendre l'écran visible : jamais un éclair de l'écran de connexion
  const num = ov.querySelector('.ac-left b'), mot = ov.querySelector('.ac-left span'), rings = $$('.ac-ring', ov), pills = $$('.ac-pill', ov), left = ov.querySelector('.ac-left');
  let raf = 0, fin = false;
  const an = (el, k, delay, duration, easing = EASE, fill = 'both') => { const x = el.animate(k, { delay: apres + delay, duration, easing, fill }); live.push(x); return x; };
  // Fin, ou un toucher : tout retrouve son état normal, l'écran de connexion est prêt.
  function stop() { if (fin) return; fin = true; cancelAnimationFrame(raf); live.forEach(x => x.cancel()); ov.remove(); }
  const wave = (i, t, y = 0) => { const o = 'translateY(' + y + 'px) '; an(rings[i], [{ transform: o + 'scale(.02)', opacity: 0, offset: 0 }, { transform: o + 'scale(.03)', opacity: 1, offset: .01 }, { opacity: .55, offset: .7 }, { transform: o + 'scale(1)', opacity: 0 }], t, 1900, WATER); };
  function compte(t, d) {
    const t0 = document.timeline.currentTime + apres + t, f = now => { const x = Math.min(1, Math.max(0, (now - t0) / d)); num.textContent = euros(Math.round(reste * (1 - (1 - x) ** 3))); if (x < 1 && !fin) raf = requestAnimationFrame(f); };
    f(document.timeline.currentTime);
  }
  // Le montant prend un petit élan, monte dans le logo en rapetissant et y disparaît.
  function aspire(t, d) {
    const y = -HAUT - (left.offsetTop - ov.offsetHeight / 2 + num.offsetTop + num.offsetHeight / 2);
    an(mot, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], t, 200, EASE_IN);
    an(left, [{ transform: 'none', easing: 'ease-in-out' }, { transform: 'translateY(9px)', offset: .26, easing: 'cubic-bezier(.45,0,.75,.6)' }, { transform: `translateY(${y}px)` }], t, d, 'linear', 'forwards');
    an(num, [{ transform: 'none', easing: 'ease-in-out' }, { transform: 'scale(1.05)', offset: .26, easing: 'cubic-bezier(.45,.1,.75,.8)' }, { transform: 'scale(.18)', opacity: 1, offset: .94, easing: 'linear' }, { transform: 'scale(.14)', opacity: 0 }], t, d, 'linear');
  }
  // Le logo apparaît au-dessus du montant, l'avale (il gonfle et prend sa couleur un instant), puis rejoint sa place.
  function marque(t, choc) {
    const m = $('.lockup svg', ecran), r = m.getBoundingClientRect(), o = ov.getBoundingClientRect(), ink = getComputedStyle(m).color;
    const mid = 'translate(' + (o.left + o.width / 2 - r.left - r.width / 2) + 'px,' + (o.top + o.height / 2 - HAUT - r.top - r.height / 2) + 'px)', pop = 520, bat = 420, move = 620, all = choc - t + bat + move, at = (k, x, easing) => ({ opacity: 1, transform: mid + ' scale(' + k + ')', offset: x / all, easing });
    an(m, [{ opacity: 0, transform: mid + ' scale(.69)', easing: SPRING }, at(1.25, pop, 'linear'), at(1.25, choc - t, 'cubic-bezier(.2,.8,.3,1)'), at(1.52, choc - t + 130, 'ease-in-out'), at(1.25, choc - t + bat, 'cubic-bezier(.5,0,.15,1)'), { opacity: 1, transform: 'none' }], t, all, 'linear');
    an(m, [{ color: ink }, { color: 'var(--c-reste)', offset: .2 }, { color: 'var(--c-reste)', offset: .45 }, { color: ink }], choc, 720, 'linear');
    wave(2, choc, -HAUT);
    const n = choc + bat + move * .62;
    $$('.word span', ecran).forEach((s, i) => an(s, [{ opacity: 0, transform: 'translateY(26px) scale(.8)' }, { opacity: 1, transform: 'none' }], n + i * 60, 520, SPRING));
    an($('.auth-brand p', ecran), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], n + 340, 420);
    const L = [...$('.screen-card', ecran).children].slice(1).filter(e => e.getClientRects().length);
    L.forEach((e, i) => { const x = an(e, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], n + 430 + i * 55, 460); if (i === L.length - 1) x.finished.then(stop, () => {}); });
  }
  pills.forEach((p, i) => {
    const cote = i % 2 ? 150 : -150, w = p.offsetWidth / 2, x = i % 2 ? Math.min(PLACES[i][0], ov.offsetWidth / 2 - 14 - 2 * w) : Math.max(PLACES[i][0], 14 - ov.offsetWidth / 2), y = PLACES[i][1], t = 150 + i * 230, out = 1720 + i * 70, D = out + 430 - t;
    an(p, [{ opacity: 0, transform: `translate(${x + cote}px,${y + 30}px) scale(.8)`, easing: SPRING }, { opacity: 1, transform: `translate(${x}px,${y}px)`, offset: 620 / D, easing: 'ease-in-out' }, { opacity: 1, transform: `translate(${x}px,${y - 7}px)`, offset: (out - t) / D, easing: EASE_IN }, { opacity: 0, transform: `translate(${-w}px,0) scale(.25)` }], t, D, 'linear');
  });
  wave(0, 2190); wave(1, 2420);
  an(left, [{ opacity: 0, transform: 'scale(.6)', easing: SPRING }, { opacity: 1, transform: 'none' }], 2220, 540, 'linear');
  compte(2240, 760); marque(3120, 4120); aspire(3580, 570);
  ov.addEventListener('click', stop); // pas `pointerdown` : le calque partirait avant le clic, qui toucherait le bouton caché dessous
  addEventListener('keydown', stop, { once: true });
}
