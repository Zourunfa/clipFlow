/**
 * Electron main process — ClipFlow Desktop
 *
 * Handles:
 * - Window creation with COOP/COEP headers (required for ffmpeg.wasm SharedArrayBuffer)
 * - IPC handlers for VideoCaptioner CLI (transcribe / subtitle / synthesize)
 * - File drag-and-drop from OS into the renderer
 */

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function findVideocaptioner() {
  // Check if videocaptioner is available in PATH
  return 'videocaptioner';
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
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // needed for ffmpeg.wasm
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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// IPC — VideoCaptioner
// ---------------------------------------------------------------------------

/**
 * Spawn a videocaptioner command, streaming stdout/stderr back to renderer.
 * Returns a promise that resolves when the process exits.
 */
function runVcCommand(args, onStdout, onStderr, onExit) {
  return new Promise((resolve, reject) => {
    const vc = findVideocaptioner();
    console.log(`[ClipFlow] Spawning: ${vc} ${args.join(' ')}`);

	    const proc = spawn(vc, args, {
	      shell: true,
	      env: { ...process.env },
	    });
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
    const proc = spawn('videocaptioner', ['--version'], { shell: true });
    let output = '';
    proc.stdout.on('data', (d) => (output += d.toString()));
    proc.on('close', (code) => resolve({ available: code === 0, version: output.trim() }));
    proc.on('error', () => resolve({ available: false, version: '' }));
  });
});

// Open a file path in the OS file explorer
ipcMain.handle('shell:openPath', async (_, filePath) => {
  shell.showItemInFolder(filePath);
});

// ---------------------------------------------------------------------------
// IPC — Filesystem helpers (for VideoCaptioner temp file bridge)
// ---------------------------------------------------------------------------

ipcMain.handle('fs:readFile', async (_, filePath) => {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    throw new Error(`Failed to read file ${filePath}: ${err.message}`);
  }
});

ipcMain.handle('fs:writeTempFile', async (_, data, ext = 'mp4') => {
  const tmpDir = os.tmpdir();
  const filename = `clipflow_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const filePath = path.join(tmpDir, filename);
  const buffer = Buffer.from(data);
  fs.writeFileSync(filePath, buffer);
  return filePath;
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
