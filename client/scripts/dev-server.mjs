import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const ngBin = path.join(clientRoot, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');

const ansiRegex = /\x1b\[[0-9;?]*[A-Za-z]/g;

function stripAnsi(value) {
  return value.replace(ansiRegex, '').replace(/\r/g, '');
}

function isNoisyStdoutLine(cleanLine) {
  const trimmed = cleanLine.trim();
  if (!trimmed) {
    return true;
  }
  if (
    trimmed.startsWith('Initial chunk files') ||
    trimmed.startsWith('Lazy chunk files') ||
    trimmed.includes('| Initial total') ||
    trimmed.startsWith('Application bundle generation complete') ||
    trimmed.startsWith('Watch mode enabled') ||
    trimmed.startsWith('NOTE: Raw file sizes') ||
    trimmed.includes('press h + enter to show help')
  ) {
    return true;
  }
  if (/^[\w.-]+\.(js|css|mjs)\s*\|/.test(trimmed)) {
    return true;
  }
  return false;
}

function isNoisyStderrLine(cleanLine) {
  const trimmed = cleanLine.trim();
  if (!trimmed) {
    return true;
  }
  if (/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏❯\-\\|/]+\s*(Building|Changes detected|Rebuilding)/i.test(trimmed)) {
    return true;
  }
  return false;
}

const child = spawn(process.execPath, [ngBin, 'serve', ...process.argv.slice(2)], {
  cwd: clientRoot,
  stdio: ['inherit', 'pipe', 'pipe'],
  env: process.env,
});

let stdoutBuffer = '';
let stderrBuffer = '';

child.stdout.on('data', (chunk) => {
  stdoutBuffer += chunk.toString('utf8');
  const lines = stdoutBuffer.split(/\r?\n/);
  stdoutBuffer = lines.pop() ?? '';
  for (const line of lines) {
    const clean = stripAnsi(line);
    if (!isNoisyStdoutLine(clean)) {
      process.stdout.write(`${line}\n`);
    }
  }
});

child.stderr.on('data', (chunk) => {
  stderrBuffer += chunk.toString('utf8');
  const lines = stderrBuffer.split(/\r?\n/);
  stderrBuffer = lines.pop() ?? '';
  for (const line of lines) {
    const clean = stripAnsi(line);
    if (!isNoisyStderrLine(clean)) {
      process.stderr.write(`${line}\n`);
    }
  }
});

function forwardSignal(signal) {
  if (!child.killed) {
    child.kill(signal);
  }
}

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('close', (code) => {
  if (stdoutBuffer) {
    const clean = stripAnsi(stdoutBuffer);
    if (!isNoisyStdoutLine(clean)) {
      process.stdout.write(`${stdoutBuffer}\n`);
    }
  }
  if (stderrBuffer) {
    const clean = stripAnsi(stderrBuffer);
    if (!isNoisyStderrLine(clean)) {
      process.stderr.write(`${stderrBuffer}\n`);
    }
  }
  process.exit(code ?? 0);
});
