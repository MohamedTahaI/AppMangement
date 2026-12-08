const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');

const isDev = !!process.env.ELECTRON_START_URL;

let mainWindow;

function dbFilePath() {
  return path.join(app.getPath('userData'), 'building-finance.sqlite');
}

function errorLogPath() {
  return path.join(app.getPath('userData'), 'error.log');
}

function logErrorToFile(label, error) {
  const line = `[${new Date().toISOString()}] ${label}: ${error && error.stack ? error.stack : error}\n`;
  try {
    // Same first-run gap as db:save: the userData folder may not exist yet.
    fs.mkdirSync(path.dirname(errorLogPath()), { recursive: true });
    fs.appendFileSync(errorLogPath(), line);
  } catch {
    // best effort only - never let logging itself crash the app
  }
  console.error(label, error);
}

process.on('uncaughtException', (error) => logErrorToFile('uncaughtException', error));
process.on('unhandledRejection', (error) => logErrorToFile('unhandledRejection', error));

function sendMenuAction(action) {
  if (mainWindow) mainWindow.webContents.send('menu:action', action);
}

function buildApplicationMenu() {
  const template = [
    {
      label: 'ملف',
      submenu: [
        { label: 'نسخة احتياطية', accelerator: 'CmdOrCtrl+B', click: () => sendMenuAction('backup') },
        { label: 'استعادة', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendMenuAction('restore') },
        { label: 'تصدير', accelerator: 'CmdOrCtrl+E', click: () => sendMenuAction('export') },
        { type: 'separator' },
        { label: 'خروج', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
      ],
    },
    {
      label: 'مساعدة',
      submenu: [
        {
          label: 'عن البرنامج',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'عن البرنامج',
              message: 'مدير العمارة',
              detail: `الإصدار ${app.getVersion()}`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 820,
    minHeight: 700,
    center: true,
    backgroundColor: '#F4F7FA',
    title: 'مدير العمارة',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  buildApplicationMenu();

  const startUrl = isDev
    ? process.env.ELECTRON_START_URL
    : `file://${path.join(__dirname, '..', 'dist', 'index.html')}`;

  mainWindow.loadURL(startUrl);

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
    mainWindow.webContents.on('console-message', (_event, _level, message, line, sourceId) => {
      console.log(`[renderer] ${message} (${sourceId}:${line})`);
    });
  } else {
    // Keep the DevTools shortcut unavailable in production builds.
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = (input.key || '').toLowerCase();
      if (input.control && input.shift && key === 'i') event.preventDefault();
      if (key === 'f12') event.preventDefault();
    });
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

// ---------- Database persistence (sql.js file on disk) ----------

ipcMain.handle('db:load', async () => {
  try {
    const buf = await fs.promises.readFile(dbFilePath());
    return buf;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
});

// The renderer can trigger several db:save calls back to back (e.g. a
// migration running many statements, each persisting right after). Without
// serializing them, two saves race on the same tmp path: the first rename
// (tmp -> dest) removes the tmp file, so the second save's rename fails with
// ENOENT even though the folder exists and nothing is actually wrong with
// the data. Chaining every call onto this queue makes saves run strictly
// one at a time, in call order.
let dbSaveQueue = Promise.resolve();

ipcMain.handle('db:save', async (_event, data) => {
  const task = dbSaveQueue.then(async () => {
    const filePath = dbFilePath();
    const tmpPath = `${filePath}.tmp`;
    // On a fresh install, Electron's userData folder is not guaranteed to
    // exist yet (nothing else may have written to it before the first save) -
    // without this, writeFile below fails with ENOENT and the DB can never
    // be saved for the first time.
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(tmpPath, Buffer.from(data));
    await fs.promises.rename(tmpPath, filePath);
    return true;
  });
  // Keep the queue alive even if this save fails, so a later save isn't
  // blocked forever by an earlier rejection.
  dbSaveQueue = task.catch(() => {});
  return task;
});

// ---------- File dialogs ----------

ipcMain.handle('dialog:openFile', async (_event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    ...options,
  });
  return result;
});

ipcMain.handle('dialog:saveFile', async (_event, options) => {
  const result = await dialog.showSaveDialog(mainWindow, options);
  return result;
});

// ---------- Generic filesystem access (backups / exports) ----------

ipcMain.handle('fs:readFile', async (_event, filePath) => {
  const buf = await fs.promises.readFile(filePath);
  return buf;
});

ipcMain.handle('fs:writeFile', async (_event, filePath, data) => {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  await fs.promises.writeFile(filePath, Buffer.from(data));
  return true;
});

ipcMain.handle('fs:showItemInFolder', async (_event, filePath) => {
  shell.showItemInFolder(filePath);
  return true;
});

ipcMain.handle('fs:openPath', async (_event, filePath) => {
  const result = await shell.openPath(filePath);
  return result;
});

ipcMain.handle('fs:defaultExportDir', async () => {
  return app.getPath('documents');
});

// ---------- PDF export (print an HTML string to a PDF file) ----------

ipcMain.handle('pdf:export', async (_event, html, defaultFileName) => {
  const saveResult = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultFileName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (saveResult.canceled || !saveResult.filePath) {
    return { canceled: true };
  }

  const printWindow = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: false },
  });
  try {
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuffer = await printWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      landscape: false,
    });
    await fs.promises.writeFile(saveResult.filePath, pdfBuffer);
    return { canceled: false, filePath: saveResult.filePath };
  } finally {
    printWindow.destroy();
  }
});

// ---------- Network proxy for Google Apps Script sync (avoids renderer CORS) ----------

function requestOnce(urlString, method, bodyString) {
  return new Promise((resolve, reject) => {
    let target;
    try {
      target = new URL(urlString);
    } catch {
      reject(new Error('رابط غير صالح'));
      return;
    }
    const lib = target.protocol === 'http:' ? http : https;
    const headers =
      method === 'POST'
        ? {
            'Content-Type': 'text/plain;charset=utf-8',
            'Content-Length': Buffer.byteLength(bodyString || ''),
          }
        : {};
    const req = lib.request(target, { method, headers, timeout: 20000 }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          location: res.headers.location,
          text: Buffer.concat(chunks).toString('utf-8'),
        });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('انتهت مهلة الاتصال'));
    });
    req.on('error', reject);
    if (method === 'POST') req.write(bodyString || '');
    req.end();
  });
}

ipcMain.handle('net:postJSON', async (_event, urlString, bodyString) => {
  try {
    let currentUrl = urlString;
    let method = 'POST';
    let body = bodyString;
    for (let redirects = 0; redirects < 5; redirects += 1) {
      const res = await requestOnce(currentUrl, method, body);
      if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
        currentUrl = new URL(res.location, currentUrl).toString();
        if ([301, 302, 303].includes(res.status) && method === 'POST') {
          method = 'GET';
          body = undefined;
        }
        continue;
      }
      return { ok: res.status < 400, status: res.status, text: res.text };
    }
    return { ok: false, status: 0, error: 'عدد كبير جداً من التحويلات' };
  } catch (error) {
    return { ok: false, status: 0, error: error.message || 'فشل الاتصال بالشبكة' };
  }
});

ipcMain.handle('app:getVersion', () => app.getVersion());

ipcMain.handle('app:logError', async (_event, label, message) => {
  logErrorToFile(label, message);
  return true;
});
