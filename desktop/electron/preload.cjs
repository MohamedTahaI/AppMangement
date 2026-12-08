const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApi', {
  db: {
    load: () => ipcRenderer.invoke('db:load'),
    save: (data) => ipcRenderer.invoke('db:save', data),
  },
  dialog: {
    openFile: (options) => ipcRenderer.invoke('dialog:openFile', options),
    saveFile: (options) => ipcRenderer.invoke('dialog:saveFile', options),
  },
  fs: {
    readFile: (filePath) => ipcRenderer.invoke('fs:readFile', filePath),
    writeFile: (filePath, data) => ipcRenderer.invoke('fs:writeFile', filePath, data),
    showItemInFolder: (filePath) => ipcRenderer.invoke('fs:showItemInFolder', filePath),
    openPath: (filePath) => ipcRenderer.invoke('fs:openPath', filePath),
    defaultExportDir: () => ipcRenderer.invoke('fs:defaultExportDir'),
  },
  pdf: {
    exportHtml: (html, defaultFileName) => ipcRenderer.invoke('pdf:export', html, defaultFileName),
  },
  net: {
    postJSON: (url, bodyString) => ipcRenderer.invoke('net:postJSON', url, bodyString),
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    logError: (label, message) => ipcRenderer.invoke('app:logError', label, message),
  },
  menu: {
    onAction: (callback) => {
      const listener = (_event, action) => callback(action);
      ipcRenderer.on('menu:action', listener);
      return () => ipcRenderer.removeListener('menu:action', listener);
    },
  },
});
