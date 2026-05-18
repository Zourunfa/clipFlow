/**
 * Preload script — exposes safe IPC APIs to the renderer process.
 * Uses contextBridge so the renderer (React) stays sandboxed.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  /**
   * Check if videocaptioner CLI is available and get its version.
   */
  vcCheck: () => ipcRenderer.invoke('vc:check'),

  /**
   * Run VideoCaptioner transcribe.
   * @param {{ videoPath: string, outputPath?: string, asr?: string, language?: string }} opts
   * @returns {Promise<void>}
   */
  vcTranscribe: (opts) => ipcRenderer.invoke('vc:transcribe', opts),

  /**
   * Run VideoCaptioner subtitle optimize/translate.
   * @param {{ subtitlePath: string, translator?: string, targetLanguage?: string }} opts
   * @returns {Promise<void>}
   */
  vcSubtitle: (opts) => ipcRenderer.invoke('vc:subtitle', opts),

  /**
   * Run VideoCaptioner synthesize (burn subtitles into video).
   * @param {{ videoPath: string, subtitlePath: string, outputPath?: string }} opts
   * @returns {Promise<void>}
   */
  vcSynthesize: (opts) => ipcRenderer.invoke('vc:synthesize', opts),

  /**
   * Listen to log lines from a running videocaptioner process.
   * @param {(event: { stream: string, line: string }) => void} callback
   */
  onVcLog: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('vc:log', handler);
    return () => ipcRenderer.removeListener('vc:log', handler);
  },

  /**
   * Listen to exit events from a running videocaptioner process.
   * @param {(event: { code: number }) => void} callback
   */
  onVcExit: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('vc:exit', handler);
    return () => ipcRenderer.removeListener('vc:exit', handler);
  },

  /**
   * Listen to VideoCaptioner availability status (sent after window loads).
   * @param {(event: { available: boolean, version: string }) => void} callback
   */
  onVcStatus: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('vc:status', handler);
    return () => ipcRenderer.removeListener('vc:status', handler);
  },

  /**
   * Listen to native ffmpeg progress updates emitted from the main process.
   * @param {(event: { jobId: string, task: 'subtitleBurn' | 'compressVideo', percent: number, seconds: number, durationSeconds: number | null }) => void} callback
   */
  onFfmpegProgress: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('ffmpeg:progress', handler);
    return () => ipcRenderer.removeListener('ffmpeg:progress', handler);
  },

  /**
   * Register a user-selected source video path so subsequent binary reads are restricted
   * to known imported assets.
   */
  registerSourcePath: (filePath) => ipcRenderer.invoke('fs:registerSourcePath', filePath),

  /**
   * Read bytes from a registered source video path.
   */
  readSourceBinary: async (filePath) => {
    const result = await ipcRenderer.invoke('fs:readSourceBinary', filePath);
    return new Uint8Array(result);
  },

  /**
   * Allocate a temp file path for generated outputs such as subtitles.
   */
  createTempPath: (ext) => ipcRenderer.invoke('fs:createTempPath', ext),

  /**
   * Read text content from a temp file previously created by the main process.
   */
  readTempText: (filePath) => ipcRenderer.invoke('fs:readTempText', filePath),

  /**
   * Open a file path in the OS file explorer.
   */
  openPath: (filePath) => ipcRenderer.invoke('shell:openPath', filePath),

  /**
   * Save an exported media file into the app's fixed export directory.
   */
  saveExportFile: async ({ data, fileName }) => {
    const result = await ipcRenderer.invoke('fs:saveExportFile', { data, fileName });
    return result;
  },

  /**
   * Write a Uint8Array to a temp file and return the path.
   * Used to pass video data from renderer to VideoCaptioner CLI.
   * @param {Uint8Array} data
   * @param {string} ext e.g. 'mp4'
   * @returns {Promise<string>} path to the written file
   */
  writeTempFile: (data, ext) => ipcRenderer.invoke('fs:writeTempFile', data, ext),

  /**
   * Burn ASS subtitles into a video with the system ffmpeg binary.
   * Returns the rendered video bytes so downstream nodes can continue in renderer memory.
   */
  ffmpegBurnSubtitles: async (opts) => {
    const result = await ipcRenderer.invoke('ffmpeg:burnSubtitles', opts);
    return new Uint8Array(result);
  },

  /**
   * Compress/transcode a video with the system ffmpeg binary.
   * Returns the compressed video bytes so downstream nodes can continue.
   */
  ffmpegCompressVideo: async (opts) => {
    const result = await ipcRenderer.invoke('ffmpeg:compressVideo', opts);
    return new Uint8Array(result);
  },

  /**
   * Mirror renderer-side debug logs into the Electron main-process console.
     */
  debugLog: (payload) => ipcRenderer.send('app:log', payload),
});
