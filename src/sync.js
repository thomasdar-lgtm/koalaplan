'use strict';
// Synchro des plans entre le PC et les appareils Android (Firebase, compte de Thomas).
// Un plan est synchronisé dès son premier enregistrement ; ses modifications partent ensuite seules.
const Sync = (() => {
  const CFG = { apiKey: 'AIzaSyBicPAoUdgBNfmU2zKG1gyhdV2FiHGf5BA', authDomain: 'koalaplan-d7e4b.firebaseapp.com', projectId: 'koalaplan-d7e4b', storageBucket: 'koalaplan-d7e4b.firebasestorage.app', messagingSenderId: '164326446447', appId: '1:164326446447:web:a3c2b4590d807d023c849a' };
  const MAIL = 'thomas.darregert@gmail.com', q = s => document.querySelector(s);
  let seen = 0;
  let auth = null, db = null, user = null, unsub = null, plans = [], pending = false, online = navigator.onLine, timer = 0, sent = '', failed = '', refus = '', bloque = 0, relance = 0, annonce = false, started = false, serveur = false, connus = new Set(), essaye = '', muet = 0;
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
  const words = e => { const c = (e && e.code) || ''; return /invalid-credential|wrong-password|user-not-found|invalid-email/.test(c) ? 'E-mail ou mot de passe incorrect' : /network/.test(c) ? 'Pas de connexion internet' : /too-many/.test(c) ? 'Trop d’essais, réessaie dans quelques minutes' : /permission/.test(c) ? 'Firebase refuse l’accès à la base (règles à publier)' : 'Erreur : ' + (c || (e && e.message) || 'inconnue'); };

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
    clearTimeout(relance); clearTimeout(muet); if (unsub) { unsub(); unsub = null; } plans = []; serveur = false; connus = new Set(); essaye = ''; if (!user) refus = failed = '';
    if (!user) return;
    muet = setTimeout(() => { if (user && !serveur && online && !refus) { failed = 'Firebase ne répond pas : la base Firestore existe-t-elle ?'; badge(); } }, 25000);
    unsub = FB.onSnapshot(FB.collection(db, 'plans'), { includeMetadataChanges: true }, snap => {
      serveur = serveur || !snap.metadata.fromCache; connus = new Set(snap.docs.map(d => d.id)); if (serveur) clearTimeout(muet);
      if (refus) { refus = failed = ''; push(true); } pending = snap.metadata.hasPendingWrites; clearTimeout(bloque); if (pending) bloque = setTimeout(() => { if (pending && online) { failed = 'Firebase ne répond pas : la base Firestore existe-t-elle ?'; badge(); } }, 25000); else if (serveur && /ne répond pas/.test(failed)) failed = '';
      plans = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !p.deleted && typeof p.data === 'string').sort((a, b) => b.updated - a.updated);
      for (const c of snap.docChanges()) if (c.type !== 'removed' && c.doc.id === doc.id && !c.doc.metadata.hasPendingWrites) remote(c.doc.data());
      check(); Accueil.plansChanged();
    }, e => { console.warn(e); unsub = null; if (refus !== words(e)) toast('Synchro : ' + words(e)); refus = words(e); badge(); clearTimeout(relance); relance = setTimeout(() => { if (user) listen(); }, 30000); });
  }
  const vide = () => !(doc.lv || doc.walls.length || doc.items.length || doc.texts.length || doc.dims.length), envoye = () => !!doc.cloud && plans.some(p => p.id === doc.id);
  // le plan ouvert est enregistré mais absent de Firebase (enregistré avant la connexion, ou envoi refusé un autre jour) : l'envoyer, une seule fois par connexion
  function check() {
    if (user && serveur && !refus && !vide() && !connus.has(doc.id) && essaye !== doc.id && (doc.cloud || filePath && !dirty)) {
      essaye = doc.id; if (!doc.cloud) { doc.cloud = true; lastSnap = JSON.stringify(doc); autosave(); } sent = ''; push(true, true);
    }
    badge();
  }
  // le plan ouvert a été modifié sur un autre appareil
  function remote(r) {
    if (!doc.cloud || !r || r.deleted || !(r.updated > seen)) return; seen = r.updated;
    if (r.data === sent || r.data === JSON.stringify({ app: 'koalaplan', ...doc })) return;
    if (dirtySince()) { toast('Ce plan a aussi été modifié sur un autre appareil : ta version sera gardée'); return; }
    try { const d = sanitize(JSON.parse(r.data)); d.id = doc.id; d.cloud = true; loadDoc(d, filePath, false); sent = JSON.stringify({ app: 'koalaplan', ...doc }); toast('Plan mis à jour depuis ' + (r.device === 'android' ? 'le téléphone' : 'le PC')); } catch (e) { console.warn(e); }
  }
  const dirtySince = () => !!doc.cloud && JSON.stringify({ app: 'koalaplan', ...doc }) !== sent;
  // dire : prévenir quand Firebase a vraiment reçu le plan
  function push(now, dire) {
    annonce = annonce || !!dire;
    clearTimeout(timer); if (!user || !doc.cloud || !doc.id) return;
    timer = setTimeout(() => {
      const data = JSON.stringify({ app: 'koalaplan', ...doc }); if (data === sent) { if (annonce && !refus && !failed) toast(pending ? 'Plan enregistré, envoi en cours…' : 'Plan enregistré et synchronisé'); annonce = false; return; } sent = data;
      FB.setDoc(FB.doc(db, 'plans', doc.id), { name: doc.name, data, updated: Date.now(), device: window.native && native.platform === 'android' ? 'android' : 'pc' }).then(() => { failed = ''; badge(); if (annonce) toast('Plan enregistré et synchronisé'); annonce = false; }).catch(e => { failed = words(e); sent = ''; annonce = false; badge(); toast('Synchro impossible : ' + failed); });
      badge();
    }, now ? 0 : 1500);
  }
  const changed = () => push(false);
  function badge(err) {
    const b = q('#sync'); if (!b) return; let c = '', t = 'Synchro', tip = 'Se connecter pour synchroniser les plans entre le PC et le téléphone';
    if (!auth) { c = 'err'; t = 'Synchro'; tip = 'Synchro indisponible'; }
    else if (user) { if (err || refus || failed) { c = 'err'; t = 'Erreur'; tip = refus || failed || 'Erreur de synchro'; } else if (!online) { c = 'wait'; t = 'Hors ligne'; tip = 'Les changements partiront au retour de la connexion'; } else if (pending) { c = 'wait'; t = 'Envoi…'; tip = 'Envoi en cours'; } else if (!serveur) { c = 'wait'; t = 'Connexion…'; tip = 'Connexion à Firebase en cours'; } else if (!vide() && !envoye()) { c = 'wait'; t = 'Pas envoyé'; tip = 'Ce plan est seulement sur cet appareil : clique sur Enregistrer'; } else { c = 'ok'; t = 'Synchronisé'; tip = doc.cloud ? 'Ce plan est synchronisé' : 'Connecté : enregistre ce plan pour le synchroniser'; } }
    b.className = 'h ' + c; b.querySelector('span').textContent = t; b.title = tip;
  }
  /* ---------- Connexion ---------- */
  function account() {
    if (!auth) { toast('Synchro indisponible sur cet appareil'); return; }
    if (user) {
      const e = refus || failed, n = plans.length, sur = window.native && native.platform === 'android' ? 'cet appareil' : 'ce PC', etat = e ? '' : !online ? 'Pas de connexion internet : tes changements partiront à son retour.' : pending ? 'Envoi en cours…' : !serveur ? 'Connexion à Firebase en cours…' : vide() ? 'Aucun plan ouvert.' : envoye() ? 'Le plan ouvert est synchronisé.' : 'Le plan ouvert est seulement sur ' + sur + '.', aEnvoyer = !e && online && !pending && serveur && !vide() && !envoye();
      return dialog(`<h2>Synchro</h2><p>Connecté avec ${esc(user.email)}.</p>` + (e ? `<p class="err">${esc(e)}</p><p>${/refuse/.test(e) ? 'Dans Firebase, menu « Databases & Storage » (Bases de données et stockage), puis « Firestore », onglet « Rules » (Règles) : colle les règles et publie. Tes plans restent sur ' + sur + ' en attendant.' : /existe-t-elle/.test(e) ? 'Dans Firebase, menu « Databases & Storage » (Bases de données et stockage), puis « Firestore », bouton « Create database » (Créer une base de données). Tes plans restent sur ' + sur + ' en attendant.' : 'Tes plans restent sur ' + sur + ' en attendant.'}</p>` : `<p><b>${n} plan${n > 1 ? 's' : ''} synchronisé${n > 1 ? 's' : ''}</b><br>${etat}</p><p>Sur un autre appareil : connecte-toi avec le même compte, puis touche « Ouvrir ».</p>`) + `<div class="r"><button data-a="out">Se déconnecter</button>${e ? '<button data-a="re">Réessayer</button>' : ''}<button class="${aEnvoyer ? '' : 'y'}" data-a="no">Fermer</button>${aEnvoyer ? '<button class="y" data-a="env">Envoyer ce plan</button>' : ''}</div>`, (d, end) => d.addEventListener('click', async ev => { const b = ev.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'out') { await FB.signOut(auth); toast('Déconnecté'); } if (b.dataset.a === 'env') save(); if (b.dataset.a === 're') { failed = ''; sent = ''; toast('Nouvel essai…'); listen(); push(true, true); } end(); }));
    }
    return dialog(`<h2>Synchroniser mes plans</h2><p>Connecte-toi une fois sur chaque appareil : tes plans enregistrés seront les mêmes sur le PC, le téléphone et la tablette.</p><form><label>E-mail<input name="m" type="email" autocomplete="username" value="${MAIL}"></label><label>Mot de passe<input name="p" type="password" autocomplete="current-password"></label><p class="err" aria-live="polite"></p><div class="r"><button type="button" data-a="no">Annuler</button><button class="y" type="submit">Se connecter</button></div></form>`, (d, end) => {
      const f = d.querySelector('form'), er = d.querySelector('.err'); setTimeout(() => f.p.focus(), 50);
      d.querySelector('[data-a=no]').onclick = () => end();
      f.onsubmit = async e => { e.preventDefault(); er.textContent = 'Connexion…'; try { await FB.signInWithEmailAndPassword(auth, f.m.value.trim(), f.p.value); end(); toast('Connecté : enregistre un plan pour le synchroniser'); } catch (x) { er.textContent = words(x); } };
    });
  }
  const remove = id => FB.setDoc(FB.doc(db, 'plans', id), { deleted: true, updated: Date.now() }).catch(err => toast('Suppression impossible : ' + words(err)));
  function opened(p) { seen = p.updated || 0; sent = JSON.stringify({ app: 'koalaplan', ...doc }); }
  return { init, check, account, remove, push, changed, opened, get on() { return !!user; }, get plans() { return plans; }, get pending() { return pending; } };
})();
