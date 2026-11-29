/* Minimal, context-isolated bridge for the desktop wrapper.
 * The renderer cannot use Node APIs. It may only ask the main process to
 * download a GitHub Release installer that the user explicitly approved.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbitDesktop', {
  /** Download an installer to the user's Downloads folder. Returns saved path. */
  downloadInstaller: (url, filename, sha256, token) => ipcRenderer.invoke('orbit:download-installer', { url, filename, sha256, token }),
  /** Subscribe to real byte progress. Returns an unsubscribe function. */
  onDownloadProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:download-progress', listener);
    return () => ipcRenderer.removeListener('orbit:download-progress', listener);
  },
  /** Save a backup/sync file through a native dialog. Verifies the written bytes. */
  saveFile: (payload) => ipcRenderer.invoke('orbit:save-file', payload),
  /** Reveal a downloaded file in the OS file manager. */
  revealFile: (filePath) => ipcRenderer.invoke('orbit:reveal-file', filePath),
  /** Abort an in-flight installer download. */
  cancelDownload: () => ipcRenderer.invoke('orbit:cancel-download'),
  /** Launch the downloaded installer (user already consented in the UI). */
  runInstaller: (filePath) => ipcRenderer.invoke('orbit:run-installer', filePath),
  /** Προσωρινός LAN server για αμφίδρομο συγχρονισμό (10 λεπτά). */
  syncStart: () => ipcRenderer.invoke('orbit:sync-start'),
  syncStop: () => ipcRenderer.invoke('orbit:sync-stop'),
  syncReply: (payload) => ipcRenderer.invoke('orbit:sync-reply', payload),
  onSyncIncoming: (callback) => {
    const listener = (_e, data) => callback(data);
    ipcRenderer.on('orbit:sync-incoming', listener);
    return () => ipcRenderer.removeListener('orbit:sync-incoming', listener);
  },
  onSyncExpired: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('orbit:sync-expired', listener);
    return () => ipcRenderer.removeListener('orbit:sync-expired', listener);
  },
});
