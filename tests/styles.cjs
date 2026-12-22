// Styles de plan : choix, miniatures, enregistrement, exports, sols et textes déplacés. usage : node tests/styles.cjs <exécutable> [appli]
const {_electron}=require('playwright-core');const fs=require('fs'),os=require('os'),path=require('path');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'kps-')),SHOT=process.env.SHOTS||T;fs.mkdirSync(SHOT,{recursive:true});let bad=0;
(async()=>{const a=await _electron.launch({executablePath:process.argv[2],args:[...process.argv.slice(3),'--no-sandbox','--enable-unsafe-swiftshader','--user-data-dir='+path.join(T,'ud')],timeout:60000});const p=await a.firstWindow();await p.waitForSelector('#ver:not(:empty)',{state:'attached',timeout:30000});p.setDefaultTimeout(20000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()=='error'&&!/GL Driver/.test(m.text()))err.push(m.text())});await p.waitForTimeout(700);
const ev=f=>p.evaluate(f),ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'OK ':'KO ',n,x)};

const pick=async k=>{await p.click('#style');await p.waitForSelector('.styles');await p.click(`.styles [data-a=${k}]`);await p.waitForTimeout(250)};
await p.click('#style');ok('4 miniatures, même sans plan',await p.locator('.styles svg').count()===4&&await ev('doc.walls.length')===0);await p.screenshot({path:path.join(SHOT,'st-choix.png')});await p.click('.sdlg .r [data-a=""]');
await p.click('#ex');await p.waitForTimeout(300);ok('style simple par défaut',await ev('styleKey()')==='simple');
// aucune cote ni aucun nom sur un meuble, une porte ou un autre texte
const cross=`(()=>{const T=[...svg.querySelectorAll('g[pointer-events=none] > text')].filter(t=>!t.closest('[data-k]')).map(t=>[t.textContent,t.getBoundingClientRect()]);const I=[...svg.querySelectorAll('[data-k=items]')].filter(g=>!FU.all[doc.items.find(i=>i.id===g.dataset.id).type].low).map(g=>[g.dataset.id,g.querySelector('.hit').getBoundingClientRect()]);const h=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2;const o=[];for(const [n,t] of T)for(const [m,i] of I)if(h(t,i))o.push(n+' / '+doc.items.find(x=>x.id===m).type);T.forEach(([n,t],i)=>T.slice(i+1).forEach(([m,u])=>{if(h(t,u)&&!(/m²/.test(m)))o.push(n+' / '+m)}));return o})()`;
ok('exemple : textes dégagés',(await ev(cross)).length===0,await ev(cross));
// même contrôle avec une police plus large, comme sur d'autres appareils
await ev("window.__tw=CanvasRenderingContext2D.prototype.measureText;CanvasRenderingContext2D.prototype.measureText=function(t){return {width:__tw.call(this,t).width*1.15}};doc.style='nb';cache=null;draw()");ok('police large : nom réduit et dégagé',await ev("layout().names.every(n=>n.free)&&layout().names.some(n=>n.k<1)"),await ev("JSON.stringify(layout().names.map(n=>[n.k,n.free]))"));await ev("CanvasRenderingContext2D.prototype.measureText=__tw;delete doc.style;cache=null;draw()");
const hits=await ev("svg.querySelectorAll('[data-k]').length");
for(const k of ['nb','couleur','bleu']){await pick(k);ok('style '+k,await ev('doc.style')===k&&await ev(`!!svg.querySelector('.ps-${k}')`));ok(k+' : textes dégagés',(await ev(cross)).length===0,await ev(cross));
 ok(k+' : tout reste sélectionnable',await ev("svg.querySelectorAll('[data-k]').length")===hits);
 const q=await ev("(()=>{const r=svg.getBoundingClientRect(),f=(x,y)=>[r.left+(x-view.x)*view.k,r.top+(y-view.y)*view.k];return [f(150,350),f(440,560),f(400,0)]})()");
 await p.mouse.click(...q[0]);await p.waitForTimeout(80);ok(k+' : pièce',await ev("sel&&sel.k")==='room');await p.mouse.click(...q[1]);await p.waitForTimeout(80);ok(k+' : meuble',await ev("sel&&sel.k")==='items');await p.mouse.click(...q[2]);await p.waitForTimeout(80);ok(k+' : mur',await ev("sel&&sel.k")==='walls');await p.screenshot({path:path.join(SHOT,'st-'+k+'-sel.png')});await p.keyboard.press('Escape');await p.waitForTimeout(80);
 await p.screenshot({path:path.join(SHOT,'st-'+k+'.png')});
 const im=await ev(`(async()=>{let r;const n=native.exportPng;try{window.__n=x=>{r=x}}catch(e){}const b=bounds(showDims),m=40,W=b.w+80,H=b.h+80;const s='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="'+[b.x-m,b.y-m,W,H].join(' ')+'">'+Styles.sheet(styleKey(),b.x-m,b.y-m,W,H)+sheetSVG()+'</svg>';const i=new Image();i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);await i.decode();const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(i,0,0);return {px:[...g.getImageData(3,3,1,1).data],url:c.toDataURL()}})()`);
 ok(k+' : image',k==='bleu'?im.px[2]>im.px[0]+40:im.px[0]===255,im.px);fs.writeFileSync(path.join(SHOT,'st-'+k+'-png.png'),Buffer.from(im.url.split(',')[1],'base64'));
 fs.writeFileSync(path.join(SHOT,'st-'+k+'.html'),await ev("pdfPage('A4').html"));
 ok(k+' : relu',await ev("sanitize(JSON.parse(JSON.stringify(doc))).style")===k)}
await p.keyboard.press('Control+z');await p.waitForTimeout(100);ok('annuler revient au style d’avant',await ev('doc.style')==='couleur');
ok('sols automatiques',await ev("geo().rooms.map(r=>nameOf(r).name+':'+floorOf(r)).sort().join()")==='Chambre:parquet,Couloir:pierre,Salle de bain:carrelage,Séjour:parquet,WC:carrelage',await ev("geo().rooms.map(r=>nameOf(r).name+':'+floorOf(r)).join()"));
await ev("setName(geo().rooms.find(r=>nameOf(r).name==='Chambre'),{sol:'beton'})");await p.waitForTimeout(100);ok('sol changé à la main',await ev(`svg.innerHTML.includes('url(#ps-c-beton)')`));
ok('style inconnu ignoré',await ev("sanitize({...JSON.parse(JSON.stringify(doc)),style:'constructor'}).style")===undefined);
await p.click('#lvb [data-lv="+"]');await p.click('.sdlg [data-a=ext]');await p.waitForTimeout(200);await pick('bleu');await p.screenshot({path:path.join(SHOT,'st-etage.png')});ok('style commun aux étages',await ev("doc.style")==='bleu');
const t0=await ev("(()=>{const t=performance.now();for(let i=0;i<20;i++)draw();return (performance.now()-t)/20})()");console.log('dessin ms',t0.toFixed(1));
await pick('simple');ok('retour au style simple',await ev("doc.style")===undefined);
await p.click('#v3d');await p.waitForSelector('#v3x',{state:'hidden',timeout:60000});ok('3D toujours ouverte',await ev('View3D.opened'));
console.log('erreurs',err);await a.close();process.exit(bad||err.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
