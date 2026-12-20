// Meubles : dessin vu de dessus, centré sur (0,0). Le dos (côté mur) est en haut (y négatif).
(function () {
  const R = (x, y, w, h, r = 0, c = '') => `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" ${c}/>`;
  const L = (a, b, c, d) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`;
  const C = (x, y, r, c = '') => `<circle cx="${x}" cy="${y}" r="${Math.max(0, r)}" ${c}/>`;
  const E = (x, y, a, b, c = '') => `<ellipse cx="${x}" cy="${y}" rx="${Math.max(0, a)}" ry="${Math.max(0, b)}" ${c}/>`;
  const NF = 'fill="none"';
  const box = (w, h, r = 2) => R(-w / 2, -h / 2, w, h, r);

  function bed(w, h, n) {
    const pw = (w - 10 * (n + 1)) / n; let s = box(w, h, 4);
    for (let i = 0; i < n; i++) s += R(-w / 2 + 10 + i * (pw + 10), -h / 2 + 10, pw, h * 0.17, 5);
    return s + L(-w / 2, -h / 2 + h * 0.3, w / 2, -h / 2 + h * 0.3) + `<path d="M${w / 2} ${-h / 2 + h * 0.3}L${w / 2 - w * 0.28} ${-h / 2 + h * 0.46}L${-w / 2} ${-h / 2 + h * 0.3}" ${NF}/>`;
  }
  function seat(w, h, n) {
    const a = Math.min(18, w * 0.16), b = Math.min(22, h * 0.26), cw = (w - 2 * a) / n; let s = box(w, h, 8);
    for (let i = 0; i < n; i++) s += R(-w / 2 + a + i * cw, -h / 2 + b, cw, h - b, 4);
    return s;
  }
  const F = {
    lit2: ['Lit double', 160, 200, (w, h) => bed(w, h, 2), 'Chambre'],
    lit1: ['Lit simple', 90, 200, (w, h) => bed(w, h, 1), 'Chambre'],
    armoire: ['Armoire', 120, 60, (w, h) => box(w, h) + L(0, -h / 2, 0, h / 2) + L(-w / 2, h / 2 - 5, w / 2, h / 2 - 5), 'Chambre'],
    bureau: ['Bureau', 140, 70, (w, h) => box(w, h) + R(-22, h / 2 - 12, 44, 30, 8), 'Chambre'],
    canape: ['Canapé', 220, 90, (w, h) => seat(w, h, Math.max(2, Math.round(w / 80))), 'Salon'],
    fauteuil: ['Fauteuil', 85, 85, (w, h) => seat(w, h, 1), 'Salon'],
    tv: ['Meuble télé', 160, 40, (w, h) => box(w, h) + R(-w * 0.36, -h * 0.12, w * 0.72, 6, 1, 'fill="currentColor"'), 'Salon'],
    tablebasse: ['Table basse', 100, 60, (w, h) => box(w, h, 6) + R(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 4, NF), 'Salon'],
    table: ['Table', 180, 90, (w, h) => {
      const n = Math.max(1, Math.round(w / 65)); let s = '';
      for (let i = 0; i < n; i++) { const x = -w / 2 + w * (i + 0.5) / n - 20; s += R(x, -h / 2 - 25, 40, 34, 7) + R(x, h / 2 - 9, 40, 34, 7); }
      return s + box(w, h, 3);
    }, 'Salon'],
    tableronde: ['Table ronde', 110, 110, (w, h) => {
      let s = ''; for (let i = 0; i < 4; i++) s += `<g transform="rotate(${45 + i * 90})">${R(-20, -Math.min(w, h) / 2 - 22, 40, 34, 7)}</g>`;
      return s + E(0, 0, w / 2, h / 2);
    }, 'Salon'],
    chaise: ['Chaise', 45, 45, (w, h) => box(w, h, 6) + R(-w / 2, -h / 2, w, 7, 3), 'Salon'],
    plan: ['Plan de travail', 120, 60, (w, h) => box(w, h, 0) + L(-w / 2, h / 2 - 4, w / 2, h / 2 - 4), 'Cuisine'],
    evier: ['Évier', 100, 60, (w, h) => box(w, h, 0) + R(-w / 2 + 8, -h / 2 + 14, w * 0.44, h - 22, 6) + C(-w / 2 + 8 + w * 0.22, 3, 3) + [0, 1, 2, 3].map(i => L(w * (0.08 + i * 0.1), -h / 2 + 16, w * (0.08 + i * 0.1), h / 2 - 10)).join(''), 'Cuisine'],
    plaque: ['Plaque de cuisson', 60, 60, (w, h) => box(w, h, 0) + [[-1, -1, .15], [1, -1, .11], [-1, 1, .11], [1, 1, .15]].map(([x, y, r]) => C(x * w * .22, y * h * .22, Math.min(w, h) * r)).join(''), 'Cuisine'],
    frigo: ['Frigo', 60, 65, (w, h) => box(w, h, 2) + L(-w / 2, h / 2 - 7, w / 2, h / 2 - 7) + L(-w / 2, -h / 2, w / 2, h / 2 - 7) + L(w / 2, -h / 2, -w / 2, h / 2 - 7), 'Cuisine'],
    wc: ['WC', 38, 68, (w, h) => R(-w / 2, -h / 2, w, h * 0.28, 3) + E(0, h * 0.14, w * 0.46, h * 0.36) + E(0, h * 0.15, w * 0.3, h * 0.25), 'Salle de bain'],
    lavabo: ['Lavabo', 60, 48, (w, h) => box(w, h, 5) + E(0, h * 0.08, w * 0.36, h * 0.3) + C(0, -h * 0.34, 2.5), 'Salle de bain'],
    douche: ['Douche', 90, 90, (w, h) => box(w, h, 2) + L(-w / 2, -h / 2, w / 2, h / 2) + L(w / 2, -h / 2, -w / 2, h / 2) + C(0, 0, 5), 'Salle de bain'],
    baignoire: ['Baignoire', 170, 75, (w, h) => box(w, h, 3) + R(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, Math.min(w, h) * 0.32) + C(-w / 2 + 24, 0, 3), 'Salle de bain'],
    lavelinge: ['Lave-linge', 60, 60, (w, h) => box(w, h, 3) + C(0, 4, Math.min(w, h) * 0.34) + L(-w / 2, -h / 2 + 8, w / 2, -h / 2 + 8), 'Salle de bain'],
    escalier: ['Escalier', 90, 280, (w, h) => {
      const n = Math.max(2, Math.round(h / 25)); let s = box(w, h, 0);
      for (let i = 1; i < n; i++) s += L(-w / 2, -h / 2 + h * i / n, w / 2, -h / 2 + h * i / n);
      return s + `<path d="M0 ${h / 2 - 12}V${-h / 2 + 14}M-9 ${-h / 2 + 27}L0 ${-h / 2 + 14}L9 ${-h / 2 + 27}" ${NF}/>`;
    }, 'Divers'],
    voiture: ['Voiture', 180, 430, (w, h) => box(w, h, w * 0.24) + `<path d="M${-w * .38} ${-h * .18}Q0 ${-h * .27} ${w * .38} ${-h * .18}L${w * .32} ${-h * .07}H${-w * .32}Z"/><path d="M${-w * .34} ${h * .33}Q0 ${h * .4} ${w * .34} ${h * .33}L${w * .3} ${h * .25}H${-w * .3}Z"/>` + R(-w * .32, -h * .07, w * .64, h * .32, 4), 'Divers'],
    arbre: ['Arbre', 300, 300, (w, h) => {
      let d = ''; const n = 14;
      for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; d += (i ? `A${w * .13} ${h * .13} 0 0 1 ` : 'M') + (Math.cos(a) * w * .44).toFixed(1) + ' ' + (Math.sin(a) * h * .44).toFixed(1); }
      return `<path d="${d}Z"/>` + C(0, 0, Math.min(w, h) * 0.05, 'fill="currentColor"');
    }, 'Divers'],
    bloc: ['Bloc libre', 100, 50, (w, h) => box(w, h, 0), 'Divers']
  };
  window.Furniture = {
    all: Object.fromEntries(Object.entries(F).map(([k, v]) => [k, { name: v[0], w: v[1], h: v[2], draw: v[3], cat: v[4] }])),
    cats: ['Salon', 'Chambre', 'Cuisine', 'Salle de bain', 'Divers']
  };
})();
