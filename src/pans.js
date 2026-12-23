'use strict';
/* Toits posés sur le plan. Chaque toit est un rectangle { x, y, w, h, rot, type, pitch, z, r, over, cover, fit } en cm :
   faîtage le long de w ; z = hauteur du faîtage (2 pans, 1 pan) ou de l'égout (4 pans, plat), depuis le sol ; r = décalage du faîtage.
   Tirer un bord prolonge le pan dans le même plan. Les raccords entre toits sont calculés : le plus haut l'emporte. */
(function (root) {
  const G = root.Geo, Roof = root.Roof, EPS = 1e-6;
  /* ----- Polygones ----- */
  // partie de P où g(p) ≥ 0, g affine
  function half(P, g) { const N = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = g(a), v = g(b); if (u >= -EPS) N.push(a); if ((u > EPS && v < -EPS) || (u < -EPS && v > EPS)) { const k = u / (u - v); N.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } } return N.length > 2 && Math.abs(G.area(N)) > .5 ? N : null; }
  const ccw = P => (G.area(P) < 0 ? P.slice().reverse() : P);
  const sides = Q => ccw(Q).map((a, i, A) => { const b = A[(i + 1) % A.length], l = G.dist(a, b); if (l < .01) return null; const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; return p => (p.x - a.x) * nx + (p.y - a.y) * ny; }).filter(Boolean);
  const inter = (P, Q) => { for (const g of sides(Q)) { P = half(P, g); if (!P) return null; } return P; };
  // P privé du convexe Q, en morceaux convexes
  function minus(P, Q) { const out = []; let rest = P; for (const g of sides(Q)) { const o = half(rest, p => -g(p)); if (o) out.push(o); rest = half(rest, g); if (!rest) break; } return rest ? out : [P]; }
  const minusAll = (L, Q) => L.flatMap(P => (inter(P, Q) ? minus(P, Q) : [P]));
  function triangles(P0) {
    const P = ccw(P0).filter((a, i, A) => G.dist(a, A[(i + 1) % A.length]) > .01), out = [], ix = P.map((_, i) => i); let guard = 0;
    while (ix.length > 3 && guard++ < 2000) { let cut = false; for (let i = 0; i < ix.length; i++) { const a = P[ix[(i + ix.length - 1) % ix.length]], b = P[ix[i]], c = P[ix[(i + 1) % ix.length]], k = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); if (Math.abs(k) < 1e-6) { ix.splice(i, 1); cut = true; break; } if (k < 0) continue; const S = sides([a, b, c]); if (ix.some(j => P[j] !== a && P[j] !== b && P[j] !== c && S.every(g => g(P[j]) > 1e-4))) continue; out.push([a, b, c]); ix.splice(i, 1); cut = true; break; } if (!cut) break; }
    if (ix.length === 3) out.push(ix.map(i => P[i])); return out.filter(t => Math.abs(G.area(t)) > .01);
  }
  // contour écarté vers le dehors
  function grow(P0, k) { const P = ccw(P0), n = P.length; if (!k) return P; return P.map((p, i) => { const d = G.dirOf(P[(i + n - 1) % n], p), e = G.dirOf(p, P[(i + 1) % n]), X = G.lineX({ x: p.x + d.y * k, y: p.y - d.x * k }, d, { x: p.x + e.y * k, y: p.y - e.x * k }, e); return X && G.dist(X, p) < 4 * k ? X : { x: p.x + (d.y + e.y) / 2 * k, y: p.y - (d.x + e.x) / 2 * k }; }); }

  /* ----- Un toit ----- */
  const num = (v, a, b, d) => (v != null && Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d), TYPES = { p2: '2 pans', p1: '1 pan', p4: '4 pans', plat: 'Plat' };
  function clean(o) { if (!o || typeof o !== 'object') return null; const t = Object.hasOwn(TYPES, o.type) ? o.type : 'p2', h = num(o.h, 30, 1e5, 400); return { x: num(o.x, -1e6, 1e6, 0), y: num(o.y, -1e6, 1e6, 0), w: num(o.w, 30, 1e5, 400), h, rot: ((num(o.rot, -3600, 3600, 0) % 360) + 360) % 360, type: t, pitch: num(o.pitch, 3, 70, 25), z: num(o.z, 0, 5000, 300), r: t === 'p2' ? num(o.r, -h / 2, h / 2, 0) : 0, over: num(o.over, 0, 150, 40), cover: Object.hasOwn(Roof.COVERS, o.cover) ? o.cover : 'tuile', ...(o.fit ? { fit: true } : {}) }; }
  const tan = o => (o.type === 'plat' ? 0 : Math.tan(o.pitch * Math.PI / 180));
  const axes = o => { const a = o.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { u: { x: c, y: s }, v: { x: -s, y: c }, at: (i, j) => ({ x: o.x + c * i - s * j, y: o.y + s * i + c * j }), loc: p => ({ x: (p.x - o.x) * c + (p.y - o.y) * s, y: -(p.x - o.x) * s + (p.y - o.y) * c }) }; };
  // hauteurs utiles : égout de chaque côté (haut puis bas du rectangle) et point le plus haut
  function heights(o) { const t = tan(o); if (o.type === 'p2') return { a: o.z - t * (o.r + o.h / 2), b: o.z - t * (o.h / 2 - o.r), top: o.z }; if (o.type === 'p1') return { a: o.z, b: o.z - t * o.h, top: o.z }; if (o.type === 'p4') return { a: o.z, b: o.z, top: o.z + t * Math.min(o.w, o.h) / 2 }; return { a: o.z, b: o.z, top: o.z }; }
  const eave = o => { const h = heights(o); return o.type === 'p2' ? Math.max(h.a, h.b) : h.b; };
  const setEave = (o, e) => { o.z = Math.max(0, Math.min(5000, o.z + e - eave(o))); };
  // change la pente ou la forme en gardant la hauteur d'égout
  function change(o, ch) { const e = eave(o); Object.assign(o, ch); if (o.type !== 'p2') o.r = 0; setEave(o, e); return o; }
  function slopes(o) {
    const A = axes(o), t = tan(o), W = o.w / 2, H = o.h / 2, k = o.over, R = (i0, j0, i1, j1) => [A.at(i0, j0), A.at(i1, j0), A.at(i1, j1), A.at(i0, j1)], out = [];
    if (o.type === 'plat') return [{ poly: R(-W - k, -H - k, W + k, H + k), core: R(-W, -H, W, H), up: A.v, h: () => o.z }];
    if (o.type === 'p4') { const q = { slopes: [] }; Roof.hip(R(-W, -H, W, H), k, t, q); return q.slopes.map(s => ({ poly: s.poly, core: inter(s.poly, R(-W, -H, W, H)), up: s.up, h: p => o.z + s.h(p) })).filter(s => s.core); }
    if (o.type === 'p1') return [{ poly: R(-W - k, -H - k, W + k, H + k), core: R(-W, -H, W, H), up: { x: -A.v.x, y: -A.v.y }, h: p => o.z - t * (A.loc(p).y + H) }];
    if (o.r > -H + 1) out.push({ poly: R(-W - k, -H - k, W + k, o.r), core: R(-W, -H, W, o.r), up: A.v, h: p => o.z - t * (o.r - A.loc(p).y) });
    if (o.r < H - 1) out.push({ poly: R(-W - k, o.r, W + k, H + k), core: R(-W, o.r, W, H), up: { x: -A.v.x, y: -A.v.y }, h: p => o.z - t * (A.loc(p).y - o.r) }); return out;
  }
  /* ----- Raccords -----
     lv : par niveau { outs: contours, z0: sol, z1: haut des murs }. Rend les morceaux visibles { poly, h, up, k } */
  function resolve(L, lv = []) {
    const S = L.map((o, k) => slopes(o).map(s => ({ ...s, k }))), outs = lv.flatMap(v => v.outs), out = [], ups = lv.slice(1).map(v => ({ z: v.z1, T: v.outs.flatMap(triangles) }));
    S.forEach((own, k) => {
      const skip = ups.map(u => { let m = -1; for (const s of own) for (const t of u.T) { const q = inter(s.core, t); if (q) for (const p of q) m = Math.max(m, s.h(p)); } return m > u.z - 5; });
      for (const s of own) {
        let P = [s.poly]; if (L[k].fit && outs.length) { const inn = []; for (const o of outs) for (const t of triangles(grow(o, L[k].over))) { for (const p of P) { const q = inter(p, t); if (q) inn.push(q); } P = minusAll(P, t); } P = inn; }
        for (const T of S) for (const t of T) { if (t.k === k) continue; const q = half(t.core, p => t.h(p) - s.h(p) + (t.k < k ? .05 : -.05)); if (!q) continue; P = minusAll(P, q); const c = inter(q, s.core); if (c) for (const z of shadowOf(L[k], c)) P = minusAll(P, z); }
        ups.forEach((u, i) => { if (!skip[i]) for (const t of u.T) { const q = half(t, p => u.z - s.h(p)); if (q) P = minusAll(P, q); } });
        for (const poly of P) if (Math.abs(G.area(poly)) > 30) out.push({ poly, h: s.h, up: s.up, k, core: s.core });
      }
    });
    // débords : deux avancées visibles presque à la même hauteur ne se chevauchent pas, la plus haute reste
    return out.flatMap((s, i) => { const O = []; out.forEach((t, j) => { if (t.k === s.k) return; let q = half(t.poly, p => t.h(p) - s.h(p) + (j < i ? .05 : -.05)); q = q && half(q, p => 35 - t.h(p) + s.h(p)); if (q) O.push(q); }); if (!O.length) return [s]; const C = inter(s.poly, s.core); let E = minusAll([s.poly], s.core); for (const q of O) E = minusAll(E, q); return [...(C ? [C] : []), ...E].filter(p => Math.abs(G.area(p)) > 30).map(poly => ({ ...s, poly })); });
  }
  // débord situé devant une partie cachée q du toit o : caché lui aussi
  function shadowOf(o, q) {
    const A = axes(o), L = q.map(A.loc), W = o.w / 2, H = o.h / 2, k = o.over + 1, out = [], R = (a, b, c, d) => out.push([A.at(a, b), A.at(c, b), A.at(c, d), A.at(a, d)]); if (!o.over || Math.abs(G.area(q)) / q.reduce((l, a, i) => l + G.dist(a, q[(i + 1) % q.length]), 0) < 1.5) return out; // simple contact au bord : rien n'est caché
    for (const [ax, lim, oth, ot] of [['x', W, 'y', H], ['x', -W, 'y', H], ['y', H, 'x', W], ['y', -H, 'x', W]]) { const V = L.filter(p => Math.abs(p[ax] - lim) < .6).map(p => p[oth]); if (V.length < 2) continue; let a = Math.min(...V), b = Math.max(...V); if (b - a < 1) continue; if (a < -ot + .6) a -= k; if (b > ot - .6) b += k; const e = lim + Math.sign(lim) * k; if (ax === 'x') R(Math.min(lim, e), a, Math.max(lim, e), b); else R(a, Math.min(lim, e), b, Math.max(lim, e)); }
    return out;
  }
  const at = (pieces, p) => { let m = null; for (const q of pieces) if (G.inside(p, q.poly)) { const h = q.h(p); if (m == null || h > m) m = h; } return m; };

  /* ----- Toit automatique : une partie de la maison → des rectangles ----- */
  function auto(P0, above, opt, z, room, next) {
    if (opt.type === 'aucun') return []; const P = ccw(P0), fr = Roof.frameOf(P), base = { pitch: opt.pitch, over: opt.over, cover: opt.cover }, t = Math.tan(opt.pitch * Math.PI / 180);
    const ang = (() => { let b = 0, a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = G.dist(p, q); if (l > b) { b = l; a = Math.atan2(q.y - p.y, q.x - p.x); } }); a = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); if (a > Math.PI / 4) a -= Math.PI / 2; return Math.abs(a) < 1e-4 ? 0 : a; })(), c = Math.cos(ang), s = Math.sin(ang), to = p => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c }), back = p => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
    const Q = P.map(to), A = above.map(p => p.map(to)), N = next.map(p => p.map(to));
    let rects = fr ? Roof.maxRects(Q, A) : []; const fit = !rects.length; if (fit) { const xs = Q.map(p => p.x), ys = Q.map(p => p.y); rects = [{ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }]; }
    const span = r => Math.min(r.x1 - r.x0, r.y1 - r.y0), len = r => Math.max(r.x1 - r.x0, r.y1 - r.y0), cover = []; for (const r of rects.slice().sort((a, b) => span(b) - span(a) || len(b) - len(a))) { if (cover.reduce((L, k) => minusAll(L, [{ x: k.x0, y: k.y0 }, { x: k.x1, y: k.y0 }, { x: k.x1, y: k.y1 }, { x: k.x0, y: k.y1 }]), [[{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }]]).some(p => Math.abs(G.area(p)) > 100)) cover.push(r); }
    // rectangle du repère local → toit ; dir : sens du faîtage, hi : côté haut d'un toit à 1 pan
    const mk = (r, type, dir, hi, more = {}) => { const m = back({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }), w = r.x1 - r.x0, h = r.y1 - r.y0, q = type === 'p1' ? { n: 0, e: 90, s: 180, o: 270 }[hi] : dir === 'y' ? 90 : 0, o = { x: m.x, y: m.y, w: q % 180 ? h : w, h: q % 180 ? w : h, rot: (q + ang * 180 / Math.PI + 360) % 360, type, z, r: 0, ...base, ...more, ...(fit ? { fit: true } : {}) }; setEave(o, z); return clean(o); };
    const out = [], done = [], OPP = { n: 's', s: 'n', o: 'e', e: 'o' };
    for (const r of cover) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0, up = Roof.attach(r, A), hi = Object.entries(up).sort((a, b) => b[1] - a[1])[0], dir = opt.dir !== 'auto' ? opt.dir : w >= h ? 'x' : 'y'; if (opt.type === 'plat') { out.push(mk(r, 'plat', 'x')); continue; }
      if (hi[1] >= .3) { const sp = hi[0] === 'n' || hi[0] === 's' ? h : w; out.push(mk(r, 'p1', 0, hi[0], { pitch: Math.max(3, Math.min(opt.pitch, Math.atan(room / sp) * 180 / Math.PI)) })); continue; }
      if (opt.type === 'p4') { out.push(mk(r, 'p4', dir)); continue; }
      if (opt.type === 'p1') { const nb = opt.low === 'auto' && N.length ? Object.entries(Roof.attach(r, N)).sort((a, b) => b[1] - a[1])[0] : null; out.push(mk(r, 'p1', 0, OPP[opt.low] || (nb && nb[1] >= .3 ? nb[0] : dir === 'x' ? 'n' : 'o'))); continue; }
      // même sens et chevauchement : on prolonge le toit déjà posé plutôt que d'ajouter un faîtage à côté
      const X = dir === 'x', b0 = X ? r.y0 : r.x0, b1 = X ? r.y1 : r.x1, m = done.find(m => m.dir === dir && m.c > b0 + 60 && m.c < b1 - 60 && (X ? r.x0 < m.x1 + 2 && r.x1 > m.x0 - 2 : r.y0 < m.y1 + 2 && r.y1 > m.y0 - 2) && t * Math.max(m.s0 - b0, b1 - m.s1) <= 60);
      // une aile s'arrête au faîtage du corps principal qu'elle rejoint
      const cr = { ...r }, [l0, l1] = X ? ['x0', 'x1'] : ['y0', 'y1']; let gone = false; for (const k of done) { if (k.dir === dir) continue; const [q0, q1, e0, e1] = X ? [k.y0, k.y1, k.x0, k.x1] : [k.x0, k.x1, k.y0, k.y1]; if (b0 < q0 - 2 || b1 > q1 + 2) continue; if (r[l0] >= e0 - 2 && r[l0] < e1) cr[l0] = Math.max(cr[l0], k.c); if (r[l1] <= e1 + 2 && r[l1] > e0) cr[l1] = Math.min(cr[l1], k.c); if (cr[l1] - cr[l0] < 30) gone = true; } if (gone) continue;
      const o = mk(cr, 'p2', dir); if (m) { const v = m.c - (b0 + b1) / 2; o.r = X ? v : -v; o.z = m.z; done.push({ ...r, dir, c: m.c, z: m.z, s0: m.s0, s1: m.s1 }); } else done.push({ ...r, dir, c: (b0 + b1) / 2, z: o.z, s0: b0, s1: b1 }); out.push(o);
    }
    return out;
  }
  root.PansGeo = { TYPES, half, inter, minus, minusAll, triangles, grow, sides, clean, axes, heights, eave, setEave, change, slopes, resolve, at, auto };
})(typeof window !== 'undefined' ? window : globalThis);
