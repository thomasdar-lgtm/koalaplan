// usage : node tests/murs.cjs <exécutable> [dossier ou asar de l'appli]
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

 const load=async f=>{await ev("doc=blank();"+f+";commit();setTool('select');fit()");await p.waitForTimeout(80)};
 const one="wallT=20;addRoom({x:0,y:0},{x:420,y:320});wallT=10;addRoom({x:420,y:0},{x:740,y:320})";
 // gomme : clic = un pan entre deux croisements
 await load("wallT=20;addRoom({x:0,y:0},{x:820,y:420});wallT=10;addWall({x:400,y:0},{x:400,y:420})");
 const a0=await ev('geo().rooms.length');await p.keyboard.press('g');await mv(200,0);await p.waitForTimeout(60);await p.screenshot({path:path.join(SHOT,'gomme.png')});await cl(200,0);
 ok('un seul pan retiré',a0===2&&await ev("geo().rooms.length===1&&doc.walls.some(w=>w.a.y===0&&w.b.y===0&&Math.min(w.a.x,w.b.x)===400&&Math.max(w.a.x,w.b.x)===820)"));
 await p.keyboard.press('Control+z');await p.waitForTimeout(60);ok('annuler gomme',await ev('geo().rooms.length')===2);
 // glisser = portion ; une fenêtre ailleurs reste en place
 await load("wallT=20;addRoom({x:0,y:0},{x:820,y:420});doc.openings.push({id:nid(),kind:'fenetre',wall:doc.walls[0].id,pos:600,w:120,fh:false,fs:false})");
 await p.keyboard.press('g');await mv(110,0);await p.mouse.down();await mv(200,0);await mv(310,0);await p.mouse.up();await p.waitForTimeout(80);
 ok('portion de 2 m retirée',await ev("doc.walls.filter(w=>w.a.y===0&&w.b.y===0).map(w=>G.len(w)).sort((a,b)=>a-b).join()")==='110,510',await ev("doc.walls.map(w=>G.len(w)).join()"));
 ok('fenêtre intacte',await ev('doc.openings.length===1&&openingXf(doc.openings[0]).x===600'));
 await p.screenshot({path:path.join(SHOT,'portion.png')});
 // alignement
 await load(one);const A=()=>ev('JSON.stringify(geo().rooms.map(r=>Math.round(r.area)))'),oN=()=>ev("geo().outlines[0].length");
 const n0=await oN();await cl(600,0);await p.click('#panel button:has-text("Haut")');await p.waitForTimeout(60);
 const top=()=>ev("(()=>{const w=doc.walls.filter(w=>w.a.y===0&&w.b.y===0);return w.map(w=>Math.min(...geo().polys.get(w.id).map(p=>p.y))).join()})()");
 ok('faces du haut alignées',await top()==='-10,-10',await top());ok('pièces toujours fermées',await ev('geo().rooms.length')===2,await A());
 await cl(600,320);await p.click('#panel button:has-text("Bas")');await p.waitForTimeout(60);ok('contour extérieur lisse',await oN()===4&&n0>4,n0+' -> '+await oN());
 await p.screenshot({path:path.join(SHOT,'aligne.png')});
 const inner=await ev("geo().rooms.map(r=>Math.round(r.area)).sort((a,b)=>a-b).join()");ok('surface exacte (305x320)',inner.split(',')[0]===String(305*320),inner);
 await ev("sel={k:'walls',id:doc.walls.find(w=>w.t===20&&w.a.y===0&&w.b.y===0).id};render();panel()");await p.fill('[data-f=wt]','30');await p.keyboard.press('Enter');await p.waitForTimeout(60);ok('reste aligné si le voisin change',await top()==='-15,-15',await top());
 await cl(600,-10);await p.click('#panel button:has-text("Centré")');await p.waitForTimeout(60);ok('recentrer',await top()==='-15,-5',await top());
 // fenêtre et meuble suivent le mur décalé
 await p.click('#panel button:has-text("Haut")');await p.waitForTimeout(50);await p.click('[data-tool=fenetre]');await cl(600,-10);ok('fenêtre sur mur décalé',await ev('openingXf(doc.openings[0]).y')===-10);
 await ev("doc=sanitize(JSON.parse(JSON.stringify(doc)));commit()");ok('alignement gardé dans le fichier',await top()==='-15,-15');
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
