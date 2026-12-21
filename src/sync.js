'use strict';
// Synchro des plans entre le PC et les appareils Android (Firebase, compte de Thomas).
// Un plan est synchronisé dès son premier enregistrement ; ses modifications partent ensuite seules.
const Sync = (() => {
  const CFG = { apiKey: 'AIzaSyBicPAoUdgBNfmU2zKG1gyhdV2FiHGf5BA', authDomain: 'koalaplan-d7e4b.firebaseapp.com', projectId: 'koalaplan-d7e4b', storageBucket: 'koalaplan-d7e4b.firebasestorage.app', messagingSenderId: '164326446447', appId: '1:164326446447:web:a3c2b4590d807d023c849a' };
  const MAIL = 'thomas.darregert@gmail.com', q = s => document.querySelector(s);
  let seen = 0;
  let auth = null, db = null, user = null, unsub = null, plans = [], pending = false, online = navigator.onLine, timer = 0, sent = '', failed = '', started = false;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = document.createElement('style');
  st.textContent = `.sdlg{position:fixed;inset:0;z-index:50;background:#00071acc;display:grid;place-items:center;padding:16px}.sdlg>div{width:min(460px,100%);max-height:86vh;display:flex;flex-direction:column;background:#0b1530;border:1px solid #24315a;border-radius:16px;padding:18px;box-shadow:0 20px 50px #000a}
.sdlg h2{font:700 19px Raleway,sans-serif;margin:0 0 12px}.sdlg p{color:#9eabc9;margin:0 0 14px;line-height:1.45}.sdlg ul{list-style:none;margin:0 0 12px;padding:0;overflow:auto}.sdlg li{display:flex;align-items:center;gap:6px;border-bottom:1px solid #24315a}
.sdlg li button.o{flex:1;text-align:left;padding:12px 6px;min-height:52px}.sdlg li small{display:block;color:#9eabc9;font-size:12px;margin-top:2px}.sdlg li button.x{width:44px;height:44px;border-radius:10px;color:#ff8f91;font-size:18px}.sdlg li button.x:hover,.sdlg li button.o:hover{background:#18244a}
.sdlg .r{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.sdlg .r button{min-height:44px;padding:0 16px;border-radius:10px;background:#18244a;font-weight:600}.sdlg .r button.y{background:#ffcb05;color:#00071a}.sdlg .e{color:#9eabc9;padding:18px 4px}
.sdlg label{display:block;color:#9eabc9;margin:0 0 12px}.sdlg input{display:block;width:100%;margin-top:5px;background:#00071a;border:1px solid #24315a;border-radius:8px;padding:11px 12px;font-size:16px;color:#eef2fb;user-select:text}.sdlg .err{color:#ff8f91;min-height:1.2em;margin:-4px 0 10px}
#sync{display:flex;align-items:center;gap:6px}#sync i{width:9px;height:9px;border-radius:50%;background:#7e8aa8}#sync.ok i{background:#5ccf8a}#sync.wait i{background:#ffcb05}#sync.err i{background:#e5383b}
@media (max-width:700px){#sync span{display:none}#sync{padding:0 10px}}`;
  document.head.append(st);
  function dialog(html, setup) {
    return new Promise(done => {
      const d = document.createElement('div'); d.className = 'sdlg kpdlg'; d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; document.body.append(d);
      const end = v => { d.remove(); done(v); }; d.addEventListener('cancel', () => end(null)); d.addEventListener('click', e => { if (e.target === d) end(null); }); setup(d, end);
    });
  }
  const confirmBox = (t, p, yes) => dialog(`<h2>${t}</h2><p>${p}</p><div class="r"><button data-a="no">Annuler</button><button class="y" data-a="ok">${yes}</button></div>`, (d, end) => d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === 'ok'); }));
  const when = t => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  const words = e => { const c = (e && e.code) || ''; return /invalid-credential|wrong-password|user-not-found|invalid-email/.test(c) ? 'E-mail ou mot de passe incorrect' : /network/.test(c) ? 'Pas de connexion internet' : /too-many/.test(c) ? 'Trop d’essais, réessaie dans quelques minutes' : /permission/.test(c) ? 'Accès refusé par Firebase (règles de la base)' : 'Erreur : ' + (c || (e && e.message) || 'inconnue'); };

  function init() {
    if (started || !window.FB) return; started = true;
    try {
      const app = FB.initializeApp(CFG);
      auth = FB.initializeAuth(app, { persistence: [FB.indexedDBLocalPersistence, FB.browserLocalPersistence] });
      db = FB.initializeFirestore(app, { localCache: FB.persistentLocalCache() });
      let emu = false; try { emu = localStorage.getItem('kpEmu') === '1'; } catch (e) { /* stockage indisponible */ }
      if (emu) { FB.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); FB.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
      FB.onAuthStateChanged(auth, u => { user = u; listen(); badge(); });
    } catch (e) { console.warn(e); auth = null; badge(); }
    addEventListener('online', () => { online = true; badge(); changed(); }); addEventListener('offline', () => { online = false; badge(); });
    badge();
  }
  function listen() {
    if (unsub) { unsub(); unsub = null; } plans = [];
    if (!user) return;
    unsub = FB.onSnapshot(FB.collection(db, 'plans'), { includeMetadataChanges: true }, snap => {
      pending = snap.metadata.hasPendingWrites;
      plans = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !p.deleted && typeof p.data === 'string').sort((a, b) => b.updated - a.updated);
      for (const c of snap.docChanges()) if (c.type !== 'removed' && c.doc.id === doc.id && !c.doc.metadata.hasPendingWrites) remote(c.doc.data());
      badge(); refreshList();
    }, e => { console.warn(e); toast('Synchro : ' + words(e)); badge(true); });
  }
  // le plan ouvert a été modifié sur un autre appareil
  function remote(r) {
    if (!doc.cloud || !r || r.deleted || !(r.updated > seen)) return; seen = r.updated;
    if (r.data === sent || r.data === JSON.stringify({ app: 'koalaplan', ...doc })) return;
    if (dirtySince()) { toast('Ce plan a aussi été modifié sur un autre appareil : ta version sera gardée'); return; }
    try { const d = sanitize(JSON.parse(r.data)); d.id = doc.id; d.cloud = true; loadDoc(d, filePath, false); sent = JSON.stringify({ app: 'koalaplan', ...doc }); toast('Plan mis à jour depuis ' + (r.device === 'android' ? 'le téléphone' : 'le PC')); } catch (e) { console.warn(e); }
  }
  const dirtySince = () => !!doc.cloud && JSON.stringify({ app: 'koalaplan', ...doc }) !== sent;
  function push(now) {
    clearTimeout(timer); if (!user || !doc.cloud || !doc.id) return;
    timer = setTimeout(() => {
      const data = JSON.stringify({ app: 'koalaplan', ...doc }); if (data === sent) return; sent = data;
      FB.setDoc(FB.doc(db, 'plans', doc.id), { name: doc.name, data, updated: Date.now(), device: window.native && native.platform === 'android' ? 'android' : 'pc' }).then(() => { failed = ''; badge(); }).catch(e => { failed = words(e); sent = ''; badge(); toast('Synchro impossible : ' + failed); });
      badge();
    }, now ? 0 : 1500);
  }
  const changed = () => push(false);
  function badge(err) {
    const b = q('#sync'); if (!b) return; let c = '', t = 'Synchro', tip = 'Se connecter pour synchroniser les plans entre le PC et le téléphone';
    if (!auth) { c = 'err'; t = 'Synchro'; tip = 'Synchro indisponible'; }
    else if (user) { if (err || failed) { c = 'err'; t = 'Erreur'; tip = failed || 'Erreur de synchro'; } else if (!online) { c = 'wait'; t = 'Hors ligne'; tip = 'Les changements partiront au retour de la connexion'; } else if (pending) { c = 'wait'; t = 'Envoi…'; tip = 'Envoi en cours'; } else { c = 'ok'; t = 'Synchronisé'; tip = doc.cloud ? 'Ce plan est synchronisé' : 'Connecté : enregistre ce plan pour le synchroniser'; } }
    b.className = 'h ' + c; b.querySelector('span').textContent = t; b.title = tip;
  }
  /* ---------- Connexion ---------- */
  function account() {
    if (!auth) { toast('Synchro indisponible sur cet appareil'); return; }
    if (user) return dialog(`<h2>Synchro</h2><p>Connecté avec ${esc(user.email)}.<br>${plans.length} plan${plans.length > 1 ? 's' : ''} synchronisé${plans.length > 1 ? 's' : ''}. Un plan est synchronisé dès son premier enregistrement, puis à chaque modification.</p><div class="r"><button data-a="out">Se déconnecter</button><button class="y" data-a="no">Fermer</button></div>`, (d, end) => d.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'out') { await FB.signOut(auth); toast('Déconnecté'); } end(); }));
    return dialog(`<h2>Synchroniser mes plans</h2><p>Connecte-toi une fois sur chaque appareil : tes plans enregistrés seront les mêmes sur le PC, le téléphone et la tablette.</p><form><label>E-mail<input name="m" type="email" autocomplete="username" value="${MAIL}"></label><label>Mot de passe<input name="p" type="password" autocomplete="current-password"></label><p class="err" aria-live="polite"></p><div class="r"><button type="button" data-a="no">Annuler</button><button class="y" type="submit">Se connecter</button></div></form>`, (d, end) => {
      const f = d.querySelector('form'), er = d.querySelector('.err'); setTimeout(() => f.p.focus(), 50);
      d.querySelector('[data-a=no]').onclick = () => end();
      f.onsubmit = async e => { e.preventDefault(); er.textContent = 'Connexion…'; try { await FB.signInWithEmailAndPassword(auth, f.m.value.trim(), f.p.value); end(); toast('Connecté : enregistre un plan pour le synchroniser'); } catch (x) { er.textContent = words(x); } };
    });
  }
  /* ---------- Mes plans ---------- */
  let listEl = null;
  function rows() { return plans.length ? plans.map(p => `<li><button class="o" data-id="${esc(p.id)}">${esc(p.name || 'Plan')}${p.id === doc.id ? ' <small style="display:inline;color:#ffcb05">· ouvert</small>' : ''}<small>${when(p.updated)} · ${p.device === 'android' ? 'téléphone' : 'PC'}</small></button><button class="x" data-x="${esc(p.id)}" aria-label="Supprimer ${esc(p.name || 'Plan')}">✕</button></li>`).join('') : '<li class="e">Aucun plan synchronisé pour l’instant. Enregistre un plan pour le retrouver ici.</li>'; }
  function refreshList() { if (listEl && listEl.isConnected) listEl.innerHTML = rows(); }
  function library() {
    const local = window.native && native.platform === 'android' ? 'Plans du téléphone' : 'Ouvrir un fichier';
    return dialog(`<h2>Mes plans</h2><ul>${rows()}</ul><div class="r"><button data-a="file">${local}</button><button data-a="no">Annuler</button></div>`, (d, end) => {
      listEl = d.querySelector('ul');
      d.addEventListener('click', async e => {
        const o = e.target.closest('[data-id]'), x = e.target.closest('[data-x]'), a = e.target.closest('[data-a]');
        if (o) { const p = plans.find(z => z.id === o.dataset.id); if (p) end({ cloud: p }); }
        if (x) { const p = plans.find(z => z.id === x.dataset.x); if (p && await confirmBox('Supprimer ce plan ?', `${esc(p.name || 'Plan')} sera effacé de tous tes appareils.`, 'Supprimer')) { FB.setDoc(FB.doc(db, 'plans', p.id), { deleted: true, updated: Date.now() }).catch(err => toast('Suppression impossible : ' + words(err))); if (p.id === doc.id) { doc.cloud = false; lastSnap = JSON.stringify(doc); autosave(); } } }
        if (a) end(a.dataset.a === 'file' ? { file: true } : null);
      });
    });
  }
  function opened(p) { seen = p.updated || 0; sent = JSON.stringify({ app: 'koalaplan', ...doc }); }
  return { init, account, library, push, changed, opened, get on() { return !!user; }, get plans() { return plans; }, get pending() { return pending; } };
})();
