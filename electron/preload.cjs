'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('alloyDesktop', {
  isElectron: true,

  checkEnvironment: () => ipcRenderer.invoke('alloy:check-environment'),
  convertFile: (request) => ipcRenderer.invoke('alloy:convert-file', request),
  mergeImagesToPdf: (args) => ipcRenderer.invoke('alloy:merge-images-to-pdf', args),
  revealInFolder: (filePath) => ipcRenderer.invoke('alloy:reveal-in-folder', filePath),
  openFile: (filePath) => ipcRenderer.invoke('alloy:open-file', filePath),
  cancelConversion: (id) => ipcRenderer.invoke('alloy:cancel-conversion', id),
  pickFiles: (options) => ipcRenderer.invoke('alloy:pick-files', options),
  pickFolder: () => ipcRenderer.invoke('alloy:pick-folder'),
  pickCoverArt: () => ipcRenderer.invoke('alloy:pick-cover-art'),
  getFileInfo: (filePath) => ipcRenderer.invoke('alloy:get-file-info', filePath),

  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file && typeof file.path === 'string' ? file.path : '';
    }
  },

  onProgress: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('alloy:progress', handler);
    return () => {
      ipcRenderer.removeListener('alloy:progress', handler);
    };
  },

  windowMinimize: () => ipcRenderer.send('alloy:window-minimize'),
  windowMaximize: () => ipcRenderer.invoke('alloy:window-maximize'),
  windowClose: () => ipcRenderer.send('alloy:window-close'),
  windowIsMaximized: () => ipcRenderer.invoke('alloy:window-is-maximized'),

  onWindowMaximizedChange: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, isMax) => cb(Boolean(isMax));
    ipcRenderer.on('alloy:window-maximized', handler);
    return () => {
      ipcRenderer.removeListener('alloy:window-maximized', handler);
    };
  },
});
