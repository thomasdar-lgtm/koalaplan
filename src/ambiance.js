/* Ambiance de la vue 3D : position du soleil, ciel, matières et couleurs des murs, plinthes et ombres douces le long des murs. */
window.Ambiance = function (T, mod) {
  const RAD = Math.PI / 180, LAT = 44, SEASON = { ete: ['Été (21 juin)', 23.44, 2], automne: ['Automne (21 sept.)', 0, 2], hiver: ['Hiver (21 déc.)', -23.44, 1], printemps: ['Printemps (21 mars)', 0, 1] };
  // heures légales entre lesquelles le soleil est assez haut pour éclairer
  function hours(s) { const [, d, z] = SEASON[s], h = Math.acos(-Math.tan(LAT * RAD) * Math.tan(d * RAD)) / RAD / 15, r = v => Math.round(v * 2) / 2; return [r(12 - h + z + .5), r(12 + h + z - .5)]; }
  // nord : angle du nord sur le plan, dans le sens des aiguilles d'une montre depuis le haut. Rend une direction vers le soleil (x : droite du plan, z : bas du plan).
  function sunAt(nord, s, hour) {
    const [, d, z] = SEASON[s], H = (hour - z - 12) * 15 * RAD, D = d * RAD, L = LAT * RAD, alt = Math.asin(Math.sin(L) * Math.sin(D) + Math.cos(L) * Math.cos(D) * Math.cos(H)), az = Math.atan2(-Math.cos(D) * Math.sin(H), Math.sin(D) * Math.cos(L) - Math.cos(D) * Math.cos(H) * Math.sin(L)), a = az + nord * RAD, c = Math.cos(alt);
    return { alt: alt / RAD, az: (az / RAD + 360) % 360, dir: new T.Vector3(Math.sin(a) * c, Math.sin(alt), -Math.cos(a) * c) };
  }
  const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), Math.max(0, Math.min(1, k)));
  function light(alt) { const k = Math.min(1, Math.max(0, (alt - 3) / 32)); return { k, sun: mix('#ff9a4d', '#fff6e9', k), power: 1.4 + 1.6 * k, hemi: .62 + .38 * k, sky: mix('#e9c9b4', '#ffffff', k), top: mix('#4f76ad', '#3f83cf', k), hor: mix('#f3c79c', '#d3e5f2', k) }; }

  /* ----- Ciel ----- */
  const U = { sun: { value: new T.Vector3(0, 1, 0) }, top: { value: new T.Color() }, hor: { value: new T.Color() }, glow: { value: new T.Color() } };
  const sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 sun,top,hor,glow;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float b(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.62));float s=max(dot(v,sun),0.);
c+=glow*(pow(s,9.)*.22+pow(s,90.)*.35+smoothstep(.99945,.9997,s)*1.2);
if(v.y>.02){vec2 q=v.xz/(v.y+.16)*1.25;float k=smoothstep(.5,.78,b(q))*smoothstep(.03,.24,v.y);vec3 w=mix(vec3(.80,.84,.90),vec3(1.),smoothstep(.45,.95,b(q+sun.xz*.25)))*mix(vec3(1.),hor*1.15,.35);c=mix(c,w,k*.82);}
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` }));
  sky.renderOrder = 1; /* après les objets opaques : seuls les pixels encore vides sont calculés */ sky.frustumCulled = false; sky.name = 'ciel';
  function setSky(dir, L) { U.sun.value.copy(dir); U.top.value.copy(L.top); U.hor.value.copy(L.hor); U.glow.value.copy(L.sun); }

  /* ----- Matières des murs : une image pour la couleur, une en gris pour le relief ----- */
  const cache = {}, N = 512;
  function pics(kind) {
    if (kind === 'peint') { const c = mod.X.crepi(); return { map: c.map, bump: c.bumpMap }; }
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; }, [c, g] = mk(), [e, b] = mk(); let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, grey = v => `rgb(${v | 0},${v | 0},${v | 0})`;
    const fill = (x, y, w, h, col, r) => { g.fillStyle = col; g.fillRect(x, y, w, h); b.fillStyle = grey(r); b.fillRect(x, y, w, h); }, specks = (n, a, z) => { for (let i = 0; i < n; i++) { const x = rnd() * N, y = rnd() * N, w = 1 + rnd() * z, v = rnd() > .5; g.fillStyle = v ? `rgba(255,255,255,${a})` : `rgba(40,35,30,${a})`; g.fillRect(x, y, w, w); b.fillStyle = v ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; b.fillRect(x, y, w, w); } };
    if (kind === 'metro') { fill(0, 0, N, N, '#c9ccce', 60); for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) { const x = i * 128 + (r % 2 ? 64 : 0) + 2, y = r * 64 + 2, k = 243 + rnd() * 12; fill(x, y, 124, 60, grey(k), 200); } }
    if (kind === 'brique') { fill(0, 0, N, N, '#cbbfae', 70); specks(2500, .10, 3); for (let r = 0; r < 8; r++) for (let i = -1; i < 3; i++) { const x = i * 171 + (r % 2 ? 85 : 0) + 4, y = r * 64 + 4; fill(x, y, 163, 56, `hsl(${11 + rnd() * 9} ${30 + rnd() * 14}% ${44 + rnd() * 11}%)`, 185 + rnd() * 30); } specks(3500, .07, 4); }
    if (kind === 'lambris') for (let i = 0; i < 6; i++) { const w = N / 6, x = i * w, l = 57 + rnd() * 10; fill(x, 0, w, N, `hsl(${29 + rnd() * 5} ${40 + rnd() * 9}% ${l}%)`, 200); for (let k = 0; k < 9; k++) { const v = x + 6 + rnd() * (w - 12); g.strokeStyle = `rgba(95,55,20,${.08 + rnd() * .12})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(v, 0); g.bezierCurveTo(v + 9 * (rnd() - .5), 170, v + 9 * (rnd() - .5), 340, v, N); g.stroke(); } fill(x, 0, 4, N, 'rgba(50,28,8,.75)', 30); }
    if (kind === 'pierre') { fill(0, 0, N, N, '#a99f90', 60); for (let r = 0, y = 0; r < 7; r++) { const h = [70, 86, 60, 78, 66, 84, 68][r], off = rnd() * 90, W = []; let x = 0; while (x < N - 60) { const w = Math.min(N - x, 80 + rnd() * 90); W.push([x, w]); x += w; } if (x < N) W[W.length - 1][1] += N - x; for (const [a, w] of W) { const col = `hsl(${34 + rnd() * 10} ${14 + rnd() * 16}% ${62 + rnd() * 18}%)`, z = 170 + rnd() * 60; for (const q of [-N, 0]) { g.fillStyle = col; b.fillStyle = grey(z); for (const t of [g, b]) { t.beginPath(); t.roundRect(a + off + q + 4, y + 4, w - 8, h - 8, 12); t.fill(); } } } y += h; } specks(6000, .06, 5); }
    if (kind === 'beton') { fill(0, 0, N, N, '#b9bcbf', 128); for (let i = 0; i < 60; i++) { const x = rnd() * N, y = rnd() * N, r = 30 + rnd() * 90, q = g.createRadialGradient(x, y, 0, x, y, r), v = rnd() > .5 ? '255,255,255' : '60,65,70'; q.addColorStop(0, `rgba(${v},.07)`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } specks(4000, .05, 3); for (const y of [0, 256]) fill(0, y, N, 3, 'rgba(70,74,78,.5)', 60); fill(0, 0, 3, N, 'rgba(70,74,78,.5)', 60); }
    const age = { brique: [.34, .9], pierre: [.3, 1], lambris: [.1, .2], beton: [.16, .5] }[kind]; if (age) mod.X.patine(c, e, ...age);
    const k = { peint: 150, metro: 40, brique: 66, lambris: 84, pierre: 190, beton: 240 }[kind], t = x => { const q = new T.CanvasTexture(x); q.wrapS = q.wrapT = T.RepeatWrapping; q.repeat.set(1 / k, 1 / k); q.anisotropy = 8; return q; }, map = t(c); map.colorSpace = T.SRGBColorSpace; return { map, bump: t(e) };
  }
  const nu = () => cache.nu || (cache.nu = mod.M('#f5f3ee', { map: pics('peint').map, bumpMap: pics('peint').bump, bumpScale: .55, roughness: .92 }));
  function wallMat(w) {
    const k = w.m + (w.c || ''); if (cache[k]) return cache[k]; const p = cache['_' + w.m] || (cache['_' + w.m] = pics(w.m)), tint = w.m === 'peint' || w.m === 'metro';
    return (cache[k] = mod.M(tint ? Murs.COL[w.c][1] : '#ffffff', { map: p.map, bumpMap: p.bump, bumpScale: { peint: .55, metro: .8, brique: 2.2, lambris: 1.6, pierre: 3.2, beton: .5 }[w.m], roughness: w.m === 'metro' ? .22 : w.m === 'lambris' ? .7 : .92 }));
  }

  /* ----- Faces visibles des murs, avec leurs ouvertures -----
     { a, b, n : vers la pièce ou le dehors, room, ops: [[s0, s1, bas, haut]] } en cm */
  function faces(H, high, sillOf) {
    const g = geo(), F = [], ops = doc.openings.filter(wallOf).map(o => ({ o, q: openingXf(o) })), inR = (p, r) => G.inside(p, r.poly) && !r.holes.some(h => G.inside(p, h));
    function face(a, b, room, extra) {
      const l = G.dist(a, b); if (l < 1) return; const d = G.dirOf(a, b), n = { x: -d.y, y: d.x }, L = [];
      for (const { o, q } of ops) { if (Math.abs(G.cross(d, q.d)) > .02) continue; const v = { x: q.x - a.x, y: q.y - a.y }; if (Math.abs(G.dot(v, n) + q.t / 2) > 2) continue; const s = G.dot(v, d), s0 = Math.max(0, s - o.w / 2), s1 = Math.min(l, s + o.w / 2); if (s1 - s0 < 1) continue; const h0 = sillOf(o); const h1 = Math.min(H - 5, wallH(wallOf(o)), h0 + high(o)); if (h1 - h0 > 10) L.push([s0, s1, h0, h1]); }
      F.push({ a, b, l, d, n, room, ops: L.sort((x, y) => x[0] - y[0]), lows: extra && extra.stub ? (extra.hw < H ? [[0, l, extra.hw]] : []) : lowSpans(a, b), ...extra });
    }
    const loop = (P, room) => { const n = P.length, D = P.map((p, i) => G.dirOf(p, P[(i + 1) % n])); P.forEach((p, i) => face(p, P[(i + 1) % n], room, { in0: G.cross(D[(i + n - 1) % n], D[i]) > .05, in1: G.cross(D[i], D[(i + 1) % n]) > .05, out: room ? null : P })); };
    for (const r of g.rooms) { loop(r.poly, r); for (const h of r.holes) loop(h, r); } for (const o of g.outlines) loop(o, null);
    for (const w of doc.walls) { // cloisons ouvertes : les deux faces et le bout
      const l = G.len(w); if (l < 1) continue; const d = G.dirOf(w.a, w.b), n = { x: -d.y, y: d.x }, at = (s, k = 0) => ({ x: w.a.x + d.x * s + n.x * k, y: w.a.y + d.y * s + n.y * k }), J = junctions(w), hp = G.half(w, 1), hm = G.half(w, -1);
      for (let i = 1; i < J.length; i++) { const m = J[i - 1].s + J[i - 1].h, q = J[i].s - J[i].h, c = at((m + q) / 2), r = q - m > 1 && g.rooms.find(r => inR(c, r) && G.edgeDist(c, r.poly) > .5); if (!r) continue; face(at(m, hp), at(q, hp), r, { stub: 1, hw: wallH(w) }); face(at(q, -hm), at(m, -hm), r, { stub: 1, hw: wallH(w) }); }
      for (const [s, p] of [[0, w.a], [l, w.b]]) if (!doc.walls.some(o => o !== w && G.project(p, o.a, o.b).d < 1)) { const r = g.rooms.find(r => inR(p, r)); if (r) s ? face(at(s, hp), at(s, -hm), r, { stub: 1, hw: wallH(w) }) : face(at(s, -hm), at(s, hp), r, { stub: 1, hw: wallH(w) }); }
    }
    return F;
  }
  // morceaux pleins d'une face : [s0, s1, bas, haut]
  function panels(f, top) {
    const X = [...new Set([0, f.l, ...f.ops.flatMap(o => [o[0], o[1]]), ...f.lows.flatMap(o => [o[0], o[1]])])].sort((a, b) => a - b), P = [];
    for (let i = 1; i < X.length; i++) {
      const a = X[i - 1], b = X[i], m = (a + b) / 2; if (b - a < .05) continue; let cap = top; for (const [p, q, h] of f.lows) if (m > p && m < q) cap = Math.min(cap, h);
      let L = [[0, cap]]; for (const [p, q, c, d] of f.ops) if (m > p && m < q) L = L.flatMap(([u, v]) => [[u, Math.min(v, c)], [Math.max(u, d), v]]).filter(([u, v]) => v - u > .2);
      for (const [c, d] of L) { const z = P.find(o => Math.abs(o[1] - a) < .05 && Math.abs(o[2] - c) < .05 && Math.abs(o[3] - d) < .05); if (z) z[1] = b; else P.push([a, b, c, d]); }
    } return P.filter(o => o[1] - o[0] > .2);
  }
  const V = (f, s, h, k) => [f.a.x + f.d.x * s + f.n.x * k, h, f.a.y + f.d.y * s + f.n.y * k];
  // deux triangles tournés vers la pièce
  const tris = (o, A, B, C, D) => { o.push(...A, ...B, ...C, ...A, ...C, ...D); };
  function mesh(p, v, m, uv, col, n) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); if (n) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); else g.computeVertexNormals(); const o = new T.Mesh(g, m); p.add(o); return o; }

  const aoMat = new T.MeshBasicMaterial({ color: '#2b2117', transparent: true, vertexColors: true, depthWrite: false, side: T.DoubleSide });
  // peau des murs (couleur par pièce), plinthes et ombres douces d'un niveau
  function dress(p, { H, top, walk, F, facade, plinth, low, gi }) {
    const by = new Map(), base = [], ao = [], ac = [], dark = (Q, A) => { const [a, b, c, d] = Q, [i, j, k, l] = A; ao.push(...a, ...b, ...c, ...a, ...c, ...d); for (const x of [i, j, k, i, k, l]) ac.push(1, 1, 1, x); };
    for (const f of F) {
      const w = f.room ? Murs.clean((nameOf(f.room) || {}).mur) : facade, P = panels(f, top); f.mur = w;
      const lm = gi && gi(f, P); if (w || lm || f.room || walk) { const k = w ? w.m + (w.c || '') : 'nu', o = by.get(k) || by.set(k, { w, v: [], u: [], l: [] }).get(k), off = f.a.x * f.d.x + f.a.y * f.d.y; for (let [a, b, c, d] of P) { if (a < .1 && !f.in0) a -= .4; if (b > f.l - .1 && !f.in1) b += .4; if (!f.room && c < .1) c = -low; tris(o.v, V(f, a, c, .4), V(f, b, c, .4), V(f, b, d, .4), V(f, a, d, .4)); const x = off + a, y = off + b; o.u.push(x, c, y, c, y, d, x, c, y, d, x, d); for (const [s, h] of [[a, c], [b, c], [b, d], [a, c], [b, d], [a, d]]) if (lm) { const t = lm(s, h); o.l.push(t[0], t[1], 0, 2); } else o.l.push(0, 0, 0, 1); } }
      if (f.room && plinth(f.room)) for (const [a, b, c, d] of P) if (c < .1 && d > 9) { tris(base, V(f, a, 0, 1.3), V(f, b, 0, 1.3), V(f, b, 8, 1.3), V(f, a, 8, 1.3)); tris(base, V(f, a, 8, 1.3), V(f, b, 8, 1.3), V(f, b, 8, 0), V(f, a, 8, 0)); }
      if (!f.room) { if (!low) for (const [a, b, c, d] of P) if (c < .1) dark([V(f, a, 0, .8), V(f, b, 0, .8), V(f, b, Math.min(45, d), .8), V(f, a, Math.min(45, d), .8)], [.2, .2, 0, 0]); continue; }
      const z = Math.min(34, top);
      for (const [a, b, c, d] of P) { if (c < .1) dark([V(f, a, 0, .8), V(f, b, 0, .8), V(f, b, Math.min(z, d), .8), V(f, a, Math.min(z, d), .8)], [.2, .2, 0, 0]); if (walk && d > H - 1) { const e = Math.max(c, H - 38); dark([V(f, a, H, .8), V(f, b, H, .8), V(f, b, e, .8), V(f, a, e, .8)], [.2, .2, 0, 0]); } }
      if (!f.stub) { const s0 = f.ops.length ? f.ops[0][0] : f.l, s1 = f.ops.length ? f.l - f.ops[f.ops.length - 1][1] : f.l, e0 = Math.min(30, s0, f.l / 2), e1 = Math.min(30, s1, f.l / 2); const cap = s => f.lows.reduce((t, [p, q, h]) => (s > p && s < q ? Math.min(t, h) : t), top), c0 = cap(1), c1 = cap(f.l - 1); if (f.in0 && e0 > 2) dark([V(f, 0, 0, .9), V(f, 0, c0, .9), V(f, e0, c0, .9), V(f, e0, 0, .9)], [.17, .17, 0, 0]); if (f.in1 && e1 > 2) dark([V(f, f.l, 0, .9), V(f, f.l, c1, .9), V(f, f.l - e1, c1, .9), V(f, f.l - e1, 0, .9)], [.17, .17, 0, 0]); }
    }
    for (const { w, v, u, l } of by.values()) { const o = mesh(p, v, w ? wallMat(w) : nu(), u); if (gi) o.geometry.setAttribute('gi', new T.Float32BufferAttribute(l, 4)); o.receiveShadow = true; o.name = 'peau'; }
    if (base.length) { const o = mesh(p, base, mod.mat.porte); o.receiveShadow = true; o.name = 'plinthe'; }
    // anneau sombre au sol (et au plafond) le long des murs
    const ring = (P, h, k, W) => { const n = P.length, D = P.map((a, i) => G.dirOf(a, P[(i + 1) % n])), I = P.map((a, i) => { const c = D[(i + n - 1) % n], d = D[i], z = Math.max(.35, 1 + G.dot(c, d)); return { x: a.x + (-c.y - d.y) / z * W, y: a.y + (c.x + d.x) / z * W }; }); P.forEach((a, i) => { const j = (i + 1) % n, b = P[j]; dark([[a.x, h, a.y], [b.x, h, b.y], [I[j].x, h, I[j].y], [I[i].x, h, I[i].y]], [k, k, 0, 0]); }); };
    for (const r of new Set(F.filter(f => f.room).map(f => f.room))) for (const P of [r.poly, ...r.holes]) { ring(P, .9, .26, 32); if (walk) ring(P, H - .6, .17, 34); }
    if (!low) for (const P of new Set(F.filter(f => !f.room && f.out).map(f => f.out))) ring(P, .15, .34, 55);
    if (ao.length) { const o = mesh(p, ao, aoMat, null, ac, ao.map((_, i) => (i % 3 === 1 ? 1 : 0))); o.renderOrder = 2; o.name = 'ombre'; o.userData.soft = o.userData.edge = true; }
  }

  /* ----- Ombre douce sous les meubles ----- */
  let blob = null; function blobMat() {
    if (blob) return blob; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const d = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const f = v => { const t = Math.min(1, Math.min(v, 127 - v) / 22); return t * t * (3 - 2 * t); }; d.data[(y * 128 + x) * 4 + 3] = 255 * f(x) * f(y); } g.putImageData(d, 0, 0);
    return (blob = new T.MeshBasicMaterial({ color: '#1d150c', map: new T.CanvasTexture(c), transparent: true, opacity: .3, depthWrite: false }));
  }
  const plane = new T.PlaneGeometry(1, 1);
  function under(o, w, h) { const m = new T.Mesh(plane.clone(), blobMat()); m.scale.set(w + 22, h + 22, 1); m.rotation.x = -Math.PI / 2; m.position.y = 1.1; m.renderOrder = 1; m.userData.soft = true; m.name = 'ombre'; o.add(m); }
  return { nu, wallMat, SEASON, hours, sunAt, light, sky, setSky, faces, panels, dress, under };
};
