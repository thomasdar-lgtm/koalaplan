/* Accueil : galerie des plans (synchronisés, fichiers récents du PC, plans rangés sur le téléphone) avec vignettes. */
const Accueil = (() => {
  let el = null, L = [], turn = 0, starting = true; const thumbs = new Map();
  const android = () => !!window.native && native.platform === 'android', full = d => !!(d.lv || d.walls.length || d.items.length || d.texts.length || d.dims.length);
  const when = t => { const d = new Date(t), j = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return j === 0 ? `aujourd’hui à ${h}` : j === 1 ? `hier à ${h}` : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  // dessine un plan sans toucher à celui qui est ouvert
  function preview(d) {
    const keep = doc; doc = d; cache0();
    try {
      return withLevel(0, () => {
        const n = levels().length; let area = 0; for (let i = 0; i < n; i++) area += withLevel(i, () => geo().rooms.reduce((s, r) => s + r.area, 0));
        const b = bounds(false); if (!b) return { area, n, src: '' };
        let w = b.w + 60, h = b.h + 60; if (w / h < 1.5) w = h * 1.5; else h = w / 1.5; const x = b.x + b.w / 2 - w / 2, y = b.y + b.h / 2 - h / 2;
        return { area, n, src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="${x} ${y} ${w} ${h}">${Styles.sheet(styleKey(), x, y, w, h)}${sheetSVG(false)}</svg>`) };
      });
    } finally { doc = keep; cache0(); }
  }
  const cache0 = () => resetGeo();
  async function gather() {
    const cloud = Sync.on ? Sync.plans.map(p => ({ k: 'c:' + p.id, src: 'cloud', id: p.id, name: p.name || 'Plan', time: p.updated, data: p.data, from: p.device === 'android' ? 'téléphone' : 'PC', p })) : [];
    let files = []; try { const r = await native.recents(); if (Array.isArray(r)) files = r; } catch (e) { console.warn(e); }
    files = files.map(f => { let id = ''; try { id = JSON.parse(f.data).id; if (!goodId(id)) id = fileId(f.path); } catch (e) { /* vignette vide */ } return { k: 'f:' + f.path, src: 'file', id, path: f.path, name: base(f.path), time: f.time, data: f.data, from: android() ? 'cet appareil' : 'fichier' }; });
    files = files.filter(f => f.path !== filePath && !cloud.some(c => c.id === f.id && c.name === f.name)); const cur = full(doc);
    return [...(cur ? [{ k: 'cur', src: 'cur', id: doc.id, name: doc.name, d: doc }] : []), ...[...cloud.filter(c => !(cur && doc.cloud && c.id === doc.id)), ...files].sort((a, b) => b.time - a.time)];
  }
  const card = (e, i) => `<article class="${e.src}"><button class="o" data-o="${i}"><span class="im"><img alt="" hidden></span><b>${esc(e.name)}</b><small>${e.src === 'cur' ? (dirty ? 'Ouvert, pas encore enregistré' : 'Ouvert') : `${when(e.time)} · ${e.from}`}</small><small class="m"></small></button><div class="ac"><button data-d="${i}" title="Dupliquer" aria-label="Dupliquer ${esc(e.name)}"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button>${e.src === 'cur' && !doc.cloud ? '' : `<button data-x="${i}" title="${e.src === 'file' && !android() ? 'Retirer de la liste' : 'Supprimer'}" aria-label="${e.src === 'file' && !android() ? 'Retirer de la liste' : 'Supprimer'} ${esc(e.name)}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button>`}</div></article>`;
  async function draw() {
    const t = ++turn, l = await gather(); if (!el || t !== turn) return; L = l;
    el.querySelector('.gr').innerHTML = `<article class="nw"><button class="o" data-h="new"><span class="im"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><b>Nouveau plan</b><small>Partir d’une page blanche</small></button></article>` + L.map(card).join('');
    el.querySelector('.no').hidden = L.length > 0;
    for (let i = 0; i < L.length; i++) { // vignettes une par une, sans bloquer l'écran
      const e = L[i], key = e.k + e.time; let v = e.src === 'cur' ? null : thumbs.get(key);
      if (!v) { await new Promise(r => setTimeout(r)); if (!el || t !== turn) return; try { v = preview(e.d ? sanitize(JSON.parse(JSON.stringify(e.d))) : sanitize(JSON.parse(e.data))); } catch (x) { v = { bad: true }; } if (e.src !== 'cur') thumbs.set(key, v); }
      const a = el.querySelector(`[data-o="${i}"]`); if (!a) return; if (v.src) { const im = a.querySelector('img'); im.src = v.src; im.hidden = false; }
      a.querySelector('.m').textContent = v.bad ? 'Plan illisible' : [v.area ? m2(v.area) : '', v.n > 1 ? v.n + ' niveaux' : ''].filter(Boolean).join(' · ');
    }
  }
  const pref = () => { try { return localStorage.getItem('kp-accueil') !== '0'; } catch (e) { return true; } };
  function open() {
    if (el) return; starting = false; if (View3D.opened) View3D.close(); cancelDraw(); closeMenu(); if (tool !== 'select') setTool('select');
    el = document.createElement('div'); el.className = 'home kpdlg'; el.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Mes plans"><div class="tp"><img src="icon.png" alt=""><h2>Mes plans</h2><button class="h" data-h="file">${android() ? 'Importer un fichier' : 'Ouvrir un fichier'}</button><button class="h ic" data-h="close" aria-label="Fermer">✕</button></div><div class="gr"></div><p class="no" hidden>Tes plans enregistrés apparaîtront ici. <button class="lk" data-h="ex">Voir un exemple</button></p><label class="ck"><input type="checkbox" ${pref() ? 'checked' : ''}>Afficher au lancement</label></div>`;
    document.body.append(el); el.addEventListener('cancel', close); window.addEventListener('keydown', key, true);
    el.addEventListener('change', e => { if (e.target.type === 'checkbox') try { localStorage.setItem('kp-accueil', e.target.checked ? '1' : '0'); } catch (x) { /* pour cette fois */ } });
    el.addEventListener('click', click); draw(); const b = el.querySelector('[data-h=close]'); b.focus({ preventScroll: true });
  }
  function close() { if (!el) return; el.remove(); el = null; turn++; window.removeEventListener('keydown', key, true); render(); }
  function key(e) { if (e.key === 'Escape') { const o = [...document.querySelectorAll('.kpdlg:not(.home)')].pop(); if (o) o.dispatchEvent(new Event('cancel')); else close(); } e.stopPropagation(); }
  async function click(ev) {
    const b = ev.target.closest('button'); if (!b) return; const h = b.dataset.h;
    if (h === 'close') return close();
    if (h === 'new') { if (await okToLeave()) { loadDoc(blank()); close(); } return; }
    if (h === 'ex') { if (await okToLeave()) { example(); close(); } return; }
    if (h === 'file') { if (await okToLeave()) { const f = await native.open(); if (f && f.error) toast(f.error); else if (f && openData(f)) close(); } return; }
    if (b.dataset.o) { const e = L[+b.dataset.o]; if (e.src === 'cur') return close(); if (!await okToLeave()) return; if (e.src === 'cloud' ? openCloud(e.p) : openData({ path: e.path, data: e.data })) close(); return; }
    if (b.dataset.d) { const e = L[+b.dataset.d]; let d; try { d = sanitize(JSON.parse(e.d ? JSON.stringify(e.d) : e.data)); } catch (x) { toast('Plan illisible'); return; } if (!await okToLeave()) return; d.id = blank().id; delete d.cloud; d.name = e.name + ' (copie)'; loadDoc(d, null, true); close(); toast('Copie ouverte : enregistre-la pour la garder'); return; }
    if (b.dataset.x) { const e = L[+b.dataset.x], pc = e.src === 'file' && !android(); if (pc) { await native.forget(e.path); draw(); return; }
      if (!await ask('Supprimer ce plan ?', `${esc(e.name)} sera effacé ${e.src === 'file' ? 'de cet appareil' : 'de tous tes appareils'}.`, 'Supprimer')) return;
      if (e.src === 'file') { await native.forget(e.path); draw(); } else { Sync.remove(e.id); if (e.id === doc.id) { doc.cloud = false; lastSnap = JSON.stringify(doc); autosave(); } draw(); } }
  }
  // au lancement : seulement s'il y a un autre plan que celui déjà ouvert
  async function start() { if (!starting || !pref()) return; const l = await gather(); if (starting && !el && l.some(e => e.src !== 'cur')) open(); }
  function plansChanged() { if (el) draw(); else if (starting) start(); }
  for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, () => { starting = false; }, { once: true, capture: true }); setTimeout(() => { starting = false; }, 6000);
  return { open, close, start, plansChanged, skip: () => { starting = false; }, get opened() { return !!el; } };
})();
