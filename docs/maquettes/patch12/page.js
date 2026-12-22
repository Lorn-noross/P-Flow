// Dessine les nouveautés du patch 12 par-dessus la vraie appli (dans la page). D = données calculées par images.mjs.
window.P12 = D => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }), E0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur = n => E.format(n), eur0 = n => E0.format(n), eurC = n => (Number.isInteger(n) ? eur0(n) : eur(n));
  const ico = (id, c = '') => `<svg class="i ${c}"><use href="#i-${id}"/></svg>`;
  const info = (label, on) => `<button type="button" class="cinfo" aria-expanded="${!!on}" aria-label="Explication : ${label}">${ico('i')}</button>`;
  const cexp = t => `<p class="cexp">${t}<i class="cexp-t" aria-hidden="true"></i></p>`;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const num = s => parseFloat(s.replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.'));
  const sym = (id, d) => { if (!$('#i-' + id)) $('svg symbol').parentNode.insertAdjacentHTML('beforeend', `<symbol id="i-${id}" viewBox="0 0 24 24">${d}</symbol>`); };
  sym('note', '<path d="M6.5 3.5h8l4 4v11a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M8.5 11h7M8.5 15h4.5"/>');
  sym('budget', '<path d="M4 7.5h16M4 12h16M4 16.5h16" stroke-opacity=".35"/><path d="M4 7.5h10M4 12h6M4 16.5h13"/>');
  sym('bars', '<path d="M5.5 19v-6M12 19V6M18.5 19v-9" stroke-width="3.4"/>');
  sym('line', '<path d="M4 16.5l5-5.5 4 3 7-8"/>');
  sym('hbars', '<path d="M5 6.5h14M5 12h9M5 17.5h5" stroke-width="3.2"/>');
  sym('ring', '<circle cx="12" cy="12" r="7" stroke-width="3.6"/>');
  const seg = (cls, items, on) => `<div class="seg ${cls}" role="group">${items.map((x, i) => `<button type="button" aria-pressed="${i === on}">${x}</button>`).join('')}</div>`;
  const panel = (title, html) => { $('#panel-title').textContent = title; $('#panel-body').innerHTML = html; };
  const amount = v => `<div class="amount-wrap small"><input inputmode="decimal" value="${v}"><span>€</span></div>`;
  const pick = (txt, i) => `<button type="button" class="input pick"><span>${txt}</span>${ico(i)}</button>`;
  return {
    budgets() {
      const rows = D.budgets.map(b => { const over = b.spent > b.max; return `<button class="bg-row${over ? ' over' : ''}"><span class="l">${b.label}</span><span class="a">${over ? '<b>' + eurC(+(b.spent - b.max).toFixed(2)) + '</b> de plus' : 'reste <b>' + eurC(+(b.max - b.spent).toFixed(2)) + '</b>'}</span><span class="bar"><i style="width:${(over ? b.max / b.spent : b.spent / b.max) * 100}%"></i>${over ? '<i></i>' : ''}</span><span class="m">${eurC(b.spent)} sur ${eurC(b.max)}${b.own ? ' · seulement en octobre' : ''}</span></button>`; }).join('');
      $('.casc-card').after(el(`<article class="card dt-card" id="bg-card"><div class="ep-head"><span class="eh-l"><h3>Budgets</h3>${info('Budgets')}</span><button class="link">Ajouter</button></div><div class="bg-list">${rows}</div></article>`));
    },
    budgetPanel() {
      panel('Budget', `<div class="field"><span class="field-label">Catégorie</span>${pick('Courses', 'down')}</div>
        <div class="field"><span class="field-label">Par mois</span>${amount('300')}<p class="hint">D'habitude : ${eur0(D.avgCourses)} par mois.</p></div>
        <div class="field"><span class="field-label">Pour</span>${seg('', ['Tous les mois', 'Seulement octobre'], 0)}<p class="hint">Tes charges fixes comptent aussi.</p></div>
        <div><button type="button" class="btn primary block">Enregistrer</button></div><div><button type="button" class="btn ghost block">Retirer le budget</button></div>`);
    },
    but() {
      for (const r of $$('#ep-card .row')) {
        const b = D.buts[$('.row-label', r).textContent]; if (!b) continue;
        const have = num($('.row-amt', r).textContent), w = el('<div class="but-item"></div>');
        r.before(w); w.append(r);
        $('.row-amt', r).insertAdjacentHTML('beforeend', `<small>sur ${eurC(b.montant)}</small>`);
        if (b.date) $('.row-main', r).insertAdjacentHTML('beforeend', `<span class="row-meta">${eur0((b.montant - have) / b.mois)}/mois jusqu'en ${b.quand}</span>`);
        w.insertAdjacentHTML('beforeend', `<div class="bar"><i style="width:${have / b.montant * 100}%"></i></div>`);
      }
    },
    butPanel() {
      const b = D.buts.Vacances;
      panel('But · Vacances', `<div class="field"><span class="field-label">À atteindre</span>${amount('1 500')}</div>
        <div class="field"><span class="field-label">Pour quand ? (facultatif)</span>${pick('Juin 2027', 'mois')}</div>
        <p class="uc-due">Il manque ${eur0(b.montant - 900)} : <b>${eur0((b.montant - 900) / b.mois)} par mois</b> jusqu'en juin 2027.</p>
        <div><button type="button" class="btn primary block">Enregistrer</button></div><div><button type="button" class="btn ghost block">Retirer le but</button></div>`);
    },
    note() {
      $('#ep-card').after(el(`<button class="card note-card" id="note-card"><h3>Note du mois</h3><p class="note-txt"></p></button>`));
      $('.note-txt').textContent = D.note;
    },
    notePanel() {
      panel('Note d\'octobre', `<div class="field"><textarea class="input" maxlength="500" aria-label="Note du mois"></textarea><span class="hint note-count">${D.note.length} / 500</span></div>
        <div><button type="button" class="btn primary block">Enregistrer</button></div><div><button type="button" class="btn ghost block">Effacer la note</button></div>`);
      $('#panel-body textarea').value = D.note;
    },
    menu() {
      const l = $('.pop-list'), t = l.querySelector('button').outerHTML;
      for (const x of ['Écrire une note', 'Ajouter un budget']) { const b = el(t); $('span', b).textContent = x; l.prepend(b); }
    },
    repere() {
      const p = D.repere;
      $('#fin-card').after(el(`<article class="card rp-card" id="rp-card"><div class="rp-head"><span class="eh-l"><h3>Repère</h3>${info('Repère', true)}</span><button class="link">Masquer</button></div>
        ${cexp('Tes dépenses de logement sur tes revenus nets, moyenne des 3 derniers mois. Un tiers : l\'usage des bailleurs, pas une loi. Les locataires du privé sont à 25 % en moyenne, aides déduites (INSEE, 2024). Repère général, pas un conseil personnalisé.')}
        <div class="rp-line"><b>Ton logement</b><span class="v">${Math.round(p)} %</span></div>
        <div class="rp-bar"><div class="bar"><i style="width:${p}%"></i></div><i class="tick" style="left:33.33%"></i><span class="tl" style="left:33.33%">un tiers au plus</span></div></article>`));
    },
    // Année, « Où part l'argent » : lit la liste « Par catégorie » de l'appli, garde les 6 premières + Autres.
    anneau(couleurs) {
      const card = $('#y-top').closest('.card');
      let rows = $$('#y-top .top-row').map(r => ({ l: $('.l', r).firstChild.textContent, v: num($('.a', r).firstChild.textContent) }));
      const tot = rows.reduce((a, r) => a + r.v, 0), rest = rows.slice(6);
      rows = rows.slice(0, 6); if (rest.length) rows.push({ l: 'Autres', v: rest.reduce((a, r) => a + r.v, 0), o: 1 });
      const dark = document.documentElement.dataset.scheme === 'dark';
      const HUES = dark ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'] : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
      const MIX = [100, 84, 70, 57, 46, 36];
      const col = (r, i) => (r.o ? 'color-mix(in srgb,var(--c-fixes) 55%,var(--surface))' : couleurs ? HUES[i] : `color-mix(in srgb,var(--c-dep) ${MIX[i]}%,var(--surface))`);
      const R = 84, W = 26, C = 2 * Math.PI * R; let a = 0;
      const arcs = rows.map((r, i) => { const len = r.v / tot * C, s = `<circle cx="110" cy="110" r="${R}" fill="none" style="stroke:${col(r, i)}" stroke-width="${W}" stroke-dasharray="${Math.max(1, len - 3)} ${C}" stroke-dashoffset="${-a}" transform="rotate(-90 110 110)"/>`; a += len; return s; }).join('');
      const pc = rows.map(r => Math.round(r.v / tot * 100));
      $('.card-head', card).insertAdjacentHTML('beforeend', seg('g-type', [ico('hbars'), ico('ring')], 1));
      $('#y-top').innerHTML = `<div class="ring-wrap"><svg width="220" height="220" viewBox="0 0 220 220">${arcs}</svg><div class="ring-c"><b>${eur0(tot)}</b><span>depuis janvier</span></div></div>` +
        rows.map((r, i) => `<button class="ring-row"><i class="sw" style="background:${col(r, i)}"></i><span class="l">${r.l}</span><span class="a">${eur0(r.v)}</span><span class="p">${pc[i]} %</span></button>`).join('');
      return { tot, rows, pc: pc.reduce((x, y) => x + y, 0) };
    },
    // Année, « Sur ton compte » : lit les montants des barres de l'appli et trace la courbe sur la même échelle.
    courbe() {
      const svg = $('#chart svg'), gs = $$('.bar-g', svg), H = +svg.getAttribute('height'), y0 = +$('.gl0', svg).getAttribute('y1');
      const pts = gs.map(g => { const h = $('.b-hit', g), b = $('.b-pos,.b-neg', g), x = +h.getAttribute('x') + +h.getAttribute('width') / 2, neg = b && b.classList.contains('b-neg'); return { x, y: b ? (neg ? +b.getAttribute('y') + +b.getAttribute('height') : +b.getAttribute('y')) : y0, fut: g.classList.contains('fut'), t: $('title', g).textContent }; });
      $$('.b-pos,.b-neg', svg).forEach(b => b.remove());
      const now = pts.filter(p => !p.fut), last = now[now.length - 1], fut = [last, ...pts.filter(p => p.fut)];
      const P = a => a.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(''), A = a => P(a) + `L${a[a.length - 1].x} ${y0}L${a[0].x} ${y0}Z`;
      const v = last.t.match(/compte (.*)$/)[1], end = pts[pts.length - 1];
      gs[0].insertAdjacentHTML('beforebegin', `<path class="ln-a" d="${A(now)}"/><path class="ln-a fut" d="${A(fut)}"/><path class="ln fut" d="${P(fut)}"/><path class="ln" d="${P(now)}"/>`);
      svg.insertAdjacentHTML('beforeend', `<circle class="ln-d" cx="${last.x}" cy="${last.y}" r="6"/><text class="ln-v" x="${last.x}" y="${last.y - 14}" text-anchor="middle">${eur0(num(v))}</text>`);
      const head = $('.chart-head'), h3 = $('#chart-title'), top = el('<div class="chart-top"></div>');
      head.before(top); top.append(h3); top.insertAdjacentHTML('beforeend', seg('g-type', [ico('bars'), ico('line')], 1));
      $('#chart-legend').innerHTML = '<span><i class="sw s-reste"></i>Sur ton compte</span><span><i class="dash prevu"></i>Prévu</span>';
      $('#y-period').textContent = $('#y-period').textContent.replace('en pâle', 'en pointillés');
      return pts.map(p => p.t);
    },
    // Mois, cascade : ce mois-ci face au même mois un an avant (montants lus dans l'appli pour les deux mois).
    anDernier() {
      const c = $('#legend'), keep = [['Revenus nets', 's-net', 'net'], ['Dépenses', 's-dep', 'dep'], ['Épargne', 's-ep', 'ep'], ['Reste', 's-reste', 'reste']];
      const A = D.cascade, B = D.cascadeAvant, max = Math.max(...keep.flatMap(k => [A[k[0]] || 0, B[k[0]] || 0]));
      c.classList.add('an');
      c.innerHTML = keep.map(([l, sw]) => { const a = A[l] || 0, b = B[l] || 0, d = Math.round(a) - Math.round(b); return `<div class="${l === 'Reste' ? 'tot' : ''}"><dt><i class="sw ${sw}"></i><span class="cl">${l}<small>${d === 0 ? 'pareil' : eur0(Math.abs(d)) + (d > 0 ? ' de plus' : ' de moins')}</small></span></dt><dd>${eur(a)}<small>${eur(b)}</small></dd><span class="cb"><i class="${sw}" style="left:0;width:${a / max * 100}%"></i></span><span class="cb b2">${b ? `<i class="${sw}" style="left:0;width:${b / max * 100}%"></i>` : ''}</span></div>`; }).join('');
      c.insertAdjacentHTML('beforebegin', seg('g-vue', ['Ce mois-ci', 'Face à 2025'], 1) + '<div class="an-leg"><span><i class="sw"></i>octobre 2026, en cours</span><span><i class="sw pale"></i>octobre 2025</span></div>');
    },
    // Calendrier du mois : vue « Dépenses », jours colorés selon ce qui sort (fixes compris).
    calendrier() {
      const box = $('.pop-mcal'), grid = $('.mcal', box), by = {};
      for (const d of D.jours) by[d.day] = (by[d.day] || 0) + d.amount;
      const v = Object.values(by).sort((a, b) => a - b), q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))], cuts = [q(.25), q(.5), q(.75)];
      grid.classList.add('heat');
      for (const b of $$('.cal-d', grid)) { const x = by[+b.dataset.d]; $('.dots', b).outerHTML = `<small>${x ? Math.round(x) : ''}</small>`; if (x) b.classList.add('t' + (1 + cuts.filter(c => x >= c).length)); }
      $('.cal-head', box).insertAdjacentHTML('afterend', seg('g-vue', ['Opérations', 'Dépenses'], 1));
      const tot = D.jours.reduce((a, d) => a + d.amount, 0);
      $('.cal-legend', box).outerHTML = `<div class="heat-leg"><span><b>${eur(tot)}</b> en octobre</span><span class="sc">moins <i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="t4"></i> plus</span></div>`;
      return tot;
    },
  };
};
