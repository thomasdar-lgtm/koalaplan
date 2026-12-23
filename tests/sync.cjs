// Synchro entre deux appareils, avec l'émulateur Firebase (auth 9099, firestore 8080).
// usage : firebase emulators:exec --project koalaplan-d7e4b "node tests/sync.cjs <exécutable> [appli]"
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kps-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;const err=[];
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};const wait=ms=>new Promise(r=>setTimeout(r,ms));
const signUp=(email,password)=>fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})}).then(r=>r.json());
async function device(n){
  const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud'+n)],timeout:60000});
  const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(20000);p.on('pageerror',e=>err.push(n+': '+e.message));
  await p.waitForTimeout(600);await p.evaluate("localStorage.setItem('kpEmu','1')");await p.reload();await p.waitForTimeout(1200);
  return {a,p,ev:f=>p.evaluate(f)};
}
async function login(d,pw){await d.p.click('#sync');await d.p.fill('.sdlg input[name=p]',pw);await d.p.click('.sdlg button[type=submit]');await d.p.waitForTimeout(1500)}
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await wait(300)}return false};
(async()=>{
  await signUp('thomas.darregert@gmail.com','koala-test-123');await signUp('autre@example.com','koala-test-123');
  const A=await device('A'),B=await device('B');
  ok('pastille « Synchro » avant connexion',(await A.p.textContent('#sync')).includes('Synchro'));
  await login(A,'mauvais');ok('mot de passe faux refusé',(await A.p.textContent('.sdlg .err')).includes('incorrect'),await A.p.textContent('.sdlg .err'));await A.p.click('.sdlg [data-a=no]');
  await login(A,'koala-test-123');ok('connexion PC',await A.ev('Sync.on'));
  await A.p.click('#ex');await A.p.waitForTimeout(400);await A.p.keyboard.press('Control+s');
  ok('enregistré sans fenêtre de fichier',await until(()=>A.ev("Sync.plans.length===1&&!dirty")),await A.ev("$('#toast').textContent"));
  ok('annonce après réception',await until(async()=>(await A.ev("$('#toast').textContent"))==='Plan enregistré et synchronisé'));await A.p.click('#sync');ok('fenêtre : 1 plan',/1 plan synchronisé/.test(await A.p.textContent('.sdlg'))&&/ouvert est synchronisé/.test(await A.p.textContent('.sdlg')));await A.p.click('.sdlg [data-a=no]');
  ok('pastille Synchronisé',await until(async()=>(await A.p.textContent('#sync')).includes('Synchronisé')));
  await login(B,'koala-test-123');await B.p.click('#open');await B.p.waitForSelector('.home .cloud [data-o]');await B.p.screenshot({path:path.join(SHOT,'sync-mes-plans.png')});
  await B.p.click('.home .cloud [data-o]');await B.p.waitForTimeout(400);
  const nA=await A.ev('JSON.stringify([doc.name,doc.walls.length,doc.items.length,geo().rooms.length])');ok('plan ouvert sur l’autre appareil',await B.ev('JSON.stringify([doc.name,doc.walls.length,doc.items.length,geo().rooms.length])')===nA,nA);
  await B.ev("doc.items.push({id:nid(),type:'plante',x:300,y:300,w:55,h:55,rot:0,flip:false,label:''});commit()");
  ok('modification reçue automatiquement',await until(()=>A.ev('doc.items.length')).then(()=>until(async()=>(await A.ev('doc.items.length'))===(await B.ev('doc.items.length')))),await A.ev("$('#toast').textContent"));
  ok('pas de renvoi en boucle',await (async()=>{const a=await A.ev('Sync.plans[0].updated');await wait(4000);return a===await A.ev('Sync.plans[0].updated')})());
  await A.ev("doc.name='Maison test';commit()");ok('renommage synchronisé',await until(()=>B.ev("Sync.plans[0]&&Sync.plans[0].name==='Maison test'")));
  // nouvel écran sur B, puis suppression depuis la liste
  await B.p.click('#new');await B.p.waitForTimeout(200);await B.p.click('#open');await B.p.click('.home .cloud [data-x]');await B.p.click('.sdlg [data-a=ok]');await B.p.waitForTimeout(200);await B.p.keyboard.press('Escape');await B.p.waitForTimeout(200);
  ok('suppression vue sur l’autre appareil',await until(()=>A.ev('Sync.plans.length===0')));
  // un autre compte ne voit rien
  await B.p.click('#sync');await B.p.click('.sdlg [data-a=out]');await B.p.waitForTimeout(500);await B.p.click('#sync');await B.p.fill('.sdlg input[name=m]','autre@example.com');await B.p.fill('.sdlg input[name=p]','koala-test-123');await B.p.click('.sdlg button[type=submit]');
  ok('un autre compte est refusé',await until(async()=>(await B.p.getAttribute('#sync','class')).includes('err')),await B.p.getAttribute('#sync','title'));
  await B.p.evaluate("example();save()");ok('refus expliqué, jamais « synchronisé »',await until(async()=>/refuse/.test(await B.ev("$('#toast').textContent"))),await B.ev("$('#toast').textContent"));await B.p.click('#sync');const D=await B.p.textContent('.sdlg');ok('la fenêtre donne la raison',/refuse/.test(D)&&/Réessayer/.test(D),D);await B.p.screenshot({path:path.join(SHOT,'sync-refus.png')});await B.p.click('.sdlg [data-a=no]');
  // redémarrage : toujours connecté
  await A.a.close();const A2=await device('A');ok('toujours connecté après redémarrage',await until(()=>A2.ev('Sync.on')));
  // plans enregistrés mais jamais arrivés dans Firebase : ils partent seuls au démarrage
  const parti=n=>until(()=>A2.ev(`Sync.plans.some(p=>p.name==='${n}')&&!Sync.pending`)),reprise=async(n,s)=>{await A2.ev(`example();doc.name='${n}';${s};setDirty(false);autosave()`);await A2.p.reload();await A2.p.waitForTimeout(1500)};
  await reprise('Avant connexion',"filePath='/tmp/Avant.koaplan'");ok('plan enregistré avant la connexion : envoyé tout seul',await parti('Avant connexion'));
  await reprise('Envoi perdu','doc.cloud=true');ok('envoi perdu : renvoyé tout seul',await parti('Envoi perdu'));
  ok('pastille verte une fois reçu',await until(async()=>(await A2.p.textContent('#sync')).includes('Synchronisé')));
  const n0=await A2.ev('Sync.plans.length');await A2.ev("Accueil.close();example();doc.name='Pas enregistré';commit()");await wait(2500);
  ok('plan non enregistré : pas envoyé, et la pastille le dit',await A2.ev('Sync.plans.length')===n0&&(await A2.p.textContent('#sync')).includes('Pas envoyé'),await A2.p.textContent('#sync'));
  await A2.p.click('#sync');await A2.p.screenshot({path:path.join(SHOT,'sync-pas-envoye.png')});await A2.p.click('.sdlg [data-a=env]');ok('bouton « Envoyer ce plan »',await parti('Pas enregistré'));
  await A2.ev("example();doc.name='Fichier bloqué';filePath='/dossier/absent/x.koaplan';save()");ok('fichier impossible à écrire : envoyé quand même',await parti('Fichier bloqué'));
  console.log('erreurs',err);await A2.a.close();await B.a.close();process.exit(bad||err.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
