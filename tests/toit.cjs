// Toit et extérieur en 3D. usage : node tests/toit.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kpt-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{
 const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--enable-unsafe-swiftshader','--user-data-dir='+path.join(T,'ud')],timeout:60000});
 const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(30000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()=='error')err.push(m.text())});await p.waitForTimeout(800);
 const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)},shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:path.join(SHOT,n+'.png')})};
 const D='View3D.debug',open=async()=>{await p.click('#v3d');await p.waitForSelector('#v3x',{state:'hidden',timeout:60000});await p.waitForTimeout(400)};
 // aucun trou : tout point du contour est couvert par un pan, au-dessus des murs
 const holes=(P,ab,o)=>ev(`(()=>{const P=${JSON.stringify(P)}.map(([x,y])=>({x,y})),A=${JSON.stringify(ab)}.map(q=>q.map(([x,y])=>({x,y}))),r=Roof.roofFor(P,A,Roof.clean(${JSON.stringify(o)}));let m=0;for(let x=7;x<1400;x+=31)for(let y=7;y<1400;y+=31){const p={x,y};if(!G.inside(p,P)||A.some(q=>G.inside(p,q)))continue;const h=Roof.heightAt(r,p);if(h==null||h<-1)m++}return m})()`);
 const Lp=[[0,0],[540,0],[540,1058],[880,1058],[880,1250],[0,1250]],Rp=[[0,0],[1000,0],[1000,700],[0,700]];
 for(const t of ['p2','p4','p1'])ok('couverture sans trou '+t,await holes(Lp,[],{type:t})===0&&await holes(Rp,[[[0,0],[600,0],[600,700],[0,700]]],{type:t})===0);
 await p.click('#ex');await p.waitForTimeout(300);await open();ok('toit masqué au départ',await ev(D+'.roofG.visible')===false);
 await p.click('#v3-roof');await shot('toit-2pans');ok('toit affiché',await ev(D+'.roofG.visible&&'+D+'.roofG.children.length>=4'));ok('cheminée au-dessus du toit',await ev(D+'.roofTop')>250+165,await ev(D+'.roofTop'));
 await p.click('#v3-g');await p.selectOption('[data-g=type]','p4');await p.selectOption('[data-g=cover]','ardoise');await p.selectOption('[data-g=site]','pelouse');
 await ev("(()=>{const i=document.querySelector('[data-g=pitch]');i.value=35;i.dispatchEvent(new Event('change',{bubbles:true}))})()");await shot('toit-4pans');
 ok('réglages enregistrés dans le plan',await ev("JSON.stringify([doc.roof.type,doc.roof.cover,doc.roof.pitch,doc.site])")==='["p4","ardoise",35,"pelouse"]');ok('plan relu à l’identique',await ev('(()=>{const d=sanitize(JSON.parse(JSON.stringify(doc)));return d.roof.type==="p4"&&d.site==="pelouse"})()'));
 await p.selectOption('[data-g=type]','plat');await shot('toit-plat');await p.selectOption('[data-g=type]','p1');await shot('toit-1pan');await p.keyboard.press('Escape');ok('Échap ferme le menu, pas la 3D',await p.isHidden('#v3g')&&await ev('View3D.opened'));
 await p.click('#v3-cut');await p.waitForTimeout(200);ok('murs coupés : toit retiré',await ev(D+'.roofG.visible')===false);
 await p.keyboard.press('Escape');await p.waitForTimeout(100);
 // étage partiel, extérieur complet
 await ev(`(()=>{doc.roof=Roof.clean({type:'p2',cover:'claire'});doc.site='pelouse';addLevel('vide');wallT=20;addRoom({x:0,y:0},{x:600,y:720});const W=doc.walls[0];doc.openings.push({id:nid(),kind:'fenetre',wall:W.id,pos:300,w:120,fh:false,fs:false});commit();setLevel(0);
  const it=(type,x,y,rot,w,h)=>{const f=FU.all[type];doc.items.push({id:nid(),type,x,y,w:w||f.w,h:h||f.h,rot:rot||0,flip:false,label:''})};
  it('terrasse',300,930,0,560,380);it('piscine',900,1150,0,700,350);it('allee',1180,360,0,300,120);it('cloture',500,-250,0,1900);it('muret',-450,500,90,1500);it('portail',1450,360,90);it('grillage',1450,-20,90,460);it('grillage',1450,960,90,850);it('haie',400,1500,0,1500);it('arbre',-250,1150);it('pergola',300,900,0,380,280);it('abri',-220,-90);it('carport',1230,40,0,300,500);it('voiture',1230,40);it('gravier',1230,40,0,340,520);it('borne',1050,280);it('portillon',-450,1300,90);it('dalle',-220,200,0,200,200);commit();fit()})()`);
 await p.waitForTimeout(200);await p.screenshot({path:path.join(SHOT,'ext-2d.png')});await open();await p.click('#v3-roof');await shot('ext-toit');ok('niveaux tous visibles avec le toit',await ev(D+'.LV.every(L=>L.g.visible)'));
 ok('appentis limité sous les fenêtres de l’étage',await ev("Roof.roofFor("+D+".LV[0].outs[0],"+D+".LV[1].outs,Roof.clean(doc.roof),150).slopes.length")>0);
 await p.click('#v3-walk');await p.waitForTimeout(400);ok('la visite commence au rez-de-chaussée',await ev(D+'.wl')===0);ok('visite : maison entière autour',await ev(D+'.roofG.visible&&'+D+'.LV[1].g.visible'));
 ok('on peut sortir au jardin',await ev(D+'.free(300,1000)'));ok('la clôture arrête',await ev(D+'.free(500,-250)')===false);
 await p.click('#v3r [data-out]');await shot('ext-visite');ok('départ dehors, hors de la maison',await ev("(()=>{const D=View3D.debug,[x,y]=D.pos;return D.free(x,y)&&!D.LV[0].outs.some(o=>G.inside({x,y},o))})()"),await ev('JSON.stringify('+D+'.pos)'));
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');ok('retour au plan',await ev('View3D.opened')===false);
 console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)
})().catch(e=>{console.error(e);process.exit(1)});
