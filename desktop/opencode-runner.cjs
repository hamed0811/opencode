const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const execFileAsync = promisify(execFile);

const MAX_PROMPT_LENGTH = 12000;
const TIMEOUT_MS = 10 * 60 * 1000;

function redact(value) {
  return String(value || '')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED]')
    .replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, '[REDACTED]')
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, '[REDACTED]')
    .slice(0, 700);
}

async function resolveOpenCode() {
  const locator = process.platform === 'win32' ? 'where.exe' : 'which';
  try {
    const result = await execFileAsync(locator, ['opencode'], {
      windowsHide: true,
      timeout: 3000,
      maxBuffer: 32768
    });
    const candidates = String(result.stdout || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const executable = candidates.find(path => /\.(cmd|exe|bat)$/i.test(path)) || candidates[0];
    if (executable) return executable;
  } catch {}
  throw new Error('OpenCode CLI پیدا نشد. نصب و PATH ویندوز را بررسی کنید.');
}

function runOpenCodePrompt(prompt, options = {}) {
  const text = String(prompt || '').trim();
  if (!text) return Promise.reject(new Error('prompt_empty'));
  if (text.length > MAX_PROMPT_LENGTH) return Promise.reject(new Error('prompt_too_long'));

  return resolveOpenCode().then(executable => new Promise((resolve, reject) => {
    const model = String(options.model || '').trim();
    const env = { ...process.env };
    // Keep the user's OpenCode provider environment. Never log credentials.
    const args = ['run'];
    if (model) args.push('--model', model);
    args.push(text);

    let command = executable;
    let commandArgs = args;
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable)) {
      // Keep user input in environment variables. The PowerShell script is constant,
      // so prompt text and model IDs are not interpolated into a shell command string.
      command = 'powershell.exe';
      commandArgs = [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
        'if ($env:COUNCIL_MODEL) { & $env:COUNCIL_OPENCODE_CLI run --model $env:COUNCIL_MODEL $env:COUNCIL_PROMPT } else { & $env:COUNCIL_OPENCODE_CLI run $env:COUNCIL_PROMPT }; exit $LASTEXITCODE'
      ];
      env.COUNCIL_OPENCODE_CLI = executable;
      env.COUNCIL_PROMPT = text;
      env.COUNCIL_MODEL = model;
    }

    execFile(command, commandArgs, {
      cwd: options.cwd || path.resolve(__dirname, '..'),
      env,
      windowsHide: true,
      timeout: TIMEOUT_MS,
      maxBuffer: 2 * 1024 * 1024
    }, (error, stdout, stderr) => {
      const output = String(stdout || '').trim();
      const diagnostic = redact(stderr);
      if (error) {
        const reason = error.killed ? 'زمان اجرای OpenCode تمام شد.' :
          error.code === 'ENOENT' ? 'اجرایی OpenCode پیدا نشد؛ نصب و PATH را بررسی کنید.' :
          diagnostic || error.message || 'اجرای OpenCode ناموفق بود.';
        reject(new Error(redact(reason)));
        return;
      }
      resolve({
        provider: 'opencode-local',
        model: model || null,
        text: output || diagnostic || 'OpenCode پاسخی برنگرداند.',
        cwd: options.cwd || path.resolve(__dirname, '..')
      });
    });
  }));
}

module.exports = { runOpenCodePrompt };
