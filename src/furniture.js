// Meubles : dessin vu de dessus, centré sur (0,0). Le dos (côté mur) est en haut (y négatif).
(function () {
  const f1 = v => Math.round(v * 100) / 100, cl = c => (c ? ` class="${c}"` : '');
  const R = (x, y, w, h, r = 0, c = '') => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" rx="${f1(r)}"${cl(c)}/>`;
  const L = (a, b, c, d, k = 'ln') => `<line x1="${f1(a)}" y1="${f1(b)}" x2="${f1(c)}" y2="${f1(d)}"${cl(k)}/>`;
  const C = (x, y, r, c = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(0, r))}"${cl(c)}/>`;
  const E = (x, y, a, b, c = '') => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(Math.max(0, a))}" ry="${f1(Math.max(0, b))}"${cl(c)}/>`;
  const D = (d, c = '') => `<path d="${d.replace(/-?\d+\.\d+(e-?\d+)?/g, v => f1(+v))}"${cl(c)}/>`;
  const G = (x, y, a, s) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})">${s}</g>`;
  const box = (w, h, r = 2, c = '') => R(-w / 2, -h / 2, w, h, r, c);
  const inset = (w, h, m, r, c) => R(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m, r, c);
  const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const min = Math.min, max = Math.max, round = Math.round;
  const pol = (r, a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)];

  /* --- éléments réutilisés --- */
  const chair = (x, y, a) => G(x, y, a, R(-21, -20, 42, 40, 8, 'fb') + D('M-21 -12Q-21 -23 -12 -23H12Q21 -23 21 -12Q0 -18 -21 -12Z', 'fb2'));
  const tap = (x, y, a = 0) => G(x, y, a, R(-5, -3, 10, 5, 2, 'mt2') + R(-1.6, 0, 3.2, 13, 1.6, 'mt'));
  const pillow = (x, y, w, h) => R(x, y, w, h, 6, 'li') + D(`M${x + 6} ${y + h * .35}Q${x + w / 2} ${y + h * .6} ${x + w - 6} ${y + h * .35}`, 'ln');
  const leaf = (n, r, c = 'gr2') => seq(n, i => `<g transform="rotate(${360 / n * i})">${D(`M0 0Q${r * .34} ${-r * .5} 0 ${-r}Q${-r * .34} ${-r * .5} 0 0Z`, c)}${L(0, 0, 0, -r * .8)}</g>`);
  const crown = (w, h, n, bump, c) => {
    const P = seq(n + 1, i => { const a = 360 / n * i, [x, y] = pol(1, a); return (i ? `A${f1(w * bump)} ${f1(h * bump)} 0 0 1 ` : 'M') + f1(x * w * .44) + ' ' + f1(y * h * .44); });
    return D(P + 'Z', c);
  };
  const bed = (w, h, n) => {
    const pw = (w - 10 * (n + 1)) / n, t = -h / 2, y = t + 8 + min(42, h * .2) + 12, F = y + 22;
    return box(w, h, 5, 'li') + R(-w / 2, t, w, 8, 2, 'wd2') + seq(n, i => pillow(-w / 2 + 10 + i * (pw + 10), t + 14, pw, min(42, h * .2))) +
      D(`M${-w / 2} ${y}H${w / 2}V${h / 2 - 5}Q${w / 2} ${h / 2} ${w / 2 - 5} ${h / 2}H${-w / 2 + 5}Q${-w / 2} ${h / 2} ${-w / 2} ${h / 2 - 5}Z`, 'fb') + D(`M${-w / 2} ${y}H${w / 2}V${F}H${-w / 2}Z`, 'fb2') +
      D(`M${-w * .25} ${F + 12}Q${-w * .3} ${h * .2} ${-w * .22} ${h / 2 - 10}M${w * .25} ${F + 12}Q${w * .2} ${h * .2} ${w * .28} ${h / 2 - 10}`, 'ln');
  };
  const sofa = (w, h, n) => {
    const a = min(18, w * .17), b = min(24, h * .28), cw = (w - 2 * a) / n, x = -w / 2, y = -h / 2;
    return box(w, h, 9, 'fb2') + seq(n, i => R(x + a + i * cw + .8, y + b, cw - 1.6, h - b - 3, 6, 'fb')) + seq(n, i => R(x + a + i * cw + 3, y + 7, cw - 6, b - 3, 6, 'fb')) +
      R(x, y + 8, a, h - 8, 7, 'fb2') + R(w / 2 - a, y + 8, a, h - 8, 7, 'fb2');
  };
  const corner = (w, h, d) => { // canapé d'angle, retour à gauche
    const x = -w / 2, y = -h / 2, b = 22, a = 16, n = max(1, round((w - d - a) / 80)), m = max(1, round((h - d - a) / 80)), cw = (w - d - a) / n, ch = (h - d - a) / m;
    return D(`M${x + 9} ${y}H${w / 2 - 9}Q${w / 2} ${y} ${w / 2} ${y + 9}V${y + d - 9}Q${w / 2} ${y + d} ${w / 2 - 9} ${y + d}H${x + d}V${h / 2 - 9}Q${x + d} ${h / 2} ${x + d - 9} ${h / 2}H${x + 9}Q${x} ${h / 2} ${x} ${h / 2 - 9}V${y + 9}Q${x} ${y} ${x + 9} ${y}Z`, 'fb2') +
      R(x + b, y + b, d - b, d - b, 6, 'fb') + seq(n, i => R(x + d + i * cw + .8, y + b, cw - 1.6, d - b - 3, 6, 'fb') + R(x + d + i * cw + 3, y + 6, cw - 6, b - 3, 6, 'fb')) +
      seq(m, i => R(x + b, y + d + i * ch + .8, d - b - 3, ch - 1.6, 6, 'fb') + R(x + 6, y + d + i * ch + 3, b - 3, ch - 6, 6, 'fb'));
  };
  const wood = (w, h, r = 2) => box(w, h, r, 'wd') + (w > h ? seq(3, i => L(-w / 2 + 6 + i * 5, -h / 2 + h * (i + 1) / 4, w / 2 - 12 + i * 3, -h / 2 + h * (i + 1) / 4, 'vn')) : seq(3, i => L(-w / 2 + w * (i + 1) / 4, -h / 2 + 6 + i * 5, -w / 2 + w * (i + 1) / 4, h / 2 - 12 + i * 3, 'vn')));
  const chairs = (w, h) => { const n = max(1, round(w / 65)); return seq(n, i => { const x = -w / 2 + w * (i + .5) / n; return chair(x, -h / 2 - 8, 0) + chair(x, h / 2 + 8, 180); }); };
  const cab = (w, h, n) => wood(w, h, 1) + seq(n - 1, i => L(-w / 2 + w * (i + 1) / n, -h / 2, -w / 2 + w * (i + 1) / n, h / 2)) + L(-w / 2, h / 2 - 4, w / 2, h / 2 - 4) + seq(n, i => C(-w / 2 + w * (i + .5) / n, h / 2 + 1, 1.6, 'mt2'));
  const hang = (w, h) => box(w, h, 1, 'wd') + inset(w, h, 4, 0, 'li') + L(-w / 2 + 4, 0, w / 2 - 4, 0, 'th1') + seq(max(2, Math.floor((w - 16) / 11)), i => `<g transform="translate(${f1(-w / 2 + 12 + i * 11)} 0) rotate(${(i * 37) % 14 - 7})">${R(-2, -h * .34, 4, h * .68, 2, 'fb')}</g>`);
  const worktop = (w, h) => box(w, h, 0, 'st') + L(-w / 2, h / 2 - 4, w / 2, h / 2 - 4);
  const basin = (x, y, a, b) => R(x - a, y - b, 2 * a, 2 * b, min(a, b) * .35, 'ce') + R(x - a + 3, y - b + 3, 2 * a - 6, 2 * b - 6, min(a, b) * .3, 'wa') + C(x, y, 2.6, 'mt2');
  const sink = (w, h, two) => {
    const s = two ? w * .25 : w * .22, bx = two ? [-w * .25 + 3, w * .25 - 3] : [-w * .22]; return worktop(w, h) + R(-w / 2 + 5, -h / 2 + 8, w - 10, h - 16, 4, 'mt') + bx.map(x => basin(x, 4, s - 5, h * .3)).join('') + (two ? '' : seq(5, i => L(w * (.1 + i * .07), -h / 2 + 16, w * (.1 + i * .07), h / 2 - 14))) + tap(two ? 0 : -w * .22, -h / 2 + 12);
  };
  const burner = (x, y, r) => C(x, y, r, 'bk') + C(x, y, r * .62, 'lw') + C(x, y, r * .22, 'lw');
  const drum = (w, h, c) => box(w, h, 3, 'mt') + R(-w / 2, -h / 2, w, 10, 3, 'mt2') + C(w / 2 - 9, -h / 2 + 5, 2.6, 'ce') + R(-w / 2 + 5, -h / 2 + 2.500, 14, 5, 1, 'ce') + C(0, 5, min(w, h) * .33, 'ce') + C(0, 5, min(w, h) * .25, c);
  const toilet = (w, h, tank) => (tank ? R(-w / 2, -h / 2, w, h * .26, 4, 'ce') + R(-5, -h / 2 + h * .1, 10, 5, 2.500, 'mt2') : R(-w * .36, -h / 2, w * .72, 6, 1, 'mt2')) +
    D(`M${-w * .4} ${-h / 2 + h * (tank ? .27 : .12)}H${w * .4}Q${w * .52} ${h * .12} ${w * .38} ${h * .33}Q${w * .22} ${h / 2} 0 ${h / 2}Q${-w * .22} ${h / 2} ${-w * .38} ${h * .33}Q${-w * .52} ${h * .12} ${-w * .4} ${-h / 2 + h * (tank ? .27 : .12)}Z`, 'ce') + E(0, h * .13, w * .28, h * .25, 'wa');
  const shower = (w, h) => box(w, h, 2, 'ce') + inset(w, h, 4, 3, 'wa') + D(`M${-w / 2 + 4} ${-h / 2 + 4}L${w / 2 - 4} ${h / 2 - 4}M${w / 2 - 4} ${-h / 2 + 4}L${-w / 2 + 4} ${h / 2 - 4}`, 'ln') + C(0, 0, 5, 'mt2') + G(0, -h / 2 + 4, 0, R(-1.500, 0, 3, 14, 1, 'mt2') + C(0, 19, 9, 'mt') + seq(6, i => { const [x, y] = pol(5, i * 60); return C(x, 19 + y, .8, 'mt2'); }));
  const steps = (x, y, w, h, n) => seq(n - 1, i => L(x, y + h * (i + 1) / n, x + w, y + h * (i + 1) / n, 'th1'));
  const arrow = (d, x, y, a) => D(d, 'ar') + G(x, y, a, D('M-8 11L0 0L8 11', 'ar'));
  const car = (w, h) => {
    const x = w / 2, y = h / 2; return [-1, 1].map(s => R(s * (x - 5) - 9, -y * .68, 18, 62, 5, 'dk') + R(s * (x - 5) - 9, y * .46, 18, 62, 5, 'dk')).join('') +
      D(`M${-x + 4} ${-y * .6}Q${-x + 4} ${-y} ${-x * .5} ${-y}H${x * .5}Q${x - 4} ${-y} ${x - 4} ${-y * .6}V${y * .8}Q${x - 4} ${y} ${x * .6} ${y}H${-x * .6}Q${-x + 4} ${y} ${-x + 4} ${y * .8}Z`, 'fb') +
      D(`M${-x * .78} ${-y * .34}Q0 ${-y * .54} ${x * .78} ${-y * .34}L${x * .62} ${-y * .1}Q0 ${-y * .18} ${-x * .62} ${-y * .1}Z`, 'gl') + D(`M${-x * .72} ${y * .72}Q0 ${y * .84} ${x * .72} ${y * .72}L${x * .6} ${y * .54}Q0 ${y * .6} ${-x * .6} ${y * .54}Z`, 'gl') +
      [-1, 1].map(s => D(`M${s * x * .82} ${-y * .28}L${s * x * .68} ${-y * .06}V${y * .5}L${s * x * .8} ${y * .64}Z`, 'gl') + E(s * (x + 3), -y * .3, 8, 5, 'fb2') + E(s * x * .62, -y * .92, 13, 7, 'ce') + R(s * x * .62 - 13, y * .95 - 4, 26, 6, 2, 'rd')).join('') +
      D(`M${-x * .6} ${-y * .1}Q0 ${-y * .18} ${x * .6} ${-y * .1}V${y * .54}Q0 ${y * .6} ${-x * .6} ${y * .54}Z`, 'fb2') + D(`M${-x * .45} ${-y * .9}L${-x * .55} ${-y * .5}M${x * .45} ${-y * .9}L${x * .55} ${-y * .5}`, 'ln');
  };

  const O = { free: 1 }, RUG = { free: 1, low: 1 }, S28 = { free: 1, pad: 30 };
  // clé: [nom, largeur, profondeur, dessin, options]
  const CATS = {
    Salon: {
      canape2: ['Canapé 2 places', 160, 90, (w, h) => sofa(w, h, max(1, round(w / 75)))],
      canape: ['Canapé 3 places', 220, 90, (w, h) => sofa(w, h, max(2, round(w / 75)))],
      canapeangle: ['Canapé d’angle', 270, 210, (w, h) => corner(w, h, min(90, w * .45, h * .6))],
      meridienne: ['Canapé méridienne', 250, 160, (w, h) => { const d = min(90, h * .6), m = min(85, w * .4); return `<g transform="translate(${f1(m / 2)} ${f1((d - h) / 2)})">${sofa(w - m, d, max(1, round((w - m) / 80)))}</g>` + R(-w / 2, -h / 2, m + 18, h, 9, 'fb2') + R(-w / 2 + 16, -h / 2 + 24, m + 1, h - 28, 7, 'fb') + R(-w / 2 + 18, -h / 2 + 7, m - 3, 21, 6, 'fb'); }],
      fauteuil: ['Fauteuil', 85, 85, (w, h) => sofa(w, h, 1)],
      pouf: ['Pouf', 50, 50, (w, h) => E(0, 0, w / 2, h / 2, 'fb') + E(0, 0, w * .36, h * .36, 'ln') + C(0, 0, 2, 'fb2'), O],
      tablebasse: ['Table basse', 110, 60, (w, h) => wood(w, h, 4) + inset(w, h, 5, 3, 'ln') + R(-w * .34, -h * .2, 26, 18, 1, 'fb') + L(-w * .34 + 4, -h * .2, -w * .34 + 4, -h * .2 + 18), O],
      tablebasseronde: ['Table basse ronde', 80, 80, (w, h) => E(0, 0, w / 2, h / 2, 'wd') + E(0, 0, w / 2 - 5, h / 2 - 5, 'ln') + `<g transform="translate(8 -6)">${C(0, 0, 8, 'ce') + leaf(5, 8)}</g>`, O],
      boutcanape: ['Bout de canapé', 45, 45, (w, h) => wood(w, h, 3) + C(0, 0, min(w, h) * .3, 'li') + C(0, 0, min(w, h) * .12, 'ye')],
      tv: ['Meuble télé', 180, 42, (w, h) => cab(w, h, max(2, round(w / 60))) + R(-w * .34, -h * .22, w * .68, 6, 1, 'dk') + R(-w * .1, -h * .22 + 6, w * .2, 7, 1, 'dk')],
      bibliotheque: ['Bibliothèque', 100, 32, (w, h) => box(w, h, 1, 'wd') + inset(w, h, 3, 0, 'li') + seq(Math.floor((w - 10) / 6), i => R(-w / 2 + 5 + i * 6, -h / 2 + 4, 5, h * (.45 + (i * 7 % 5) * .07), .5, ['fb', 'fb2', 'wd2', 'gr', 'rs'][i * 3 % 5]))],
      buffet: ['Buffet', 160, 45, (w, h) => cab(w, h, max(2, round(w / 50)))],
      cheminee: ['Cheminée', 130, 50, (w, h) => box(w, h, 0, 'st') + D(`M${-w * .32} ${h / 2}L${-w * .24} ${-h * .22}H${w * .24}L${w * .32} ${h / 2}Z`, 'dk') + D('M-8 8Q-14 -2 -3 -9Q-3 -2 2 -4Q10 2 6 10Q0 14 -8 8Z', 'ye') + R(-w * .2, h * .22, w * .4, 4, 2, 'wd2')],
      poele: ['Poêle à bois', 55, 50, (w, h) => box(w, h, 5, 'bk') + R(-w * .34, h / 2 - 7, w * .68, 7, 1, 'ye') + C(0, -h * .12, 9, 'mt2') + C(0, -h * .12, 6, 'dk')],
      tapis: ['Tapis', 230, 160, (w, h) => box(w, h, 1, 'rs') + inset(w, h, 8, 1, 'ln') + inset(w, h, 14, 1, 'li') + D(`M0 ${-h * .28}L${w * .28} 0L0 ${h * .28}L${-w * .28} 0Z`, 'rs') + seq(Math.floor(h / 8), i => L(-w / 2 - 5, -h / 2 + 4 + i * 8, -w / 2, -h / 2 + 4 + i * 8) + L(w / 2, -h / 2 + 4 + i * 8, w / 2 + 5, -h / 2 + 4 + i * 8)), RUG],
      tapisrond: ['Tapis rond', 180, 180, (w, h) => [.5, .42, .28, .14].map((k, i) => E(0, 0, w * k, h * k, i % 2 ? 'li' : 'rs')).join(''), RUG],
      piano: ['Piano droit', 150, 62, (w, h) => box(w, h, 2, 'bk') + R(-w / 2 + 6, h * .08, w - 12, h * .3, 0, 'ce') + seq(Math.floor((w - 12) / 5), i => L(-w / 2 + 6 + i * 5, h * .08, -w / 2 + 6 + i * 5, h * .38)) + seq(Math.floor((w - 16) / 5), i => ([2, 6].includes(i % 7) ? '' : R(-w / 2 + 9.500 + i * 5, h * .08, 3, h * .18, 0, 'dk')))],
      lampadaire: ['Lampadaire', 40, 40, (w, h) => E(0, 0, w / 2, h / 2, 'ye') + E(0, 0, w * .3, h * .3, 'li') + C(0, 0, 3, 'mt2'), O],
      plante: ['Plante', 55, 55, (w, h) => C(0, 0, min(w, h) * .24, 'wd2') + leaf(9, min(w, h) / 2, 'gr') + leaf(6, min(w, h) * .3), O],
      aquarium: ['Aquarium', 120, 45, (w, h) => box(w, h, 2, 'dk') + inset(w, h, 4, 1, 'wa') + [[-.3, .05], [.22, -.12]].map(([x, y]) => G(w * x, h * y, x < 0 ? 0 : 180, D('M-8 0Q0 -6 8 0L13 -4V4L8 0Q0 6 -8 0Z', 'ye'))).join('') + G(w * .36, h * .12, 0, leaf(6, 9)) + G(-w * .05, -h * .14, 0, leaf(5, 8))]
    },
    Repas: {
      table: ['Table à manger', 180, 90, (w, h) => chairs(w, h) + wood(w, h, 3), S28],
      tableronde: ['Table ronde', 110, 110, (w, h) => { const n = max(3, round(min(w, h) / 27)); return seq(n, i => { const a = 360 / n * i + 45, [x, y] = pol(1, a); return chair(x * (w / 2 + 8), y * (h / 2 + 8), a + 90); }) + E(0, 0, w / 2, h / 2, 'wd') + E(0, 0, w / 2 - 6, h / 2 - 6, 'vn'); }, S28],
      tableovale: ['Table ovale', 200, 110, (w, h) => seq(8, i => { const a = [35, 72, 108, 145, 215, 252, 288, 325][i], [x, y] = pol(1, a); return chair(x * (w / 2 + 6), y * (h / 2 + 8), Math.atan2(y * w, x * h) * 180 / Math.PI + 90); }) + E(0, 0, w / 2, h / 2, 'wd') + E(0, 0, w / 2 - 7, h / 2 - 7, 'vn'), S28],
      tablecarree: ['Table carrée', 80, 80, (w, h) => [0, 90, 180, 270].map(a => { const r = (a % 180 ? w : h) / 2 + 8, [x, y] = pol(r, a - 90); return chair(x, y, a); }).join('') + wood(w, h, 3), { free: 1, pad: 38 }],
      tableseule: ['Table sans chaises', 160, 80, (w, h) => wood(w, h, 3) + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => R(x * (w / 2 - 8) - 3, y * (h / 2 - 8) - 3, 6, 6, 1, 'wd2')).join(''), O],
      chaise: ['Chaise', 45, 47, (w, h) => `<g transform="translate(0 1.5) scale(${f1(w / 42)} ${f1(h / 43)})">${chair(0, 0, 0)}</g>`, O],
      tabouret: ['Tabouret de bar', 38, 38, (w, h) => E(0, 0, w / 2, h / 2, 'mt') + E(0, 0, w * .4, h * .4, 'fb') + E(0, 0, w * .26, h * .26, 'ln'), O],
      banc: ['Banc', 140, 35, (w, h) => wood(w, h, 3), O],
      vaisselier: ['Vaisselier', 120, 45, (w, h) => cab(w, h, max(2, round(w / 60))) + seq(3, i => C(w * (-.28 + i * .28), -h * .08, 9, 'ce') + C(w * (-.28 + i * .28), -h * .08, 5.500, 'ln'))]
    },
    Chambre: {
      lit140: ['Lit double 140', 140, 190, (w, h) => bed(w, h, 2)], lit2: ['Lit double 160', 160, 200, (w, h) => bed(w, h, 2)], lit180: ['Lit double 180', 180, 200, (w, h) => bed(w, h, 2)],
      lit1: ['Lit simple', 90, 200, (w, h) => bed(w, h, 1)],
      litsuperpose: ['Lits superposés', 95, 205, (w, h) => bed(w, h, 1) + D(`M${-w / 2} ${-h / 2}V${h / 2}M${w / 2} ${-h / 2}V${h / 2}`, 'fr') + R(w / 2 - 4, h * .16, 18, 46, 1, 'wd') + seq(3, i => L(w / 2 - 4, h * .16 + 11 + i * 12, w / 2 + 14, h * .16 + 11 + i * 12, 'th1')), { pad: 14 }],
      litbebe: ['Lit bébé', 65, 125, (w, h) => box(w, h, 3, 'wd') + inset(w, h, 5, 2, 'li') + R(-w * .26, -h / 2 + 11, w * .52, 22, 6, 'ce') + R(-w / 2 + 5, -h * .06, w - 10, h * .5, 3, 'fb') + seq(Math.floor(h / 10), i => L(-w / 2, -h / 2 + 7 + i * 10, -w / 2 + 5, -h / 2 + 7 + i * 10) + L(w / 2 - 5, -h / 2 + 7 + i * 10, w / 2, -h / 2 + 7 + i * 10))],
      chevet: ['Table de chevet', 45, 40, (w, h) => cab(w, h, 1) + C(0, -2, min(w, h) * .27, 'ye') + C(0, -2, min(w, h) * .1, 'li')],
      armoire: ['Armoire', 120, 60, (w, h) => hang(w, h) + D(`M${-w / 2} ${h / 2}H${w / 2}`, 'fr') + L(0, h / 2 - 4, 0, h / 2 + 3, 'th1')],
      dressing: ['Dressing', 240, 60, (w, h) => hang(w, h) + R(-w / 2 + 4, h / 2 - 6, w * .52, 3, 0, 'gl') + R(-w * .02, h / 2 - 3, w * .52 - 4, 3, 0, 'gl')],
      commode: ['Commode', 100, 48, (w, h) => cab(w, h, 2) + R(-w * .32, -h * .2, 22, 14, 1, 'li') + C(w * .26, -h * .06, 8, 'ce') + G(w * .26, -h * .06, 0, leaf(5, 9))],
      coiffeuse: ['Coiffeuse', 100, 45, (w, h) => E(0, h / 2 + 12, 19, 15, 'fb') + wood(w, h, 3) + R(-w * .26, -h / 2 + 2, w * .52, 4, 1, 'gl') + C(-w * .34, 0, 4, 'rs') + C(-w * .25, 4, 3, 'ye'), { pad: 14 }],
      bancbout: ['Bout de lit', 130, 40, (w, h) => box(w, h, 6, 'fb2') + inset(w, h, 4, 4, 'fb') + seq(3, i => C(-w / 4 + i * w / 4, 0, 1.800, 'fb2')), O]
    },
    Cuisine: {
      plan: ['Plan de travail', 120, 60, worktop],
      planangle: ['Plan d’angle', 100, 100, (w, h) => { const d = min(60, w * .75, h * .75), x = -w / 2, y = -h / 2; return D(`M${x} ${y}H${w / 2}V${y + d}H${x + d}V${h / 2}H${x}Z`, 'st') + D(`M${w / 2} ${y + d - 4}H${x + d - 4}V${h / 2}`, 'ln'); }],
      ilot: ['Îlot', 180, 90, (w, h) => seq(max(1, round(w / 60)), i => C(-w / 2 + w * (i + .5) / max(1, round(w / 60)), h / 2 + 14, 17, 'fb')) + box(w, h, 2, 'st') + inset(w, h, 4, 1, 'ln') + C(w * .3, -h * .1, 13, 'wd') + [[-4, -3, 'rd'], [5, -1, 'ye'], [-1, 5, 'gr2']].map(([x, y, c]) => C(w * .3 + x, -h * .1 + y, 4.500, c)).join(''), { free: 1, pad: 32 }],
      evier: ['Évier', 100, 60, (w, h) => sink(w, h)], evier2: ['Évier 2 bacs', 120, 60, (w, h) => sink(w, h, true)],
      plaque: ['Plaque de cuisson', 60, 60, (w, h) => { const k = min(w, h), n = max(2, round(w / 30)); return worktop(w, h) + R(-w / 2 + 3, -h / 2 + 5, w - 6, h - 15, 3, 'bk') + seq(n, i => { const x = -w / 2 + 3 + (w - 6) * (i + .5) / n; return burner(x, -h * .22, k * (i % 2 ? .11 : .14)) + burner(x, h * .14, k * (i % 2 ? .14 : .11)); }); }],
      cuisiniere: ['Cuisinière', 60, 62, (w, h) => box(w, h, 2, 'mt') + [[-1, -1, .15], [1, -1, .12], [-1, 1, .12], [1, 1, .15]].map(([x, y, r]) => burner(x * w * .23, y * h * .2 - 5, min(w, h) * r)).join('') + R(-w / 2, h / 2 - 9, w, 9, 2, 'mt2') + seq(5, i => C(-w * .32 + i * w * .16, h / 2 - 4.500, 2, 'dk'))],
      four: ['Four encastré', 60, 60, (w, h) => box(w, h, 1, 'mt') + R(-w / 2 + 6, -h / 2 + 8, w - 12, h - 22, 2, 'dk') + L(-w * .32, h / 2 - 5, w * .32, h / 2 - 5, 'fr')],
      frigo: ['Frigo', 60, 66, (w, h) => R(-w / 2, -h / 2, w, h - 6, 2, 'mt') + R(-w / 2, h / 2 - 6, w, 6, 2, 'mt2') + R(w / 2 - 10, h / 2, 3, 4, 1, 'dk') + D('M0 -14V10M-10.4 -8L10.4 4M10.4 -8L-10.4 4', 'ln')],
      frigous: ['Frigo américain', 91, 75, (w, h) => R(-w / 2, -h / 2, w, h - 7, 2, 'mt') + R(-w / 2, h / 2 - 7, w / 2 - .5, 7, 2, 'mt2') + R(.5, h / 2 - 7, w / 2 - .5, 7, 2, 'mt2') + R(-6, h / 2, 3, 4, 1, 'dk') + R(3, h / 2, 3, 4, 1, 'dk') + D('M0 -16V10M-11.3 -9.500L11.3 3.500M11.3 -9.500L-11.3 3.500', 'ln')],
      lavevaisselle: ['Lave-vaisselle', 60, 60, (w, h) => worktop(w, h) + inset(w, h, 8, 3, 'mt') + seq(5, i => D(`M${-w * .26 + i * w * .13} ${-h * .22}Q${-w * .26 + i * w * .13 + 5} 0 ${-w * .26 + i * w * .13} ${h * .22}`, 'ln'))],
      microondes: ['Micro-ondes', 50, 38, (w, h) => box(w, h, 2, 'mt') + R(-w / 2, h / 2 - 5, w * .72, 5, 1, 'dk') + C(w * .36, h / 2 - 3, 1.800, 'ce') + C(-w * .1, -3, min(w, h) * .3, 'gl')],
      hotte: ['Hotte', 90, 50, (w, h) => box(w, h, 2, 'ds') + R(-w * .16, -h / 2, w * .32, h * .5, 1, 'ds'), { free: 0 }],
      etagere: ['Étagère', 100, 40, (w, h) => wood(w, h, 1) + seq(5, i => C(-w * .38 + i * w * .19, 0, min(7, h * .28), ['ce', 'ye', 'gr', 'rs', 'gl'][i]) + C(-w * .38 + i * w * .19, 0, 3, 'ln'))],
      poubelle: ['Poubelle', 35, 35, (w, h) => E(0, 0, w / 2, h / 2, 'mt') + E(0, 0, w * .38, h * .38, 'mt2') + R(-5, h / 2 - 3, 10, 5, 1, 'dk')]
    },
    Bain: {
      wc: ['WC', 38, 68, (w, h) => toilet(w, h, true)], wcsuspendu: ['WC suspendu', 37, 54, (w, h) => toilet(w, h, false)],
      lavabo: ['Lavabo', 60, 48, (w, h) => box(w, h, 6, 'ce') + E(0, h * .1, w * .38, h * .3, 'wa') + C(0, h * .1, 2.500, 'mt2') + tap(0, -h / 2 + 7)],
      lavemains: ['Lave-mains', 40, 24, (w, h) => box(w, h, 4, 'ce') + E(0, h * .1, w * .34, h * .28, 'wa') + R(-1.500, -h / 2 + 2, 3, 7, 1, 'mt2')],
      vasque: ['Meuble vasque', 80, 48, (w, h) => wood(w, h, 2) + E(0, h * .08, 23, 15, 'ce') + E(0, h * .08, 19, 11.500, 'wa') + C(0, h * .08, 2.200, 'mt2') + tap(0, -h / 2 + 5)],
      vasque2: ['Double vasque', 130, 50, (w, h) => wood(w, h, 2) + [-1, 1].map(s => E(s * w / 4, h * .08, 23, 15, 'ce') + E(s * w / 4, h * .08, 19, 11.500, 'wa') + C(s * w / 4, h * .08, 2.200, 'mt2') + tap(s * w / 4, -h / 2 + 5)).join('')],
      douche: ['Douche carrée', 90, 90, shower],
      douche2: ['Douche à l’italienne', 140, 90, (w, h) => box(w, h, 0, 'wa') + seq(Math.floor(w / 15), i => L(-w / 2 + 15 * (i + 1) - 7, -h / 2, -w / 2 + 15 * (i + 1) - 7, h / 2, 'vn')) + seq(Math.floor(h / 15), i => L(-w / 2, -h / 2 + 15 * (i + 1) - 7, w / 2, -h / 2 + 15 * (i + 1) - 7, 'vn')) + R(-w * .3, h / 2 - 3, w * .8, 3, 0, 'gl') + R(-w / 2 + 5, -h * .3, 5, h * .6, 1, 'mt2') + R(w / 2 - 16, -2, 16, 4, 1, 'mt2') + C(w / 2 - 24, 0, 13, 'mt') + C(w / 2 - 24, 0, 8, 'ln')],
      baignoire: ['Baignoire', 170, 75, (w, h) => box(w, h, 3, 'ce') + D(`M${-w / 2 + 14} ${-h / 2 + 7}H${w / 2 - 7 - h * .4}Q${w / 2 - 7} ${-h / 2 + 7} ${w / 2 - 7} 0Q${w / 2 - 7} ${h / 2 - 7} ${w / 2 - 7 - h * .4} ${h / 2 - 7}H${-w / 2 + 14}Q${-w / 2 + 7} ${h / 2 - 7} ${-w / 2 + 7} ${h / 2 - 14}V${-h / 2 + 14}Q${-w / 2 + 7} ${-h / 2 + 7} ${-w / 2 + 14} ${-h / 2 + 7}Z`, 'wa') + C(-w / 2 + 26, 0, 3, 'mt2') + tap(-w / 2 + 5, 0, -90) + D(`M${w / 2 - 24} ${-h * .22}Q${w / 2 - 15} 0 ${w / 2 - 24} ${h * .22}`, 'ln')],
      baignoireilot: ['Baignoire îlot', 170, 80, (w, h) => E(0, 0, w / 2, h / 2, 'ce') + E(0, 0, w / 2 - 7, h / 2 - 7, 'wa') + C(0, 0, 3, 'mt2') + tap(0, -h / 2 - 6), { free: 1, pad: 10 }],
      baignoireangle: ['Baignoire d’angle', 140, 140, (w, h) => { const x = -w / 2, y = -h / 2; return D(`M${x} ${y}H${w / 2}V${y + h * .4}Q${w * .42} ${h * .42} ${x + w * .4} ${h / 2}H${x}Z`, 'ce') + D(`M${x + 24} ${y + 14}H${w / 2 - 12}V${y + h * .38}Q${w * .34} ${h * .34} ${x + w * .38} ${h / 2 - 12}H${x + 14}V${y + 24}Q${x + 14} ${y + 14} ${x + 24} ${y + 14}Z`, 'wa') + C(-w * .12, -h * .12, 3, 'mt2') + tap(x + 10, y + 10, -45); }],
      bidet: ['Bidet', 38, 58, (w, h) => D(`M${-w * .42} ${-h / 2}H${w * .42}Q${w * .56} ${h * .2} ${w * .3} ${h * .42}Q0 ${h * .58} ${-w * .3} ${h * .42}Q${-w * .56} ${h * .2} ${-w * .42} ${-h / 2}Z`, 'ce') + E(0, h * .08, w * .3, h * .3, 'wa') + C(0, h * .08, 2, 'mt2') + tap(0, -h / 2 + 6)],
      colonne: ['Colonne', 40, 35, (w, h) => cab(w, h, 1) + R(-w * .3, -h * .28, w * .6, h * .42, 3, 'li') + L(-w * .3, -h * .07, w * .3, -h * .07)],
      secheserviettes: ['Sèche-serviettes', 55, 12, (w, h) => box(w, h, 3, 'mt') + R(-w * .34, -h / 2 + 2, w * .5, h, 2, 'fb')],
      lavelinge: ['Lave-linge', 60, 60, (w, h) => drum(w, h, 'wa')], sechelinge: ['Sèche-linge', 60, 60, (w, h) => drum(w, h, 'ye')],
      panier: ['Panier à linge', 45, 35, (w, h) => box(w, h, 8, 'wd') + inset(w, h, 4, 6, 'li') + D(`M${-w * .3} 2Q${-w * .1} ${-h * .3} ${w * .05} 0T${w * .3} -2`, 'ln')]
    },
    Bureau: {
      bureau: ['Bureau', 140, 70, (w, h) => G(0, h / 2 + 10, 180, chair(0, 0, 0)) + wood(w, h, 2) + R(-28, -h / 2 + 8, 56, 5, 1, 'dk') + R(-8, -h / 2 + 12, 16, 8, 1, 'mt2') + R(-22, h * .08, 38, 13, 2, 'mt') + E(24, h * .08 + 7, 4, 6, 'mt2'), { pad: 26 }],
      bureauangle: ['Bureau d’angle', 160, 140, (w, h) => { const d = min(65, w * .5, h * .5), x = -w / 2, y = -h / 2; return G(x + d + 26, y + d + 26, 135, chair(0, 0, 0)) + D(`M${x} ${y}H${w / 2}V${y + d}H${x + d}V${h / 2}H${x}Z`, 'wd') + G(x + 34, y + 34, -45, R(-26, -4, 52, 5, 1, 'dk') + R(-18, 14, 36, 12, 2, 'mt')); }],
      fauteuilbureau: ['Fauteuil de bureau', 62, 62, (w, h) => `<g transform="scale(${f1(w / 62)} ${f1(h / 62)})">` + seq(5, i => { const [x, y] = pol(28, i * 72 + 18); return L(0, 0, x, y, 'fr') + C(x, y, 3, 'dk'); }) + R(-21, -17, 42, 40, 10, 'fb') + D('M-22 -13Q0 -34 22 -13L18 -8Q0 -22 -18 -8Z', 'fb2') + R(-28, -6, 6, 22, 3, 'dk') + R(22, -6, 6, 22, 3, 'dk') + '</g>', O],
      caisson: ['Caisson', 42, 55, (w, h) => cab(w, h, 1) + R(-w * .3, -h * .24, w * .6, h * .36, 1, 'ce') + seq(3, i => L(-w * .2, -h * .16 + i * 5, w * .2, -h * .16 + i * 5))],
      imprimante: ['Imprimante', 48, 40, (w, h) => box(w, h, 4, 'mt') + R(-w * .32, -h / 2 + 4, w * .64, h * .3, 1, 'dk') + R(-w * .28, h * .12, w * .56, h * .5, 1, 'ce') + C(w * .36, h * .02, 2, 'gr2')]
    },
    Technique: {
      radiateur: ['Radiateur', 100, 12, (w, h) => box(w, h, 2, 'mt') + seq(Math.floor(w / 8), i => L(-w / 2 + 4 + i * 8, -h / 2, -w / 2 + 4 + i * 8, h / 2))],
      clim: ['Climatiseur', 85, 22, (w, h) => box(w, h, 4, 'ce') + R(-w / 2 + 5, h / 2 - 8, w - 10, 4, 2, 'mt2') + D('M-14 16L-18 23M0 16V23M14 16L18 23', 'ar'), { pad: 12 }],
      chauffeeau: ['Chauffe-eau', 55, 55, (w, h) => E(0, 0, w / 2, h / 2, 'ce') + E(0, 0, w * .4, h * .4, 'ln') + D('M4 -13L-7 3H1L-4 14L8 -3H0Z', 'ye')],
      chaudiere: ['Chaudière', 45, 36, (w, h) => box(w, h, 2, 'mt') + C(0, -h * .1, 7, 'mt2') + D('M0 4Q-7 12 0 14Q7 12 0 4Z', 'ye')],
      tableau: ['Tableau électrique', 45, 15, (w, h) => box(w, h, 1, 'ce') + seq(6, i => R(-w * .4 + i * w * .135, -h * .2, w * .1, h * .4, .5, i ? 'mt2' : 'rd'))],
      poteau: ['Poteau', 25, 25, (w, h) => box(w, h, 0, 'sl'), O],
      gaine: ['Gaine technique', 60, 40, (w, h) => box(w, h, 0, 'mt') + D(`M${-w / 2} ${-h / 2}L${w / 2} ${h / 2}M${w / 2} ${-h / 2}L${-w / 2} ${h / 2}`, 'ln')],
      establi: ['Établi', 150, 60, (w, h) => wood(w, h, 1) + R(w / 2 - 20, h / 2 - 8, 14, 14, 1, 'mt2') + G(-w * .25, -4, 25, R(-14, -1.800, 28, 3.600, 1, 'wd2') + R(10, -7, 8, 14, 1, 'dk')) + R(-4, -h * .3, 34, 5, 0, 'mt')],
      bloc: ['Bloc libre', 100, 50, (w, h) => box(w, h, 0), O], rond: ['Rond libre', 60, 60, (w, h) => E(0, 0, w / 2, h / 2), O]
    },
    Escaliers: {
      escalier: ['Escalier droit', 90, 280, (w, h) => box(w, h, 0, 'li') + steps(-w / 2, -h / 2, w, h, max(2, round(h / 25))) + arrow(`M0 ${h / 2 - 10}V${-h / 2 + 14}`, 0, -h / 2 + 13, 0)],
      escalierquart: ['Escalier quart tournant', 220, 220, (w, h) => {
        const e = min(90, w * .6, h * .6), x = -w / 2, y = -h / 2, n = max(1, round((h - e) / 25)), m = max(1, round((w - e) / 25)), I = [x + e, y + e];
        return D(`M${x} ${h / 2}V${y}H${w / 2}V${y + e}H${x + e}V${h / 2}Z`, 'li') + steps(x, y + e, e, h - e, n) + seq(m - 1, i => L(x + e + (w - e) * (i + 1) / m, y, x + e + (w - e) * (i + 1) / m, y + e, 'th1')) + L(I[0], I[1], x, I[1], 'th1') + L(I[0], I[1], I[0], y, 'th1') + L(I[0], I[1], x, I[1] - e * .577, 'th1') + L(I[0], I[1], I[0] - e * .577, y, 'th1') +
          arrow(`M${x + e / 2} ${h / 2 - 10}V${y + e}Q${x + e / 2} ${y + e / 2} ${x + e} ${y + e / 2}H${w / 2 - 12}`, w / 2 - 11, y + e / 2, 90);
      }],
      escalierdemi: ['Escalier demi-tour', 190, 260, (w, h) => {
        const g = 10, e = (w - g) / 2, x = -w / 2, y = -h / 2, n = max(2, round((h - e) / 25)); return D(`M${x} ${h / 2}V${y}H${w / 2}V${h / 2}H${g / 2}V${y + e}H${-g / 2}V${h / 2}Z`, 'li') + steps(x, y + e, e, h - e, n) + steps(g / 2, y + e, e, h - e, n) + L(x, y + e, w / 2, y + e, 'th1') +
          arrow(`M${x + e / 2} ${h / 2 - 10}V${y + e * .7}Q${x + e / 2} ${y + e / 2} ${x + e * .7} ${y + e / 2}H${w / 2 - e * .7}Q${w / 2 - e / 2} ${y + e / 2} ${w / 2 - e / 2} ${y + e * .7}V${h / 2 - 12}`, w / 2 - e / 2, h / 2 - 11, 180);
      }],
      colimacon: ['Escalier colimaçon', 160, 160, (w, h) => E(0, 0, w / 2, h / 2, 'li') + seq(13, i => { const [x, y] = pol(1, 90 + i * 25); return L(x * 8, y * 8, x * w / 2, y * h / 2, 'th1'); }) + C(0, 0, 8, 'mt2') + (() => { const r = min(w, h) * .33, [a, b] = pol(r, 100), [c, d] = pol(r, 380); return arrow(`M${a} ${b}A${r} ${r} 0 1 1 ${c} ${d}`, c, d, 200); })(), O],
      trappe: ['Trappe', 70, 70, (w, h) => box(w, h, 0, 'ds') + D(`M${-w / 2} ${-h / 2}L${w / 2} ${h / 2}M${w / 2} ${-h / 2}L${-w / 2} ${h / 2}`, 'ds'), O]
    },
    Extérieur: {
      voiture: ['Voiture', 180, 430, car, O],
      moto: ['Moto', 80, 210, (w, h) => `<g transform="scale(${f1(w / 80)} ${f1(h / 210)})">` + R(-7, -102, 14, 58, 7, 'dk') + R(-8, 44, 16, 58, 8, 'dk') + D('M-12 -52Q0 -74 12 -52L16 -12Q0 2 -16 -12Z', 'rd') + D('M-13 -10Q0 0 13 -10L10 56Q0 66 -10 56Z', 'dk') + D('M-38 -44Q-20 -62 0 -58Q20 -62 38 -44', 'fr') + E(0, -66, 9, 7, 'ce') + '</g>', O],
      velo: ['Vélo', 60, 175, (w, h) => `<g transform="scale(${f1(w / 60)} ${f1(h / 175)})">` + R(-2.500, -87, 5, 66, 2.500, 'dk') + R(-2.500, 21, 5, 66, 2.500, 'dk') + L(0, -52, 0, 52, 'fr') + D('M-27 -38Q-14 -50 0 -48Q14 -50 27 -38', 'fr') + D('M-9 42Q0 48 9 42L3 14H-3Z', 'wd2') + L(-14, 4, 14, 4, 'fr') + '</g>', O],
      tablejardin: ['Table de jardin', 180, 100, (w, h) => chairs(w, h) + box(w, h, 4, 'wd') + seq(max(2, round(h / 14)) - 1, i => L(-w / 2, -h / 2 + h * (i + 1) / max(2, round(h / 14)), w / 2, -h / 2 + h * (i + 1) / max(2, round(h / 14)))) + C(0, 0, 4, 'mt2'), S28],
      parasol: ['Parasol', 300, 300, (w, h) => { const p = i => { const [x, y] = pol(1, i * 45 + 22.5); return [x * w / 2, y * h / 2]; }; return seq(8, i => D(`M0 0L${p(i).join(' ')}L${p(i + 1).join(' ')}Z`, i % 2 ? 'li' : 'ye')) + C(0, 0, 5, 'mt2'); }, O],
      salonjardin: ['Salon de jardin', 230, 160, (w, h) => `<g transform="translate(0 ${f1(-h / 2 + 37)})">${sofa(w * .62, 74, 2)}</g>` + [-1, 1].map(s => G(s * (w / 2 - 34), h / 2 - 40, -s * 90 + 180, sofa(68, 68, 1))).join('') + `<g transform="translate(0 ${f1(h / 2 - 34)})">${wood(w * .28, 48, 3)}</g>`, O],
      transat: ['Transat', 65, 195, (w, h) => box(w, h, 5, 'wd') + R(-w / 2 + 5, -h / 2 + 5, w - 10, h * .36, 5, 'fb') + R(-w / 2 + 5, -h * .12, w - 10, h * .6, 5, 'fb') + pillow(-w * .3, -h / 2 + 11, w * .6, 20), O],
      barbecue: ['Barbecue', 60, 60, (w, h) => E(0, 0, w / 2, h / 2, 'bk') + E(0, 0, w * .42, h * .42, 'mt') + seq(7, i => { const x = (i - 3) * w * .11, y = Math.sqrt(max(0, 1 - (x / (w * .42)) ** 2)) * h * .42; return L(x, -y, x, y, 'th1'); }), O],
      piscine: ['Piscine', 800, 400, (w, h) => box(w, h, 12, 'st') + inset(w, h, 25, 6, 'wa') + seq(3, i => R(-w / 2 + 25 + i * 30, -h * .2, 30, h * .4, 0, 'gl')) + [[-.05, -.2], [.2, .05], [-.12, .22], [.3, -.25], [.05, .02]].map(([x, y]) => D(`M${w * x} ${h * y}q15 -10 30 0t30 0`, 'ln')).join(''), O],
      arbre: ['Arbre', 300, 300, (w, h) => crown(w, h, 14, .13, 'gr') + `<g transform="translate(${f1(-w * .04)} ${f1(-h * .04)})">${crown(w * .64, h * .64, 10, .17, 'gr2')}</g>` + seq(7, i => { const [x, y] = pol(1, i * 51 + 12); return L(0, 0, x * w * .36, y * h * .36); }) + C(0, 0, min(w, h) * .04, 'wd2'), O],
      palmier: ['Palmier', 260, 260, (w, h) => leaf(11, min(w, h) / 2, 'gr') + leaf(7, min(w, h) * .32) + C(0, 0, min(w, h) * .05, 'wd2'), O],
      arbuste: ['Arbuste', 100, 100, (w, h) => crown(w, h, 10, .16, 'gr') + crown(w * .55, h * .55, 7, .22, 'gr2'), O],
      haie: ['Haie', 250, 60, (w, h) => { const n = max(2, round(w / 22)), m = w / n; return D(`M${-w / 2} ${-h / 2 + 8}` + seq(n, () => `a${m / 2} 9 0 0 1 ${m} 0`) + `V${h / 2 - 8}` + seq(n, () => `a${m / 2} 9 0 0 1 ${-m} 0`) + 'Z', 'gr') + seq(n, i => E(-w / 2 + m * (i + .5), (i % 2 ? -1 : 1) * h * .14, m * .3, h * .13, 'gr2')); }, O],
      jardiniere: ['Jardinière', 100, 35, (w, h) => box(w, h, 2, 'wd2') + inset(w, h, 4, 1, 'wd') + seq(max(1, round(w / 22)), i => G(-w / 2 + w * (i + .5) / max(1, round(w / 22)), 0, i * 20, leaf(6, min(12, h * .4), i % 2 ? 'gr' : 'gr2') + C(0, 0, 2.500, i % 2 ? 'ye' : 'rs')))],
      massif: ['Pelouse', 400, 300, (w, h) => box(w, h, 0, 'gr') + seq(24, i => { const x = ((i * 73) % 97 / 97 - .5) * (w - 30), y = ((i * 41) % 89 / 89 - .5) * (h - 30); return D(`M${x} ${y}l-3 -8M${x} ${y}v-10M${x} ${y}l3 -8`, 'ln'); }), RUG],
      terrasse: ['Terrasse bois', 400, 300, (w, h) => { const n = max(2, round(h / 14)); return box(w, h, 0, 'wd') + seq(n - 1, i => L(-w / 2, -h / 2 + h * (i + 1) / n, w / 2, -h / 2 + h * (i + 1) / n, 'vn')) + seq(n, i => L(-w / 2 + w * (i % 3 + .7) / 3.4, -h / 2 + h * i / n, -w / 2 + w * (i % 3 + .7) / 3.4, -h / 2 + h * (i + 1) / n, 'vn')); }, RUG],
      cloture: ['Clôture bois', 300, 8, (w, h) => { const n = max(2, round(w / 14)); return box(w, h, 0, 'wd') + seq(n - 1, i => L(-w / 2 + w * (i + 1) / n, -h / 2, -w / 2 + w * (i + 1) / n, h / 2)); }, O],
      grillage: ['Grillage', 300, 6, (w, h) => { const n = max(1, round(w / 200)); return L(-w / 2, 0, w / 2, 0, 'fr') + seq(n + 1, i => R(-w / 2 + w * i / n - 3, -max(h, 6) / 2, 6, max(h, 6), 1, 'dk')); }, O],
      muret: ['Muret', 300, 20, (w, h) => box(w, h, 0, 'st') + inset(w, h, 3, 0, 'ln'), O],
      portail: ['Portail', 350, 12, (w, h) => R(-w / 2, -h / 2 - 4, 12, h + 8, 1, 'dk') + R(w / 2 - 12, -h / 2 - 4, 12, h + 8, 1, 'dk') + R(-w / 2 + 12, -3, w / 2 - 13, 6, 0, 'mt') + R(1, -3, w / 2 - 13, 6, 0, 'mt') + D(`M${-w / 2 + 12} 3A${w / 2 - 12} ${w / 2 - 12} 0 0 0 0 ${w / 2 - 12}M${w / 2 - 12} 3A${w / 2 - 12} ${w / 2 - 12} 0 0 1 0 ${w / 2 - 12}`, 'ds'), O],
      portillon: ['Portillon', 100, 10, (w, h) => R(-w / 2, -h / 2 - 2, 8, h + 4, 1, 'dk') + R(w / 2 - 8, -h / 2 - 2, 8, h + 4, 1, 'dk') + R(-w / 2 + 8, -2.5, w - 16, 5, 0, 'mt') + D(`M${w / 2 - 8} 2A${w - 16} ${w - 16} 0 0 1 ${-w / 2 + 8} ${w - 14}V2`, 'ds'), O],
      allee: ['Allée pavée', 400, 120, (w, h) => { const n = max(1, round(w / 40)), m = max(1, round(h / 30)); return box(w, h, 0, 'st') + seq(m - 1, j => L(-w / 2, -h / 2 + h * (j + 1) / m, w / 2, -h / 2 + h * (j + 1) / m, 'ln')) + seq(m, j => seq(n, i => { const x = -w / 2 + w * (i + (j % 2 ? .5 : 1)) / n; return x < w / 2 - 1 ? L(x, -h / 2 + h * j / m, x, -h / 2 + h * (j + 1) / m, 'ln') : ''; })); }, RUG],
      gravier: ['Gravier', 400, 300, (w, h) => box(w, h, 0, 'li') + seq(60, i => C(((i * 73) % 97 / 97 - .5) * (w - 14), ((i * 41) % 89 / 89 - .5) * (h - 14), 2.500, i % 2 ? 'st' : 'mt')), RUG],
      dalle: ['Dalle béton', 400, 300, (w, h) => box(w, h, 0, 'mt') + L(-w / 2, 0, w / 2, 0, 'ln') + L(0, -h / 2, 0, h / 2, 'ln'), RUG],
      pergola: ['Pergola', 400, 300, (w, h) => { const n = max(2, round(w / 45)); return box(w, h, 0, 'ds') + seq(n + 1, i => L(-w / 2 + w * i / n, -h / 2, -w / 2 + w * i / n, h / 2, 'ln')) + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => R(x * (w / 2 - 6) - 6, y * (h / 2 - 6) - 6, 12, 12, 0, 'wd2')).join(''); }],
      carport: ['Carport', 300, 500, (w, h) => box(w, h, 0, 'ds') + D(`M${-w / 2} ${-h / 2}L${w / 2} ${h / 2}M${w / 2} ${-h / 2}L${-w / 2} ${h / 2}`, 'ln') + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => R(x * (w / 2 - 6) - 6, y * (h / 2 - 6) - 6, 12, 12, 0, 'dk')).join('')],
      abri: ['Abri de jardin', 250, 200, (w, h) => box(w, h, 0, 'wd') + L(-w / 2, 0, w / 2, 0, 'fr') + seq(max(2, round(w / 25)) - 1, i => { const x = -w / 2 + w * (i + 1) / max(2, round(w / 25)); return L(x, -h / 2, x, h / 2, 'vn'); }) + R(-40, h / 2 - 3, 80, 6, 0, 'wd2'), O],
      borne: ['Borne lumineuse', 18, 18, (w, h) => E(0, 0, w / 2, h / 2, 'dk') + E(0, 0, w * .3, h * .3, 'ye'), O],
      poubelleext: ['Bac à ordures', 58, 74, (w, h) => box(w, h, 5, 'bk') + R(-w / 2 + 3, -h / 2 + 10, w - 6, h - 14, 4, 'gr2') + R(-w * .36, -h / 2, w * .72, 6, 3, 'dk')]
    }
  };
  const all = {};
  for (const [cat, items] of Object.entries(CATS)) for (const [k, v] of Object.entries(items)) all[k] = { name: v[0], w: v[1], h: v[2], draw: v[3], cat, free: !!(v[4] && v[4].free), low: !!(v[4] && v[4].low), pad: (v[4] && v[4].pad) || 5 };
  const CSS = `.it{fill:#fff;stroke:#55627a;stroke-width:1.4;stroke-linejoin:round;stroke-linecap:round}
.it .fb{fill:var(--fb,#dbe4f0);stroke:var(--fs,#5d6f8c)}.it .fb2{fill:var(--fb2,#c0cee1);stroke:var(--fs,#5d6f8c)}.it .wd{fill:var(--wd,#efe0c8);stroke:var(--ws,#94784f)}.it .wd2{fill:var(--wd2,#d9bf97);stroke:var(--ws,#94784f)}.it .ce{fill:#fff;stroke:#7b8799}.it .wa{fill:#dceffa;stroke:#83a5bd}.it .gl{fill:#cfe4f1;stroke:#6f8fa6}
.it .mt{fill:#eceff3;stroke:#717d90}.it .mt2{fill:#cdd4de;stroke:#717d90}.it .dk{fill:#33405a;stroke:#232d42}.it .bk{fill:#4a556b;stroke:#2a3347}.it .li{fill:#faf7f1;stroke:#8d8574}.it .st{fill:#e9e7e3;stroke:#7d7a74}.it .sl{fill:#1b2636;stroke:#1b2636}
.it .gr{fill:#d3e7c9;stroke:#6d9660}.it .gr2{fill:#b4d4a6;stroke:#6d9660}.it .ye{fill:#ffe08a;stroke:#b08a2a}.it .rd{fill:#e8797b;stroke:#a33a3d}.it .rs{fill:var(--rs,#efd0c8);stroke:var(--rss,#a97a6d)}
.it .ln{fill:none;stroke-width:.8;stroke-opacity:.65}.it .lw{fill:none;stroke:#aab5ca;stroke-width:.9}.it .vn{fill:none;stroke:#94784f;stroke-width:.6;stroke-opacity:.4}.it .th1{fill:none;stroke-width:1.1}.it .ar{fill:none;stroke:#33405a;stroke-width:1.4}.it .fr{fill:none;stroke:#5a6478;stroke-width:2.6}.it .ds{fill:none;stroke:#55627a;stroke-width:1.2;stroke-dasharray:6 4}`;
  window.Furniture = { all, cats: Object.keys(CATS), CSS };
})();
