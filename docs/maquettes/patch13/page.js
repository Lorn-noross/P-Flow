// Dessine le foyer du patch 13 par-dessus la vraie appli (dans la page). D = données calculées par images.mjs.
window.P13 = D => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }), E0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur = n => E.format(n).replace('-', '−'), eur0 = n => E0.format(n).replace('-', '−');
  const ico = (id, c = '') => `<svg class="i ${c}"><use href="#i-${id}"/></svg>`;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  if (!$('#i-foyer')) $('svg symbol').parentNode.insertAdjacentHTML('beforeend', '<symbol id="i-foyer" viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 2.9-5 6-5s5.4 1.7 6 5"/><path d="M15.6 5.6a3.2 3.2 0 0 1 0 5.8M17.4 14.9c1.9.7 3.2 2.2 3.6 4.6"/></symbol>');
  const info = l => `<button type="button" class="cinfo" aria-expanded="false" aria-label="Explication : ${l}">${ico('i')}</button>`;
  const P = id => D.personnes.find(p => p.id === id);
  const av = (id, c = '') => { const p = P(id); return p ? `<span class="av av-${p.teinte} ${c}">${p.nom[0]}</span>` : `<span class="av ${c}">${ico('foyer')}</span>`; };
  const seg = (cls, items, on) => `<div class="seg ${cls}" role="group">${items.map((x, i) => `<button type="button" aria-pressed="${i === on}">${x}</button>`).join('')}</div>`;
  const quiSeg = (on, cls = '') => seg('qui ' + cls, [(cls ? '' : av('', 's')) + (cls ? 'Foyer' : 'Commun'), ...D.personnes.map(p => (cls ? '' : av(p.id, 's')) + p.nom)], on);
  const pc = x => Math.round(x * 100) + '\u00a0%';
  // Carte « Part de chacun » : la même dans Mois et dans Année.
  const carte = (id, parts, open) => {
    const it = parts.map(p => {
      const q = P(p.id), on = open === p.id, w = v => Math.max(0, v) / p.nets * 100;
      const line = (op, sw, l, v, cls = '') => `<div class="${cls}"><dt><span class="op">${op}</span><i class="sw ${sw}"></i><span class="cl">${l}</span></dt><dd>${eur(v)}</dd></div>`;
      const com = 'Sa part du commun' + (p.part ? `<small>${pc(p.part)}</small>` : '');
      const det = on ? `<dl class="cascade">${line('\u00a0', 's-net', 'Revenus nets', p.nets)}${line('−', 'b-com', com, p.commun)}${line('−', 's-dep', 'Dépenses perso', p.perso)}${line('−', 's-ep', 'Épargne', p.ep)}${line('=', 's-reste', 'Reste', p.reste, 'tot')}</dl>` : '';
      return `<div class="pc-item"><button class="row" aria-expanded="${on}">${av(p.id)}<span class="row-main"><span class="row-label">${q.nom}</span><span class="row-meta">${eur0(p.nets)} de revenus</span></span><span class="row-amt">${eur(p.reste)}<small>reste</small></span>${ico('down', 'chev')}</button>
        <div class="bar"><i class="b-com" style="width:calc(${w(p.commun)}% - 1.5px)"></i><i class="b-per" style="width:calc(${w(p.perso)}% - 1.5px)"></i><i class="b-ep" style="width:calc(${w(p.ep)}% - 1.5px)"></i><i class="b-res" style="width:calc(${w(p.reste)}% - 1.5px)"></i></div>${det}</div>`;
    }).join('');
    return el(`<article class="card pc-card" id="${id}"><div class="ep-head"><span class="eh-l"><h3>Part de chacun</h3>${info('Part de chacun')}</span></div><div>${it}</div>
      <div class="mini-legend pc-leg"><span><i class="sw b-com"></i>Commun</span><span><i class="sw b-per"></i>Perso</span><span><i class="sw b-ep"></i>Épargne</span><span><i class="sw b-res"></i>Reste</span></div></article>`);
  };
  const panel = (title, html) => { $('#panel-title').textContent = title; $('#panel-body').innerHTML = html; };
  const persRow = p => `<button class="row">${av(p.id)}<span class="row-main"><span class="row-label">${p.nom}</span><span class="row-meta">${p.pro ? 'Auto-entrepreneur · URSSAF ' + String(D.taux).replace('.', ',') + '\u00a0%' : 'Particulier'}</span></span>${ico('right', 'chev')}</button>`;
  const badge = (row, id) => { if (id) $('.row-ico', row).insertAdjacentHTML('beforeend', av(id, 'b')); };
  return {
    reglages() {
      const a = $('.set-list [data-sub="compte"]'), b = a.cloneNode(true);
      b.dataset.sub = 'foyer'; $('use', b).setAttribute('href', '#i-foyer'); $('.sl b', b).textContent = 'Foyer'; $('.sl small', b).textContent = D.personnes.map(p => p.nom).join(', '); $('.sl small', b).removeAttribute('id');
      a.after(b);
      $('#sh-pro').textContent = 'Camille · taux ' + String(D.taux).replace('.', ',') + '\u00a0%';
    },
    sousPage(mode) { // Réglages → Foyer (posé à la place d'une sous-page ouverte)
      const s = $$('.set-sub').find(x => !x.hidden); $('.pill.solo h1').textContent = 'Foyer';
      if (mode === 'vide') {
        s.innerHTML = `<article class="card fy-vide">${av('')}<b>Vous êtes plusieurs ?</b><p class="hint">Note qui gagne et qui dépense, et vois la part de chacun.</p><button class="btn primary block">${ico('plus')}Ajouter une personne</button></article>`;
        return;
      }
      const L = D.parts[mode];
      s.innerHTML = `<article class="card stack"><h3>Personnes</h3><div class="fy-list">${D.personnes.map(persRow).join('')}</div>
          <button class="btn ghost block">${ico('plus')}Ajouter une personne</button><p class="hint">Déjà noté : les revenus vont à Camille, les dépenses en commun.</p></article>
        <article class="card stack"><h3>Dépenses communes</h3>${seg('', ['Parts égales', 'Selon les revenus'], mode === 'egal' ? 0 : 1)}
          <p class="hint">${mode === 'egal' ? 'Chacun paie la même part.' : 'Qui gagne plus paie plus, d\'après les revenus nets du mois.'}</p>
          <div class="fy-part"><span class="hint">En octobre</span>${L.map(p => `<div class="r"><span class="l">${av(p.id, 's')}${P(p.id).nom}</span><span class="p">${pc(p.part)}</span><span class="a">${eur(p.commun)}</span></div>`).join('')}</div></article>`;
    },
    personne() {
      const dark = document.documentElement.dataset.scheme === 'dark';
      const A = [['#2A5BD7', '#7DA3FF'], ['#6B4BE0', '#A992FF'], ['#BD3477', '#F48CC0'], ['#C4362E', '#FF7A70'], ['#B24C17', '#FF9A5C'], ['#965E00', '#F2B84B'], ['#117A52', '#4DC48B'], ['#097681', '#45C8D6'], ['#3A4656', '#B9C4D2']];
      panel('Camille', `<div class="field"><span class="field-label">Prénom ou surnom</span><input class="input" value="Camille"></div>
        <div class="field"><span class="field-label">Couleur</span><div class="palette accents">${A.map((c, i) => `<button type="button" class="dot${i === 7 ? ' taken' : ''}" style="background:${c[dark ? 1 : 0]}" aria-pressed="${i === 2}">${ico('check')}</button>`).join('')}</div></div>
        <div class="field"><span class="field-label">Profil</span>${seg('', ['Particulier', 'Auto-entrepreneur'], 1)}</div>
        <div class="field"><span class="field-label">Taux URSSAF</span><div class="rate-row"><b>2026</b><input class="input" value="21,2"><span class="unit">%</span></div></div>
        <div><button type="button" class="btn primary block">Enregistrer</button></div><div><button type="button" class="btn ghost danger block">Retirer du foyer</button></div>`);
    },
    qui(on) { $('#f-label').closest('.field').after(el(`<div class="field"><span class="field-label">Qui ?</span>${quiSeg(on)}</div>`)); },
    carteMois(open) { $('.casc-card').after(carte('pc-card', D.parts.egal, open)); },
    carteAnnee() { const c = $('#y-table').closest('.card'); c.closest('.two').before(carte('pc-annee', D.annee, null)); },
    haut(on) { $('#hero-sub').hidden = true; $('#fin-card').hidden = true; $('.hero').prepend(el(`<div style="display:grid">${quiSeg(on, 'top')}</div>`)); },
    // Didacticiel : le vrai calque de l'appli, avec l'élément et le texte de la nouvelle étape.
    tuto({ sel, t, i, n }) {
      const p = 8, r = $$(sel).find(e => e.getClientRects().length).getBoundingClientRect(), x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), w = Math.min(innerWidth - 4, r.right + p) - x, h = Math.min(innerHeight - 4, r.bottom + p) - y;
      Object.assign($('#tuto .tuto-hole').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      $('#tuto-t').textContent = t; $('#tuto-n').textContent = i + ' sur ' + n; $('#tuto [data-tuto="prev"]').hidden = false; $('#tuto [data-tuto="next"]').textContent = i === n ? 'Terminer' : 'Suivant';
      const b = $('#tuto .tuto-bub'), bw = Math.min(340, innerWidth - 24); b.style.width = bw + 'px'; const bh = b.offsetHeight;
      b.style.left = Math.max(12, Math.min(innerWidth - bw - 12, x + w / 2 - bw / 2)) + 'px';
      b.style.top = (y + h + 12 + bh <= innerHeight - 12 ? y + h + 12 : y - 12 - bh) + 'px';
    },
    pastilles() {
      const left = D.lignes.slice(), out = [];
      for (const r of $$('#lists .row, #fix-list .row')) {
        const l = $('.row-label', r), a = $('.row-amt', r); if (!l || !a || !$('.row-ico', r)) continue;
        const v = Math.abs(parseFloat(a.firstChild.textContent.replace(/[^\d,]/g, '').replace(',', '.'))), i = left.findIndex(x => x.label === l.textContent.trim() && Math.abs(x.amount - v) < .005);
        if (i < 0) { out.push(l.textContent + ' ' + v + ' ?'); continue; }
        badge(r, left[i].qui); left.splice(i, 1);
      }
      return out;
    },
  };
};
