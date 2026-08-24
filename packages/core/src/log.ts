type Level = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(msg: string, ...args: unknown[]): void;
  info(msg: string, ...args: unknown[]): void;
  warn(msg: string, ...args: unknown[]): void;
  error(msg: string, ...args: unknown[]): void;
}

function write(level: Level, scope: string, msg: string, args: unknown[]): void {
  const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] [${scope}] ${msg}`;
  if (level === 'error') {
    console.error(line, ...args);
  } else {
    console.log(line, ...args);
  }
}

export function createLogger(scope: string): Logger {
  return {
    debug: (msg, ...args) => write('debug', scope, msg, args),
    info: (msg, ...args) => write('info', scope, msg, args),
    warn: (msg, ...args) => write('warn', scope, msg, args),
    error: (msg, ...args) => write('error', scope, msg, args),
  };
}
