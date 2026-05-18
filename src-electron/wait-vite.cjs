/**
 * Waits for the Vite dev server to be ready, then launches Electron.
 * Usage: node src-electron/wait-vite.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const VITE_URL = 'http://localhost:3000';
const MAX_WAIT = 60_000; // 60s timeout
const ELECTRON_ENTRY_DIR = path.join(process.cwd(), 'src-electron');

let electronProcess = null;
let restartTimer = null;

function waitForVite(url, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Vite server timeout')), timeout);
    function tryConnect() {
      http.get(url, (res) => {
        if (res.statusCode === 200) {
          clearTimeout(timer);
          resolve();
        } else {
          setTimeout(tryConnect, 500);
        }
      }).on('error', () => setTimeout(tryConnect, 500));
    }
    tryConnect();
  });
}

function launchElectron() {
  if (electronProcess) {
    electronProcess.kill();
  }

  electronProcess = spawn('electron', ['.'], {
    cwd: process.cwd(),
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, NODE_ENV: 'development' },
  });
}

function scheduleElectronRestart(reason) {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    console.log(`[ClipFlow] ${reason}，重启 Electron 主进程…`);
    launchElectron();
  }, 150);
}

function watchElectronFiles() {
  fs.watch(ELECTRON_ENTRY_DIR, { recursive: true }, (_eventType, filename) => {
    if (!filename || filename.startsWith('.')) {
      return;
    }

    scheduleElectronRestart(`检测到 src-electron/${filename} 变更`);
  });
}

process.on('SIGINT', () => {
  electronProcess?.kill();
  process.exit(0);
});

process.on('SIGTERM', () => {
  electronProcess?.kill();
  process.exit(0);
});

waitForVite(VITE_URL, MAX_WAIT)
  .then(() => {
    console.log('[ClipFlow] Vite ready, launching Electron…');
    launchElectron();
    watchElectronFiles();
  })
  .catch((err) => {
    console.error('[ClipFlow] Failed:', err.message);
    process.exit(1);
  });
