// usage : node tests/base.cjs <exécutable> [dossier ou asar de l'appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kp-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(4000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()=='error')err.push(m.text())});
 await p.waitForTimeout(800);await p.screenshot({path:path.join(SHOT,'s0.png')});
 const ev=f=>p.evaluate(f);const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};
 const at=async(x,y)=>ev(`(()=>{const r=svg.getBoundingClientRect();return [r.left+(${x}-view.x)*view.k,r.top+(${y}-view.y)*view.k]})()`);
 const mv=async(x,y)=>{const q=await at(x,y);await p.mouse.move(...q,{steps:3});await p.waitForTimeout(30)};
 const cl=async(x,y)=>{await mv(x,y);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(40)};
 const type=async s=>{for(const c of s)await p.keyboard.press(c);await p.keyboard.press('Enter');await p.waitForTimeout(60)};
 const areas=()=>ev('geo().rooms.map(r=>Math.round(r.area)/1e4)');
 // piece tapée
 await p.click('#start');await cl(-300,-200);await mv(0,0);await type('4x3');
 ok('piece 4x3',JSON.stringify(await areas())=='[12]',JSON.stringify(await areas()));
 // 2e piece mitoyenne avec cloison 10
 await p.click('[data-tool=piece]');await p.click('[data-v="10"]');await cl(120,-200);await mv(300,0);await type('2,5x3');
 ok('mitoyenne',(await areas()).sort().join()=='12,7.5'||(await areas()).sort((a,b)=>a-b).join()=='7.5,12',JSON.stringify(await areas()));
 ok('murs sans doublon',await ev('doc.walls.length')==7,await ev('doc.walls.length'));
 // porte
 await p.click('[data-tool=porte]');await cl(120,-50);ok('porte',await ev('doc.openings.length')==1);
 await p.click('[data-tool=fenetre]');await cl(-100,-200);ok('fenetre',await ev('doc.openings.length')==2);
 await p.screenshot({path:path.join(SHOT,'s1.png')});
 // redimension piece via panneau
 await p.keyboard.press('Escape');await cl(-100,-50);
 const c0=await ev('openingXf(doc.openings[1]).x');
 await p.fill('[data-f=rw]','500');await p.keyboard.press('Enter');await p.waitForTimeout(60);
 ok('largeur 500 -> pousse la cloison',(await areas()).includes(15),JSON.stringify(await areas()));
 ok('fenetre reste en place',await ev('openingXf(doc.openings[1]).x')==c0);
 await p.click('[data-name="Cuisine"]');ok('nom',await ev('doc.names[0].name')=='Cuisine');
 // deplacer mur a la souris
 await p.keyboard.press('Escape');const w0=await ev('doc.walls.findIndex(w=>w.a.y==w.b.y&&w.a.y>0&&w.b.x<230)');
 const wy=await ev(`doc.walls[${w0}].a.y`);await mv(-100,wy);await p.mouse.down();await mv(-100,wy+60);await p.mouse.up();await p.waitForTimeout(60);
 ok('mur glissé, pièces fermées',(await areas()).length==2,JSON.stringify(await areas()));
 await p.keyboard.press('Control+z');await p.waitForTimeout(50);ok('annuler',(await areas()).includes(15));await p.keyboard.press('Control+y');await p.waitForTimeout(50);ok('rétablir',!(await areas()).includes(15));
 // mur chaine tapée
 await p.keyboard.press('Escape');await ev('zoom(.6)');await p.waitForTimeout(60);await p.keyboard.press('m');await cl(-500,-300);await mv(-500,0);await type('350');
 ok('mur 350',await ev('G.len(doc.walls.at(-1))')==350);await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 await p.click('#panel [data-a=del]').catch(()=>{});
 // meuble contre mur
 await p.keyboard.press('Escape');await p.click('[data-cat="Chambre"]');await p.click('[data-add=lit2]');await cl(-100,-90);
 const it=await ev('doc.items[0]');ok('lit collé au mur haut',Math.abs(it.y-it.h/2+190)<.2,JSON.stringify(it));
 await p.keyboard.press('r');ok('tourner',await ev('doc.items[0].rot')==90);await p.keyboard.press('Control+d');ok('dupliquer',await ev('doc.items.length')==2);await p.keyboard.press('Delete');ok('suppr',await ev('doc.items.length')==1);
 // cote + texte
 await p.keyboard.press('c');await cl(-290,-190);await cl(-290,80);ok('cote',await ev('doc.dims.length')==1,await ev('G.dist(doc.dims[0].a,doc.dims[0].b)'));
 await p.keyboard.press('Escape');await p.keyboard.press('t');await cl(300,250);await p.waitForTimeout(80);await p.keyboard.type('Jardin <b>');await p.keyboard.press('Enter');await p.waitForTimeout(50);ok('texte',await ev('doc.texts[0].text')=='Jardin <b>');
 await p.keyboard.press('Escape');await p.keyboard.press('0');await p.waitForTimeout(100);await p.screenshot({path:path.join(SHOT,'s2.png')});
 // fichiers (boîtes de dialogue simulées)
 await a.evaluate(({dialog,shell},T)=>{dialog.showSaveDialog=async(w,o)=>({canceled:false,filePath:T+'/out'+require_ext(o)});function require_ext(o){return '.'+o.filters[0].extensions[0]};dialog.showOpenDialog=async()=>({canceled:false,filePaths:[T+'/out.koaplan']});dialog.showMessageBox=async()=>({response:1});shell.openPath=async()=>'';shell.showItemInFolder=()=>{}},T);
 const before=await ev('JSON.stringify([doc.walls.length,doc.items.length,geo().rooms.map(r=>r.area)])');
 await p.keyboard.press('Control+s');await p.waitForTimeout(300);ok('enregistrer',!(await ev('dirty')));
 await p.click('#new');await p.waitForTimeout(200);ok('nouveau',await ev('doc.walls.length')==0);
 await p.click('#open');await p.click('.home [data-h=file]');await p.waitForTimeout(500);ok('accueil refermé',await p.locator('.home').count()===0);ok('rouvrir identique',await ev('JSON.stringify([doc.walls.length,doc.items.length,geo().rooms.map(r=>r.area)])')==before);
 await p.click('#new');await p.waitForTimeout(200);await p.click('#ex');await p.waitForTimeout(300);await p.screenshot({path:path.join(SHOT,'s3.png')});console.log(JSON.stringify(await areas()));
 await p.click('#export');await p.click('#pdf4');await p.waitForTimeout(2500);await p.click('#export');await p.click('#png');await p.waitForTimeout(2000);
 ok('pdf',fs.existsSync(path.join(T,'out.pdf')));ok('png',fs.existsSync(path.join(T,'out.png')));
 await p.reload();await p.waitForTimeout(500);ok('reprise auto',await ev('doc.walls.length')>5);
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
