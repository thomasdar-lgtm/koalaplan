/* Couleurs des meubles : tissu, bois et façades, enregistrées dans items[].col = { t, b, f }. Sans choix, rien n'est enregistré. */
const Couleurs = (() => {
  const PAL = {
    t: { bleu: ['Bleu gris', '#8391a3'], creme: ['Crème', '#ece3d2'], beige: ['Beige', '#cdb998'], gris: ['Gris', '#a7abb2'], anthracite: ['Anthracite', '#4a4f58'], nuit: ['Bleu nuit', '#34496b'], sauge: ['Sauge', '#9db08f'], sapin: ['Vert sapin', '#3f6250'], moutarde: ['Moutarde', '#d3a33f'], terre: ['Terracotta', '#c1714f'], bordeaux: ['Bordeaux', '#7f3643'], rose: ['Rose', '#dba9a3'] },
    b: { clair: ['Chêne clair', '#c9a883'], chene: ['Chêne', '#bd9159'], noyer: ['Noyer', '#855a39'], wenge: ['Wengé', '#4e392c'], blanc: ['Blanc', '#f4f2ed'], gris: ['Gris', '#aba8a2'], noir: ['Noir', '#303236'] },
    f: { blanc: ['Blanc', '#f1efe9'], beige: ['Beige', '#d8c9b0'], gris: ['Gris', '#a9adb2'], anthracite: ['Anthracite', '#474c54'], sauge: ['Sauge', '#a3b395'], nuit: ['Bleu nuit', '#2f4362'], bois: ['Bois', '#c99f6b'], noir: ['Noir', '#2b2d31'] }
  };
  const DEF = { t: 'bleu', b: 'clair', f: 'blanc' }, NAME = { t: 'Couleur du tissu', b: 'Bois', f: 'Façades' }, TAPIS = ['tapis', 'tapisrond'];
  const set = s => new Set(s.split(' ')), has = {
    t: set('canape2 canape canapeangle meridienne fauteuil pouf table tableronde tableovale tablecarree chaise tabouret lit140 lit2 lit180 lit1 litsuperpose litbebe coiffeuse bancbout ilot secheserviettes bureau bureauangle fauteuilbureau voiture tablejardin salonjardin transat tapis tapisrond'),
    b: set('tablebasse tablebasseronde boutcanape tv bibliotheque buffet table tableronde tableovale tablecarree tableseule chaise banc vaisselier lit140 lit2 lit180 lit1 litsuperpose chevet armoire dressing commode coiffeuse etagere vasque vasque2 colonne panier bureau bureauangle establi escalier escalierquart escalierdemi colimacon tablejardin salonjardin transat terrasse cloture pergola abri'),
    f: set('plan planangle ilot evier evier2 plaque four caisson dressing')
  };
  const slots = type => ['t', 'b', 'f'].filter(k => has[k].has(type));
  function clean(c, type) { if (!c || typeof c !== 'object') return undefined; const o = {}; for (const k of slots(type)) if (typeof c[k] === 'string' && Object.hasOwn(PAL[k], c[k]) && (c[k] !== DEF[k] || TAPIS.includes(type))) o[k] = c[k]; return Object.keys(o).length ? o : undefined; }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); }, dark = (h, k) => mix(h, '#000000', k);
  const tone = (k, c) => { const h = PAL[k][c][1]; return [h, dark(h, .18)]; };
  // variables CSS du dessin vu de dessus : mêmes teintes, un peu éclaircies pour garder les traits lisibles
  function vars(i) {
    const c = i.col; if (!c) return ''; const v = []; const put = (k, a, b, s) => { const [x, y] = tone(k, c[k]), f = mix(x, '#ffffff', .28); v.push(`--${a}:${f}`, `--${b}:${mix(y, '#ffffff', .16)}`, `--${s}:${dark(x, .5)}`); };
    if (c.t) put('t', TAPIS.includes(i.type) ? 'rs' : 'fb', TAPIS.includes(i.type) ? 'rs2' : 'fb2', TAPIS.includes(i.type) ? 'rss' : 'fs'); if (c.b) put('b', 'wd', 'wd2', 'ws'); return v.length ? ` style="${v.join(';')}"` : '';
  }
  // teinte à donner à chaque matière du modèle 3D
  function mats(i) { const c = i.col, o = {}; if (!c) return null; if (c.t) { const [a] = tone('t', c.t); if (TAPIS.includes(i.type)) o.rose = a; else { o.tissu = a; o.tissu2 = dark(a, .07); if (i.type === 'voiture') { delete o.tissu; delete o.tissu2; o.carros = a; } } } if (c.b) { const [a, b] = tone('b', c.b); o.bois = a; o.bois2 = b; } if (c.f) o.meuble = tone('f', c.f)[0]; return o; }
  // réglage pour un ou plusieurs meubles
  function html(items) {
    return ['t', 'b', 'f'].map(k => { const L = items.filter(i => has[k].has(i.type)); if (!L.length) return ''; const rug = L.every(i => TAPIS.includes(i.type)), cur = new Set(L.map(i => (i.col && i.col[k]) || (TAPIS.includes(i.type) ? '' : DEF[k]))), one = cur.size === 1 ? [...cur][0] : '';
      return `<p class="l">${rug ? 'Couleur' : k === 't' && L.every(i => i.type === 'voiture') ? 'Carrosserie' : NAME[k]}</p><div class="tints wc">${Object.entries(PAL[k]).map(([n, [t, c]]) => `<button data-ic="${k}:${n}" style="background:${c}" title="${t}" aria-label="${t}" aria-pressed="${n === one}"></button>`).join('')}</div>`; }).join('');
  }
  function apply(items, v) { const [k, n] = v.split(':'); for (const i of items) if (has[k].has(i.type)) { const c = clean({ ...i.col, [k]: n }, i.type); if (c) i.col = c; else delete i.col; } }
  return { PAL, slots, clean, vars, mats, html, apply };
})();
