const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

let win = null;
const EXT = 'koaplan';
const isPlan = p => typeof p === 'string' && p.toLowerCase().endsWith('.' + EXT);
const argFile = argv => argv.slice(1).find(a => isPlan(a) && fs.existsSync(a)) || null;
const safeName = n => (String(n || 'Plan').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Plan');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = argFile(argv);
    if (f) remember(path.resolve(f));
    if (f) win.webContents.send('open-external', { path: f, data: fs.readFileSync(f, 'utf8') });
  });
  app.whenReady().then(createWindow);
}
app.on('window-all-closed', () => app.quit());

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 620,
    backgroundColor: '#00071a', title: 'Koalaplan', show: false,
    icon: path.join(__dirname, 'src', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.on('closed', () => { win = null; });
}

/* Plans récents : liste gardée par l'appli, affichée à l'accueil */
const recFile = () => path.join(app.getPath('userData'), 'recents.json');
function recents() { try { const l = JSON.parse(fs.readFileSync(recFile(), 'utf8')); return Array.isArray(l) ? l.filter(isPlan) : []; } catch (e) { return []; } }
function setRecents(l) { try { fs.writeFileSync(recFile(), JSON.stringify(l.slice(0, 30))); } catch (e) { /* liste facultative */ } }
const remember = p => setRecents([p, ...recents().filter(x => x !== p)]);

async function guarded(fn) {
  try { return await fn(); } catch (e) { return { error: e.message }; }
}

ipcMain.handle('initial-file', () => guarded(() => {
  const f = argFile(process.argv);
  if (f) remember(path.resolve(f));
  return f ? { path: f, data: fs.readFileSync(f, 'utf8') } : null;
}));

ipcMain.handle('recents', () => guarded(() => {
  const out = [];
  for (const p of recents()) { try { const s = fs.statSync(p); if (s.size < 2e7) out.push({ path: p, time: s.mtimeMs, data: fs.readFileSync(p, 'utf8') }); } catch (e) { /* fichier déplacé ou effacé */ } }
  return out;
}));
ipcMain.handle('forget', (_e, p) => setRecents(recents().filter(x => x !== p)));

ipcMain.handle('open', () => guarded(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Ouvrir un plan', filters: [{ name: 'Plan Koalaplan', extensions: [EXT] }], properties: ['openFile'] });
  if (r.canceled) return null;
  if (isPlan(r.filePaths[0])) remember(r.filePaths[0]);
  return { path: r.filePaths[0], data: fs.readFileSync(r.filePaths[0], 'utf8') };
}));

ipcMain.handle('save', (_e, { path: p, name, data }) => guarded(async () => {
  if (!isPlan(p)) {
    const r = await dialog.showSaveDialog(win, { title: 'Enregistrer le plan', defaultPath: path.join(app.getPath('documents'), safeName(name) + '.' + EXT), filters: [{ name: 'Plan Koalaplan', extensions: [EXT] }] });
    if (r.canceled) return null;
    p = isPlan(r.filePath) ? r.filePath : r.filePath + '.' + EXT;
  }
  // écriture via un fichier temporaire : un plan existant n'est jamais à moitié écrasé
  fs.writeFileSync(p + '.tmp', data, 'utf8');
  fs.renameSync(p + '.tmp', p);
  remember(p);
  return { path: p };
}));

ipcMain.handle('confirm-unsaved', async () => {
  const r = await dialog.showMessageBox(win, { type: 'question', title: 'Koalaplan', message: 'Enregistrer les modifications du plan en cours ?', buttons: ['Enregistrer', 'Ne pas enregistrer', 'Annuler'], defaultId: 0, cancelId: 2, noLink: true });
  return ['save', 'discard', 'cancel'][r.response];
});

ipcMain.handle('export-png', (_e, { name, bytes }) => guarded(async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Exporter en image', defaultPath: path.join(app.getPath('documents'), safeName(name) + '.png'), filters: [{ name: 'Image PNG', extensions: ['png'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  shell.showItemInFolder(r.filePath);
  return { path: r.filePath };
}));

ipcMain.handle('export-csv', (_e, { name, text }) => guarded(async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Exporter le tableau', defaultPath: path.join(app.getPath('documents'), safeName(name) + '.csv'), filters: [{ name: 'Tableau CSV', extensions: ['csv'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, String(text), 'utf8');
  shell.showItemInFolder(r.filePath);
  return { path: r.filePath };
}));

ipcMain.handle('export-pdf', (_e, { name, html, size, landscape }) => guarded(async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Exporter en PDF', defaultPath: path.join(app.getPath('documents'), safeName(name) + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  const tmp = path.join(app.getPath('temp'), 'koalaplan-' + Date.now() + '.html');
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: size === 'A3' ? 'A3' : 'A4', landscape: !!landscape, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    fs.writeFileSync(r.filePath, pdf);
  } finally {
    w.destroy();
    fs.rmSync(tmp, { force: true });
  }
  shell.openPath(r.filePath);
  return { path: r.filePath };
}));

/* ---------- Mises à jour (versions publiées sur GitHub) ---------- */
let upd = null, updState = { state: 'idle' };
const tell = s => { updState = s; if (win) win.webContents.send('update', s); };
function updater() {
  if (upd || !app.isPackaged || process.platform !== 'win32') return upd;
  upd = require('electron-updater').autoUpdater;
  upd.autoDownload = true;
  upd.autoInstallOnAppQuit = true;
  upd.on('update-available', i => tell({ state: 'downloading', version: i.version, percent: 0 }));
  upd.on('download-progress', p => tell({ ...updState, state: 'downloading', percent: Math.round(p.percent) }));
  upd.on('update-not-available', () => tell({ state: 'latest' }));
  upd.on('update-downloaded', i => tell({ state: 'ready', version: i.version }));
  upd.on('error', e => tell({ state: 'error', message: String(e && e.message || e).split('\n')[0] }));
  return upd;
}
ipcMain.handle('check-update', async () => {
  const u = updater();
  if (!u) return { state: 'unavailable' };
  if (updState.state !== 'ready' && updState.state !== 'downloading') { try { await u.checkForUpdates(); } catch (e) { /* signalé par l'événement error */ } }
  return updState;
});
ipcMain.on('install-update', () => { if (upd && updState.state === 'ready') upd.quitAndInstall(true, true); });

ipcMain.on('title', (_e, t) => { if (win) win.setTitle(String(t)); });
