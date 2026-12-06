export interface OpenFileOptions {
  title?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface SaveFileOptions {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface DesktopApi {
  db: {
    load(): Promise<Uint8Array | null>;
    save(data: Uint8Array): Promise<boolean>;
  };
  dialog: {
    openFile(options?: OpenFileOptions): Promise<{ canceled: boolean; filePaths: string[] }>;
    saveFile(options?: SaveFileOptions): Promise<{ canceled: boolean; filePath?: string }>;
  };
  fs: {
    readFile(filePath: string): Promise<Uint8Array>;
    writeFile(filePath: string, data: Uint8Array | string): Promise<boolean>;
    showItemInFolder(filePath: string): Promise<boolean>;
    openPath(filePath: string): Promise<string>;
    defaultExportDir(): Promise<string>;
  };
  pdf: {
    exportHtml(
      html: string,
      defaultFileName: string,
    ): Promise<{ canceled: boolean; filePath?: string }>;
  };
  net: {
    postJSON(
      url: string,
      bodyString: string,
    ): Promise<{ ok: boolean; status: number; text?: string; error?: string }>;
  };
  app: {
    getVersion(): Promise<string>;
    logError(label: string, message: string): Promise<boolean>;
  };
  menu: {
    onAction(callback: (action: 'backup' | 'restore' | 'export') => void): () => void;
  };
}

declare global {
  interface Window {
    desktopApi: DesktopApi;
  }
}
