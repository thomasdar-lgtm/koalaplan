// Hauteur par mur et côté bas du toit à 1 pan. usage : node tests/hauteurs.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kpw-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--enable-unsafe-swiftshader','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(30000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()=='error')err.push(m.text())});await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)},shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:path.join(SHOT,n+'.png')})};
 const D='View3D.debug',open=async()=>{await p.click('#v3d');await p.waitForSelector('#v3x',{state:'hidden',timeout:60000});await p.waitForTimeout(400)};

 const near=(a,b,e=.006)=>Math.abs(a-b)<e,load=async f=>{await ev("loadDoc(blank());"+f+";commit();setTool('select');fit()");await p.waitForTimeout(80)},M=()=>ev("Metres.compute().all.map(r=>[r.name,r.murs,r.plinthe])");
 const pickW=(x,y)=>ev(`(()=>{const w=doc.walls.find(w=>G.project({x:${x},y:${y}},w.a,w.b).d<1);sel={k:'walls',id:w.id};render();panel()})()`),wh=(x,y)=>ev(`doc.walls.find(w=>G.project({x:${x},y:${y}},w.a,w.b).d<1).h`);
 // 4 × 3 m, un mur de 4 m abaissé à 1,10 m
 await load("wallT=20;addRoom({x:0,y:0},{x:420,y:320})");await pickW(200,320);ok('hauteur du plafond par défaut',await p.inputValue('[data-f=wh]')==='250');await p.click('[data-set=wh][data-v="110"]');ok('garde-corps 110',await wh(200,320)===110);ok('métrés : 35 m² - 4 × 1,40',near((await M())[0][1],29.4),await M());ok('plinthes inchangées',near((await M())[0][2],14));ok('dessiné en clair',await ev("svg.querySelectorAll('.wlo[data-k]').length")===1);
 await p.fill('[data-f=wh]','1,8');await p.press('[data-f=wh]','Enter');await p.waitForTimeout(80);ok('saisie en mètres',await wh(200,320)===180);await p.fill('[data-f=wh]','300');await p.press('[data-f=wh]','Enter');await p.waitForTimeout(80);ok('plus haut que le plafond : mur normal',await wh(200,320)===undefined);await p.keyboard.press('Control+z');ok('annuler',await wh(200,320)===180);
 ok('relu à l’identique',await ev("sanitize(JSON.parse(JSON.stringify(doc))).walls.filter(w=>w.h===180).length")===1);ok('valeur folle ignorée',await ev("(()=>{const o=JSON.parse(JSON.stringify(doc));o.walls[0].h='x';return sanitize(o).walls[0].h})()")===undefined);
 // un seul pan d'un long mur, avec une fenêtre de chaque côté
 await load("wallT=20;addRoom({x:0,y:0},{x:820,y:420});wallT=10;addWall({x:400,y:0},{x:400,y:420});const W=doc.walls[0];for(const s of [200,600])doc.openings.push({id:nid(),kind:'fenetre',wall:W.id,pos:s,w:100,fh:false,fs:false})");const m0=await M();await pickW(200,0);await p.click('[data-a=wsplit]');ok('pans séparés, fenêtres gardées',await ev('doc.walls.length===6&&doc.openings.length===2&&doc.openings.every(wallOf)&&geo().rooms.length===2'),await ev('doc.walls.length'));ok('séparer ne change pas les métrés',JSON.stringify(await M())===JSON.stringify(m0));
 await pickW(100,0);await p.click('[data-set=wh][data-v="200"]');const m1=await M();ok('seule la pièce de gauche change',m1.filter((r,i)=>!near(r[1],m0[i][1])).length===1,[m0,m1]);
 // groupe
 await p.keyboard.press('Control+a');await p.click('[data-set=wh][data-v="90"]');ok('hauteur pour tout un groupe',await ev('doc.walls.every(w=>w.h===90)'));await p.keyboard.press('Control+z');
 // 3D : surfaces habillées = métrés, avec murs bas, cloison basse et portillon
 await ev("example()");await p.waitForTimeout(200);await ev("(()=>{const w=doc.walls.find(w=>G.project({x:100,y:430},w.a,w.b).d<1);w.h=110;const v=doc.walls.find(w=>G.project({x:820,y:600},w.a,w.b).d<1);v.h=200;const d=doc.walls.find(w=>G.project({x:900,y:330},w.a,w.b).d<1);d.h=120;commit()})()");await shot('h-plan');await open();
 const F=await ev(`(()=>{const m=Metres.compute().all,H=250,high=o=>Math.min(H-5,o.high||(o.kind==='fenetre'?120:['baie','passage'].includes(o.kind)?215:204)),sill=o=>o.kind==='fenetre'?(o.sill==null?95:o.sill):0,F=${D}.amb.faces(H,high,sill);return m.map(r=>[r.name,r.murs,F.filter(f=>f.room&&(nameOf(f.room)||{}).name===r.name).reduce((s,f)=>s+${D}.amb.panels(f,H).reduce((q,[a,b,c,d])=>q+(b-a)*(d-c),0),0)/1e4])})()`);for(const [n,a,b] of F)ok('surface 3D = métré, '+n,near(a,b,.12),a.toFixed(2)+' / '+b.toFixed(2));
 const topAt=(x,y)=>ev(`(()=>{let h=0;${D}.LV[0].shell.traverse(o=>{if(!o.isMesh||!Array.isArray(o.material))return;o.geometry.computeBoundingBox();const b=o.geometry.boundingBox;if(${x}>b.min.x&&${x}<b.max.x&&${y}>b.min.z&&${y}<b.max.z)h=Math.max(h,b.max.y)});return Math.round(h)})()`);
 await p.click('#v3-full');await p.waitForTimeout(300);await shot('h-3d');ok('cloison à 110 cm en 3D',await topAt(100,430)===110,await topAt(100,430));ok('mur voisin à hauteur normale',await topAt(600,200)===250,await topAt(600,200));await p.click('#v3-walk');await p.click('#v3r button:has-text("Séjour")');await shot('h-visite');await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 // terrasse close par un muret : ni plafond ni toit
 await load("wallT=20;addRoom({x:0,y:0},{x:600,y:500});addRoom({x:900,y:0},{x:1300,y:400});for(const w of doc.walls)if(w.a.x>800)w.h=90");await open();ok('enclos bas sans toit ni plafond',await ev(D+".LV[0].cov.length===1&&"+D+".LV[0].outs.length===2"));
 // toit à 1 pan : côté le plus bas
 await p.click('#v3-roof');await p.click('#v3-g');await p.selectOption('[data-g=type]','p1');const hAt=(x,y)=>ev(`(()=>{const L=${D}.LV[0];return Roof.heightAt(Roof.roofFor(L.cov[0].P,[],Roof.clean(doc.roof)),{x:${x},y:${y}})})()`),P={n:[300,20],s:[300,480],o:[20,250],e:[580,250]};
 for(const k of 'nsoe'){await p.selectOption('[data-g=low]',k);await p.waitForTimeout(100);const H={};for(const q in P)H[q]=await hAt(...P[q]);ok('côté bas '+k,Object.keys(H).every(q=>q===k||H[q]>H[k]+50)&&H[k]>-1&&H[k]<30,H)}
 await shot('h-toit');ok('côté enregistré',await ev("sanitize(JSON.parse(JSON.stringify(doc))).roof.low")==='e');ok('faîtage masqué en 1 pan',await p.locator('[data-g=dir]').count()===0);
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)
})().catch(e=>{console.error(e);process.exit(1)});
