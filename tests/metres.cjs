// Métrés : valeurs calculées à la main, réglages, étages, exports. usage : node tests/metres.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kp-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(15000);const err=[];p.on('pageerror',e=>err.push(e.message));await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};

 await a.evaluate(({dialog,shell},T)=>{dialog.showSaveDialog=async(w,o)=>({canceled:false,filePath:T+'/m.'+o.filters[0].extensions[0]});shell.showItemInFolder=()=>{};shell.openPath=async()=>''},T);
 const load=async f=>{await ev("doc=blank();"+f+";commit();setTool('select');fit()");await p.waitForTimeout(80)},near=(x,y)=>Math.abs(x-y)<.006;
 const op="const op=(x,y,kind,w,o={})=>{const q=doc.walls.find(w=>G.project({x,y},w.a,w.b).d<1);doc.openings.push({id:nid(),kind,wall:q.id,pos:G.project({x,y},q.a,q.b).s,w,fh:false,fs:false,...o})};";
 const M=()=>ev("(()=>{const m=Metres.compute();return {...m,lv:m.lv.map(l=>l.name)}})()");
 // pièce de 4,00 × 3,00 m, 2,50 m sous plafond, porte 83 × 204, fenêtre 120 × 120
 await load("wallT=20;addRoom({x:0,y:0},{x:420,y:320});"+op+"op(200,320,'porte',83);op(200,0,'fenetre',120)");let m=await M();
 ok('sol 12 m²',near(m.sol,12),m.sol);ok('plinthes 14 - 0,83',near(m.plinthe,13.17),m.plinthe);ok('murs 35 - 1,6932 - 1,44',near(m.murs,31.8668),m.murs);ok('peinture : 2 couches, 10 m²/L',near(m.lMurs,6.37336)&&near(m.lPlaf,2.4),[m.lMurs,m.lPlaf]);ok('une porte, une fenêtre',m.all[0].doors===1&&m.all[0].wins===1&&m.join.length===2);
 // cloison qui dépasse de 90 cm dans la pièce : deux faces et le bout
 await load("wallT=20;addRoom({x:0,y:0},{x:420,y:320});wallT=10;addWall({x:200,y:0},{x:200,y:100})");m=await M();ok('cloison ouverte : + 1,90 m',near(m.plinthe,15.9)&&near(m.murs,39.75),[m.plinthe,m.murs]);
 // mur commun : la porte compte des deux côtés, une seule fois dans la liste
 await load("wallT=20;addRoom({x:0,y:0},{x:820,y:420});wallT=10;addWall({x:400,y:0},{x:400,y:420});"+op+"op(400,200,'porte',80);op(200,0,'baie',240)");m=await M();
 ok('deux pièces',near(m.plinthe,2*(3.85+4)-.8-2.4+2*(4.05+4)-.8),m.plinthe);ok('porte listée une fois',m.join.map(j=>j.kind+j.n).join()==='porte1,baie1',m.join.map(j=>j.kind+j.n));
 // pièce fermée au milieu d'une autre
 await load("wallT=20;addRoom({x:0,y:0},{x:1020,y:1020});wallT=10;addRoom({x:400,y:400},{x:600,y:600})");m=await M();ok('pièce dans la pièce',near(m.sol,100-2.1*2.1+1.9*1.9)&&near(m.plinthe,40+8.4+7.6),[m.sol,m.plinthe]);
 // exemple, écran, réglages
 await ev('example()');await p.waitForTimeout(150);await p.click('#panel [data-a=metres]');await p.waitForSelector('.metre');await p.screenshot({path:path.join(SHOT,'mt-ecran.png')});
 m=await M();ok('total égal aux surfaces du plan',near(m.sol,await ev("geo().rooms.reduce((s,r)=>s+r.area,0)/1e4")),m.sol);ok('ouvertures toutes comptées',m.join.reduce((s,j)=>s+j.n,0)===await ev('doc.openings.length'));
 await p.fill('[data-mt=couches]','3');await p.press('[data-mt=couches]','Enter');await p.waitForTimeout(80);ok('3 couches',near((await M()).lMurs,m.lMurs*1.5));await p.fill('[data-mt=rend]','0');await p.press('[data-mt=rend]','Enter');await p.waitForTimeout(80);ok('valeur refusée',await ev('Metres.set.rend')===10&&await p.inputValue('[data-mt=rend]')==='10');
 await p.locator('[data-pt]').first().uncheck();await p.waitForTimeout(100);const m2=await M(),r0=m2.all[0];ok('pièce non peinte retirée',!r0.paint&&near(m2.pMurs,m.pMurs-m.all[0].murs)&&near(m2.sol,m.sol));ok('choix gardé avec le plan',await ev("sanitize(JSON.parse(JSON.stringify(doc))).names.filter(n=>n.peint===false).length")===1);
 const v0=await ev('doc.walls.length');await p.keyboard.press('Delete');await p.keyboard.press('g');ok('raccourcis du plan endormis',await ev('doc.walls.length')===v0&&await ev('tool')==='select');
 await p.click('[data-x=csv]');await p.waitForTimeout(500);const c=fs.readFileSync(path.join(T,'m.csv'),'utf8');ok('tableau',c.startsWith('\ufeffExemple - Métrés')&&c.includes('Rez-de-chaussée;Chambre;12,76;12,76;')&&c.includes('Parquet;'),c.split('\r\n').slice(2,5));
 ok('formule neutralisée',await ev("(()=>{const n=doc.names[0].name;doc.names[0].name='=1+1;x';const t=Metres.csvText();doc.names[0].name=n;return t.includes('\"\\'=1+1;x\"')})()"));
 await p.click('[data-x=pdf]');await p.waitForTimeout(2500);const f=fs.readFileSync(path.join(T,'m.pdf'));ok('pdf',f.length>5000&&f.slice(0,4).toString()==='%PDF');fs.copyFileSync(path.join(T,'m.pdf'),path.join(SHOT,'m.pdf'));
 await p.keyboard.press('Escape');ok('Échap ferme',await p.locator('.metre').count()===0);
 // étage
 await ev("addLevel('tous')");await p.waitForTimeout(100);await ev("doc.H=300;commit()");m=await M();ok('deux niveaux, hauteurs distinctes',m.lv.length===2&&near(m.all.filter(r=>r.lv===1&&r.name==='Pièce sans nom').length,5),m.all.map(r=>r.lv+r.name));const cur=await ev('JSON.stringify(doc)');await ev('Metres.compute()');ok('le calcul ne touche pas au plan',await ev('JSON.stringify(doc)')===cur);
 await p.click('#export');await p.click('#metres');await p.waitForSelector('.metre');await p.locator('[data-pt="0"]').uncheck();await p.waitForTimeout(100);ok('autre niveau modifié sans bouger',await ev('doc.cur===1&&doc.lv[0].names.some(n=>n.peint===false)'));await p.screenshot({path:path.join(SHOT,'mt-etages.png')});
 // long document : plusieurs pages
 await p.keyboard.press('Escape');await ev("for(let i=0;i<4;i++)addLevel('tous')");await p.waitForTimeout(100);await ev('Metres.open()');await p.click('[data-x=pdf]');await p.waitForTimeout(3000);fs.copyFileSync(path.join(T,'m.pdf'),path.join(SHOT,'m-long.pdf'));ok('pdf long',fs.statSync(path.join(T,'m.pdf')).size>f.length);
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
