// Posé dans la vraie page pour les images : le futur réglage « Style » (Réglages → Apparence), pas encore dans l'appli.
window.maquetteStyle = (style, pal) => {
  const d = document.documentElement, off = document.querySelector('#fonds').closest('.card');
  document.querySelector('#mq-style')?.remove();
  const T = [['', 'Verre'], ['relief', 'Relief'], ['bulle', 'Bulle'], ['calculette', 'Calculette']], c = document.createElement('article');
  c.className = 'card stack'; c.id = 'mq-style';
  const P = [['ciel', 'Bleu ciel', '#A9CBF5', '#3E6299'], ['menthe', 'Menthe', '#A3DBC0', '#2F7055'], ['lavande', 'Lavande', '#C2BAF6', '#5A4FA0'], ['perle', 'Gris perle', '#C3C9D2', '#59616D']], dk = d.dataset.scheme === 'dark';
  c.innerHTML = '<h3>Style</h3><div class="fonds styles" role="group" aria-label="Style">' + T.map(([k, n]) => `<button type="button" class="fond-t" aria-pressed="${k === (style || '')}"><span class="fond-p st-p st-${k || 'verre'}" aria-hidden="true"><b></b><i></i><i></i><i></i></span><span>${n}</span></button>`).join('') + '</div>'
    + (style === 'bulle' ? '<div class="palette accents" role="group" aria-label="Couleur du fond">' + P.map(p => `<button type="button" class="dot" title="${p[1]}" aria-label="${p[1]}" aria-pressed="${p[0] === pal}" style="background:${dk ? p[3] : p[2]};color:${dk ? '#fff' : '#13263F'}"><svg class="i"><use href="#i-check"/></svg></button>`).join('') + '</div>' : '')
    + '<p class="hint">Réglé pour cet appareil seulement.</p>';
  off.before(c); if (style) { off.hidden = true; document.querySelector('#noir-toggle').closest('.check').hidden = true; }
};
