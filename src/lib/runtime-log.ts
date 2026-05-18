type RuntimeLogLevel = 'info' | 'warn' | 'error' | 'debug';

type RuntimeLogPayload = {
  level: RuntimeLogLevel;
  scope: string;
  message: string;
  meta?: unknown;
};

function getConsoleMethod(level: RuntimeLogLevel) {
  switch (level) {
    case 'warn':
      return console.warn;
    case 'error':
      return console.error;
    case 'debug':
      return console.debug;
    case 'info':
    default:
      return console.info;
  }
}

export function emitRuntimeLog({ level, scope, message, meta }: RuntimeLogPayload) {
  const prefix = `[ClipFlow][${scope}]`;
  const method = getConsoleMethod(level);

  if (meta !== undefined) {
    method(prefix, message, meta);
  } else {
    method(prefix, message);
  }

  if (typeof window !== 'undefined' && window.electronAPI?.debugLog) {
    window.electronAPI.debugLog({ level, scope, message, meta });
  }
}
