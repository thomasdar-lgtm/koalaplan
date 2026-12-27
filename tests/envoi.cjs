// Envoi des plans vers Firebase, avec un faux Firebase local dont on choisit les réponses (muet, refus, base absente, panne).
// usage : node tests/envoi.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kpe-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;const err=[];
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await wait(200)}return false};
let mode='ok';const base=new Map();const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton=()=>b64({alg:'none',typ:'JWT'})+'.'+b64({user_id:'u1',sub:'u1',email:'thomas.darregert@gmail.com',iat:Date.now()/1e3|0,exp:(Date.now()/1e3|0)+3600})+'.x';
const serve=(port,f)=>http.createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{const H={'access-control-allow-origin':q.headers.origin||'*','access-control-allow-headers':q.headers['access-control-request-headers']||'*','access-control-allow-methods':'*'};if(q.method==='OPTIONS'){r.writeHead(204,H);return r.end()}f(q.url,b?JSON.parse(b):{},(c,o)=>{r.writeHead(c,{...H,'content-type':'application/json'});r.end(JSON.stringify(o))},r)})}).listen(port,'127.0.0.1');
serve(9099,(u,b,rep)=>/signInWithPassword/.test(u)?rep(200,{localId:'u1',email:b.email,idToken:jeton(),refreshToken:'r',expiresIn:'3600',registered:true}):/lookup/.test(u)?rep(200,{users:[{localId:'u1',email:'thomas.darregert@gmail.com',emailVerified:true,providerUserInfo:[]}]}):rep(200,{access_token:jeton(),id_token:jeton(),refresh_token:'r',expires_in:'3600',user_id:'u1',project_id:'x'}));
serve(8080,(u,b,rep,r)=>{
  const E=(c,s,m)=>rep(c,/runQuery/.test(u)?[{error:{code:c,status:s,message:m}}]:{error:{code:c,status:s,message:m}});
  const ecrit=/:commit/.test(u);
  if(mode==='muet'&&ecrit)return; if(mode==='coupe')return r.destroy();
  if(mode==='refus')return E(403,'PERMISSION_DENIED','Missing or insufficient permissions.'); if(mode==='absente')return E(404,'NOT_FOUND','The database (default) does not exist'); if(mode==='panne'&&ecrit)return E(500,'INTERNAL','Panne de test');
  if(ecrit){for(const w of b.writes)base.set(w.update.name,w.update.fields);return rep(200,{writeResults:b.writes.map(()=>({updateTime:new Date().toISOString()})),commitTime:new Date().toISOString()})}
  const t=new Date().toISOString();rep(200,[...base].map(([name,fields])=>({document:{name,fields,createTime:t,updateTime:t},readTime:t})).concat([{readTime:t}]));
});
(async()=>{
  const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud')],timeout:60000});
  const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.on('pageerror',e=>err.push(e.message));const ev=f=>p.evaluate(f),txt=s=>p.textContent(s);
  await p.waitForTimeout(600);await ev("localStorage.setItem('kpEmu','1')");await p.reload();await p.waitForTimeout(1200);
  await p.click('#sync');await p.fill('.sdlg input[name=p]','x');await p.click('.sdlg button[type=submit]');ok('connexion',await until(()=>ev('Sync.on')));
  await ev("example();doc.name='Agrandissement';commit()");ok('voyant « Pas envoyé »',await until(async()=>(await txt('#sync')).includes('Pas envoyé')),await txt('#sync'));
  mode='panne';await p.click('#sync');await p.click('.sdlg [data-a=env]');ok('panne : la raison exacte est affichée',await until(async()=>/Panne de test/.test(await txt('#toast'))),await txt('#toast'));ok('voyant rouge',(await p.getAttribute('#sync','class')).includes('err'));
  await p.click('#sync');await p.screenshot({path:path.join(SHOT,'envoi-panne.png')});mode='ok';await p.click('.sdlg [data-a=re]');ok('Réessayer : envoyé',await until(async()=>base.size===1&&(await txt('#sync')).includes('Synchronisé')),await txt('#toast'));
  mode='muet';await ev("doc.name='Muet';commit()");const t=Date.now();ok('Firebase muet : dit en 30 s au plus',await until(async()=>/ne répond pas/.test(await p.getAttribute('#sync','title')),30000),Math.round((Date.now()-t)/1e3)+' s');
  await p.reload();await p.waitForTimeout(1000);mode='ok';ok('envoi gardé après redémarrage, puis reçu',await until(()=>[...base.values()].some(f=>f.name.stringValue==='Muet'),45000));ok('voyant vert',await until(async()=>(await txt('#sync')).includes('Synchronisé'),45000),await txt('#sync'));
  for(const [m,re] of [['refus',/refuse/],['absente',/n’existe pas/],['coupe',/injoignable|internet/]]){mode=m;await ev(`doc.name='${m}';commit()`);ok(m+' : raison donnée',await until(async()=>re.test(await p.getAttribute('#sync','title')),25000),await p.getAttribute('#sync','title'));mode='ok';ok(m+' : repart seul',await until(()=>[...base.values()].some(f=>f.name.stringValue===m),45000))}
  const id=await ev('doc.id'),k=[...base.keys()].find(x=>x.endsWith(id)),f=base.get(k),d=JSON.parse(f.data.stringValue);d.texts=[{id:1,x:0,y:0,s:25,text:'du téléphone'}];await until(async()=>!(await ev('Sync.pending')));base.set(k,{...f,data:{stringValue:JSON.stringify(d)},device:{stringValue:'android'},updated:{integerValue:String(Date.now()+1000)}});
  ok('modification du téléphone reçue',await until(()=>ev("doc.texts.some(t=>t.text==='du téléphone')"),20000),await txt('#toast'));
  await ev("save()");ok('« Enregistrer » confirme la réception',await until(async()=>(await txt('#toast'))==='Plan enregistré et synchronisé'),await txt('#toast'));
  await p.click('#sync');ok('fenêtre : 1 plan',/1 plan synchronisé/.test(await txt('.sdlg')),await txt('.sdlg p b'));await p.screenshot({path:path.join(SHOT,'envoi-ok.png')});
  // plan des premières versions : ni identifiant, ni étage rangé dans Firebase (cas réel de Thomas)
  const ancien=async(chemin)=>{base.clear();await ev(`(()=>{example();doc.name='Ancien plan';addLevel('ext');const s=JSON.parse(localStorage.getItem('kp'));delete s.doc.id;delete s.doc.cloud;s.doc.name='Ancien plan';s.filePath=${JSON.stringify(chemin)};s.dirty=${!chemin};window.addEventListener('beforeunload',()=>localStorage.setItem('kp',JSON.stringify(s)))})()`);await p.reload();await p.waitForTimeout(2500);await ev('Accueil.close()')};
  await ancien(null);ok('ancien plan : identifiant créé',await ev("typeof doc.id==='string'&&doc.id.length>=8"),String(await ev('doc.id')));
  await p.click('#save');ok('ancien plan : envoyé avec Enregistrer',await until(()=>base.size===1),'base '+base.size+' | '+await txt('#sync'));
  await ev("doc.items.push({id:nid(),type:'plante',x:300,y:300,w:55,h:55,rot:0,flip:false,label:''});commit()");await p.click('#undo');await wait(4000);ok('annuler ne détache pas le plan de la synchro',await ev('doc.cloud')===true&&(await txt('#sync')).includes('Synchronisé'),await txt('#sync'));
  await ancien(path.join(T,'Ancien.koaplan'));ok('ancien fichier : envoyé tout seul',await until(()=>base.size===1),'base '+base.size);const i1=await ev('doc.id');
  await ancien(path.join(T,'Ancien.koaplan'));await until(()=>base.size===1);ok('ancien fichier rouvert : même identifiant, pas de doublon',i1&&i1===await ev('doc.id'),i1);
  console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
