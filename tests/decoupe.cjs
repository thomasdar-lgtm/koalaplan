// usage : node tests/decoupe.cjs <exécutable> [dossier ou asar de l'appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kp-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(4000);const err=[];p.on('pageerror',e=>err.push(e.message));await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};
 const mv=async(x,y)=>{const q=await ev(`(()=>{const r=svg.getBoundingClientRect();return [r.left+(${x}-view.x)*view.k,r.top+(${y}-view.y)*view.k]})()`);await p.mouse.move(...q,{steps:4});await p.waitForTimeout(40)};
 const cl=async(x,y)=>{await mv(x,y);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(60)};
 const type=async s=>{for(const c of s)await p.keyboard.press(c);await p.keyboard.press('Enter');await p.waitForTimeout(80)};
 const areas=async()=>JSON.stringify((await ev('geo().rooms.map(r=>Math.round(r.area)/1e4)')).sort((x,y)=>x-y));
 const st=()=>ev('JSON.stringify([geo().rooms.map(r=>r.poly.length),geo().outlines.map(o=>o.length),doc.walls.length])');
 await p.click('#start');await cl(-300,-200);await mv(0,0);await type('5x4');
 await p.keyboard.press('Escape');await cl(-100,0);await p.click('[data-name="Séjour"]');
 // une porte loin de l'angle, une fenêtre dans l'angle
 await p.click('[data-tool=fenetre]');await cl(-200,-200);await p.click('[data-tool=fenetre]');await cl(140,-200);
 const fx=await ev('openingXf(doc.openings[0]).x');
 // depuis le panneau de la pièce ; clic sur le coin EXTÉRIEUR du mur
 await p.keyboard.press('Escape');await cl(-100,0);await p.click('[data-a=cut]');await cl(229,-209);await mv(100,0);await p.screenshot({path:path.join(SHOT,'c1.png')});await type('1,5x1');
 ok('angle retiré 20-1,5=18,5',await areas()=='[18.5]',await areas()+await st());
 ok('nom conservé',await ev('nameOf(geo().rooms[0])?.name')=='Séjour');
 ok('fenêtre hors découpe intacte, autre retirée',await ev('doc.openings.length')==1&&await ev('openingXf(doc.openings[0]).x')==fx);
 await p.screenshot({path:path.join(SHOT,'c2.png')});
 await p.keyboard.press('Control+z');await p.waitForTimeout(50);ok('annuler',await areas()=='[20]'&&await ev('doc.openings.length')==2);await p.keyboard.press('Control+y');await p.waitForTimeout(50);
 // à la souris, en partant de l'intérieur vers l'extérieur
 await p.keyboard.press('d');await cl(-200,120);await cl(-340,260);ok('angle bas gauche, sens inverse',(await st()).startsWith('[[8],[8]'),await areas()+await st());
 // encoche au milieu d'un bord
 await p.keyboard.press('d');await cl(220,0);await cl(170,80);ok('encoche sur un bord',(await st()).startsWith('[[12],[12]'),await areas()+await st());
 // au milieu du vide => message, rien ne change
 const b=await areas();await p.keyboard.press('d');await cl(-100,-50);await cl(-50,0);ok('refus au milieu',await areas()==b,await ev("$('#toast').textContent"));
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 // deux pièces mitoyennes : la voisine garde son mur
 await ev("doc=blank();wallT=20;addRoom({x:0,y:0},{x:420,y:320});addRoom({x:420,y:0},{x:740,y:320});commit();fit()");await p.waitForTimeout(80);
 await p.keyboard.press('d');await cl(420,0);await mv(300,100);await type('1x1');ok('mitoyenne intacte : 11 + 9',await areas()=='[9,11]',await areas()+await st());
 await p.waitForTimeout(80);await p.screenshot({path:path.join(SHOT,'c3.png')});console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
