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
   * Open a file path in the OS file explorer.
   */
  openPath: (filePath) => ipcRenderer.invoke('shell:openPath', filePath),

  /**
   * Read a file from the filesystem (needed to load SRT output from VideoCaptioner).
   * @param {string} filePath
   * @returns {Promise<string>} file content as string
   */
  readFile: (filePath) => ipcRenderer.invoke('fs:readFile', filePath),

  /**
   * Write a Uint8Array to a temp file and return the path.
   * Used to pass video data from renderer to VideoCaptioner CLI.
   * @param {Uint8Array} data
   * @param {string} ext e.g. 'mp4'
   * @returns {Promise<string>} path to the written file
   */
  writeTempFile: (data, ext) => ipcRenderer.invoke('fs:writeTempFile', data, ext),
});
