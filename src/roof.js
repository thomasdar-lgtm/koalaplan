'use strict';
// Géométrie des toits (cm, sans dessin) : à partir du contour d'un niveau, donne des pans, des pignons ou un toit plat.
// Hauteurs mesurées depuis le haut des murs ; h(p) = dessous du pan au point p.
(function (root) {
  const G = root.Geo;
  const TYPES = { aucun: 'Aucun', p2: '2 pans', p4: '4 pans', p1: '1 pan', plat: 'Plat' };
  const COVERS = { tuile: 'Tuile rouge', claire: 'Tuile claire', ardoise: 'Ardoise', zinc: 'Zinc' };
  const GROUNDS = { neutre: 'Neutre', pelouse: 'Pelouse', gravier: 'Gravier', sable: 'Sable' };
  const DEF = { type: 'p2', pitch: 25, over: 40, dir: 'auto', low: 'auto', cover: 'tuile' };
  const SIDES = { auto: 'Automatique', n: 'Haut du plan', s: 'Bas du plan', o: 'Gauche du plan', e: 'Droite du plan' }, OPP = { n: 's', s: 'n', o: 'e', e: 'o' };
  const lim = (v, a, b, d) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);
  function clean(r) {
    r = r && typeof r === 'object' ? r : {};
    return { type: TYPES[r.type] ? r.type : DEF.type, pitch: lim(r.pitch, 5, 60, DEF.pitch), over: lim(r.over, 0, 150, DEF.over), dir: ['auto', 'x', 'y'].includes(r.dir) ? r.dir : 'auto', low: Object.hasOwn(SIDES, r.low) ? r.low : 'auto', cover: COVERS[r.cover] ? r.cover : DEF.cover };
  }
  const inAny = (p, P) => P.some(q => G.inside(p, q));
  const ccw = P => (G.area(P) < 0 ? P.slice().reverse() : P);
  const uniq = L => L.sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > 1.5);

  // Repère calé sur le plus long mur ; null si le contour n'est pas fait d'angles droits
  function frameOf(poly) {
    let best = 0, ang = 0; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], l = G.dist(a, b); if (l > best) { best = l; ang = Math.atan2(b.y - a.y, b.x - a.x); } });
    ang = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); if (ang > Math.PI / 4) ang -= Math.PI / 2; if (Math.abs(ang) < 1e-4) ang = 0;
    const c = Math.cos(ang), s = Math.sin(ang), to = p => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c }), back = p => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
    const ok = poly.every((a, i) => { const b = poly[(i + 1) % poly.length], d = G.dirOf(to(a), to(b)); return G.dist(a, b) < 3 || Math.min(Math.abs(d.x), Math.abs(d.y)) < .03; });
    return ok ? { to, back } : null;
  }
  // Plus grands rectangles tenant dans « poly » hors de « above » (repère local)
  function maxRects(poly, above) {
    const xs = uniq([poly, ...above].flatMap(P => P.map(p => p.x))), ys = uniq([poly, ...above].flatMap(P => P.map(p => p.y))), nx = xs.length - 1, ny = ys.length - 1, on = [];
    for (let i = 0; i < nx; i++) { on.push([]); for (let j = 0; j < ny; j++) { const p = { x: (xs[i] + xs[i + 1]) / 2, y: (ys[j] + ys[j + 1]) / 2 }; on[i].push(G.inside(p, poly) && !inAny(p, above)); } }
    const full = (i, j, a, b) => { if (i < 0 || i >= nx) return false; for (let k = a; k < b; k++) if (!on[i][k]) return false; return true; }, out = [];
    for (let i = 0; i < nx; i++) {
      const ok = Array.from({ length: ny }, () => true);
      for (let e = i; e < nx; e++) {
        for (let j = 0; j < ny; j++) ok[j] = ok[j] && on[e][j];
        for (let a = 0; a < ny; a++) { if (!ok[a] || (a && ok[a - 1])) continue; let b = a; while (b < ny && ok[b]) b++; if (!full(i - 1, 0, a, b) && !full(e + 1, 0, a, b)) out.push({ x0: xs[i], x1: xs[e + 1], y0: ys[a], y1: ys[b] }); }
      }
    }
    return out.filter(r => r.x1 - r.x0 > 60 && r.y1 - r.y0 > 60);
  }
  // Part de chaque côté du rectangle collée au bâtiment plus haut
  function attach(r, above) {
    const f = (fn) => { let n = 0; for (let k = 0; k < 20; k++) if (inAny(fn((k + .5) / 20), above)) n++; return n / 20; }, X = t => r.x0 + (r.x1 - r.x0) * t, Y = t => r.y0 + (r.y1 - r.y0) * t;
    return { n: f(t => ({ x: X(t), y: r.y0 - 8 })), s: f(t => ({ x: X(t), y: r.y1 + 8 })), o: f(t => ({ x: r.x0 - 8, y: Y(t) })), e: f(t => ({ x: r.x1 + 8, y: Y(t) })) };
  }
  const plane = (up, o, t, h0) => p => h0 + t * ((p.x - o.x) * up.x + (p.y - o.y) * up.y);
  const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

  // 4 pans sur un contour convexe : chaque pan est la zone la plus proche de son bord
  function hip(P0, over, t, out) {
    const P = ccw(P0), n = P.length, E = P.map((a, i) => { const d = G.dirOf(a, P[(i + 1) % n]), nn = { x: -d.y, y: d.x }; return { d, up: nn, o: { x: a.x - nn.x * over, y: a.y - nn.y * over } }; }).filter((e, i, A) => Math.abs(G.cross(e.d, A[(i + A.length - 1) % A.length].d)) > 1e-3);
    const X = E.map((e, i) => { const q = E[(i + E.length - 1) % E.length]; return G.lineX(q.o, q.d, e.o, e.d); }); if (X.some(p => !p) || E.length < 3) return false;
    const dist = (e, p) => (p.x - e.o.x) * e.up.x + (p.y - e.o.y) * e.up.y;
    for (const e of E) {
      let Q = X.slice();
      for (const f of E) { if (f === e) continue; const g = p => dist(f, p) - dist(e, p), N = []; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], ga = g(a), gb = g(b); if (ga >= -1e-6) N.push(a); if ((ga > 1e-6 && gb < -1e-6) || (ga < -1e-6 && gb > 1e-6)) { const k = ga / (ga - gb); N.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } }); Q = N; if (Q.length < 3) break; }
      if (Q.length >= 3 && Math.abs(G.area(Q)) > 50) out.slopes.push({ poly: Q, up: e.up, h: plane(e.up, e.o, t, -over * t) });
    }
    return true;
  }
  // 2 pans ; ends : { a, b } position des deux bouts le long du faîtage, avec pignon ou non
  function gable(r, dir, over, t, clip, out) {
    const X = dir === 'x', s0 = X ? r.y0 : r.x0, s1 = X ? r.y1 : r.x1, l0 = X ? r.x0 : r.y0, l1 = X ? r.x1 : r.y1, mid = (s0 + s1) / 2, a = clip.a == null ? l0 - over : clip.a, b = clip.b == null ? l1 + over : clip.b;
    const P = (l, s) => (X ? { x: l, y: s } : { x: s, y: l }), U = v => (X ? { x: 0, y: v } : { x: v, y: 0 });
    out.slopes.push({ poly: [P(a, s0 - over), P(b, s0 - over), P(b, mid), P(a, mid)], up: U(1), h: plane(U(1), P(a, s0), t, 0) }, { poly: [P(a, s1 + over), P(b, s1 + over), P(b, mid), P(a, mid)], up: U(-1), h: plane(U(-1), P(a, s1), t, 0) });
    const pk = (s1 - s0) / 2 * t; for (const [l, c, v] of [[l0, clip.a, 1], [l1, clip.b, -1]]) if (c == null) out.ends.push({ line: [[P(l, s0), 0], [P(l, mid), pk], [P(l, s1), 0]], in: X ? { x: v, y: 0 } : { x: 0, y: v } });
  }
  // 1 pan montant vers le côté « hi » (n, s, o, e)
  function mono(r, hi, at, over, t, out) {
    const ov = k => (at[k] > .1 ? 0 : over), up = { n: { x: 0, y: -1 }, s: { x: 0, y: 1 }, o: { x: -1, y: 0 }, e: { x: 1, y: 0 } }[hi], low = { n: { x: r.x0, y: r.y1 }, s: { x: r.x0, y: r.y0 }, o: { x: r.x1, y: r.y0 }, e: { x: r.x0, y: r.y0 } }[hi];
    const span = up.x ? r.x1 - r.x0 : r.y1 - r.y0, rise = span * t, h = plane(up, low, t, 0);
    out.slopes.push({ poly: rect(r.x0 - ov('o'), r.y0 - ov('n'), r.x1 + ov('e'), r.y1 + ov('s')), up, h });
    const side = (k, a, b, inn) => { if (at[k] > .5) return; const ha = h(a), hb = h(b); out.ends.push({ line: [[a, 0], [a, ha], [b, hb], [b, 0]].filter(([, v], i) => i % 3 === 0 || v > .5), in: inn }); };
    if (up.x) { side('n', { x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: 0, y: 1 }); side('s', { x: r.x0, y: r.y1 }, { x: r.x1, y: r.y1 }, { x: 0, y: -1 }); } else { side('o', { x: r.x0, y: r.y0 }, { x: r.x0, y: r.y1 }, { x: 1, y: 0 }); side('e', { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: -1, y: 0 }); }
    if (rise > 1) ({ n: () => side('n', { x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: 0, y: 1 }), s: () => side('s', { x: r.x0, y: r.y1 }, { x: r.x1, y: r.y1 }, { x: 0, y: -1 }), o: () => side('o', { x: r.x0, y: r.y0 }, { x: r.x0, y: r.y1 }, { x: 1, y: 0 }), e: () => side('e', { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: -1, y: 0 }) })[hi]();
  }

  // polygone convexe A privé du rectangle R : morceaux convexes
  function minus(A, R) {
    const E = [[1, 0, R.x0], [-1, 0, -R.x1], [0, 1, R.y0], [0, -1, -R.y1]], out = []; let rest = A;
    const cut = (P, g) => { const N = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = g(a), v = g(b); if (u >= 0) N.push(a); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const k = u / (u - v); N.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } }); return N; };
    for (const [nx, ny, c] of E) { const g = p => p.x * nx + p.y * ny - c, o = cut(rest, p => -g(p)); if (o.length > 2 && Math.abs(G.area(o)) > 1) out.push(o); rest = cut(rest, g); if (rest.length < 3 || Math.abs(G.area(rest)) < 1) return out; }
    return out;
  }
  // nextW : contours des autres parties de la maison, pour ne pas y faire dépasser les débords
  function roofFor(outline, aboveW, opt, room = 1e9, nextW = []) {
    const out = { slopes: [], ends: [], flat: false }, poly0 = ccw(outline); if (opt.type === 'aucun') return out;
    if (opt.type === 'plat') { out.flat = true; return out; }
    const t = Math.tan(opt.pitch * Math.PI / 180), fr = frameOf(poly0);
    if (!fr) { // contour en biais : 4 pans si convexe, sinon toit plat
      const n = poly0.length, convex = poly0.every((p, i) => G.cross(G.dirOf(poly0[(i + n - 1) % n], p), G.dirOf(p, poly0[(i + 1) % n])) > -.02);
      if (!convex || aboveW.some(A => A.some(p => G.inside(p, poly0))) || !hip(poly0, opt.over, t, out)) out.flat = true; out.fallback = out.flat ? 'plat' : opt.type === 'p4' ? '' : 'p4'; return out;
    }
    const poly = poly0.map(fr.to), above = aboveW.map(P => P.map(fr.to)), all = maxRects(poly, above).map(r => ({ ...r, at: attach(r, above) }));
    const span = r => Math.min(r.x1 - r.x0, r.y1 - r.y0), len = r => Math.max(r.x1 - r.x0, r.y1 - r.y0);
    // couverture sans doublon, du corps le plus large au plus étroit
    const cover = []; for (const r of all.slice().sort((a, b) => span(b) - span(a) || len(b) - len(a))) {
      let fresh = false; for (let i = 0; i < 12 && !fresh; i++) for (let j = 0; j < 12 && !fresh; j++) { const p = { x: r.x0 + (r.x1 - r.x0) * (i + .5) / 12, y: r.y0 + (r.y1 - r.y0) * (j + .5) / 12 }; fresh = !cover.some(c => p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1); } if (fresh) cover.push(r);
    }
    const low = r => Math.max(r.at.n, r.at.s, r.at.o, r.at.e) >= .3, done = [];
    for (const r of cover) if (low(r)) { const hi = Object.entries(r.at).sort((a, b) => b[1] - a[1])[0][0], sp = hi === 'n' || hi === 's' ? r.y1 - r.y0 : r.x1 - r.x0; mono(r, hi, r.at, opt.over, Math.min(t, room / sp), out); }
    if (opt.type === 'p4') { for (const r of all) if (!low(r)) hip(rect(r.x0, r.y0, r.x1, r.y1), opt.over, t, out); } else for (const r of cover) {
      if (low(r)) continue; const w = r.x1 - r.x0, d = r.y1 - r.y0, dir = opt.dir !== 'auto' ? opt.dir : w >= d ? 'x' : 'y';
      if (opt.type === 'p1') { const near = opt.low === 'auto' && nextW.length ? Object.entries(attach(r, nextW.map(P => P.map(fr.to)))).sort((a, b) => b[1] - a[1])[0] : null; // par défaut, la pente s'éloigne de la partie voisine
        mono(r, OPP[opt.low] || (near && near[1] >= .3 ? near[0] : dir === 'x' ? 'n' : 'o'), { n: 0, s: 0, o: 0, e: 0 }, opt.over, t, out); continue; }
      const c = {}; for (const m of done) { // une aile s'arrête au faîtage du corps principal
        if (m.dir === dir) continue;
        if (dir === 'x' && r.y0 >= m.y0 - 2 && r.y1 <= m.y1 + 2) { const k = (m.x0 + m.x1) / 2; if (r.x0 >= m.x0 - 2 && r.x0 < m.x1) c.a = k; if (r.x1 <= m.x1 + 2 && r.x1 > m.x0) c.b = k; }
        if (dir === 'y' && r.x0 >= m.x0 - 2 && r.x1 <= m.x1 + 2) { const k = (m.y0 + m.y1) / 2; if (r.y0 >= m.y0 - 2 && r.y0 < m.y1) c.a = k; if (r.y1 <= m.y1 + 2 && r.y1 > m.y0) c.b = k; }
      }
      if (c.a != null && c.a === c.b) continue; gable(r, dir, opt.over, t, c, out); done.push({ ...r, dir });
    }
    for (const N of nextW) if (frameOf(ccw(N))) for (const R of maxRects(ccw(N).map(fr.to), [poly])) out.slopes = out.slopes.flatMap(s => minus(s.poly, R).map(p => ({ ...s, poly: p })));
    for (const s of out.slopes) { const h = s.h; s.poly = s.poly.map(fr.back); s.up = fr.back(s.up); s.h = p => h(fr.to(p)); }
    for (const e of out.ends) { e.line = e.line.map(([p, h]) => [fr.back(p), h]); e.in = fr.back(e.in); }
    return out;
  }
  // hauteur du dessus de la charpente au point p (null hors du toit)
  function heightAt(R, p) { let m = null; for (const s of R.slopes) if (G.inside(p, s.poly)) { const h = s.h(p); if (m == null || h > m) m = h; } return m; }
  root.Roof = { SIDES, TYPES, COVERS, GROUNDS, DEF, clean, roofFor, heightAt, maxRects, hip, frameOf, attach };
})(typeof window !== 'undefined' ? window : globalThis);
