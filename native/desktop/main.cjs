const { app, BrowserWindow, shell, Menu, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

let win;
const configPath = path.join(__dirname, 'config.json');
let config = {};
try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')); } catch {}
const localIndex = path.join(__dirname, 'www', 'index.html');
const remoteUrl = (process.env.ORBIT_PAGES_URL || config.pagesUrl || '').trim();

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 360,
    minHeight: 600,
    title: 'Orbit Calendar',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#14131d',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const allowed = url.startsWith('file://') || (remoteUrl && url.startsWith(remoteUrl));
    if (!allowed) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); }
  });
  if (remoteUrl) {
    let fellBack = false;
    win.webContents.once('did-fail-load', () => { if (!fellBack) { fellBack = true; win.loadFile(localIndex); } });
    win.loadURL(remoteUrl).catch(() => { if (!fellBack) { fellBack = true; win.loadFile(localIndex); } });
  } else {
    win.loadFile(localIndex);
  }
}
function isTrustedOrigin(url) {
  if (!url) return true;
  if (url.startsWith('file://')) return true;
  return !!remoteUrl && url.startsWith(remoteUrl);
}
// Electron denies camera/microphone by default, which broke QR sync on desktop.
// Grant only what the calendar actually needs, and only to our own app origin.
function installPermissionHandlers() {
  const allowed = new Set(['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications']);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(allowed.has(permission) && isTrustedOrigin(details?.requestingUrl || wc?.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => {
    return allowed.has(permission) && isTrustedOrigin(origin);
  });
}
app.whenReady().then(() => {
  installPermissionHandlers();
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) { app.quit(); return; }
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
