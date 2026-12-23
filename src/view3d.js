'use strict';
// Vue 3D du plan ouvert. Se charge à la première ouverture ; reconstruite à chaque fois depuis `doc`.
const View3D = (() => {
  const CUT = 130, EYE = 162, q = s => document.querySelector(s);
  let T, mod, ren, scene, cam, orb, hemi, sun, world = null, opened = false, mode = 'over', full = false, roofOn = false, H = 250, yaw = 0, pitch = 0, look = null, dirty = true, last = 0, raf = 0, C = null, R = 1, solids = [], blocks = [], labels = [], spots = [], outline = [], ceil = null, shell = null, floors = {}, hull = [];
  let lu = null, room3 = -1, bakeT = 0, eyeK = null, busyP = -1; let amb = null, pmrem = null, envT = null; const day = { s: 'ete', h: 15, q: 'belle', b: 100 }; // ambiance : saison et heure, gardées sur l'appareil
  const keys = new Set(), tmp = []; let furn = [], doors = [];
  // affichage choisi par l'utilisateur, gardé d'une ouverture à l'autre
  const show = { cats: {}, labels: true, doors: true, ceil: true, shadow: true };
  try { const s = JSON.parse(localStorage.getItem('kp3d') || '{}'); for (const k of ['labels', 'doors', 'ceil', 'shadow']) if (typeof s[k] === 'boolean') show[k] = s[k]; if (s.cats) for (const k in s.cats) show.cats[k] = !!s.cats[k]; } catch (e) { /* préférences illisibles : valeurs par défaut */ }
  try { const d = JSON.parse(localStorage.getItem('kp3s') || '{}'); if (['ete', 'automne', 'hiver', 'printemps'].includes(d.s)) day.s = d.s; if (d.h >= 5 && d.h <= 22) day.h = d.h; if (['simple', 'belle', 'superbe'].includes(d.q)) day.q = d.q; if (d.b >= 50 && d.b <= 170) day.b = d.b; } catch (e) { /* réglage par défaut */ }
  const catOn = c => show.cats[c] !== false;
  function apply() {
    if (!world) return; for (const o of furn) o.visible = catOn(o.userData.cat); for (const e of doors) e.visible = show.doors;
    const w = mode === 'walk'; q('#v3l').classList.toggle('off', !show.labels || roofOn);
    for (const L of LV) { L.ceil.visible = w && L.i === wl && show.ceil; L.g.visible = (w && show.ceil) || L.i <= top3(); } // en visite, la maison entière existe autour de soi
    if (roofG) roofG.visible = w ? show.ceil : roofOn; lighting(); sun.castShadow = show.shadow; world.traverse(o => { if (o.userData.soft) o.visible = show.shadow && !(o.userData.edge && lit()); }); relight(); ren.shadowMap.needsUpdate = true; dirty = true;
    try { localStorage.setItem('kp3d', JSON.stringify(show)); } catch (e) { /* sans stockage, le choix vaut pour cette fois */ }
  }
  function filters() {
    const L = q('#v3f'), box = (id, t, on, cls = '') => `<label class="${cls}"><input type="checkbox" data-f="${id}" ${on ? 'checked' : ''}>${t}</label>`;
    L.innerHTML = box('all', '<b>Meubles</b>', FU.cats.every(catOn)) + FU.cats.map(c => box('cat:' + c, c, catOn(c), 'in')).join('') + box('labels', 'Noms et surfaces des pièces', show.labels) + box('doors', 'Portes et fenêtres', show.doors) + box('ceil', 'Plafond pendant la visite', show.ceil) + box('shadow', 'Ombres', show.shadow);
    const all = L.querySelector('[data-f=all]'), n = FU.cats.filter(catOn).length; all.indeterminate = n > 0 && n < FU.cats.length; all.checked = n === FU.cats.length;
  }
  const loadScript = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error(src)); document.head.append(s); });
  const pt = (x, y, h = 0) => new T.Vector3((x - C.x) / 100, h / 100, (y - C.y) / 100);

  /* Tout préparer sans figer l'écran : les matières une par une, puis les programmes graphiques en parallèle */
  const pause = () => new Promise(r => setTimeout(r)); let ready = null, hold = null;
  const init = () => ready || (ready = init0().catch(e => { ready = null; ren = null; throw e; }));
  function warm() { const p = hold = Promise.race([ren.getContext().getExtension('KHR_parallel_shader_compile') ? ren.compileAsync(scene, cam).catch(() => {}) : pause(), new Promise(r => setTimeout(r, 6000))]).then(() => { if (hold === p) hold = null; dirty = true; last = performance.now(); }); return p; }
  // finesse de l'image : baisse d'elle-même si l'appareil ne suit pas
  let fin = 1, lent = 0, peint = false, sansGpu = false; const ratio = () => ren.setPixelRatio(Math.min(devicePixelRatio, day.q === 'superbe' ? 1.6 : 2) * fin);
  function allure(ms) { if (!peint) return; peint = false; lent = ms > 600 ? lent + 2 : ms > 110 ? lent + 1 : Math.max(0, lent - 1); if (lent >= 4 && fin > .45) { fin *= .7; lent = 0; ratio(); size(); } }
  async function init0() {
    if (!window.THREE) await loadScript('three.js'); if (!window.Matieres) await loadScript('matieres.js'); if (!window.Models3D) await loadScript('models3d.js'); if (!window.Ambiance) await loadScript('ambiance.js'); if (!self.BakeCore) await loadScript('bake.js'); if (!window.Lumiere) await loadScript('lumiere.js');
    T = window.THREE;
    ren = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    ren.debug.checkShaderErrors = !!window.kpShaders; const X = window.Matieres(T); for (const f of [X.bois, X.tissu, X.poil, X.marbre, X.crepi, X.metalB, X.ecorce, X.feuillage, X.flamme]) { f(); await pause(); } for (const k of ['parquet', 'carrelage', 'pierre', 'beton']) { X.sol(k); await pause(); }
    const gl = ren.getContext(), nf = gl.getExtension('WEBGL_debug_renderer_info'); sansGpu = /swiftshader|llvmpipe|softpipe|basic render/i.test(String(gl.getParameter(nf ? nf.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); if (sansGpu) { fin = .55; let choisi = true; try { choisi = !!localStorage.getItem('kp3s'); } catch (_) { /* réglage par défaut */ } if (document.body.classList.contains('touch') && !choisi) day.q = 'simple'; } // pas de carte graphique : image plus légère d'emblée
    mod = window.Models3D(T, X); ratio(); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap; ren.toneMapping = T.NeutralToneMapping; ren.toneMappingExposure = 1.04; amb = window.Ambiance(T, mod); lu = window.Lumiere(T, mod, ren, (scene = new T.Scene()), amb); ren.shadowMap.autoUpdate = false; q('#v3s').prepend(ren.domElement);
    scene.background = new T.Color('#dfe7f1'); hemi = new T.HemisphereLight('#ffffff', '#e2ddd5', 1.9); scene.add(hemi);
    sun = new T.DirectionalLight('#fff1d8', 2.3); sun.castShadow = true; const big = ren.capabilities.maxTextureSize >= 8192 && !document.body.classList.contains('touch') ? 4096 : sansGpu ? 1024 : 2048; sun.shadow.mapSize.set(big, big); sun.shadow.radius = 2.2; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; scene.add(sun, sun.target, amb.sky);
    for (const [c, i, p] of [['#dfe9ff', .7, [6, 5, -3]], ['#f7f5f1', .5, [-2, 3, -8]]]) { const l = new T.DirectionalLight(c, i); l.position.set(...p); l.userData.i = i; fills.push(l); scene.add(l); }
    cam = new T.PerspectiveCamera(35, 1, .05, 400); orb = new T.OrbitControls(cam, ren.domElement); Object.assign(orb, { maxPolarAngle: 1.5, minDistance: 1.5, enableDamping: !matchMedia('(prefers-reduced-motion:reduce)').matches, screenSpacePanning: false }); orb.addEventListener('change', () => { dirty = true; });
    floors = {}; floorsB = {}; for (const k of ['parquet', 'carrelage', 'pierre', 'beton']) { const t = mod.X.sol(k); floors[k] = t.map; floorsB[k] = t.bump; } covers = { tuile: cover('tuile'), ardoise: cover('ardoise'), zinc: cover('zinc'), herbe: cover('herbe'), grain: cover('grain') }; events();
  }
  const tints = {}, tinted = (k, c) => tints[k + c] || (tints[k + c] = Object.assign(mod.mat[k].clone(), { color: new T.Color(c) }));
  const fills = [], wantSky = () => mode === 'walk' || roofOn;
  /* ---------- Belle lumière de la visite ---------- */
  /* Réunit les morceaux d'un meuble par matière : beaucoup moins d'objets à dessiner.
     userData.simple : boîtes pour le calcul de lumière ; userData.sp : points où lire la lumière */
  function fuse(root) {
    root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(root.matrixWorld).invert(), M = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3(), by = new Map(), out = [];
    root.traverse(o => { if (!o.isMesh || o.name === 'ombre' || Array.isArray(o.material)) return; const k = o.material.uuid + o.castShadow + o.receiveShadow; (by.get(k) || by.set(k, []).get(k)).push(o); });
    for (const L of by.values()) {
      let n = 0, m = 0; for (const o of L) { const g = o.geometry; n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; } const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), S = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(m), box = []; let a = 0, b = 0;
      for (const o of L) {
        const g = o.geometry, A = g.attributes.position, B = g.attributes.normal, C = g.attributes.uv, ix = g.index, bx = g.userData.box, flip = M.multiplyMatrices(inv, o.matrixWorld).determinant() < 0; N3.getNormalMatrix(M); const a0 = a;
        for (let i = 0; i < A.count; i++, a++) { v.fromBufferAttribute(A, i); if (bx) { const w = v.clone().multiplyScalar(.78).applyMatrix4(M); S[a * 3] = w.x; S[a * 3 + 1] = w.y; S[a * 3 + 2] = w.z; } v.applyMatrix4(M); P[a * 3] = v.x; P[a * 3 + 1] = v.y; P[a * 3 + 2] = v.z; if (!bx) { S[a * 3] = v.x; S[a * 3 + 1] = v.y; S[a * 3 + 2] = v.z; } v.fromBufferAttribute(B, i).applyMatrix3(N3).normalize(); Q[a * 3] = v.x; Q[a * 3 + 1] = v.y; Q[a * 3 + 2] = v.z; if (C) { U[a * 2] = C.getX(i); U[a * 2 + 1] = C.getY(i); } }
        const c = ix ? ix.count : A.count; for (let i = 0; i < c; i += 3) { const p = [0, 1, 2].map(k => a0 + (ix ? ix.getX(i + k) : i + k)); I[b++] = p[0]; I[b++] = flip ? p[2] : p[1]; I[b++] = flip ? p[1] : p[2]; }
        if (!g.userData.skip && !o.material.transparent && !o.material.alphaTest) { if (bx) { const c8 = [0, 1, 2, 3, 4, 5, 6, 7].map(q => { v.set((q & 1 ? 1 : -1) * bx[0] * .485, (q & 2 ? 1 : -1) * bx[1] * .485, (q & 4 ? 1 : -1) * bx[2] * .485).applyMatrix4(M); return [v.x, v.y, v.z]; }); for (const [x, y, z, w] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) { const R = flip ? [x, z, y, x, w, z] : [x, y, z, x, z, w]; for (const r of R) box.push(...c8[r]); } } else for (let i = b - c; i < b; i++) box.push(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(Q, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(n > 65535 ? I : new Uint16Array(I), 1)); g.userData = { simple: new Float32Array(box), sp: S };
      const o = new T.Mesh(g, L[0].material); o.castShadow = L[0].castShadow; o.receiveShadow = L[0].receiveShadow; out.push(o);
    }
    for (const L of by.values()) for (const o of L) { o.geometry.dispose(); o.removeFromParent(); } for (const o of out) root.add(o);
  }
  let floorsB = {}; const lit = () => mode === 'walk' && day.q !== 'simple' && show.ceil, SUNK = 2.2;
  function chip(p) { const c = q('#v3k'); busyP = p; c.hidden = p < 0; if (p >= 0) c.textContent = `Calcul de la lumière ${Math.round(p * 100)} %`; }
  const lightKey = K => [K.L.i, day.q, day.s, day.h, JSON.stringify(show.cats), show.doors, JSON.stringify({ ...doc, cur: 0 })].join('|');
  // relance le calcul si quelque chose a changé ; le niveau visité d'abord
  function relight(wait = 220) {
    clearTimeout(bakeT); if (!lu) return; if (!lit() || !lu.plan || !lu.plan.levels.length) { lu.stop(); lu.U.gOn.value = 0; lu.U.gRef.value = 0; chip(-1); return; }
    const todo = lu.plan.levels.filter(K => K.key !== lightKey(K)).sort((a, b) => (b.L.i === wl) - (a.L.i === wl)); if (!todo.length) { chip(-1); return; }
    lu.stop(); if (todo.some(K => K.L.i === wl)) chip(0); bakeT = setTimeout(() => bake(todo[0]), wait);
  }
  function bake(K) {
    if (!opened || !lit()) return; const S = amb.sunAt(doc.nord || 0, day.s, day.h), A = amb.light(S.alt), P = sun.intensity * SUNK, key = lightKey(K), g = { pelouse: [.2, .24, .13], gravier: [.42, .41, .38], sable: [.46, .4, .28] }[doc.site] || [.36, .38, .41], k = A.hemi * (.45 + .55 * A.k), c = (v, m) => [v.r * m, v.g * m, v.b * m];
    const I = withLevel(K.L.i, () => { H = K.L.H; return lu.input(K, { d: S.dir.toArray(), e: c(A.sun, show.shadow ? P : 0).map((v, i, a) => v + ((a[0] + a[1] + a[2]) / 3 - v) * .4) }, { top: c(A.top, k * 1.5).map((v, i) => v * .5 + k * .45 * [.95, 1, 1.08][i]), hor: c(A.hor, k * 1.25), gnd: g.map(v => v * k * 1.3) }, doc.openings.filter(wallOf).map(o => { const X = openingXf(o), h0 = sillOf(o); return { x: X.x, y: X.y, d: X.d, t: wallOf(o).t, w: o.w, h0, h1: Math.min(H - 5, wallH(wallOf(o)), h0 + high(o)) }; }).filter(o => o.h1 - o.h0 > 10)); });
    lu.start(K, key, I, p => { if (K.L.i === wl) chip(p); }, () => { K.key = key; shown(); relight(0); }, shown);
    function shown() { if (K.L.i === wl) { eyeK = null; room3 = -2; if (!lu.U.gOn.value) lu.U.gOn.value = .02; } dirty = true; }
  }
  // exposition de la pièce où l'on se trouve, comme un œil qui s'habitue ; rend vrai tant que l'image change
  function eye(dt) {
    const U = lu.U; if (!lit() || !lu.plan || !(U.gOn.value > 0)) return false; const K = lu.plan.levels.find(k => k.L.i === wl); if (!K || !K.eye) return false; let move = false; if (U.gOn.value < 1) { U.gOn.value = Math.min(1, U.gOn.value + dt * 2.5); move = true; }
    const p = { x: cam.position.x * 100 + C.x, y: cam.position.z * 100 + C.y }, i = K.R.findIndex(o => G.inside(p, o.r.poly) && !o.r.holes.some(h => G.inside(p, h))), mid = K.eye.filter(Boolean).sort((a, b) => a[1] - b[1]), k = i >= 0 && K.eye[i] ? K.eye[i] : i < 0 && !K.R.some(o => G.edgeDist(p, o.r.poly) < 60) ? (mid[0] || [1, 1, 1]).map(v => v * .75) : eyeK, t = (k || mid[mid.length >> 1] || [1, 1, 1]); eyeK = t; const loc = i >= 0 ? lu.near(K, i, p.x, cam.position.y * 100 - K.L.z, p.y) : 1, w = t.map(v => v * loc * day.b / 100), v = U.gK.value, f = eye.jump || !v.lengthSq() ? 1 : 1 - Math.exp(-dt * 3.2); eye.jump = false;
    const d = Math.hypot(v.x - w[0], v.y - w[1], v.z - w[2]); if (d > .004 * w[1]) { v.lerp(new T.Vector3(...w), f); move = true; } U.gSun.value = show.shadow ? Math.min(SUNK, 11 / (sun.intensity * v.y)) : 0;
    if (day.q === 'superbe') { if (i !== room3 && U.gOn.value >= 1 && (i < 0 || d <= .08 * w[1])) { room3 = i; lu.reflect(K, i, K.L.z, pt, c => amb.sky.position.copy(c)); move = true; } } else U.gRef.value = 0; return move;
  }
  // sols : relief des joints et brillance, plus marqués quand la belle lumière est active
  function floorLook() { const on = day.q !== 'simple'; for (const L of LV) L.floors.forEach((o, i) => { const k = L.kinds[i], m = o.material; m.bumpMap = on ? floorsB[k] : null; m.bumpScale = { parquet: 1, carrelage: 1.4, pierre: 2, beton: .5 }[k]; m.roughness = on ? { parquet: .42, carrelage: .2, pierre: .5, beton: .55 }[k] : k === 'parquet' ? .6 : .4; m.needsUpdate = true; }); }
  function setQuality(v) { const was = day.q; day.q = v; ratio(); if (v !== 'superbe') lu.free(); lu.U.gRef.value = 0; room3 = -2; floorLook(); size(); if (was !== v && mode === 'walk') buildWalls(); else apply(); }
  // soleil, ciel et reflets selon l'orientation du plan, la saison et l'heure
  function lighting() {
    const [a, b] = amb.hours(day.s); day.h = Math.max(a, Math.min(b, day.h)); const S = amb.sunAt(doc.nord || 0, day.s, day.h), L = amb.light(S.alt), w = mode === 'walk', z = LV.length ? LV[LV.length - 1].z + LV[LV.length - 1].H : 250, K = R * 2.2 + z / 100, D = R * 1.15 + z / 200;
    sun.position.copy(S.dir).multiplyScalar(K).add(sun.target.position); sun.color.copy(L.sun); sun.intensity = L.power; Object.assign(sun.shadow.camera, { left: -D, right: D, top: D, bottom: -D, near: .1, far: K * 2 + 4 }); sun.shadow.camera.updateProjectionMatrix();
    hemi.intensity = (w ? 2.6 : 1.85) * L.hemi; hemi.color.copy(L.sky); for (const f of fills) f.intensity = f.userData.i * (w ? .8 : .75) * L.hemi; amb.setSky(S.dir, L);
    const on = wantSky(); amb.sky.visible = on; scene.background.copy(on ? L.hor : new T.Color('#dfe7f1')); scene.fog = on ? new T.Fog(L.hor, w ? 45 : R * 6 + 40, w ? 210 : R * 6 + 260) : null; cam.near = w ? .05 : .25; cam.updateProjectionMatrix();
    const key = day.s + day.h + (doc.nord || 0); if (key !== lighting.key) { lighting.key = key; try { pmrem = pmrem || new T.PMREMGenerator(ren); const sc = new T.Scene(), v = amb.sky.visible, par = amb.sky.parent; amb.sky.visible = true; amb.sky.position.set(0, 0, 0); sc.add(amb.sky); const t = pmrem.fromScene(sc, 0, .1, 1000); par.add(amb.sky); amb.sky.visible = v; if (envT) envT.dispose(); envT = t; for (const k of ['metal', 'verre', 'miroir', 'eau', 'piscine']) { const m = mod.mat[k]; m.envMap = t.texture; m.envMapIntensity = k === 'verre' ? .5 : .8; m.needsUpdate = true; } } catch (e) { console.warn('reflets indisponibles', e); if (!amb.sky.parent) scene.add(amb.sky); } }
    ren.shadowMap.needsUpdate = true; dirty = true;
  }
  function sunUI() {
    const n = doc.nord || 0, [a, b] = amb.hours(day.s), hh = h => Math.floor(h) + ' h ' + (h % 1 ? '30' : '00'), rng = (k, t, lo, hi, st, v, o) => `<label>${t}<span><input type="range" data-s="${k}" min="${lo}" max="${hi}" step="${st}" value="${v}"><output>${o}</output></span></label>`;
    q('#v3sn').innerHTML = `<label>Qualité<select data-s="q">${[['simple', 'Rapide'], ['belle', 'Belle'], ['superbe', 'Superbe']].map(([k, t]) => `<option value="${k}"${k === day.q ? ' selected' : ''}>${t}</option>`).join('')}</select></label>${day.q === 'simple' ? '' : rng('b', 'Luminosité', 50, 170, 5, day.b, day.b + ' %')}<p class="qn">${{ simple: 'Lumière simplifiée, pour les appareils lents.', belle: 'Pendant la visite, la lumière du jour est calculée pièce par pièce.', superbe: 'Calcul plus fin, reflets des pièces, image qui s’affine quand on ne bouge plus. Demande un bon appareil.' }[day.q]}</p><label>Saison<select data-s="s">${Object.entries(amb.SEASON).map(([k, v]) => `<option value="${k}"${k === day.s ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>${rng('h', 'Heure', a, b, .5, day.h, hh(day.h))}${rng('nord', 'Nord du plan', 0, 355, 5, n, n + '°')}<p>Le nord : 0° vers le haut du plan, 90° vers la droite, 180° vers le bas. Il est enregistré avec le plan. La boussole le montre dans la vue.</p><p>Heure légale, à une demi-heure près, pour le sud-ouest de la France.</p>`;
  }
  /* ---------- Murs : choix de la pièce ou de la façade ---------- */
  let wallSel = '';
  function wallRooms() { const L = LV[top3()]; return L ? withLevel(L.i, () => geo().rooms.map((r, i) => ({ i, r, name: L.rooms[i] ? L.rooms[i].name : guess(r, i), v: (nameOf(r) || {}).mur }))) : []; }
  function wallUI() {
    const W = wallRooms(), ext = wallSel === 'ext', cur = ext ? null : W.find(x => String(x.i) === wallSel) || W[0]; if (!ext) wallSel = cur ? String(cur.i) : 'ext';
    q('#v3mp').innerHTML = `<label>Murs<select data-w="sel">${W.map(x => `<option value="${x.i}"${String(x.i) === wallSel ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="ext"${wallSel === 'ext' ? ' selected' : ''}>Façade (dehors)</option></select></label>${Murs.html(wallSel === 'ext' ? doc.facade : cur.v, wallSel === 'ext')}${wallSel !== 'ext' && W.length > 1 ? '<button class="b" data-all>Appliquer à tout le niveau</button>' : ''}`;
  }
  function setWalls(ch, all) {
    if (wallSel === 'ext') { const v = Murs.change(doc.facade, ch); if (v) doc.facade = v; else delete doc.facade; } else {
      const li = LV[top3()].i, base = (wallRooms().find(x => String(x.i) === wallSel) || {}).v, v = Murs.change(base, ch);
      withLevel(li, () => geo().rooms.forEach((r, i) => { if (!all && String(i) !== wallSel) return; let n = nameOf(r); if (!n) { if (!v) return; n = { x: r.label.x, y: r.label.y, name: '', tint: TINTS[0] }; doc.names.push(n); } if (v) n.mur = v; else delete n.mur; }));
    }
    commit(); buildWalls(); if (roofG) buildRoof(); apply(); wallUI();
  }
  // textures claires, teintées par la couleur de la matière
  function cover(kind) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), N = 512; c.width = c.height = N; let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, grey = v => `rgb(${v},${v},${v})`; g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
    if (kind === 'tuile') for (let r = 0; r < 8; r++) for (let i = 0; i < 16; i++) { const x = i * 32, y = r * 64, k = 226 + rnd() * 29, L = g.createLinearGradient(x, 0, x + 32, 0); L.addColorStop(0, grey(k * .62)); L.addColorStop(.45, grey(k)); L.addColorStop(.8, grey(k * .9)); L.addColorStop(1, grey(k * .55)); g.fillStyle = L; g.fillRect(x, y, 32, 64); g.fillStyle = 'rgba(30,10,0,.32)'; g.fillRect(x, y + 58, 32, 6); }
    if (kind === 'ardoise') for (let r = 0; r < 16; r++) for (let i = -1; i < 11; i++) { const x = i * 51.2 + (r % 2 ? 25.6 : 0), y = r * 32; g.fillStyle = grey(205 + rnd() * 50); g.fillRect(x, y, 51.2, 32); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.strokeRect(x, y, 51.2, 32); }
    if (kind === 'zinc') for (let i = 0; i < 4; i++) { g.fillStyle = grey(236 + rnd() * 16); g.fillRect(i * 128, 0, 128, N); g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(i * 128, 0, 5, N); g.fillStyle = '#fff'; g.fillRect(i * 128 + 5, 0, 4, N); }
    if (kind === 'herbe' || kind === 'grain') for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.16)' : 'rgba(20,40,10,.10)'; const x = rnd() * N, y = rnd() * N; if (kind === 'herbe') g.fillRect(x, y, 2, 4 + rnd() * 9); else g.fillRect(x, y, 3 + rnd() * 4, 3 + rnd() * 3); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (kind === 'herbe' || kind === 'grain') t.repeat.set(1 / 300, 1 / 300); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  /* ---------- Construction ---------- */
  // prisme vertical : dessus foncé, côtés et dessous clairs
  function prism(p, pts, h0, h1, side, top) {
    if (h1 - h0 < .1 || pts.length < 3) return null; let P0 = pts.filter((a, i) => G.dist(a, pts[(i + 1) % pts.length]) > .02); if (P0.length < 3 || Math.abs(G.area(P0)) < .5) return null; if (G.area(P0) > 0) P0 = P0.slice().reverse();
    const v = [], n = P0.length, geoB = new T.BufferGeometry(), tri = T.ShapeUtils.triangulateShape(P0.map(a => new T.Vector2(a.x, -a.y)), []);
    const put = (a, h) => v.push(a.x, h, a.y); for (const [a, b, c] of tri) { put(P0[a], h1); put(P0[b], h1); put(P0[c], h1); } const nt = v.length / 3;
    for (let i = 0; i < n; i++) { const a = P0[i], b = P0[(i + 1) % n]; put(a, h0); put(b, h0); put(b, h1); put(a, h0); put(b, h1); put(a, h1); } for (const [a, b, c] of tri) { put(P0[a], h0); put(P0[c], h0); put(P0[b], h0); }
    geoB.setAttribute('position', new T.Float32BufferAttribute(v, 3)); geoB.computeVertexNormals(); geoB.addGroup(0, nt, 0); geoB.addGroup(nt, v.length / 3 - nt, 1); const o = new T.Mesh(geoB, [top || side, side]); o.castShadow = o.receiveShadow = true; p.add(o); return o;
  }
  const toShape = (L, holes = []) => { const f = (o, P) => { P.forEach((a, i) => (i ? o.lineTo(a.x, -a.y) : o.moveTo(a.x, -a.y))); return o; }; const s = f(new T.Shape(), L); for (const h of holes) s.holes.push(f(new T.Path(), h)); return s; };
  const flat = (p, shape, m, h) => { const o = new T.Mesh(new T.ShapeGeometry(shape), m); o.rotation.x = -Math.PI / 2; o.position.y = h; o.receiveShadow = true; p.add(o); return o; };
  const dispose = o => o && o.traverse(m => m.geometry && m.geometry.dispose());
  function corners(i, k = 0) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => itemCorner({ ...i, w: i.w + k, h: i.h + k }, a, b)); }
  /* Toits du plan : morceaux visibles (roofP) et zones de murs qu'ils commandent (roofR : l'aplomb des murs d'abord, puis une petite marge) */
  let roofP = [], roofR = [];
  function planRoofs() {
    const L = Toits.list(), P = Toits.pieces(); roofP = Toits.custom() ? P : P.filter(s => L[s.k].type !== 'plat'); const A = [], B = [];
    for (const s of roofP) { const o = L[s.k], c = PansGeo.axes(o), f = m => [c.at(-o.w / 2 - m, -o.h / 2 - m), c.at(o.w / 2 + m, -o.h / 2 - m), c.at(o.w / 2 + m, o.h / 2 + m), c.at(-o.w / 2 - m, o.h / 2 + m)], q = PansGeo.inter(s.poly, f(1.5)), w = PansGeo.inter(s.poly, f(15)); const wide = P => P && Math.abs(G.area(P)) / P.reduce((l, a, i) => l + G.dist(a, P[(i + 1) % P.length]), 0) > .4; if (wide(q)) A.push({ P: q, h: s.h }); if (wide(w)) B.push({ P: w, h: s.h }); }
    const bb = P => { const X = P.map(p => p.x), Y = P.map(p => p.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y); return [{ x: a, y: c }, { x: b, y: c }, { x: b, y: d }, { x: a, y: d }]; }, hi = r => -Math.max(...r.P.map(r.h)), ord = L => L.sort((a, b) => hi(a) - hi(b)); roofR = [...ord(A), ...ord(B)].map(r => ({ ...r, min: Math.min(...r.P.map(r.h)), S: [...PansGeo.sides(r.P), ...PansGeo.sides(bb(r.P))] }));
  }
  // colonne de mur : base plate, dessus dans le plan du toit
  function column(P0, z0, h, d, m) {
    const P = G.area(P0) > 0 ? P0.slice().reverse() : P0, n = P.length, v = [], u = [], put = (p, y) => { v.push(p.x, y, p.y); u.push(p.x * d.x + p.y * d.y, y); }; for (let i = 1; i < n - 1; i++) { put(P[0], h(P[0])); put(P[i], h(P[i])); put(P[i + 1], h(P[i + 1])); }
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; put(a, z0); put(b, z0); put(b, h(b)); put(a, z0); put(b, h(b)); put(a, h(a)); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.name = 'pignon'; roofG.add(o);
  }
  // retire d'un maillage tout ce qui dépasse au-dessus des toits
  function trim(root, L) {
    const lo = Math.min(...roofR.map(r => r.min)); if (!roofR.length || lo > L.z + L.H + 1) return; L.g.updateMatrixWorld(true); const inv = new T.Matrix4().copy(L.g.matrixWorld).invert(), M = new T.Matrix4(), t = new T.Vector3(), Z = [];
    root.traverse(o => { if (o.isMesh) Z.push(o); });
    for (const o of Z) {
      M.multiplyMatrices(inv, o.matrixWorld); let g = o.geometry; g.computeBoundingBox(); const bb = g.boundingBox.clone().applyMatrix4(M); if (bb.max.y + L.z <= lo + .6) continue; if (!roofR.some(r => r.min < bb.max.y + L.z - .6 && Math.min(...r.P.map(p => p.x)) < bb.max.x && Math.max(...r.P.map(p => p.x)) > bb.min.x && Math.min(...r.P.map(p => p.y)) < bb.max.z && Math.max(...r.P.map(p => p.y)) > bb.min.z)) continue;
      if (g.index) g = g.toNonIndexed(); const at = Object.entries(g.attributes), cnt = g.attributes.position.count, out = at.map(() => []), groups = [], gs = g.groups.length ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }]; let n = 0, hit = false;
      const clip = (P, f) => { const N = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], x = f(a), y = f(b); if (x >= -1e-6) N.push(a); if ((x > 1e-6 && y < -1e-6) || (x < -1e-6 && y > 1e-6)) { const k = x / (x - y); N.push(a.map((q, j) => q + (b[j] - q) * k)); } } return N.length > 2 ? N : null; };
      const emit = P => { for (let i = 1; i < P.length - 1; i++) for (const p of [P[0], P[i], P[i + 1]]) { let c = 3; at.forEach(([, A], k) => { for (let j = 0; j < A.itemSize; j++) out[k].push(p[c++]); }); n++; } };
      for (const gr of gs) { const s0 = n; for (let i = gr.start; i < Math.min(cnt, gr.start + gr.count); i += 3) {
        const P = [0, 1, 2].map(k => { t.fromBufferAttribute(g.attributes.position, i + k).applyMatrix4(M); const p = [t.x, t.y + L.z, t.z]; for (const [, A] of at) for (let j = 0; j < A.itemSize; j++) p.push(A.array[(i + k) * A.itemSize + j]); return p; }); if (Math.max(P[0][1], P[1][1], P[2][1]) <= lo + .6) { emit(P); continue; }
        let rest = [P]; for (const r of roofR) { const next = []; for (let q of rest) { let dead = false; const outP = []; for (const f of r.S) { const e = clip(q, p => -f({ x: p[0], y: p[2] }) - 1e-4); if (e) outP.push(e); const z = clip(q, p => f({ x: p[0], y: p[2] }) + 1e-4); if (!z) { dead = true; break; } q = z; } next.push(...outP); if (!dead) { const k = clip(q, p => r.h({ x: p[0], y: p[2] }) + .6 - p[1]); if (k) emit(k); hit = true; } } rest = next; if (!rest.length) break; } rest.forEach(emit);
      } groups.push({ start: s0, count: n - s0, materialIndex: gr.materialIndex }); }
      if (!hit) continue; const N = new T.BufferGeometry(); at.forEach(([k, A], i) => N.setAttribute(k, new T.Float32BufferAttribute(out[i], A.itemSize))); if (g.groups.length) for (const q of groups) N.addGroup(q.start, q.count, q.materialIndex); o.geometry.dispose(); o.geometry = N;
    }
  }
  let roofG = null, roofTop = 0, roofNote = '', covers = {};
  let LV = [], upto = 0, wl = 0; // niveaux construits, niveau du haut affiché, niveau visité
  const top3 = () => (mode === 'walk' ? wl : upto);
  function build() {
    if (world) { scene.remove(world); dispose(world); } const n = levels().length;
    let bb = null; for (let i = 0; i < n; i++) { const b = withLevel(i, () => bounds(false)); if (b) bb = bb ? (() => { const x = Math.min(bb.x, b.x), y = Math.min(bb.y, b.y); return { x, y, w: Math.max(bb.x + bb.w, b.x + b.w) - x, h: Math.max(bb.y + bb.h, b.y + b.h) - y }; })() : b; }
    bb = bb || { x: 0, y: 0, w: 400, h: 400 }; C = { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 }; R = Math.max(2, Math.hypot(bb.w, bb.h) / 200);
    furn = []; world = new T.Group(); world.scale.setScalar(.01); world.position.set(-C.x / 100, 0, -C.y / 100); scene.add(world);
    roofG = null; ground(bb); planRoofs();
    LV = []; let z = 0; for (let i = 0; i < n; i++) { const L = withLevel(i, () => buildLevel(i, z, i ? LV[i - 1].stairs : [])); LV.push(L); z += L.H + SLAB; }
    hull = LV.flatMap(L => L.hull); if (!hull.length) hull = [{ x: bb.x, y: bb.y }, { x: bb.x + bb.w, y: bb.y + bb.h }];
    upto = wl = doc.lv ? Math.min(doc.cur, n - 1) : 0;
    sun.target.position.set(0, z / 200, 0); sun.target.updateMatrixWorld(); lighting.key = null; room3 = -2; floorLook(); orb.maxDistance = R * 9;
  }
  /* ---------- Terrain et toit ---------- */
  const GCOL = { pelouse: ['#6b8f55', 'herbe'], gravier: ['#cfcac0', 'grain'], sable: ['#e3d2ac', 'grain'] };
  function ground(bb) {
    const k = GCOL[doc.site], M = k ? mod.M(k[0], { map: covers[k[1]], roughness: 1 }) : mod.M('#b4c1d2', { roughness: 1 }), geo = new T.PlaneGeometry(40000, 40000), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40000, uv.getY(i) * 40000);
    const gr = new T.Mesh(geo, M); gr.rotation.x = -Math.PI / 2; gr.position.set(C.x, -.6, C.y); gr.receiveShadow = true; gr.name = 'sol'; world.add(gr); void bb;
  }
  const v3 = (p, h) => new T.Vector3(p.x, h, p.y);
  // solide entre deux polygones convexes de même nombre de points ; uv(p) facultatif pour la première face
  function solid(p, A, B, mA, mS, uv) {
    const v = [], u = [], n = A.length, put = a => { v.push(a.x, a.y, a.z); const t = uv ? uv(a) : [0, 0]; u.push(t[0], t[1]); };
    for (let i = 1; i < n - 1; i++) { put(A[0]); put(A[i]); put(A[i + 1]); } const nt = v.length / 3;
    for (let i = 1; i < n - 1; i++) { put(B[0]); put(B[i + 1]); put(B[i]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; put(A[i]); put(B[i]); put(B[j]); put(A[i]); put(B[j]); put(A[j]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); g.addGroup(0, nt, 0); g.addGroup(nt, v.length / 3 - nt, 1);
    const o = new T.Mesh(g, [mA, mS]); o.castShadow = o.receiveShadow = true; p.add(o); return o;
  }
  const CCOL = { tuile: '#b8674c', claire: '#d3a07e', ardoise: '#66717f', zinc: '#aab4bf' };
  const roofList = () => [Roof.clean(doc.roof), ...(doc.roofs || []).map(Roof.clean)]; let roofSel = 0; // toit principal, puis ceux des autres parties
  function buildRoof() {
    if (roofG) { world.remove(roofG); dispose(roofG); } roofG = new T.Group(); world.add(roofG); roofTop = 0; roofNote = '';
    const { mat, box } = mod, ds = { side: T.DoubleSide }, edge = mod.M('#f4f1ea', ds), fc = Murs.get(doc.facade), wall = mod.M(fc.m === 'peint' ? Murs.COL[fc.c][1] : { lambris: '#c79a68', brique: '#a9604a', pierre: '#b5a994', beton: '#b9bcbf' }[fc.m], ds), gable = Murs.clean(doc.facade) ? amb.wallMat(Murs.clean(doc.facade)).clone() : wall, TH = 14, all = []; gable.side = T.DoubleSide;
    const RF = roofList();
    // toit plat automatique : dalle et acrotère ; tout le reste vient des toits posés sur le plan
    if (!Toits.custom()) LV.forEach((L, i) => { const above = i + 1 < LV.length ? LV[i + 1].outs : []; for (const c of L.cov) if (RF[c.k].type === 'plat') { const z = L.z + c.top; if (above.length && !PansGeo.triangles(c.P).some(t => above.reduce((A, o) => PansGeo.triangles(o).reduce(PansGeo.minusAll, A), [t]).length)) continue; flatRoof(c.P, [...above, ...c.next.filter(n => n.top > c.top - 40).map(n => n.P)], z, edge); roofTop = Math.max(roofTop, z + 45); all.push({ P: c.P, z }); } });
    const TL = Toits.list(), PM = new Map(), matOf = k => { const c = TL[k].cover, t = TL[k].type === 'plat' ? 'plat' : c; if (!PM.has(t)) PM.set(t, t === 'plat' ? mod.M('#c9ccd1', ds) : mod.M(CCOL[c], { map: covers[c === 'claire' ? 'tuile' : c], roughness: c === 'zinc' ? .45 : .9, metalness: c === 'zinc' ? .35 : 0, ...ds })); return PM.get(t); };
    for (const s of roofP) {
      const al = { x: -s.up.y, y: s.up.x }, f = Math.hypot(1, s.h(s.up) - s.h({ x: 0, y: 0 })), A = s.poly.map(p => v3(p, s.h(p) + TH)), B = s.poly.map(p => v3(p, s.h(p))); solid(roofG, A, B, matOf(s.k), edge, a => [(a.x * al.x + a.z * al.y) / 200, (a.x * s.up.x + a.z * s.up.y) * f / 200]); for (const a of A) roofTop = Math.max(roofTop, a.y);
    }
    if (!Toits.custom() && TL.some(o => o.fit)) roofNote = 'Contour en biais : le toit suit les murs.';
    // les murs montent jusqu'aux tuiles, sauf sous un étage
    LV.forEach((L, i) => withLevel(i, () => { const g = geo(), up = LV[i + 1] ? LV[i + 1].outs.flatMap(PansGeo.triangles) : [], raise = (Q, d, z0) => { let rest = PansGeo.triangles(Q); for (const t of up) rest = PansGeo.minusAll(rest, t); for (const r of roofR) { if (!rest.length) break; for (const q of rest) { const c = PansGeo.inter(q, r.P), e = c && PansGeo.half(c, p => r.h(p) - z0 - .5); if (e) column(e, z0, r.h, d, gable); } rest = PansGeo.minusAll(rest, r.P); } };
      for (const w of doc.walls) { const Q = g.polys.get(w.id); if (Q && !isLow(w)) raise(Q, G.dirOf(w.a, w.b), L.z + wallH(w)); } for (const Q of g.fills) { const z = Math.max(...Q.ws.map(wallH)); if (z > 130 && Q.length > 2) raise(Q, { x: 1, y: 0 }, L.z + z); } }));
    LV.forEach((L, i) => withLevel(i, () => { for (const it of doc.items) if (it.type === 'cheminee' || it.type === 'poele') { // conduit au-dessus du toit
      const p = itemCorner(it, 0, -.4); let h = PansGeo.at(roofP, p); const base = L.z + L.H; for (const a of all) if (G.inside(p, a.P)) h = Math.max(h || 0, a.z + 20);
      if (h == null) continue; const t = Math.max(h + 90, Math.min(roofTop + 40, h + 200)); if (it.type === 'poele') { mod.cyl(roofG, mat.metal, p.x, p.y, 9, base, t - 10); mod.cyl(roofG, mat.noir, p.x, p.y, 14, t - 10, t - 4); } else { box(roofG, wall, p.x - 28, p.y - 28, p.x + 28, p.y + 28, base, t - 14); box(roofG, mat.plan, p.x - 34, p.y - 34, p.x + 34, p.y + 34, t - 14, t - 6); box(roofG, mat.bois2, p.x - 12, p.y - 12, p.x + 12, p.y + 12, t - 6, t + 14); } roofTop = Math.max(roofTop, t);
    } }));
    ren.shadowMap.needsUpdate = true;
  }
  function flatRoof(P, above, z, edge) {
    const sl = new T.Mesh(new T.ExtrudeGeometry(toShape(P), { depth: 18, bevelEnabled: false }), mod.M('#c9ccd1')); sl.rotation.x = -Math.PI / 2; sl.position.y = z + .2; sl.castShadow = sl.receiveShadow = true; roofG.add(sl);
    const Q = G.area(P) < 0 ? P.slice().reverse() : P; Q.forEach((a, i) => { // acrotère, sauf contre un étage
      const b = Q[(i + 1) % Q.length], d = G.dirOf(a, b), l = G.dist(a, b), n = { x: -d.y, y: d.x }, at = (s, k) => ({ x: a.x + d.x * s + n.x * k, y: a.y + d.y * s + n.y * k }), N = Math.max(1, Math.round(l / 15)); let s0 = null;
      for (let j = 0; j <= N; j++) { const m = (j + .5) * l / N, on = j < N && !above.some(q => G.inside(at(m, 10), q) || G.inside(at(m, -10), q)); if (on && s0 == null) s0 = j * l / N; if (!on && s0 != null) { const s1 = j * l / N, F = [at(s0, 0), at(s1, 0), at(s1, 20), at(s0, 20)]; solid(roofG, F.map(p => v3(p, z + 45)), F.map(p => v3(p, z)), edge, edge); s0 = null; } }
    });
  }
  function buildLevel(i, z, holes) {
    const g = geo(), { mat, F } = mod, L = { i, z, H: doc.H || 250, name: levels()[i].name, g: new T.Group(), ceil: new T.Group(), shell: null, solids: [], blocks: [], stairs: [], rooms: [], hull: [], floors: [], kinds: [], below: holes };
    L.cov = roofParts();
    L.outs = g.outlines; L.g.position.y = z; world.add(L.g); L.g.add(L.ceil); H = L.H;
    const inside = P => c => c.every(p => G.inside(p, P));
    for (const r of g.rooms) { const n = nameOf(r), k = floorOf(r), m = mod.M(n && n.tint !== '#ffffff' ? n.tint : '#ffffff', { map: floors[k], roughness: k === 'parquet' ? .6 : .4 }); L.kinds.push(k); L.floors.push(flat(L.g, toShape(r.poly, [...r.holes, ...holes.filter(inside(r.poly))]), m, .5)); }
    for (const o of g.outlines) {
      const hs = holes.filter(inside(o)); flat(L.g, toShape(o, hs), mat.bois, .2);
      if (i) { const sl = new T.Mesh(new T.ExtrudeGeometry(toShape(o, hs), { depth: SLAB, bevelEnabled: false }), mat.mur); sl.rotation.x = -Math.PI / 2; sl.position.y = -SLAB; sl.castShadow = sl.receiveShadow = true; L.g.add(sl); }
    }
    for (const it of doc.items) {
      const o = new T.Group(), s = new T.Group(); o.position.set(it.x, 0, it.y); o.rotation.y = -it.rot * Math.PI / 180; if (it.flip) o.scale.x = -1; s.position.z = -it.h / 2; o.add(s); L.g.add(o); o.userData.cat = FU.all[it.type].cat; furn.push(o); mod.F[it.type](s, it.w, it.h, L.H, L.H); const tint = Couleurs.mats(it); if (tint) s.traverse(m => { for (const k in tint) if (m.material === mat[k]) { m.material = tinted(k, tint[k]); break; } }); if (!FU.all[it.type].low && it.type !== 'piscine' && it.type !== 'mezzanine') amb.under(o, it.w, it.h); s.traverse(m => { if (m.material === mat.verre) m.castShadow = false; }); fuse(s);
      const stair = FU.all[it.type].cat === 'Escaliers' && it.type !== 'trappe'; if (stair || ['poteau', 'gaine', 'cloture', 'grillage', 'muret', 'haie', 'abri'].includes(it.type)) L.blocks.push(it); if (stair) L.stairs.push(corners(it, -1));
    }
    const cm = new T.MeshStandardMaterial({ color: '#fbfaf7', side: T.DoubleSide, emissive: '#fbfaf7', emissiveIntensity: .28 });
    const slopesC = []; for (const c of L.cov) { if (!Toits.custom() && c.k && doc.roofs[c.k - 1].type === 'aucun') continue; const m = flat(L.ceil, toShape(c.P, L.stairs.filter(inside(c.P))), cm, c.top); m.castShadow = true;
      for (const r of roofR) if (r.min < z + c.top - 1) for (const t of PansGeo.triangles(c.P)) { let q = PansGeo.inter(t, r.P); q = q && PansGeo.half(q, p => z + c.top - r.h(p) - .5); if (q) { const v = []; let cut = [q]; for (const a of ['x', 'y']) cut = cut.flatMap(P => { const V = P.map(p => p[a]), lo = Math.min(...V), n = Math.ceil((Math.max(...V) - lo) / 60), st = (Math.max(...V) - lo) / n; return [...Array(n)].map((_, i) => { const m = PansGeo.half(P, p => p[a] - lo - i * st); return m && PansGeo.half(m, p => lo + (i + 1) * st - p[a]); }).filter(Boolean); }); for (const Q of cut) for (let k = 1; k < Q.length - 1; k++) for (const p of [Q[0], Q[k], Q[k + 1]]) v.push(p.x, r.h(p) - z - 1, p.y); const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(v, 3)); e.computeVertexNormals(); const o = new T.Mesh(e, cm); o.receiveShadow = true; o.name = 'rampant'; slopesC.push(o); } }
    }
    trim(L.ceil, L); for (const o of slopesC) L.ceil.add(o);
    for (const w of doc.walls) wallSolids(w, L.solids);
    L.hull = [...g.polys.values()].flat().concat(doc.items.flatMap(it => corners(it)));
    g.rooms.forEach((r, k) => L.rooms.push({ name: guess(r, k), area: r.area, poly: r.poly, label: r.label, go: startIn(r, L) }));
    return L;
  }
  const high = o => Math.min(H - 5, o.high || (o.kind === 'fenetre' ? 120 : o.kind === 'porte' || o.kind === 'double' || o.kind === 'coulissante' ? 204 : 215)), sillOf = o => (o.kind === 'fenetre' ? Math.min(H - 30, o.sill == null ? 95 : o.sill) : 0);
  const openingsOf = w => doc.openings.filter(o => o.wall === w.id).sort((a, b) => a.pos - b.pos);
  function wallSolids(w, out) { const B = body(w), d = G.dirOf(B.a, B.b), l = G.len(w), at = s => ({ x: B.a.x + d.x * s, y: B.a.y + d.y * s }); let s = 0; for (const o of openingsOf(w)) { if (o.kind === 'fenetre') continue; const m = o.pos - o.w / 2; if (o.kind !== 'baie') { if (m > s) out.push([at(s), at(m), w.t / 2, wallH(w)]); s = o.pos + o.w / 2; } } if (l > s) out.push([at(s), at(l), w.t / 2, wallH(w)]); }
  function buildWalls() {
    doors = []; if (lit()) { lu.stop(); lu.begin(day.q); lu.U.gOn.value = 0; }
    for (const L of LV) withLevel(L.i, () => levelWalls(L));
    if (!roofG) buildRoof();
    world.traverse(o => { if (o.isMesh) lu.patch(o); }); if (lit()) for (const L of LV) lu.ready(L); places(LV[top3()]); apply(); warm();
  }
  function levelWalls(L) {
    H = L.H; const top = mode !== 'walk' && !full && L.i === upto ? Math.min(CUT, H) : H, { mat, box, cyl } = mod, g = geo(); if (L.shell) { L.g.remove(L.shell); dispose(L.shell); } const shell = L.shell = new T.Group(); L.g.add(shell);
    const inRoom = p => g.rooms.some(r => G.inside(p, r.poly)), cap = roofOn || mode === 'walk' ? mat.mur : mat.coupe;
    for (const w of doc.walls) {
      const Q = g.polys.get(w.id); if (!Q) continue; const d = G.dirOf(w.a, w.b), l = G.len(w), n = { x: -d.y, y: d.x };
      const cut = s => [-1, 1].map(k => ({ x: w.a.x + d.x * s + n.x * k * G.half(w, k), y: w.a.y + d.y * s + n.y * k * G.half(w, k) })), A = [Q[0], Q[1]], Z = [Q[3], Q[2]];
      const HW = wallH(w), part = (a, b, h0, h1) => { h1 = Math.min(h1, HW); if (b - a < .1 || h1 - h0 < .1) return; const p = a <= 0 ? A : cut(a), r = b >= l ? Z : cut(b); prism(shell, [p[0], p[1], r[1], r[0]], h0, Math.min(h1, top), mat.mur, h1 >= top ? cap : mat.mur); }; let s = 0;
      for (const o of openingsOf(w)) {
        const a = Math.max(s, o.pos - o.w / 2), b = Math.min(l, o.pos + o.w / 2), h0 = sillOf(o), h1 = Math.min(H - 5, HW, h0 + high(o)); if (h1 - h0 <= 10) continue; part(s, a, 0, H); part(a, b, 0, h0); part(a, b, h1, H); s = b;
        const X = openingXf(o), e = new T.Group(), W = o.w / 2, t = w.t / 2, D = Math.min(h1, top), P = mat.porte; e.position.set(X.x, 0, X.y); e.rotation.y = -Math.atan2(d.y, d.x); e.scale.set(o.fh ? -1 : 1, 1, o.fs ? -1 : 1); shell.add(e); doors.push(e);
        if (o.kind === 'passage') continue; const glass = o.kind === 'fenetre' || o.kind === 'baie', f = glass ? 4 : t + 1;
        if (glass) { mod.fenetre(e, W, h0, h1, top, t, o.kind === 'baie'); continue; }
        box(e, P, -W, -f, -W + 3, f, h0, D); box(e, P, W - 3, -f, W, f, h0, D); if (h1 <= top && h1 < HW) box(e, P, -W + 3, -f, W - 3, f, h1 - 3, h1); mod.chambranle(e, W, t, h1, top);
        const side = k => inRoom({ x: X.x + n.x * k * (t + 12), y: X.y + n.y * k * (t + 12) }), ext = g.rooms.length && side(1) !== side(-1), m = ext ? mat.entree : P, E = Math.min(h1 - 3.6, top), ok = h1 - 3.6 <= top;
        if (o.kind === 'porte') mod.vantail(e, m, -W + 3, -W + 7, t + 1.4, t + o.w - 5, E, ok, ext, 1);
        if (o.kind === 'double') { mod.vantail(e, m, -W + 3, -W + 7, t + 1.4, t + W - 2, E, ok, ext, 1); mod.vantail(e, m, W - 7, W - 3, t + 1.4, t + W - 2, E, ok, ext, 1); }
        if (o.kind === 'coulissante') { box(e, m, -W + o.w * .55, t + 2, -W + o.w * 1.55, t + 6, 1, E); box(e, mat.metal, -W, t + 1, -W + o.w * 1.6, t + 4, h1, Math.min(h1 + 5, top)); }
      }
      part(s, l, 0, H);
    }
    for (const Q of g.fills) { const z = Math.max(...Q.ws.map(wallH)); prism(shell, Q, 0, Math.min(z, top), mat.mur, z >= top ? cap : mat.mur); }
    for (const e of doors) if (e.parent === shell) fuse(e); shell.traverse(m => { if (m.material === mat.verre) m.castShadow = false; }); // le soleil passe par les vitres
    const gi = lit() ? lu.level(L, g.rooms, g.rooms.map(r => { const c = L.cov.find(c => G.inside(r.label, c.P)); return !c || (!Toits.custom() && c.k && doc.roofs[c.k - 1].type === 'aucun') ? 0 : c.top; }), L.below, L.stairs, p => { const r = roofR.find(r => r.S.every(f => f(p) >= 0)); return r ? r.h(p) - L.z : 1e9; }) : null; const kinds = new Map(g.rooms.map(r => [r, floorOf(r)])); amb.dress(shell, { gi, H, top, walk: mode === 'walk' && show.ceil, low: L.i ? SLAB : 0, F: amb.faces(H, high, sillOf), facade: Murs.clean(doc.facade), plinth: r => kinds.get(r) !== 'beton' }); trim(shell, L);
  }
  /* ---------- Pièces : étiquettes et point de départ de la visite ---------- */
  const inItem = (p, i, m) => { const a = -i.rot * Math.PI / 180, x = p.x - i.x, y = p.y - i.y; return Math.abs(x * Math.cos(a) - y * Math.sin(a)) < i.w / 2 + m && Math.abs(x * Math.sin(a) + y * Math.cos(a)) < i.h / 2 + m; };
  // depuis p, la direction qui voit le plus loin dans la pièce (vers son centre de préférence)
  const seen = (p, q, L) => !L.solids.some(([a, b, h, z]) => { if (z < 130) return false; const d = G.dirOf(p, q), X = G.lineX(p, d, a, G.dirOf(a, b)); if (!X) return false; const s = (X.x - p.x) * d.x + (X.y - p.y) * d.y; return s > 0 && s < G.dist(p, q) - 2 && G.project(X, a, b).d < h + 2; });
  function sight(p, r, L) {
    let best = { d: -1, t: r.label }; for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * Math.PI, dir = { x: Math.cos(a), y: Math.sin(a) }; let lo = 0, hi = 3000; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2, q = { x: p.x + dir.x * m, y: p.y + dir.y * m }; if (G.inside(q, r.poly) && seen(p, q, L)) lo = m; else hi = m; } const c = G.dot(dir, G.dirOf(p, r.label)), d = lo * (1 + .35 * c); if (d > best.d) best = { d, t: { x: p.x + dir.x * lo, y: p.y + dir.y * lo } }; }
    return best;
  }
  function startIn(r, L) {
    const xs = r.poly.map(p => p.x), ys = r.poly.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let best = { x: r.label.x, y: r.label.y }, bs = -1;
    for (let i = 1; i < 18; i++) for (let j = 1; j < 18; j++) { const p = { x: x0 + (x1 - x0) * i / 18, y: y0 + (y1 - y0) * j / 18 }; if (!G.inside(p, r.poly) || r.holes.some(h => G.inside(p, h)) || !free(p.x, p.y, L) || doc.items.some(q => !FU.all[q.type].low && inItem(p, q, 12))) continue; const e = G.edgeDist(p, r.poly); if (e < 22) continue; const v = sight(p, r, L), s = v.d + Math.min(e, 45) * .5; if (s > bs) { bs = s; best = p; best.t = v.t; } }
    const t = best.t || r.label; return [best.x, best.y, t.x, t.y];
  }
  // nom déduit des meubles quand la pièce n'en a pas
  function guess(r, i) {
    const n = nameOf(r); if (n && n.name) return n.name; const has = (...k) => doc.items.some(q => k.includes(q.type) && G.inside(q, r.poly));
    if (has('lit2', 'lit1', 'lit140', 'lit180', 'litsuperpose', 'litbebe')) return 'Chambre'; if (has('baignoire', 'baignoireangle', 'baignoireilot', 'douche', 'douche2')) return 'Salle de bain'; if (has('wc', 'wcsuspendu')) return 'WC';
    const k = has('plaque', 'evier', 'evier2', 'cuisiniere', 'frigo', 'frigous'), s = has('canape', 'canape2', 'canapeangle', 'meridienne', 'fauteuil', 'tv'); if (k && s) return 'Séjour et cuisine'; if (k) return 'Cuisine'; if (s) return 'Séjour';
    if (has('bureau', 'bureauangle')) return 'Bureau'; if (has('voiture', 'moto')) return 'Garage'; if (has('escalier', 'escalierquart', 'escalierdemi', 'colimacon')) return 'Escalier'; return r.area < 600 * 100 && doc.openings.filter(o => wallOf(o) && G.edgeDist(openingXf(o), r.poly) < 30).length > 1 ? 'Dégagement' : 'Pièce ' + (i + 1);
  }
  // point de vue dans le jardin, face à la maison, sans clôture ni haie entre les deux
  function outside(L) {
    const P = L.outs.flat(); if (!P.length) return null; const xs = P.map(p => p.x), ys = P.map(p => p.y), c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, rx = (Math.max(...xs) - Math.min(...xs)) / 2, ry = (Math.max(...ys) - Math.min(...ys)) / 2;
    const its = withLevel(L.i, () => doc.items.filter(i => !FU.all[i.type].low)), bad = p => L.blocks.some(i => inItem(p, i, 14)) || its.some(i => i.type !== 'pergola' && inItem(p, i, 25));
    for (const m of [900, 700, 500, 350, 200]) for (const k of [2, 1, 3, 14, 6, 15, 5, 0, 8, 4, 12, 10, 13, 11, 9, 7]) {
      const a = k * Math.PI / 8 + .2, u = { x: Math.cos(a), y: Math.sin(a) }, e = 1 / Math.max(Math.abs(u.x) / rx, Math.abs(u.y) / ry), at = d => ({ x: c.x + u.x * (e + d), y: c.y + u.y * (e + d) }); if (L.outs.some(o => G.inside(at(m), o))) continue; let ok = true;
      for (let d = 60; d <= m + 60 && ok; d += 12) ok = !bad(at(d)); if (ok) { const p = at(m); return [p.x, p.y, c.x, c.y]; }
    }
    return null;
  }
  function places(L) {
    const Lb = q('#v3l'), B = q('#v3r'); Lb.textContent = ''; B.textContent = ''; labels = []; spots = []; if (!L) return;
    for (const r of L.rooms) { const a = document.createElement('button'), s = document.createElement('span'), c = document.createElement('button'); spots.push({ go: r.go, area: r.area }); a.className = 'lb'; a.title = 'Visiter : ' + r.name; a.append(r.name); s.textContent = m2(r.area); a.append(s); a.onclick = () => walk(r.go, L.i); Lb.append(a); labels.push({ b: a, p: pt(r.label.x, r.label.y, L.z + 60) }); c.textContent = r.name; c.onclick = () => { walk(r.go, L.i); c.blur(); }; B.append(c); }
    const o = !L.i && outside(L); if (o) { const c = document.createElement('button'); c.textContent = 'Dehors'; c.dataset.out = 1; c.onclick = () => { walk(o, 0); pitch = .04; c.blur(); }; B.append(c); }
  }
  /* ---------- Vues ---------- */
  function ui() {
    for (const m of ['over', 'top', 'walk']) q('#v3-' + m).setAttribute('aria-pressed', mode === m); q('#v3-cut').setAttribute('aria-pressed', !full); q('#v3-full').setAttribute('aria-pressed', full && !roofOn); q('#v3-roof').setAttribute('aria-pressed', roofOn);
    const w = mode === 'walk', n = q('#v3n'); n.hidden = LV.length < 2; n.innerHTML = LV.map(L => `<button data-n="${L.i}" aria-pressed="${L.i === top3() && !(roofOn && !w)}">${esc(L.name)}</button>`).join(''); q('#v3p').hidden = !(w && document.body.classList.contains('touch')); q('#v3w').hidden = w; q('#v3l').hidden = w; q('#v3r').hidden = !w; q('#v3h').value = Math.round((LV[top3()] || {}).H || 250); q('#v3t').textContent = w ? 'Glisser pour regarder autour. Avancer avec les flèches ou ZQSD.' : 'Glisser pour tourner, clic droit pour déplacer, molette pour zoomer. Cliquer un nom de pièce pour y entrer.';
  }
  function frame(dir) {
    cam.fov = 35; cam.updateProjectionMatrix(); const c = pt(C.x, C.y, (LV[upto] || { z: 0 }).z + 40), t = Math.tan(cam.fov * Math.PI / 360), d = dir.normalize(); cam.position.copy(c).addScaledVector(d, 10); cam.lookAt(c); cam.updateMatrixWorld();
    const X = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), U = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), P3 = LV.filter(L => L.i <= upto).flatMap(L => (L.hull.length ? L.hull : hull).flatMap(p => [pt(p.x, p.y, L.z), pt(p.x, p.y, L.z + (full || L.i < upto ? L.H : CUT))])).concat(roofOn ? hull.map(p => pt((p.x + C.x) / 2, (p.y + C.y) / 2, roofTop)) : []), mid = A => { const v = P3.map(p => p.clone().sub(c).dot(A)); return (Math.min(...v) + Math.max(...v)) / 2; }, mx = mid(X), mu = mid(U); c.addScaledVector(X, mx).addScaledVector(U, mu); let need = 1;
    for (const p of P3) { const v = p.sub(c), f = v.dot(d); need = Math.max(need, f + Math.abs(v.dot(U)) / t, f + Math.abs(v.dot(X)) / (t * cam.aspect)); } orb.target.copy(c); cam.position.copy(c).addScaledVector(d, need * 1.1); orb.update(); dirty = true;
  }
  function view(m) { mode = m; keys.clear(); orb.enabled = true; buildWalls(); ui(); frame(m === 'top' ? new T.Vector3(0, 1, .001) : roofOn ? new T.Vector3(-.62, .7, 1) : new T.Vector3(-.3, 1, .62)); }
  function walk(go, li = wl) {
    const was = mode, chg = li !== wl; wl = li; mode = 'walk'; keys.clear(); orb.enabled = false; if (was !== 'walk' || chg) buildWalls(); const [x, y, lx, ly] = go, rm = LV[wl].rooms.find(r => G.inside({ x, y }, r.poly)); cam.fov = rm && rm.area < 40000 ? 82 : 66; cam.updateProjectionMatrix(); cam.position.copy(pt(x, y, LV[wl].z + EYE)); eye.jump = true; yaw = Math.atan2(-(lx - x), -(ly - y)); pitch = rm && rm.area < 40000 ? -.5 : -.2; ui(); dirty = true;
  }
  const defaultSpot = (li = wl) => { const r = (LV[li] || LV[0]).rooms.slice().sort((a, b) => b.area - a.area)[0]; return r ? r.go : [C.x, C.y + R * 60, C.x, C.y]; };
  function free(x, y, L = LV[wl]) { const p = { x, y }; return (!L.i || L.outs.some(o => G.inside(p, o))) && !L.solids.some(([a, b, h]) => G.project(p, a, b).d < h + 18) && !L.blocks.some(i => catOn(FU.all[i.type].cat) && inItem(p, i, 14)); }
  function step(dt) {
    if (mode !== 'walk' || !keys.size) return; const f = keys.has('f') - keys.has('b'), s = keys.has('r') - keys.has('l'); if (!f && !s) return; const v = 165 * dt / Math.hypot(f, s), dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * v, dy = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * v; let x = cam.position.x * 100 + C.x, y = cam.position.z * 100 + C.y; const stuck = !free(x, y);
    if (stuck || free(x + dx, y)) x += dx; if (stuck || free(x, y + dy)) y += dy; cam.position.copy(pt(x, y, LV[wl].z + EYE)); dirty = true;
  }
  function compass() { // le nord, vu depuis la caméra
    const n = (doc.nord || 0) * Math.PI / 180, v = new T.Vector3(); cam.getWorldDirection(v); if (Math.hypot(v.x, v.z) < .02) v.setFromMatrixColumn(cam.matrixWorld, 1); q('#v3c g').setAttribute('transform', `rotate(${((n - Math.atan2(v.x, -v.z)) * 180 / Math.PI).toFixed(1)})`);
  }
  function size() { const s = q('#v3s'), w = s.clientWidth, h = s.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; }
  let more = false; const sunBase = { v: null };
  // une image ; en qualité superbe, les suivantes s'ajoutent à la première tant que rien ne bouge
  function paint(moved) {
    if (day.q !== 'superbe') { more = false; ren.render(scene, cam); return; } const p0 = sun.position.clone(), d = p0.clone().sub(sun.target.position), l = d.length(), X = new T.Vector3(0, 1, 0).cross(d).normalize(), Y = d.clone().normalize().cross(X);
    more = lu.draw(cam, moved, (x, y) => { sun.position.copy(p0).addScaledVector(X, x * l * .011).addScaledVector(Y, y * l * .011); sun.updateMatrixWorld(); if (show.shadow) ren.shadowMap.needsUpdate = true; }); sun.position.copy(p0); sun.updateMatrixWorld(); if (!more && show.shadow) ren.shadowMap.needsUpdate = true;
  }
  function tick(t) {
    if (!opened) return; raf = requestAnimationFrame(tick); if (hold) { last = t; return; } allure(t - last); const dt = Math.min(.1, (t - last) / 1000); last = t; step(dt); if (mode === 'walk') cam.rotation.set(pitch, yaw, 0, 'YXZ'); else orb.update(); if (eye(dt)) dirty = true; if (!dirty) { if (more) paint(false); return; } dirty = false; amb.sky.position.copy(cam.position); paint(true); peint = true; compass();
    if (mode !== 'walk') { const s = q('#v3s'), v = new T.Vector3(); for (const { b, p } of labels) { v.copy(p).project(cam); b.hidden = v.z > 1; b.style.transform = `translate(${((v.x + 1) / 2 * s.clientWidth).toFixed(1)}px,${((1 - v.y) / 2 * s.clientHeight).toFixed(1)}px) translate(-50%,-50%)`; } }
  }
  async function shot() {
    amb.sky.position.copy(cam.position); paint(true); while (more) paint(false); const bl = await new Promise(r => ren.domElement.toBlob(r, 'image/png')); const x = await native.exportPng({ name: doc.name + ' 3D', bytes: new Uint8Array(await bl.arrayBuffer()) }); if (x && x.error) toast('Export impossible : ' + x.error); else if (x) toast(x.msg || 'Image 3D exportée');
  }
  function toitUI() { // toits dessinés sur le plan
    const L = Toits.list(); roofSel = Math.max(0, Math.min(roofSel, L.length - 1)); const o = L[roofSel], H = o && PansGeo.heights(o), sel = (k, t, O, v) => `<label>${t}<select data-tk="${k}">${Object.entries(O).map(([a, b]) => `<option value="${a}"${a === v ? ' selected' : ''}>${b}</option>`).join('')}</select></label>`, rng = (k, t, a, b, s, v, u) => `<label>${t}<span><input type="range" data-tk="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><output data-u="${u}">${v}${u}</output></span></label>`;
    q('#v3g').innerHTML = (o ? `<label>Toit<select data-tsel>${L.map((x, k) => `<option value="${k}"${k === roofSel ? ' selected' : ''}>Toit ${k + 1} (${met(x.w)} × ${met(x.h)})</option>`).join('')}</select></label>` + sel('type', 'Forme', PansGeo.TYPES, o.type) + (o.type === 'plat' ? '' : rng('pitch', 'Pente', 5, 60, 1, Math.round(o.pitch), '°')) + rng('eave', o.type === 'plat' ? 'Hauteur' : 'Bas du toit', 100, Math.max(900, Math.ceil(H.top)), 5, Math.round(PansGeo.eave(o)), ' cm') + rng('over', 'Débord', 0, 100, 5, Math.round(o.over), ' cm') + sel('cover', 'Couverture', Roof.COVERS, o.cover) : '<p>Aucun toit sur ce plan.</p>') + '<button class="b" data-draw>Dessiner le toit sur le plan</button>' + siteUI();
  }
  const siteUI = () => `<label>Terrain<select data-g="site">${Object.entries(Roof.GROUNDS).map(([a, b]) => `<option value="${a}"${a === (doc.site || 'neutre') ? ' selected' : ''}>${b}</option>`).join('')}</select></label>`;
  function roofUI() {
    if (Toits.custom()) { toitUI(); return; }
    const RF = roofList(); roofSel = Math.min(roofSel, RF.length - 1); const r = RF[roofSel], sel1 = (k, t, O, v) => `<label>${t}<select data-g="${k}">${Object.entries(O).map(([a, b]) => `<option value="${a}"${a === v ? ' selected' : ''}>${b}</option>`).join('')}</select></label>`, rng = (k, t, a, b, s, u) => `<label>${t}<span><input type="range" data-g="${k}" min="${a}" max="${b}" step="${s}" value="${r[k]}"><output data-u="${u}">${r[k]}${u}</output></span></label>`, pans = r.type !== 'aucun' && r.type !== 'plat';
    q('#v3g').innerHTML = `<label>Partie<select data-part>${RF.map((_, k) => `<option value="${k}"${k === roofSel ? ' selected' : ''}>${k ? 'Toit ' + (k + 1) : 'Toit principal'}</option>`).join('')}${RF.length < 6 ? '<option value="+">Ajouter un toit…</option>' : ''}</select></label>` + (roofSel ? `<div class="rms"><p>Pièces sous ce toit :</p>${LV.map(L => withLevel(L.i, () => geo().rooms.map((x, k) => `<label class="ck"><input type="checkbox" data-rm="${L.i}:${k}"${roofOf(x) === roofSel ? ' checked' : ''}>${esc(L.rooms[k] ? L.rooms[k].name : guess(x, k))}${LV.length > 1 ? ` <small>${esc(L.name)}</small>` : ''}</label>`).join(''))).join('')}</div>` : '') + sel1('type', 'Toit', Roof.TYPES, r.type) + (pans ? rng('pitch', 'Pente', 5, 60, 1, '°') + rng('over', 'Débord', 0, 100, 5, ' cm') + (r.type === 'p4' ? '' : r.type === 'p1' ? sel1('low', 'Côté le plus bas', Roof.SIDES, r.low) : sel1('dir', 'Faîtage', { auto: 'Automatique', x: 'Horizontal sur le plan', y: 'Vertical sur le plan' }, r.dir)) + sel1('cover', 'Couverture', Roof.COVERS, r.cover) : '') + (roofNote && pans ? `<p>${roofNote}</p>` : '') + (roofSel ? (r.type === 'aucun' ? '<p>Sans toit : la partie est à ciel ouvert.</p>' : '') + '<button class="b" data-rdel>Supprimer ce toit</button>' : '') + '<button class="b" data-draw>Dessiner le toit sur le plan</button><p>Pour prolonger un toit ou couvrir une forme particulière.</p>' + sel1('site', 'Terrain', Roof.GROUNDS, doc.site || 'neutre') + '<p>Clôtures, allées, piscine ou arbres : dans le plan, catégorie Extérieur.</p>';
  }
  const inView = P => { P.style.left = '0px'; const r = P.getBoundingClientRect(), k = Math.max(8 - r.left, Math.min(0, innerWidth - 8 - r.right)); P.style.left = k + 'px'; }; // menu entier dans l'écran
  function events() {
    const cv = ren.domElement, K = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const pop = q('#v3f'), fb = q('#v3-f'), closePop = () => { pop.hidden = true; fb.setAttribute('aria-expanded', false); };
    fb.onclick = e => { e.stopPropagation(); for (const k in pops) pops[k].shut(); if (pop.hidden) { filters(); pop.hidden = false; fb.setAttribute('aria-expanded', true); inView(pop); } else closePop(); };
    pop.addEventListener('change', e => { const f = e.target.dataset.f; if (!f) return; const v = e.target.checked; if (f === 'all') for (const c of FU.cats) show.cats[c] = v; else if (f.startsWith('cat:')) show.cats[f.slice(4)] = v; else show[f] = v; filters(); apply(); if (f === 'labels' || f === 'doors') return; });
    const pops = {}; for (const [b, id, ui2] of [['#v3-s', '#v3sn', () => sunUI()], ['#v3-m', '#v3mp', () => { const here = mode === 'walk' && LV[wl].rooms.findIndex(r => G.inside({ x: cam.position.x * 100 + C.x, y: cam.position.z * 100 + C.y }, r.poly)); if (mode === 'walk') wallSel = here >= 0 ? String(here) : 'ext'; else if (roofOn) wallSel = 'ext'; wallUI(); }]]) {
      const B = q(b), P = q(id), shut = () => { P.hidden = true; B.setAttribute('aria-expanded', false); }; pops[id] = { B, P, shut };
      B.onclick = () => { const was = P.hidden; closePop(); closeRoof(); for (const k in pops) pops[k].shut(); if (was) { ui2(); P.hidden = false; B.setAttribute('aria-expanded', true); inView(P); } };
    }
    q('#v3c').onclick = () => q('#v3-s').click();
    const sunIn = (e, end) => { const k = e.target.dataset.s; if (!k) return; const keep3 = () => { try { localStorage.setItem('kp3s', JSON.stringify(day)); } catch (_) { /* pour cette fois */ } }; if (k === 'q') { setQuality(e.target.value); keep3(); sunUI(); return; } if (k === 'b') { day.b = +e.target.value; e.target.parentNode.querySelector('output').textContent = day.b + ' %'; eye.jump = true; room3 = -2; dirty = true; if (end) keep3(); return; } if (k === 's') day.s = e.target.value; else if (k === 'h') day.h = +e.target.value; else { const v = +e.target.value % 360; if (v) doc.nord = v; else delete doc.nord; } const o = e.target.parentNode.querySelector('output'); if (o) o.textContent = k === 'h' ? Math.floor(day.h) + ' h ' + (day.h % 1 ? '30' : '00') : e.target.value + '°'; const kk = lighting.key; if (!end) lighting.key = day.s + day.h + (doc.nord || 0); lighting(); if (!end) lighting.key = kk; if (end) { relight(); try { localStorage.setItem('kp3s', JSON.stringify(day)); } catch (_) { /* pour cette fois */ } if (k === 'nord') commit(); if (k === 's') sunUI(); } };
    q('#v3sn').addEventListener('input', e => { if (!['s', 'q'].includes(e.target.dataset.s)) sunIn(e, false); }); q('#v3sn').addEventListener('change', e => sunIn(e, true));
    q('#v3mp').addEventListener('change', e => { if (e.target.dataset.w) { wallSel = e.target.value; wallUI(); } });
    q('#v3mp').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.wm || b.dataset.wc) setWalls(b.dataset); else if ('all' in b.dataset) { setWalls({}, true); toast('Appliqué à tout le niveau'); } });
    document.addEventListener('pointerdown', e => { for (const k in pops) { const { B, P, shut } = pops[k]; if (!P.hidden && !P.contains(e.target) && !B.contains(e.target) && !q('#v3c').contains(e.target)) shut(); } if (!pop.hidden && !pop.contains(e.target) && e.target !== fb) closePop(); if (!rp.hidden && !rp.contains(e.target) && e.target !== rb) closeRoof(); });
    const rp = q('#v3g'), rb = q('#v3-g'), closeRoof = () => { rp.hidden = true; rb.setAttribute('aria-expanded', false); };
    rb.onclick = () => { closePop(); for (const k in pops) pops[k].shut(); if (!rp.hidden) return closeRoof(); roofUI(); rp.hidden = false; rb.setAttribute('aria-expanded', true); inView(rp); };
    // la répartition des pièces change les plafonds : on reconstruit la maison sans bouger la caméra
    const reRoof = () => { const keep = mode; build(); mode = keep; if (mode !== 'walk') { roofOn = full = true; upto = wl = LV.length - 1; } buildWalls(); buildRoof(); ui(); roofUI(); apply(); };
    rp.addEventListener('change', e => {
      if ('tsel' in e.target.dataset) { roofSel = +e.target.value; roofUI(); return; }
      if (e.target.dataset.tk) { const L = Toits.own(), o = L[roofSel], k = e.target.dataset.tk, v = e.target.value; if (!o) return; if (k === 'type') PansGeo.change(o, { type: v }); else if (k === 'pitch') PansGeo.change(o, { pitch: +v }); else if (k === 'eave') PansGeo.setEave(o, +v); else o[k] = k === 'over' ? +v : v; L[roofSel] = PansGeo.clean(o); commit(); reRoof(); return; }
      if ('part' in e.target.dataset) { if (e.target.value === '+') { doc.roofs = [...(doc.roofs || []), Roof.clean({ ...roofList()[0], type: 'p1', pitch: 15 })]; roofSel = doc.roofs.length; commit(); toast('Coche les pièces qui sont sous ce toit'); } else roofSel = +e.target.value; roofUI(); inView(rp); return; }
      if (e.target.dataset.rm) { const [i, k] = e.target.dataset.rm.split(':').map(Number), on = e.target.checked; withLevel(i, () => { const x = geo().rooms[k]; let n = nameOf(x); if (!n) { n = { x: x.label.x, y: x.label.y, name: '', tint: TINTS[0] }; doc.names.push(n); } if (on) n.toit = roofSel; else delete n.toit; }); commit(); reRoof(); return; }
      const f = e.target.dataset.g; if (!f) return; if (f === 'site') { doc.site = e.target.value; if (doc.site === 'neutre') delete doc.site; } else { const nw = Roof.clean({ ...roofList()[roofSel], [f]: f === 'pitch' || f === 'over' ? parseFloat(String(e.target.value).replace(',', '.')) : e.target.value }); if (roofSel) doc.roofs[roofSel - 1] = nw; else doc.roof = nw; }
      commit(); if (f === 'site') { const o = world.getObjectByName('sol'); world.remove(o); dispose(o); ground(); } else { const was = roofOn && f !== 'type', w = mode === 'walk'; reRoof(); if (!w && !was && f === 'type' && roofList()[roofSel].type !== 'aucun') { frame(new T.Vector3(-.62, .7, 1)); } return; } roofUI(); apply();
    });
    rp.addEventListener('click', e => { if (e.target.closest('[data-draw]')) { close(); setTool('toit'); return; } if (!e.target.closest('[data-rdel]')) return; const k = roofSel; for (const L of LV) withLevel(L.i, () => doc.names.forEach(n => { if (n.toit === k) delete n.toit; else if (n.toit > k) n.toit--; })); doc.roofs.splice(k - 1, 1); if (!doc.roofs.length) delete doc.roofs; roofSel = 0; commit(); reRoof(); });
    rp.addEventListener('input', e => { if (!e.target.dataset.g && !e.target.dataset.tk) return; const s = e.target.parentNode.querySelector('output'); if (s) s.textContent = e.target.value + s.dataset.u; });
    cv.addEventListener('pointerdown', e => { if (document.activeElement) document.activeElement.blur(); if (mode === 'walk') { look = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', e => { if (!look || mode !== 'walk') return; yaw += (e.clientX - look[0]) * .0042; pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - look[1]) * .0042)); look = [e.clientX, e.clientY]; dirty = true; });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { look = null; });
    window.addEventListener('keydown', e => { if (!opened || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === 'Escape') for (const k in pops) if (!pops[k].P.hidden) { pops[k].shut(); return; } if (e.key === 'Escape' && !q('#v3g').hidden) { q('#v3g').hidden = true; q('#v3-g').setAttribute('aria-expanded', false); return; } if (e.key === 'Escape' && !q('#v3f').hidden) { q('#v3f').hidden = true; q('#v3-f').setAttribute('aria-expanded', false); return; } if (e.key === 'Escape') { mode === 'walk' ? view('over') : close(); return; } if (mode === 'walk' && K[e.code] && !e.ctrlKey) { e.preventDefault(); keys.add(K[e.code]); } });
    window.addEventListener('keyup', e => keys.delete(K[e.code])); window.addEventListener('blur', () => keys.clear());
    for (const b of document.querySelectorAll('#v3p button')) { b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* déjà relâché */ } keys.add(b.dataset.m); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.m)); b.addEventListener('contextmenu', e => e.preventDefault()); }
    const on3 = (id, f) => { q(id).onclick = e => { e.currentTarget.blur(); f(); }; };
    on3('#v3-over', () => view('over')); on3('#v3-top', () => view('top')); on3('#v3-walk', () => { const li = roofOn ? 0 : upto; walk(defaultSpot(li), li); });
    q('#v3n').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; b.blur(); const i = +b.dataset.n; if (mode === 'walk') walk(defaultSpot(i), i); else { roofOn = false; upto = wl = i; view(mode); } }; on3('#v3-cut', () => { full = roofOn = false; view(mode); }); on3('#v3-full', () => { full = true; roofOn = false; view(mode); });
    on3('#v3-roof', () => { if (!Toits.custom() && roofList().every(r => r.type === 'aucun')) { doc.roof = { ...doc.roof, type: 'p2' }; commit(); build(); } full = roofOn = true; upto = wl = LV.length - 1; view(mode); }); on3('#v3-img', shot);
    q('#v3h').onchange = e => { const v = parseFloat(e.target.value.replace(',', '.')), h = v > 0 && v < 10 ? v * 100 : v; if (!(h >= 180 && h <= 1000)) { toast('Hauteur entre 180 et 1000 cm'); ui(); return; } const li = top3(); if (li === (doc.lv ? doc.cur : 0)) doc.H = Math.round(h); else doc.lv[li].H = Math.round(h); commit(); const m = mode; build(); upto = wl = li; if (m === 'walk') { mode = 'over'; walk(defaultSpot(li), li); } else view(m); };
    q('#v3h').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); }; new ResizeObserver(() => { if (opened) size(); }).observe(q('#v3s'));
  }
  async function open(toit) {
    if (opened) return; if (!bounds(false)) { toast('Le plan est vide'); return; } cancelDraw(); setTool('select'); sel = null; render(); panel(); closeMenu(); q('#v3').hidden = false; q('#v3x').hidden = false; opened = true; q('#v3d').setAttribute('aria-pressed', true); q('#v3d').textContent = 'Retour au plan';
    try { await init(); if (!opened) return; fin = sansGpu ? .55 : 1; lent = 0; ratio(); size(); await pause(); build(); full = roofOn = toit === true; if (toit === true) upto = wl = LV.length - 1; view('over'); await hold; if (!opened) return; q('#v3x').hidden = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } catch (e) { console.warn(e); close(); toast('Vue 3D impossible sur cet ordinateur (accélération graphique indisponible)'); }
  }
  function close() { if (!opened) return; opened = false; if (lu) { clearTimeout(bakeT); lu.stop(); lu.free(); chip(-1); } q('#v3f').hidden = q('#v3g').hidden = q('#v3sn').hidden = q('#v3mp').hidden = true; keys.clear(); cancelAnimationFrame(raf); q('#v3').hidden = true; q('#v3d').setAttribute('aria-pressed', false); q('#v3d').textContent = 'Vue 3D'; render(); }
  return { open, close, back: () => (mode === 'walk' ? view('over') : close()), orb: () => orb, pt: (...a) => pt(...a), get opened() { return opened; }, get debug() { return { lu, lit, busy: busyP >= 0, eye, look: (a, b) => { yaw = a; pitch = b; dirty = true; }, mod, T, roofP, roofR, roofG, roofOn, roofTop, LV, upto, wl, furn, doors, show, sun, day, amb, scene, cam, mode, spots, free, solids: (LV[wl] || {}).solids, C, world, ren, pos: cam && C ? [cam.position.x * 100 + C.x, cam.position.z * 100 + C.y].map(Math.round) : null, y: cam && Math.round(cam.position.y * 100) }; } };
})();
document.querySelector('#v3d').addEventListener('click', e => { e.currentTarget.blur(); View3D.opened ? View3D.close() : View3D.open(); });
