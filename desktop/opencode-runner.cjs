'use strict';

const { execFile } = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs/promises');
const path = require('node:path');

const MAX_PROMPT_LENGTH = 36000;
const TIMEOUT_MS = 6 * 60 * 1000;
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]/g;

function cleanOutput(value) {
  return String(value || '').replace(ANSI, '').replace(/\r/g, '').trim();
}

function formatConversation(messages) {
  if (!Array.isArray(messages) || messages.length === 0) throw new TypeError('messages_required');
  const text = messages.slice(-40).map(message => {
    const role = String(message?.role || 'user').toUpperCase();
    const content = String(message?.content || '').slice(0, 12000);
    return content ? '--- ' + role + ' ---\n' + content : '';
  }).filter(Boolean).join('\n\n');
  if (!text) throw new TypeError('messages_required');
  return text.slice(-MAX_PROMPT_LENGTH);
}

function runExecutable(command, args = [], options = {}) {
  const timeout = Number.isFinite(options.timeout) ? options.timeout : TIMEOUT_MS;
  const cwd = options.cwd || process.cwd();
  const env = { ...process.env, ...(options.env || {}) };

  return new Promise((resolve, reject) => {
    let executable = command;
    let executableArgs = args;
    if (process.platform === 'win32') {
      const payload = Buffer.from(JSON.stringify([command, ...args]), 'utf8').toString('base64');
      const script = [
        "$ErrorActionPreference = 'Stop'",
        "$items = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:TOM_ARGS_B64)) | ConvertFrom-Json",
        "$app = Get-Command -Name $items[0] -ErrorAction Stop | Where-Object { $_.CommandType -in @('Application','ExternalScript') } | Select-Object -First 1",
        "if (-not $app) { throw 'agent_cli_not_found' }",
        "$nativeArgs = @()",
        "if ($items.Count -gt 1) { $nativeArgs = @($items | Select-Object -Skip 1) }",
        "& $app.Path @nativeArgs",
        "if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }",
        "exit 0"
      ].join('; ');
      executable = 'powershell.exe';
      executableArgs = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64')];
      env.TOM_ARGS_B64 = payload;
    }

    execFile(executable, executableArgs, {
      cwd,
      env,
      windowsHide: true,
      timeout,
      maxBuffer: 8 * 1024 * 1024,
      encoding: 'utf8'
    }, (error, stdout, stderr) => {
      const output = cleanOutput(stdout);
      const diagnostic = cleanOutput(stderr);
      if (error) {
        const combined = (diagnostic + '\n' + output).trim();
        if (error.killed || error.code === 'ETIMEDOUT') return reject(new Error('agent_cli_timeout'));
        if (/429|too many requests|rate.?limit/i.test(combined)) return reject(new Error('agent_provider_rate_limited'));
        if (/not authenticated|not logged in|login required|unauthorized|invalid.*api.?key/i.test(combined)) {
          return reject(new Error('agent_provider_auth_required'));
        }
        if (error.code === 'ENOENT' || /not recognized|cannot find the file/i.test(combined)) {
          return reject(new Error(command + '_cli_not_found'));
        }
        return reject(new Error(command + '_cli_failed' + (diagnostic ? ': ' + diagnostic.slice(0, 500) : '')));
      }
      resolve({ output, diagnostic });
    });
  });
}

async function runOpenCodeCommand(args = [], options = {}) {
  return runExecutable('opencode', args, options);
}

async function runOpenCodePrompt(prompt, options = {}) {
  const text = String(prompt || '').trim();
  if (!text) throw new TypeError('prompt_empty');
  if (text.length > MAX_PROMPT_LENGTH) throw new TypeError('prompt_too_long');
  const args = ['run', '--agent', 'tom-bridge'];
  if (options.model) args.push('--model', String(options.model));
  args.push(text);
  const result = await runOpenCodeCommand(args, options);
  if (!result.output) throw new Error(result.diagnostic || 'opencode_empty_response');
  return {
    provider: 'opencode-local',
    model: options.model || 'OpenCode default',
    text: result.output,
    cwd: options.cwd || process.cwd()
  };
}


async function ensureOpenCodeAgentConfig(directory) {
  const workspace = path.resolve(String(directory || process.cwd()));
  await fs.mkdir(workspace, { recursive: true });
  const configPath = path.join(workspace, 'opencode.json');
  let config = {};
  try {
    config = JSON.parse(await fs.readFile(configPath, 'utf8'));
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('tom_opencode_config_invalid');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (config.agents !== undefined && (!config.agents || typeof config.agents !== 'object' || Array.isArray(config.agents))) {
    throw new Error('tom_opencode_agents_config_invalid');
  }
  const agents = { ...(config.agents || {}) };
  const current = agents['tom-bridge'] && typeof agents['tom-bridge'] === 'object' ? agents['tom-bridge'] : {};
  agents['tom-bridge'] = {
    ...current,
    description: 'Tom assistant bridge. Returns text only. Built-in tools are disabled.',
    mode: 'primary',
    hidden: true,
    system: 'You are the text-only model bridge for Tom. Do not use, request, or call any built-in tool. Return plain text. Follow the system and user instructions included in the prompt. For a Tom tool request, return exactly one <tom_tool_call> JSON block and do not execute the action yourself.',
    permissions: [{ action: '*', resource: '*', effect: 'deny' }]
  };
  config.$schema = config.$schema || 'https://opencode.ai/config.json';
  config.agents = agents;
  const serialized = JSON.stringify(config, null, 2) + '\n';
  let existing = '';
  try { existing = await fs.readFile(configPath, 'utf8'); } catch {}
  if (existing !== serialized) {
    const temporaryPath = configPath + '.' + process.pid + '.tmp';
    await fs.writeFile(temporaryPath, serialized, { encoding: 'utf8', mode: 0o600 });
    await fs.rename(temporaryPath, configPath);
  }
  return workspace;
}

function parseModelList(output) {
  const models = [];
  const seen = new Set();
  for (const line of cleanOutput(output).split('\n')) {
    const match = line.trim().match(/^([a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:/-]*)(?:\s|$)/i);
    if (!match || seen.has(match[1])) continue;
    seen.add(match[1]);
    models.push({ id: match[1], name: match[1] });
  }
  return models;
}

function parseAuthProviders(output) {
  const source = cleanOutput(output);
  if (!source) return [];
  try {
    const parsed = JSON.parse(source);
    const names = Array.isArray(parsed)
      ? parsed.map(item => typeof item === 'string' ? item : item?.provider || item?.id || item?.name)
      : Object.keys(parsed || {});
    return [...new Set(names.map(value => String(value || '').trim()).filter(value => /^[a-z0-9._-]{2,100}$/i.test(value)))];
  } catch {
    return [...new Set(source.split('\n').map(line => line.trim().match(/^([a-z0-9][a-z0-9._-]{1,80})\s+/i)?.[1]).filter(Boolean))];
  }
}

function createOpenCodeLocalClient(options = {}) {
  const cwd = options.cwd || process.cwd();
  return Object.freeze({
    async listModels() {
      const result = await runOpenCodeCommand(['models'], { cwd, timeout: 45000 });
      return parseModelList(result.output).slice(0, 300);
    },
    async listAuthProviders() {
      try {
        const result = await runOpenCodeCommand(['auth', 'list', '--format', 'json'], { cwd, timeout: 30000 });
        return parseAuthProviders(result.output);
      } catch {
        return [];
      }
    },
    async healthCheck() {
      const versionResult = await runOpenCodeCommand(['--version'], { cwd, timeout: 15000 });
      let models = [];
      let authProviders = [];
      try { models = await this.listModels(); } catch {}
      try { authProviders = await this.listAuthProviders(); } catch {}
      return {
        ok: true,
        provider: 'opencode-local',
        version: versionResult.output.split('\n')[0] || 'installed',
        models,
        authProviders,
        ready: models.length > 0
      };
    },
    async chat(messages, params = {}) {
      const prompt = formatConversation(messages);
      const response = await runOpenCodePrompt(prompt, {
        cwd,
        model: params.model || undefined,
        timeout: params.timeout || TIMEOUT_MS
      });
      return { ...response, provider: 'opencode-local' };
    }
  });
}

const AGENT_COMMANDS = Object.freeze({
  claude: { command: 'claude', build: (prompt) => ['-p', prompt, '--output-format', 'text', '--permission-mode', 'plan'] },
  codex: { command: 'codex', build: (prompt, cwd) => ['exec', '--ephemeral', '--sandbox', 'read-only', '--cd', cwd, prompt] },
  gemini: { command: 'gemini', build: (prompt) => ['-p', prompt, '--output-format', 'text', '--sandbox'] },
  cursor: { command: 'agent', build: (prompt) => ['-p', prompt, '--output-format', 'text', '--mode', 'ask'] }
});

async function runDetectedAgent(agentId, messages, options = {}) {
  const id = String(agentId || '').toLowerCase();
  if (id === 'opencode') return createOpenCodeLocalClient(options).chat(messages, options);
  const adapter = AGENT_COMMANDS[id];
  if (!adapter) throw new Error('agent_adapter_not_available:' + id);
  const prompt = formatConversation(messages);
  const cwd = options.cwd || process.cwd();
  const command = id === 'cursor' && ['agent', 'cursor-agent'].includes(String(options.command || '')) ? String(options.command) : adapter.command;
  const result = await runExecutable(command, adapter.build(prompt, cwd), {
    cwd, timeout: options.timeout || TIMEOUT_MS
  });
  if (!result.output) throw new Error(result.diagnostic || id + '_empty_response');
  return { provider: 'agent-cli:' + id, model: options.model || id + ' default', text: result.output, cwd };
}

module.exports = {
  AGENT_COMMANDS,
  cleanOutput,
  formatConversation,
  parseModelList,
  parseAuthProviders,
  ensureOpenCodeAgentConfig,
  runExecutable,
  runOpenCodeCommand,
  runOpenCodePrompt,
  runDetectedAgent,
  createOpenCodeLocalClient
};
