type VcStatusPayload = { available: boolean; version: string };
type VcLogPayload = { stream: string; line: string };
type VcExitPayload = { code: number };
type FfmpegProgressPayload = {
  jobId: string;
  task: 'subtitleBurn' | 'compressVideo';
  percent: number;
  seconds: number;
  durationSeconds: number | null;
};

function getElectronApi() {
  if (typeof window === 'undefined' || !window.electronAPI) {
    return null;
  }

  return window.electronAPI;
}

export function isElectronRuntime() {
  return getElectronApi() !== null;
}

export function subscribeVcStatus(callback: (payload: VcStatusPayload) => void) {
  const api = getElectronApi();
  if (!api) {
    return () => {};
  }

  return api.onVcStatus(callback);
}

export function subscribeVcLog(callback: (payload: VcLogPayload) => void) {
  const api = getElectronApi();
  if (!api) {
    return () => {};
  }

  return api.onVcLog(callback);
}

export function subscribeVcExit(callback: (payload: VcExitPayload) => void) {
  const api = getElectronApi();
  if (!api) {
    return () => {};
  }

  return api.onVcExit(callback);
}

export function subscribeFfmpegProgress(callback: (payload: FfmpegProgressPayload) => void) {
  const api = getElectronApi();
  if (!api) {
    return () => {};
  }

  return api.onFfmpegProgress(callback);
}

export async function registerSourcePath(filePath: string) {
  const api = getElectronApi();
  if (!api) {
    return false;
  }

  return api.registerSourcePath(filePath);
}

export async function readSourceBinary(filePath: string) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.readSourceBinary(filePath);
}

export async function createTempPath(ext: string) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.createTempPath(ext);
}

export async function readTempText(filePath: string) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.readTempText(filePath);
}

export async function writeTempFile(data: Uint8Array, ext: string) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.writeTempFile(data, ext);
}

export async function ffmpegBurnSubtitles(opts: {
  jobId: string;
  inputPath: string;
  subtitlePath: string;
  outputPath?: string;
}) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.ffmpegBurnSubtitles(opts);
}

export async function ffmpegCompressVideo(opts: {
  jobId: string;
  inputPath: string;
  resolution: string;
  bitrate: string;
}) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.ffmpegCompressVideo(opts);
}

export async function saveExportFile(opts: { data: Uint8Array; fileName: string }) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.saveExportFile(opts);
}

export async function revealPath(filePath: string) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.openPath(filePath);
}

export async function runVcTranscribe(opts: {
  videoPath: string;
  outputPath?: string;
  asr?: string;
  language?: string;
}) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.vcTranscribe(opts);
}

export async function runVcSubtitle(opts: {
  subtitlePath: string;
  translator?: string;
  targetLanguage?: string;
}) {
  const api = getElectronApi();
  if (!api) {
    throw new Error('Electron runtime unavailable');
  }

  return api.vcSubtitle(opts);
}
