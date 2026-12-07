const { app, BrowserWindow, Menu, protocol, shell, dialog, ipcMain, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { Readable } = require('node:stream');

const APP_SCHEME = 'app';
const APP_HOST = 'zifeiyu';
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
let DIST_REAL_DIR = DIST_DIR;
try {
  DIST_REAL_DIR = fs.realpathSync(DIST_DIR);
} catch {
  DIST_REAL_DIR = DIST_DIR;
}

// Portable mode: verify true write permission via exclusive temp file creation (handles Windows ACLs)
let portableUsingLocalData = false;
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const portableDataDir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'ZifeiyuData');
  const probeFile = path.join(portableDataDir, `.zifeiyu-write-probe-${process.pid}-${Date.now()}`);
  try {
    fs.mkdirSync(portableDataDir, { recursive: true });
    const fd = fs.openSync(probeFile, 'wx');
    fs.closeSync(fd);
    fs.unlinkSync(probeFile);
    app.setPath('userData', portableDataDir);
    portableUsingLocalData = true;
  } catch {
    try {
      fs.unlinkSync(probeFile);
    } catch {
      // ignore cleanup error
    }
    portableUsingLocalData = false;
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

function isTrustedAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return (
      u.protocol === `${APP_SCHEME}:` &&
      u.hostname === APP_HOST &&
      u.port === '' &&
      u.username === '' &&
      u.password === ''
    );
  } catch {
    return false;
  }
}

function isInsideDir(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

async function resolveDistFile(reqUrl) {
  if (!isTrustedAppUrl(reqUrl)) {
    return { status: 403, path: null };
  }
  const parsed = new URL(reqUrl);
  let relPath;
  try {
    relPath = decodeURIComponent(parsed.pathname || '/');
  } catch {
    return { status: 400, path: null };
  }
  if (relPath.includes('\0') || relPath.includes('\\')) {
    return { status: 400, path: null };
  }
  if (relPath === '/' || relPath === '') {
    relPath = '/index.html';
  }

  const candidate = path.resolve(DIST_DIR, relPath.replace(/^\/+/, ''));
  if (!isInsideDir(DIST_DIR, candidate)) {
    return { status: 403, path: null };
  }

  let target = candidate;
  try {
    const st = await fs.promises.stat(target);
    if (!st.isFile()) {
      return { status: 404, path: null };
    }
  } catch (err) {
    if (err?.code === 'ENOENT' && !path.extname(target)) {
      target = path.join(DIST_DIR, 'index.html');
      try {
        const fbSt = await fs.promises.stat(target);
        if (!fbSt.isFile()) return { status: 404, path: null };
      } catch {
        return { status: 404, path: null };
      }
    } else if (err?.code === 'ENOENT') {
      return { status: 404, path: null };
    } else {
      return { status: 500, path: null };
    }
  }

  // Guard symlink escape outside dist root (fail closed unless loaded from packaged app.asar)
  const isPackagedAsar = app.isPackaged && path.basename(path.dirname(DIST_DIR)).toLowerCase() === 'app.asar';
  try {
    const realTarget = await fs.promises.realpath(target);
    if (!isInsideDir(DIST_REAL_DIR, realTarget)) {
      return { status: 403, path: null };
    }
  } catch {
    if (!isPackagedAsar || !isInsideDir(DIST_DIR, target)) {
      return { status: 403, path: null };
    }
  }

  return { status: 200, path: target };
}

let mainWindow = null;
let saveDialogQueue = Promise.resolve();

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'zifeiyu-postcard.png')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  return base.toLowerCase().endsWith('.png') ? base : `${base}.png`;
}

function enqueueSaveDialog(task) {
  const next = saveDialogQueue.then(task, task);
  saveDialogQueue = next.catch(() => {});
  return next;
}

function createMainWindow() {
  const iconPath = path.resolve(__dirname, '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 380,
    minHeight: 620,
    title: '子非鱼 · 安知鱼之乐',
    backgroundColor: '#F7F5F0',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      additionalArguments: [`--zifeiyu-portable=${portableUsingLocalData ? '1' : '0'}`]
    }
  });

  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Open external http(s) links in the OS browser rather than inside the Electron window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedAppUrl(url)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        shell.openExternal(url).catch(() => {});
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    protocol.handle(APP_SCHEME, async (request) => {
      const resolved = await resolveDistFile(request.url);
      if (resolved.status !== 200 || !resolved.path) {
        return new Response(resolved.status === 404 ? 'Not Found' : 'Forbidden', { status: resolved.status });
      }
      const ext = path.extname(resolved.path).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      try {
        const st = await fs.promises.stat(resolved.path);
        const body =
          st.size > 131_072
            ? Readable.toWeb(fs.createReadStream(resolved.path))
            : await fs.promises.readFile(resolved.path);
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Content-Length': String(st.size),
            'Cache-Control': 'no-cache'
          }
        });
      } catch {
        return new Response('Internal Error', { status: 500 });
      }
    });

    // Serialized native PNG postcard save via IPC (accurately reports saved / cancelled / error)
    ipcMain.handle('zifeiyu:save-png', (event, payload) => {
      if (!isTrustedAppUrl(event.senderFrame?.url || '')) {
        return { status: 'error' };
      }
      const bytes = payload?.bytes;
      const filename = sanitizeFilename(payload?.filename);
      if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > 25 * 1024 * 1024) {
        return { status: 'error' };
      }
      const ownerWindow = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      return enqueueSaveDialog(async () => {
        const res = await dialog.showSaveDialog(ownerWindow, {
          title: '拓印水墨明信片',
          defaultPath: path.join(app.getPath('downloads'), filename),
          filters: [{ name: 'PNG 图像', extensions: ['png'] }]
        });
        if (res.canceled || !res.filePath) {
          return { status: 'cancelled' };
        }
        try {
          await fs.promises.writeFile(res.filePath, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
          return { status: 'saved', filePath: res.filePath };
        } catch {
          return { status: 'error' };
        }
      });
    });

    // Register a single fallback session download listener (never stacks when macOS reopens windows)
    session.defaultSession.on('will-download', (event, item, webContents) => {
      const ownerWindow = BrowserWindow.fromWebContents(webContents);
      const mime = item.getMimeType();
      if (!ownerWindow || (mime && mime !== 'image/png')) {
        item.cancel();
        return;
      }
      const suggested = sanitizeFilename(item.getFilename());
      item.setSaveDialogOptions({
        title: '拓印水墨明信片',
        defaultPath: path.join(app.getPath('downloads'), suggested),
        filters: [{ name: 'PNG 图像', extensions: ['png'] }]
      });
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
