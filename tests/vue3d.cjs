// usage : node tests/vue3d.cjs <exécutable> [dossier ou asar de l'appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kp-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--enable-unsafe-swiftshader','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(30000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if((m.type()=='error'||/warn/.test(m.type()))&&!/GL Driver Message/.test(m.text()))err.push(m.text())});await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};
 const open=async()=>{await p.click('#v3d');await p.waitForSelector('#v3x',{state:'hidden',timeout:60000});await p.waitForTimeout(400)};
 // le plan du PDF de Thomas, reconstruit
 await ev(`(()=>{const d=blank();d.name='Maison';doc=d;const W=(a,b,c,e,t)=>{wallT=t;addWall({x:a,y:b},{x:c,y:e})};
  [[10,10,530,10],[10,10,10,455],[10,455,140,455],[140,450,140,590],[10,590,140,590],[10,590,10,1240],[10,1240,870,1240],[870,1240,870,1068],[870,1068,530,1068],[530,1068,530,10],[140,590,530,590]].forEach(q=>W(...q,20));
  [[140,450,530,450],[375,10,375,450],[375,450,375,590]].forEach(q=>W(...q,10));wallT=20;
  const wl=(x,y)=>doc.walls.find(w=>G.project({x,y},w.a,w.b).d<1);const op=(x,y,kind,w,fh,fs)=>{const W=wl(x,y);doc.openings.push({id:nid(),kind,wall:W.id,pos:G.project({x,y},W.a,W.b).s,w,fh:!!fh,fs:!!fs})};
  op(445,10,'fenetre',40);op(10,140,'baie',180);op(140,524,'porte',83,true,false);op(316,450,'porte',83,true);op(375,266,'coulissante',83);op(375,522,'porte',83,true,true);op(300,590,'passage',140);op(10,655,'fenetre',60);
  const it=(type,x,y,rot,w,h)=>{const f=FU.all[type];doc.items.push({id:nid(),type,x,y,w:w||f.w,h:h||f.h,rot:rot||0,flip:false,label:''})};
  it('lit2',205,120);it('chevet',99,40);it('chevet',309,40);it('dressing',42,357,270,180,50);it('tv',202,435,180,105,20);it('baignoire',450,57,0,140,75);it('vasque2',495,210,90,120,50);it('douche',450,400,180,140,90);it('wcsuspendu',493,524,90);
  it('meridienne',65,835,270,250,90);it('tapis',180,875,90,200,160);it('tablebasse',205,895,270,110,60);it('table',225,1125,0,160,80);it('escalier',475,795,180,90,280);it('vaisselier',497,1018,90,80,45);it('commode',42,1110,270,105,50);
  it('plan',630,1200,180,120,60);it('plaque',725,1200,180);it('evier',810,1200,180);commit();fit()})()`);
 await p.waitForTimeout(200);ok('pièces du plan',await ev('geo().rooms.length')===5,await ev('JSON.stringify(geo().rooms.map(r=>Math.round(r.area/100)/100))'));
 await open();await p.screenshot({path:path.join(SHOT,'3d-ensemble.png')});
 const nb=await ev('(()=>{let n=0;View3D.debug.world.traverse(()=>n++);return n})()');ok('scène construite',nb>200,nb);
 ok('étiquettes des pièces',(await p.locator('#v3l .lb').allTextContents()).join()==='Chambre14,88 m²,Salle de bain5,95 m²,Dégagement2,75 m²,Séjour et cuisine36,67 m²,WC1,75 m²',(await p.locator('#v3l .lb').allTextContents()).join());
 const px=await ev(`(()=>{const c=View3D.debug.ren.domElement,g=c.getContext('webgl2')||c.getContext('webgl');View3D.debug.ren.render(View3D.debug.world.parent,View3D.debug.cam);const b=new Uint8Array(4*400);g.readPixels(c.width/2-10,c.height/2-10,20,20,g.RGBA,g.UNSIGNED_BYTE,b);const s=new Set();for(let i=0;i<b.length;i+=4)s.add(b[i]>>4<<8|b[i+1]>>4<<4|b[i+2]>>4);return s.size})()`);
 ok('image 3D dessinée (pas un fond uni)',px>3,px);
 await p.click('#v3-full');await p.waitForTimeout(300);await p.screenshot({path:path.join(SHOT,'3d-murs.png')});
 await p.click('#v3-top');await p.waitForTimeout(300);await p.screenshot({path:path.join(SHOT,'3d-dessus.png')});
 // visite : entrer dans chaque pièce, sans démarrer dans un meuble ni un mur
 for(let i=0;i<5;i++){await p.click(`#v3-over`);await p.locator('#v3l .lb').nth(i).click();await p.waitForTimeout(250);ok('départ libre '+i,await ev('View3D.debug.free(...View3D.debug.pos)'),await ev('JSON.stringify(View3D.debug.pos)'));await p.screenshot({path:path.join(SHOT,`3d-visite${i}.png`)})}
 await p.click('#v3-walk');await p.waitForTimeout(250);const s0=await ev('View3D.debug.pos');await p.keyboard.down('ArrowUp');for(let i=0;i<40;i++){await p.waitForTimeout(400);const q=await ev('View3D.debug.pos');if(Math.hypot(q[0]-s0[0],q[1]-s0[1])>27)break}await p.keyboard.up('ArrowUp');const s1=await ev('View3D.debug.pos');ok('on avance',Math.hypot(s1[0]-s0[0],s1[1]-s0[1])>25,s0+' -> '+s1);
 await p.keyboard.down('ArrowUp');await p.waitForTimeout(9000);await p.keyboard.up('ArrowUp');ok('les murs arrêtent',await ev('(()=>{const[x,y]=View3D.debug.pos;return x>10&&x<870&&y>10&&y<1240})()'),await ev('JSON.stringify(View3D.debug.pos)'));
 await p.keyboard.press('Escape');await p.waitForTimeout(200);ok('Échap revient à l’ensemble',await ev('View3D.debug.mode')==='over');
 await p.fill('#v3h','2,80');await p.keyboard.press('Enter');await p.waitForTimeout(500);ok('hauteur sous plafond enregistrée',await ev('doc.H')===280);
 await a.evaluate(({dialog,shell},T)=>{dialog.showSaveDialog=async(w,o)=>({canceled:false,filePath:T+'/vue.png'});shell.showItemInFolder=()=>{}},T);await p.click('#v3-img');await p.waitForTimeout(800);ok('image PNG exportée',fs.existsSync(path.join(T,'vue.png'))&&fs.statSync(path.join(T,'vue.png')).size>20000);
 // filtres d'affichage
 const vis=()=>ev("JSON.stringify([View3D.debug.furn.filter(o=>o.visible).length,View3D.debug.doors.filter(o=>o.visible).length])"),n0=JSON.parse(await vis());
 await p.click('#v3-f');await p.uncheck('#v3f [data-f="cat:Salon"]');let v=JSON.parse(await vis());ok('masquer une catégorie',v[0]<n0[0]&&v[0]>0,n0+' -> '+v);
 ok('case Meubles à moitié cochée',await ev("document.querySelector('#v3f [data-f=all]').indeterminate"));await p.click('#v3f [data-f=all]');ok('clic : tout réaffiché',JSON.parse(await vis())[0]===n0[0]);await p.uncheck('#v3f [data-f=all]');v=JSON.parse(await vis());ok('masquer tous les meubles',v[0]===0);ok('case Meubles cohérente',!(await p.isChecked('#v3f [data-f="cat:Cuisine"]')));
 await p.uncheck('#v3f [data-f=labels]');ok('masquer les noms',await p.isHidden('#v3l .lb >> nth=0'));
 await p.uncheck('#v3f [data-f=doors]');ok('masquer portes et fenêtres',JSON.parse(await vis())[1]===0&&n0[1]>0);
 await p.uncheck('#v3f [data-f=shadow]');ok('sans ombres',await ev('View3D.debug.sun.castShadow')===false);
 await p.uncheck('#v3f [data-f=ceil]');await p.keyboard.press('Escape');ok('Échap ferme le menu',await p.isHidden('#v3f'));
 await p.click('#v3-walk');await p.waitForTimeout(200);ok('pas de plafond en visite',await ev('(()=>{let c=0;View3D.debug.world.traverse(o=>{if(o.visible===false)c++});return c})()')>0);await p.screenshot({path:path.join(SHOT,'3d-filtres.png')});
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForTimeout(100);await p.click('#v3d');await p.waitForSelector('#v3x',{state:'hidden'});await p.waitForTimeout(300);
 ok('choix gardés à la réouverture',JSON.parse(await vis())[0]===0&&await p.isHidden('#v3l .lb >> nth=0'));
 await p.click('#v3-f');await p.check('#v3f [data-f=all]');for(const f of ['labels','doors','shadow','ceil'])await p.check(`#v3f [data-f=${f}]`);ok('tout réafficher',JSON.stringify(JSON.parse(await vis()))===JSON.stringify(n0));await p.keyboard.press('Escape');
 await p.keyboard.press('Escape');await p.waitForTimeout(150);ok('fermeture et retour au plan',await ev('View3D.opened')===false&&await p.isHidden('#v3'));
 await p.keyboard.press('m');ok('raccourcis du plan actifs',await ev('tool')==='mur');await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 // tous les meubles en 3D, rangés en grille
 await ev(`(()=>{doc=blank();const L=Object.entries(FU.all);L.forEach(([k,f],i)=>doc.items.push({id:nid(),type:k,x:(i%11)*520,y:Math.floor(i/11)*520,w:f.w,h:f.h,rot:0,flip:false,label:''}));commit();fit()})()`);
 await open();await p.click('#v3-full');await p.waitForTimeout(400);await p.screenshot({path:path.join(SHOT,'3d-meubles.png')});ok('110 meubles construits',await ev('View3D.debug.furn.length')>=110);
 for(let r=0;r<10;r++){await ev(`(()=>{const o=View3D.orb(),c=View3D.debug.cam,t=View3D.pt(2600,${r}*520,60);o.target.copy(t);c.position.set(t.x-3.4,t.y+6.2,t.z+9.5);o.update();})()`);await p.waitForTimeout(250);await p.screenshot({path:path.join(SHOT,`3d-rang${r}.png`)})}
 await ev("View3D.close()");console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
