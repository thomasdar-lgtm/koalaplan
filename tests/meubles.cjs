// usage : node tests/meubles.cjs <exécutable> [dossier ou asar de l'appli]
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


 ok('dessins valides à toutes tailles',await ev("Object.values(FU.all).every(f=>[[f.w,f.h],[20,20],[400,60]].every(([w,h])=>!/NaN|undefined|Infinity/.test(f.draw(w,h))))"),await ev('Object.keys(FU.all).length'));
 const old='lit2 lit1 armoire bureau canape fauteuil tv tablebasse table tableronde chaise plan evier plaque frigo wc lavabo douche baignoire lavelinge escalier voiture arbre bloc'.split(' ');
 ok('anciens plans compatibles',await p.evaluate(o=>o.every(k=>FU.all[k])&&sanitize({walls:[],items:o.map(type=>({type,x:0,y:0,w:100,h:100}))}).items.length===o.length,old));
 await ev("wallT=20;addRoom({x:0,y:0},{x:620,y:520});commit();fit()");await p.waitForTimeout(60);
 await p.fill('#libq','meridienne');await p.waitForTimeout(60);ok('recherche sans accent',await p.locator('.lib button').count()===1);
 await p.click('[data-add=meridienne]');await cl(250,90);ok('posé contre le mur',await ev('doc.items[0].y-doc.items[0].h/2')===10,await ev('JSON.stringify(doc.items[0])'));
 await p.click('[data-a=flip]');ok('miroir',await ev('doc.items[0].flip')===true&&await ev('sanitize(JSON.parse(JSON.stringify(doc))).items[0].flip')===true);
 await p.keyboard.press('Escape');await p.fill('#libq','');await p.click('[data-cat="Salon"]');await p.click('[data-add=tapis]');await cl(250,170);
 ok('tapis sous les meubles',await ev("(()=>{const q=[...svg.querySelectorAll('[data-k=items]')].map(e=>doc.items.find(i=>i.id===e.dataset.id).type);return q.join()})()")==='tapis,meridienne');
 await p.keyboard.press('Escape');for(const c of await ev('FU.cats')){await p.click(`[data-cat="${c}"]`);if(!await p.locator('.lib button').count())bad++}
 await p.screenshot({path:path.join(SHOT,'meubles.png')});
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
