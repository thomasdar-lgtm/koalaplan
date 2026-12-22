/* Métrés : surfaces, plinthes, peinture, sols et menuiseries, pour tous les niveaux. Longueurs en cm dans le plan, m et m² ici. */
const Metres = (() => {
  const DEF = { couches: 2, rend: 10, chutes: 10 }, LIM = { couches: [1, 5], rend: [1, 30], chutes: [0, 50] };
  let set = { ...DEF }; try { const s = JSON.parse(localStorage.getItem('kp-metres')) || {}; for (const k in DEF) if (s[k] >= LIM[k][0] && s[k] <= LIM[k][1]) set[k] = +s[k]; } catch (e) { /* réglages par défaut */ }
  const FL = { parquet: 'Parquet', carrelage: 'Carrelage', pierre: 'Pierre', beton: 'Béton' };
  const nb = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const inR = (p, r) => G.inside(p, r.poly) && !r.holes.some(h => G.inside(p, h));
  const highOf = (o, H) => Math.min(H, o.high || (o.kind === 'fenetre' ? 120 : ['baie', 'passage'].includes(o.kind) ? 215 : 204));
  const sillOf = o => (o.kind === 'fenetre' ? (o.sill == null ? 95 : o.sill) : 0);
  const painted = n => (n && n.peint != null ? n.peint : !/terrasse|balcon/.test(plain((n && n.name) || '')));
  // cloisons qui ne ferment rien : elles ajoutent leurs deux faces à la pièce
  function stubs(r) {
    let s = 0, low = 0; for (const w of doc.walls) {
      const l = G.len(w); if (l < 1) continue; const d = G.dirOf(w.a, w.b), at = k => ({ x: w.a.x + d.x * k, y: w.a.y + d.y * k }), J = junctions(w).map(j => j.s);
      for (let i = 1; i < J.length; i++) { const m = J[i - 1], n = J[i], c = at((m + n) / 2); if (n - m < 1 || !inR(c, r) || G.edgeDist(c, r.poly) < .5) continue; let k = 0; const N = Math.ceil(n - m); for (let j = 0; j < N; j++) if (inR(at(m + (j + .5) * (n - m) / N), r)) k++; const q = 2 * k * (n - m) / N; s += q; low += q * (roomH() - wallH(w)); }
      for (const e of ['a', 'b']) if (inR(w[e], r) && G.edgeDist(w[e], r.poly) > .5 && !doc.walls.some(o => o !== w && G.project(w[e], o.a, o.b).d < 1)) { s += w.t; low += w.t * (roomH() - wallH(w)); } // bout libre
    } return { s, low };
  }
  const loop = L => L.reduce((s, p, i) => s + G.dist(p, L[(i + 1) % L.length]), 0);
  function level(i) {
    return withLevel(i, () => {
      const H = doc.H || 250, ops = doc.openings.filter(wallOf);
      const rooms = geo().rooms.map(r => {
        const n = nameOf(r), stub = stubs(r), miss = stub.low + [r.poly, ...r.holes].reduce((s, P) => s + P.reduce((q, a, k) => q + lowSpans(a, P[(k + 1) % P.length]).reduce((z, [m, n, h]) => z + (n - m) * (H - h), 0), 0), 0), per = loop(r.poly) + r.holes.reduce((s, h) => s + loop(h), 0) + stub.s; let foot = 0, hole = 0, doors = 0, wins = 0;
        for (const o of ops) { const q = openingXf(o); let seen = false; for (const s of [1, -1]) { const k = s * (q.t / 2 + 1.5); if (!inR({ x: q.x - q.d.y * k, y: q.y + q.d.x * k }, r)) continue;
          const sl = sillOf(o), h = Math.max(0, Math.min(highOf(o, H), wallH(wallOf(o)) - sl)); hole += o.w * h; if (sl < 5) foot += o.w; if (!seen) { if (['fenetre', 'baie'].includes(o.kind)) wins++; else if (o.kind !== 'passage') doors++; } seen = true; } }
        return { lv: i, p: { ...r.label }, name: (n && n.name) || 'Pièce sans nom', floor: floorOf(r), paint: painted(n), sol: r.area / 1e4, plinthe: Math.max(0, per - foot) / 100, murs: Math.max(0, per * H - miss - hole) / 1e4, doors, wins };
      }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      return { name: levels()[i].name, H, rooms, ops: ops.map(o => ({ kind: o.kind, w: Math.round(o.w), h: Math.round(Math.min(highOf(o, H), Math.max(0, wallH(wallOf(o)) - sillOf(o)) || highOf(o, H))) })) };
    });
  }
  const sum = (L, k) => L.reduce((s, x) => s + x[k], 0);
  function compute() {
    const lv = levels().map((_, i) => level(i)), all = lv.flatMap(l => l.rooms), P = all.filter(r => r.paint), j = new Map();
    for (const o of lv.flatMap(l => l.ops)) { const k = o.kind + o.w + 'x' + o.h; if (j.has(k)) j.get(k).n++; else j.set(k, { ...o, n: 1 }); }
    const ord = Object.keys(OPEN), c = 1 + set.chutes / 100, lit = m => m * set.couches / set.rend;
    return { lv, all, sol: sum(all, 'sol'), plinthe: sum(all, 'plinthe'), murs: sum(all, 'murs'), pMurs: sum(P, 'murs'), pPlaf: sum(P, 'sol'), lMurs: lit(sum(P, 'murs')), lPlaf: lit(sum(P, 'sol')), chutes: c,
      floors: Object.keys(FL).map(k => ({ k, name: FL[k], m: sum(all.filter(r => r.floor === k), 'sol') })).filter(f => f.m > 0), join: [...j.values()].sort((a, b) => ord.indexOf(a.kind) - ord.indexOf(b.kind) || b.w - a.w || b.h - a.h) };
  }

  /* ----- Écran ----- */
  function roomsTable(M, live) {
    const multi = M.lv.length > 1, row = r => `<tr><td>${esc(r.name)}</td><td>${nb(r.sol)}</td><td>${nb(r.plinthe)}</td><td>${nb(r.murs)}</td><td class="hp">${r.doors || '–'}</td><td class="hp">${r.wins || '–'}</td><td>${live ? `<input type="checkbox" data-pt="${M.all.indexOf(r)}" ${r.paint ? 'checked' : ''} aria-label="Peindre ${esc(r.name)}">` : r.paint ? 'oui' : 'non'}</td></tr>`;
    const tot = (t, L) => `<tr class="tot"><td>${t}</td><td>${nb(sum(L, 'sol'))}</td><td>${nb(sum(L, 'plinthe'))}</td><td>${nb(sum(L, 'murs'))}</td><td class="hp"></td><td class="hp"></td><td></td></tr>`;
    return `<table><thead><tr><th>Pièce</th><th>Sol<br>m²</th><th>Plinthes<br>m</th><th>Murs<br>m²</th><th class="hp">Portes</th><th class="hp">Fenêtres</th><th>Peindre</th></tr></thead><tbody>${M.lv.map(l => (multi ? `<tr class="lv"><td colspan="7">${esc(l.name)} (${nb(l.H / 100)} m sous plafond)</td></tr>` : '') + l.rooms.map(row).join('') + (multi ? tot('Total du niveau', l.rooms) : '')).join('')}${tot(multi ? 'Total général' : 'Total', M.all)}</tbody></table>`;
  }
  const line = (a, b, c = '') => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`;
  const paintRows = M => line('Murs', nb(M.pMurs) + ' m²', nb(Math.ceil(M.lMurs * 2) / 2, 1) + ' L') + line('Plafonds', nb(M.pPlaf) + ' m²', nb(Math.ceil(M.lPlaf * 2) / 2, 1) + ' L');
  const floorRows = M => M.floors.map(f => line(f.name, nb(f.m) + ' m²', nb(f.m * M.chutes) + ' m²')).join('') + line('Plinthes', nb(M.plinthe) + ' m', nb(M.plinthe * M.chutes) + ' m');
  const joinRows = M => M.join.map(o => line(OPEN[o.kind].name, `${o.w} × ${o.h} cm`, o.n)).join('') || line('Aucune', '');
  const NOTE = 'Les portes, fenêtres et passages sont retirés des murs, sans compter le tour des ouvertures. Les plinthes s’arrêtent aux portes. Les escaliers et les meubles ne sont pas déduits. Quantités à vérifier avant de commander.';
  const fields = [['couches', 'Couches', ''], ['rend', 'Rendement', 'm²/L'], ['chutes', 'Chutes', '%']];
  const fd = k => { const [f, t, u] = fields.find(x => x[0] === k); return `<label class="mf">${t} <input data-mt="${f}" inputmode="decimal" value="${String(set[f]).replace('.', ',')}">${u && ' ' + u}</label>`; };
  function body(M) {
    return `<h3>Par pièce</h3>${roomsTable(M, true)}<div class="mg"><section><h3>Peinture</h3><p class="mo">${fd('couches')}${fd('rend')}</p><table class="q">${paintRows(M)}</table></section><section><h3>Sols et plinthes</h3><p class="mo">${fd('chutes')}</p><table class="q">${line('', '<small>mesuré</small>', '<small>avec chutes</small>')}${floorRows(M)}</table></section><section><h3>Portes et fenêtres</h3><table class="q">${line('', '<small>largeur × hauteur</small>', '<small>nombre</small>')}${joinRows(M)}</table></section></div><p class="n">${NOTE}</p>`;
  }
  function open() {
    if (document.querySelector('.metre')) return; let M = compute(); if (!M.all.length) { toast('Trace d’abord une pièce fermée'); return; }
    const d = document.createElement('div'); d.className = 'sdlg kpdlg metre';
    d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Métrés"><h2>Métrés</h2><div class="mb">${body(M)}</div><div class="r"><button data-x="no">Fermer</button><button data-x="csv">Tableau pour Excel</button><button class="y" data-x="pdf">PDF</button></div></div>`; document.body.append(d);
    const box = d.querySelector('.mb'), redo = () => { M = compute(); box.innerHTML = body(M); }, end = () => { d.remove(); window.removeEventListener('keydown', key, true); };
    const key = e => { if (e.key === 'Escape') end(); else if (e.key === 'Enter' && e.target.dataset && e.target.dataset.mt) e.target.blur(); e.stopPropagation(); }; // les raccourcis du plan dorment pendant ce temps
    window.addEventListener('keydown', key, true); d.addEventListener('cancel', end);
    d.addEventListener('change', e => {
      const t = e.target, k = t.dataset.mt; if (k) { const v = parseFloat(t.value.replace(',', '.')), [a, b] = LIM[k]; if (v >= a && v <= b) { set[k] = k === 'couches' ? Math.round(v) : v; try { localStorage.setItem('kp-metres', JSON.stringify(set)); } catch (_) { /* tant pis */ } } else toast(`Valeur entre ${a} et ${b}`); redo(); }
      if (t.dataset.pt) { const r = M.all[+t.dataset.pt], on = t.checked; withLevel(r.lv, () => { let n = nameOf(geo().rooms.find(q => inR(r.p, q))); if (!n) { n = { x: r.p.x, y: r.p.y, name: '', tint: TINTS[0] }; doc.names.push(n); } n.peint = on; }); commit(); redo(); }
    });
    d.addEventListener('click', e => { const b = e.target.closest('[data-x]'), a = b && b.dataset.x; if (e.target === d || a === 'no') end(); if (a === 'csv') csv(); if (a === 'pdf') pdf(); });
  }

  /* ----- Exports ----- */
  const title = () => doc.name + ' - Métrés';
  function csvText(M = compute()) {
    const q = v => { let s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v == null ? '' : v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const R = [[title()], [], ['Niveau', 'Pièce', 'Sol (m²)', 'Plafond (m²)', 'Plinthes (m)', 'Murs (m²)', 'Portes', 'Fenêtres', 'Matière du sol', 'À peindre'], ...M.lv.flatMap(l => l.rooms.map(r => [l.name, r.name, r.sol, r.sol, r.plinthe, r.murs, r.doors, r.wins, FL[r.floor], r.paint ? 'oui' : 'non'])), ['Total', '', M.sol, M.sol, M.plinthe, M.murs], [],
      ['Peinture', 'Surface (m²)', 'Couches', 'Rendement (m²/L)', 'Litres'], ['Murs', M.pMurs, set.couches, set.rend, M.lMurs], ['Plafonds', M.pPlaf, set.couches, set.rend, M.lPlaf], [],
      ['Sols et plinthes', 'Mesuré', `Avec ${String(set.chutes).replace('.', ',')} % de chutes`, 'Unité'], ...M.floors.map(f => [f.name, f.m, f.m * M.chutes, 'm²']), ['Plinthes', M.plinthe, M.plinthe * M.chutes, 'm'], [],
      ['Portes et fenêtres', 'Largeur (cm)', 'Hauteur (cm)', 'Nombre'], ...M.join.map(o => [OPEN[o.kind].name, o.w, o.h, o.n])];
    return '\ufeff' + R.map(r => r.map(q).join(';')).join('\r\n') + '\r\n';
  }
  function pdfHTML(M = compute()) {
    return `<!doctype html><meta charset="utf-8"><style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}@page{size:A4 portrait;margin:0}body{margin:0;padding:0 14mm;font:10pt 'Segoe UI',Arial,sans-serif;color:#1b2636}
.pg{width:100%;border-collapse:collapse}.pg>thead td,.pg>tfoot td{height:13mm;padding:0}.pg>tbody>tr>td{padding:0}h1{font-size:19pt;margin:0 0 1mm}h2{font-size:12.5pt;margin:7mm 0 2mm;break-after:avoid}p{margin:0;color:#55627a}
.t table{width:100%;border-collapse:collapse}.t th{text-align:right;font-size:9pt;color:#55627a;border-bottom:.5mm solid #1b2636;padding:1mm;vertical-align:bottom}.t td{text-align:right;border-bottom:.2mm solid #cdd5e2;padding:1.6mm 1mm;font-variant-numeric:tabular-nums}.t th:first-child,.t td:first-child{text-align:left}.t tr{break-inside:avoid}.tot td{font-weight:700;border-bottom:.4mm solid #1b2636}.lv td{font-weight:700;background:#eef1f6}small{color:#55627a}.b{break-inside:avoid}.no{margin-top:7mm;font-size:9pt}</style>
<table class="pg"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td class="t"><h1>${esc(doc.name)}</h1><p>Métrés du ${new Date().toLocaleDateString('fr-FR')}${M.lv.length > 1 ? '' : `, ${nb(M.lv[0].H / 100)} m sous plafond`}</p><h2>Par pièce</h2>${roomsTable(M, false)}
<div class="b"><h2>Peinture (${set.couches} couche${set.couches > 1 ? 's' : ''}, ${String(set.rend).replace('.', ',')} m² par litre)</h2><table>${paintRows(M)}</table></div><div class="b"><h2>Sols et plinthes</h2><table>${line('', '<small>mesuré</small>', `<small>avec ${String(set.chutes).replace('.', ',')} % de chutes</small>`)}${floorRows(M)}</table></div><div class="b"><h2>Portes et fenêtres</h2><table>${line('', '<small>largeur × hauteur</small>', '<small>nombre</small>')}${joinRows(M)}</table></div><p class="no">${NOTE}</p></td></tr></tbody></table>`;
  }
  const done = (x, t) => { if (x && x.error) toast('Export impossible : ' + x.error); else if (x) toast(x.msg || t); };
  async function csv() { done(await native.exportCsv({ name: title(), text: csvText() }), 'Tableau exporté'); }
  async function pdf() { done(await native.exportPdf({ name: title(), html: pdfHTML(), size: 'A4', landscape: false }), 'PDF exporté'); }
  return { open, compute, csvText, pdfHTML, set };
})();
