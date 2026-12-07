const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('__ZIFEIYU_DESKTOP__', {
  platform: process.platform,
  isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR)
});
