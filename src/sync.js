'use strict';
// Synchro des plans entre le PC et les appareils Android (Firebase, compte de Thomas).
// Un plan est synchronisé dès son premier enregistrement ; ses modifications partent ensuite seules.
const Sync = (() => {
  const CFG = { apiKey: 'AIzaSyBicPAoUdgBNfmU2zKG1gyhdV2FiHGf5BA', authDomain: 'koalaplan-d7e4b.firebaseapp.com', projectId: 'koalaplan-d7e4b', storageBucket: 'koalaplan-d7e4b.firebasestorage.app', messagingSenderId: '164326446447', appId: '1:164326446447:web:a3c2b4590d807d023c849a' };
  const MAIL = 'thomas.darregert@gmail.com', q = s => document.querySelector(s);
  let seen = 0;
let auth = null, db = null, user = null, online = navigator.onLine, timer = 0, sent = '', annonce = false, started = false, essaye = '';
  // srv : plans connus de Firebase. file : envois à faire, gardés sur l'appareil jusqu'à la réponse de Firebase.
  let srv = new Map(), file = {}, serveur = false, lit = false, envoi = false, refus = '', failed = '', dernier = 0, lu = 0, relance = 0, veille = 0;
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
  const words = e => {
    const c = String((e && e.code) || ''), m = String((e && e.message) || ''); return /invalid-credential|wrong-password|user-not-found|invalid-email/.test(c) ? 'E-mail ou mot de passe incorrect' : /too-many/.test(c) ? 'Trop d’essais, réessaie dans quelques minutes' : /permission/.test(c) ? 'Firebase refuse l’accès à la base (règles à publier)' : c === 'not-found' ? 'La base Firestore n’existe pas' : /exhausted/.test(c) ? 'Limite gratuite de Firebase atteinte pour aujourd’hui' : c === 'muet' ? 'Firebase ne répond pas' : /network/.test(c) || (c === 'unknown' && /undefined|fetch/i.test(m)) || /failed to fetch/i.test(m) ? (navigator.onLine ? 'Firebase injoignable (connexion, antivirus ou pare-feu)' : 'Pas de connexion internet') : 'Erreur ' + [c, m].filter(Boolean).join(' : ').slice(0, 220);
  };
  // une réponse obligatoire en 20 secondes : jamais d'attente sans fin
  const limite = p => { let t; return Promise.race([p, new Promise((_, non) => { t = setTimeout(() => non({ code: 'muet' }), 20000); })]).finally(() => clearTimeout(t)); };
  const lire = k => { try { return JSON.parse(localStorage.getItem(k + ':' + user.uid)) || null; } catch (e) { return null; } };
  const ranger = (k, v) => { try { localStorage.setItem(k + ':' + user.uid, JSON.stringify(v)); } catch (e) { console.warn('rangement local', e); } };

  function init() {
    if (started || !window.FB) return; started = true;
    try {
      const app = FB.initializeApp(CFG);
      auth = FB.initializeAuth(app, { persistence: [FB.indexedDBLocalPersistence, FB.browserLocalPersistence] });
      db = FB.initializeFirestore(app, {});
      let emu = false; try { emu = localStorage.getItem('kpEmu') === '1'; } catch (e) { /* stockage indisponible */ }
      if (emu) { FB.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); FB.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
      FB.onAuthStateChanged(auth, u => { user = u; demarrer(); });
    } catch (e) { console.warn(e); auth = null; badge(); }
    addEventListener('online', () => { online = true; badge(); actualiser(); }); addEventListener('focus', () => { if (user && Date.now() - lu > 5000) recevoir(true); }); addEventListener('offline', () => { online = false; badge(); });
    badge();
  }
  /* ---------- Échanges avec Firebase ---------- */
  function demarrer() {
    clearTimeout(relance); clearInterval(veille); srv = new Map(); file = {}; serveur = false; refus = failed = sent = essaye = ''; seen = 0;
    if (user) {
      for (const p of lire('kpPlans') || []) srv.set(p.id, p); file = lire('kpEnvoi') || {}; // dernier état connu, utile hors ligne
      veille = setInterval(() => { if (!document.hidden) recevoir(); }, 10000); actualiser(true);
    }
    badge(); Accueil.plansChanged();
  }
  async function actualiser(tout) { await envoyer(); await recevoir(tout); }
  async function recevoir(tout) {
    if (!user || lit) return; lit = true; const u = user, t0 = Date.now();
    try {
      const col = FB.collection(db, 'plans'); let last = 0; for (const p of srv.values()) last = Math.max(last, p.updated || 0); tout = tout || !serveur;
      const snap = await limite(FB.getDocs(tout ? col : FB.query(col, FB.where('updated', '>', last - 300000)))); if (user !== u) return;
      online = true; const vus = snap.docs.map(d => ({ ...d.data(), id: d.id })), neufs = vus.filter(p => { const a = srv.get(p.id); return !serveur || !a || a.updated !== p.updated; });
      if (tout) srv = new Map([...srv].filter(([, p]) => p.recu > t0)); for (const p of vus) { const a = srv.get(p.id); if (!(a && a.recu > t0)) srv.set(p.id, p); } // un envoi reçu pendant la lecture reste le plus récent
      serveur = true; lu = Date.now(); refus = '';
      if (neufs.length || tout) ranger('kpPlans', [...srv.values()]);
      const r = neufs.find(p => p.id === doc.id); if (r && !file[r.id]) remote(r);
      check(); if (neufs.length || tout) Accueil.plansChanged(); if (Object.keys(file).length) envoyer();
    } catch (e) { if (user === u) { console.warn(e); refus = words(e); badge(); } } finally { lit = false; if (user !== u) recevoir(true); }
  }
  async function envoyer() {
    if (!user || envoi) return; envoi = true; const u = user; clearTimeout(relance); badge();
    try {
      for (let id; user === u && (id = Object.keys(file)[0]);) {
        const v = file[id]; await limite(FB.setDoc(FB.doc(db, 'plans', id), v)); if (user !== u) return;
        online = true; srv.set(id, { ...v, id, recu: Date.now() }); if (file[id] === v) delete file[id]; ranger('kpEnvoi', file); ranger('kpPlans', [...srv.values()]); failed = ''; dernier = Date.now();
        if (id === doc.id) { seen = Math.max(seen, v.updated); if (annonce && !file[id]) { toast('Plan enregistré et synchronisé'); annonce = false; } } Accueil.plansChanged();
      }
    } catch (e) {
      if (user === u) { console.warn(e); const m = words(e); if (annonce || m !== failed) toast('Synchro impossible : ' + m); failed = m; annonce = false; relance = setTimeout(envoyer, 30000); }
    } finally { envoi = false; badge(); if (user !== u) envoyer(); }
  }
  const mettre = (id, v) => { delete file[id]; file[id] = v; ranger('kpEnvoi', file); return envoyer(); };
  // plans visibles : ceux de Firebase, plus ceux en attente d'envoi
  const liste = () => { const m = new Map(srv); for (const id in file) m.set(id, { ...file[id], id }); return [...m.values()].filter(p => !p.deleted && typeof p.data === 'string').sort((a, b) => b.updated - a.updated); };
  const vide = () => !(doc.lv || doc.walls.length || doc.items.length || doc.texts.length || doc.dims.length), envoye = () => { const p = srv.get(doc.id); return !!doc.cloud && !!p && !p.deleted && !file[doc.id]; };
  // le plan ouvert est enregistré mais absent de Firebase (enregistré avant la connexion, ou envoi refusé un autre jour) : l'envoyer, une seule fois par connexion
  function check() {
    if (user && serveur && !refus && !vide() && !srv.has(doc.id) && !file[doc.id] && essaye !== doc.id && (doc.cloud || filePath && !dirty)) {
      essaye = doc.id; if (!doc.cloud) { doc.cloud = true; lastSnap = JSON.stringify(doc); autosave(); } sent = ''; push(true, true);
    }
    badge();
  }
  // le plan ouvert a été modifié sur un autre appareil
  function remote(r) {
    if (!doc.cloud || !r || r.deleted || !(r.updated > seen)) return; seen = r.updated;
    if (r.data === sent || r.data === JSON.stringify({ app: 'koalaplan', ...doc })) return;
    if (sent ? dirtySince() : dirty) { toast('Ce plan a aussi été modifié sur un autre appareil : ta version sera gardée'); return; }
    try { const d = sanitize(JSON.parse(r.data)); d.id = doc.id; d.cloud = true; loadDoc(d, filePath, false); sent = JSON.stringify({ app: 'koalaplan', ...doc }); toast('Plan mis à jour depuis ' + (r.device === 'android' ? 'le téléphone' : 'le PC')); } catch (e) { console.warn(e); }
  }
  const dirtySince = () => !!doc.cloud && JSON.stringify({ app: 'koalaplan', ...doc }) !== sent;
  // dire : prévenir quand Firebase a vraiment reçu le plan
  function push(now, dire) {
    annonce = annonce || !!dire;
    clearTimeout(timer); if (!user || !doc.cloud) return; if (!goodId(doc.id)) { doc.id = newId(); lastSnap = JSON.stringify(doc); autosave(); }
    timer = setTimeout(() => {
      if (!user || !doc.cloud) return; const data = JSON.stringify({ app: 'koalaplan', ...doc });
      if (data === sent && envoye()) { if (annonce) toast('Plan enregistré et synchronisé'); annonce = false; badge(); return; }
      sent = data; mettre(doc.id, { name: doc.name, data, updated: Date.now(), device: window.native && native.platform === 'android' ? 'android' : 'pc' });
    }, now ? 0 : 1500);
  }
  const changed = () => push(false);
  function badge() {
    const pending = Object.keys(file).length > 0;
    const b = q('#sync'); if (!b) return; let c = '', t = 'Synchro', tip = 'Se connecter pour synchroniser les plans entre le PC et le téléphone';
    if (!auth) { c = 'err'; t = 'Synchro'; tip = 'Synchro indisponible'; }
    else if (user) { if (online && (refus || failed)) { c = 'err'; t = 'Erreur'; tip = failed || refus; } else if (!online) { c = 'wait'; t = 'Hors ligne'; tip = 'Les changements partiront au retour de la connexion'; } else if (pending) { c = 'wait'; t = 'Envoi…'; tip = 'Envoi en cours'; } else if (!serveur) { c = 'wait'; t = 'Connexion…'; tip = 'Connexion à Firebase en cours'; } else if (!vide() && !envoye()) { c = 'wait'; t = 'Pas envoyé'; tip = 'Ce plan est seulement sur cet appareil : clique sur Enregistrer'; } else { c = 'ok'; t = 'Synchronisé'; tip = doc.cloud ? 'Ce plan est synchronisé' : 'Connecté : enregistre ce plan pour le synchroniser'; } }
    b.className = 'h ' + c; b.querySelector('span').textContent = t; b.title = tip;
  }
  /* ---------- Connexion ---------- */
  function account() {
    if (!auth) { toast('Synchro indisponible sur cet appareil'); return; }
    if (user) {
      const e = online ? failed || refus : '', n = [...srv.values()].filter(p => !p.deleted && !file[p.id]).length, pending = Object.keys(file).length > 0, sur = window.native && native.platform === 'android' ? 'cet appareil' : 'ce PC', etat = e ? '' : !online ? 'Pas de connexion internet : tes changements partiront à son retour.' : pending ? 'Envoi en cours…' : !serveur ? 'Connexion à Firebase en cours…' : vide() ? 'Aucun plan ouvert.' : envoye() ? 'Le plan ouvert est synchronisé.' : 'Le plan ouvert est seulement sur ' + sur + '.', aEnvoyer = !e && online && !pending && serveur && !vide() && !envoye();
      return dialog(`<h2>Synchro</h2><p>Connecté avec ${esc(user.email)}.</p>` + (e ? `<p class="err">${esc(e)}</p><p>${/refuse/.test(e) ? 'Dans Firebase, menu « Databases & Storage » (Bases de données et stockage), puis « Firestore », onglet « Rules » (Règles) : colle les règles et publie. Tes plans restent sur ' + sur + ' en attendant.' : /n’existe pas/.test(e) ? 'Dans Firebase, menu « Databases & Storage » (Bases de données et stockage), puis « Firestore », bouton « Create database » (Créer une base de données). Tes plans restent sur ' + sur + ' en attendant.' : 'Tes plans restent sur ' + sur + ' en attendant.'}</p>` : `<p><b>${n} plan${n > 1 ? 's' : ''} synchronisé${n > 1 ? 's' : ''}</b><br>${etat}${dernier ? '<br>Dernier envoi reçu par Firebase à ' + new Date(dernier).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '.' : ''}</p><p>Sur un autre appareil : connecte-toi avec le même compte, puis touche « Ouvrir ».</p>`) + `<div class="r"><button data-a="out">Se déconnecter</button>${e ? '<button data-a="re">Réessayer</button>' : ''}<button class="${aEnvoyer ? '' : 'y'}" data-a="no">Fermer</button>${aEnvoyer ? '<button class="y" data-a="env">Envoyer ce plan</button>' : ''}</div>`, (d, end) => d.addEventListener('click', async ev => { const b = ev.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'out') { await FB.signOut(auth); toast('Déconnecté'); } if (b.dataset.a === 'env') save(); if (b.dataset.a === 're') { failed = refus = ''; toast('Nouvel essai…'); annonce = !!file[doc.id]; actualiser(true); } end(); }));
    }
    return dialog(`<h2>Synchroniser mes plans</h2><p>Connecte-toi une fois sur chaque appareil : tes plans enregistrés seront les mêmes sur le PC, le téléphone et la tablette.</p><form><label>E-mail<input name="m" type="email" autocomplete="username" value="${MAIL}"></label><label>Mot de passe<input name="p" type="password" autocomplete="current-password"></label><p class="err" aria-live="polite"></p><div class="r"><button type="button" data-a="no">Annuler</button><button class="y" type="submit">Se connecter</button></div></form>`, (d, end) => {
      const f = d.querySelector('form'), er = d.querySelector('.err'); setTimeout(() => f.p.focus(), 50);
      d.querySelector('[data-a=no]').onclick = () => end();
      f.onsubmit = async e => { e.preventDefault(); er.textContent = 'Connexion…'; try { await FB.signInWithEmailAndPassword(auth, f.m.value.trim(), f.p.value); end(); toast('Connecté : enregistre un plan pour le synchroniser'); } catch (x) { er.textContent = words(x); } };
    });
  }
  const remove = id => mettre(id, { deleted: true, updated: Date.now() });
  function opened(p) { seen = p.updated || 0; sent = JSON.stringify({ app: 'koalaplan', ...doc }); }
  return { init, check, account, remove, push, changed, opened, get on() { return !!user; }, get plans() { return liste(); }, get pending() { return Object.keys(file).length > 0; } };
})();
