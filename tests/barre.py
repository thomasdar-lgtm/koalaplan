# Sur une tablette Android 15 sans encoche, l'appli ne passe ni sous le bandeau du haut ni sous la barre du bas.
# usage : python3 tests/barre.py Koalaplan.apk dossier_captures [ancien.apk : mesuré pour comparer, sans compter]
import re, subprocess, sys, time, os, xml.etree.ElementTree as ET
apk, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); bad = []; P = 'com.koala.koalaplan'
sh = lambda *a: subprocess.run(['adb', *a], capture_output=True, text=True, timeout=180).stdout
def shot(n): open(f'{out}/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout)
def nodes():
    sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); x = sh('shell', 'cat', '/sdcard/u.xml')
    try: nn = list(ET.fromstring(x[x.index('<'):].encode()).iter('node'))
    except Exception: return []
    if any("isn't responding" in (n.get('text') or '') for n in nn):
        for n in nn:
            if n.get('text') == 'Wait': b = box(n); sh('shell', 'input', 'tap', str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2)); time.sleep(3)
        return []
    return nn
box = lambda n: list(map(int, re.findall(r'\d+', n.get('bounds'))))
def find(txt, tries=15):
    for _ in range(tries):
        for n in nodes():
            if txt in (n.get('text') or '') or txt in (n.get('content-desc') or ''): return box(n)
        time.sleep(2)
start = lambda: (sh('shell', 'am', 'start', '-n', P + '/.MainActivity'), time.sleep(12))
def barres():
    d = sh('shell', 'dumpsys', 'window'); r = {}
    for k in ('statusBars', 'navigationBars'):
        for m in re.finditer(r'type=' + k + r'\b[^\n]*?frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\]', d):
            f = tuple(map(int, m.groups()))
            if f[3] > f[1]: r[k] = f
    return r
def mesure(nom, compte):
    if find('Voir un exemple', 25) is None: start()
    b = find('Voir un exemple'); 
    if b: sh('shell', 'input', 'tap', str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2)); time.sleep(5)
    for sens, rot in (('paysage', '0'), ('portrait', '1')):
        sh('shell', 'settings', 'put', 'system', 'user_rotation', rot); time.sleep(8)
        v = find('Vue 3D'); w = next((box(n) for n in nodes() if n.get('class') == 'android.webkit.WebView'), None); r = barres(); shot(f'barre-{nom}-{sens}')
        haut = r.get('statusBars', (0, 0, 0, 0))[3]; bas = r.get('navigationBars', (0, 10**6, 0, 0))[1]
        c = bool(v and w and haut > 0 and v[1] >= haut and w[1] >= haut and w[3] <= bas)
        print('OK ' if c else 'KO ' if compte else 'AVANT', f'{nom} {sens} : bandeau jusqu’à {haut}, page {w}, bouton Vue 3D {v}, barre du bas à {bas}')
        if compte and not c: bad.append(sens)
    sh('shell', 'settings', 'put', 'system', 'user_rotation', '0')
sh('wait-for-device'); time.sleep(25); sh('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0'); print(sh('shell', 'wm', 'size').strip(), sh('shell', 'getprop', 'ro.build.version.sdk').strip())
if len(sys.argv) > 3: sh('install', '-r', sys.argv[3]); start(); mesure('ancienne', False); sh('uninstall', P)
print(sh('install', '-r', apk).strip()); start(); mesure('nouvelle', True)
sys.exit(1 if bad else 0)
