// Dessine les nouveautés du patch 15 par-dessus la vraie appli (dans la page). Tout est fictif.
window.P15 = () => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ico = (id, c = '') => `<svg class="i ${c}"><use href="#i-${id}"/></svg>`;
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  if (!$('#i-aide')) $('svg symbol').parentNode.insertAdjacentHTML('beforeend', '<symbol id="i-aide" viewBox="0 0 24 24"><path d="M4 6.8A2.8 2.8 0 0 1 6.8 4h10.4A2.8 2.8 0 0 1 20 6.8v6.9a2.8 2.8 0 0 1-2.8 2.8H11l-4.2 3.6v-3.6A2.8 2.8 0 0 1 4 13.7z"/><path d="M12 7.4v3.4M12 13.3v.1"/></symbol>');
  const sous = titre => { $('.pill.solo h1').textContent = titre; return $$('.set-sub').find(x => !x.hidden); };
  const panel = html => { $('#panel-title').textContent = 'Supprimer mon compte'; $('#panel-body').innerHTML = html; };
  const row = (t, m) => `<button class="row"><span class="row-main"><span class="row-label">${t}</span>${m ? `<span class="row-meta">${m}</span>` : ''}</span>${ico('right', 'chev')}</button>`;
  return {
    reglages() {
      const a = $('.set-list [data-sub="idees"]'), b = a.cloneNode(true);
      b.dataset.sub = 'aide'; $('use', b).setAttribute('href', '#i-aide'); $('.sl b', b).textContent = 'Un problème\u00a0?'; $('.sl small', b).textContent = 'Écris-nous, on te répond'; a.after(b);
    },
    aide() {
      sous('Un problème\u00a0?').innerHTML = `<article class="card stack"><h3>Que se passe-t-il ?</h3>
        <div class="field"><textarea class="input" id="id-texte" aria-label="Ton problème">Je touche Enregistrer et l'opération n'apparaît pas dans Mois.</textarea><span class="hint id-nb">61 / 500</span></div>
        <label class="check"><span>Me répondre par email<small>test@example.invalid</small></span><input type="checkbox" checked></label>
        <button type="button" class="btn primary block">Envoyer</button>
        <p class="hint">On reçoit aussi ta version et ton type d'appareil. Jamais tes montants.</p></article>
        <article class="card stack"><h3>Tes messages</h3><div><div class="req-row"><span class="who"><span>Le graphique de l'année reste vide.</span><small>Réglé le 14 octobre</small></span><span class="acts"><button type="button" class="btn ghost sm danger">Supprimer</button></span></div></div></article>`;
    },
    compte() {
      const f = $('#sub-compte .set-foot'); f.classList.add('two-b');
      f.append(el(`<button class="btn ghost block danger">Supprimer mon compte</button>`));
    },
    supprimer(o) {
      panel(`<p>Seront effacés pour toujours : <b>${o.invite ? 'ton compte, 12\u00a0opérations et tes réglages' : 'ton compte, 74\u00a0opérations, 7\u00a0fixes, 11\u00a0mouvements d\'épargne et tes réglages'}</b>.</p>
        <p class="hint">${o.invite ? 'Le foyer de <b>Camille</b> reste intact : tu n\'y auras plus accès.' : '<b>Alex</b> n\'aura plus accès à ton foyer.'}</p>
        <p class="hint">Tes copies sur Google Drive restent chez toi.</p>
        <div><button type="button" class="btn ghost block">Enregistrer une copie avant</button></div>
        <div class="field"><span class="field-label">Tape SUPPRIMER pour confirmer</span><input class="input" value="SUPPRIMER"></div>
        ${o.invite ? '<div class="field"><span class="field-label">Ton mot de passe</span><input class="input" type="password" value="motdepasse"></div>' : ''}
        <div><button type="button" class="btn danger armed block">Supprimer mon compte</button></div>
        ${o.invite ? '' : '<p class="hint">Google te demandera de confirmer que c\'est toi.</p>'}`);
    },
    login(fin) {
      const c = $('#login-form');
      if (fin) $('.auth-brand', c).after(el('<p class="notice ok">Ton compte et tes données sont supprimés.</p>'));
      $('.auth-links', c).after(el('<p class="hint lg-ok">En continuant, tu acceptes les <a href="#">conditions</a> et la <a href="#">confidentialité</a>.</p>'), el('<div class="lg-ok"><button type="button" class="link">Un problème pour te connecter\u00a0?</button></div>'));
    },
    apropos() {
      $('#sub-apropos .card').after(el(`<article class="card stack"><h3>Textes</h3><div class="fy-list">${row('Confidentialité', 'Tes données, en clair')}${row('Conditions d\'utilisation')}${row('Mentions légales')}${row('Outils libres', 'Licences')}</div></article>`));
    },
    confidentialite() {
      const li = t => `<li>${ico('check')}<span>${t}</span></li>`, f = (t, x) => `<div><button type="button" class="color-head" aria-expanded="${!!x}"><span>${t}</span>${ico('down', 'chev')}</button>${x ? `<div class="lg-txt">${x}</div>` : ''}</div>`;
      sous('Confidentialité').innerHTML = `<article class="card stack"><h3>En bref</h3><ul class="lg-bref">${li('Tes données servent seulement à faire marcher l\'appli.')}${li('Pas de pub, rien n\'est vendu.')}${li('Elles sont gardées chez Google (Firebase).')}${li('Tu peux les récupérer ou tout supprimer, quand tu veux.')}</ul></article>
        <article class="card"><div class="lg-fold">${f('Ce qui est gardé')}${f('Combien de temps', '<p>Tes opérations et tes réglages : tant que tu ne les effaces pas.</p><p>Ton email : tant que ton compte existe.</p><p>Compte supprimé : tout disparaît tout de suite. Google vide ses copies de secours sous 180\u00a0jours.</p>')}${f('Qui peut les voir')}${f('Où elles sont')}${f('Tes droits')}${f('Nous écrire')}</div></article>
        <p class="hint">Mis à jour le 23 décembre 2026</p>`;
    },
    urssaf() { $('#uc-info').after(el('<p class="hint">Estimation, pas un calcul officiel de l\'URSSAF.</p>')); },
    admin() {
      const r = (t, m, mail) => `<div class="req-row"><span class="who"><span>«\u00a0${t}\u00a0»</span><small>${m}</small></span><span class="acts">${mail ? '<button type="button" class="btn primary sm">Répondre</button>' : ''}<button type="button" class="btn ghost sm">Réglé</button></span></div>`;
      sous('Administration').innerHTML = `<article class="card stack"><h3>Problèmes reçus</h3><div>${r('Je touche Enregistrer et l\'opération n\'apparaît pas dans Mois.', '0.2.3 bêta · Android · aujourd\'hui', 1)}${r('Le texte est trop petit sur ma tablette.', '0.2.3 bêta · Android · hier · sans réponse demandée')}</div></article>
        <article class="card stack"><h3>Idées reçues</h3><div>${`<div class="req-row"><span class="who"><span>«\u00a0Un rappel la veille d'une grosse dépense\u00a0»</span></span><span class="acts"><button type="button" class="btn primary sm">Mettre au vote</button></span></div>`}</div></article>`;
    },
    // Didacticiel : le vrai calque de l'appli, avec l'élément et le texte de la nouvelle étape (repris du patch 13).
    tuto({ sel, t, i, n }) {
      const p = 8, r = $$(sel).find(e => e.getClientRects().length).getBoundingClientRect(), x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), w = Math.min(innerWidth - 4, r.right + p) - x, h = Math.min(innerHeight - 4, r.bottom + p) - y;
      Object.assign($('#tuto .tuto-hole').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      $('#tuto-t').textContent = t; $('#tuto-n').textContent = i + ' sur ' + n; $('#tuto [data-tuto="prev"]').hidden = false; $('#tuto [data-tuto="next"]').textContent = i === n ? 'Terminer' : 'Suivant';
      const b = $('#tuto .tuto-bub'), bw = Math.min(340, innerWidth - 24); b.style.width = bw + 'px'; const bh = b.offsetHeight;
      b.style.left = Math.max(12, Math.min(innerWidth - bw - 12, x + w / 2 - bw / 2)) + 'px';
      b.style.top = (y + h + 12 + bh <= innerHeight - 12 ? y + h + 12 : y - 12 - bh) + 'px';
    },
  };
};
