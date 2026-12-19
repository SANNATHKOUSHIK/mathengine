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

export interface ElectronFileFilter {
  name: string;
  extensions: string[];
}

export interface ElectronOpenResult {
  canceled: boolean;
  filePath?: string;
  content?: string;
}

export interface ElectronSaveResult {
  canceled: boolean;
  filePath?: string;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  openStemCadDialog: () => Promise<ElectronOpenResult>;
  saveStemCadDialog: (
    content: string,
    defaultName?: string,
  ) => Promise<ElectronSaveResult>;
  saveBinaryFile: (
    defaultName: string,
    base64Data: string,
    filters: ElectronFileFilter[],
  ) => Promise<ElectronSaveResult>;
  onMenuCommand: (
    callback: (command: ElectronMenuCommand) => void,
  ) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
