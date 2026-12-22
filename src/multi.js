/* Édition groupée : sélection multiple, copier-coller, alignement, déplacement d'une pièce avec son contenu.
   La sélection groupée vit dans sel = { k: 'multi', list: [{ k, id }] }. */
const Multi = (() => {
  const KINDS = ['walls', 'openings', 'items', 'texts', 'dims'], cp = o => JSON.parse(JSON.stringify(o)), sum = (n, a, b) => n + ' ' + (n > 1 ? b : a);
  let clip = null, pastes = 0, mouse = null;
  const isOn = () => !!sel && sel.k === 'multi';
  const list = () => (isOn() ? sel.list : sel && sel.k !== 'room' ? [{ k: sel.k, id: sel.id }] : []);
  const objs = (L = list()) => L.map(({ k, id }) => ({ k, o: doc[k].find(o => o.id === id) })).filter(x => x.o);
  const has = (k, id) => list().some(x => x.k === k && x.id === id);
  function pick(L) { const seen = new Set(); L = L.filter(x => !seen.has(x.id) && seen.add(x.id)); sel = !L.length ? null : L.length === 1 && tool !== 'multi' ? { ...L[0] } : { k: 'multi', list: L }; }
  function toggle(k, id, base = list()) { pick(base.some(x => x.k === k && x.id === id) ? base.filter(x => x.k !== k || x.id !== id) : [...base, { k, id }]); render(); panel(); }
  function selectAll() { if (tool !== 'select' && tool !== 'multi') setTool('select'); sheetOpen = false; pick(['walls', 'items', 'texts', 'dims'].flatMap(k => doc[k].map(o => ({ k, id: o.id })))); render(); panel(); }

  /* ----- Encombrements ----- */
  const span = L => { const x = L.map(p => p.x), y = L.map(p => p.y); return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; };
  const textBox = t => { const w = Math.max(30, t.text.length * t.s * .6) / 2, h = t.s * .8; return [{ x: t.x - w, y: t.y - h }, { x: t.x + w, y: t.y + h }]; };
  const ptsOf = ({ k, o }) => (k === 'items' ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => itemCorner(o, a, b)) : k === 'texts' ? textBox(o) : k === 'walls' ? geo().polys.get(o.id) || [o.a, o.b] : k === 'dims' ? [o.a, o.b] : []);
  function box(L = objs()) { const p = L.flatMap(ptsOf); return p.length ? span(p) : null; }
  const hasWalls = () => isOn() && sel.list.some(x => x.k === 'walls');
  const inBox = p => { const b = hasWalls() && box(); return !!b && p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1; };

  /* ----- Pièce : portions de murs qui la bordent ----- */
  // rend [{ w, l, runs: portions de la pièce, own: portions qui ne servent qu'à elle }], en cm le long du mur
  function roomWalls(r) {
    const near = geo().rooms.filter(x => x !== r), inR = (p, q) => G.inside(p, q.poly) && !q.holes.some(h => G.inside(p, h)), out = [];
    for (const w of doc.walls) {
      const l = G.len(w), d = G.dirOf(w.a, w.b), at = s => ({ x: w.a.x + d.x * s, y: w.a.y + d.y * s }), P = []; if (l < .5) continue;
      const J = junctions(w).map(j => j.s);
      for (let i = 1; i < J.length; i++) {
        const m = J[i - 1], n = J[i]; if (n - m < .5) continue;
        const c = at((m + n) / 2), side = [1, -1].map(s => { const k = s * (G.half(w, s) + 1.5); return { x: c.x - d.y * k, y: c.y + d.x * k }; });
        const mine = side.map(p => inR(p, r)), content = G.inside(c, r.poly) && G.edgeDist(c, r.poly) > .5;
        const other = side.some((p, j) => !mine[j] && near.some(q => inR(p, q)));
        P.push({ m, n, a: at(m), b: at(n), inc: content || mine[0] || mine[1], own: content || !other, lost: !mine[0] && !mine[1] && !other && n - m < 60 });
      }
      out.push({ w, l, P });
    }
    // petit bout pris dans un croisement de murs : on l'ajoute s'il referme le tour
    const ends = out.flatMap(x => x.P.filter(q => q.inc).flatMap(q => [q.a, q.b])), touch = p => ends.some(e => G.dist(e, p) < 1);
    for (const x of out) for (const q of x.P) if (!q.inc && q.lost && touch(q.a) && touch(q.b)) { q.inc = true; q.own = false; }
    const join = (P, f) => { const R = []; for (const q of P) if (f(q)) { const z = R[R.length - 1]; if (z && q.m - z[1] < .6) z[1] = q.n; else R.push([q.m, q.n]); } return R; };
    return out.map(x => ({ w: x.w, l: x.l, runs: join(x.P, q => q.inc), rest: join(x.P, q => !(q.inc && q.own)) })).filter(x => x.runs.length);
  }
  const cut = (w, [m, n]) => { const d = G.dirOf(w.a, w.b), f = s => ({ x: G.r1(w.a.x + d.x * s), y: G.r1(w.a.y + d.y * s) }); return { ...w, id: nid(), a: f(m), b: f(n) }; };
  // répartit les ouvertures d'un mur sur ses morceaux ; une même ouverture peut aller sur deux morceaux superposés
  function split(w, runs, from = doc.openings) {
    const W = [], O = []; for (const r of runs) { const q = cut(w, r); W.push(q); for (const o of from) if (o.wall === w.id && o.pos >= r[0] && o.pos <= r[1]) { const c = { ...o, id: nid(), wall: q.id, pos: G.r1(o.pos - r[0]) }, l = r[1] - r[0]; c.w = Math.min(c.w, Math.max(10, l)); c.pos = G.r1(Math.max(c.w / 2, Math.min(l - c.w / 2, c.pos))); O.push(c); } }
    return { W, O };
  }
  const content = r => ({ items: doc.items.filter(o => G.inside(o, r.poly)), texts: doc.texts.filter(o => G.inside(o, r.poly)), names: doc.names.filter(o => G.inside(o, r.poly)),
    dims: doc.dims.filter(o => [o.a, o.b].every(p => G.inside(p, r.poly) || G.edgeDist(p, r.poly) < 45) && G.inside({ x: (o.a.x + o.b.x) / 2, y: (o.a.y + o.b.y) / 2 }, r.poly)) });
  // détache la pièce : ce qui sert aussi aux voisines reste en place, la pièce en emporte une copie
  function detach(r) {
    const C = content(r), moved = { walls: [], ...C }; const plan = roomWalls(r);
    for (const { w, runs, rest } of plan) {
      const a = split(w, runs), b = split(w, rest);
      doc.walls = doc.walls.filter(x => x !== w).concat(a.W, b.W); doc.openings = doc.openings.filter(o => o.wall !== w.id).concat(a.O, b.O); moved.walls.push(...a.W);
    }
    cache = null; return moved;
  }

  /* ----- Déplacement ----- */
  function snapshot(M) {
    const still = doc.walls.filter(w => !M.walls.includes(w)), ax = (L, k) => { const o = k === 'x' ? 'y' : 'x', s = new Set(); for (const w of L) if (Math.abs(w.a[k] - w.b[k]) < .5 && Math.abs(w.a[o] - w.b[o]) > 1) s.add(w.a[k]); return [...s]; };
    return { M, d: { x: 0, y: 0 }, L: [...M.walls.flatMap(w => [w.a, w.b]), ...M.dims.flatMap(d => [d.a, d.b]), ...M.items, ...M.texts, ...M.names].map(p => ({ p, x: p.x, y: p.y })), mx: ax(M.walls, 'x'), my: ax(M.walls, 'y'), sx: ax(still, 'x'), sy: ax(still, 'y') };
  }
  function groupOf(L = objs()) {
    const by = k => L.filter(x => x.k === k).map(x => x.o), M = { walls: by('walls'), items: by('items'), texts: by('texts'), dims: by('dims'), names: [] };
    if (M.walls.length) for (const r of geo().rooms) { const n = nameOf(r); if (n && roomWalls(r).every(x => M.walls.includes(x.w))) M.names.push(n); } // une pièce entièrement choisie garde son nom
    return M;
  }
  function shiftBy(S, dx, dy) { S.d = { x: dx, y: dy }; for (const { p, x, y } of S.L) { p.x = G.r1(x + dx); p.y = G.r1(y + dy); } cache = null; }
  function moveTo(S, dx, dy) { // au doigt ou à la souris : on se cale sur les murs déjà là, sinon tous les 5 cm
    const tol = Math.min(40, 12 / view.k), one = (v, m, s) => { let b = null; for (const a of m) for (const c of s) { const e = c - a - v; if (Math.abs(e) < tol && (!b || Math.abs(e) < Math.abs(b.e))) b = { e, at: c }; } return b; };
    const x = shift ? null : one(dx, S.mx, S.sx), y = shift ? null : one(dy, S.my, S.sy), r = v => (shift ? G.r1(v) : Math.round(v / 5) * 5);
    S.gx = x ? x.at : null; S.gy = y ? y.at : null; shiftBy(S, x ? dx + x.e : r(dx), y ? dy + y.e : r(dy));
  }
  // un mur déplacé qui retombe sur un mur existant se confond avec lui
  function weld(moved) {
    const keep = doc.walls.filter(w => !moved.includes(w)), out = [];
    for (const w of moved) {
      const l = G.len(w), free = G.uncovered(keep, w.a, w.b).map(([p, q]) => [G.dist(w.a, p), G.dist(w.a, q)]);
      if (free.length === 1 && free[0][1] - free[0][0] > l - .3) { out.push(w); continue; }
      const mine = doc.openings.filter(o => o.wall === w.id), P = split(w, free, mine), dw = G.dirOf(w.a, w.b);
      doc.openings = doc.openings.filter(o => o.wall !== w.id).concat(P.O);
      for (const o of mine) if (!free.some(f => o.pos >= f[0] && o.pos <= f[1])) { // l'ouverture passe sur le mur existant, sauf s'il en a déjà une au même endroit
        const c = { x: w.a.x + dw.x * o.pos, y: w.a.y + dw.y * o.pos }, h = keep.find(k => Math.abs(G.cross(dw, G.dirOf(k.a, k.b))) < .02 && G.project(c, k.a, k.b).d < 1.5); if (!h) continue;
        const s = G.project(c, h.a, h.b).s; if (doc.openings.some(q => q.wall === h.id && Math.abs(q.pos - s) < (q.w + o.w) / 2 - 1)) continue;
        const back = G.dot(dw, G.dirOf(h.a, h.b)) < 0, n = { ...o, wall: h.id, pos: G.r1(s) }; if (back) { n.fh = !n.fh; n.fs = !n.fs; } doc.openings.push(n); clampOpen(n);
      }
      out.push(...P.W);
    }
    doc.walls = keep.concat(out); cache = null; return out;
  }
  function begin(d) { // premier mouvement
    if (d.mode === 'room') { d.p = { ...d.r.label }; d.S = snapshot(detach(d.r)); } else d.S = snapshot(groupOf());
  }
  function drag(d, p) { if (!d.S) begin(d); moveTo(d.S, p.x - d.p0.x, p.y - d.p0.y); }
  function drop(d) {
    if (!d.S) return; const old = d.S.M.walls, W = old.length ? weld(old) : [];
    if (d.mode === 'room') { setTool('select'); sel = { k: 'room', p: { x: d.p.x + d.S.d.x, y: d.p.y + d.S.d.y } }; }
    else if (old.length) pick([...list().filter(x => x.k !== 'walls'), ...W.map(w => ({ k: 'walls', id: w.id }))]);
  }
  function nudge(x, y) { shiftBy(snapshot(groupOf()), x, y); commit(); }

  /* ----- Cadre de sélection ----- */
  function boxed(a, b) {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), f = p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    return [...doc.walls.filter(w => f(w.a) && f(w.b)).map(o => ({ k: 'walls', id: o.id })), ...doc.items.filter(f).map(o => ({ k: 'items', id: o.id })), ...doc.texts.filter(f).map(o => ({ k: 'texts', id: o.id })), ...doc.dims.filter(d => f(d.a) && f(d.b)).map(o => ({ k: 'dims', id: o.id }))];
  }
  function boxEnd(d) { const L = boxed(d.p0, d.p1); pick([...(d.base || []), ...L]); if (!L.length) toast('Rien d’entier dans le cadre'); render(); panel(); }

  /* ----- Modifier le groupe ----- */
  function del() {
    const L = objs(); for (const { k, o } of L) { doc[k] = doc[k].filter(x => x !== o); if (k === 'walls') doc.openings = doc.openings.filter(x => x.wall !== o.id); }
    sel = null; commit();
  }
  const boxes = () => objs().filter(x => x.k === 'items' || x.k === 'texts').map(x => ({ o: x.o, b: span(ptsOf(x)) }));
  function align(how) {
    const L = boxes(); if (L.length < 2) return; const k = 'gcd'.includes(how) ? 'x' : 'y', A = k + '0', B = k + '1', lo = Math.min(...L.map(x => x.b[A])), hi = Math.max(...L.map(x => x.b[B]));
    for (const { o, b } of L) o[k] = G.r1(o[k] + ('gh'.includes(how) ? lo - b[A] : 'db'.includes(how) ? hi - b[B] : (lo + hi) / 2 - (b[A] + b[B]) / 2));
    commit();
  }
  function spread(k) { // même espace entre chaque
    const L = boxes(), A = k + '0', B = k + '1'; if (L.length < 3) return; L.sort((m, n) => m.b[A] + m.b[B] - n.b[A] - n.b[B]);
    const first = L[0].b[A], last = L[L.length - 1].b[B], gap = (last - first - L.reduce((s, x) => s + x.b[B] - x.b[A], 0)) / (L.length - 1); let at = first;
    for (const { o, b } of L) { o[k] = G.r1(o[k] + at - b[A]); at += b[B] - b[A] + gap; } commit();
  }
  function rotate() {
    const b = box(); if (!b) return; const M = groupOf(), c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    for (const { p, x, y } of snapshot(M).L) { p.x = G.r1(c.x - (y - c.y)); p.y = G.r1(c.y + (x - c.x)); } for (const i of M.items) i.rot = (i.rot + 90) % 360; commit();
  }

  /* ----- Copier, coller ----- */
  function grab() {
    const r = selRoom(), from = doc.id + '/' + (doc.cur || 0), c = { from, plan: doc.id, walls: [], openings: [] };
    if (r) { for (const { w, runs } of roomWalls(r)) { const s = split(w, runs); c.walls.push(...s.W); c.openings.push(...s.O); } Object.assign(c, content(r)); }
    else { const M = groupOf(); if (!M.walls.length && !M.items.length && !M.texts.length && !M.dims.length) return null; Object.assign(c, M); c.openings = doc.openings.filter(o => M.walls.some(w => w.id === o.wall)); }
    return cp(c);
  }
  function copy() { const c = grab(); if (!c) { toast(sel ? 'Une ouverture se copie avec son mur' : 'Rien à copier : choisis d’abord un élément'); return; } clip = c; pastes = 0; toast('Copié'); panel(); }
  const clipBox = c => span([...c.walls.flatMap(w => [w.a, w.b]), ...c.items.flatMap(o => ptsOf({ k: 'items', o })), ...c.texts.flatMap(textBox), ...c.dims.flatMap(d => [d.a, d.b])]);
  function paste(c = clip, dup) {
    if (!c) { toast('Rien à coller : copie d’abord un élément'); return; }
    if (tool !== 'select' && tool !== 'multi') setTool('select');
    c = cp(c); const b = clipBox(c), here = doc.id + '/' + (doc.cur || 0), r = svg.getBoundingClientRect(), all = bounds(false); let dx = 0, dy = 0, hint = '';
    if (!dup) pastes++;
    if (c.plan === doc.id && c.from !== here && (dup || pastes === 1)) hint = 'Collé au même endroit que sur l’autre niveau'; // salle de bain au-dessus d'une autre…
    else if (c.walls.length) { if (all) { dx = Math.ceil((all.x + all.w + 100 - b.x0) / 5) * 5; hint = 'Collé à côté du plan : fais-le glisser à sa place'; } }
    else if (dup || (c.from === here && !mouse)) dx = dy = 30 * (dup ? 1 : pastes);
    else { const m = mouse || { x: view.x + r.width / view.k / 2, y: view.y + r.height / view.k / 2 }; dx = Math.round(m.x / 5) * 5 - (b.x0 + b.x1) / 2; dy = Math.round(m.y / 5) * 5 - (b.y0 + b.y1) / 2; }
    const ids = new Map(), L = []; for (const k of ['walls', 'items', 'texts', 'dims']) for (const o of c[k]) { const id = nid(); ids.set(o.id, id); o.id = id; for (const p of k === 'walls' || k === 'dims' ? [o.a, o.b] : [o]) { p.x = G.r1(p.x + dx); p.y = G.r1(p.y + dy); } doc[k].push(o); L.push({ k, id }); }
    for (const n of c.names) doc.names.push({ ...n, x: n.x + dx, y: n.y + dy });
    for (const o of c.openings) doc.openings.push({ ...o, id: nid(), wall: ids.get(o.wall) });
    if (hint.startsWith('Collé au même')) { const W = doc.walls.filter(w => L.some(x => x.id === w.id)); cache = null; const kept = weld(W); L.splice(0, L.length, ...L.filter(x => x.k !== 'walls'), ...kept.map(w => ({ k: 'walls', id: w.id }))); }
    sheetOpen = false; pick(L); commit(); const q = box(); if (q && (q.x0 < view.x || q.y0 < view.y || q.x1 > view.x + r.width / view.k || q.y1 > view.y + r.height / view.k)) fit(); if (hint) toast(hint);
  }
  function duplicate() { const c = grab(); if (c) paste(c, true); }
  function roomContent() { const r = selRoom(); if (!r) return; const C = content(r), L = ['items', 'texts', 'dims'].flatMap(k => C[k].map(o => ({ k, id: o.id }))); if (!L.length) { toast('Aucun meuble dans cette pièce'); return; } pick(L); render(); panel(); }

  /* ----- Affichage ----- */
  function overlay() {
    const lw = 2 / view.k; let s = '';
    if (isOn()) {
      for (const x of objs()) {
        if (x.k === 'walls') { const q = geo().polys.get(x.o.id); if (q) s += `<path d="${path(q)}" fill="${SEL}" fill-opacity=".45" stroke="${SEL}" stroke-width="${lw}"/>`; }
        else if (x.k === 'openings') { if (wallOf(x.o)) { const q = openingXf(x.o); s += `<rect transform="${q.xf}" x="${-x.o.w / 2}" y="${-q.t / 2}" width="${x.o.w}" height="${q.t}" fill="${SEL}" fill-opacity=".3" stroke="${SEL}" stroke-width="${lw}"/>`; } }
        else if (x.k === 'dims') s += `<line x1="${x.o.a.x}" y1="${x.o.a.y}" x2="${x.o.b.x}" y2="${x.o.b.y}" stroke="${SEL}" stroke-width="${lw * 1.5}"/>`;
        else { const p = ptsOf(x); s += `<path d="${path(p.length === 2 ? [p[0], { x: p[1].x, y: p[0].y }, p[1], { x: p[0].x, y: p[1].y }] : p)}" fill="${SEL}" fill-opacity=".1" stroke="${SEL}" stroke-width="${lw}"/>`; }
      }
    }
    const d = window.__drag && window.__drag();
    if (d && d.mode === 'box' && d.p1) s += `<rect x="${Math.min(d.p0.x, d.p1.x)}" y="${Math.min(d.p0.y, d.p1.y)}" width="${Math.abs(d.p0.x - d.p1.x)}" height="${Math.abs(d.p0.y - d.p1.y)}" fill="${SEL}" fill-opacity=".08" stroke="${SEL}" stroke-width="${lw / 1.5}" stroke-dasharray="${6 / view.k}"/>`;
    if (d && d.S) {
      for (const w of d.mode === 'room' ? d.S.M.walls : []) { const q = geo().polys.get(w.id); if (q) s += `<path d="${path(q)}" fill="${SEL}" fill-opacity=".45"/>`; }
      const H = svg.clientHeight / view.k, W = svg.clientWidth / view.k;
      if (d.S.gx != null) s += `<line x1="${d.S.gx}" y1="${view.y}" x2="${d.S.gx}" y2="${view.y + H}" stroke="${RED}" stroke-width="${1.5 / view.k}" stroke-dasharray="${5 / view.k}"/>`;
      if (d.S.gy != null) s += `<line x1="${view.x}" y1="${d.S.gy}" x2="${view.x + W}" y2="${d.S.gy}" stroke="${RED}" stroke-width="${1.5 / view.k}" stroke-dasharray="${5 / view.k}"/>`;
    }
    return s && `<g pointer-events="none">${s}</g>`;
  }
  const count = () => objs().length;
  function detail() {
    const n = k => objs().filter(x => x.k === k).length, T = [['items', 'meuble', 'meubles'], ['walls', 'mur', 'murs'], ['openings', 'ouverture', 'ouvertures'], ['texts', 'texte', 'textes'], ['dims', 'cote', 'cotes']];
    return T.filter(t => n(t[0])).map(t => sum(n(t[0]), t[1], t[2])).join(', ');
  }
  const pasteBtn = () => (clip ? `<div class="row">${btn('paste', touchUI ? 'Coller' : 'Coller (Ctrl+V)')}</div>` : '');
  function panelHTML() {
    if (tool === 'bouger') return '<h2>Déplacer la pièce</h2><p class="n">Fais-la glisser à sa nouvelle place : murs, portes, fenêtres et meubles suivent. Elle se cale sur les murs voisins.</p><p class="n">Un mur partagé avec une autre pièce reste aussi en place pour elle.</p>';
    if (!isOn()) return `<h2>Sélection multiple</h2><p class="n">${touchUI ? 'Touche' : 'Clique'} les éléments un par un, ou trace un cadre autour. ${touchUI ? '' : 'Avec l’outil Sélection, garde Maj appuyée.'}</p><div class="row">${btn('all', 'Tout sélectionner')}</div>${pasteBtn()}`;
    const n = boxes().length, ic = (a, t, p) => `<button class="b" data-a="${a}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24">${p}</svg></button>`;
    return `<h2>${sum(count(), 'élément', 'éléments')}</h2><p class="n">${detail()}</p>` +
      (n > 1 ? `<p class="l">Aligner les meubles</p><div class="al">${ic('al-g', 'Aligner à gauche', '<path d="M4 3v18"/><rect x="7" y="6" width="13" height="4"/><rect x="7" y="14" width="8" height="4"/>')}${ic('al-c', 'Centrer sur une ligne verticale', '<path d="M12 3v3M12 10v4M12 18v3"/><rect x="5" y="6" width="14" height="4"/><rect x="8" y="14" width="8" height="4"/>')}${ic('al-d', 'Aligner à droite', '<path d="M20 3v18"/><rect x="4" y="6" width="13" height="4"/><rect x="9" y="14" width="8" height="4"/>')}${ic('al-h', 'Aligner en haut', '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="13"/><rect x="14" y="7" width="4" height="8"/>')}${ic('al-m', 'Centrer sur une ligne horizontale', '<path d="M3 12h3M10 12h4M18 12h3"/><rect x="6" y="5" width="4" height="14"/><rect x="14" y="8" width="4" height="8"/>')}${ic('al-b', 'Aligner en bas', '<path d="M3 20h18"/><rect x="6" y="4" width="4" height="13"/><rect x="14" y="9" width="4" height="8"/>')}</div>` : '') +
      (n > 2 ? `<p class="l">Espacer régulièrement</p><div class="row">${btn('sp-x', 'En largeur')}${btn('sp-y', 'En hauteur')}</div>` : '') +
      `<div class="row">${btn('rot', 'Tourner')}${btn('dup', 'Dupliquer')}${btn('copy', 'Copier')}</div>${pasteBtn()}${pickedWalls().length ? heightUI(pickedWalls()) : ''}${Couleurs.html(objs().filter(x => x.k === 'items').map(x => x.o))}${btn('del', 'Supprimer', 'red')}`;
  }
  const roomHTML = () => `<div class="row">${btn('rmove', 'Déplacer')}${btn('dup', 'Dupliquer')}${btn('copy', 'Copier')}</div><div class="row">${btn('rin', 'Choisir ses meubles')}</div>`;
  function action(a) {
    if (a === 'paste') paste(); else if (a === 'copy') copy(); else if (a === 'all') selectAll(); else if (a === 'rin') roomContent(); else if (a === 'rmove') { const s = sel; setTool('bouger'); sel = s; render(); panel(); }
    else if (a.startsWith('al-')) align(a[3]); else if (a.startsWith('sp-')) spread(a[3]); else return false; return true;
  }
  return { isOn, list, has, pick, toggle, selectAll, inBox, box, drag, drop, nudge, boxEnd, del, rotate, copy, paste, duplicate, overlay, panelHTML, roomHTML, pasteBtn, action, count, sum, setMouse: p => { mouse = p; }, get clip() { return clip; }, roomWalls, align, spread };
})();
