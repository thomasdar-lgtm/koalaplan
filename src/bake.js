/* Lumière indirecte d'un niveau : jour entrant par les ouvertures, rebonds du soleil et des murs.
   BakeCore est autonome (aucune dépendance) : la même fonction tourne dans un worker et dans la page. Longueurs en cm. */
self.BakeCore = function BakeCore() {
  // arbre de boîtes sur les triangles T (9 nombres chacun) ; ids : sous-ensemble de triangles
  function tree(T, ids) {
    const n = ids.length, idx = Uint32Array.from(ids), cx = new Float32Array(T.length / 9 * 3), bmin = new Float32Array(T.length / 3), bmax = new Float32Array(T.length / 3);
    for (let i = 0; i < T.length / 9; i++) for (let k = 0; k < 3; k++) { const a = T[i * 9 + k], b = T[i * 9 + 3 + k], c = T[i * 9 + 6 + k], lo = Math.min(a, b, c), hi = Math.max(a, b, c); bmin[i * 3 + k] = lo; bmax[i * 3 + k] = hi; cx[i * 3 + k] = (lo + hi) / 2; }
    const box = new Float32Array(Math.max(1, 2 * n) * 6), info = new Int32Array(Math.max(1, 2 * n) * 2); let used = 1; const todo = [[0, 0, n]]; // info : [enfant gauche ou début, nombre (0 : nœud)]
    while (todo.length) {
      const [node, s, e] = todo.pop(), o = node * 6, cmin = [1e9, 1e9, 1e9], cmax = [-1e9, -1e9, -1e9]; for (let k = 0; k < 3; k++) { box[o + k] = 1e9; box[o + 3 + k] = -1e9; }
      for (let i = s; i < e; i++) { const t = idx[i] * 3; for (let k = 0; k < 3; k++) { if (bmin[t + k] < box[o + k]) box[o + k] = bmin[t + k]; if (bmax[t + k] > box[o + 3 + k]) box[o + 3 + k] = bmax[t + k]; const c = cx[t + k]; if (c < cmin[k]) cmin[k] = c; if (c > cmax[k]) cmax[k] = c; } }
      const cnt = e - s; if (cnt <= 4) { info[node * 2] = s; info[node * 2 + 1] = cnt; continue; }
      let best = 1e30, ba = -1, bp = 0; const B = 12; for (let k = 0; k < 3; k++) { const w = cmax[k] - cmin[k]; if (w < 1e-4) continue; const c = new Int32Array(B), lo = [], hi = []; for (let b = 0; b < B; b++) { lo.push([1e9, 1e9, 1e9]); hi.push([-1e9, -1e9, -1e9]); }
        for (let i = s; i < e; i++) { const t = idx[i] * 3, b = Math.min(B - 1, (cx[t + k] - cmin[k]) / w * B | 0); c[b]++; for (let j = 0; j < 3; j++) { if (bmin[t + j] < lo[b][j]) lo[b][j] = bmin[t + j]; if (bmax[t + j] > hi[b][j]) hi[b][j] = bmax[t + j]; } }
        const ar = (l, h) => { const x = h[0] - l[0], y = h[1] - l[1], z = h[2] - l[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, R = new Float32Array(B); { const l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9]; let m = 0; for (let b = B - 1; b > 0; b--) { m += c[b]; for (let j = 0; j < 3; j++) { l[j] = Math.min(l[j], lo[b][j]); h[j] = Math.max(h[j], hi[b][j]); } R[b] = ar(l, h) * m; } }
        const l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9]; let m = 0; for (let b = 0; b < B - 1; b++) { m += c[b]; for (let j = 0; j < 3; j++) { l[j] = Math.min(l[j], lo[b][j]); h[j] = Math.max(h[j], hi[b][j]); } if (!m || m === cnt) continue; const v = ar(l, h) * m + R[b + 1]; if (v < best) { best = v; ba = k; bp = cmin[k] + w * (b + 1) / B; } } }
      let m = s; if (ba >= 0) { let i = s, j = e - 1; while (i <= j) { if (cx[idx[i] * 3 + ba] < bp) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t; } } m = i; } if (m <= s || m >= e) m = (s + e) >> 1;
      const l = used; used += 2; info[node * 2] = l; info[node * 2 + 1] = 0; todo.push([l, s, m], [l + 1, m, e]);
    }
    const st = new Int32Array(96), hit = { t: 0, tri: -1, back: false, u: 0, v: 0 };
    // premier triangle touché avant `far` ; any : s'arrête au premier trouvé
    function cast(ox, oy, oz, dx, dy, dz, far, any) {
      hit.tri = -1; hit.t = far; if (!n) return false; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0; st[sp++] = 0;
      while (sp) {
        const nd = st[--sp], o = nd * 6; let a = (box[o] - ox) * ix, b = (box[o + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a; a = (box[o + 1] - oy) * iy; b = (box[o + 4] - oy) * iy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; a = (box[o + 2] - oz) * iz; b = (box[o + 5] - oz) * iz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b;
        if (t1 < t0 || t1 < 0 || t0 > hit.t) continue; const c = info[nd * 2 + 1], f = info[nd * 2];
        if (!c) { const m = (box[f * 6] + box[f * 6 + 3] - box[f * 6 + 6] - box[f * 6 + 9]) * dx + (box[f * 6 + 1] + box[f * 6 + 4] - box[f * 6 + 7] - box[f * 6 + 10]) * dy + (box[f * 6 + 2] + box[f * 6 + 5] - box[f * 6 + 8] - box[f * 6 + 11]) * dz; if (m > 0) { st[sp++] = f; st[sp++] = f + 1; } else { st[sp++] = f + 1; st[sp++] = f; } continue; }
        for (let i = f; i < f + c; i++) {
          const q = idx[i] * 9, ax = T[q], ay = T[q + 1], az = T[q + 2], e1x = T[q + 3] - ax, e1y = T[q + 4] - ay, e1z = T[q + 5] - az, e2x = T[q + 6] - ax, e2y = T[q + 7] - ay, e2z = T[q + 8] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det < 1e-7 && det > -1e-7) continue;
          const k = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * k; if (u < 0 || u > 1) continue; const rx = ty * e1z - tz * e1y, ry = tz * e1x - tx * e1z, rz = tx * e1y - ty * e1x, v = (dx * rx + dy * ry + dz * rz) * k; if (v < 0 || u + v > 1) continue; const t = (e2x * rx + e2y * ry + e2z * rz) * k; if (t > .05 && t < hit.t) { hit.t = t; hit.tri = idx[i]; hit.back = det < 0; hit.u = u; hit.v = v; if (any) return true; }
        }
      }
      return hit.tri >= 0;
    }
    return { cast, hit };
  }
  /* Sondes : par pièce, une grille de points portant la lumière reçue dans six directions.
     rooms[r] = { x0, z0, y0, nx, ny, nz, dx, dy, dz, first, ok: Uint8Array } ; E : 18 nombres par sonde */
  const tmp = [0, 0, 0];
  function probe(R, E, x, y, z, nx, ny, nz) {
    const fx = Math.max(0, Math.min(R.nx - 1, (x - R.x0) / R.dx)), fy = Math.max(0, Math.min(R.ny - 1, (y - R.y0) / R.dy)), fz = Math.max(0, Math.min(R.nz - 1, (z - R.z0) / R.dz)), ix = Math.min(R.nx - 1, fx | 0), iy = Math.min(R.ny - 1, fy | 0), iz = Math.min(R.nz - 1, fz | 0), ax = nx * nx, ay = ny * ny, az = nz * nz, sx = nx > 0 ? 0 : 3, sy = ny > 0 ? 6 : 9, sz = nz > 0 ? 12 : 15; let W = 0, r = 0, g = 0, b = 0;
    for (let c = 0; c < 8; c++) { const jx = ix + (c & 1), jy = iy + (c >> 1 & 1), jz = iz + (c >> 2); if (jx >= R.nx || jy >= R.ny || jz >= R.nz) continue; const p = (jy * R.nz + jz) * R.nx + jx; if (!R.ok[p]) continue; const w = (1 - Math.abs(fx - jx)) * (1 - Math.abs(fy - jy)) * (1 - Math.abs(fz - jz)) + 1e-4, e = (R.first + p) * 18; W += w; r += w * (E[e + sx] * ax + E[e + sy] * ay + E[e + sz] * az); g += w * (E[e + sx + 1] * ax + E[e + sy + 1] * ay + E[e + sz + 1] * az); b += w * (E[e + sx + 2] * ax + E[e + sy + 2] * ay + E[e + sz + 2] * az); }
    if (!W) { let bd = 1e9, bp = -1; for (let p = 0; p < R.ok.length; p++) if (R.ok[p]) { const jx = p % R.nx, jz = (p / R.nx | 0) % R.nz, jy = p / (R.nx * R.nz) | 0, d = (fx - jx) ** 2 + (fy - jy) ** 2 + (fz - jz) ** 2; if (d < bd) { bd = d; bp = p; } } if (bp < 0) { tmp[0] = tmp[1] = tmp[2] = 0; return tmp; } const e = (R.first + bp) * 18; r = E[e + sx] * ax + E[e + sy] * ay + E[e + sz] * az; g = E[e + sx + 1] * ax + E[e + sy + 1] * ay + E[e + sz + 1] * az; b = E[e + sx + 2] * ax + E[e + sy + 2] * ay + E[e + sz + 2] * az; W = 1; }
    tmp[0] = r / W; tmp[1] = g / W; tmp[2] = b / W; return tmp;
  }
  /* I : tris, alb (couleur par triangle), vs (3 points d'éclairage par triangle, ou -1), troom (pièce du triangle, -1 dehors), shell (triangles de la coque)
         pos, nor, sroom (points des murs, sols, plafonds), nb (voisins pour lisser), rooms, probePos, probeRoom, portals [{ c, u, v, n, room, light }], open (pièces à ciel ouvert), sun { d, e }, sky { top, hor, gnd }, rays */
  function run(I, say) {
    const nT = I.tris.length / 9, nS = I.pos.length / 3, nP = I.probePos.length / 3, all = [], sh = []; for (let i = 0; i < nT; i++) { all.push(i); if (I.shell[i]) sh.push(i); } const full = tree(I.tris, all), shell = tree(I.tris, sh), PI = Math.PI, [sx, sy, sz] = I.sun.d;
    const D = [], N = I.rays, ga = PI * (3 - Math.sqrt(5)); for (let i = 0; i < N; i++) { const r = Math.sqrt((i + .5) / N), a = i * ga; D.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
    const sky = (dy, o) => { if (dy < 0) { o[0] = I.sky.gnd[0]; o[1] = I.sky.gnd[1]; o[2] = I.sky.gnd[2]; } else { const k = Math.min(1, dy * 1.4); for (let j = 0; j < 3; j++) o[j] = I.sky.hor[j] + (I.sky.top[j] - I.sky.hor[j]) * k; } }, L = [0, 0, 0], out = [0, 0, 0];
    // jour direct par les ouvertures (ou lampe de plafond), visibilité comprise
    function day(B, x, y, z, nx, ny, nz, room, o) {
      o[0] = o[1] = o[2] = 0;
      for (const p of I.portals) {
        const own = p.room === room; if (p.light && !own) continue; const gx = p.c[0] - x, gy = p.c[1] - y, gz = p.c[2] - z, d2 = gx * gx + gy * gy + gz * gz; if (!own && d2 > 1.2e6) continue; const side = gx * p.n[0] + gy * p.n[1] + gz * p.n[2]; if (side >= -1) continue; // p.n regarde l'intérieur
        const lu = Math.hypot(...p.u), lv = Math.hypot(...p.v), q = own ? I.grid : 2, mu = Math.max(1, Math.min(8, Math.round(lu / 60 * q / 2))) + (own ? 1 : 0), mv = Math.max(1, Math.min(8, Math.round(lv / 60 * q / 2))) + (own ? 1 : 0), dA = 4 * lu * lv / (mu * mv); let sum = 0;
        for (let i = 0; i < mu; i++) for (let j = 0; j < mv; j++) {
          const a = (i + .5) / mu * 2 - 1, b = (j + .5) / mv * 2 - 1; let dx = gx + p.u[0] * a + p.v[0] * b, dy = gy + p.u[1] * a + p.v[1] * b, dz = gz + p.u[2] * a + p.v[2] * b; const r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2); dx /= r; dy /= r; dz /= r; const cs = dx * nx + dy * ny + dz * nz, cp = -(dx * p.n[0] + dy * p.n[1] + dz * p.n[2]); if (cs <= .001 || cp <= 0) continue; let g = cs * cp * dA / (r2 + dA * .3); if (sum + g > PI) g = PI - sum; if (g <= 0) continue;
          const hit = B.cast(x, y, z, dx, dy, dz, p.light ? r - 3 : r + 500, false); if (hit && B.hit.t < r - 3) continue; sum += g; const k = hit ? .3 : 1; if (p.light) { L[0] = p.light[0]; L[1] = p.light[1]; L[2] = p.light[2]; } else sky(dy, L); o[0] += L[0] * g * k; o[1] += L[1] * g * k; o[2] += L[2] * g * k;
        }
      }
    }
    const Bt = new Float32Array(nT * 9); // lumière renvoyée aux trois coins de chaque triangle
    const E0 = new Float32Array(nS * 3), S0 = new Float32Array(nS * 3), G = new Float32Array(nS * 3), PE = new Float32Array(nP * 18), PD = new Float32Array(nP * 18), dirs6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const bad = Uint8Array.from(I.skip), fill = A => { const ok = Uint8Array.from(bad, v => !v); for (let k = 0; k < 60; k++) { const L = []; for (let i = 0; i < nS; i++) { if (ok[i]) continue; let c = 0, r = 0, g = 0, b = 0; for (let q = I.nbStart[i]; q < I.nbStart[i + 1]; q++) { const j = I.nb[q]; if (ok[j]) { c++; r += A[j * 3]; g += A[j * 3 + 1]; b += A[j * 3 + 2]; } } if (c) L.push([i, r / c, g / c, b / c]); } if (!L.length) break; for (const [i, r, g, b] of L) { ok[i] = 1; A[i * 3] = r; A[i * 3 + 1] = g; A[i * 3 + 2] = b; } } };
    const sunAt = (B, x, y, z, nx, ny, nz) => { const c = nx * sx + ny * sy + nz * sz; return c > .01 && !B.cast(x, y, z, sx, sy, sz, 1e5, true) ? c : 0; };
    let done = 0; const work = nS * 3 + nP * 18, tick = k => { done += k; if (say) say(Math.min(1, done / work)); };
    for (let i = 0; i < nS; i++) { if (!(i & 255)) tick(256); if (bad[i]) continue; const a = i * 3, x = I.pos[a], y = I.pos[a + 1], z = I.pos[a + 2], nx = I.nor[a], ny = I.nor[a + 1], nz = I.nor[a + 2]; day(full, x, y, z, nx, ny, nz, I.sroom[i], out); E0[a] = out[0]; E0[a + 1] = out[1]; E0[a + 2] = out[2]; const s = sunAt(full, x, y, z, nx, ny, nz); S0[a] = s * I.sun.e[0]; S0[a + 1] = s * I.sun.e[1]; S0[a + 2] = s * I.sun.e[2]; }
    for (let i = 0; i < nP; i++) for (let k = 0; k < 6; k++) { const n = dirs6[k], a = i * 18 + k * 3; day(shell, I.probePos[i * 3], I.probePos[i * 3 + 1], I.probePos[i * 3 + 2], n[0], n[1], n[2], I.probeRoom[i], out); PD[a] = out[0]; PD[a + 1] = out[1]; PD[a + 2] = out[2]; } tick(nP * 6);
    const Ts = new Float32Array(nT * 3), Tn = new Float32Array(nT * 3), Tc = new Float32Array(nT * 3); // triangles des meubles et des boiseries : soleil direct au centre
    for (let i = 0; i < nT; i++) { const q = i * 9, t = i * 3, T = I.tris, ax = T[q + 3] - T[q], ay = T[q + 4] - T[q + 1], az = T[q + 5] - T[q + 2], bx = T[q + 6] - T[q], by = T[q + 7] - T[q + 1], bz = T[q + 8] - T[q + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; Tn[t] = nx; Tn[t + 1] = ny; Tn[t + 2] = nz; for (let j = 0; j < 3; j++) Tc[t + j] = (T[q + j] + T[q + 3 + j] + T[q + 6 + j]) / 3; if (I.vs[t] >= 0 || I.troom[i] < 0) continue; const s = l > 40 ? sunAt(full, Tc[t] + nx * .3, Tc[t + 1] + ny * .3, Tc[t + 2] + nz * .3, nx, ny, nz) : 0; for (let j = 0; j < 3; j++) Ts[t + j] = s * I.sun.e[j]; }
    const outE = (ny, j) => PI * ((1 + ny) / 2 * (I.sky.hor[j] + I.sky.top[j]) / 2 + (1 - ny) / 2 * I.sky.gnd[j]) + I.sun.e[j] * .3;
    function radiate(P) { for (let i = 0; i < nT; i++) { const t = i * 3, r = I.troom[i]; let e = null; if (I.vs[t] < 0 && r >= 0) e = probe(I.rooms[r], P, Tc[t], Tc[t + 1], Tc[t + 2], Tn[t], Tn[t + 1], Tn[t + 2]); for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const s = I.vs[t + k]; Bt[i * 9 + k * 3 + j] = I.alb[t + j] * (s >= 0 ? E0[s * 3 + j] + S0[s * 3 + j] + G[s * 3 + j] : e ? e[j] + Ts[t + j] : outE(Tn[t + 1], j)); } } }
    function gather(B, x, y, z, nx, ny, nz, open, m, o) {
      const sg = nz >= 0 ? 1 : -1, a = -1 / (sg + nz), b = nx * ny * a, t1x = 1 + sg * nx * nx * a, t1y = sg * b, t1z = -sg * nx, t2x = b, t2y = sg + ny * ny * a, t2z = -ny; o[0] = o[1] = o[2] = 0; let c = 0, back = 0;
      for (let i = 0; i < N; i += m) { c++; const d = D[i], dx = t1x * d[0] + t2x * d[1] + nx * d[2], dy = t1y * d[0] + t2y * d[1] + ny * d[2], dz = t1z * d[0] + t2z * d[1] + nz * d[2]; if (B.cast(x, y, z, dx, dy, dz, 1e5, false)) { if (B.hit.back) { back++; continue; } const q = B.hit.tri * 9, u = B.hit.u, v = B.hit.v, w = 1 - u - v; for (let j = 0; j < 3; j++) o[j] += w * Bt[q + j] + u * Bt[q + 3 + j] + v * Bt[q + 6 + j]; } else if (open) { sky(dy, L); for (let j = 0; j < 3; j++) o[j] += PI * L[j]; } }
      for (let j = 0; j < 3; j++) o[j] /= c; return back / c;
    }
    PE.set(PD); for (let i = 0; i < nS; i++) if (!bad[i] && gather(full, I.pos[i * 3], I.pos[i * 3 + 1], I.pos[i * 3 + 2], I.nor[i * 3], I.nor[i * 3 + 1], I.nor[i * 3 + 2], 0, Math.ceil(N / 16), out) > .35) bad[i] = 1; fill(E0); fill(S0); radiate(PE);
    for (let pass = 0; pass < 2; pass++) {
      const NG = new Float32Array(nS * 3), m = pass ? 1 : 2;
      for (let i = 0; i < nS; i++) { if (!(i & 255)) tick(256); if (bad[i]) continue; const a = i * 3; gather(full, I.pos[a], I.pos[a + 1], I.pos[a + 2], I.nor[a], I.nor[a + 1], I.nor[a + 2], I.open[I.sroom[i]], m, out); NG[a] = out[0]; NG[a + 1] = out[1]; NG[a + 2] = out[2]; } fill(NG);
      for (let k = 0; k < I.smooth; k++) { const Z = NG.slice(); for (let i = 0; i < nS; i++) for (let j = 0; j < 3; j++) { let s = Z[i * 3 + j] * 2, c = 2; for (let q = I.nbStart[i]; q < I.nbStart[i + 1]; q++) { s += Z[I.nb[q] * 3 + j]; c++; } NG[i * 3 + j] = s / c; } }
      for (let i = 0; i < nP; i++) for (let k = 0; k < 6; k++) { const n = dirs6[k], a = i * 18 + k * 3; gather(shell, I.probePos[i * 3], I.probePos[i * 3 + 1], I.probePos[i * 3 + 2], n[0], n[1], n[2], I.open[I.probeRoom[i]], m, out); for (let j = 0; j < 3; j++) PE[a + j] = PD[a + j] + out[j]; } tick(nP * 6);
      G.set(NG); radiate(PE);
    }
    for (let i = 0; i < nS * 3; i++) E0[i] += G[i]; return { E: E0, P: PE };
  }
  return { tree, probe, run };
};
// Dans un worker. En qualité fine, un premier résultat léger est envoyé avant le calcul complet.
if (typeof document === 'undefined' && typeof self !== 'undefined' && self.postMessage) self.onmessage = e => {
  const I = e.data; let l = 0; const say = (a, b) => p => { const t = Date.now(); if (t - l > 120) { l = t; self.postMessage({ p: a + (b - a) * p }); } }, send = (k, r) => self.postMessage({ [k]: r }, [r.E.buffer, r.P.buffer]);
  if (I.fine) send('draft', self.BakeCore().run({ ...I, rays: 48, grid: 3, smooth: 3 }, say(0, .2))); send('r', self.BakeCore().run(I, say(I.fine ? .2 : 0, 1)));
};
