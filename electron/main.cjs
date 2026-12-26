'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');

// Support older/low-power GPUs when ALLOY_LOW_POWER=1 is set
if (process.env.ALLOY_LOW_POWER === '1') {
  app.disableHardwareAcceleration();
}
const {
  checkEnvironment,
  convertFile,
  mergeImagesToPdf,
  cancelConversion,
} = require('./converter.cjs');
const { safeStat } = require('./utils.cjs');

let mainWindow = null;

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    backgroundColor: '#ECEAE4',
    title: 'Alloy',
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('alloy:window-maximized', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('alloy:window-maximized', false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.ELECTRON_DEV === '1') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function registerIpcHandlers() {
  const sendProgress = (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('alloy:progress', event);
    }
  };

  ipcMain.handle('alloy:check-environment', async () => {
    return checkEnvironment();
  });

  ipcMain.handle('alloy:convert-file', async (_event, request) => {
    return convertFile(request, sendProgress);
  });

  ipcMain.handle('alloy:merge-images-to-pdf', async (_event, args) => {
    return mergeImagesToPdf(args || {}, sendProgress);
  });

  ipcMain.handle('alloy:reveal-in-folder', async (_event, filePath) => {
    if (filePath && typeof filePath === 'string' && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    }
  });

  ipcMain.handle('alloy:open-file', async (_event, filePath) => {
    if (filePath && typeof filePath === 'string' && fs.existsSync(filePath)) {
      await shell.openPath(filePath);
    }
  });

  ipcMain.handle('alloy:cancel-conversion', async (_event, id) => {
    if (id) cancelConversion(String(id));
  });

  ipcMain.handle('alloy:pick-files', async (_event, options) => {
    const opts = options || {};
    const multi = opts.multi !== false;
    const defaultFilters = [
      {
        name: 'All Supported Media',
        extensions: [
          'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'ico',
          'pdf',
          'mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus',
          'mp4', 'mkv', 'mov', 'webm', 'avi',
        ],
      },
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'ico'] },
      { name: 'PDF Documents', extensions: ['pdf'] },
      { name: 'Audio', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus'] },
      { name: 'Video', extensions: ['mp4', 'mkv', 'mov', 'webm', 'avi'] },
      { name: 'All Files', extensions: ['*'] },
    ];

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select files to convert',
      properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: Array.isArray(opts.filters) && opts.filters.length > 0 ? opts.filters : defaultFilters,
    });

    if (result.canceled) return [];
    return result.filePaths || [];
  });

  ipcMain.handle('alloy:pick-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select output folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('alloy:pick-cover-art', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select cover art image',
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] },
      ],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('alloy:get-file-info', async (_event, filePath) => {
    return safeStat(filePath);
  });

  ipcMain.on('alloy:window-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('alloy:window-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.on('alloy:window-close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle('alloy:window-is-maximized', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isMaximized();
  });
}

app.whenReady().then(() => {
  // Drop unused default application menu to save memory and keep UI clean
  Menu.setApplicationMenu(null);
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
