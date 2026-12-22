const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  initialFile: () => ipcRenderer.invoke('initial-file'),
  recents: () => ipcRenderer.invoke('recents'),
  forget: p => ipcRenderer.invoke('forget', p),
  open: () => ipcRenderer.invoke('open'),
  save: a => ipcRenderer.invoke('save', a),
  confirmUnsaved: () => ipcRenderer.invoke('confirm-unsaved'),
  exportPng: a => ipcRenderer.invoke('export-png', a),
  exportCsv: a => ipcRenderer.invoke('export-csv', a),
  exportPdf: a => ipcRenderer.invoke('export-pdf', a),
  setTitle: t => ipcRenderer.send('title', t),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  installUpdate: () => ipcRenderer.send('install-update'),
  onUpdate: cb => ipcRenderer.on('update', (_e, s) => cb(s)),
  onOpenExternal: cb => ipcRenderer.on('open-external', (_e, f) => cb(f))
});
