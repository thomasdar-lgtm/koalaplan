/* Belle lumière de la visite 3D : prépare le calcul de bake.js, l'applique aux murs et aux meubles, puis gère reflets et image fine à l'arrêt. */
window.Lumiere = function (T, mod, ren, scene, amb) {
  const Q = { belle: { cell: 34, grid: 4, rays: 96, smooth: 3, size: 1024 }, superbe: { cell: 20, grid: 6, rays: 224, smooth: 5, size: 2048, fine: true } };
  const blank = new T.DataTexture(new Uint16Array(4), 1, 1, T.RGBAFormat, T.HalfFloatType); blank.needsUpdate = true; const noCube = new T.WebGLCubeRenderTarget(4);
  const U = { gOn: { value: 0 }, gK: { value: new T.Vector3(1, 1, 1) }, gSun: { value: 1 }, gMap: { value: blank }, gSize: { value: 1 }, gRef: { value: 0 }, gCube: { value: noCube.texture }, gLo: { value: new T.Vector3() }, gHi: { value: new T.Vector3() }, gAt: { value: new T.Vector3() } };
  /* ----- Matières : l'attribut gi vaut (r,v,b,0) lumière au sommet, (u,v,0,2) case de l'image de lumière, absent = éclairage simple ----- */
  const ch = T.ShaderChunk, begin = ch.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= mix( vec3( 1. ), gSun * gK, gW );\n#else\ndirectLight.color *= 1. - gW;\n#endif');
  function hook(s) {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 gi;varying vec4 vGi;varying vec3 vGp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGi=gi;vGp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = `varying vec4 vGi;varying vec3 vGp;uniform float gOn,gSize,gRef,gSun;uniform vec3 gK,gLo,gHi,gAt;uniform sampler2D gMap;uniform samplerCube gCube;
vec3 gCubic(vec2 uv){vec2 p=uv*gSize-.5,i=floor(p),f=p-i,f2=f*f,f3=f2*f;vec2 a=(1.-3.*f+3.*f2-f3)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6.,s=a+b,t=c+d,x=(i-.5+b/s)/gSize,y=(i+1.5+d/t)/gSize;
return (texture2D(gMap,vec2(x.x,x.y)).rgb*s.x+texture2D(gMap,vec2(y.x,x.y)).rgb*t.x)*s.y+(texture2D(gMap,vec2(x.x,y.y)).rgb*s.x+texture2D(gMap,vec2(y.x,y.y)).rgb*t.x)*t.y;}
` + s.fragmentShader.replace('#include <lights_fragment_begin>', 'float gW=(vGi.w<.5||vGi.w>1.5)?gOn:0.;\n' + begin).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
if(gW>0.){vec3 gE=max(vGi.w>1.5?gCubic(vGi.xy):vGi.rgb,vec3(0.))*gK;gE*=pow(clamp(dot(gE,vec3(.2126,.7152,.0722))/2.6,.02,4.),-.24);irradiance=mix(irradiance,gE,gW);
#ifdef USE_ENVMAP
iblIrradiance*=1.-gW;radiance*=1.-gW*gRef;
#endif
}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if(gW*gRef>0.&&material.roughness<.8){vec3 wn=inverseTransformDirection(normal,viewMatrix),wv=normalize(vGp-cameraPosition),r=reflect(wv,wn);r+=(1.-step(1e-4,abs(r)))*1e-3;vec3 ra=(gHi-vGp)/r,rb=(gLo-vGp)/r,m=max(ra,rb);float t=max(min(min(m.x,m.y),m.z),0.);vec3 e=smoothstep(gLo-.25,gLo,vGp)*(1.-smoothstep(gHi,gHi+.25,vGp));
vec3 rd=mix(vGp+r*t-gAt,r,.12),gc=textureLod(gCube,rd,sqrt(material.roughness)*6.2).rgb;gc=clamp(gc,vec3(0.),vec3(4.));if(gc.r>=0.&&gc.g>=0.&&gc.b>=0.)reflectedLight.indirectSpecular+=gc*EnvironmentBRDF(normal,normalize(vViewPosition),material.specularColor,material.specularF90,material.roughness)*gW*gRef*e.x*e.y*e.z;}`);
  }
  const patch = o => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.isMeshStandardMaterial && m.onBeforeCompile !== hook) { m.onBeforeCompile = hook; m.needsUpdate = true; } };

  /* ----- Plan de l'image de lumière ----- */
  let q = 'belle', plan = null, map = null, half = null, rec = null;
  function begin2(quality) { q = quality; const S = Q[q].size; plan = { S, x: 1, y: 1, h: 0, cell: Q[q].cell, levels: [], full: false }; U.gSize.value = S; if (!map || map.image.width !== S) { if (map) map.dispose(); half = new Uint16Array(S * S * 4); map = new T.DataTexture(half, S, S, T.RGBAFormat, T.HalfFloatType); map.minFilter = map.magFilter = T.LinearFilter; map.generateMipmaps = false; U.gMap.value = map; } }
  function rect(w, h) {
    let nx = Math.max(2, Math.ceil(w / plan.cell) + 1), ny = Math.max(2, Math.ceil(h / plan.cell) + 1); nx = Math.min(nx, 400); ny = Math.min(ny, 400); if (plan.x + nx + 2 > plan.S) { plan.x = 1; plan.y += plan.h + 2; plan.h = 0; } if (plan.y + ny + 2 > plan.S) { plan.full = true; return null; }
    const r = { x: plan.x, y: plan.y, nx, ny }; plan.x += nx + 2; plan.h = Math.max(plan.h, ny); return r;
  }
  const uvIn = (r, u, v) => [(r.x + .5 + Math.max(0, Math.min(1, u)) * (r.nx - 1)) / plan.S, (r.y + .5 + Math.max(0, Math.min(1, v)) * (r.ny - 1)) / plan.S], IN = 2.5;
  const inRoom = (p, r) => G.inside(p, r.poly) && !r.holes.some(h => G.inside(p, h));
  // un niveau : ses pièces, leurs hauteurs de plafond et leurs rectangles de sol et de plafond
  function level(L, rooms, tops, holesF, holesC, lim) {
    const K = { L, lim, rooms, R: [], faces: [] }; plan.levels.push(K);
    rooms.forEach((r, i) => { const xs = r.poly.map(p => p.x), ys = r.poly.map(p => p.y), b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; K.R.push({ r, i, b, top: tops[i] || L.H, open: !tops[i], floor: rect(b.x1 - b.x0, b.y1 - b.y0), ceil: tops[i] ? rect(b.x1 - b.x0, b.y1 - b.y0) : null, holesF, holesC }); });
    const at = (b, rc) => (x, y) => uvIn(rc, (x - b.x0 - IN) / (b.x1 - b.x0 - 2 * IN), (y - b.y0 - IN) / (b.y1 - b.y0 - 2 * IN));
    K.R.forEach(o => {
      const m = L.floors[o.i], P = m.geometry.attributes.position, a = []; if (o.floor) { const f = at(o.b, o.floor); for (let i = 0; i < P.count; i++) { const t = f(P.getX(i), -P.getY(i)); a.push(t[0], t[1], 0, 2); } m.geometry.setAttribute('gi', new T.Float32BufferAttribute(a, 4)); } else m.geometry.deleteAttribute('gi');
      if (!o.ceil) return; const s = new T.Shape(o.r.poly.map(p => new T.Vector2(p.x, p.y))); for (const h of [...o.r.holes, ...holesC.filter(c => c.every(p => G.inside(p, o.r.poly)))]) s.holes.push(new T.Path(h.map(p => new T.Vector2(p.x, p.y)))); const g = new T.ShapeGeometry(s), c = new T.Mesh(g, ceilMat), f = at(o.b, o.ceil), z = []; for (let i = 0; i < g.attributes.position.count; i++) { const t = f(g.attributes.position.getX(i), g.attributes.position.getY(i)); z.push(t[0], t[1], 0, 2); } g.setAttribute('gi', new T.Float32BufferAttribute(z, 4)); c.rotation.x = Math.PI / 2; c.position.y = o.top - .5; c.receiveShadow = true; c.name = 'plafond'; L.shell.add(c);
    });
    return (f, P) => { if (!f.room) return null; const i = rooms.findIndex(r => r === f.room || (r.label.x === f.room.label.x && r.label.y === f.room.label.y)); if (i < 0) return null; const h = Math.max(...P.map(p => p[3]), 0); if (!(h > 1)) return null; const rc = rect(f.l, h); if (!rc) return null; K.faces.push({ f, P, i, h, rc }); return (s, y) => uvIn(rc, (s - IN) / Math.max(1, f.l - 2 * IN), (y - IN) / Math.max(1, h - 2 * IN)); };
  }
  const ceilMat = mod.M('#f8f6f2', { roughness: .95 });
  /* ----- Scène pour le calcul ----- */
  const avg = new Map(); function colour(m) {
    const c = m.color.clone(); if (m.map && m.map.image) { let v = avg.get(m.map); if (!v) { const k = document.createElement('canvas'); k.width = k.height = 1; const g = k.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(m.map.image, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; v = new T.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, T.SRGBColorSpace); avg.set(m.map, v); } c.multiply(v); } const y = c.r * .2126 + c.g * .7152 + c.b * .0722; return [c.r, c.g, c.b].map(v => Math.min(.8, v + (y - v) * .35)); // rebonds un peu moins colorés
  }
  function input(K, sun, sky, openings) {
    const { L, R } = K, q0 = Q[q], tris = [], alb = [], vs = [], troom = [], shell = [], pos = [], nor = [], sroom = [], skip = [], nb = [], nbStart = [0], where = p => { const i = R.findIndex(o => inRoom(p, o.r)); return i; }, near = p => { let b = -1, d = 45; R.forEach((o, i) => { const e = G.edgeDist(p, o.r.poly); if (e < d) { d = e; b = i; } }); return b; };
    const tri = (a, b, c, col, room, sh, s) => { tris.push(...a, ...b, ...c); alb.push(...col); troom.push(room); shell.push(sh); vs.push(...(s || [-1, -1, -1])); };
    // une grille de points sur un rectangle ; P(u, v) donne la position en cm, ok(p) si le point est sur la surface
    const grids = []; function grid(rc, room, n, P, ok) { const s0 = pos.length / 3; for (let j = 0; j < rc.ny; j++) for (let i = 0; i < rc.nx; i++) { const p = P(i / (rc.nx - 1), j / (rc.ny - 1)); pos.push(...p); nor.push(...n); sroom.push(room); skip.push(ok(p) ? 0 : 1); } for (let j = 0; j < rc.ny; j++) for (let i = 0; i < rc.nx; i++) { if (i) nb.push(s0 + j * rc.nx + i - 1); if (i < rc.nx - 1) nb.push(s0 + j * rc.nx + i + 1); if (j) nb.push(s0 + (j - 1) * rc.nx + i); if (j < rc.ny - 1) nb.push(s0 + (j + 1) * rc.nx + i); nbStart.push(nb.length); } grids.push({ rc, s0 }); return (u, v) => s0 + Math.round(Math.max(0, Math.min(1, v)) * (rc.ny - 1)) * rc.nx + Math.round(Math.max(0, Math.min(1, u)) * (rc.nx - 1)); }
    const STEP = 45;
    for (const o of R) {
      const { b } = o, w = b.x1 - b.x0, d = b.y1 - b.y0; for (const [rc, n, h, up] of [[o.floor, [0, 1, 0], 1.6, 1], [o.ceil, [0, -1, 0], o.top - 1.6, 0]]) {
        if (!rc) continue; const holes = up ? o.holesF : o.holesC, id = grid(rc, o.i, n, (u, v) => [b.x0 + IN + u * (w - 2 * IN), h, b.y0 + IN + v * (d - 2 * IN)], p => { const c = { x: p[0], y: p[2] }; return p[1] < K.lim(c) - 1 && inRoom(c, o.r) && !holes.some(k => G.inside(c, k)); }), col = colour(up ? L.floors[o.i].material : ceilMat), nx = Math.ceil(w / STEP), ny = Math.ceil(d / STEP), y = up ? .7 : o.top - .7;
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, e]) => [b.x0 + w * a / nx, b.y0 + d * e / ny]); if (!c.every(([x, z]) => { const p = { x: x + (b.x0 + w / 2 - x) * .002, y: z + (b.y0 + d / 2 - z) * .002 }; return inRoom(p, o.r) && y < K.lim(p) + .5 && !holes.some(k => G.inside(p, k)); })) continue; const V = c.map(([x, z]) => [x, y, z]), S = c.map(([x, z]) => id((x - b.x0) / w, (z - b.y0) / d)), k = up ? [0, 3, 2, 1] : [0, 1, 2, 3]; tri(V[k[0]], V[k[1]], V[k[2]], col, o.i, 1, [S[k[0]], S[k[1]], S[k[2]]]); tri(V[k[0]], V[k[2]], V[k[3]], col, o.i, 1, [S[k[0]], S[k[2]], S[k[3]]]); }
      }
    }
    for (const { f, P, i, h, rc } of K.faces) {
      const under = p => p[1] < K.lim({ x: p[0], y: p[2] }) - 2, at = (s, y, k) => [f.a.x + f.d.x * s + f.n.x * k, y, f.a.y + f.d.y * s + f.n.y * k], id = grid(rc, i, [f.n.x, 0, f.n.y], (u, v) => at(IN + u * Math.max(1, f.l - 2 * IN), IN + v * Math.max(1, h - 2 * IN), 1.4), p => { const s = (p[0] - f.a.x) * f.d.x + (p[2] - f.a.y) * f.d.y; return under(p) && P.some(([a, b, c, d]) => s >= a && s <= b && p[1] >= c && p[1] <= d); }), col = colour(f.mur ? amb.wallMat(f.mur) : mod.mat.mur);
      for (const [a, b, c, d] of P) { const nx = Math.ceil((b - a) / STEP), ny = Math.ceil((d - c) / STEP); for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { const E = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([e, g]) => [a + (b - a) * e / nx, c + (d - c) * g / ny]), V = E.map(([s, z]) => at(s, z, .4)); if (!V.some(under)) continue; const S = E.map(([s, z]) => id(s / f.l, z / h)); const A = V[0], B = V[1], C = V[2], n = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), m = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]), k = n * f.n.x + m * f.n.y > 0 ? [0, 1, 2, 3] : [0, 3, 2, 1]; tri(V[k[0]], V[k[1]], V[k[2]], col, i, 1, [S[k[0]], S[k[1]], S[k[2]]]); tri(V[k[0]], V[k[2]], V[k[3]], col, i, 1, [S[k[0]], S[k[2]], S[k[3]]]); } }
    }
    // reste de la maison : murs bruts, boiseries et meubles
    L.g.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(L.g.matrixWorld).invert(), M = new T.Matrix4(), v = new T.Vector3(); K.meshes = [];
    const walkM = (o, sh, vis) => { if (!vis || o === L.ceil) return; const s2 = o === L.shell ? 1 : sh; if (o.isMesh && o.name !== 'peau' && o.name !== 'plafond' && !o.userData.soft) { K.meshes.push([o, sh]); addMesh(o, sh); } for (const c of o.children) walkM(c, s2, c.visible); };
    const addMesh = (o, sh) => {
      const mats = Array.isArray(o.material) ? o.material : [o.material]; if (mats[0].transparent) return; const g = o.geometry, A = g.attributes.position, ix = g.index, n = ix ? ix.count : A.count, V = []; M.multiplyMatrices(inv, o.matrixWorld); const flip = M.determinant() < 0; for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(M); V.push([v.x, v.y, v.z]); }
      const cols = mats.map(colour), gs = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }], fl = L.floors.includes(o); let room = -1; if (!sh && !fl) { const c = V.reduce((s, p) => [s[0] + p[0], s[2] ? s[1] : s[1], s[2] + p[2]], [0, 0, 0]), p = { x: c[0] / V.length, y: c[2] / V.length }; room = where(p); if (room < 0) room = near(p); }
      for (const gr of gs) for (let i = gr.start; i < Math.min(n, gr.start + gr.count); i += 3) { const [a, b, c] = [0, 1, 2].map(k => V[ix ? ix.getX(i + k) : i + k]); let r = room; if (sh || fl) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], X = uy * wz - uz * wy, Z = ux * wy - uy * wx, l = Math.hypot(X, uz * wx - ux * wz, Z) || 1; r = where({ x: (a[0] + b[0] + c[0]) / 3 + X / l * 8, y: (a[2] + b[2] + c[2]) / 3 + Z / l * 8 }); } if (flip) tri(a, c, b, cols[gr.materialIndex || 0] || cols[0], r, sh || fl ? 1 : 0); else tri(a, b, c, cols[gr.materialIndex || 0] || cols[0], r, sh || fl ? 1 : 0); }
    };
    walkM(L.g, 0, true); if (L.ceil) L.ceil.traverse(o => { if (!o.isMesh) return; if (o.name === 'rampant') K.meshes.push([o, 1]); const A = o.geometry.attributes.position, ix = o.geometry.index; M.multiplyMatrices(inv, o.matrixWorld); const V = []; for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(M); V.push([v.x, v.y, v.z]); } for (let i = 0; i < (ix ? ix.count : A.count); i += 3) { let [a, b, c] = [0, 1, 2].map(k => V[ix ? ix.getX(i + k) : i + k]); if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) [b, c] = [c, b]; tri(a, c, b, [.8, .79, .77], where({ x: (a[0] + b[0] + c[0]) / 3, y: (a[2] + b[2] + c[2]) / 3 }), 1); } });
    // sondes par pièce
    const probePos = [], probeRoom = [], rooms = R.map(o => { const { b } = o, w = b.x1 - b.x0, d = b.y1 - b.y0, nx = Math.max(2, Math.min(24, Math.round(w / 55))), nz = Math.max(2, Math.min(24, Math.round(d / 55))), ny = 4, r = { x0: b.x0 + 8, z0: b.y0 + 8, y0: 12, nx, ny, nz, dx: Math.max(1, w - 16) / (nx - 1), dz: Math.max(1, d - 16) / (nz - 1), dy: (o.top - 24) / (ny - 1), first: probePos.length / 3, ok: new Uint8Array(nx * ny * nz) }; for (let y = 0, p = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++, p++) { const c = { x: r.x0 + x * r.dx, y: r.z0 + z * r.dz }; r.ok[p] = r.y0 + y * r.dy < K.lim(c) - 8 && inRoom(c, o.r) && G.edgeDist(c, o.r.poly) > 3 ? 1 : 0; probePos.push(c.x, r.y0 + y * r.dy, c.y); probeRoom.push(o.i); } return r; });
    // ouvertures sur le dehors ; plafonnier doux dans les pièces sans jour
    const portals = [], lit = new Set(), side = (x, n, k) => where({ x: x.x + n.x * k, y: x.y + n.y * k });
    for (const o of openings) { const n = { x: -o.d.y, y: o.d.x }, k = o.t / 2 + 12, a = side(o, n, k), b = side(o, n, -k); if ((a < 0) === (b < 0)) continue; const s = a >= 0 ? 1 : -1, rm = a >= 0 ? a : b, w = Math.min(o.w, 1200); lit.add(rm); portals.push({ c: [o.x, (o.h0 + o.h1) / 2, o.y], u: [o.d.x * w / 2, 0, o.d.y * w / 2], v: [0, (o.h1 - o.h0) / 2, 0], n: [n.x * s, 0, n.y * s], room: rm, light: null }); }
    K.lamps = []; for (const o of R) if (!lit.has(o.i) && !o.open) { const p = o.r.label, m = Math.min(50, G.edgeDist(p, o.r.poly) * .5), e = Math.min(26, o.r.area / 1e4 * 2.4 + 5) / (m * m * 4 / 1e4); K.lamps.push(o.i); portals.push({ c: [p.x, o.top - 3, p.y], u: [m, 0, 0], v: [0, 0, m], n: [0, -1, 0], room: o.i, light: [e * .28, e * .27, e * .245] }); }
    const f32 = a => new Float32Array(a), i32 = a => new Int32Array(a), u8 = a => new Uint8Array(a);
    K.grids = grids; return { tris: f32(tris), alb: f32(alb), vs: i32(vs), troom: i32(troom), shell: u8(shell), pos: f32(pos), nor: f32(nor), sroom: i32(sroom), skip: u8(skip), nb: i32(nb), nbStart: i32(nbStart), rooms, probePos: f32(probePos), probeRoom: i32(probeRoom), portals, open: u8(R.map(o => (o.open ? 1 : 0))), sun, sky, rays: q0.rays, grid: q0.grid, smooth: q0.smooth, fine: !!q0.fine };
  }
  const ready = L => L.g.traverse(o => { if (!o.isMesh || o.userData.soft || o.geometry.attributes.gi) return; const n = o.geometry.attributes.position.count, a = new Float32Array(n * 4); for (let i = 3; i < a.length; i += 4) a[i] = 1; o.geometry.setAttribute('gi', new T.BufferAttribute(a, 4)); });
  /* ----- Résultat ----- */
  function put(K, I, r) {
    const S = plan.S, H = T.DataUtils.toHalfFloat, one = H(1); for (const { rc, s0 } of K.grids) for (let j = -1; j <= rc.ny; j++) for (let i = -1; i <= rc.nx; i++) { const a = (s0 + Math.max(0, Math.min(rc.ny - 1, j)) * rc.nx + Math.max(0, Math.min(rc.nx - 1, i))) * 3, b = ((rc.y + j) * S + rc.x + i) * 4; half[b] = H(r.E[a]); half[b + 1] = H(r.E[a + 1]); half[b + 2] = H(r.E[a + 2]); half[b + 3] = one; } map.needsUpdate = true;
    const C = self.BakeCore(), { L, R } = K, inv = new T.Matrix4().copy(L.g.matrixWorld).invert(), M = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3(), n = new T.Vector3(), where = p => R.findIndex(o => inRoom(p, o.r));
    const pick = p => { let b = where(p), d = 45; if (b < 0) R.forEach((o, i) => { const e = G.edgeDist(p, o.r.poly); if (e < d) { d = e; b = i; } }); return b; };
    const write = (g, a) => { const t = g.attributes.gi; if (!t) return; if (a) t.array.set(a); else for (let i = 0; i < t.array.length; i++) t.array[i] = i % 4 === 3 ? 1 : 0; t.needsUpdate = true; };
    for (const [o, sh] of K.meshes) {
      if (L.floors.includes(o)) continue; const g = o.geometry, A = g.attributes.position, B = g.attributes.normal, a = new Float32Array(A.count * 4); M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M); let any = false, room = -2;
      if (!sh || g.index) { g.boundingBox || g.computeBoundingBox(); g.boundingBox.getCenter(v).applyMatrix4(M); room = pick({ x: v.x, y: v.z }); if (room < 0) { write(g, null); continue; } }
      for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(M); n.fromBufferAttribute(B, i).applyMatrix3(N3).normalize(); if (o.name === 'rampant' && n.y > 0) n.negate(); let rm = room; if (room === -2) { if (i % 3 === 0) { let x = 0, z = 0; for (let k = 0; k < 3; k++) { x += A.getX(i + k) / 3; z += A.getZ(i + k) / 3; } put.r = where({ x: x + n.x * 8, y: z + n.z * 8 }); } rm = put.r; } if (rm < 0) { a[i * 4 + 3] = 1; continue; } any = true; const e = C.probe(I.rooms[rm], r.P, v.x + n.x * 6, v.y + n.y * 6, v.z + n.z * 6, n.x, n.y, n.z); a[i * 4] = e[0]; a[i * 4 + 1] = e[1]; a[i * 4 + 2] = e[2]; }
      write(g, any ? a : null);
    }
    // réglage de l'œil : luminosité et teinte moyennes de chaque pièce
    K.eye = R.map(o => { const p = I.rooms[o.i], m = [0, 0, 0]; let c = 0, lg = 0; o.log = 0; for (let i = 0; i < p.ok.length; i++) if (p.ok[i]) for (let k = 0; k < 6; k++) { c++; for (let j = 0; j < 3; j++) m[j] += r.P[(p.first + i) * 18 + k * 3 + j]; lg += Math.log(.01 + r.P[(p.first + i) * 18 + k * 3 + 1]); } if (!c) return null; o.log = lg / c; const y = Math.max(.02, (m[0] * .2126 + m[1] * .7152 + m[2] * .0722) / c), k = Math.min(20, 2.35 / Math.pow(Math.max(.03, Math.exp(lg / c)), .9)); return m.map((x, j) => k * [1.03, 1, .95][j] * Math.pow(y / Math.max(.01, x / c), .55)); }); K.done = true; K.P = r.P; K.pr = I.rooms;
    const k = K.eye.filter(Boolean).map(e => e[1]).sort((a, b) => a - b), g = H(2.6 / (k[k.length >> 1] || 1)); for (const P of plan.levels) if (!P.done) for (const rc of [...P.R.flatMap(o => [o.floor, o.ceil]), ...P.faces.map(f => f.rc)]) if (rc) for (let j = -1; j <= rc.ny; j++) for (let i = -1; i <= rc.nx; i++) half.fill(g, ((rc.y + j) * S + rc.x + i) * 4, ((rc.y + j) * S + rc.x + i) * 4 + 3);
  }
  // l'œil s'habitue aussi à l'endroit : près d'une baie, l'image s'assombrit un peu ; au fond, elle s'éclaircit
  const near = (K, i, x, y, z) => { if (!K.P || !K.R[i]) return 1; const C = near.c || (near.c = self.BakeCore()); let s = 0; for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) s += Math.log(.01 + C.probe(K.pr[i], K.P, x, y, z, ...n)[1]); return Math.max(.45, Math.min(1.5, Math.pow(Math.exp(K.R[i].log - s / 6), .6))); };
  /* ----- Calcul en arrière-plan ----- */
  const store = new Map(); let W = null, job = 0; const stop = () => { job++; if (W) { W.terminate(); W = null; } };
  function start(K, key, I, say, end, draft) {
    stop(); const id = job, c = store.get(key); if (c) { put(K, I, c); end(true); return; }
    const fin = r => { if (id !== job) return; store.set(key, r); if (store.size > 6) store.delete(store.keys().next().value); put(K, I, r); end(false); };
    const here = () => setTimeout(() => { if (id === job) fin(self.BakeCore().run({ ...I, rays: Math.min(64, I.rays), grid: 3 })); }, 60); // sans calcul en arrière-plan : version légère
    try { W = new Worker('bake.js'); W.onerror = e => { e.preventDefault(); if (id === job) { W = null; here(); } }; W.onmessage = e => { if (id !== job) return; if (e.data.draft) { put(K, I, e.data.draft); draft(); } else if (e.data.r) { W.terminate(); W = null; fin(e.data.r); } else say(e.data.p); }; W.postMessage(I); } catch (e) { W = null; here(); }
  }
  /* ----- Reflets : la pièce vue depuis son centre ----- */
  let cubeT = null, cube = null; function reflect(K, i, z, toWorld, light) {
    const o = K.R[i]; if (!o) { U.gRef.value = 0; return; } if (!cube) { cubeT = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); cube = new T.CubeCamera(.05, 300, cubeT); }
    const p = o.r.label; U.gRef.value = 0; U.gCube.value = noCube.texture; U.gLo.value.copy(toWorld(o.b.x0, o.b.y0, z)); U.gHi.value.copy(toWorld(o.b.x1, o.b.y1, z + o.top)); cube.position.copy(toWorld(p.x, p.y, z + Math.min(125, o.top * .5))); U.gAt.value.copy(cube.position); cube.updateMatrixWorld(); const tm = ren.toneMapping; ren.toneMapping = T.NoToneMapping; light(cube.position); cube.update(ren, scene); ren.toneMapping = tm; U.gCube.value = cubeT.texture; U.gRef.value = 1;
  }
  /* ----- Image fine : anticrénelage et ombres du soleil adoucies quand la vue est immobile ----- */
  const quadS = new T.Scene(), quadC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadS.add(quad); const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const mixM = new T.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: VS, fragmentShader: 'varying vec2 u;uniform sampler2D a,b;uniform float k;void main(){vec4 c=texture2D(b,u);if(!(c.r>=0.&&c.g>=0.&&c.b>=0.))c=vec4(0.,0.,0.,1.);c=min(c,vec4(8.));gl_FragColor=k>=1.?c:mix(texture2D(a,u),c,k);}', depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false });
  const outM = new T.ShaderMaterial({ uniforms: { a: { value: null } }, vertexShader: VS, fragmentShader: 'varying vec2 u;uniform sampler2D a;void main(){vec3 c=texture2D(a,u).rgb,g=vec3(0.);for(int i=3;i<7;i++){float l=float(i);vec2 s=exp2(l)*.5/vec2(textureSize(a,0));g+=.25*(textureLod(a,u+s*vec2(1.,1.),l).rgb+textureLod(a,u+s*vec2(-1.,1.),l).rgb+textureLod(a,u+s*vec2(1.,-1.),l).rgb+textureLod(a,u-s,l).rgb);}c=mix(c,g*.25,.055);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', depthTest: false, depthWrite: false, blending: T.NoBlending });
  let rt = null, A = null, B = null, n = 0; const NMAX = 40, hal = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };
  function targets() { const s = ren.getDrawingBufferSize(new T.Vector2()); if (rt && rt.width === s.x && rt.height === s.y) return; free(); const o = { type: T.HalfFloatType, depthBuffer: false }; rt = new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples: 4 }); A = new T.WebGLRenderTarget(s.x, s.y, { ...o, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); B = A.clone(); }
  function free() { for (const t of [rt, A, B]) if (t) t.dispose(); rt = A = B = null; n = 0; }
  // jitter(x, y) décale le soleil dans son disque. Rend vrai tant qu'il reste des passes à faire
  function draw(cam, moved, jitter) {
    targets(); const s = [rt.width, rt.height]; if (moved) { if (n > 1) jitter(0, 0); n = 0; } else { const r = Math.sqrt(hal(n, 5)), t = hal(n, 7) * 2 * Math.PI; cam.setViewOffset(s[0], s[1], hal(n, 2) - .5, hal(n, 3) - .5, s[0], s[1]); jitter(r * Math.cos(t), r * Math.sin(t)); }
    const ac = ren.autoClear; ren.setRenderTarget(rt); ren.render(scene, cam); if (cam.view && cam.view.enabled) cam.clearViewOffset(); n++; mixM.uniforms.a.value = A.texture; mixM.uniforms.b.value = rt.texture; mixM.uniforms.k.value = 1 / n; quad.material = mixM; ren.setRenderTarget(B); ren.render(quadS, quadC); [A, B] = [B, A]; ren.setRenderTarget(null); outM.uniforms.a.value = A.texture; quad.material = outM; ren.render(quadS, quadC); ren.autoClear = ac; return n < NMAX;
  }
  return { U, near, ready, patch, begin: begin2, level, input, start, stop, reflect, draw, free, Q, get plan() { return plan; }, get passes() { return n; }, get busy() { return !!W; } };
};
