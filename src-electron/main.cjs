/**
 * Electron main process — ClipFlow Desktop
 *
 * Handles:
 * - Window creation with COOP/COEP headers (required for ffmpeg.wasm SharedArrayBuffer)
 * - IPC handlers for VideoCaptioner CLI (transcribe / subtitle / synthesize)
 * - VideoCaptioner availability detection at startup
 */

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');

const allowedSourcePaths = new Set();
const tempPaths = new Set();
const SOURCE_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.avi',
  '.wmv',
  '.mkv',
  '.flv',
  '.m4v',
]);
const EXPORT_FOLDER_NAME = 'ClipFlow Exports';
const USE_SHELL = process.platform === 'win32';
const SUBTITLE_FONT_NAME = 'LXGWWenKaiLite-Regular.ttf';
let lastVcAvailability = null;

function normalizePath(filePath) {
  return path.resolve(String(filePath));
}

function spawnCommand(command, args, extra = {}) {
  return spawn(command, args, {
    shell: USE_SHELL,
    env: { ...process.env },
    ...extra,
  });
}

function parseTimecodeToSeconds(timecode) {
  const match = String(timecode).match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) {
    return null;
  }

  const [, hours, minutes, seconds] = match;
  return (Number(hours) * 3600) + (Number(minutes) * 60) + Number(seconds);
}

function probeDurationSeconds(filePath) {
  return new Promise((resolve) => {
    const args = [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ];
    const proc = spawnCommand('ffprobe', args);
    let output = '';

    proc.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        resolve(null);
        return;
      }

      const duration = Number.parseFloat(output.trim());
      resolve(Number.isFinite(duration) ? duration : null);
    });

    proc.on('error', () => resolve(null));
  });
}

function resolutionToScale(resolution) {
  switch (resolution) {
    case '720p':
    case '1280x720':
      return '1280:720';
    case '4k':
    case '3840x2160':
      return '3840:2160';
    case '1080p':
    case '1920x1080':
    default:
      return '1920:1080';
  }
}

async function runFfmpegToBuffer(event, {
  jobId,
  task,
  inputPath,
  outputPath,
  args,
}) {
  const durationSeconds = await probeDurationSeconds(inputPath);

  tempPaths.add(inputPath);
  tempPaths.add(outputPath);

  console.log(`[ClipFlow] Spawning: ffmpeg ${args.join(' ')}`);
  event.sender.send('ffmpeg:progress', {
    jobId,
    task,
    percent: 0,
    seconds: 0,
    durationSeconds,
  });

  return new Promise((resolve, reject) => {
    const proc = spawnCommand('ffmpeg', args, { shell: false });
    let stderr = '';
    let lastPercent = -1;

    proc.stdout.on('data', (chunk) => {
      const line = chunk.toString().trim();
      if (line) {
        console.log(`[ClipFlow][ffmpeg:${task}]`, line);
      }
    });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
      for (const line of lines) {
        console.log(`[ClipFlow][ffmpeg:${task}]`, line);
        if (durationSeconds) {
          const timeMatch = line.match(/time=(\d+:\d+:\d+(?:\.\d+)?)/);
          const currentSeconds = timeMatch ? parseTimecodeToSeconds(timeMatch[1]) : null;
          if (currentSeconds !== null) {
            const percent = Math.max(0, Math.min(99, Math.round((currentSeconds / durationSeconds) * 100)));
            if (percent > lastPercent) {
              lastPercent = percent;
              event.sender.send('ffmpeg:progress', {
                jobId,
                task,
                percent,
                seconds: currentSeconds,
                durationSeconds,
              });
            }
          }
        }
      }
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
        return;
      }

      event.sender.send('ffmpeg:progress', {
        jobId,
        task,
        percent: 100,
        seconds: durationSeconds ?? 0,
        durationSeconds,
      });

      try {
        const buffer = fs.readFileSync(outputPath);
        resolve(buffer);
      } catch (error) {
        reject(new Error(`Failed to read ffmpeg output: ${error.message}`));
      } finally {
        try {
          fs.unlinkSync(outputPath);
        } catch {}
        try {
          fs.unlinkSync(inputPath);
        } catch {}
      }
    });

    proc.on('error', (error) => {
      try {
        fs.unlinkSync(outputPath);
      } catch {}
      try {
        fs.unlinkSync(inputPath);
      } catch {}
      reject(error);
    });
  });
}

function isAllowedVideoSource(filePath) {
  return SOURCE_VIDEO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function ensureExportDirectory() {
  const downloadsDir = app.getPath('downloads');
  const exportDir = path.join(downloadsDir, EXPORT_FOLDER_NAME);
  fs.mkdirSync(exportDir, { recursive: true });
  return exportDir;
}

function sanitizeFileName(fileName) {
  return String(fileName)
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180) || 'clipflow_export.mp4';
}

function findSubtitleFontDir() {
  const candidates = [
    path.join(process.cwd(), 'public', 'fonts', SUBTITLE_FONT_NAME),
    path.join(process.cwd(), 'dist', 'fonts', SUBTITLE_FONT_NAME),
    path.join(__dirname, '../dist/fonts', SUBTITLE_FONT_NAME),
  ];

  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) {
        return path.dirname(candidate);
      }
    } catch {
      // Try the next known app font location.
    }
  }

  return null;
}

function escapeFilterPath(filePath) {
  return String(filePath)
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1200,
    minHeight: 720,
    title: 'ClipFlow',
    backgroundColor: '#090b12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // COOP/COEP headers — required for ffmpeg.wasm SharedArrayBuffer
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Cross-Origin-Opener-Policy': ['same-origin'],
        'Cross-Origin-Embedder-Policy': ['require-corp'],
      },
    });
  });

  // Load the Vite dev server or production build
  const isDev = process.env.NODE_ENV !== 'production' && !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Check VideoCaptioner availability after window loads
  mainWindow.webContents.on('did-finish-load', () => {
    checkVideocaptioner();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// VideoCaptioner availability check
// ---------------------------------------------------------------------------

function checkVideocaptioner() {
  return new Promise((resolve) => {
    const proc = spawnCommand('videocaptioner', ['--version']);
    let output = '';
    proc.stdout.on('data', (d) => (output += d.toString()));
    proc.on('close', (code) => {
      if (code === 0) {
        if (lastVcAvailability !== true) {
          console.log(`[ClipFlow] VideoCaptioner OK: ${output.trim()}`);
        }
        lastVcAvailability = true;
        mainWindow?.webContents.send('vc:status', { available: true, version: output.trim() });
        resolve(true);
      } else {
        if (lastVcAvailability !== false) {
          console.warn('[ClipFlow] VideoCaptioner not found — subtitle recognition/polish will use fallback behavior');
        }
        lastVcAvailability = false;
        mainWindow?.webContents.send('vc:status', { available: false, version: '' });
        resolve(false);
      }
    });
    proc.on('error', () => {
      if (lastVcAvailability !== false) {
        console.warn('[ClipFlow] VideoCaptioner not found — subtitle recognition/polish will use fallback behavior');
      }
      lastVcAvailability = false;
      mainWindow?.webContents.send('vc:status', { available: false, version: '' });
      resolve(false);
    });
  });
}

// ---------------------------------------------------------------------------
// IPC — VideoCaptioner
// ---------------------------------------------------------------------------

function runVcCommand(args, onStdout, onStderr, onExit) {
  return new Promise((resolve, reject) => {
    const vc = 'videocaptioner';
    console.log(`[ClipFlow] Spawning: ${vc} ${args.join(' ')}`);

    const proc = spawnCommand(vc, args);
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      const text = data.toString();
      stdout += text;
      const lines = text.split('\n').filter(Boolean);
      for (const line of lines) {
        onStdout(line);
      }
    });

    proc.stderr.on('data', (data) => {
      const text = data.toString();
      stderr += text;
      const lines = text.split('\n').filter(Boolean);
      for (const line of lines) {
        onStderr(line);
      }
    });

    proc.on('close', (code) => {
      onExit(code);
      if (code === 0) {
        resolve({ code: 0 });
      } else {
        const detail = (stderr || stdout).trim();
        reject(new Error(`videocaptioner exited with code ${code}${detail ? `: ${detail}` : ''}`));
      }
    });

    proc.on('error', (err) => {
      reject(err);
    });
  });
}

function normalizeVcAsrEngine(value) {
  const supported = new Set(['faster-whisper', 'whisper-api', 'bijian', 'jianying', 'whisper-cpp']);
  return supported.has(value) ? value : 'bijian';
}

function normalizeVcLanguage(value) {
  switch (value) {
    case 'zh-CN':
      return 'zh';
    case 'en-US':
      return 'en';
    case 'mixed':
      return 'auto';
    default:
      return value || undefined;
  }
}

ipcMain.handle('vc:transcribe', async (event, { videoPath, outputPath, asr, language }) => {
  const args = ['transcribe', videoPath];
  const normalizedAsr = normalizeVcAsrEngine(asr);
  const normalizedLanguage = normalizeVcLanguage(language);
  if (normalizedAsr) args.push('--asr', normalizedAsr);
  if (normalizedLanguage) args.push('--language', normalizedLanguage);
  if (outputPath) args.push('--output', outputPath);

  return runVcCommand(
    args,
    (line) => event.sender.send('vc:log', { stream: 'stdout', line }),
    (line) => event.sender.send('vc:log', { stream: 'stderr', line }),
    (code) => event.sender.send('vc:exit', { code }),
  );
});

ipcMain.handle('vc:subtitle', async (event, { subtitlePath, translator, targetLanguage }) => {
  const args = ['subtitle', subtitlePath];
  if (translator) args.push('--translator', translator);
  if (targetLanguage) args.push('--target-language', targetLanguage);

  return runVcCommand(
    args,
    (line) => event.sender.send('vc:log', { stream: 'stdout', line }),
    (line) => event.sender.send('vc:log', { stream: 'stderr', line }),
    (code) => event.sender.send('vc:exit', { code }),
  );
});

ipcMain.handle('vc:synthesize', async (event, { videoPath, subtitlePath, outputPath }) => {
  const args = ['synthesize', videoPath, '-s', subtitlePath];
  if (outputPath) args.push('--output', outputPath);

  return runVcCommand(
    args,
    (line) => event.sender.send('vc:log', { stream: 'stdout', line }),
    (line) => event.sender.send('vc:log', { stream: 'stderr', line }),
    (code) => event.sender.send('vc:exit', { code }),
  );
});

ipcMain.handle('vc:check', async () => {
  return new Promise((resolve) => {
    const proc = spawnCommand('videocaptioner', ['--version']);
    let output = '';
    proc.stdout.on('data', (d) => (output += d.toString()));
    proc.on('close', (code) => resolve({ available: code === 0, version: output.trim() }));
    proc.on('error', () => resolve({ available: false, version: '' }));
  });
});

ipcMain.handle('ffmpeg:burnSubtitles', async (event, { jobId, inputPath, subtitlePath, outputPath }) => {
  const normalizedInput = normalizePath(inputPath);
  const normalizedSubtitle = normalizePath(subtitlePath);
  const normalizedOutput = normalizePath(
    outputPath || path.join(os.tmpdir(), `clipflow_${Date.now()}_${Math.random().toString(36).slice(2)}_burned.mp4`),
  );
  const durationSeconds = await probeDurationSeconds(normalizedInput);
  const fontDir = findSubtitleFontDir();
  const subtitleFilter = fontDir
    ? `subtitles='${escapeFilterPath(normalizedSubtitle)}':fontsdir='${escapeFilterPath(fontDir)}'`
    : `subtitles='${escapeFilterPath(normalizedSubtitle)}'`;
  console.log(`[ClipFlow][ffmpeg:subtitleBurn] fontDir=${fontDir || '(not found)'}`);
  console.log(`[ClipFlow][ffmpeg:subtitleBurn] filter=${subtitleFilter}`);

  tempPaths.add(normalizedInput);
  tempPaths.add(normalizedSubtitle);
  tempPaths.add(normalizedOutput);

  const args = [
    '-y',
    '-i',
    normalizedInput,
    '-vf',
    subtitleFilter,
    '-c:a',
    'copy',
    normalizedOutput,
  ];

  console.log(`[ClipFlow] Spawning: ffmpeg ${args.join(' ')}`);
  event.sender.send('ffmpeg:progress', {
    jobId,
    task: 'subtitleBurn',
    percent: 0,
    seconds: 0,
    durationSeconds,
  });

  return new Promise((resolve, reject) => {
    const proc = spawnCommand('ffmpeg', args, { shell: false });
    let stderr = '';
    let lastPercent = -1;

    proc.stdout.on('data', (chunk) => {
      const line = chunk.toString().trim();
      if (line) {
        console.log('[ClipFlow][ffmpeg:subtitleBurn]', line);
      }
    });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
      for (const line of lines) {
        console.log('[ClipFlow][ffmpeg:subtitleBurn]', line);
        if (durationSeconds) {
          const timeMatch = line.match(/time=(\d+:\d+:\d+(?:\.\d+)?)/);
          const currentSeconds = timeMatch ? parseTimecodeToSeconds(timeMatch[1]) : null;
          if (currentSeconds !== null) {
            const percent = Math.max(0, Math.min(99, Math.round((currentSeconds / durationSeconds) * 100)));
            if (percent > lastPercent) {
              lastPercent = percent;
              event.sender.send('ffmpeg:progress', {
                jobId,
                task: 'subtitleBurn',
                percent,
                seconds: currentSeconds,
                durationSeconds,
              });
            }
          }
        }
      }
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
        return;
      }

      event.sender.send('ffmpeg:progress', {
        jobId,
        task: 'subtitleBurn',
        percent: 100,
        seconds: durationSeconds ?? 0,
        durationSeconds,
      });

      try {
        const buffer = fs.readFileSync(normalizedOutput);
        resolve(buffer);
      } catch (error) {
        reject(new Error(`Failed to read ffmpeg output: ${error.message}`));
      } finally {
        try {
          fs.unlinkSync(normalizedOutput);
        } catch {}
        try {
          fs.unlinkSync(normalizedInput);
        } catch {}
        try {
          fs.unlinkSync(normalizedSubtitle);
        } catch {}
      }
    });

    proc.on('error', (error) => {
      try {
        fs.unlinkSync(normalizedOutput);
      } catch {}
      try {
        fs.unlinkSync(normalizedInput);
      } catch {}
      try {
        fs.unlinkSync(normalizedSubtitle);
      } catch {}
      reject(error);
    });
  });
});

ipcMain.handle('ffmpeg:compressVideo', async (event, { jobId, inputPath, resolution, bitrate }) => {
  const normalizedInput = normalizePath(inputPath);
  const normalizedOutput = normalizePath(
    path.join(os.tmpdir(), `clipflow_${Date.now()}_${Math.random().toString(36).slice(2)}_compressed.mp4`),
  );
  const scale = resolutionToScale(resolution);

  return runFfmpegToBuffer(event, {
    jobId,
    task: 'compressVideo',
    inputPath: normalizedInput,
    outputPath: normalizedOutput,
    args: [
      '-y',
      '-i',
      normalizedInput,
      '-vf',
      `scale=${scale}`,
      '-c:v',
      'mpeg4',
      '-b:v',
      bitrate || '8M',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      normalizedOutput,
    ],
  });
});

ipcMain.on('app:log', (_event, payload) => {
  const level = typeof payload?.level === 'string' ? payload.level : 'info';
  const scope = typeof payload?.scope === 'string' ? payload.scope : 'renderer';
  const message = typeof payload?.message === 'string' ? payload.message : '';
  const meta = payload?.meta;
  const prefix = `[ClipFlow][${scope}]`;

  if (level === 'error') {
    console.error(prefix, message, meta ?? '');
    return;
  }

  if (level === 'warn') {
    console.warn(prefix, message, meta ?? '');
    return;
  }

  if (level === 'debug') {
    console.debug(prefix, message, meta ?? '');
    return;
  }

  console.log(prefix, message, meta ?? '');
});

// ---------------------------------------------------------------------------
// IPC — Filesystem helpers
// ---------------------------------------------------------------------------

ipcMain.handle('fs:registerSourcePath', async (_, filePath) => {
  const normalized = normalizePath(filePath);
  if (!isAllowedVideoSource(normalized)) {
    return false;
  }

  try {
    const stat = fs.statSync(normalized);
    if (!stat.isFile()) {
      return false;
    }
  } catch {
    return false;
  }

  allowedSourcePaths.add(normalized);
  return true;
});

ipcMain.handle('fs:readSourceBinary', async (_, filePath) => {
  const normalized = normalizePath(filePath);
  if (!allowedSourcePaths.has(normalized)) {
    throw new Error('Source file is not registered for this session');
  }

  return fs.readFileSync(normalized);
});

ipcMain.handle('fs:createTempPath', async (_, ext = 'tmp') => {
  const tmpDir = os.tmpdir();
  const filename = `clipflow_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const filePath = path.join(tmpDir, filename);
  const normalized = normalizePath(filePath);
  tempPaths.add(normalized);
  return normalized;
});

ipcMain.handle('fs:readTempText', async (_, filePath) => {
  const normalized = normalizePath(filePath);
  if (!tempPaths.has(normalized)) {
    throw new Error('Temp file is not registered for this session');
  }

  try {
    return fs.readFileSync(normalized, 'utf-8');
  } catch (err) {
    throw new Error(`Failed to read temp file ${normalized}: ${err.message}`);
  }
});

ipcMain.handle('fs:writeTempFile', async (_, data, ext = 'mp4') => {
  const tmpDir = os.tmpdir();
  const filename = `clipflow_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const filePath = path.join(tmpDir, filename);
  const normalized = normalizePath(filePath);
  const buffer = Buffer.from(data);
  fs.writeFileSync(normalized, buffer);
  tempPaths.add(normalized);
  return normalized;
});

ipcMain.handle('fs:saveExportFile', async (_, { data, fileName }) => {
  const exportDir = ensureExportDirectory();
  const safeName = sanitizeFileName(fileName);
  const targetPath = path.join(exportDir, safeName);
  const normalized = normalizePath(targetPath);
  const buffer = Buffer.from(data);
  fs.writeFileSync(normalized, buffer);
  const stat = fs.statSync(normalized);
  return {
    filePath: normalized,
    folderPath: exportDir,
    byteSize: stat.size,
  };
});

// ---------------------------------------------------------------------------
// IPC — Shell
// ---------------------------------------------------------------------------

ipcMain.handle('shell:openPath', async (_, filePath) => {
  shell.showItemInFolder(filePath);
});

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});

app.on('before-quit', () => {
  for (const filePath of tempPaths) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore temp cleanup failures.
    }
  }

  tempPaths.clear();
  allowedSourcePaths.clear();
});
