const { app, BrowserWindow, shell, Menu, session, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const https = require('node:https');

let win;
let activeDownload = null;
const configPath = path.join(__dirname, 'config.json');
let config = {};
try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')); } catch {}
try { Object.assign(config, JSON.parse(fs.readFileSync(path.join(__dirname, 'www', 'orbit-config.json'), 'utf8'))); } catch {}
const localIndex = path.join(__dirname, 'www', 'index.html');
const remoteUrl = (process.env.ORBIT_PAGES_URL || config.pagesUrl || '').trim();

function isReleaseAssetUrl(url) {
  try {
    const u = new URL(url);
    const repo = String(config.repo || '');
    return u.protocol === 'https:' && u.hostname === 'github.com' && !!repo &&
      u.pathname.startsWith(`/${repo}/releases/download/native-`);
  } catch { return false; }
}
function safeFilename(name) {
  const base = path.basename(String(name || ''));
  return /^Orbit-Calendar-[0-9.]+-(win-x64\.exe|linux-x86_64\.(AppImage|deb))$/.test(base) ? base : null;
}
function downloadToFile(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects'));
    https.get(url, { headers: { 'User-Agent': 'Orbit-Calendar-Updater' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, url).href;
        if (!isReleaseAssetUrl(next) && !/^https:\/\/objects\.githubusercontent\.com\//.test(next) && !/^https:\/\/release-assets\.githubusercontent\.com\//.test(next)) {
          return reject(new Error('Redirected outside GitHub Release assets'));
        }
        return downloadToFile(next, dest, onProgress, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const total = Number(res.headers['content-length']) || 0;
      let received = 0;
      const tmp = dest + '.part';
      const out = fs.createWriteStream(tmp);
      activeDownload = { req: null, res, out, tmp, dest, cancelled: false };
      res.on('data', chunk => {
        received += chunk.length;
        onProgress?.(received / total, received, total);
      });
      res.pipe(out);
      out.on('error', reject);
      res.on('aborted', () => { try { fs.unlinkSync(tmp); } catch {} reject(new Error('Η λήψη ακυρώθηκε.')); });
      out.on('finish', () => {
        out.close(() => {
          fs.rename(tmp, dest, err => {
            if (err) return reject(err);
            if (dest.endsWith('.AppImage')) { try { fs.chmodSync(dest, 0o755); } catch {} }
            activeDownload = null;
            onProgress?.(1, total, total);
            resolve(dest);
          });
        });
      });
    }).on('error', reject);
  });
}
function installIpcHandlers() {
  ipcMain.handle('orbit:download-installer', async (event, { url, filename }) => {
    const name = safeFilename(filename);
    if (!name || !isReleaseAssetUrl(url)) throw new Error('Μη επιτρεπτό αρχείο ενημέρωσης.');
    const dir = app.getPath('downloads');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, name);
    return downloadToFile(url, dest, (fraction, received, total) => {
      if (!event.sender.isDestroyed()) event.sender.send('orbit:download-progress', { fraction, received, total, filename: name });
      // Live taskbar progress on Windows/Unity-style launchers.
      try { if (win && !win.isDestroyed()) win.setProgressBar(total > 0 ? Math.min(1, received / total) : -1); } catch {}
    }).finally(() => { try { if (win && !win.isDestroyed()) win.setProgressBar(-1); } catch {} });
  });
  ipcMain.handle('orbit:cancel-download', async () => {
    if (activeDownload) {
      activeDownload.cancelled = true;
      try { activeDownload.res.destroy(); } catch {}
      try { activeDownload.out.destroy(); } catch {}
      try { fs.unlinkSync(activeDownload.tmp); } catch {}
      activeDownload = null;
    }
    try { if (win && !win.isDestroyed()) win.setProgressBar(-1); } catch {}
    return true;
  });
  ipcMain.handle('orbit:run-installer', async (_event, filePath) => {
    const p = String(filePath || '');
    if (!p.startsWith(app.getPath('downloads') + path.sep)) throw new Error('Μη επιτρεπτή διαδρομή.');
    if (!/\.(exe|AppImage|deb)$/.test(p)) throw new Error('Μη επιτρεπτός τύπος αρχείου.');
    const err = await shell.openPath(p);
    if (err) throw new Error(err);
    return true;
  });
  ipcMain.handle('orbit:reveal-file', async (_event, filePath) => {
    const p = String(filePath || '');
    if (!p.startsWith(app.getPath('downloads') + path.sep)) throw new Error('Μη επιτρεπτή διαδρομή.');
    shell.showItemInFolder(p);
    return true;
  });
}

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
      preload: path.join(__dirname, 'preload.cjs'),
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
  // Offline-first: the bundled release is the app. GitHub Pages is only an
  // update source the user explicitly consents to in the UI, never an auto-load.
  win.loadFile(localIndex);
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
  installIpcHandlers();
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) { app.quit(); return; }
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
