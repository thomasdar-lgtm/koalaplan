// Géométrie du plan. Toutes les longueurs sont en centimètres.
(function (root) {
  const r1 = v => Math.round(v * 10) / 10;
  const key = p => r1(p.x).toFixed(1) + ',' + r1(p.y).toFixed(1);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const len = w => dist(w.a, w.b);
  function dirOf(a, b) { const l = dist(a, b) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; }
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const dot = (a, b) => a.x * b.x + a.y * b.y;

  // demi-épaisseur du côté s (+1 : côté de la normale (-dy, dx), -1 : l'autre)
  const half = (w, s) => w.t / 2 + s * (w.off || 0);

  function project(p, a, b) {
    const l = dist(a, b), d = dirOf(a, b);
    const s = (p.x - a.x) * d.x + (p.y - a.y) * d.y;
    const c = Math.max(0, Math.min(l, s));
    const q = { x: a.x + d.x * c, y: a.y + d.y * c };
    return { s, c, q, d: dist(p, q) };
  }
  // intersection des droites (p,d) et (q,e)
  function lineX(p, d, q, e) {
    const k = cross(d, e);
    if (Math.abs(k) < 0.03) return null;
    const t = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / k;
    return { x: p.x + d.x * t, y: p.y + d.y * t };
  }
  function area(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  }
  function inside(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function edgeDist(p, poly) {
    let m = Infinity;
    for (let i = 0; i < poly.length; i++) m = Math.min(m, project(p, poly[i], poly[(i + 1) % poly.length]).d);
    return m;
  }

  // Contours des murs avec angles joints proprement
  function wallPolys(walls) {
    const nodes = new Map(), out = new Map(), fills = [];
    for (const w of walls) {
      if (len(w) < 0.5) continue;
      out.set(w.id, {});
      for (const end of ['a', 'b']) {
        const P = w[end], Q = w[end === 'a' ? 'b' : 'a'], d = dirOf(P, Q), k = key(P);
        if (!nodes.has(k)) nodes.set(k, []);
        nodes.get(k).push({ w, end, P, d, hp: half(w, end === 'a' ? 1 : -1), hm: half(w, end === 'a' ? -1 : 1), ang: Math.atan2(d.y, d.x) });
      }
    }
    for (const L of nodes.values()) {
      L.sort((m, n) => m.ang - n.ang);
      const pts = [];
      for (let i = 0; i < L.length; i++) {
        const A = L[i], B = L[(i + 1) % L.length], P = A.P;
        const pa = { x: P.x - A.d.y * A.hp, y: P.y + A.d.x * A.hp };
        const pb = { x: P.x + B.d.y * B.hm, y: P.y - B.d.x * B.hm };
        let X = L.length > 1 ? lineX(pa, A.d, pb, B.d) : null;
        if (X && dist(X, P) > 5 * Math.max(Math.abs(A.hp), Math.abs(B.hm), 4)) X = null;
        out.get(A.w.id)[A.end + '+'] = X || pa;
        out.get(B.w.id)[B.end + '-'] = X || pb;
        pts.push(X || pa); if (!X) pts.push(pb);
      }
      if (L.length > 1) { pts.ws = L.map(n => n.w); fills.push(pts); }
    }
    const polys = new Map();
    for (const [id, o] of out) polys.set(id, [o['a-'], o['a+'], o['b-'], o['b+']]);
    return { polys, fills };
  }

  // Décale un contour vers sa gauche, de la demi-épaisseur de chaque mur
  function offsetFace(face) {
    const pts = [], n = face.length;
    for (let i = 0; i < n; i++) {
      const E = face[(i + n - 1) % n], F = face[i], P = F.p;
      const p1 = { x: P.x - E.d.y * E.h, y: P.y + E.d.x * E.h };
      const p2 = { x: P.x - F.d.y * F.h, y: P.y + F.d.x * F.h };
      const X = lineX(p1, E.d, p2, F.d);
      if (X) pts.push(X); else { pts.push(p1); if (dist(p1, p2) > 0.2) pts.push(p2); }
    }
    let go = true;
    while (go && pts.length > 3) {
      go = false;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
        if (dist(a, b) < 0.2 || Math.abs(cross(dirOf(a, b), dirOf(b, c))) < 0.002 && dot(dirOf(a, b), dirOf(b, c)) > 0) { pts.splice(i, 1); go = true; break; }
      }
    }
    return pts;
  }

  // Détecte les pièces fermées et les contours extérieurs
  function findRooms(walls) {
    const nodes = [], TOL = 1;
    const nodeAt = p => {
      for (let i = 0; i < nodes.length; i++) if (Math.abs(nodes[i].x - p.x) < TOL && Math.abs(nodes[i].y - p.y) < TOL) return i;
      nodes.push({ x: p.x, y: p.y }); return nodes.length - 1;
    };
    const ws = walls.filter(w => len(w) >= 1), edges = new Map();
    for (const w of ws) {
      const l = len(w), d = dirOf(w.a, w.b), cut = [0, l];
      for (const o of ws) {
        if (o === w) continue;
        for (const P of [o.a, o.b]) { const pr = project(P, w.a, w.b); if (pr.d < TOL) cut.push(pr.c); }
        const X = lineX(w.a, d, o.a, dirOf(o.a, o.b));
        if (X && project(X, w.a, w.b).d < TOL && project(X, o.a, o.b).d < TOL) cut.push(project(X, w.a, w.b).c);
      }
      cut.sort((m, n) => m - n);
      let prev = nodeAt(w.a);
      for (const s of cut) {
        const cur = nodeAt({ x: w.a.x + d.x * s, y: w.a.y + d.y * s });
        if (cur !== prev) {
          const k = Math.min(cur, prev) + '_' + Math.max(cur, prev);
          if (!edges.has(k) || edges.get(k).t < w.t) edges.set(k, { u: prev, v: cur, t: w.t, hl: half(w, 1), hr: half(w, -1) });
          prev = cur;
        }
      }
    }
    // retire les bouts de murs qui ne ferment rien
    let E = [...edges.values()], changed = true;
    while (changed) {
      const deg = new Map();
      for (const e of E) { deg.set(e.u, (deg.get(e.u) || 0) + 1); deg.set(e.v, (deg.get(e.v) || 0) + 1); }
      const keep = E.filter(e => deg.get(e.u) > 1 && deg.get(e.v) > 1);
      changed = keep.length !== E.length; E = keep;
    }
    const outE = new Map();
    const add = (u, v, h) => {
      if (!outE.has(u)) outE.set(u, []);
      const d = dirOf(nodes[u], nodes[v]);
      outE.get(u).push({ u, v, h, d, p: nodes[u], ang: Math.atan2(d.y, d.x), used: false });
    };
    for (const e of E) { add(e.u, e.v, e.hl); add(e.v, e.u, e.hr); }
    for (const L of outE.values()) L.sort((m, n) => m.ang - n.ang);
    const pos = [], neg = [];
    for (const L of outE.values()) for (const st of L) {
      if (st.used) continue;
      const f = []; let h = st;
      while (!h.used) {
        h.used = true; f.push(h);
        const M = outE.get(h.v), i = M.findIndex(x => x.v === h.u);
        h = M[(i + M.length - 1) % M.length];
      }
      const axis = f.map(x => x.p), a = area(axis);
      if (Math.abs(a) < 100) continue;
      (a > 0 ? pos : neg).push({ f, axis, a, poly: offsetFace(f), ids: new Set(f.map(x => x.u)) });
    }
    const rooms = pos.map(p => ({ poly: p.poly, holes: [], axis: p.axis, a: p.a, ids: p.ids, area: Math.max(0, area(p.poly)) }));
    const outlines = [];
    for (const n of neg) {
      const host = rooms.filter(r => !n.f.some(x => r.ids.has(x.u)) && inside(n.axis[0], r.axis)).sort((x, y) => x.a - y.a)[0];
      if (host) { host.holes.push(n.poly); host.area -= Math.abs(area(n.poly)); } else outlines.push(n.poly);
    }
    for (const r of rooms) r.label = labelPoint(r);
    return { rooms: rooms.filter(r => r.area > 1000), outlines };
  }

  function labelPoint(r) {
    const all = [r.poly, ...r.holes];
    const score = p => inside(p, r.poly) && !r.holes.some(h => inside(p, h)) ? Math.min(...all.map(q => edgeDist(p, q))) : -1;
    let cx = 0, cy = 0, A = 0;
    r.poly.forEach((p, i) => { const q = r.poly[(i + 1) % r.poly.length], k = p.x * q.y - q.x * p.y; A += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k; });
    const c = { x: cx / (3 * A), y: cy / (3 * A) };
    const xs = r.poly.map(p => p.x), ys = r.poly.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    let best = c, bs = score(c);
    if (bs > 60) return c;
    for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
      const p = { x: x0 + (x1 - x0) * i / 24, y: y0 + (y1 - y0) * j / 24 }, s = score(p);
      if (s > bs + 2) { bs = s; best = p; }
    }
    return best;
  }

  // Portions de [a,b] qui ne recouvrent aucun mur existant
  function uncovered(walls, a, b) {
    const l = dist(a, b), d = dirOf(a, b);
    let free = [[0, l]];
    for (const w of walls) {
      const s1 = (w.a.x - a.x) * d.x + (w.a.y - a.y) * d.y, s2 = (w.b.x - a.x) * d.x + (w.b.y - a.y) * d.y;
      const o1 = Math.abs(cross(d, { x: w.a.x - a.x, y: w.a.y - a.y })), o2 = Math.abs(cross(d, { x: w.b.x - a.x, y: w.b.y - a.y }));
      if (o1 > 1 || o2 > 1) continue;
      const lo = Math.min(s1, s2), hi = Math.max(s1, s2), next = [];
      for (const [m, n] of free) { if (hi <= m || lo >= n) { next.push([m, n]); continue; } if (lo > m) next.push([m, lo]); if (hi < n) next.push([hi, n]); }
      free = next;
    }
    return free.filter(([m, n]) => n - m > 1).map(([m, n]) => [m, n].map(s => ({ x: r1(a.x + d.x * s), y: r1(a.y + d.y * s) })));
  }

  root.Geo = { half, r1, key, dist, len, dirOf, cross, dot, project, lineX, area, inside, edgeDist, wallPolys, findRooms, uncovered };
})(typeof window !== 'undefined' ? window : globalThis);
