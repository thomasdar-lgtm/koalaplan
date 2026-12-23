# Interface téléphone et tactile, dans Chromium. usage : python3 tests/mobile.py [largeur hauteur]
import json,mimetypes,os,sys
from playwright.sync_api import sync_playwright as S
KP='''(()=>{const st={};window.KP={list:()=>JSON.stringify(Object.keys(st).map(n=>({name:n,time:Date.now()}))),exists:n=>n in st,read:n=>st[n]||'',remove:n=>{delete st[n]},write:(n,d)=>{st[n]=d;return ''},
exportFile:(n,b,m)=>{window.__exp=[n,m,b.length];return ''},printPdf:(n,h,s,l)=>{window.__pdf=[n,s,l,h.length]},initialFile:()=>'',version:()=>'1.6.0',checkUpdate:()=>setTimeout(()=>__kp.emit('update',{state:'available',version:'9.9.9'}),50),
installUpdate:()=>{window.__inst=1;__kp.emit('update',{state:'downloading',version:'9.9.9',percent:42})},exit:()=>{window.__exit=1}};window.__st=st})()'''
with S() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (412,915)
    c=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2.6 if W<700 else 1.5,is_mobile=W<700,has_touch=True)
    g=c.new_page();g.set_default_timeout(20000);err=[];g.on('pageerror',lambda e:err.append(str(e)));g.on('console',lambda m:err.append(m.text) if m.type=='error' else None)
    def serve(r):
        f=os.path.join(os.path.dirname(__file__),'..','src')+'/'+r.request.url.split('/www/')[1].split('?')[0]
        r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'text/javascript')
    g.route('https://app.test/www/**',serve);g.add_init_script(KP)
    g.goto('https://app.test/www/index.html');g.wait_for_timeout(800)
    ev=g.evaluate;bad=[];ok=lambda n,c,x='':(print('OK ' if c else 'KO ',n,x),None if c else bad.append(n))
    g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m0.png')
    T=lambda x,y:(g.touchscreen.tap(*ev(f'(()=>{{const r=svg.getBoundingClientRect();return [r.left+({x}-view.x)*view.k,r.top+({y}-view.y)*view.k]}})()')),g.wait_for_timeout(120))
    # tracer une pièce au doigt (glisser)
    def swipe(a,b,steps=8):
        cdp=c.new_cdp_session(g);pa=ev(f'(()=>{{const r=svg.getBoundingClientRect();return [r.left+({a[0]}-view.x)*view.k,r.top+({a[1]}-view.y)*view.k]}})()');pb=ev(f'(()=>{{const r=svg.getBoundingClientRect();return [r.left+({b[0]}-view.x)*view.k,r.top+({b[1]}-view.y)*view.k]}})()')
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':pa[0],'y':pa[1]}]})
        for i in range(1,steps+1):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':pa[0]+(pb[0]-pa[0])*i/steps,'y':pa[1]+(pb[1]-pa[1])*i/steps}]});g.wait_for_timeout(16)
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});g.wait_for_timeout(80)
    def pinch(cx,cy,d0,d1):
        cdp=c.new_cdp_session(g)
        pts=lambda d:[{'x':cx-d/2,'y':cy,'id':1},{'x':cx+d/2,'y':cy,'id':2}]
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts(d0)})
        for i in range(1,9):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts(d0+(d1-d0)*i/8)});g.wait_for_timeout(16)
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});g.wait_for_timeout(80)
    g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m0.png');(g.evaluate("JSON.stringify([...document.querySelectorAll('nav button')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.tool,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),getComputedStyle(b).display]}))"));(g.evaluate("JSON.stringify(['body','header','nav','main','aside','footer'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]}))"))
    ev("$('#docname').value='Maison de Thomas avec agrandissement côté jardin'");fz=ev("(()=>{const b=$('#more').getBoundingClientRect(),z=$('#zoom').getBoundingClientRect();return [b.right,z.right,innerWidth]})()");ok('rien ne déborde avec un nom long',fz[0]<=fz[2] and fz[1]<=fz[2],fz)
    g.add_style_tag(content='#docname{field-sizing:fixed!important}');fz=ev("$('#more').getBoundingClientRect().right<=innerWidth");ok('rien ne déborde sur un Android plus ancien',fz)
    ev("$('#docname').value=doc.name")
    ev("example()");g.wait_for_timeout(300);(g.tap('#more'),g.tap('#moreMenu [data-p="#style"]')) if g.is_visible('#more') else g.tap('#style');g.wait_for_timeout(300);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/style-choix.png')
    ok('choix du style dans l’écran',ev("(()=>{const r=$('.sdlg>div').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()"));g.tap('.styles [data-a=couleur]');g.wait_for_timeout(300);ok('style changé au doigt',ev("doc.style")=='couleur');g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/style-couleur.png');ev("loadDoc(blank())");g.wait_for_timeout(200)
    ev("example()");g.wait_for_timeout(300);g.tap('[data-tool=multi]');g.wait_for_timeout(100);swipe((640,-15),(1060,370));ok('cadre au doigt',ev('Multi.isOn()&&Multi.count()>=3'),ev('Multi.count()'));ok('le plan reste visible',W>700 or not ev("document.body.classList.contains('sheet')"));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/groupe1.png')
    if W<=700:
        ok('bouton du groupe','éléments' in g.inner_text('#sheetb'),g.inner_text('#sheetb'));g.tap('#sheetb');g.wait_for_timeout(300);ok('actions du groupe',g.is_visible('[data-a=dup]'));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/groupe2.png');n0=ev('doc.items.length');g.tap('[data-a=dup]');g.wait_for_timeout(300);ok('dupliqué au doigt',ev('doc.items.length')>n0 and not ev("document.body.classList.contains('sheet')"));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/groupe3.png')
        ev("example()");g.wait_for_timeout(200);T(250,330);g.wait_for_timeout(300);ok('pièce touchée',ev("sel&&sel.k")=='room',ev('JSON.stringify(sel)'));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/groupe4.png');g.tap('[data-a=rmove]');g.wait_for_timeout(300);ok('panneau fermé pour déplacer',not ev("document.body.classList.contains('sheet')"));z=ev('geo().rooms.length');swipe((250,330),(150,460));ok('pièce déplacée au doigt',ev('geo().rooms.length')==z and ev('Math.min(...doc.walls.map(w=>w.a.x))')<-50,ev('Math.min(...doc.walls.map(w=>w.a.x))'))
    ev("example()");g.wait_for_timeout(200)
    g.wait_for_timeout(500)
    if W<=700:g.tap('#more');g.tap('#moreMenu [data-p="#metres"]')
    else:g.tap('#panel [data-a=metres]')
    if not g.query_selector('.metre'):g.wait_for_timeout(700);g.query_selector('.metre') or (g.tap('#more') or g.tap('#moreMenu [data-p="#metres"]') if W<=700 else g.tap('#panel [data-a=metres]')) # un toucher suivant un glissement simulé est parfois perdu
    g.wait_for_timeout(300);ok('métrés dans l’écran',ev("(()=>{const r=$('.metre>div').getBoundingClientRect(),b=$('.metre .mb');return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth})()"));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/metres1.png')
    g.tap('[data-x=csv]');g.wait_for_timeout(200);ok('tableau enregistré au doigt',ev('window.__exp&&__exp[1]')=='text/csv',ev('__exp'));g.tap('[data-x=pdf]');g.wait_for_timeout(200);ok('métrés imprimés',ev('window.__pdf&&__pdf[0]')=='Exemple - Métrés',ev('__pdf'))
    ev("$('.metre .mb').scrollTop=9999");g.wait_for_timeout(100);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/metres2.png');ok('retour : ferme les métrés',ev('back()') and not ev("!!$('.metre')"))
    ev("loadDoc(blank())");g.wait_for_timeout(200)
    if W>700: # tablette : tout doit tenir dans la barre du haut ; la suite ne concerne que le téléphone
        ev("doc.name='Maison de Thomas avec agrandissement côté jardin et garage';setDirty(true)")
        ok('barre du haut dans l’écran',ev("[...document.querySelectorAll('header button')].every(b=>b.getBoundingClientRect().right<=innerWidth)"));ok('exports accessibles',g.is_visible('#export') or g.is_visible('#more'));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/tablette.png');print('erreurs',err);sys.exit(1 if bad or err else 0)
    g.tap('#start');ev('view.k=.5;view.x=-100;view.y=-240;render()');g.wait_for_timeout(50)
    swipe((0,0),(420,340));ok('pièce tracée au doigt',ev('geo().rooms.length')==1,ev('JSON.stringify(geo().rooms.map(r=>Math.round(r.area)))'))
    k0=ev('view.k');pinch(W/2,H/2,100,260);ok('zoom à deux doigts',ev('view.k')>k0*2,f"{k0} -> {ev('view.k')}");ok('pincement sans effet sur le plan',ev('doc.walls.length')==4)
    ev('fit()');g.wait_for_timeout(50)
    g.tap('[data-tool=select]');T(210,1);g.wait_for_timeout(100);ok('mur choisi au doigt (près du trait)',ev("sel&&sel.k")=='walls');ok('panneau du bas ouvert',ev("document.body.classList.contains('sheet')"));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m1.png')
    g.tap('#sheetx');g.wait_for_timeout(250);ok('panneau refermé',not ev("document.body.classList.contains('sheet')"))
    g.tap('[data-tool=porte]');T(0,170);ok('porte posée au doigt',ev('doc.openings.length')==1)
    g.tap('#sheetx') if ev("document.body.classList.contains('sheet')") else None;g.wait_for_timeout(250)
    g.tap('#sheetb');g.wait_for_timeout(250);ok('bouton Meubles',ev("document.body.classList.contains('sheet')"));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m2.png')
    g.tap('[data-add=canape]');g.wait_for_timeout(250);ok('panneau fermé pour poser',not ev("document.body.classList.contains('sheet')"));ok('bouton Annuler visible',g.is_visible('#fin'))
    T(200,80);ok('canapé posé',ev('doc.items.length')==1)
    g.tap('[data-tool=mur]');T(100,350);ok('Terminer le mur affiché',g.inner_text('#fin')=='Terminer le mur');T(100,500);T(300,500);g.tap('#fin');ok('mur en 2 segments',ev('doc.walls.length')>=6,ev('doc.walls.length'))
    ok('retour Android : annule l’outil',ev('back()') and ev('tool')=='select')
    g.tap('#more');g.wait_for_timeout(100);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m3.png');g.tap('#moreMenu [data-p="#save"]');g.wait_for_timeout(200);ok('enregistré dans Mes plans',ev("Object.keys(__st).join()")=='Nouveau plan.koaplan',ev("Object.keys(__st).join()"))
    g.tap('#more');g.tap('#moreMenu [data-p="#png"]');g.wait_for_timeout(1500);ok('image PNG',ev('window.__exp&&__exp[1]')=='image/png',ev("$('#toast').textContent"))
    g.tap('#more');g.tap('#moreMenu [data-p="#pdf4"]');g.wait_for_timeout(300);ok('impression PDF',ev('window.__pdf&&__pdf[1]')=='A4')
    ev("loadDoc(blank())");g.tap('#more');g.tap('#moreMenu [data-p="#open"]');g.wait_for_timeout(200);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m4.png');ok('vignette dessinée',ev("(()=>{const i=$('.home .file img');return i&&!i.hidden&&i.naturalWidth>0})()"));g.tap('.home .file [data-o]');g.wait_for_timeout(300);ok('rouvert depuis Mes plans',ev('doc.walls.length')>=6)
    g.wait_for_timeout(3500);ok('bannière de mise à jour',g.is_visible('#upd'),g.inner_text('#updv'));g.tap('#updgo');g.wait_for_timeout(100);ok('téléchargement affiché','42' in g.inner_text('#updv'))
    g.tap('#updno')
    g.tap('#v3d');g.wait_for_selector('#v3x',state='hidden',timeout=60000);g.wait_for_timeout(500);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m5.png')
    g.tap('#v3-walk');g.wait_for_timeout(300);ok('flèches de visite au doigt',g.is_visible('#v3p'));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m6.png')
    ev('View3D.back()');g.tap('#v3-roof');g.tap('#v3-g');g.wait_for_timeout(500);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m7.png');
    for bt,mn in (('#v3-s','#v3sn'),('#v3-m','#v3mp')):
        g.tap(bt);g.wait_for_timeout(500);bx=g.eval_on_selector(mn,'e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.bottom,innerWidth,innerHeight]}');ok('menu '+mn+' dans l’écran',bx[0]>=0 and bx[1]<=bx[3] and bx[2]<=bx[4],bx);g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/'+mn[1:]+'.png');g.tap(bt)
    g.tap('#v3-g');g.wait_for_timeout(200);bx=g.eval_on_selector('#v3g','e=>{const r=e.getBoundingClientRect();return [r.left,r.right,innerWidth]}');ok('menu Toit dans l’écran',bx[0]>=0 and bx[1]<=bx[2],bx);g.tap('#v3-g');g.tap('#v3-walk');g.wait_for_timeout(200)
    ok('retour : quitte la visite',ev('back()') and ev('View3D.debug.mode')=='over');ok('retour : ferme la 3D',ev('back()') and not ev('View3D.opened'))
    # outil Toit au doigt
    ev("loadDoc(blank());wallT=20;addRoom({x:0,y:0},{x:600,y:500});addRoom({x:600,y:0},{x:900,y:500});commit();fit()");g.wait_for_timeout(150);g.tap('[data-tool=toit]');g.wait_for_timeout(150)
    ev("doc.toits=[PansGeo.clean({x:300,y:250,w:520,h:620,rot:90,type:'p2',z:400})];commit()");T(200,100);ok('toit choisi au doigt',ev('Toits.sel')==0);q=ev("(()=>{const A=PansGeo.axes(doc.toits[0]),e=[[0,310],[0,-310]].map(v=>A.at(...v)).sort((a,b)=>b.x-a.x)[0];return [e.x,e.y]})()");swipe(q,(905,q[1]));ok('pan prolongé au doigt',abs(ev('doc.toits[0].h')-920)<1 and ev('doc.toits[0].z')==400,ev('JSON.stringify(doc.toits[0])'))
    g.wait_for_timeout(500);g.tap('#sheetb');g.wait_for_timeout(300)
    ok('réglages du toit affichés',g.is_visible('[data-f=tpitch]'));g.screenshot(path=os.environ.get('SHOTS','/tmp')+'/m8.png');g.tap('#panel [data-v=p4]');ok('forme changée au doigt',ev('doc.toits[0].type')=='p4');ev("setTool('select');sheetOpen=false;sel=null;panel()")
    ok('retour à vide : quitter',ev('back()')==False)
    print('erreurs',err);sys.exit(1 if bad or err else 0)
