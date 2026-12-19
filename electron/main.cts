import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  shell,
  type MenuItemConstructorOptions,
} from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

let mainWindow: BrowserWindow | null = null;
let lastOpenedFilePath: string | null = null;

function sendMenuCommand(command: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('stemcad:menu-command', command);
  }
}

function buildApplicationMenu(): Menu {
  const isMac = process.platform === 'darwin';

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Scene',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            lastOpenedFilePath = null;
            sendMenuCommand('new');
          },
        },
        {
          label: 'Open .stemcad.json...',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuCommand('open'),
        },
        {
          label: 'Save .stemcad.json...',
          accelerator: 'CmdOrCtrl+S',
          click: () => sendMenuCommand('save'),
        },
        { type: 'separator' },
        {
          label: 'Export PNG (1x)...',
          click: () => sendMenuCommand('exportPng1x'),
        },
        {
          label: 'Export PNG (2x High-Res)...',
          click: () => sendMenuCommand('exportPng2x'),
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        {
          label: 'Undo',
          click: () => sendMenuCommand('undo'),
        },
        {
          label: 'Redo',
          click: () => sendMenuCommand('redo'),
        },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          label: 'Preferences...',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendMenuCommand('preferences'),
        },
      ],
    },
    {
      label: 'Simulation',
      submenu: [
        {
          label: 'Play / Pause',
          click: () => sendMenuCommand('playPause'),
        },
        {
          label: 'Reset t = 0',
          click: () => sendMenuCommand('resetSim'),
        },
        { type: 'separator' },
        {
          label: 'Toggle Telemetry Drawer',
          click: () => sendMenuCommand('toggleTelemetry'),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle 2D / 3D Camera',
          click: () => sendMenuCommand('toggle2D'),
        },
        {
          label: 'Toggle Grid',
          click: () => sendMenuCommand('toggleGrid'),
        },
        {
          label: 'Toggle Axes',
          click: () => sendMenuCommand('toggleAxes'),
        },
        {
          label: 'Toggle FBD Arrows',
          click: () => sendMenuCommand('toggleFBD'),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Keyboard Shortcuts',
          click: () => sendMenuCommand('shortcuts'),
        },
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    title: 'STEM CAD Workstation',
    backgroundColor: '#090d16',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devServerUrl =
    process.env.VITE_DEV_SERVER_URL ||
    (process.argv.includes('--dev') ? 'http://localhost:5173' : undefined);
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    void mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('stemcad:open-dialog', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Open STEM CAD Scene',
      filters: [
        { name: 'STEM CAD Scene', extensions: ['stemcad.json', 'json'] },
      ],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    const content = await fs.readFile(filePath, 'utf-8');
    lastOpenedFilePath = filePath;
    return { canceled: false, filePath, content };
  });

  ipcMain.handle(
    'stemcad:save-dialog',
    async (
      _event,
      payload: { content: string; defaultName?: string },
    ) => {
      const win = mainWindow ?? BrowserWindow.getFocusedWindow();
      const defaultPath =
        lastOpenedFilePath ??
        path.join(
          app.getPath('documents'),
          payload.defaultName || 'scene.stemcad.json',
        );

      const result = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Save STEM CAD Scene',
        defaultPath,
        filters: [
          { name: 'STEM CAD Scene', extensions: ['stemcad.json', 'json'] },
        ],
      });
      if (result.canceled || !result.filePath) {
        return { canceled: true };
      }
      await fs.writeFile(result.filePath, payload.content, 'utf-8');
      lastOpenedFilePath = result.filePath;
      return { canceled: false, filePath: result.filePath };
    },
  );

  ipcMain.handle(
    'stemcad:save-binary',
    async (
      _event,
      payload: {
        defaultName: string;
        base64Data: string;
        filters: { name: string; extensions: string[] }[];
      },
    ) => {
      const win = mainWindow ?? BrowserWindow.getFocusedWindow();
      const defaultPath = path.join(
        app.getPath('pictures'),
        payload.defaultName,
      );
      const result = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Export Media',
        defaultPath,
        filters: payload.filters,
      });
      if (result.canceled || !result.filePath) {
        return { canceled: true };
      }
      const buffer = Buffer.from(payload.base64Data, 'base64');
      await fs.writeFile(result.filePath, buffer);
      return { canceled: false, filePath: result.filePath };
    },
  );
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(buildApplicationMenu());
    registerIpcHandlers();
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
