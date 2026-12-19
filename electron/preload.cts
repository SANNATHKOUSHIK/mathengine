import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

export type ElectronMenuCommand =
  | 'new'
  | 'open'
  | 'save'
  | 'exportPng1x'
  | 'exportPng2x'
  | 'undo'
  | 'redo'
  | 'playPause'
  | 'resetSim'
  | 'toggle2D'
  | 'toggleGrid'
  | 'toggleAxes'
  | 'toggleFBD'
  | 'toggleTelemetry'
  | 'shortcuts'
  | 'preferences';

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  openStemCadDialog: () => ipcRenderer.invoke('stemcad:open-dialog'),
  saveStemCadDialog: (content: string, defaultName?: string) =>
    ipcRenderer.invoke('stemcad:save-dialog', { content, defaultName }),
  saveBinaryFile: (
    defaultName: string,
    base64Data: string,
    filters: { name: string; extensions: string[] }[],
  ) =>
    ipcRenderer.invoke('stemcad:save-binary', {
      defaultName,
      base64Data,
      filters,
    }),
  onMenuCommand: (callback: (command: ElectronMenuCommand) => void) => {
    const listener = (_event: IpcRendererEvent, command: ElectronMenuCommand) => {
      callback(command);
    };
    ipcRenderer.on('stemcad:menu-command', listener);
    return () => {
      ipcRenderer.removeListener('stemcad:menu-command', listener);
    };
  },
});
