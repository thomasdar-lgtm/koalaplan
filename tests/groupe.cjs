// Édition groupée : sélection multiple, copier-coller, alignement, déplacer une pièce. usage : node tests/groupe.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kp-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(8000);const err=[];p.on('pageerror',e=>err.push(e.message));await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};
 const mv=async(x,y)=>{const q=await ev(`(()=>{const r=svg.getBoundingClientRect();return [r.left+(${x}-view.x)*view.k,r.top+(${y}-view.y)*view.k]})()`);await p.mouse.move(...q,{steps:4});await p.waitForTimeout(40)};
 const cl=async(x,y)=>{await mv(x,y);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(60)};

 const dg=async(a,b)=>{await mv(...a);await p.mouse.down();await mv((a[0]+b[0])/2,(a[1]+b[1])/2);await mv(...b);await p.mouse.up();await p.waitForTimeout(80)};
 const load=async f=>{await ev("doc=blank();"+f+";commit();setTool('select');fit();view.k*=.6;view.x-=400;view.y-=250;render()");await p.waitForTimeout(80)};
 const key=async k=>{await p.keyboard.press(k);await p.waitForTimeout(80)},n=()=>ev('Multi.isOn()?Multi.count():sel?1:0'),R=()=>ev("geo().rooms.map(r=>Math.round(r.area)).sort((a,b)=>a-b).join()");
 const snap=()=>ev("JSON.stringify([doc.walls.map(w=>[w.a,w.b,w.t].map(x=>JSON.stringify(x)).sort()).map(String).sort(),geo().rooms.map(r=>Math.round(r.area)).sort(),doc.items.map(i=>[i.type,i.x,i.y,i.rot]),doc.names.map(n=>[n.name,Math.round(n.x),Math.round(n.y)])])");
 const it=(t,x,y)=>`doc.items.push({id:nid(),type:'${t}',x:${x},y:${y},w:FU.all['${t}'].w,h:FU.all['${t}'].h,rot:0,flip:false,label:''});`;
 const F=it('pouf',100,100)+it('pouf',300,160)+it('tablebasse',600,220);
 // sélection
 await load(F);await cl(100,100);ok('un seul meuble',await n()===1&&!await ev('Multi.isOn()'));
 await p.keyboard.down('Shift');await cl(300,160);ok('Maj + clic ajoute',await n()===2);await cl(300,160);ok('Maj + clic retire',await n()===1);await dg([-60,-60],[420,300]);await p.keyboard.up('Shift');ok('cadre avec Maj',await n()===2,await n());
 await dg([100,100],[150,140]);ok('groupe déplacé ensemble',await ev("doc.items.slice(0,2).map(i=>[i.x,i.y]).join()")==='150,140,350,200',await ev("doc.items.map(i=>[i.x,i.y]).join()"));
 await key('Control+z');ok('annulé en une fois',await ev("doc.items[0].x")===100&&await n()===0);
 await key('Control+a');ok('tout sélectionner',await n()===3);await p.screenshot({path:path.join(SHOT,'g-panneau.png')});
 const B=()=>ev("doc.items.map(i=>[i.x-i.w/2,i.x+i.w/2,i.y-i.h/2,i.y+i.h/2,i.x,i.y])");
 for(const [a,i] of [['g',0],['d',1],['h',2],['b',3],['c',4],['m',5]]){await p.click(`[data-a=al-${a}]`);await p.waitForTimeout(60);const L=(await B()).map(q=>q[i]);ok('aligner '+a,Math.max(...L)-Math.min(...L)<.2,L);await key('Control+z');await key('Control+a')}
 await p.click('[data-a=sp-x]');{const L=(await B()).sort((a,b)=>a[4]-b[4]);ok('espacer',Math.abs((L[1][0]-L[0][1])-(L[2][0]-L[1][1]))<.3&&L[0][4]===100&&L[2][4]===600,L)}
 await key('ArrowRight');await key('Shift+ArrowDown');ok('flèches',await ev('doc.items[0].x===101&&doc.items[0].y===110'));
 await key('Delete');ok('supprimer le groupe',await ev('doc.items.length')===0);await key('Control+z');ok('annuler la suppression',await ev('doc.items.length')===3);
 await key('Control+a');await key('r');ok('tourner le groupe',await ev('doc.items.every(i=>i.rot===90)'));for(let i=0;i<3;i++)await key('r');await key('Escape');ok('Échap vide la sélection',await n()===0);
 // copier-coller
 await cl(600,220);await key('Control+c');await mv(500,420);await key('Control+v');ok('collé sous la souris',await ev("doc.items.length===4&&doc.items[3].x===500&&doc.items[3].y===420"),await ev("JSON.stringify(doc.items[3])"));
 await key('Control+x');ok('couper',await ev('doc.items.length')===3);await key('Control+v');ok('recoller',await ev('doc.items.length')===4);
 await ev("loadDoc(blank())");await key('Control+v');ok('collé dans un autre plan',await ev('doc.items.length===1&&doc.items[0].type')==='tablebasse');
 ok('identifiants uniques',await ev("(()=>{const L=[...doc.walls,...doc.items,...doc.openings,...doc.texts,...doc.dims].map(o=>o.id);return new Set(L).size===L.length})()"));
 // outil Plusieurs
 await load(F);await key('s');await cl(100,100);await cl(300,160);ok('outil Plusieurs : clics',await n()===2);await cl(100,100);ok('outil Plusieurs : retire',await n()===1);await dg([-60,-60],[800,350]);ok('outil Plusieurs : cadre',await n()===3);await key('Escape');
 // déplacer une pièce qui partage un mur (mur extérieur d'un seul tenant), aller puis retour
 const M="wallT=20;addRoom({x:0,y:0},{x:820,y:420});wallT=10;addWall({x:400,y:0},{x:400,y:420});"+it('pouf',100,100)+it('pouf',600,200)+"doc.names.push({x:200,y:200,name:'Gauche',tint:TINTS[0]},{x:600,y:300,name:'Droite',tint:TINTS[0]});const wl=(x,y)=>doc.walls.find(w=>G.project({x,y},w.a,w.b).d<1);const op=(x,y,kind)=>{const w=wl(x,y);doc.openings.push({id:nid(),kind,wall:w.id,pos:G.project({x,y},w.a,w.b).s,w:80,fh:false,fs:false})};op(200,0,'fenetre');op(600,0,'fenetre');op(400,300,'porte')";
 await load(M);const s0=await snap(),r0=await R(),o0=await ev("JSON.stringify(doc.openings.map(o=>{const q=openingXf(o);return [o.kind,Math.round(q.x),Math.round(q.y)]}).sort())");
 await cl(600,300);ok('pièce choisie',await ev('sel.k')==='room');await p.screenshot({path:path.join(SHOT,'g-piece.png')});await p.click('[data-a=rmove]');await dg([600,300],[902,303]);
 ok('pièce détachée, les deux restent fermées',await R()===r0,await R());ok('meuble, nom et pièce suivent',await ev("doc.items[1].x===900&&doc.items[0].x===100&&nameOf(selRoom()).name")==='Droite',await ev("JSON.stringify([doc.items.map(i=>[i.x,i.y]),sel])"));
 ok('ouvertures : 2 fenêtres et la porte des deux côtés',await ev("doc.openings.filter(o=>o.kind==='fenetre').length===2&&doc.openings.filter(o=>o.kind==='porte').length===2&&doc.openings.every(wallOf)"));await p.screenshot({path:path.join(SHOT,'g-detachee.png')});
 await p.click('[data-a=rmove]');await dg([900,300],[606,298]);ok('calée contre la voisine, murs confondus',await R()===r0&&await ev("doc.walls.filter(w=>w.a.x===400&&w.b.x===400).length")===1,await R());
 ok('ouvertures revenues à l’identique',await ev("JSON.stringify(doc.openings.map(o=>{const q=openingXf(o);return [o.kind,Math.round(q.x),Math.round(q.y)]}).sort())")===o0,await ev("JSON.stringify(doc.openings.map(o=>{const q=openingXf(o);return [o.kind,Math.round(q.x),Math.round(q.y)]}).sort())"));
 await key('Control+z');await key('Control+z');ok('annuler rend le plan de départ',await snap()===s0);
 // copie d'une pièce, collée puis glissée contre l'autre
 await cl(600,300);await key('Control+c');await key('Control+v');ok('pièce collée à côté',await ev("geo().rooms.length===3&&Multi.isOn()&&doc.names.filter(n=>n.name==='Droite').length===2&&doc.items.length===3"),await R());await p.screenshot({path:path.join(SHOT,'g-collee.png')});
 const c=await ev("(()=>{const b=Multi.box();return [(b.x0+b.x1)/2,(b.y0+b.y1)/2,b.x0]})()");await dg([c[0]+40,c[1]+60],[c[0]+40-(c[2]+5-822),c[1]+61]);
 ok('glissée par l’intérieur et accolée',await ev("geo().rooms.length===3&&geo().outlines.length===1"),await ev("JSON.stringify([geo().rooms.length,geo().outlines.length,Multi.box()])"));await p.screenshot({path:path.join(SHOT,'g-accolee.png')});
 await cl(-45,-45);ok('clic dans le vide : plus rien',await n()===0);
 // étage : collé à la même place
 await cl(200,300);await key('Control+c');await ev("addLevel('vide')");await p.waitForTimeout(100);await key('Control+v');ok('collé au même endroit à l’étage',await ev("doc.cur===1&&geo().rooms.length===1&&Math.min(...doc.walls.flatMap(w=>[w.a.x,w.b.x]))===0"),await ev("JSON.stringify(doc.walls.map(w=>[w.a,w.b]))"));
 // exemple : déplacer chaque pièce loin, puis la remettre
 await ev("example()");await p.waitForTimeout(150);const e0=await R();
 for(const nm of await ev("geo().rooms.map(r=>nameOf(r).name)")){
  const x=await ev(`(()=>{const r=geo().rooms.find(r=>nameOf(r).name==='${nm}');const d={mode:'room',r,p0:{x:0,y:0}};shift=true;view.k=1;Multi.drag(d,{x:3000,y:2000});Multi.drop(d);commit();const far=geo().rooms.map(r=>Math.round(r.area)).sort((a,b)=>a-b).join();const nmd=nameOf(selRoom());const d2={mode:'room',r:selRoom(),p0:{x:0,y:0}};Multi.drag(d2,{x:-3000,y:-2000});Multi.drop(d2);commit();shift=false;return [far,geo().rooms.map(r=>Math.round(r.area)).sort((a,b)=>a-b).join(),nmd&&nmd.name,doc.openings.length,doc.items.length,geo().outlines.length]})()`);
  ok('exemple, '+nm+' : aller-retour',x[0]===e0&&x[1]===e0&&x[2]===nm&&x[5]===1,x)}
 const ex=await ev("(()=>{const d=exampleDoc();return [d.openings.length,d.items.length]})()");ok('exemple : ouvertures et meubles tous là',await ev("[doc.openings.length,doc.items.length].join()")===ex.join(),await ev("[doc.openings.length,doc.items.length].join()")+' / '+ex);
 await ev("fit()");await p.screenshot({path:path.join(SHOT,'g-exemple.png')});
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
