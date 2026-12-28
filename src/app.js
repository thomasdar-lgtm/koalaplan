'use strict';
const APP_VERSION = '1.19.9';
const G = window.Geo, FU = window.Furniture;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = v => Math.round(v * 100) / 100;
const met = cm => (Math.round(cm) / 100).toFixed(2).replace('.', ',');
const m2 = a => (a / 1e4).toFixed(2).replace('.', ',') + ' m²';
let uid = 1; const nid = () => 'i' + (uid++);

const OPEN = {
  porte: { name: 'Porte', w: 83 }, double: { name: 'Double porte', w: 140 }, coulissante: { name: 'Porte coulissante', w: 83 }, passage: { name: 'Passage libre', w: 90 },
  fenetre: { name: 'Fenêtre', w: 120 }, baie: { name: 'Baie vitrée', w: 240 }
};
const TINTS = ['#ffffff', '#f6ecd9', '#dfeaf7', '#e0f0e0', '#f8e3e3', '#e6e8ec'];
const ROOM_NAMES = ['Séjour', 'Cuisine', 'Chambre', 'Salle de bain', 'WC', 'Entrée', 'Couloir', 'Bureau', 'Garage', 'Terrasse'];

/* ---------- Document ---------- */
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const goodId = v => typeof v === 'string' && v !== 'undefined' && /^[\w-]{8,64}$/.test(v); // les plans d'avant la 1.7 n'ont pas d'identifiant
// identifiant tiré du chemin : un ancien fichier garde le même à chaque ouverture, sans doublon dans la synchro
const fileId = p => { let a = 2166136261, b = 5381; for (const c of String(p).toLowerCase()) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 16777619) >>> 0; b = (Math.imul(b, 33) + n) >>> 0; } return 'fichier-' + a.toString(36) + b.toString(36); };
const readDoc = (o, p) => { const d = sanitize(o); if (p && !goodId(o.id)) d.id = fileId(p); return d; };
const blank = () => ({ v: 1, id: newId(), name: 'Nouveau plan', walls: [], openings: [], items: [], dims: [], texts: [], names: [] });
let doc = blank(), filePath = null, dirty = false;
let undoS = [], redoS = [], lastSnap = JSON.stringify(doc);
let cache = null;
const geo = () => cache || (cache = { ...G.wallPolys(doc.walls), ...G.findRooms(doc.walls) });

function sanitize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.walls)) throw new Error('ce fichier n’est pas un plan Koalaplan');
  const num = (v, d = 0) => (Number.isFinite(+v) ? Math.max(-1e6, Math.min(1e6, +v)) : d);
  const pt = p => ({ x: num(p && p.x), y: num(p && p.y) });
  const arr = a => (Array.isArray(a) ? a : []);
  const tint = c => (TINTS.includes(c) ? c : TINTS[0]);
  const d = blank();
  d.id = goodId(o.id) ? o.id : newId(); if (o.cloud) d.cloud = true;
  d.name = String(o.name || 'Plan').slice(0, 120);
  if (o.roof) d.roof = Roof.clean(o.roof); if (arr(o.roofs).length) d.roofs = o.roofs.slice(0, 5).map(Roof.clean); if (Array.isArray(o.toits)) d.toits = o.toits.slice(0, 40).map(PansGeo.clean).filter(Boolean); if (Roof.GROUNDS[o.site] && o.site !== 'neutre') d.site = o.site; if (Object.hasOwn(Styles.all, o.style) && o.style !== 'simple') d.style = o.style; if (Murs.clean(o.facade)) d.facade = Murs.clean(o.facade); const nord = Math.round(num(o.nord)) % 360; if (nord > 0) d.nord = nord;
  Object.assign(d, sanLevel(o, num, pt, arr, tint));
  if (Array.isArray(o.lv) && o.lv.length > 1) {
    const cur = Math.max(0, Math.min(o.lv.length - 1, Math.round(num(o.cur)))), nm = (r, i) => String((r && r.name) || LVN(i)).slice(0, 40);
    d.lv = o.lv.slice(0, 20).map((r, i) => (i === cur ? { name: nm(r, i) } : { name: nm(r, i), ...sanLevel({ walls: [], ...r }, num, pt, arr, tint) })); d.cur = Math.min(cur, d.lv.length - 1);
  }
  return d;
}
// un niveau du plan : murs, ouvertures, meubles, cotes, textes, noms de pièces et hauteur sous plafond
function sanLevel(o, num, pt, arr, tint) {
  const d = {}; if (o.H) d.H = Math.max(180, Math.min(1000, num(o.H, 250)));
  const ids = new Map(), id = old => { const k = nid(); ids.set(old, k); return k; };
  o = { ...o, walls: arr(o.walls) };
  d.walls = o.walls.map(w => ({ id: id(w.id), a: pt(w.a), b: pt(w.b), t: Math.max(1, num(w.t, 20)), off: Math.max(-200, Math.min(200, num(w.off))), al: Math.sign(num(w.al)), ...(num(w.h) > 0 ? { h: Math.max(10, Math.min(1000, num(w.h))) } : {}) }));
  d.openings = arr(o.openings).filter(x => OPEN[x.kind] && ids.has(x.wall)).map(x => ({ id: nid(), kind: x.kind, wall: ids.get(x.wall), pos: num(x.pos), w: Math.max(10, num(x.w, 80)), fh: !!x.fh, fs: !!x.fs, ...(x.high ? { high: Math.max(20, Math.min(900, num(x.high, 200))) } : {}), ...(x.sill != null && x.kind === 'fenetre' ? { sill: Math.max(0, Math.min(800, num(x.sill, 95))) } : {}) }));
  d.items = arr(o.items).filter(x => Object.hasOwn(FU.all, x.type)).map(x => ({ id: nid(), type: x.type, x: num(x.x), y: num(x.y), w: Math.max(5, num(x.w, 50)), h: Math.max(5, num(x.h, 50)), rot: num(x.rot), flip: !!x.flip, label: String(x.label || '').slice(0, 60), ...(Couleurs.clean(x.col, x.type) ? { col: Couleurs.clean(x.col, x.type) } : {}) }));
  d.dims = arr(o.dims).map(x => ({ id: nid(), a: pt(x.a), b: pt(x.b) }));
  d.texts = arr(o.texts).map(x => ({ id: nid(), x: num(x.x), y: num(x.y), s: Math.max(5, num(x.s, 25)), text: String(x.text || '').slice(0, 300) }));
  d.names = arr(o.names).map(x => ({ x: num(x.x), y: num(x.y), name: String(x.name || '').slice(0, 60), tint: tint(x.tint), ...(Styles.FLOORS.includes(x.sol) ? { sol: x.sol } : {}), ...(typeof x.peint === 'boolean' ? { peint: x.peint } : {}), ...(Murs.clean(x.mur) ? { mur: Murs.clean(x.mur) } : {}), ...(x.toit >= 1 && x.toit <= 5 ? { toit: Math.round(x.toit) } : {}) }));
  return d;
}
/* ---------- Niveaux ----------
   Le niveau affiché vit à la racine du plan (doc.walls…) ; les autres sont rangés dans doc.lv. */
const LK = ['walls', 'openings', 'items', 'dims', 'texts', 'names', 'H'], SLAB = 20;
const LVN = i => (i === 0 ? 'Rez-de-chaussée' : `Étage ${i}`);
function levels() { return doc.lv || [{ name: LVN(0) }]; }
function take() { const r = { name: doc.lv[doc.cur].name }; for (const k of LK) if (doc[k] !== undefined) r[k] = doc[k]; return r; }
function put(r) { for (const k of LK) { if (k === 'H') { if (r.H) doc.H = r.H; else delete doc.H; } else doc[k] = r[k] || []; } }
function withLevel(i, fn) { if (!doc.lv || i === doc.cur) return fn(); const keep = take(); put(doc.lv[i]); cache = null; try { return fn(); } finally { put(keep); cache = null; } }
function setLevel(i) {
  if (!doc.lv || i === doc.cur || !doc.lv[i]) return; cancelDraw(); sel = null;
  doc.lv[doc.cur] = take(); put(doc.lv[i]); doc.lv[i] = { name: doc.lv[i].name }; doc.cur = i; cache = null; commit();
}
function outerWalls() { // murs qui bordent l'extérieur
  const R = geo().rooms, inR = p => R.some(r => G.inside(p, r.poly) && !r.holes.some(h => G.inside(p, h)));
  return doc.walls.filter(w => { const d = G.dirOf(w.a, w.b), m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, k = w.t / 2 + 6; return inR({ x: m.x - d.y * k, y: m.y + d.x * k }) !== inR({ x: m.x + d.y * k, y: m.y - d.x * k }); });
}
function addLevel(how) {
  if (!doc.lv) { doc.lv = [{ name: LVN(0) }]; doc.cur = 0; } const src = how === 'ext' ? outerWalls() : how === 'tous' ? doc.walls : [];
  doc.lv.push({ name: LVN(doc.lv.length), walls: src.map(w => ({ ...w, id: nid() })), openings: [], items: [], dims: [], texts: [], names: [], ...(doc.H ? { H: doc.H } : {}) });
  setLevel(doc.lv.length - 1); toast(doc.lv[doc.cur].name + ' ajouté');
}
async function delLevel() {
  const lv = doc.lv; if (!lv || lv.length < 2) return; const i = doc.cur, n = lv[i].name;
  if ((doc.walls.length || doc.items.length) && !await ask('Supprimer ce niveau ?', `${esc(n)} et tout ce qu'il contient seront effacés.`, 'Supprimer')) return;
  setLevel(i === 0 ? 1 : i - 1); doc.lv.splice(i, 1); if (doc.cur > i) doc.cur--; if (doc.lv.length === 1) { delete doc.lv; delete doc.cur; } commit(); toast(n + ' supprimé');
}
function ask(t, p, yes, extra = '') {
  return new Promise(done => {
    const d = document.createElement('div'); d.className = 'sdlg kpdlg'; d.innerHTML = `<div role="dialog" aria-modal="true"><h2>${t}</h2><p>${p}</p>${extra}<div class="r"><button data-a="">Annuler</button>${yes ? `<button class="y" data-a="ok">${yes}</button>` : ''}</div></div>`; document.body.append(d);
    const end = v => { d.remove(); done(v); }; d.addEventListener('cancel', () => end(null)); d.addEventListener('click', e => { if (e.target === d) return end(null); const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a || null); });
  });
}
async function newLevelDialog() {
  const how = await ask('Ajouter un étage', 'Il se place au-dessus des autres niveaux. Le niveau du dessous reste visible en transparence pour dessiner par-dessus.', '', '<div class="r" style="flex-direction:column;align-items:stretch;margin-bottom:12px"><button class="y" data-a="ext">Reprendre les murs extérieurs</button><button data-a="tous">Reprendre tous les murs</button><button data-a="vide">Étage vide</button></div>');
  if (how) addLevel(how);
}
// contour du niveau du dessous, en transparence
const ghosts = new WeakMap();
function ghostSVG(r) {
  if (ghosts.has(r)) return ghosts.get(r); const { polys } = G.wallPolys(r.walls || []); let s = '<g pointer-events="none" opacity=".18">';
  for (const q of polys.values()) s += `<path class="gw" d="${path(q)}"/>`;
  for (const i of r.items || []) if (FU.all[i.type] && FU.all[i.type].cat === 'Escaliers') s += `<g class="it" transform="translate(${n1(i.x)} ${n1(i.y)}) rotate(${n1(i.rot)})"><g>${FU.all[i.type].draw(i.w, i.h)}</g></g>`;
  s += '</g>'; ghosts.set(r, s); return s;
}
function levelBar() {
  const L = levels(), b = $('#lvb'); b.innerHTML = L.map((r, i) => `<button data-lv="${i}" aria-pressed="${i === doc.cur}">${esc(r.name)}</button>`).join('') + '<button data-lv="+" title="Ajouter un étage" aria-label="Ajouter un étage">+ Étage</button>';
  b.hidden = L.length === 1 && !doc.walls.length;
}
function nameOf(room) { return doc.names.find(n => G.inside(n, room.poly) && !room.holes.some(h => G.inside(n, h))); }

const resetGeo = () => { cache = null; };
function commit() {
  realign(); cache = null;
  for (const r of geo().rooms) { const n = nameOf(r); if (n) { n.x = r.label.x; n.y = r.label.y; } }
  const s = JSON.stringify(doc);
  if (s !== lastSnap) { Sync.changed(); undoS.push(lastSnap); if (undoS.length > 200) undoS.shift(); redoS = []; lastSnap = s; setDirty(true); }
  autosave(); render(); panel(); Sync.check();
}
function setDirty(v) {
  dirty = v;
  native.setTitle((dirty ? '● ' : '') + doc.name + ' — Koalaplan');
  $('#docname').value = doc.name; $('#dot').hidden = !dirty;
  $('#undo').disabled = !undoS.length; $('#redo').disabled = !redoS.length;
}
function autosave() { try { localStorage.setItem('kp', JSON.stringify({ doc, filePath, dirty })); } catch (e) { toast('Sauvegarde automatique impossible'); } }
function timeTravel(from, to) {
  if (!from.length) return; View3D.close();
  cancelDraw(); to.push(lastSnap); lastSnap = from.pop(); { const { id, cloud } = doc; doc = JSON.parse(lastSnap); doc.id = id; if (cloud) doc.cloud = true; else delete doc.cloud; lastSnap = JSON.stringify(doc); } cache = null; Sync.changed(); // annuler ne détache pas le plan de la synchro
  sel = null;
  setDirty(true); autosave(); render(); panel();
}
function loadDoc(d, path, isDirty) {
  View3D.close();
  doc = d; filePath = path || null; undoS = []; redoS = []; lastSnap = JSON.stringify(doc); cache = null; sel = null; cancelDraw(); setTool('select');
  setDirty(!!isDirty); autosave(); fit(); panel(); Sync.check();
}

/* ---------- Dessin SVG ---------- */
const CSS = `
.w{fill:#1b2636;stroke:#1b2636;stroke-width:.7;stroke-linejoin:round}.rm{stroke:none}.w.wlo{fill:#fff;stroke-width:1.6}.th{fill:none;stroke:#2c394c;stroke-width:1.6}.op{fill:#fff;stroke:#2c394c;stroke-width:1.6}
${FU.CSS}
.hit,.it .hit{fill:transparent;stroke:none}.dm{stroke:#68758b;stroke-width:1.1;fill:none}
text{font-family:'Segoe UI',Arial,sans-serif;text-anchor:middle;dominant-baseline:central;font-variant-numeric:tabular-nums}
.tn{font-size:25px;font-weight:600;fill:#1b2636}.ta{font-size:20px;fill:#55627a}.td{font-size:16px;fill:#4a566b}.tl{font-size:14px;fill:#55627a}
.halo{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round;stroke-opacity:.85}
.gw{fill:#1b2636}.ob{fill:#fff}`;
const P = L => L.map(p => n1(p.x) + ' ' + n1(p.y)).join('L');
const path = (L, holes = []) => 'M' + P(L) + 'Z' + holes.map(h => 'M' + P(h) + 'Z').join('');
function tAng(a, b) { let d = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; if (d > 90.01) d -= 180; if (d <= -89.99) d += 180; return d; }
function label(x, y, ang, t, cls) { return `<text transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(ang)})" class="${cls} halo">${t}</text>`; }

function dimLine(a, b, off) {
  const d = G.dirOf(a, b), n = { x: -d.y, y: d.x }, l = G.dist(a, b);
  const A = { x: a.x + n.x * off, y: a.y + n.y * off }, B = { x: b.x + n.x * off, y: b.y + n.y * off };
  let s = '';
  if (off) for (const [p, q] of [[a, A], [b, B]]) s += `M${n1(p.x + n.x * 8)} ${n1(p.y + n.y * 8)}L${n1(q.x + n.x * 6)} ${n1(q.y + n.y * 6)}`;
  s += `M${n1(A.x)} ${n1(A.y)}L${n1(B.x)} ${n1(B.y)}`;
  for (const p of [A, B]) s += `M${n1(p.x - (d.x + n.x) * 5)} ${n1(p.y - (d.y + n.y) * 5)}L${n1(p.x + (d.x + n.x) * 5)} ${n1(p.y + (d.y + n.y) * 5)}`;
  const k = off ? 12 : 0;
  return `<path class="dm" d="${s}"/>` + label((A.x + B.x) / 2 + n.x * k, (A.y + B.y) / 2 + n.y * k, tAng(a, b), met(l), 'td');
}
// axe réel du corps du mur (décalé quand le mur est aligné sur une face de son voisin)
function body(w) { const d = G.dirOf(w.a, w.b), k = w.off || 0, f = p => ({ x: p.x - d.y * k, y: p.y + d.x * k }); return { a: f(w.a), b: f(w.b) }; }
function wallOf(o) { return doc.walls.find(w => w.id === o.wall); }
function openingXf(o) {
  const w = wallOf(o), B = body(w), d = G.dirOf(w.a, w.b), a = Math.atan2(d.y, d.x) * 180 / Math.PI;
  return { w, t: w.t, x: B.a.x + d.x * o.pos, y: B.a.y + d.y * o.pos, d, xf: `translate(${n1(B.a.x + d.x * o.pos)} ${n1(B.a.y + d.y * o.pos)}) rotate(${n1(a)})` };
}
function openingSVG(o, ghost) {
  const { t, xf } = openingXf(o), w = o.w, x = -w / 2, y = -t / 2, m = style().edge ? 2.3 : .3; let s = `<rect x="${x}" y="${y - m}" width="${w}" height="${t + 2 * m}" class="ob"/>`;
  const jambs = `<path class="th" d="M${x} ${y}V${-y}M${-x} ${y}V${-y}"/>`;
  if (o.kind === 'porte') s += `<path class="dm" stroke-dasharray="5 4" d="M${x} ${-y + w}A${w} ${w} 0 0 0 ${-x} ${-y}"/><rect class="op" x="${x}" y="${-y}" width="4" height="${w}"/>`;
  if (o.kind === 'double') { const h = w / 2; s += `<path class="dm" stroke-dasharray="5 4" d="M${x} ${-y + h}A${h} ${h} 0 0 0 0 ${-y}A${h} ${h} 0 0 0 ${-x} ${-y + h}"/><rect class="op" x="${x}" y="${-y}" width="4" height="${h}"/><rect class="op" x="${-x - 4}" y="${-y}" width="4" height="${h}"/>`; }
  if (o.kind === 'coulissante') s += `<rect class="op" x="${x + w * .55}" y="${-y + 2}" width="${w}" height="4"/><path class="dm" stroke-dasharray="5 4" d="M${x} ${-y + 4}H${x + w * .55}"/>`;
  if (o.kind === 'passage') s += `<path class="dm" stroke-dasharray="6 5" d="M${x} ${y}H${-x}M${x} ${-y}H${-x}"/>`;
  if (o.kind === 'fenetre') s += `<rect class="op" x="${x}" y="${y}" width="${w}" height="${t}"/><path class="th" d="M${x} 0H${-x}"/>`;
  if (o.kind === 'baie') s += `<path class="th" d="M${x} ${y}H${-x}M${x} ${-y}H${-x}"/><rect class="op" x="${x}" y="-4" width="${w * .52}" height="4"/><rect class="op" x="${-x - w * .52}" y="0" width="${w * .52}" height="4"/>`;
  s += jambs;
  return `<g ${ghost ? 'opacity=".75"' : `data-k="openings" data-id="${o.id}"`} transform="${xf} scale(${o.fh ? -1 : 1} ${o.fs ? -1 : 1})">${s}<rect class="hit" x="${x}" y="${Math.min(y, -8)}" width="${w}" height="${Math.max(t, 16)}"/></g>`;
}
function itemSVG(i, ghost) {
  const f = FU.all[i.type];
  return `<g class="it" ${ghost ? 'opacity=".7"' : `data-k="items" data-id="${i.id}"`} transform="translate(${n1(i.x)} ${n1(i.y)}) rotate(${n1(i.rot)})"${Couleurs.vars(i)}><rect class="hit" x="${-i.w / 2}" y="${-i.h / 2}" width="${i.w}" height="${i.h}"/><g${i.flip ? ' transform="scale(-1 1)"' : ''}>${f.draw(i.w, i.h)}</g></g>` +
    (i.label ? label(i.x, i.y, 0, esc(i.label), 'tl') : '');
}
// style du plan (voir styles.js) et sol de chaque pièce : choisi à la main, sinon d'après le nom
const styleKey = () => (Object.hasOwn(Styles.all, doc.style || '') ? doc.style : 'simple'), style = () => Styles.all[styleKey()];
const WET = ['wc', 'wcsuspendu', 'douche', 'douche2', 'baignoire', 'baignoireangle', 'baignoireilot', 'lavelinge'];
function floorOf(r) {
  const n = nameOf(r); if (n && n.sol) return n.sol; const t = plain(n ? n.name : '').trim();
  if (/garage|cave|terrasse|atelier|balcon/.test(t)) return 'beton'; if (/bain|wc|toilet|douche|buander|cuisine$/.test(t)) return 'carrelage'; if (/couloir|entree|hall|degagement/.test(t)) return 'pierre';
  return doc.items.some(i => WET.includes(i.type) && G.inside(i, r.poly)) ? 'carrelage' : 'parquet';
}
/* Place des noms et des cotes intérieures : on évite les meubles, les portes et les autres textes. Calculé une fois par modification. */
let tctx = null; const textW = (t, f) => { tctx = tctx || document.createElement('canvas').getContext('2d'); tctx.font = f + " 'Segoe UI',Arial,sans-serif"; return tctx.measureText(t).width; };
function layout() {
  const g = geo(), up = !!style().caps; if (g.lay && g.lay.up === up) return g.lay;
  const lay = { up, names: [], dims: [] }, box = L => ({ x0: Math.min(...L.map(p => p.x)), x1: Math.max(...L.map(p => p.x)), y0: Math.min(...L.map(p => p.y)), y1: Math.max(...L.map(p => p.y)) });
  const at = (x, y, w, h) => ({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }), hit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const obs = []; const cost = b => obs.reduce((s, o) => s + hit(b, o), 0);
  for (const i of doc.items) if (!FU.all[i.type].low) { const a = i.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a)); obs.push(at(i.x, i.y, i.w * c + i.h * n, i.w * n + i.h * c)); if (i.label) obs.push(at(i.x, i.y, i.label.length * 8, 16)); }
  for (const o of doc.openings) if (wallOf(o) && (o.kind === 'porte' || o.kind === 'double')) {
    const q = openingXf(o), n = { x: -q.d.y, y: q.d.x }, s = o.fs ? -1 : 1, h = o.kind === 'porte' ? o.w : o.w / 2;
    obs.push(box([[-o.w / 2, q.t / 2], [o.w / 2, q.t / 2], [-o.w / 2, q.t / 2 + h], [o.w / 2, q.t / 2 + h]].map(([u, v]) => ({ x: q.x + q.d.x * u + n.x * v * s, y: q.y + q.d.y * u + n.y * v * s }))));
  }
  for (const t of doc.texts) obs.push(at(t.x, t.y, t.text.length * t.s * .6, t.s * 1.3));
  for (const d of doc.dims) obs.push(at((d.a.x + d.b.x) / 2, (d.a.y + d.b.y) / 2, 40, 40));
  const inside = (b, r) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].every(([x, y]) => G.inside({ x, y }, r.poly) && !r.holes.some(h => G.inside({ x, y }, h)));
  g.rooms.forEach(r => {
    const n = nameOf(r), nm = n && n.name, p = r.label, w0 = Math.max(textW(m2(r.area), '20px'), nm ? (up ? textW(n.name.toUpperCase(), '600 21px') + n.name.length * 1.5 : textW(n.name, '600 25px')) : 0) + 6, h0 = nm ? 54 : 24; let best = null;
    for (const k of [1, .85, .7]) { // pièce trop serrée : le texte rétrécit un peu
      const w = w0 * k, h = h0 * k, tryAt = (i, j) => { const x = p.x + i * 10, y = p.y + j * 10, b = at(x, y, w, h), c = cost(b), out = inside(b, r) ? 0 : 1; const s = c + out * 400 + Math.hypot(i, j) * 20; if (!best || s < best.s - 1e-6) best = { x, y, k, s, free: !c && !out }; return !c && !out; };
      best = null; if (!tryAt(0, 0)) for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) tryAt(i, j); // on s'écarte le moins possible du centre
      if (best.free) break;
    }
    lay.names.push(best); obs.push(at(best.x, best.y, w0 * best.k, h0 * best.k));
  });
  g.rooms.forEach(r => {
    const R = roomIsRect(r) && rectSides(r);
    for (const L of [r.poly, ...r.holes]) L.forEach((a, i) => {
      if (R && a !== R.W.p && a !== R.H.p) return; // pièce rectangulaire : deux cotes suffisent
      const b = L[(i + 1) % L.length], l = G.dist(a, b); if (l < 55) return; const E = [[a, b, 0]]; if (R) E.push([L[(i + 2) % 4], L[(i + 3) % 4], 60]);
      let best = null; const ang = tAng(a, b), c = Math.abs(Math.cos(ang * Math.PI / 180)), n = Math.abs(Math.sin(ang * Math.PI / 180));
      for (const [u, v, pen] of E) { const d = G.dirOf(u, v); for (const t of [0, .1, -.1, .2, -.2, .3, -.3, .4, -.4]) {
        const m = l * (.5 + t); if (m < 24 || m > l - 24) continue; const x = u.x + d.x * m - d.y * 13, y = u.y + d.y * m + d.x * 13, bx = at(x, y, 40 * c + 18 * n, 40 * n + 18 * c), s = cost(bx) + pen + Math.abs(t) * 100; if (!best || s < best.s - 1e-6) best = { x, y, s, bx };
      } }
      if (!best) return; obs.push(best.bx); lay.dims.push(label(best.x, best.y, ang, met(l), 'td'));
    });
  });
  return (g.lay = lay);
}
function planSVG(o) {
  const g = geo(), S = style(), lay = layout(); let s = '';
  g.rooms.forEach((r, i) => { const n = nameOf(r); s += `<path class="rm" data-k="room" data-id="${i}" fill-rule="evenodd" fill="${S.floor(floorOf(r), n ? n.tint : '#fff')}" d="${path(r.poly, r.holes)}"/>`; if (S.tint && n && n.tint !== '#ffffff') s += `<path class="rm tint" pointer-events="none" fill-rule="evenodd" fill="${n.tint}" d="${path(r.poly, r.holes)}"/>`; });
  if (doc.lv && doc.cur > 0 && doc.lv[doc.cur - 1]) s += ghostSVG(doc.lv[doc.cur - 1]); // niveau du dessous, en transparence
  for (const i of doc.items) if (FU.all[i.type].low) s += itemSVG(i); // tapis et sols sous les meubles
  if (S.shadow) s += `<g class="shd" pointer-events="none" opacity=".2" transform="translate(3 4)">${doc.items.filter(i => !FU.all[i.type].low).map(i => `<g transform="translate(${n1(i.x)} ${n1(i.y)}) rotate(${n1(i.rot)})${i.flip ? ' scale(-1 1)' : ''}">${FU.all[i.type].draw(i.w, i.h)}</g>`).join('')}</g>`;
  for (const i of doc.items) if (!FU.all[i.type].low) s += itemSVG(i);
  if (S.edge) { const e = [...doc.walls.filter(w => g.polys.has(w.id)).map(w => g.polys.get(w.id)), ...g.fills]; s += `<path pointer-events="none" fill="${S.edge}" stroke="${S.edge}" stroke-width="4" stroke-miterlimit="1.5" d="${e.map(q => path(q)).join('')}"/>`; }
  for (const lo of [true, false]) for (const w of doc.walls) if (g.polys.has(w.id) && isLow(w) === lo) s += `<path class="w${lo ? ' wlo' : ''}" data-k="walls" data-id="${w.id}" d="${path(g.polys.get(w.id))}"/>`;
  for (const f of g.fills) s += `<path class="w${f.ws.every(isLow) ? ' wlo' : ''}" pointer-events="none" d="${path(f)}"/>`;
  for (const x of doc.openings) if (wallOf(x)) s += openingSVG(x);
  if (o.dims) {
    s += '<g pointer-events="none">';
    s += lay.dims.join('');
    for (const L of g.outlines) L.forEach((a, i) => {
      const n = L.length, b = L[(i + 1) % n], d = G.dirOf(a, b), rentrant = G.cross(G.dirOf(L[(i + n - 1) % n], a), d) > .03 || G.cross(d, G.dirOf(b, L[(i + 2) % n])) > .03;
      if (G.dist(a, b) >= 30) s += dimLine(a, b, rentrant ? 20 : 55); // cote rapprochée dans un angle rentrant
    });
    s += '</g>';
  }
  for (const d of doc.dims) s += `<g data-k="dims" data-id="${d.id}"><line x1="${d.a.x}" y1="${d.a.y}" x2="${d.b.x}" y2="${d.b.y}" stroke="transparent" stroke-width="16"/>${dimLine(d.a, d.b, 0)}</g>`;
  g.rooms.forEach((r, i) => {
    const n = nameOf(r), p = lay.names[i], q = p.k === 1 ? '' : ` transform="translate(${n1(p.x)} ${n1(p.y)}) scale(${p.k}) translate(${n1(-p.x)} ${n1(-p.y)})"`; s += `<g pointer-events="none"${q}>`;
    if (n && n.name) s += label(p.x, p.y - 13, 0, esc(n.name), 'tn');
    s += label(p.x, p.y + (n && n.name ? 14 : 0), 0, m2(r.area), 'ta') + '</g>';
  });
  for (const t of doc.texts) s += `<g data-k="texts" data-id="${t.id}"><text x="${t.x}" y="${t.y}" class="tn fr halo" style="font-size:${t.s}px">${esc(t.text) || '…'}</text></g>`;
  return s;
}
function bounds(withDims) {
  const pts = []; const g = geo();
  for (const L of g.polys.values()) pts.push(...L);
  if (withDims) for (const L of g.outlines) for (const p of L) pts.push({ x: p.x - 80, y: p.y - 80 }, { x: p.x + 80, y: p.y + 80 });
  for (const i of doc.items) { const r = Math.hypot(i.w, i.h) / 2; const q = i.rot % 90 ? [r, r] : i.rot % 180 ? [i.h / 2, i.w / 2] : [i.w / 2, i.h / 2]; pts.push({ x: i.x - q[0], y: i.y - q[1] }, { x: i.x + q[0], y: i.y + q[1] }); }
  for (const o of doc.openings) if (wallOf(o)) { const q = openingXf(o), r = o.kind === 'porte' ? o.w + 10 : o.w / 2 + 10; pts.push({ x: q.x - r, y: q.y - r }, { x: q.x + r, y: q.y + r }); }
  for (const d of doc.dims) pts.push(d.a, d.b);
  for (const t of doc.texts) { const r = t.text.length * t.s * .3; pts.push({ x: t.x - r, y: t.y - t.s }, { x: t.x + r, y: t.y + t.s }); }
  if (!pts.length) return null;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/* ---------- Vue ---------- */
const svg = $('#cv');
let view = { x: -500, y: -350, k: 1 }, showDims = true, sel = null, tool = 'select', cur = null, draft = null, typed = '', drag = null, place = null, space = false, shift = false;
let wallT = 20, doorKind = 'porte', winKind = 'fenetre';
const toWorld = e => { const r = svg.getBoundingClientRect(); return { x: view.x + (e.clientX - r.left) / view.k, y: view.y + (e.clientY - r.top) / view.k }; };
function fit() {
  const b = bounds(showDims), r = svg.getBoundingClientRect();
  if (!b) { view = { k: .9, x: -r.width / 1.8, y: -r.height / 1.8 }; } else {
    const k = Math.min(3, Math.min((r.width - 80) / Math.max(b.w, 50), (r.height - 110) / Math.max(b.h, 50)));
    view = { k, x: b.x + b.w / 2 - r.width / 2 / k, y: b.y + b.h / 2 - r.height / 2 / k };
  }
  render();
}
function zoom(f, cx, cy) {
  const r = svg.getBoundingClientRect(); cx = cx == null ? r.width / 2 : cx; cy = cy == null ? r.height / 2 : cy;
  const k = Math.max(.08, Math.min(8, view.k * f)), wx = view.x + cx / view.k, wy = view.y + cy / view.k;
  view = { k, x: wx - cx / k, y: wy - cy / k }; render();
}
let raf = 0;
function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  const r = svg.getBoundingClientRect(), k = view.k, W = r.width / k, H = r.height / k;
  const step = k > 1.6 ? 10 : k > .35 ? 50 : 100, big = step === 10 ? 100 : step === 50 ? 100 : 500;
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${W} ${H}`);
  const full = `x="${view.x}" y="${view.y}" width="${W}" height="${H}"`;
  const S = style(); SEL = S.sel; RED = S.red; svg.parentNode.style.setProperty('--ink', S.ink);
  svg.innerHTML = `<style>${CSS}${S.css}</style><defs>${S.defs}
    <pattern id="g1" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M${step} 0H0V${step}" fill="none" stroke="${S.g1}" stroke-width="${.7 / k}"/></pattern>
    <pattern id="g2" width="${big}" height="${big}" patternUnits="userSpaceOnUse"><path d="M${big} 0H0V${big}" fill="none" stroke="${S.g2}" stroke-width="${1 / k}"/></pattern></defs>
    <rect ${full} fill="${S.bg}"/><rect ${full} fill="url(#g1)"/><rect ${full} fill="url(#g2)"/><g class="ps-${styleKey()}">${planSVG({ dims: showDims })}${overlay()}</g>`;
  const bar = [50, 100, 200, 500, 1000, 2000].find(v => v * k >= 70) || 2000;
  $('#scale i').style.width = bar * k + 'px'; $('#scale b').textContent = bar / 100 + ' m';
  $('#zoomv').textContent = Math.round(k * 100) + ' %';
  chrome();
  $('#empty').hidden = !!(doc.lv || doc.walls.length || doc.items.length || doc.texts.length || doc.dims.length || draft || tool !== 'select');
  hud();
}
let SEL = '#2563eb', RED = '#e5383b'; // selon le style du plan
function handle(p, id, cls = '') { const r = (touchUI ? 13 : 6) / view.k; return `<circle data-k="handle" data-id="${id}" class="${cls}" cx="${p.x}" cy="${p.y}" r="${r}" fill="#fff" stroke="${SEL}" stroke-width="${2 / view.k}" style="cursor:grab"/>`; }
window.__drag = () => drag;
function selObj() { return sel && sel.k !== 'room' && sel.k !== 'multi' ? doc[sel.k].find(o => o.id === sel.id) : null; }
function selRoom() { return sel && sel.k === 'room' ? geo().rooms.find(r => G.inside(sel.p, r.poly)) : null; }
function itemCorner(i, sx, sy) { const a = i.rot * Math.PI / 180, x = sx * i.w / 2, y = sy * i.h / 2; return { x: i.x + x * Math.cos(a) - y * Math.sin(a), y: i.y + x * Math.sin(a) + y * Math.cos(a) }; }
function overlay() {
  const k = view.k, lw = 2 / k; let s = ''; const o = selObj(), rm = selRoom();
  if (rm) s += `<path d="${path(rm.poly, rm.holes)}" fill="${SEL}" fill-opacity=".07" stroke="${SEL}" stroke-width="${lw}" pointer-events="none"/>`;
  if (o && sel.k === 'walls') {
    const q = geo().polys.get(o.id);
    if (q) s += `<path d="${path(q)}" fill="${SEL}" fill-opacity=".55" stroke="${SEL}" stroke-width="${lw}" pointer-events="none"/>` + handle(body(o).a, 'a') + handle(body(o).b, 'b');
  }
  if (o && sel.k === 'openings' && wallOf(o)) s += openSel(o);
  if (o && sel.k === 'items') {
    const top = itemCorner(o, 0, -1), a = o.rot * Math.PI / 180, h = { x: top.x + Math.sin(a) * 24 / k, y: top.y - Math.cos(a) * 24 / k };
    s += `<rect transform="translate(${o.x} ${o.y}) rotate(${o.rot})" x="${-o.w / 2}" y="${-o.h / 2}" width="${o.w}" height="${o.h}" fill="none" stroke="${SEL}" stroke-width="${lw}" pointer-events="none"/><line x1="${top.x}" y1="${top.y}" x2="${h.x}" y2="${h.y}" stroke="${SEL}" stroke-width="${lw}"/>` + handle(h, 'rot') + handle(itemCorner(o, 1, 1), 'size');
  }
  if (o && sel.k === 'dims') s += handle(o.a, 'a') + handle(o.b, 'b');
  if (o && sel.k === 'texts') { const w = Math.max(30, o.text.length * o.s * .6); s += `<rect x="${o.x - w / 2}" y="${o.y - o.s * .8}" width="${w}" height="${o.s * 1.6}" fill="none" stroke="${SEL}" stroke-width="${lw}" pointer-events="none"/>`; }
  if (tool === 'gomme' && draft && draft.era) {
    const { w, m, n } = draft.era, B = body(w), d = G.dirOf(B.a, B.b), q = v => `${n1(B.a.x + d.x * v)},${n1(B.a.y + d.y * v)}`;
    s += `<polyline points="${q(m)} ${q(n)}" stroke="${RED}" stroke-opacity=".8" stroke-width="${w.t + 4 / k}" fill="none" pointer-events="none"/>`;
  }
  if (place && cur) s += itemSVG(place, true);
  if ((tool === 'porte' || tool === 'fenetre') && draft && draft.ghost) s += openingSVG(draft.ghost, true) + openSel(draft.ghost);
  if (cur && ['mur', 'piece', 'decoupe', 'cote'].includes(tool)) {
    if (cur.gx != null) s += `<line x1="${cur.gx}" y1="${view.y}" x2="${cur.gx}" y2="${view.y + 9999}" stroke="${RED}" stroke-width="${1 / k}" stroke-dasharray="${5 / k}"/>`;
    if (cur.gy != null) s += `<line x1="${view.x}" y1="${cur.gy}" x2="${view.x + 99999}" y2="${cur.gy}" stroke="${RED}" stroke-width="${1 / k}" stroke-dasharray="${5 / k}"/>`;
    if (draft && draft.a) {
      const a = draft.a, b = cur;
      if (tool === 'mur') s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${SEL}" stroke-opacity=".6" stroke-width="${wallT}" stroke-linecap="square"/>`;
      if (tool === 'piece') s += `<rect x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}" fill="${SEL}" fill-opacity=".08" stroke="${SEL}" stroke-opacity=".6" stroke-width="${wallT}" stroke-linejoin="miter"/>`;
      if (tool === 'decoupe') s += `<rect x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}" fill="${RED}" fill-opacity=".25" stroke="${RED}" stroke-width="${lw}" stroke-dasharray="${6 / k}"/>`;
      if (tool === 'cote') s += dimLine(a, b, 0);
    }
    s += `<circle cx="${cur.x}" cy="${cur.y}" r="${(cur.snap ? 7 : 3.5) / k}" fill="${cur.snap ? 'none' : SEL}" stroke="${cur.snap ? RED : SEL}" stroke-width="${lw}" pointer-events="none"/>`;
  }
  return `<g id="ov">${s}${Multi.overlay()}${Toits.svg()}</g>`;
}
// distances de l'ouverture aux coins intérieurs du mur
function wallEnds(w) {
  const l = G.len(w), d = G.dirOf(w.a, w.b), trim = (P0, v) => Math.max(0, ...doc.walls.filter(o => o !== w && Math.abs(G.cross(d, G.dirOf(o.a, o.b))) > .3 && G.project(P0, o.a, o.b).d < 1).map(o => G.half(o, Math.sign(G.cross(G.dirOf(o.a, o.b), v)))));
  return { s: trim(w.a, d), e: l - trim(w.b, { x: -d.x, y: -d.y }), l, d };
}
function openSel(o) {
  const { w, d, x, y, t, xf } = openingXf(o), e = wallEnds(w), n = { x: -d.y, y: d.x }, off = -(t / 2 + 16);
  const W = body(w), at = s => ({ x: W.a.x + d.x * s + n.x * off, y: W.a.y + d.y * s + n.y * off }); let s = `<rect transform="${xf}" x="${-o.w / 2}" y="${-t / 2}" width="${o.w}" height="${t}" fill="${SEL}" fill-opacity=".2" stroke="${SEL}" stroke-width="${2 / view.k}" pointer-events="none"/>`;
  for (const [m, q] of [[e.s, o.pos - o.w / 2], [o.pos + o.w / 2, e.e]]) if (q - m > 8) s += `<g pointer-events="none">${dimLine(at(m), at(q), 0)}</g>`;
  return s;
}

/* ---------- Accrochage ---------- */
function snap(p, from, corners) {
  const tol = 12 / view.k, free = shift, R5 = v => Math.round(v / 5) * 5;
  const nodes = []; for (const w of doc.walls) nodes.push(w.a, w.b);
  if (corners) for (const q of geo().polys.values()) nodes.unshift(...q);
  let best = null, bd = tool === 'decoupe' && !from ? Math.max(tol, 25) : tol;
  for (const n of nodes) { if (from && G.dist(n, from) < 1) continue; const d = G.dist(n, p); if (d < bd) { bd = d; best = n; } }
  if (best) return { x: best.x, y: best.y, snap: true };
  bd = tol;
  if (free) return { x: G.r1(p.x), y: G.r1(p.y) };
  if (from && tool !== 'piece' && tool !== 'decoupe') {
    const a = Math.atan2(p.y - from.y, p.x - from.x), q = Math.round(a / (Math.PI / 4)) * Math.PI / 4;
    if (Math.abs(a - q) < .13) {
      const d = { x: Math.round(Math.cos(q) * 1e6) / 1e6, y: Math.round(Math.sin(q) * 1e6) / 1e6 };
      for (const w of doc.walls) { const X = G.lineX(from, d, w.a, G.dirOf(w.a, w.b)); if (X && G.dist(X, p) < tol && G.project(X, w.a, w.b).d < 1 && G.dist(X, from) > 5) return { x: G.r1(X.x), y: G.r1(X.y), snap: true }; }
      let L = (p.x - from.x) * d.x + (p.y - from.y) * d.y, g = {};
      if (Math.abs(d.y) < .01) { const n = nodes.find(m => Math.abs(m.x - p.x) < tol * .7 && G.dist(m, from) > 1); if (n) return { x: n.x, y: from.y, gx: n.x }; }
      if (Math.abs(d.x) < .01) { const n = nodes.find(m => Math.abs(m.y - p.y) < tol * .7 && G.dist(m, from) > 1); if (n) return { x: from.x, y: n.y, gy: n.y }; }
      L = R5(L); return { x: G.r1(from.x + d.x * L), y: G.r1(from.y + d.y * L), ...g };
    }
  }
  if (corners) for (const q of geo().polys.values()) for (let i = 0; i < 4; i++) { const r = G.project(p, q[i], q[(i + 1) % 4]); if (r.d < bd) { bd = r.d; best = r.q; } }
  if (best) return { x: G.r1(best.x), y: G.r1(best.y), snap: true };
  for (const w of doc.walls) { const r = G.project(p, w.a, w.b); if (r.d < Math.max(tol, 0) && r.d < bd) { bd = r.d; const c = Math.min(G.len(w), R5(r.c)), d = G.dirOf(w.a, w.b); best = { x: w.a.x + d.x * c, y: w.a.y + d.y * c }; } }
  if (best) return { x: G.r1(best.x), y: G.r1(best.y), snap: true };
  const o = { x: R5(p.x), y: R5(p.y) };
  if (tool === 'piece' && from) { // dimensions intérieures arrondies à 5 cm
    const h = [nearHalf(from, 'v', p) + wallT / 2, nearHalf(from, 'h', p) + wallT / 2];
    const f = (v, f0, hh) => { const s = Math.sign(v - f0) || 1; return f0 + s * (R5(Math.max(0, Math.abs(v - f0) - hh)) + hh); };
    o.x = f(p.x, from.x, h[0]); o.y = f(p.y, from.y, h[1]);
  }
  if (tool === 'decoupe' && from) { o.x = G.r1(from.x + R5(p.x - from.x)); o.y = G.r1(from.y + R5(p.y - from.y)); }
  const nx = nodes.find(m => Math.abs(m.x - p.x) < tol * .7), ny = nodes.find(m => Math.abs(m.y - p.y) < tol * .7);
  if (nx) { o.x = nx.x; o.gx = nx.x; } if (ny) { o.y = ny.y; o.gy = ny.y; }
  return o;
}
// demi-épaisseur du mur existant que longe la pièce tracée de p vers q
function nearHalf(p0, dir, q) {
  const p = dir === 'v' ? { x: p0.x, y: p0.y + 4 * (Math.sign(q.y - p0.y) || 1) } : { x: p0.x + 4 * (Math.sign(q.x - p0.x) || 1), y: p0.y };
  const w = doc.walls.find(w => G.project(p, w.a, w.b).d < 1 && (dir === 'v' ? Math.abs(w.a.x - w.b.x) < 1 : Math.abs(w.a.y - w.b.y) < 1));
  return w ? G.half(w, Math.sign(G.cross(G.dirOf(w.a, w.b), { x: q.x - p0.x, y: q.y - p0.y })) || 1) : wallT / 2;
}

/* ---------- Modifications ---------- */
function addWall(a, b) { for (const [p, q] of G.uncovered(doc.walls, a, b)) doc.walls.push({ id: nid(), a: p, b: q, t: wallT }); }
function addRoom(a, b) {
  if (Math.abs(a.x - b.x) < 20 || Math.abs(a.y - b.y) < 20) return false;
  const c = [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
  c.forEach((p, i) => addWall(p, c[(i + 1) % 4])); return true;
}
// Rattache les ouvertures aux morceaux restants d'un mur découpé
/* Hauteur d'un mur : celle du niveau, sauf s'il a la sienne (muret, garde-corps, cloison basse) */
const roomH = () => doc.H || 250, wallH = w => Math.min(roomH(), w.h || 1e9), isLow = w => wallH(w) <= 130; // plus bas que le plan de coupe : dessiné en clair
// le long de la face a→b (pièce ou dehors), portions portées par un mur moins haut que le niveau : [s0, s1, hauteur]
function lowSpans(a, b) {
  const l = G.dist(a, b), d = G.dirOf(a, b), n = { x: -d.y, y: d.x }, R = []; if (l < 1) return R;
  for (const w of doc.walls) { if (wallH(w) >= roomH() || G.len(w) < 1) continue; const e = G.dirOf(w.a, w.b); if (Math.abs(G.cross(d, e)) > .02) continue;
    const back = G.dot(d, e) < 0 ? -1 : 1, f = p => ({ s: G.dot({ x: p.x - a.x, y: p.y - a.y }, d), k: G.dot({ x: p.x - a.x, y: p.y - a.y }, n) }), A = f(w.a), B = f(w.b); if (Math.abs((A.k + B.k) / 2 + G.half(w, back)) > 2) continue;
    const s0 = Math.max(0, Math.min(A.s, B.s)), s1 = Math.min(l, Math.max(A.s, B.s)); if (s1 - s0 > .5) R.push([s0, s1, wallH(w)]); }
  return R;
}
/* Parties de la maison : chaque pièce est sous le toit principal (0) ou sous un autre (names[].toit = 1, 2…).
   Rend le contour de chaque partie du niveau, murs compris, avec la hauteur où commence son toit. */
const roofOf = r => { const n = nameOf(r), k = n && n.toit; return k && doc.roofs && k <= doc.roofs.length ? k : 0; };
function roofParts() {
  const g = geo(), H = roomH(), by = new Map(); for (const r of g.rooms) { const k = roofOf(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  let L = [];
  if (by.size < 2) L = g.outlines.map(P => ({ P, k: by.size ? [...by.keys()][0] : 0 }));
  else for (const [k, R] of by) {
    const W = new Map(); for (const r of R) for (const { w, runs } of Multi.roomWalls(r)) W.set(w, [...(W.get(w) || []), ...runs]);
    const walls = []; for (const [w, runs] of W) { const M = []; for (const [a, b] of runs.sort((x, y) => x[0] - y[0])) { const z = M[M.length - 1]; if (z && a <= z[1] + .6) z[1] = Math.max(z[1], b); else M.push([a, b]); } const d = G.dirOf(w.a, w.b), at = s => ({ x: w.a.x + d.x * s, y: w.a.y + d.y * s }); M.forEach(([a, b], i) => walls.push({ ...w, id: w.id + '/' + i, a: at(a), b: at(b) })); }
    for (const P of G.findRooms(walls).outlines) L.push({ P, k });
  }
  for (const c of L) { // le toit part du plus haut mur de la partie, sans compter le mur commun avec une autre
    let top = 0; c.next = L.filter(o => o !== c && o.k !== c.k); c.P.forEach((a, i) => { const b = c.P[(i + 1) % c.P.length], l = G.dist(a, b), d = G.dirOf(a, b); if (l < 90) return; const S = lowSpans(a, b);
      for (let s = 40; s <= l - 40; s += 10) { const p = { x: a.x + d.x * s - d.y * 8, y: a.y + d.y * s + d.x * 8 }; if (c.next.some(o => G.inside(p, o.P))) continue; const q = S.find(x => s > x[0] && s < x[1]); top = Math.max(top, q ? q[2] : H); } });
    c.top = top || H;
  }
  return L.filter(c => c.top > 130); // un enclos entièrement bas (terrasse, balcon) n'a ni plafond ni toit
}
// coupe un mur à chaque croisement, pour régler chaque pan à part
function splitWall(w) {
  const l = G.len(w), J = junctions(w).map(j => j.s).filter((s, i, L) => !i || s - L[i - 1] > 1); if (J.length < 3) return;
  const at = s => ({ x: G.r1(w.a.x + (w.b.x - w.a.x) * s / l), y: G.r1(w.a.y + (w.b.y - w.a.y) * s / l) }), P = J.slice(1).map((n, i) => ({ q: { ...w, id: nid(), a: at(J[i]), b: at(n) }, from: J[i], to: n }));
  doc.walls = doc.walls.flatMap(x => (x === w ? P.map(k => k.q) : [x])); reassign(new Map([[w.id, P]])); sel = null; commit(); toast('Mur séparé en ' + P.length + ' pans : touche celui à régler');
}
const heightUI = L => { const v = new Set(L.map(w => (w.h && w.h < roomH() ? w.h : 0))), one = v.size === 1 ? [...v][0] : ''; return '<p class="l">Hauteur</p>' + seg('wh', [[0, 'Plafond'], [90, '90 cm'], [110, '110 cm'], [200, '2 m']], one) + fld('Autre hauteur', 'wh', one === '' ? '' : cmv(one || roomH())); };
function setHeights(L, v) { for (const w of L) if (v > 0 && v < roomH()) w.h = Math.max(10, G.r1(v)); else delete w.h; commit(); }
const pickedWalls = () => (Multi.isOn() ? sel.list.filter(x => x.k === 'walls').map(x => doc.walls.find(w => w.id === x.id)).filter(Boolean) : sel && sel.k === 'walls' ? [selObj()] : []);
function reassign(moved) {
  let lost = 0;
  doc.openings = doc.openings.filter(o => {
    const L = moved.get(o.wall); if (!L) return true;
    const h = L.find(k => o.pos - o.w / 2 >= k.from - 1 && o.pos + o.w / 2 <= k.to + 1); if (!h) { lost++; return false; }
    o.wall = h.q.id; o.pos = G.r1(o.pos - h.from); return true;
  });
  if (lost) toast(lost > 1 ? lost + ' ouvertures retirées avec les murs' : 'Une ouverture retirée avec le mur');
}
/* Gomme : un pan entre deux croisements, ou une portion choisie en glissant */
function junctions(w) {
  const l = G.len(w), d = G.dirOf(w.a, w.b), J = [{ s: 0, h: 0 }, { s: l, h: 0 }];
  for (const o of doc.walls) {
    if (o === w || Math.abs(G.cross(d, G.dirOf(o.a, o.b))) < .05) continue;
    const X = G.lineX(w.a, d, o.a, G.dirOf(o.a, o.b)); if (!X) continue;
    const p = G.project(X, w.a, w.b); if (p.d < 1 && G.project(X, o.a, o.b).d < 1) J.push({ s: p.c, h: o.t / 2 });
  }
  return J.sort((m, n) => m.s - n.s);
}
function panAt(w, s) {
  const J = junctions(w); let m = 0, n = G.len(w);
  for (const j of J) { if (j.s <= s) m = Math.max(m, j.s); else n = Math.min(n, j.s); }
  return { w, m, n };
}
function eraseStop(w, s) {
  const l = G.len(w), tol = 9 / view.k, e = wallEnds(w);
  if (shift) return Math.max(0, Math.min(l, s));
  const st = junctions(w).flatMap(j => [j.s - j.h, j.s + j.h, j.s]).concat(doc.openings.filter(o => o.wall === w.id).flatMap(o => [o.pos - o.w / 2, o.pos + o.w / 2])).filter(v => v >= 0 && v <= l).sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0];
  if (Math.abs(st - s) < tol) return st;
  return Math.max(0, Math.min(l, e.s + Math.round((s - e.s) / 5) * 5));
}
function erase({ w, m, n }) {
  if (n - m < 1) return;
  const l = G.len(w), at = s => ({ x: G.r1(w.a.x + (w.b.x - w.a.x) * s / l), y: G.r1(w.a.y + (w.b.y - w.a.y) * s / l) });
  const keep = [[0, m], [n, l]].filter(([p, q]) => q - p >= 1).map(([p, q]) => ({ q: { ...w, id: nid(), a: at(p), b: at(q) }, from: p, to: q }));
  doc.walls = doc.walls.flatMap(x => (x === w ? keep.map(k => k.q) : [x])); reassign(new Map([[w.id, keep]])); commit();
}
/* Alignement d'un mur sur une face du mur d'épaisseur différente placé dans son prolongement */
function alignRef(w) {
  const same = [w]; let ref = null;
  const touch = (m, o) => Math.abs(G.cross(G.dirOf(m.a, m.b), G.dirOf(o.a, o.b))) < .01 && [o.a, o.b].some(p => G.dist(p, m.a) < 1 || G.dist(p, m.b) < 1);
  for (let i = 0; i < same.length; i++) for (const o of doc.walls) if (!same.includes(o) && touch(same[i], o)) { if (Math.abs(o.t - w.t) < .1) same.push(o); else if (!ref || o.t > ref.t) ref = o; }
  return { ref, same };
}
const sameDir = (m, o) => (G.dot(G.dirOf(m.a, m.b), G.dirOf(o.a, o.b)) > 0 ? 1 : -1);
function setAlign(w, side) { for (const o of alignRef(w).same) { o.al = side * sameDir(w, o); if (!side) o.off = 0; } }
function realign() {
  for (const w of doc.walls) if (w.al) { const { ref } = alignRef(w); if (ref) w.off = G.r1(w.al * (G.half(ref, w.al * sameDir(w, ref)) - w.t / 2)); }
}
// Retire un rectangle du plan : efface les murs extérieurs qu'il recouvre et referme les pièces entamées
function cutRect(a, b) {
  const near = (v, ax, o) => { // se cale sur un mur parallèle tout proche
    let best = v, d = 12;
    for (const w of doc.walls) if (Math.abs(w.a[ax] - w.b[ax]) < 1 && Math.abs(w.a[ax] - v) < d && Math.max(w.a[o], w.b[o]) > Math.min(a[o], b[o]) && Math.min(w.a[o], w.b[o]) < Math.max(a[o], b[o])) { d = Math.abs(w.a[ax] - v); best = w.a[ax]; }
    return best;
  };
  const X = [near(a.x, 'x', 'y'), near(b.x, 'x', 'y')].sort((m, n) => m - n), Y = [near(a.y, 'y', 'x'), near(b.y, 'y', 'x')].sort((m, n) => m - n);
  if (X[1] - X[0] < 5 || Y[1] - Y[0] < 5) return 'Découpe trop petite';
  const old = geo().rooms, inRoom = p => old.some(q => G.inside(p, q.axis));
  const at = (w, t) => ({ x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t });
  const gone = m => {
    if (m.x < X[0] - 1 || m.x > X[1] + 1 || m.y < Y[0] - 1 || m.y > Y[1] + 1) return false;
    const ox = Math.abs(m.x - X[0]) <= 1 ? -1 : Math.abs(m.x - X[1]) <= 1 ? 1 : 0, oy = Math.abs(m.y - Y[0]) <= 1 ? -1 : Math.abs(m.y - Y[1]) <= 1 ? 1 : 0;
    return !(ox || oy) || !inRoom({ x: m.x + ox * 3, y: m.y + oy * 3 }); // mur mitoyen d'une autre pièce : conservé
  };
  const walls = [], moved = new Map(); let th = 0;
  for (const w of doc.walls) {
    const c = [0, 1];
    for (const [ax, L] of [['x', X], ['y', Y]]) for (const v of L) { const d = w.b[ax] - w.a[ax]; if (Math.abs(d) > 1) { const t = (v - w.a[ax]) / d; if (t > 0 && t < 1) c.push(t); } }
    c.sort((m, n) => m - n); const keep = []; let cut = false;
    for (let i = 0; i < c.length - 1; i++) {
      if ((c[i + 1] - c[i]) * G.len(w) < .5) continue;
      if (gone(at(w, (c[i] + c[i + 1]) / 2))) cut = true;
      else if (keep.length && Math.abs(keep[keep.length - 1][1] - c[i]) < 1e-6) keep[keep.length - 1][1] = c[i + 1]; else keep.push([c[i], c[i + 1]]);
    }
    if (!cut) { walls.push(w); continue; }
    th = Math.max(th, w.t);
    const pt = t => { const q = at(w, t); return { x: G.r1(q.x), y: G.r1(q.y) }; };
    moved.set(w.id, keep.map(([m, n]) => { const q = { ...w, id: nid(), a: pt(m), b: pt(n) }; walls.push(q); return { q, from: m * G.len(w), to: n * G.len(w) }; }));
  }
  if (!moved.size) return 'Le rectangle doit recouvrir un angle ou un bord de la pièce';
  const add = [], C = [[X[0], Y[0]], [X[1], Y[0]], [X[1], Y[1]], [X[0], Y[1]]].map(([x, y]) => ({ x, y }));
  C.forEach((p, i) => {
    const q = C[(i + 1) % 4], l = G.dist(p, q), d = G.dirOf(p, q), c = [0, l];
    for (const w of doc.walls) { const Z = G.lineX(p, d, w.a, G.dirOf(w.a, w.b)); if (Z && G.project(Z, w.a, w.b).d < 1) { const t = G.project(Z, p, q); if (t.d < 1) c.push(t.c); } for (const e of [w.a, w.b]) { const t = G.project(e, p, q); if (t.d < 1) c.push(t.c); } }
    c.sort((m, n) => m - n); let run = null;
    for (let j = 0; j < c.length - 1; j++) {
      if (c[j + 1] - c[j] < 1) continue; const m = (c[j] + c[j + 1]) / 2, M = { x: p.x + d.x * m, y: p.y + d.y * m };
      const ok = inRoom(M) && !doc.walls.some(w => G.project(M, w.a, w.b).d < 1);
      if (ok && run && run[1] >= c[j] - 1) run[1] = c[j + 1]; else if (ok) add.push(run = [c[j], c[j + 1], p, d]); else run = null;
    }
  });
  reassign(moved);
  doc.walls = walls; const t0 = wallT; wallT = th;
  for (const [m, n, p, d] of add) addWall(...[m, n].map(v => ({ x: G.r1(p.x + d.x * v), y: G.r1(p.y + d.y * v) })));
  wallT = t0; cache = null;
  for (const n of doc.names) { // le nom suit la pièce même si son ancien emplacement a été retiré
    if (geo().rooms.some(q => G.inside(n, q.poly))) continue;
    const was = old.find(q => G.inside(n, q.poly)), now = was && geo().rooms.filter(q => G.inside(q.label, was.axis) && !nameOf(q)).sort((x, y) => y.area - x.area)[0];
    if (now) { n.x = now.label.x; n.y = now.label.y; }
  }
  return '';
}
function clampOpen(o) { const w = wallOf(o); if (!w) return; const l = G.len(w); o.w = Math.min(o.w, Math.max(10, l)); o.pos = G.r1(Math.max(o.w / 2, Math.min(l - o.w / 2, o.pos))); }
// ends = [[mur,'a'|'b'],...] ; les ouvertures gardent leur place réelle
function moveEnds(ends, dx, dy, base) {
  for (const { w, e, x, y } of base || ends.map(([w, e]) => ({ w, e, x: w[e].x, y: w[e].y }))) w[e] = { x: G.r1(x + dx), y: G.r1(y + dy) };
}
function keepOpenings(fn) {
  const c = doc.openings.map(o => { const w = wallOf(o); if (!w) return null; const q = openingXf(o); return { o, w, x: q.x, y: q.y, a: { ...w.a }, b: { ...w.b } }; }).filter(Boolean);
  fn();
  for (const q of c) {
    const da = { x: q.w.a.x - q.a.x, y: q.w.a.y - q.a.y }, db = { x: q.w.b.x - q.b.x, y: q.w.b.y - q.b.y };
    if (!(da.x || da.y || db.x || db.y)) continue;
    const whole = Math.hypot(da.x - db.x, da.y - db.y) < .2;
    q.o.pos = G.project({ x: q.x + (whole ? da.x : 0), y: q.y + (whole ? da.y : 0) }, q.w.a, q.w.b).s; clampOpen(q.o);
  }
}
function nodeEnds(p) { const r = []; for (const w of doc.walls) for (const e of ['a', 'b']) if (G.dist(w[e], p) < 1) r.push([w, e]); return r; }
// mur + murs dans son prolongement + tout ce qui y est raccordé
function wallGroup(w) {
  const set = new Set([w]); let grow = true;
  while (grow) {
    grow = false;
    for (const o of doc.walls) if (!set.has(o)) for (const m of set) {
      if (Math.abs(G.cross(G.dirOf(m.a, m.b), G.dirOf(o.a, o.b))) < .01 && [o.a, o.b].some(p => G.dist(p, m.a) < 1 || G.dist(p, m.b) < 1)) { set.add(o); grow = true; break; }
    }
  }
  const ends = [];
  for (const o of doc.walls) for (const e of ['a', 'b']) if ([...set].some(m => G.project(o[e], m.a, m.b).d < 1)) ends.push([o, e]);
  return ends;
}
function shiftWall(w, d, delta) { keepOpenings(() => moveEnds(wallGroup(w), d.x * delta, d.y * delta)); }
function setWallLength(w, L) {
  const d = G.dirOf(w.a, w.b), delta = L - G.len(w);
  const perp = doc.walls.find(o => o !== w && Math.abs(G.dot(d, G.dirOf(o.a, o.b))) < .01 && G.project(w.b, o.a, o.b).d < 1);
  if (perp) shiftWall(perp, d, delta); else keepOpenings(() => moveEnds(nodeEnds(w.b), d.x * delta, d.y * delta));
}
function roomIsRect(r) { return r.poly.length === 4 && !r.holes.length && r.poly.every((p, i) => Math.abs(G.dot(G.dirOf(p, r.poly[(i + 1) % 4]), G.dirOf(r.poly[(i + 1) % 4], r.poly[(i + 2) % 4]))) < .01); }
function rectSides(r) { // indice du côté horizontal haut→droite et du côté vertical
  const q = r.poly.map((p, i) => ({ p, q: r.poly[(i + 1) % 4], i })), hor = e => Math.abs(G.dirOf(e.p, e.q).x) > .7;
  return { W: q.find(e => hor(e) && e.q.x > e.p.x) || q[0], H: q.find(e => !hor(e) && e.q.y > e.p.y) || q[1] };
}
function setRoomSide(r, which, L) {
  const e = rectSides(r)[which], d = G.dirOf(e.p, e.q), P2 = r.poly[(e.i + 2) % 4], mid = { x: (e.q.x + P2.x) / 2, y: (e.q.y + P2.y) / 2 };
  const w = doc.walls.filter(o => Math.abs(G.dot(d, G.dirOf(o.a, o.b))) < .05).map(o => ({ o, d: G.project(mid, o.a, o.b).d })).sort((a, b) => a.d - b.d)[0];
  if (w) { shiftWall(w.o, d, L - G.dist(e.p, e.q)); sel.p = { x: sel.p.x, y: sel.p.y }; }
}
function del() {
  if (Multi.isOn()) { Multi.del(); return; }
  const o = selObj(); if (!o) return;
  doc[sel.k] = doc[sel.k].filter(x => x !== o);
  if (sel.k === 'walls') doc.openings = doc.openings.filter(x => x.wall !== o.id);
  sel = null; commit();
}
function duplicate() {
  const o = selObj(); if (Multi.isOn() || selRoom()) { Multi.duplicate(); return; } if (!o || !['items', 'texts'].includes(sel.k)) return;
  const c = { ...o, id: nid(), x: o.x + 30, y: o.y + 30 }; doc[sel.k].push(c); sel = { k: sel.k, id: c.id }; commit();
}
function rotate90() { if (place) { place.rot = (place.rot + 90) % 360; place.man = true; render(); return; } if (Multi.isOn()) { Multi.rotate(); return; } const o = selObj(); if (o && sel.k === 'items') { o.rot = (o.rot + 90) % 360; commit(); } }
function nearestWall(p, max) { let b = null, bd = max; for (const w of doc.walls) { const W = body(w), r = G.project(p, W.a, W.b); if (r.d - w.t / 2 < bd) { bd = r.d - w.t / 2; b = { w, r }; } } return b; }
function ghostOpening(p) {
  const n = nearestWall(p, 40 / view.k), kind = tool === 'porte' ? doorKind : winKind;
  if (!n) { draft = null; return; }
  const o = { id: 'ghost', kind, wall: n.w.id, pos: 0, w: OPEN[kind].w, fh: false, fs: false };
  slide(o, n.r.s); const d = G.dirOf(n.w.a, n.w.b); o.fs = kind !== 'fenetre' && G.cross(d, { x: p.x - body(n.w).a.x, y: p.y - body(n.w).a.y }) < 0;
  draft = { ghost: o };
}
function slide(o, s) { // positions calées tous les 5 cm depuis le coin intérieur, ou au milieu
  const e = wallEnds(wallOf(o)), mid = (e.s + e.e) / 2; if (o.w > e.e - e.s) o.w = Math.max(10, Math.floor(e.e - e.s));
  let p = shift ? s : e.s + Math.round((s - o.w / 2 - e.s) / 5) * 5 + o.w / 2;
  if (!shift && Math.abs(s - mid) < 8 / view.k) p = mid;
  o.pos = G.r1(Math.max(e.s + o.w / 2, Math.min(e.e - o.w / 2, p)));
}
function snapItem(i, p) { // dos contre le mur le plus proche
  i.x = shift ? p.x : Math.round(p.x / 5) * 5; i.y = shift ? p.y : Math.round(p.y / 5) * 5;
  if (shift || FU.all[i.type].free) return;
  let b = null, bd = 22;
  for (const w of doc.walls) {
    const W = body(w), r = G.project(p, W.a, W.b); if (r.s < 0 || r.s > G.len(w)) continue;
    const d = G.dirOf(w.a, w.b), side = G.cross(d, { x: p.x - W.a.x, y: p.y - W.a.y }) >= 0 ? 1 : -1, n = { x: -d.y * side, y: d.x * side };
    const back = (Math.atan2(n.y, n.x) * 180 / Math.PI - 90 + 360) % 360;
    const rot = i.man || !place ? i.rot : back, rel = Math.abs(Math.sin((rot - back) * Math.PI / 180)), dep = rel > .9 ? i.w : i.h;
    if (rel > .1 && rel < .9) continue;
    const gap = r.d - w.t / 2 - dep / 2;
    if (gap > -dep * .7 && Math.abs(gap) < Math.max(bd, 0) + (gap < 0 ? dep * .5 : 0)) { if (b && Math.abs(gap) > Math.abs(b.gap)) continue; b = { gap, rot, n, d, w, r, dep }; }
  }
  if (!b) return;
  const e = wallEnds(b.w), wid = b.dep === i.h ? i.w : i.h; let s = e.s + Math.round((b.r.s - e.s) / 5) * 5;
  if (s - wid / 2 - e.s < 15) s = e.s + wid / 2; else if (e.e - s - wid / 2 < 15) s = e.e - wid / 2;
  const o = b.w.t / 2 + b.dep / 2;
  i.rot = Math.round(b.rot * 10) / 10; i.x = G.r1(body(b.w).a.x + b.d.x * s + b.n.x * o); i.y = G.r1(body(b.w).a.y + b.d.y * s + b.n.y * o);
}

/* ---------- Outils et souris ---------- */
const HINTS = {
  select: 'Cliquer pour sélectionner, glisser pour déplacer. Molette : zoom. Glisser dans le vide : se déplacer.',
  multi: 'Cliquer les éléments un par un, ou tracer un cadre autour. Glisser la sélection pour la déplacer.',
  toit: 'Cliquer un toit, puis tirer ses bords pour le prolonger. Échap : désélectionner.',
  bouger: 'Glisser la pièce à sa nouvelle place. Échap : annuler.',
  mur: 'Cliquer le départ puis chaque angle, ou taper la longueur puis Entrée. Échap pour finir.',
  piece: 'Cliquer deux coins opposés, ou taper les dimensions intérieures (ex. 4x3,5) puis Entrée.',
  porte: 'Cliquer sur un mur. Le côté de la souris donne le sens d’ouverture.', fenetre: 'Cliquer sur un mur.',
  decoupe: 'Cliquer l’angle à retirer, puis un point dans la pièce, ou taper les dimensions (ex. 1,5x1) puis Entrée.',
  gomme: 'Cliquer un pan de mur pour le retirer, ou glisser le long du mur pour n’en retirer qu’une partie. Échap pour finir.',
  cote: 'Cliquer les deux points à mesurer.', texte: 'Cliquer à l’endroit du texte.', meuble: 'Cliquer pour poser. R : tourner. Échap : annuler.'
};
function cancelDraw() { draft = null; typed = ''; place = null; }
function chrome() {
  const f = $('#fin'), drawing = draft && draft.a && ['mur', 'piece', 'decoupe', 'cote'].includes(tool);
  f.hidden = !(touchUI && (drawing || place || tool === 'bouger')); f.textContent = tool === 'mur' && drawing ? 'Terminer le mur' : 'Annuler';
  const many = Multi.isOn() || tool === 'multi', s = phone() && (tool === 'toit' ? sheetOpen : many ? sheetOpen : tool !== 'bouger' && (sel || sheetOpen)); document.body.classList.toggle('sheet', !!s); $('#sheetb').hidden = !phone() || !!place || tool !== 'select' && tool !== 'multi' && tool !== 'toit'; $('#sheetb').textContent = tool === 'toit' ? 'Réglages du toit' : Multi.isOn() ? Multi.sum(Multi.count(), 'élément', 'éléments') + ' : actions' : tool === 'multi' ? 'Options' : 'Meubles';
}
let sheetOpen = false;
function setTool(t) {
  const was = tool; cancelDraw(); if (t !== tool || t === 'toit') Toits.reset(); tool = t; if (t === 'multi') { sheetOpen = false; if (sel && sel.k === 'room') sel = null; if (sel && !Multi.isOn()) sel = { k: 'multi', list: Multi.list() }; } else if (t !== 'select') sel = null; else if (was === 'multi' && Multi.isOn()) Multi.pick(Multi.list());
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
  $('#hint').textContent = touchUI ? HINTS[t].replace(/Cliquer/g, 'Toucher').replace(/cliquer/g, 'toucher').replace('Molette : zoom.', 'Deux doigts : zoom.').replace(' Échap pour finir.', '').replace('Échap : annuler.', '').replace(' R : tourner.', '') : HINTS[t]; svg.style.cursor = t === 'select' || t === 'multi' || t === 'toit' ? 'default' : t === 'bouger' ? 'move' : 'crosshair'; render(); panel();
}
function hud() {
  const h = $('#hud'); let t = '';
  if (draft && draft.a && cur) {
    if (typed) t = `<b>${esc(typed)}</b><span>m · Entrée</span>`;
    else if (tool === 'piece') { const hx = nearHalf(draft.a, 'v', cur) + wallT / 2, hy = nearHalf(draft.a, 'h', cur) + wallT / 2; t = `<b>${met(Math.max(0, Math.abs(cur.x - draft.a.x) - hx))} × ${met(Math.max(0, Math.abs(cur.y - draft.a.y) - hy))}</b><span>m intérieur</span>`; }
    else if (tool === 'decoupe') t = `<b>${met(Math.abs(cur.x - draft.a.x))} × ${met(Math.abs(cur.y - draft.a.y))}</b><span>m à retirer</span>`;
    else t = `<b>${met(G.dist(cur, draft.a))}</b><span>m</span>`;
  }
  if (tool === 'gomme' && draft && draft.era && cur) t = `<b>${met(draft.era.n - draft.era.m)}</b><span>m à retirer</span>`;
  h.hidden = !t; if (!t) return; h.innerHTML = t;
  h.style.left = (cur.x - view.x) * view.k + (touchUI ? -40 : 18) + 'px'; h.style.top = (cur.y - view.y) * view.k + (touchUI ? -86 : 18) + 'px';
}
function finishSegment(b) {
  const a = draft.a; if (G.dist(a, b) < 3) return;
  if (tool === 'mur') {
    const closes = doc.walls.some(w => G.project(b, w.a, w.b).d < 1);
    addWall({ x: a.x, y: a.y }, { x: b.x, y: b.y }); typed = ''; draft = closes ? null : { a: { x: b.x, y: b.y } };
  } else if (tool === 'piece') { if (!addRoom(a, b)) return; cancelDraw(); }
  else if (tool === 'decoupe') { const m = cutRect(a, b); cancelDraw(); if (m) { toast(m); render(); return; } setTool('select'); }
  else { doc.dims.push({ id: nid(), a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } }); cancelDraw(); }
  commit();
}
const parseLen = s => { s = s.replace(',', '.'); const v = parseFloat(s); if (!(v > 0)) return 0; return !s.includes('.') && v >= 30 ? v : v * 100; };
function enterTyped() {
  if (!draft || !draft.a || !typed) return;
  const a = draft.a;
  if (tool === 'piece' || tool === 'decoupe') {
    const q = typed.split('x'); if (q.length < 2 || !q[1]) { if (!typed.endsWith('x')) typed += 'x'; render(); return; }
    const [w, h] = q.map(parseLen); if (!w || !h) { typed = ''; render(); return; }
    const sx = Math.sign(cur.x - a.x) || 1, sy = Math.sign(cur.y - a.y) || 1;
    if (tool === 'decoupe') { finishSegment({ x: G.r1(a.x + sx * w), y: G.r1(a.y + sy * h) }); return; }
    finishSegment({ x: G.r1(a.x + sx * (w + nearHalf(a, 'v', cur) + wallT / 2)), y: G.r1(a.y + sy * (h + nearHalf(a, 'h', cur) + wallT / 2)) });
  } else {
    const L = parseLen(typed), d = G.dirOf(a, cur); if (!L || G.dist(a, cur) < 1) { typed = ''; render(); return; }
    finishSegment({ x: G.r1(a.x + d.x * L), y: G.r1(a.y + d.y * L) });
  }
}

svg.addEventListener('contextmenu', e => e.preventDefault());
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0013), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
/* ---------- Tactile ---------- */
let touchUI = false; const fingers = new Map(); let pinch = null, ignore = false;
const phone = () => innerWidth <= 700;
function markTouch(e) { const t = e.pointerType === 'touch' || e.pointerType === 'pen'; if (t !== touchUI) { touchUI = t; document.body.classList.toggle('touch', t); render(); chrome(); } }
function startPinch() {
  if (drag && drag.on) { Multi.drop(drag); doc.walls = doc.walls.filter(w => G.len(w) >= 1); commit(); } else if (drag && drag.mode === 'draw') draft = null;
  if (place) cancelDraw(); drag = null; const [a, b] = [...fingers.values()], r = svg.getBoundingClientRect(), m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k, w: { x: view.x + m.x / view.k, y: view.y + m.y / view.k } }; render();
}
function movePinch() {
  const [a, b] = [...fingers.values()], r = svg.getBoundingClientRect(), m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
  const k = Math.max(.08, Math.min(8, pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); view = { k, x: pinch.w.x - m.x / k, y: pinch.w.y - m.y / k }; render();
}
// au doigt : l'objet le plus proche, à quelques millimètres près
function pick(p) {
  const m = 16 / view.k, inIt = (i, mm) => { const a = -i.rot * Math.PI / 180, x = p.x - i.x, y = p.y - i.y; return Math.abs(x * Math.cos(a) - y * Math.sin(a)) < i.w / 2 + mm && Math.abs(x * Math.sin(a) + y * Math.cos(a)) < i.h / 2 + mm; };
  for (const o of doc.openings) if (wallOf(o)) { const q = openingXf(o); if (G.project(p, { x: q.x - q.d.x * o.w / 2, y: q.y - q.d.y * o.w / 2 }, { x: q.x + q.d.x * o.w / 2, y: q.y + q.d.y * o.w / 2 }).d < q.t / 2 + m) return { k: 'openings', id: o.id }; }
  for (const t of doc.texts) if (Math.abs(p.x - t.x) < Math.max(30, t.text.length * t.s * .3) + m && Math.abs(p.y - t.y) < t.s + m) return { k: 'texts', id: t.id };
  const w = nearestWall(p, m); if (w) return { k: 'walls', id: w.w.id };
  for (const i of [...doc.items].reverse()) if (!FU.all[i.type].low && inIt(i, m * .6)) return { k: 'items', id: i.id };
  for (const d of doc.dims) if (G.project(p, d.a, d.b).d < m) return { k: 'dims', id: d.id };
  for (const i of [...doc.items].reverse()) if (inIt(i, 0)) return { k: 'items', id: i.id };
  return null;
}
document.addEventListener('pointerdown', markTouch, true);
if (matchMedia('(pointer: coarse)').matches || (window.native && native.platform === 'android')) { touchUI = true; document.body.classList.add('touch'); }
svg.addEventListener('pointerdown', e => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size >= 2) { if (fingers.size === 2) startPinch(); return; }
  ignore = false;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  closeMenu();
  try { svg.setPointerCapture(e.pointerId); } catch (_) { /* pointeur déjà relâché */ }
  const p = toWorld(e); shift = e.shiftKey;
  if (e.button === 1 || space) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, v: { ...view } }; return; }
  if (e.button === 2) { if (draft || place) { cancelDraw(); if (tool === 'meuble') setTool('select'); render(); } else drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, v: { ...view } }; return; }
  if (e.button) return;
  if (place) { cur = p; snapItem(place, p); const o = { ...place, id: nid() }; delete o.man; doc.items.push(o); setTool('select'); sel = { k: 'items', id: o.id }; commit(); return; }
  if (tool === 'toit') { const h = e.target.closest('[data-k=handle]'), d = Toits.down(p, h && h.dataset.id); drag = d && d.mode === 'pan' ? { mode: 'pan', sx: e.clientX, sy: e.clientY, v: { ...view } } : d; render(); panel(); return; }
  if (['mur', 'piece', 'decoupe', 'cote'].includes(tool)) {
    cur = snap(p, draft && draft.a, tool === 'cote');
    if (!draft || !draft.a) { draft = { a: { x: cur.x, y: cur.y } }; drag = { mode: 'draw', sx: e.clientX, sy: e.clientY }; render(); } else finishSegment(cur);
    return;
  }
  if (tool === 'gomme' && touchUI) { const n = nearestWall(p, 16 / view.k); draft = n ? { era: panAt(n.w, n.r.c) } : null; }
  if (tool === 'gomme') { if (draft && draft.era) { const w = draft.era.w; drag = { mode: 'era', w, sx: e.clientX, sy: e.clientY, s0: eraseStop(w, G.project(p, w.a, w.b).s) }; } else toast('Cliquer directement sur un mur'); return; }
  if (tool === 'porte' || tool === 'fenetre') {
    if (touchUI) view.k /= 1.6; ghostOpening(p); if (touchUI) view.k *= 1.6; if (!draft) { toast(touchUI ? 'Toucher directement un mur' : 'Cliquer directement sur un mur'); return; }
    const o = { ...draft.ghost, id: nid() }; doc.openings.push(o); setTool('select'); sel = { k: 'openings', id: o.id }; commit(); return;
  }
  if (tool === 'texte') { const t = { id: nid(), x: Math.round(p.x), y: Math.round(p.y), s: 25, text: 'Texte' }; doc.texts.push(t); setTool('select'); sel = { k: 'texts', id: t.id }; commit(); setTimeout(() => { const i = $('#panel [data-f=text]'); if (i) { i.focus(); i.select(); } }); return; }
  const h = e.target.closest('[data-k]'); let k = h && h.dataset.k, id = h && h.dataset.id;
  if (touchUI && k !== 'handle') { const q = pick(p); if (q) ({ k, id } = q); }
  if (tool === 'bouger') { // déplacer une pièce entière
    const r = geo().rooms.find(r => G.inside(p, r.poly) && !r.holes.some(h => G.inside(p, h))); if (!r) { toast('Glisse depuis l’intérieur de la pièce'); drag = null; return; }
    sel = { k: 'room', p: { ...r.label } }; drag = { mode: 'room', r, p0: p }; render(); panel(); return;
  }
  const add = e.shiftKey || e.ctrlKey || e.metaKey, obj = k && k !== 'room' && k !== 'handle', base = Multi.list();
  if (k !== 'handle' && (tool === 'multi' || add || Multi.isOn())) {
    if (Multi.isOn() && (obj ? Multi.has(k, id) : !add && Multi.inBox(p))) { // glisser la sélection ; un simple clic l'ajuste
      drag = { mode: 'group', p0: p, click: () => { if (obj && (add || tool === 'multi')) Multi.toggle(k, id); else if (obj) { sel = { k, id }; render(); panel(); } else if (tool !== 'multi') { const r = k === 'room' && geo().rooms[+id]; sel = r ? { k: 'room', p: { ...r.label } } : null; render(); panel(); } } }; return;
    }
    if (tool === 'multi' || (add && !obj)) { drag = { mode: 'box', p0: p, base, click: () => { if (obj) Multi.toggle(k, id, base); } }; return; }
  }
  if (k === 'handle') { const o = selObj(); drag = { mode: 'handle', h: id, o, k: sel.k, o0: JSON.parse(JSON.stringify(o)), p0: p }; if (sel.k === 'walls') drag.base = nodeEnds(o[id]).map(([w, en]) => ({ w, e: en, x: w[en].x, y: w[en].y })); return; }
  if (k === 'room') { const rp = geo().rooms[+id]; const wasSel = selRoom() === rp; sel = { k: 'room', p: wasSel ? sel.p : { ...rp.label } }; drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, v: { ...view } }; render(); panel(); return; }
  if (k) {
    sel = { k, id }; const o = selObj(); drag = { mode: 'move', k, o, o0: JSON.parse(JSON.stringify(o)), p0: p };
    if (add && base.length) drag.click = () => Multi.toggle(k, id, base);
    if (k === 'walls') { drag.base = wallGroup(o).map(([w, en]) => ({ w, e: en, x: w[en].x, y: w[en].y })); const d = G.dirOf(o.a, o.b); drag.n = { x: -d.y, y: d.x }; }
  } else { sel = null; drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, v: { ...view } }; }
  render(); panel();
});
svg.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) { if (fingers.size >= 2) movePinch(); return; } if (ignore) return;
  if (touchUI && !drag && e.pointerType === 'touch') return;
  const p = toWorld(e); shift = e.shiftKey;
  if (e.pointerType === 'mouse') Multi.setMouse(p);
  $('#coord').textContent = met(p.x) + ' ; ' + met(p.y) + ' m';
  if (drag && drag.mode === 'pan') { view.x = drag.v.x - (e.clientX - drag.sx) / view.k; view.y = drag.v.y - (e.clientY - drag.sy) / view.k; render(); return; }
  if (drag && (drag.mode === 'group' || drag.mode === 'room' || drag.mode === 'box')) {
    if (!drag.on && !drag.p1 && G.dist(p, drag.p0) * view.k < (touchUI ? 8 : 4)) return;
    if (drag.mode === 'box') drag.p1 = p; else { drag.on = true; Multi.drag(drag, p); } render(); return;
  }
  if (drag && drag.mode === 'toit') { if (!drag.on && G.dist(p, drag.p0) * view.k < (touchUI ? 8 : 4)) return; drag.on = true; Toits.drag(drag, p); render(); return; }
  if (drag && (drag.mode === 'move' || drag.mode === 'handle')) { if (!drag.on && G.dist(p, drag.p0) * view.k < 4) return; drag.on = true; doDrag(p); cache = null; render(); return; }
  if (tool === 'gomme') {
    cur = p;
    if (drag && drag.mode === 'era') { if (drag.on || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) { drag.on = true; const s = eraseStop(drag.w, G.project(p, drag.w.a, drag.w.b).s); draft = { era: { w: drag.w, m: Math.min(s, drag.s0), n: Math.max(s, drag.s0) } }; } } else { const n = nearestWall(p, 10 / view.k); draft = n ? { era: panAt(n.w, n.r.c) } : null; }
    svg.style.cursor = draft ? 'pointer' : 'crosshair'; render(); return;
  }
  if (place) { cur = p; snapItem(place, p); render(); return; }
  if (['mur', 'piece', 'decoupe', 'cote'].includes(tool)) { cur = snap(p, draft && draft.a, tool === 'cote'); render(); return; }
  if (tool === 'porte' || tool === 'fenetre') { cur = p; ghostOpening(p); render(); }
});
function doDrag(p) {
  const { o, o0, p0, k } = drag, dx = p.x - p0.x, dy = p.y - p0.y, R5 = v => (shift ? G.r1(v) : Math.round(v / 5) * 5);
  if (drag.mode === 'move') {
    if (k === 'items') snapItem(o, { x: o0.x + dx, y: o0.y + dy });
    else if (k === 'texts') { o.x = R5(o0.x + dx); o.y = R5(o0.y + dy); }
    else if (k === 'dims') { o.a = { x: o0.a.x + dx, y: o0.a.y + dy }; o.b = { x: o0.b.x + dx, y: o0.b.y + dy }; }
    else if (k === 'openings') { const n = nearestWall(p, 80); if (n) { o.wall = n.w.id; o.w = o0.w; } const w = wallOf(o); slide(o, G.project(p, w.a, w.b).s); }
    else if (k === 'walls') { const s = R5(dx * drag.n.x + dy * drag.n.y); keepOpenings(() => moveEnds(null, drag.n.x * s, drag.n.y * s, drag.base)); }
    return;
  }
  if (k === 'walls') {
    const me = new Set(drag.base.map(b => b.w)), other = o[drag.h === 'a' ? 'b' : 'a'], keep = doc.walls;
    doc.walls = keep.filter(w => !me.has(w)); cache = null; const q = snap(p, other); doc.walls = keep; cache = null;
    if (G.dist(q, other) > 4) keepOpenings(() => drag.base.forEach(b => { b.w[b.e] = { x: q.x, y: q.y }; }));
  } else if (k === 'dims') { const q = snap(p, o[drag.h === 'a' ? 'b' : 'a'], true); o[drag.h] = { x: q.x, y: q.y }; }
  else if (drag.h === 'rot') { let a = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI + 90; a = shift ? Math.round(a) : Math.round(a / 15) * 15; o.rot = (a + 360) % 360; }
  else if (drag.h === 'size') { // le coin opposé reste fixe
    const c = itemCorner(o0, -1, -1), a = o.rot * Math.PI / 180, x = p.x - c.x, y = p.y - c.y;
    o.w = Math.max(10, R5(x * Math.cos(a) + y * Math.sin(a))); o.h = Math.max(10, R5(-x * Math.sin(a) + y * Math.cos(a)));
    o.x = G.r1(c.x + (o.w * Math.cos(a) - o.h * Math.sin(a)) / 2); o.y = G.r1(c.y + (o.w * Math.sin(a) + o.h * Math.cos(a)) / 2);
  }
}
const lift = e => { fingers.delete(e.pointerId); if (pinch) { if (fingers.size < 2) { pinch = null; ignore = true; } return true; } return ignore; };
svg.addEventListener('pointerup', e => {
  if (lift(e)) return;
  const d = drag; drag = null; if (!d) return;
  if (d.mode === 'era') { const x = draft && draft.era; draft = null; if (x) erase(x); return; }
  if (d.mode === 'draw') { if (draft && draft.a && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 14) finishSegment(snap(toWorld(e), draft.a, tool === 'cote')); return; }
  if (d.mode === 'box' && d.p1) { Multi.boxEnd(d); return; }
  if (!d.on && d.click) { d.click(); return; }
  if (d.mode === 'toit') { if (d.on) commit(); return; } if (d.on) { Multi.drop(d); doc.walls = doc.walls.filter(w => G.len(w) >= 1); doc.openings = doc.openings.filter(wallOf); commit(); }
});
svg.addEventListener('pointercancel', e => { if (lift(e)) return; const d = drag; drag = null; if (d && d.on) { Multi.drop(d); commit(); } else render(); });
svg.addEventListener('pointerleave', () => { if (!drag) Multi.setMouse(null); if (!drag && !(draft && draft.a)) { cur = null; if (draft) draft = null; render(); } });
svg.addEventListener('dblclick', () => { if (tool === 'mur') { draft = null; render(); } else if (sel) { const i = $('#panel [data-f=name],#panel [data-f=text]'); if (i) { i.focus(); i.select(); } } });

window.addEventListener('keyup', e => { if (e.code === 'Space') space = false; shift = e.shiftKey; });
window.addEventListener('keydown', e => {
  shift = e.shiftKey; const inField = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName), c = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
  if (c && key === 's') { e.preventDefault(); if (inField) e.target.blur(); save(e.shiftKey); return; }
  if (c && key === 'o') { e.preventDefault(); Accueil.open(); return; }
  if (c && key === 'n') { e.preventDefault(); newDoc(); return; }
  if (View3D.opened) return;
  if (inField) { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); return; }
  if (c) {
    if (key === 'z') { e.preventDefault(); e.shiftKey ? timeTravel(redoS, undoS) : timeTravel(undoS, redoS); }
    if (key === 'y') { e.preventDefault(); timeTravel(redoS, undoS); }
    if (key === 'd') { e.preventDefault(); duplicate(); }
    if (!e.repeat && !drag) { if (key === 'a') { e.preventDefault(); Multi.selectAll(); } if (key === 'c') { e.preventDefault(); Multi.copy(); } if (key === 'x') { e.preventDefault(); if (sel && sel.k !== 'room' && sel.k !== 'openings') { Multi.copy(); del(); } } if (key === 'v') { e.preventDefault(); Multi.paste(); } }
    return;
  }
  if (draft && draft.a && tool !== 'cote') {
    if (/^[0-9]$/.test(e.key) || ((e.key === ',' || e.key === '.') && typed)) { typed += e.key === '.' ? ',' : e.key; render(); return; }
    if ((tool === 'piece' || tool === 'decoupe') && typed && !typed.includes('x') && (key === 'x' || key === '*')) { typed += 'x'; render(); return; }
    if (e.key === 'Backspace') { typed = typed.slice(0, -1); render(); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (typed) enterTyped(); else { draft = null; render(); } return; }
  }
  if (e.code === 'Space') { e.preventDefault(); space = true; return; }
  if (e.key === 'Escape') { closeMenu(); if (typed) { typed = ''; render(); } else if (draft && draft.a) { draft = null; render(); } else if (tool === 'toit' && (Toits.sel >= 0 || Toits.adding)) { Toits.reset(); render(); panel(); } else { sel = null; setTool('select'); } return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { if (tool === 'toit') Toits.del(); else del(); return; }
  const o = selObj(), ar = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (ar && Multi.isOn()) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; Multi.nudge(ar[0] * s, ar[1] * s); return; }
  if (ar && o && (sel.k === 'items' || sel.k === 'texts')) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; o.x += ar[0] * s; o.y += ar[1] * s; commit(); return; }
  if (key === 'r') rotate90();
  const t = { v: 'select', s: 'multi', m: 'mur', p: 'piece', d: 'decoupe', g: 'gomme', o: 'porte', f: 'fenetre', c: 'cote', t: 'texte', h: 'toit' }[key]; if (t) setTool(t);
  if (key === '0') fit();
});

/* ---------- Panneau de droite ---------- */
const fld = (l, f, v, u = 'cm', x = '') => `<label class="f"><span>${l}</span><span class="i"><input data-f="${f}" value="${esc(v)}" ${x}><em>${u}</em></span></label>`;
const btn = (a, t, c = '') => `<button class="b ${c}" data-a="${a}">${t}</button>`;
const seg = (f, opts, v) => `<div class="seg">${opts.map(([k, t]) => `<button data-set="${f}" data-v="${k}" aria-pressed="${String(k) === String(v)}">${t}</button>`).join('')}</div>`;
const cmv = v => String(Math.round(v * 10) / 10).replace('.', ',');
let libCat = 'Salon', libQ = '';
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function libGrid() {
  const q = plain(libQ.trim()), L = Object.entries(FU.all).filter(([, f]) => (q ? plain(f.name + ' ' + f.cat).includes(q) : f.cat === libCat));
  return L.map(([k, f]) => { const p = f.pad, m = Math.max(f.w, f.h) + 2 * p; return `<button data-add="${k}" aria-pressed="${!!place && place.type === k}" title="${esc(f.name)} (${f.w} × ${f.h} cm)"><svg viewBox="${-m / 2} ${-m / 2} ${m} ${m}"><g class="it">${f.draw(f.w, f.h)}</g></svg>${f.name}</button>`; }).join('') || '<p class="n">Aucun meuble trouvé.</p>';
}
function library() {
  return `<input id="libq" type="search" placeholder="Chercher un meuble" aria-label="Chercher un meuble" value="${esc(libQ)}"><div class="chips cats">${FU.cats.map(c => `<button data-cat="${c}" aria-pressed="${!libQ && c === libCat}">${c}</button>`).join('')}</div><div class="lib">${libGrid()}</div>`;
}
$('#panel').addEventListener('input', e => {
  if (e.target.id !== 'libq') return; libQ = e.target.value; $('#panel .lib').innerHTML = libGrid();
  document.querySelectorAll('[data-cat]').forEach(b => b.setAttribute('aria-pressed', !libQ && b.dataset.cat === libCat));
});
function alignUI(w) {
  const has = alignRef(w).ref; if (!has && !w.off) return '<p class="n">Alignement possible quand un mur d’une autre épaisseur est dans le prolongement.</p>';
  const d = G.dirOf(w.a, w.b), hor = Math.abs(d.x) > .7, first = (hor ? d.x : -d.y) > 0 ? -1 : 1; // côté haut ou gauche
  const o = [[0, 'Centré']]; if (has) { o.unshift([first, hor ? 'Haut' : 'Gauche']); o.push([-first, hor ? 'Bas' : 'Droite']); }
  return `<p class="l">Aligner avec le mur voisin</p><div class="s3">${seg('al', o, w.al || 0)}</div>`;
}
function panel() {
  const o = selObj(), r = selRoom(), el = $('#panel'), top = el.scrollTop; let h = '';
  const thick = v => `<p class="l">Épaisseur</p>` + seg('t', [[20, '20 cm'], [30, '30 cm'], [10, '10 cm'], [7, '7 cm']], v);
  if (tool === 'toit') h = Toits.panel(); else if (Multi.isOn() || tool === 'multi' || tool === 'bouger') h = Multi.panelHTML();
  else if (tool === 'mur' || tool === 'piece') h = `<h2>${tool === 'mur' ? 'Mur' : 'Pièce'}</h2>${thick(wallT)}${fld('Autre épaisseur', 'wallT', cmv(wallT))}<p class="n">20 cm et plus pour l’extérieur, 7 ou 10 cm pour une cloison.</p>`;
  else if (tool === 'porte' || tool === 'fenetre') { const D = tool === 'porte'; h = `<h2>${D ? 'Porte' : 'Fenêtre'}</h2>` + seg('kind', Object.entries(OPEN).filter(([k]) => (k === 'fenetre' || k === 'baie') !== D).map(([k, v]) => [k, v.name]), D ? doorKind : winKind); }
  else if (tool === 'gomme') h = '<h2>Gomme</h2><p class="n"><b>Clic</b> : retire le pan de mur en rouge, entre deux croisements.</p><p class="n"><b>Glisser</b> le long du mur : retire seulement la longueur choisie.</p><p class="n">Les portes et fenêtres de la partie retirée disparaissent aussi.</p>';
  else if (tool === 'decoupe') h = '<h2>Découpe</h2><p class="n">1. Clique l’angle de la pièce à retirer.<br>2. Clique un point à l’intérieur : la zone rouge est enlevée et les murs se referment.</p><p class="n">Pour une taille exacte, tape par exemple 1,5x1 (largeur x profondeur, en mètres) puis Entrée.</p>';
  else if (r) {
    const n = nameOf(r) || { name: '', tint: TINTS[0] }, q = roomIsRect(r) && rectSides(r);
    h = `<h2>Pièce</h2><p class="big">${m2(r.area)}</p><label class="f"><span>Nom</span><span class="i"><input data-f="name" value="${esc(n.name)}" placeholder="Sans nom"></span></label><div class="chips">${ROOM_NAMES.map(x => `<button data-name="${x}">${x}</button>`).join('')}</div>` +
      (q ? fld('Largeur intérieure', 'rw', cmv(G.dist(q.W.p, q.W.q))) + fld('Profondeur intérieure', 'rh', cmv(G.dist(q.H.p, q.H.q))) : '') +
      btn('cut', 'Retirer un angle') + Multi.roomHTML() + `<p class="l">Couleur du sol</p><div class="tints">${TINTS.map((c, i) => `<button data-tint="${c}" style="background:${c}" aria-label="Couleur ${i + 1}" aria-pressed="${c === n.tint}"></button>`).join('')}</div><p class="l">Matière du sol (3D et style coloré)</p>` + seg('sol', [['', 'Auto'], ['parquet', 'Parquet'], ['carrelage', 'Carrelage'], ['pierre', 'Pierre'], ['beton', 'Béton']], n.sol || '') + '<p class="l">Murs (3D)</p>' + Murs.html(n.mur);
  } else if (o && sel.k === 'walls') h = `<h2>Mur</h2>${fld('Longueur (à l’axe)', 'len', cmv(G.len(o)))}${thick(o.t)}${fld('Autre épaisseur', 'wt', cmv(o.t))}${heightUI([o])}${alignUI(o)}<div class="row">${btn('gomme', 'Retirer un pan')}${junctions(o).length > 2 ? btn('wsplit', 'Séparer les pans') : ''}</div>${btn('del', 'Supprimer tout le mur', 'red')}`;
  else if (o && sel.k === 'openings') {
    const e = wallEnds(wallOf(o)), D = !['fenetre', 'baie'].includes(o.kind);
    h = `<h2>${OPEN[o.kind].name}</h2>` + seg('okind', Object.entries(OPEN).filter(([k]) => ['fenetre', 'baie'].includes(k) !== D).map(([k, v]) => [k, v.name]), o.kind) + fld('Largeur', 'ow', cmv(o.w)) + fld('Distance au coin', 'opos', cmv(o.pos - o.w / 2 - e.s)) + fld('Hauteur (3D)', 'ohigh', cmv(o.high || (o.kind === 'fenetre' ? 120 : ['baie', 'passage'].includes(o.kind) ? 215 : 204))) + (o.kind === 'fenetre' ? fld('Allège (3D)', 'osill', cmv(o.sill == null ? 95 : o.sill)) : '') + `<div class="row">${btn('center', 'Centrer')}${o.kind === 'fenetre' || o.kind === 'passage' ? '' : btn('fh', 'Inverser côté') + btn('fs', 'Inverser sens')}</div>${btn('del', 'Supprimer', 'red')}`;
  } else if (o && sel.k === 'items') h = `<h2>${FU.all[o.type].name}</h2>${fld('Largeur', 'w', cmv(o.w))}${fld('Profondeur', 'h', cmv(o.h))}${fld('Rotation', 'rot', cmv(o.rot), '°')}<label class="f"><span>Étiquette</span><span class="i"><input data-f="label" value="${esc(o.label || '')}"></span></label><div class="row">${btn('rot', 'Tourner')}${btn('flip', 'Miroir')}</div><div class="row">${btn('dup', 'Dupliquer')}${btn('copy', 'Copier')}</div>${Couleurs.html([o])}${btn('del', 'Supprimer', 'red')}`;
  else if (o && sel.k === 'texts') h = `<h2>Texte</h2><label class="f"><span>Contenu</span><span class="i"><input data-f="text" value="${esc(o.text)}"></span></label>${fld('Taille', 's', cmv(o.s))}${btn('del', 'Supprimer', 'red')}`;
  else if (o && sel.k === 'dims') h = `<h2>Cote</h2><p class="big">${met(G.dist(o.a, o.b))} m</p>${btn('del', 'Supprimer', 'red')}`;
  else {
    const g = geo().rooms, tot = g.reduce((s, x) => s + x.area, 0), L = doc.lv, all = L ? L.reduce((s, _, i) => s + withLevel(i, () => geo().rooms.reduce((a, x) => a + x.area, 0)), 0) : 0;
    h = (L ? `<h2>Niveau</h2><label class="f"><span>Nom</span><span class="i"><input data-f="lvname" value="${esc(L[doc.cur].name)}"></span></label>${fld('Sous plafond', 'lvh', cmv(doc.H || 250))}<div class="row">${btn('lvdel', 'Supprimer ce niveau', 'red')}</div>` : '') +
      (g.length ? `<h2>Surfaces${L ? ' du niveau' : ''}</h2><table>${g.map((x, i) => `<tr data-room="${i}"><td>${esc((nameOf(x) || {}).name || 'Pièce sans nom')}</td><td>${m2(x.area)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td>${m2(tot)}</td></tr>${L ? `<tr class="tot"><td>Tous les niveaux</td><td>${m2(all)}</td></tr>` : ''}</table><div class="row">${btn('metres', 'Métrés et quantités')}</div>` : '') + Multi.pasteBtn() + `<h2>Meubles</h2>${library()}`;
  }
  el.innerHTML = h; el.scrollTop = top; levelBar(); chrome();
}
$('#panel').addEventListener('change', e => {
  const f = e.target.dataset.f; if (!f) return;
  if (tool === 'toit') { Toits.field(f, parseFloat(e.target.value.replace(',', '.'))); return; }
  const o = selObj(), r = selRoom(), raw = e.target.value, v = parseFloat(raw.replace(',', '.')), ok = v > 0 && v <= 10000;
  if (f === 'name' && r) { setName(r, { name: raw.trim() }); return; }
  if (f === 'lvname' && doc.lv) { doc.lv[doc.cur].name = raw.trim().slice(0, 40) || LVN(doc.cur); commit(); return; }
  if (f === 'lvh') { const h = v > 0 && v < 10 ? v * 100 : v; if (h >= 180 && h <= 1000) { doc.H = Math.round(h); commit(); } else { toast('Hauteur entre 180 et 1000 cm'); panel(); } return; }
  if (f === 'text' && o) { o.text = raw; commit(); return; }
  if (f === 'label' && o) { o.label = raw.trim(); commit(); return; }
  if (f === 'rot' && o && Number.isFinite(v)) { o.rot = ((v % 360) + 360) % 360; commit(); return; }
  if (f === 'opos' && o && v >= 0) { o.pos = wallEnds(wallOf(o)).s + v + o.w / 2; clampOpen(o); commit(); return; }
  if (f === 'osill' && o && v >= 0 && v <= 800) { o.sill = v; commit(); return; }
  if (!ok) { toast('Valeur en centimètres attendue'); panel(); return; }
  if (f === 'wh') { const h = v < 10 ? v * 100 : v; if (h < 10) { toast('Au moins 10 cm'); panel(); } else setHeights(pickedWalls(), h); return; }
  if (f === 'wallT') { wallT = Math.min(100, v); panel(); return; }
  if (f === 'rw' && r) setRoomSide(r, 'W', v); if (f === 'rh' && r) setRoomSide(r, 'H', v);
  if (o) { if (f === 'len') setWallLength(o, v); if (f === 'wt') o.t = Math.min(100, v); if (f === 'ow') { o.w = v; clampOpen(o); } if (f === 'ohigh') o.high = Math.max(20, Math.min(900, v)); if (f === 'w' || f === 'h' || f === 's') o[f] = v; }
  commit();
});
function setName(r, ch) {
  let n = nameOf(r); if (!n) { n = { x: r.label.x, y: r.label.y, name: '', tint: TINTS[0] }; doc.names.push(n); }
  Object.assign(n, ch); commit();
}
$('#panel').addEventListener('click', e => {
  const b = e.target.closest('button,tr[data-room]'); if (!b) return; const d = b.dataset, o = selObj(), r = selRoom(); if (tool === 'toit' && Toits.click(d)) return;
  if (d.room) { sel = { k: 'room', p: { ...geo().rooms[+d.room].label } }; render(); panel(); }
  if (d.add) { sheetOpen = false; const f = FU.all[d.add]; setTool('meuble'); place = { type: d.add, x: 1e5, y: 1e5, w: f.w, h: f.h, rot: 0, flip: false, label: '' }; cur = null; panel(); }
  if (d.cat) { libCat = d.cat; libQ = ''; panel(); }
  if (d.name && r) setName(r, { name: d.name }); if (d.tint && r) setName(r, { tint: d.tint });
  if (d.set === 't') { if (o && sel.k === 'walls') { o.t = +d.v; commit(); } else { wallT = +d.v; panel(); } }
  if (d.set === 'wh') setHeights(pickedWalls(), +d.v); if (d.a === 'wsplit' && o) { splitWall(o); return; }
  if (d.set === 'al' && o) { setAlign(o, +d.v); commit(); }
  if ((d.wm || d.wc) && r) setName(r, { mur: Murs.change((nameOf(r) || {}).mur, d) });
  if (d.set === 'sol' && r) setName(r, { sol: d.v || undefined });
  if (d.set === 'kind') { if (tool === 'porte') doorKind = d.v; else winKind = d.v; panel(); }
  if (d.set === 'okind') { o.kind = d.v; delete o.high; delete o.sill; commit(); }
  if (d.ic) { Couleurs.apply(Multi.isOn() ? sel.list.filter(x => x.k === 'items').map(x => doc.items.find(i => i.id === x.id)).filter(Boolean) : [selObj()], d.ic); commit(); return; }
  if (d.a && Multi.action(d.a)) { b.blur && b.blur(); return; }
  if (d.a === 'metres') Metres.open(); if (d.a === 'lvdel') delLevel();
  if (d.a === 'cut') setTool('decoupe'); if (d.a === 'gomme') setTool('gomme');
  if (d.a === 'del') del(); if (d.a === 'dup') duplicate(); if (d.a === 'rot') rotate90(); if (d.a === 'flip' && o) { o.flip = !o.flip; commit(); }
  if (d.a === 'fh') { o.fh = !o.fh; commit(); } if (d.a === 'fs') { o.fs = !o.fs; commit(); }
  if (d.a === 'center') { const w = wallEnds(wallOf(o)); o.pos = G.r1((w.s + w.e) / 2); clampOpen(o); commit(); }
  b.blur && b.blur();
});

/* ---------- Fichiers ---------- */
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
const base = p => p.split(/[\\/]/).pop().replace(/\.koaplan$/i, '');
async function save(as) {
  const android = window.native && native.platform === 'android';
  if (Sync.on && !as && !android && !filePath) { doc.cloud = true; lastSnap = JSON.stringify(doc); setDirty(false); autosave(); toast('Plan enregistré, envoi en cours…'); Sync.push(true, true); return true; }
  const path0 = as ? null : filePath, r = await native.save({ path: path0, name: doc.name, data: JSON.stringify({ app: 'koalaplan', ...doc }) });
  if (!r) return false; if (r.error) { toast('Enregistrement impossible : ' + r.error); if (Sync.on && !as) { doc.cloud = true; lastSnap = JSON.stringify(doc); autosave(); Sync.push(true, true); } return false; } // le fichier a échoué : le plan part quand même dans Firebase
  if (!path0) { doc.name = base(r.path); lastSnap = JSON.stringify(doc); }
  filePath = r.path; if (Sync.on) { doc.cloud = true; lastSnap = JSON.stringify(doc); }
  setDirty(false); autosave(); toast(Sync.on ? 'Plan enregistré, envoi en cours…' : 'Plan enregistré'); if (Sync.on) Sync.push(true, true); return true;
}
async function okToLeave() { if (!dirty || !doc.walls.length && !doc.items.length && !doc.texts.length) return true; const a = await native.confirmUnsaved(); return a === 'discard' || a === 'save' && await save(); }
function openCloud(p) { try { const d = sanitize(JSON.parse(p.data)); d.id = p.id; d.cloud = true; d.name = p.name || d.name; loadDoc(d, null); Sync.opened(p); return true; } catch (e) { toast('Ouverture impossible : plan illisible'); } }
function openData(f) { try { const d = readDoc(JSON.parse(f.data), f.path); d.name = base(f.path); loadDoc(d, f.path); return true; } catch (e) { toast('Ouverture impossible : ' + (e instanceof SyntaxError ? 'fichier illisible' : e.message)); } }
async function newDoc() { if (await okToLeave()) loadDoc(blank()); }
function sheetSVG(dims = showDims) { const S = style(); return `<style>${CSS}${S.css}</style><defs>${S.defs}</defs><g class="ps-${styleKey()}">${planSVG({ dims })}</g>`; }
async function exportPNG() {
  const b = bounds(showDims); if (!b) return toast('Le plan est vide');
  const m = 40, W = b.w + 2 * m, H = b.h + 2 * m, k = Math.min(3, 6000 / Math.max(W, H));
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" viewBox="${b.x - m} ${b.y - m} ${W} ${H}">${Styles.sheet(styleKey(), b.x - m, b.y - m, W, H)}${sheetSVG()}</svg>`;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await im.decode();
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  const bl = await new Promise(r => c.toBlob(r, 'image/png')), x = await native.exportPng({ name: docTitle(), bytes: new Uint8Array(await bl.arrayBuffer()) });
  if (x && x.error) toast('Export impossible : ' + x.error); else if (x) toast(x.msg || 'Image exportée');
}
const docTitle = () => doc.name + (doc.lv ? ' - ' + doc.lv[doc.cur].name : '');
function pdfPage(size) {
  const b = bounds(showDims); if (!b) return null;
  const [s, l] = size === 'A3' ? [297, 420] : [210, 297], M = 10, foot = 16;
  const SC = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000, 2000, 5000];
  const opt = [[l, s, true], [s, l, false]].map(([W, H, land]) => ({ W, H, land, d: SC.find(d => b.w * 10 / d <= W - 2 * M && b.h * 10 / d <= H - 2 * M - foot) || 5000 })).sort((p, q) => p.d - q.d)[0];
  const { W, H, land, d } = opt, aw = W - 2 * M, ah = H - 2 * M - foot, vw = aw * d / 10, vh = ah * d / 10;
  const tot = geo().rooms.reduce((q, x) => q + x.area, 0), bar = [50, 100, 200, 500, 1000, 2000, 5000].find(v => v * 10 / d >= 18) || 5000;
  const S = style(), ink = S.ink, vx = b.x + b.w / 2 - vw / 2, vy = b.y + b.h / 2 - vh / 2, u = d / 10; // u : cm du plan par mm de papier
  const html = `<!doctype html><meta charset="utf-8"><style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.bg{position:absolute;left:0;top:0;width:${W}mm;height:${H - .5}mm}@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0;width:${W}mm;height:${H - .5}mm;overflow:hidden;font:9pt 'Segoe UI',Arial,sans-serif;color:${ink}}
.p{position:absolute;left:${M}mm;top:${M}mm;width:${aw}mm;height:${ah}mm}.c{position:absolute;left:${M}mm;right:${M}mm;bottom:${M}mm;height:11mm;border-top:.4mm solid ${ink};display:flex;align-items:flex-end;gap:10mm}
.c b{font-size:13pt;flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.s{border:solid ${ink};border-width:0 .3mm .3mm;width:${bar * 10 / d}mm;text-align:center;font-size:8pt}</style>
${S.grid ? `<svg class="bg" viewBox="${vx - M * u} ${vy - M * u} ${W * u} ${(H - .5) * u}">${Styles.sheet(styleKey(), vx - M * u, vy - M * u, W * u, H * u)}</svg>` : ''}<svg class="p" viewBox="${vx} ${vy} ${vw} ${vh}">${sheetSVG()}</svg>
<div class="c"><b>${esc(docTitle())}</b>${tot ? `<span>Surface totale ${m2(tot)}</span>` : ''}<span>Échelle 1:${d} (${size})</span><span class="s">${bar / 100} m</span><span>${new Date().toLocaleDateString('fr-FR')}</span></div>`;
  return { html, landscape: land, d };
}
async function exportPDF(size) {
  const p = pdfPage(size); if (!p) return toast('Le plan est vide');
  const x = await native.exportPdf({ name: docTitle(), html: p.html, size, landscape: p.landscape });
  if (x && x.error) toast('Export impossible : ' + x.error); else if (x) toast('PDF exporté à l’échelle 1:' + p.d);
}
// choix du style : miniatures du plan ouvert (ou de l'exemple s'il est vide)
async function styleDialog() {
  const keep = doc, cur0 = styleKey(); doc = doc.walls.length ? { ...doc } : exampleDoc(); cache = null; let h = '';
  try {
    const b = bounds(false), m = 25; for (const k of Object.keys(Styles.all)) { doc.style = k; cache = null; h += `<button data-a="${k}" aria-pressed="${k === cur0}"><svg viewBox="${b.x - m} ${b.y - m} ${b.w + 2 * m} ${b.h + 2 * m}" style="background:${Styles.all[k].paper}">${Styles.sheet(k, b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m)}${sheetSVG(false)}</svg><span>${Styles.all[k].name}</span></button>`; }
  } finally { doc = keep; cache = null; }
  const k = await ask('Style du plan', 'Il s’applique à l’écran, à l’image PNG et au PDF.', '', `<div class="styles">${h}</div>`);
  if (!k || k === cur0) return; if (k === 'simple') delete doc.style; else doc.style = k; commit(); toast('Style : ' + Styles.all[k].name);
}
function example() { loadDoc(exampleDoc(), null, false); commit(); undoS = []; setDirty(false); autosave(); }
function exampleDoc() {
  const keep = doc, d = blank(); d.name = 'Exemple'; doc = d; cache = null; const t0 = wallT;
  wallT = 20; addRoom({ x: 0, y: 0 }, { x: 1020, y: 720 });
  wallT = 10; [[[600, 0], [600, 720]], [[600, 330], [1020, 330]], [[600, 430], [1020, 430]], [[820, 430], [820, 720]], [[0, 430], [260, 430]]].forEach(([a, b]) => addWall({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }));
  wallT = t0; const W = doc.walls, op = (w, kind, pos, w2, fh, fs) => d.openings.push({ id: nid(), kind, wall: W[w].id, pos, w: w2 || OPEN[kind].w, fh: !!fh, fs: !!fs });
  op(0, 'fenetre', 810, 140); op(0, 'fenetre', 200); op(2, 'baie', 720); op(3, 'fenetre', 120, 100); op(1, 'porte', 380, 90, true); op(4, 'porte', 380, 83, false, false); op(5, 'porte', 70, 83, false, true); op(6, 'porte', 70, 73); op(6, 'porte', 300, 73);
  const it = (type, x, y, rot, w, h) => { const f = FU.all[type]; d.items.push({ id: nid(), type, x, y, w: w || f.w, h: h || f.h, rot: rot || 0, flip: false, label: '' }); };
  it('tapis', 330, 560, 90); it('lit2', 900, 110, 0); it('chevet', 800, 30, 0); it('chevet', 990, 30, 0); it('dressing', 635, 120, 270, 180, 60); it('canape', 440, 560, 90); it('tablebasse', 320, 560, 90); it('tv', 31, 570, 270); it('plante', 45, 675, 0); it('lampadaire', 455, 685, 0);
  it('table', 440, 215, 90); it('evier', 60, 40, 0); it('plaque', 140, 40, 0); it('plan', 230, 40, 0); it('frigo', 320, 43, 0); it('cheminee', 35, 270, 270);
  it('baignoire', 715, 672, 180); it('vasque', 629, 575, 270); it('wc', 920, 676, 180); it('lavelinge', 980, 560, 90);
  d.names = [[300, 520, 'Séjour'], [810, 180, 'Chambre'], [810, 380, 'Couloir'], [710, 570, 'Salle de bain'], [920, 570, 'WC']].map(([x, y, name], i) => ({ x, y, name, tint: ['#ffffff', '#f6ecd9', '#ffffff', '#dfeaf7', '#dfeaf7'][i] }));
  doc = keep; cache = null; return d;
}

$('#lvb').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (!b) return; b.blur(); if (b.dataset.lv === '+') newLevelDialog(); else setLevel(+b.dataset.lv); });
/* ---------- Barre du haut ---------- */
function closeMenu() { $('#exp').hidden = true; $('#moreMenu').hidden = true; $('#more').setAttribute('aria-expanded', false); }
$('#more').addEventListener('click', e => { e.stopPropagation(); const m = $('#moreMenu'), o = m.hidden; closeMenu(); m.hidden = !o; $('#more').setAttribute('aria-expanded', o); });
$('#moreMenu').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; closeMenu(); $(b.dataset.p).click(); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) { $('#moreMenu').hidden = true; $('#exp').hidden = true; } });
$('#fin').addEventListener('click', () => { if (tool === 'mur' && draft && draft.a) draft = null; else { cancelDraw(); if (tool === 'meuble' || tool === 'bouger') setTool('select'); } render(); });
$('#sheetb').addEventListener('click', () => { sheetOpen = true; if (!Multi.isOn()) sel = null; panel(); render(); });
$('#sheetx').addEventListener('click', () => { sheetOpen = false; if (!Multi.isOn()) sel = null; panel(); render(); });
window.back = () => { // bouton retour d'Android
  if (!$('#moreMenu').hidden || !$('#exp').hidden) { closeMenu(); return true; }
  if (View3D.opened) { View3D.back(); return true; }
  const dl = [...document.querySelectorAll('.kpdlg')].pop(); if (dl) { dl.dispatchEvent(new Event('cancel')); return true; }
  if (draft || place) { cancelDraw(); if (tool === 'meuble') setTool('select'); render(); return true; }
  if (sheetOpen && Multi.isOn()) { sheetOpen = false; panel(); return true; }
  if (tool === 'bouger') { setTool('select'); return true; }
  if (sel || sheetOpen) { sel = null; sheetOpen = false; panel(); render(); return true; }
  if (tool !== 'select') { setTool('select'); return true; }
  return false;
};
document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => { setTool(b.dataset.tool); b.blur(); }));
const on = (id, fn) => $(id).addEventListener('click', e => { e.currentTarget.blur(); fn(); });
on('#sync', () => Sync.account()); on('#new', newDoc); on('#open', () => Accueil.open()); on('#home', () => Accueil.open()); on('#save', () => save()); on('#undo', () => timeTravel(undoS, redoS)); on('#redo', () => timeTravel(redoS, undoS));
on('#export', () => { $('#exp').hidden = !$('#exp').hidden; });
on('#pdf4', () => { closeMenu(); exportPDF('A4'); }); on('#pdf3', () => { closeMenu(); exportPDF('A3'); }); on('#png', () => { closeMenu(); exportPNG(); });
on('#dims', () => { showDims = !showDims; $('#dims').setAttribute('aria-pressed', showDims); render(); });
on('#style', styleDialog); on('#metres', () => { closeMenu(); Metres.open(); }); on('#paste', () => Multi.paste()); on('#selall', () => Multi.selectAll()); on('#zin', () => zoom(1.25)); on('#zout', () => zoom(.8)); on('#fit', fit); on('#ex', example); on('#start', () => setTool('piece'));
$('#docname').addEventListener('change', e => { doc.name = e.target.value.trim() || 'Plan'; commit(); });
window.addEventListener('resize', render); window.addEventListener('beforeunload', autosave);

/* ---------- Mise à jour ---------- */
const verLabel = t => { $('#ver').textContent = 'v' + APP_VERSION + (t ? ' · ' + t : ''); };
native.onUpdate(s => {
  if (s.state === 'downloading') { verLabel(`téléchargement de la ${s.version} (${s.percent || 0} %)`); if (!$('#upd').hidden) $('#updv').textContent = `Téléchargement… ${s.percent || 0} %`; } else verLabel('');
  if (s.state === 'available') { $('#updv').textContent = `Koalaplan ${s.version} est disponible.`; $('#updgo').textContent = 'Installer'; $('#upd').hidden = false; }
  if (s.state === 'error' && !$('#upd').hidden) $('#updv').textContent = s.message || 'Téléchargement impossible';
  if (s.state === 'ready') { verLabel(s.version + ' prête'); $('#updv').textContent = `La version ${s.version} est prête.`; $('#upd').hidden = false; }
});
on('#updgo', () => { autosave(); native.installUpdate(); });
on('#updno', () => { $('#upd').hidden = true; });
on('#ver', async () => {
  verLabel('vérification…'); const s = await native.checkUpdate();
  if (s.state === 'latest') { verLabel(''); toast('Koalaplan est à jour'); }
  else if (s.state === 'ready' || s.state === 'available') $('#upd').hidden = false;
  else if (s.state === 'error') { verLabel(''); toast('Vérification impossible. Vérifie ta connexion internet.'); }
  else if (s.state === 'unavailable') verLabel('');
});
setTimeout(() => native.checkUpdate(), 3000);
verLabel('');
native.onOpenExternal(async f => { if (await okToLeave() && openData(f)) Accueil.close(); });
(async () => {
  let back = false;
  try { const s = JSON.parse(localStorage.getItem('kp') || 'null'); if (s && s.doc) { loadDoc(readDoc(s.doc, s.filePath), s.filePath, s.dirty); back = true; } } catch (e) { toast('Dernier plan illisible'); }
  if (!back) loadDoc(blank());
  Sync.init();
  const f = await native.initialFile();
  if (f && f.data && f.path !== filePath && await okToLeave()) openData(f);
  if (f && f.data) Accueil.skip(); else Accueil.start();
})();
