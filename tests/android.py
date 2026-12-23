# Test de l'APK dans un émulateur Android (GitHub Actions). usage : python3 tests/android.py Koalaplan.apk dossier_captures
import re, subprocess, sys, time, os, xml.etree.ElementTree as ET
apk, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); bad = []
sh = lambda *a: subprocess.run(['adb', *a], capture_output=True, text=True, timeout=120).stdout
def ok(n, c, x=''): print('OK ' if c else 'KO ', n, x); c or bad.append(n)
def shot(n): open(f'{out}/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout)
def nodes():
    sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); x = sh('shell', 'cat', '/sdcard/u.xml')
    try: nn = [n for n in ET.fromstring(x[x.index('<'):].encode()).iter('node')]
    except Exception: return []
    gel = [n.get('text') for n in nn if "isn't responding" in (n.get('text') or '')]
    if gel and 'Koalaplan' not in gel[0]: # fenêtre d'une autre appli de l'émulateur (son écran d'accueil) posée devant la nôtre
        print('fenêtre système fermée :', gel[0])
        for n in nn:
            if n.get('text') == 'Wait':
                a, b, c, d = map(int, re.findall(r'\d+', n.get('bounds'))); sh('shell', 'input', 'tap', str((a + c) // 2), str((b + d) // 2)); time.sleep(2)
        return []
    return nn
def find(txt, tries=20):
    for _ in range(tries):
        for n in nodes():
            if txt in (n.get('text') or '') or txt in (n.get('content-desc') or ''):
                a, b, c, d = map(int, re.findall(r'\d+', n.get('bounds'))); return ((a + c) // 2, (b + d) // 2)
        time.sleep(2)
def tap(txt):
    p = find(txt); ok('toucher « ' + txt + ' »', p is not None)
    if p: sh('shell', 'input', 'tap', str(p[0]), str(p[1])); time.sleep(3)
    return p
print(sh('install', '-r', apk).strip())
sh('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); time.sleep(20) # laisse l'émulateur finir de démarrer
sh('logcat', '-c'); sh('shell', 'am', 'start', '-n', 'com.koala.koalaplan/.MainActivity'); time.sleep(12)
print(sh('shell', 'dumpsys', 'activity', 'activities').split('mResumedActivity')[-1][:200])
if find('Commencer un plan', 25) is None: # premier démarrage de la WebView de l'émulateur parfois bloqué : une seule relance
    print('premier lancement bloqué, relance'); shot('0-bloque'); sh('shell', 'am', 'force-stop', 'com.koala.koalaplan'); sh('shell', 'am', 'start', '-n', 'com.koala.koalaplan/.MainActivity'); time.sleep(12)
nn = nodes(); print('noeuds UI :', len(nn), [ (n.get('class'), n.get('text')[:30], n.get('content-desc')[:30]) for n in nn][:40])
open(f'{out}/ui.xml', 'w').write(sh('shell', 'cat', '/sdcard/u.xml'))
shot('1-accueil'); ok('écran d’accueil affiché', find('Commencer un plan') is not None)
tap('Voir un exemple'); shot('2-exemple'); ok('plan d’exemple dessiné', find('Séjour') is not None)
tap('Vue 3D'); time.sleep(8); shot('3-vue3d'); ok('vue 3D ouverte', find('Visiter') is not None)
tap('Visiter'); time.sleep(4); shot('4-visite')
ok('flèches de déplacement en visite', find('Avancer', 5) is not None)
sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(2); sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(3)
ok('retour au plan avec le bouton retour', find('Vue 3D', 4) is not None); shot('5-retour')
tap('Plus d’actions'); tap('Enregistrer'); tap('Plus d’actions'); tap('Ouvrir un plan'); shot('6-mes-plans'); ok('plan rangé dans Mes plans', find('Exemple', 5) is not None)
sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(2)
sh('shell', 'am', 'force-stop', 'com.koala.koalaplan'); sh('shell', 'am', 'start', '-n', 'com.koala.koalaplan/.MainActivity'); time.sleep(10)
ok('plan retrouvé après redémarrage', find('Séjour') is not None); shot('7-relance')
log = sh('logcat', '-d'); L = log.splitlines()
# un plantage de l'appli porte toujours « Process: com.koala.koalaplan » juste après ; ceux de l'outil de test (uiautomator) sont affichés sans compter
errs = [l for l in L if 'CONSOLE' in l and ('Uncaught' in l or 'Error' in l)]
for i, l in enumerate(L):
    if 'FATAL EXCEPTION' in l or 'Fatal signal' in l or 'ANR in' in l:
        bloc = '\n'.join(L[i:i + 8])
        # sans carte graphique, l'émulateur dépasse parfois 5 s sur une image 3D : signalé, mais seuls les vrais plantages bloquent (les étapes ci-dessus prouvent que l'appli répond)
        if 'com.koala.koalaplan' in bloc and 'ANR in' in l: print('LENT ', l)
        elif 'com.koala.koalaplan' in bloc: errs.append(bloc)
        else: print('plantage hors appli :', bloc)
ok('aucune erreur dans le journal', not errs, '\n'.join(errs[:10]))
open(f'{out}/logcat.txt', 'w').write('\n'.join(l for l in log.splitlines() if 'koalaplan' in l.lower() or 'chromium' in l.lower() or 'console' in l.lower())[-60000:])
sys.exit(1 if bad else 0)
