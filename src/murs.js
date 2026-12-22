/* Murs vus en 3D : matière et couleur de chaque pièce (names[].mur) et de la façade (doc.facade). Peinture blanche par défaut : rien n'est enregistré. */
const Murs = (() => {
  const COL = { blanc: ['Blanc', '#f7f5f0'], lin: ['Lin', '#e6dac5'], sable: ['Sable', '#d6bd97'], jaune: ['Jaune', '#e8ca74'], terre: ['Terracotta', '#c4785a'], rose: ['Rose', '#dfb3aa'], sauge: ['Sauge', '#a9b89a'], vert: ['Vert', '#567060'], ciel: ['Bleu ciel', '#b3cddd'], bleu: ['Bleu', '#4c7196'], nuit: ['Bleu nuit', '#2b3d5a'], gris: ['Gris', '#b8bcc2'], anthracite: ['Anthracite', '#4c5159'] };
  const MAT = { peint: 'Peinture', metro: 'Faïence', lambris: 'Bois', brique: 'Brique', pierre: 'Pierre', beton: 'Béton' }, FAC = { peint: 'Enduit', lambris: 'Bardage bois', brique: 'Brique', pierre: 'Pierre', beton: 'Béton' };
  const tinted = m => m === 'peint' || m === 'metro';
  function clean(o) { // rend undefined pour le mur blanc habituel
    if (!o || typeof o !== 'object') return undefined; const m = Object.hasOwn(MAT, o.m) ? o.m : 'peint', c = Object.hasOwn(COL, o.c) ? o.c : 'blanc'; return m === 'peint' && c === 'blanc' ? undefined : tinted(m) ? { m, c } : { m };
  }
  const get = o => ({ m: 'peint', c: 'blanc', ...clean(o) });
  function html(o, fac) {
    const v = get(o); return `<div class="seg wm">${Object.entries(fac ? FAC : MAT).map(([k, t]) => `<button data-wm="${k}" aria-pressed="${k === v.m}">${t}</button>`).join('')}</div>` + (tinted(v.m) ? `<div class="tints wc">${Object.entries(COL).map(([k, [t, c]]) => `<button data-wc="${k}" style="background:${c}" title="${t}" aria-label="${t}" aria-pressed="${k === v.c}"></button>`).join('')}</div>` : '');
  }
  const change = (o, d) => clean({ ...get(o), ...(d.wm ? { m: d.wm } : {}), ...(d.wc ? { c: d.wc } : {}) });
  return { COL, MAT, FAC, clean, get, html, change };
})();
