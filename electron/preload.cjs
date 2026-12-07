const { contextBridge, ipcRenderer } = require('electron');

const isPortable = process.argv.includes('--zifeiyu-portable=1');

contextBridge.exposeInMainWorld('__ZIFEIYU_DESKTOP__', {
  platform: process.platform,
  isPortable,
  savePng(bytes, filename) {
    return ipcRenderer.invoke('zifeiyu:save-png', { bytes, filename });
  }
});
