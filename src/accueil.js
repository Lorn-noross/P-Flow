// Accueil animé (patch 15, version B « Ton argent » validée le 23/12/2026) : quatre opérations arrivent, se rejoignent,
// « Il te reste » défile, puis le logo rejoint sa place, le nom monte lettre par lettre et la connexion arrive en cascade.
// Une seule fois par appareil, sans compte ouvert (`pf-accueil`), chargé à la demande par main.js. Un toucher la passe.
// Montants inventés. Seulement `transform` et `opacity` ; jamais jouée avec « Effets réduits ».
const WATER = 'cubic-bezier(.2,.7,.3,1)', NB = '\u00a0', RESTE = 934;
const PILULES = [['Salaire', '+' + NB + '1' + NB + '850', 'brut', -168, -190], ['Loyer', '−' + NB + '620', 'dep', -4, -88], ['Courses', '−' + NB + '84', 'dep', -172, 22], ['URSSAF', '−' + NB + '212', 'urssaf', -22, 130]];

// apres : temps laissé à l'écran de chargement pour s'ouvrir (ms).
export function jouer({ $, $$, EASE, SPRING, EASE_IN, apres }) {
  const ecran = $('#s-login'), ov = document.createElement('div'), live = [];
  ov.className = 'accueil'; ov.setAttribute('aria-hidden', 'true');
  ov.innerHTML = '<i class="ac-ring"></i><i class="ac-ring"></i>' + PILULES.map(p => '<div class="ac-pill"><span>' + p[0] + '</span><b style="color:var(--c-' + p[2] + ')">' + p[1] + NB + '€</b></div>').join('') + '<div class="ac-left"><span>Il te reste</span><b>' + RESTE + NB + '€</b></div>';
  ecran.append(ov); // posé avant de rendre l'écran visible : jamais un éclair de l'écran de connexion
  const num = ov.querySelector('.ac-left b'), rings = $$('.ac-ring', ov), pills = $$('.ac-pill', ov), left = ov.querySelector('.ac-left');
  let raf = 0, fin = false;
  const an = (el, k, delay, duration, easing = EASE) => { const x = el.animate(k, { delay: apres + delay, duration, easing, fill: 'both' }); live.push(x); return x; };
  // Fin, ou un toucher : tout retrouve son état normal, l'écran de connexion est prêt.
  function stop() { if (fin) return; fin = true; cancelAnimationFrame(raf); live.forEach(x => x.cancel()); ov.remove(); }
  const wave = (i, t) => an(rings[i], [{ transform: 'scale(.02)', opacity: 0, offset: 0 }, { transform: 'scale(.03)', opacity: 1, offset: .01 }, { opacity: .55, offset: .7 }, { transform: 'scale(1)', opacity: 0 }], t, 1900, WATER);
  function compte(t, d) {
    const t0 = performance.now() + apres + t, f = now => { const x = Math.min(1, Math.max(0, (now - t0) / d)); num.textContent = Math.round(RESTE * (1 - (1 - x) ** 3)) + NB + '€'; if (x < 1 && !fin) raf = requestAnimationFrame(f); };
    f(performance.now());
  }
  function marque(t) {
    const m = $('.lockup svg', ecran), r = m.getBoundingClientRect(), o = ov.getBoundingClientRect();
    const mid = 'translate(' + (o.left + o.width / 2 - r.left - r.width / 2) + 'px,' + (o.top + o.height / 2 - r.top - r.height / 2) + 'px)', pop = 560, hold = 420, move = 620, all = pop + hold + move;
    an(m, [{ opacity: 0, transform: mid + ' scale(.69)', easing: SPRING }, { opacity: 1, transform: mid + ' scale(1.25)', offset: pop / all, easing: 'linear' }, { opacity: 1, transform: mid + ' scale(1.25)', offset: (pop + hold) / all, easing: 'cubic-bezier(.5,0,.15,1)' }, { opacity: 1, transform: 'none' }], t, all, 'linear');
    const n = t + pop + hold + move * .62;
    $$('.word span', ecran).forEach((s, i) => an(s, [{ opacity: 0, transform: 'translateY(26px) scale(.8)' }, { opacity: 1, transform: 'none' }], n + i * 60, 520, SPRING));
    an($('.auth-brand p', ecran), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], n + 340, 420);
    const L = [...$('.screen-card', ecran).children].slice(1).filter(e => e.getClientRects().length);
    L.forEach((e, i) => { const x = an(e, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], n + 430 + i * 55, 460); if (i === L.length - 1) x.finished.then(stop, () => {}); });
  }
  pills.forEach((p, i) => {
    const [, , , x, y] = PILULES[i], cote = i % 2 ? 150 : -150, w = p.offsetWidth / 2, t = 150 + i * 230, out = 1720 + i * 70, D = out + 430 - t;
    an(p, [{ opacity: 0, transform: `translate(${x + cote}px,${y + 30}px) scale(.8)`, easing: SPRING }, { opacity: 1, transform: `translate(${x}px,${y}px)`, offset: 620 / D, easing: 'ease-in-out' }, { opacity: 1, transform: `translate(${x}px,${y - 7}px)`, offset: (out - t) / D, easing: EASE_IN }, { opacity: 0, transform: `translate(${-w}px,0) scale(.25)` }], t, D, 'linear');
  });
  wave(0, 2190); wave(1, 2420);
  an(left, [{ opacity: 0, transform: 'scale(.6)', easing: SPRING }, { opacity: 1, transform: 'none', offset: .3, easing: 'linear' }, { opacity: 1, transform: 'none', offset: .84, easing: EASE_IN }, { opacity: 0, transform: 'scale(1.14)' }], 2220, 1800, 'linear');
  compte(2240, 760); marque(3900);
  ov.addEventListener('pointerdown', e => { e.preventDefault(); stop(); });
  addEventListener('keydown', stop, { once: true });
}
