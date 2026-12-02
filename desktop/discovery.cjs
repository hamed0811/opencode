const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const os = require('node:os');
const execFileAsync = promisify(execFile);

const AGENTS = [
  ['opencode', 'OpenCode', 'opencode'],
  ['claude', 'Claude Code', 'claude'],
  ['codex', 'Codex CLI', 'codex'],
  ['gemini', 'Gemini CLI', 'gemini'],
  ['aider', 'Aider', 'aider'],
  ['goose', 'Goose', 'goose'],
  ['cline', 'Cline CLI', 'cline'],
  ['qwen-code', 'Qwen Code', 'qwen'],
  ['kimi', 'Kimi CLI', 'kimi'],
  ['copilot', 'GitHub Copilot CLI', 'copilot'],
  ['amp', 'Amp CLI', 'amp'],
  ['openhands', 'OpenHands CLI', 'openhands'],
  ['continue', 'Continue CLI', 'cn']
];
const TOOLS = [
  ['git', 'Git', 'git'], ['node', 'Node.js', 'node'],
  ['python', 'Python', 'python'], ['docker', 'Docker', 'docker'],
  ['vscode', 'VS Code', 'code'], ['cursor', 'Cursor', 'cursor']
];

async function commandInfo(command) {
  try {
    const locator = process.platform === 'win32' ? 'where.exe' : 'which';
    const located = await execFileAsync(locator, [command], { windowsHide: true, timeout: 2500, maxBuffer: 32768 });
    const executable = String(located.stdout || '').split(/\r?\n/).map(x => x.trim()).find(Boolean);
    if (!executable) return null;
    let version = 'نسخه در دسترس نیست';
    try {
      const isWindowsScript = process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable);
      const result = isWindowsScript
        ? await execFileAsync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '& $env:DISCOVERY_CLI --version'], {
            windowsHide: true, timeout: 3500, maxBuffer: 32768,
            env: { ...process.env, DISCOVERY_CLI: executable }
          })
        : await execFileAsync(executable, ['--version'], { windowsHide: true, timeout: 3500, maxBuffer: 32768 });
      version = String(result.stdout || result.stderr || '').trim().split(/\r?\n/)[0].slice(0, 140) || version;
    } catch {}
    return { command, path: executable, version };
  } catch {
    return null;
  }
}

async function runResolved(executable, args, options = {}) {
  const settings = { windowsHide: true, timeout: options.timeout || 8000, maxBuffer: options.maxBuffer || 262144 };
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable)) {
    const env = { ...process.env, DISCOVERY_CLI: executable, DISCOVERY_ARGS_JSON: JSON.stringify(args) };
    return execFileAsync('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      '$a = ConvertFrom-Json $env:DISCOVERY_ARGS_JSON; & $env:DISCOVERY_CLI @a'
    ], { ...settings, env });
  }
  return execFileAsync(executable, args, settings);
}

async function scanCommands(items) {
  return Promise.all(items.map(async ([id, name, command]) => {
    const details = await commandInfo(command);
    return { id, name, status: details ? 'available' : 'not_found', details };
  }));
}

async function requestJson(url, timeoutMs = 1800) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

function modelNames(data) {
  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
  return rows.map(item => String(item?.id || item?.name || '').trim()).filter(Boolean).slice(0, 30);
}

async function scanLocalProviders() {
  const checks = [
    { id: 'ollama', name: 'Ollama', url: 'http://127.0.0.1:11434/api/tags', kind: 'ollama' },
    { id: 'lmstudio', name: 'LM Studio', url: 'http://127.0.0.1:1234/v1/models', kind: 'openai' },
    { id: 'vllm', name: 'vLLM', url: 'http://127.0.0.1:8000/v1/models', kind: 'openai' },
    { id: 'omniroute', name: 'OmniRoute', url: 'http://127.0.0.1:20128/v1/models', kind: 'openai' }
  ];
  return Promise.all(checks.map(async provider => {
    const result = await requestJson(provider.url);
    return {
      id: provider.id,
      name: provider.name,
      status: result.ok ? 'connected' : [401, 403].includes(result.status) ? 'auth_required' : 'offline',
      endpoint: provider.url,
      models: result.ok ? modelNames(result.data) : [],
      httpStatus: result.status || null
    };
  }));
}

async function inspectOpenCode(cli) {
  if (!cli) return { installed: false, models: [], authenticatedProviders: [], note: 'OpenCode CLI پیدا نشد.' };
  const [modelsResult, authResult] = await Promise.all([
    runResolved(cli.path, ['models'], { timeout: 12000, maxBuffer: 1024 * 1024 }).catch(() => null),
    runResolved(cli.path, ['auth', 'list', '--format', 'json'], { timeout: 8000, maxBuffer: 256 * 1024 }).catch(() => null)
  ]);
  const modelText = String(modelsResult?.stdout || '');
  const models = modelText.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !/^provider\s+model/i.test(line) && !/^[-─]+$/.test(line))
    .slice(0, 40);
  let authenticatedProviders = [];
  const authText = String(authResult?.stdout || '');
  try {
    const parsed = JSON.parse(authText);
    if (Array.isArray(parsed)) {
      authenticatedProviders = parsed.map(item => item?.provider || item?.id || item?.name).filter(Boolean);
    } else if (parsed && typeof parsed === 'object') {
      authenticatedProviders = Object.keys(parsed);
    }
  } catch {
    authenticatedProviders = authText.split(/\r?\n/)
      .map(line => line.trim().split(/\s{2,}|\s+/)[0])
      .filter(line => /^[a-z0-9][a-z0-9._-]{1,40}$/i.test(line))
      .slice(0, 30);
  }
  return {
    installed: true,
    version: cli.version,
    models,
    authenticatedProviders: [...new Set(authenticatedProviders)].slice(0, 30),
    modelsChecked: Boolean(modelsResult),
    authChecked: Boolean(authResult)
  };
}

async function discoverLocalEnvironment() {
  const [agentResults, toolResults, providers] = await Promise.all([
    scanCommands(AGENTS),
    scanCommands(TOOLS),
    scanLocalProviders()
  ]);
  const opencode = agentResults.find(item => item.id === 'opencode');
  const openCodeDetails = await inspectOpenCode(opencode?.details);
  return {
    platform: process.platform,
    hostname: os.hostname(),
    scannedAt: new Date().toISOString(),
    agents: agentResults,
    tools: toolResults,
    providers,
    openCode: openCodeDetails
  };
}

module.exports = { discoverLocalEnvironment };
