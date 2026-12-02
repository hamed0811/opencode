const { app, BrowserWindow, ipcMain, Menu, Tray, shell } = require('electron');
const path = require('node:path');
const { runOpenCodePrompt } = require('./opencode-runner.cjs');
const { discoverLocalEnvironment } = require('./discovery.cjs');

let mainWindow;
let tray;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#080f1b',
    title: 'Council Room',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  ipcMain.handle('companion:detect', discoverLocalEnvironment);
  ipcMain.handle('opencode:run-prompt', async (_event, payload = {}) => {
    try {
      return { ok: true, result: await runOpenCodePrompt(payload.prompt, { model: payload.model, cwd: payload.cwd }) };
    } catch (error) {
      return { ok: false, error: error.message || 'opencode_failed' };
    }
  });
  ipcMain.handle('companion:open-path', (_event, target) => shell.openPath(target));
  createWindow();
  tray = new Tray(path.join(__dirname, 'tray-icon.png'));
  tray.setToolTip('Council Room — Windows Companion');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'باز کردن Council Room', click: () => mainWindow?.show() },
    { label: 'شناسایی ایجنت‌های ویندوز', click: () => mainWindow?.webContents.send('companion:scan-requested') },
    { type: 'separator' },
    { label: 'خروج', click: () => app.quit() }
  ]));
  app.on('activate', () => { if (!mainWindow) createWindow(); else mainWindow.show(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
