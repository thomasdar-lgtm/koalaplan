'use strict';
/* Outil « Toit » : dessine et règle les toits sur le plan (doc.toits). Sans doc.toits, le toit est automatique. */
const Toits = (() => {
  const PG = window.PansGeo; let id = -1, adding = false, memo = null; const cm = v => met(v) + ' m';
  // niveaux de la maison : contours, sol et haut des murs
  function floorsInfo() { let z = 0; return levels().map((_, i) => withLevel(i, () => { const H = roomH(), o = { outs: geo().outlines, z0: z, z1: z + H, cov: roofParts() }; z += H + SLAB; return o; })); }
  function autoList() {
    const key = lastSnap; if (memo && memo.key === key) return memo.L; const F = floorsInfo(), RF = [Roof.clean(doc.roof), ...(doc.roofs || []).map(Roof.clean)], L = [];
    F.forEach((f, i) => { const up = F[i + 1], above = up ? up.outs : [], room = up ? Math.min(150, up.z1 - up.z0 - 60) : 1e9; for (const c of f.cov) if (!above.length || PG.triangles(c.P).some(t => above.reduce((A, o) => PG.triangles(o).reduce(PG.minusAll, A), [t]).some(p => Math.abs(G.area(p)) > 2000))) L.push(...PG.auto(c.P, above, RF[c.k], f.z0 + c.top, room, c.next.filter(n => n.top > c.top - 40).map(n => n.P))); });
    memo = { key, L }; return L;
  }
  const custom = () => Array.isArray(doc.toits), list = () => (custom() ? doc.toits : autoList()), info = () => floorsInfo(), cur = () => list()[id] || null;
  const own = () => { if (!custom()) doc.toits = autoList().map(o => ({ ...o })); return doc.toits; }; // au premier changement, le toit automatique devient modifiable
  const reset = () => { id = -1; adding = false; };

  /* ----- Dessin ----- */
  function svg() {
    if (tool !== 'toit') return ''; const k = view.k, lw = 2 / k, r = $('#cv').getBoundingClientRect(), L = list(), txt = (p, t, b) => `<text x="${n1(p.x)}" y="${n1(p.y)}" text-anchor="middle" font-size="${n1((b ? 13 : 12) / k)}" font-weight="${b ? 700 : 500}" fill="#7a2e12" stroke="#fff" stroke-width="${n1(3.5 / k)}" paint-order="stroke" style="font-family:Inter,sans-serif">${t}</text>`;
    let s = `<rect x="${view.x}" y="${view.y}" width="${r.width / k}" height="${r.height / k}" fill="#fff" fill-opacity=".5"/>`;
    for (const v of info().slice(1)) for (const o of v.outs) s += `<path d="${path(o)}" fill="none" stroke="#64748b" stroke-width="${1.5 / k}" stroke-dasharray="${8 / k} ${5 / k}"/>`; // contour des étages
    L.forEach((o, i) => {
      const on = i === id, S = PG.slopes(o), A = PG.axes(o), W = o.w / 2, H = o.h / 2, R = [A.at(-W, -H), A.at(W, -H), A.at(W, H), A.at(-W, H)], c = on ? '#c2410c' : '#d97757';
      for (const q of S) s += `<path d="${path(q.poly)}" fill="#e8743b" fill-opacity="${on ? .26 : .13}" stroke="${c}" stroke-width="${(on ? 1.6 : 1) / k}" stroke-linejoin="round"/>`;
      s += `<path d="${path(R)}" fill="none" stroke="${c}" stroke-width="${lw * (on ? 1.3 : .8)}" stroke-dasharray="${on ? '' : `${7 / k} ${4 / k}`}"/>`;
      if (o.type !== 'plat') for (const q of S) { let x = 0, y = 0; for (const p of q.core) { x += p.x / q.core.length; y += p.y / q.core.length; } const a = Math.min(26 / k, 70), t = { x: x - q.up.x * a, y: y - q.up.y * a }, n = { x: -q.up.y, y: q.up.x }, m = 6 / k; s += `<path d="M${n1(x + q.up.x * a)} ${n1(y + q.up.y * a)}L${n1(t.x)} ${n1(t.y)}M${n1(t.x + (q.up.x + n.x) * m)} ${n1(t.y + (q.up.y + n.y) * m)}L${n1(t.x)} ${n1(t.y)}L${n1(t.x + (q.up.x - n.x) * m)} ${n1(t.y + (q.up.y - n.y) * m)}" fill="none" stroke="${c}" stroke-width="${1.6 / k}"/>`; } // sens de l'eau
      if (o.type === 'p2') { const a = A.at(-W, o.r), b = A.at(W, o.r); s += `<line x1="${n1(a.x)}" y1="${n1(a.y)}" x2="${n1(b.x)}" y2="${n1(b.y)}" stroke="${c}" stroke-width="${3 / k}"/>`; }
    });
    const o = cur(); if (o) {
      const A = PG.axes(o), W = o.w / 2, H = o.h / 2, h = PG.heights(o), rot = A.at(0, -H - o.over - 34 / k), top = A.at(0, -H); s += `<line x1="${top.x}" y1="${top.y}" x2="${rot.x}" y2="${rot.y}" stroke="${SEL}" stroke-width="${lw}"/>` + [['n', 0, -H], ['s', 0, H], ['o', -W, 0], ['e', W, 0]].map(([d, i, j]) => handle(A.at(i, j), d)).join('') + handle(rot, 'rot');
      if (o.type === 'p2' || o.type === 'p1') { const f = 20 / k; s += txt(A.at(W * .55, -H + f), cm(h.a)) + txt(A.at(W * .55, H - f), cm(h.b)); if (o.type === 'p2') s += txt(A.at(-W * .5, o.r), 'Faîtage ' + cm(o.z), true); }
    }
    return s;
  }
  /* ----- Souris et doigt ----- */
  const hit = p => { let b = -1, a = 1e12; list().forEach((o, i) => { const q = PG.axes(o).loc(p); if (Math.abs(q.x) < o.w / 2 && Math.abs(q.y) < o.h / 2 && o.w * o.h < a) { a = o.w * o.h; b = i; } }); return b; };
  // un bord vient se caler sur les murs, les autres toits ou leur faîtage
  function lines(o, ax) { const A = PG.axes(o), P = [...info().flatMap(v => v.outs.flat())]; for (const q of list()) if (q !== o) { const B = PG.axes(q), W = q.w / 2, H = q.h / 2; P.push(B.at(-W, -H), B.at(W, -H), B.at(W, H), B.at(-W, H)); if (q.type === 'p2') P.push(B.at(-W, q.r), B.at(W, q.r)); } return P.map(p => ({ x: p.x * A[ax].x + p.y * A[ax].y })).map(p => p.x); }
  const near = (v, L) => { let b = null, d = (touchUI ? 14 : 9) / view.k; if (!shift) for (const x of L) if (Math.abs(x - v) < d) { d = Math.abs(x - v); b = x; } return b; };
  function down(p, h) {
    if (adding) { add(p); return null; } const o = cur(); if (h && o) { const L = own(); return { mode: 'toit', h, o: L[id], o0: { ...L[id] }, p0: p }; }
    const i = hit(p); id = i; if (i < 0) return { mode: 'pan' }; return { mode: 'toit', h: 'move', i, o0: { ...list()[i] }, p0: p };
  }
  function drag(d, p) {
    if (!d.o) d.o = own()[d.i]; const { o, o0, h } = d, A = PG.axes(o0), dx = p.x - d.p0.x, dy = p.y - d.p0.y, U = A.u, V = A.v, R5 = v => (shift ? Math.round(v) : Math.round(v / 5) * 5);
    if (h === 'rot') { let a = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI + 90; a = shift ? Math.round(a) : Math.round(a / 15) * 15; o.rot = (a + 720) % 360; return; }
    if (h === 'move') { let i = R5(dx * U.x + dy * U.y), j = R5(dx * V.x + dy * V.y); const cu = o0.x * U.x + o0.y * U.y, cv = o0.x * V.x + o0.y * V.y, best = (c, m, L, X) => { let r = m, e = 1e9; for (const x of X) { const n = near(c + m + x, L); if (n != null && Math.abs(n - c - m - x) < e) { e = Math.abs(n - c - m - x); r = n - c - x; } } return r; }; i = best(cu, i, lines(o, 'u'), [-o0.w / 2, o0.w / 2]); j = best(cv, j, lines(o, 'v'), [-o0.h / 2, o0.h / 2, ...(o0.type === 'p2' ? [o0.r] : [])]); o.x = G.r1(o0.x + U.x * i + V.x * j); o.y = G.r1(o0.y + U.y * i + V.y * j); return; }
    const along = h === 'o' || h === 'e', sg = h === 'e' || h === 's' ? 1 : -1, ax = along ? U : V, c = o0.x * ax.x + o0.y * ax.y, half = (along ? o0.w : o0.h) / 2; let e = c + sg * half + R5(dx * ax.x + dy * ax.y); const n = near(e, lines(o, along ? 'u' : 'v')); if (n != null) e = n;
    const far = c - sg * half; let size = Math.max(60, sg * (e - far)); if (!along && o0.type === 'p2') size = Math.max(size, sg > 0 ? o0.r + o0.h / 2 : o0.h / 2 - o0.r); const m = far + sg * size / 2 - c, g = size - 2 * half; o.x = G.r1(o0.x + ax.x * m); o.y = G.r1(o0.y + ax.y * m);
    if (along) o.w = size; else { o.h = size; if (o0.type === 'p2') o.r = o0.r - m; if (o0.type === 'p1' && sg < 0) o.z = o0.z + g * Math.tan(o0.pitch * Math.PI / 180); }
  }
  function add(p) {
    adding = false; const F = info(); let r = null, z = 250; for (let i = F.length - 1; i >= 0 && !r; i--) withLevel(i, () => { const x = geo().rooms.find(x => G.inside(p, x.poly)); if (!x) return; const P = F[i].outs.find(o => G.inside(p, o)), T = doc.walls.filter(w => G.edgeDist({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, x.poly) < w.t).map(w => w.t), t = T.length ? Math.max(...T) : 20, xs = x.poly.map(q => q.x), ys = x.poly.map(q => q.y); void P; r = { x0: Math.min(...xs) - t, x1: Math.max(...xs) + t, y0: Math.min(...ys) - t, y1: Math.max(...ys) + t }; z = F[i].z1; });
    if (!r) r = { x0: p.x - 200, x1: p.x + 200, y0: p.y - 150, y1: p.y + 150 }; const L = own(), w = r.x1 - r.x0, h = r.y1 - r.y0, was = L[L.length - 1], o = PG.clean({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, w: Math.max(w, h), h: Math.min(w, h), rot: w >= h ? 0 : 90, type: 'p2', pitch: was ? was.pitch : 25, over: was ? was.over : 40, cover: was ? was.cover : 'tuile', z }); PG.setEave(o, z); L.push(o); id = L.length - 1; commit();
  }
  /* ----- Panneau ----- */
  const bt = (a, t, c = '') => `<button class="b ${c}" data-ta="${a}">${t}</button>`;
  function panel() {
    const o = cur(); let h = '<h2>Toit</h2>';
    if (!o) return h + (adding ? '<p class="n"><b>Touche la pièce à couvrir</b>, ou un endroit vide pour un auvent.</p>' + bt('no', 'Annuler') : `<p class="n">${custom() ? '' : 'Le toit est automatique. Il devient modifiable dès que tu y touches. '}Touche un toit pour le régler, puis tire ses bords ronds : <b>le pan se prolonge</b>, le faîtage ne bouge pas.</p><p class="n">Là où deux toits se croisent, le raccord est fait tout seul. Les murs montent ou se coupent jusqu’aux tuiles.</p>` + bt('add', 'Ajouter un toit') + (custom() ? bt('auto', 'Revenir au toit automatique', 'red') : '')) + bt('v3', 'Voir en 3D');
    const e = PG.heights(o), sl = o.type === 'p1' || o.type === 'p2', low = Math.min(e.a, e.b);
    return h + seg('toittype', Object.entries(PG.TYPES), o.type) + (o.type === 'plat' ? '' : fld('Pente', 'tpitch', cmv(o.pitch), '°')) + fld(o.type === 'plat' ? 'Hauteur' : 'Bas du toit (égout)', 'teave', cmv(PG.eave(o))) + (o.type === 'plat' ? '' : fld('Haut du toit (faîtage)', 'ttop', cmv(e.top))) + (sl && low < 180 ? `<p class="n" style="color:#fca5a5">Un côté descend à ${cm(Math.max(0, low))} du sol.</p>` : '') +
      fld('Longueur', 'tw', cmv(o.w)) + fld('Largeur', 'th', cmv(o.h)) + fld('Débord', 'tover', cmv(o.over)) + '<p class="l">Couverture</p>' + seg('toitcover', Object.entries(Roof.COVERS), o.cover) + `<div class="row">${bt('rot', 'Tourner')}${o.type === 'p2' && Math.abs(o.r) > .5 ? bt('mid', 'Recentrer le faîtage') : ''}</div>` + bt('fit', o.fit ? 'Suit le contour des murs : oui' : 'Suit le contour des murs : non') + `<div class="row">${bt('add', 'Ajouter un toit')}${bt('dup', 'Dupliquer')}</div>` + bt('v3', 'Voir en 3D') + bt('del', 'Supprimer ce toit', 'red');
  }
  function edit(fn) { const L = own(); if (!L[id]) return; fn(L[id]); L[id] = PG.clean(L[id]); commit(); }
  function field(f, v) {
    if (!Number.isFinite(v) || v < 0) { toast('Valeur attendue'); window.panel(); return; } const m = f === 'tpitch' || v >= 20 || f === 'tover' ? v : v * 100; // 2,5 = 2,50 m
    edit(o => { if (f === 'tpitch') PG.change(o, { pitch: Math.max(3, Math.min(70, v)) }); if (f === 'teave') PG.setEave(o, m); if (f === 'ttop') o.z += m - PG.heights(o).top; if (f === 'tw') o.w = Math.max(60, m); if (f === 'th') { const e = PG.eave(o), k = Math.max(60, m) / o.h; o.r *= k; o.h *= k; PG.setEave(o, e); } if (f === 'tover') o.over = m; });
  }
  function click(d) {
    if (d.set === 'toittype') { edit(o => PG.change(o, { type: d.v })); return true; } if (d.set === 'toitcover') { edit(o => { o.cover = d.v; }); return true; } const a = d.ta; if (!a) return false;
    if (a === 'add') { adding = true; id = -1; sheetOpen = false; render(); window.panel(); } if (a === 'no') { adding = false; render(); window.panel(); }
    if (a === 'v3') { reset(); setTool('select'); View3D.open(true); }
    if (a === 'auto') { delete doc.toits; reset(); commit(); } if (a === 'del') del(); if (a === 'fit') edit(o => { if (o.fit) delete o.fit; else o.fit = true; }); if (a === 'mid') edit(o => { const e = PG.eave(o); o.r = 0; PG.setEave(o, e); });
    if (a === 'rot') edit(o => { o.rot = (o.rot + 90) % 360; }); if (a === 'dup') { const L = own(), o = L[id]; if (o) { L.push({ ...o, x: o.x + 60, y: o.y + 60 }); id = L.length - 1; commit(); } } return true;
  }
  function del() { if (!cur()) return; own().splice(id, 1); id = -1; commit(); }
  const pieces = (L = list()) => PG.resolve(L, floorsInfo()); // morceaux visibles, prêts pour la 3D
  return { svg, down, drag, panel, field, click, del, reset, list, custom, own, pieces, info, hit, get sel() { return id; }, set sel(v) { id = v; adding = false; }, get adding() { return adding; } };
})();
