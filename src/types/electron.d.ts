/**
 * Type declarations for the Electron IPC API exposed via preload.
 * The actual implementation lives in src-electron/preload.js.
 */

interface VcCheckResult {
  available: boolean;
  version: string;
}

interface ElectronAPI {
  vcCheck: () => Promise<VcCheckResult>;
  vcTranscribe: (opts: {
    videoPath: string;
    outputPath?: string;
    asr?: string;
    language?: string;
  }) => Promise<void>;
  vcSubtitle: (opts: {
    subtitlePath: string;
    translator?: string;
    targetLanguage?: string;
  }) => Promise<void>;
  vcSynthesize: (opts: {
    videoPath: string;
    subtitlePath: string;
    outputPath?: string;
  }) => Promise<void>;
  onVcLog: (callback: (data: { stream: string; line: string }) => void) => () => void;
  onVcExit: (callback: (data: { code: number }) => void) => () => void;
  onVcStatus: (callback: (data: { available: boolean; version: string }) => void) => () => void;
	  onFfmpegProgress: (callback: (data: {
	    jobId: string;
	    task: 'subtitleBurn' | 'compressVideo';
	    percent: number;
	    seconds: number;
	    durationSeconds: number | null;
	  }) => void) => () => void;
  registerSourcePath: (filePath: string) => Promise<boolean>;
  readSourceBinary: (filePath: string) => Promise<Uint8Array>;
  createTempPath: (ext: string) => Promise<string>;
  readTempText: (filePath: string) => Promise<string>;
  openPath: (filePath: string) => Promise<void>;
  saveExportFile: (opts: { data: Uint8Array; fileName: string }) => Promise<{
    filePath: string;
    folderPath: string;
    byteSize: number;
  }>;
  writeTempFile: (data: Uint8Array, ext: string) => Promise<string>;
	  ffmpegBurnSubtitles: (opts: {
	    jobId: string;
	    inputPath: string;
	    subtitlePath: string;
	    outputPath?: string;
	  }) => Promise<Uint8Array>;
	  ffmpegCompressVideo: (opts: {
	    jobId: string;
	    inputPath: string;
	    resolution: string;
	    bitrate: string;
	  }) => Promise<Uint8Array>;
	  debugLog: (payload: {
    level: 'info' | 'warn' | 'error' | 'debug';
    scope: string;
    message: string;
    meta?: unknown;
  }) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};
