'use strict';
// Pont vers l'appli Android (objet KP fourni par Kotlin), avec la même interface que la version Windows.
(() => {
  if (window.native || !window.KP) return;
  const K = window.KP, subs = {}, waiting = {};
  window.__kp = { emit(type, d) { for (const f of subs[type] || []) f(d); const w = waiting[type]; if (w) { delete waiting[type]; w(d); } } };
  const on = (t, f) => (subs[t] = subs[t] || []).push(f), next = t => new Promise(r => { waiting[t] = r; });
  const J = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const safe = n => String(n || 'Plan').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Plan';
  const uniq = n => { let f = safe(n) + '.koaplan', i = 2; while (K.exists(f)) f = safe(n) + ' ' + i++ + '.koaplan'; return f; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  const st = document.createElement('style');
  st.textContent = `.kpdlg{position:fixed;inset:0;z-index:50;background:#00071acc;display:grid;place-items:center;padding:16px}.kpdlg>div{width:min(460px,100%);max-height:86vh;display:flex;flex-direction:column;background:#0b1530;border:1px solid #24315a;border-radius:16px;padding:18px;box-shadow:0 20px 50px #000a}
.kpdlg h2{font:700 19px Raleway,sans-serif;margin:0 0 12px}.kpdlg p{color:#9eabc9;margin:0 0 16px;line-height:1.45}.kpdlg ul{list-style:none;margin:0 0 12px;padding:0;overflow:auto}.kpdlg li{display:flex;align-items:center;gap:6px;border-bottom:1px solid #24315a}
.kpdlg li button.o{flex:1;text-align:left;padding:13px 6px;min-height:52px}.kpdlg li small{display:block;color:#9eabc9;font-size:12px;margin-top:2px}.kpdlg li button.x{width:44px;height:44px;border-radius:10px;color:#ff8f91;font-size:18px}.kpdlg li button.x:hover{background:#18244a}
.kpdlg .r{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.kpdlg .r button{min-height:44px;padding:0 16px;border-radius:10px;background:#18244a;font-weight:600}.kpdlg .r button.y{background:#ffcb05;color:#00071a}.kpdlg .e{color:#9eabc9;padding:18px 4px}`;
  document.head.append(st);
  // petite fenêtre dans l'appli ; se ferme sur Annuler, sur le fond ou avec le bouton retour
  function dialog(html, setup) {
    return new Promise(done => {
      const d = document.createElement('div'); d.className = 'kpdlg'; d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; document.body.append(d);
      const end = v => { d.remove(); done(v); }; d.addEventListener('cancel', () => end(null)); d.addEventListener('click', e => { if (e.target === d) end(null); }); setup(d, end);
    });
  }
  function library() {
    const draw = () => { const L = J(K.list()) || []; return L.length ? L.map(p => `<li><button class="o" data-n="${esc(p.name)}">${esc(p.name.replace(/\.koaplan$/i, ''))}<small>${new Date(p.time).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</small></button><button class="x" data-x="${esc(p.name)}" aria-label="Supprimer ${esc(p.name)}">✕</button></li>`).join('') : '<li class="e">Aucun plan enregistré pour l’instant.</li>'; };
    return dialog(`<h2>Mes plans</h2><ul>${draw()}</ul><div class="r"><button data-a="imp">Importer un fichier</button><button data-a="no">Annuler</button></div><input type="file" accept=".koaplan,application/json,application/octet-stream,text/plain" hidden>`, (d, end) => {
      const inp = d.querySelector('input');
      d.addEventListener('click', async e => {
        const o = e.target.closest('[data-n]'), x = e.target.closest('[data-x]'), a = e.target.closest('[data-a]');
        if (o) end({ path: o.dataset.n, data: K.read(o.dataset.n) });
        if (x && await dialog(`<h2>Supprimer ce plan ?</h2><p>${esc(x.dataset.x.replace(/\.koaplan$/i, ''))} sera effacé de ce téléphone.</p><div class="r"><button data-a="no">Annuler</button><button class="y" data-a="ok">Supprimer</button></div>`, (q, fin) => q.addEventListener('click', e2 => { const b = e2.target.closest('[data-a]'); if (b) fin(b.dataset.a === 'ok'); }))) { K.remove(x.dataset.x); d.querySelector('ul').innerHTML = draw(); }
        if (a && a.dataset.a === 'no') end(null); if (a && a.dataset.a === 'imp') inp.click();
      });
      inp.addEventListener('change', async () => { const f = inp.files[0]; if (!f) return; end({ path: uniq(f.name.replace(/\.[^.]*$/, '')), data: await f.text() }); });
    });
  }
  window.native = {
    platform: 'android', setTitle() {},
    async initialFile() { const f = J(K.initialFile()); return f && { path: uniq(String(f.path || 'Plan').replace(/\.[^.]*$/, '')), data: f.data }; },
    open: library,
    async save({ path, name, data }) { const n = path && K.exists(path) ? path : uniq(name), e = K.write(n, data); return e ? { error: e } : { path: n }; },
    confirmUnsaved: () => dialog('<h2>Plan modifié</h2><p>Enregistrer les modifications du plan en cours ?</p><div class="r"><button data-a="cancel">Annuler</button><button data-a="discard">Ne pas enregistrer</button><button class="y" data-a="save">Enregistrer</button></div>', (d, end) => d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a); })).then(v => v || 'cancel'),
    async exportPng({ name, bytes }) { const e = K.exportFile(safe(name) + '.png', b64(bytes), 'image/png'); return e ? { error: e } : { msg: 'Image enregistrée dans Téléchargements › Koalaplan' }; },
    async exportCsv({ name, text }) { const e = K.exportFile(safe(name) + '.csv', b64(new TextEncoder().encode(text)), 'text/csv'); return e ? { error: e } : { msg: 'Tableau enregistré dans Téléchargements › Koalaplan' }; },
    async exportPdf({ name, html, size, landscape }) { K.printPdf(safe(name), html, size, !!landscape); return null; },
    checkUpdate() { const p = next('update'); K.checkUpdate(); return p; }, installUpdate() { K.installUpdate(); },
    onUpdate: f => on('update', f), onOpenExternal: f => on('open', x => f({ path: uniq(String(x.path || 'Plan').replace(/\.[^.]*$/, '')), data: x.data }))
  };
})();
