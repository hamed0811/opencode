const { app, BrowserWindow, ipcMain, Menu, Tray, shell, safeStorage } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { runOpenCodePrompt } = require('./opencode-runner.cjs');
const { createOpenAICompatibleProvider } = require('../runtime/providers/openai-compatible.cjs');
const { createGeminiClient, DEFAULT_MODEL: GEMINI_MODEL_DEFAULT } = require('../runtime/providers/gemini-rest.cjs');
const { createConnectorHost } = require('../runtime/connectors/connector-host.cjs');
const { EncryptedSecretVault } = require('./secret-vault.cjs');
const instagramConnector = require('../runtime/connectors/instagram.cjs');
const notionConnector = require('../runtime/connectors/notion.cjs');
const githubConnector = require('../runtime/connectors/github.cjs');
const mcpConnector = require('../runtime/connectors/mcp-http.cjs');
const { createCouncilOrchestrator } = require('../runtime/orchestrator.cjs');
const { WorkspaceStore } = require('../runtime/workspace-store.cjs');
const { createOmniRouteClient, DEFAULT_BASE_URL: OMNIROUTE_BASE_URL, DEFAULT_MODEL: OMNIROUTE_MODEL } = require('../runtime/providers/omniroute.cjs');

let mainWindow;
let tray;
let connectorHost;
let secretVault;
let workspaceStore;\nlet activeProjectRun = false;

const GEMINI_KEY_FILE = () => path.join(app.getPath('userData'), 'gemini-key.enc');

async function readGeminiKey() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('secure_storage_unavailable');
  try {
    return safeStorage.decryptString(await fs.readFile(GEMINI_KEY_FILE()));
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

async function saveGeminiKey(value) {
  const key = String(value || '').trim();
  if (key.length < 20 || key.length > 512) throw new Error('invalid_gemini_api_key');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('secure_storage_unavailable');
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(GEMINI_KEY_FILE(), safeStorage.encryptString(key), { mode: 0o600 });
  return { configured: true };
}


async function getOmniRouteCredentials() {
  const credentials = await secretVault.get('provider:omniroute');
  if (!credentials?.apiKey) throw new Error('omniroute_key_missing');
  return credentials;
}

async function saveOmniRouteKey(payload = {}) {
  const apiKey = String(payload.apiKey || '').trim();
  const baseUrl = String(payload.baseUrl || OMNIROUTE_BASE_URL).trim();
  const model = String(payload.model || OMNIROUTE_MODEL).trim();
  const client = createOmniRouteClient({ apiKey, baseUrl, model });
  const health = await client.healthCheck();
  await secretVault.set('provider:omniroute', { apiKey, baseUrl, model });
  return { configured: true, baseUrl, model, modelsAvailable: health.models || 0 };
}

async function getOmniRouteStatus() {
  const credentials = await secretVault.get('provider:omniroute');
  return {
    configured: Boolean(credentials?.apiKey),
    baseUrl: credentials?.baseUrl || OMNIROUTE_BASE_URL,
    model: credentials?.model || OMNIROUTE_MODEL,
    secureStorage: safeStorage.isEncryptionAvailable()
  };
}

async function listOmniRouteModels() {
  const credentials = await getOmniRouteCredentials();
  const client = createOmniRouteClient(credentials);
  return { models: await client.listModels(), baseUrl: credentials.baseUrl || OMNIROUTE_BASE_URL };
}

function createWorkspaceCouncil() {
  return createCouncilOrchestrator({
    projectId: 'default',
    store: workspaceStore,
    onEvent: event => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('council:event', event);
    },
    chat: async (messages, context) => {
      const credentials = await getOmniRouteCredentials();
      const client = createOmniRouteClient({ ...credentials, model: context.model });
      return client.chat(messages, { model: context.model, maxTokens: 4096, temperature: 0.25 });
    }
  });
}

async function runCouncilTask(payload = {}) {\n  if (activeProjectRun) throw new Error('project_run_already_active');\n  activeProjectRun = true;\n  try {\n    const model = String(payload.model || OMNIROUTE_MODEL).trim();\n    return await createWorkspaceCouncil().run(payload.task, { model, projectId: payload.projectId || 'default' });\n  } finally { activeProjectRun = false; }\n}

async function resumeCouncilTask(payload = {}) {\n  if (activeProjectRun) throw new Error('project_run_already_active');\n  activeProjectRun = true;\n  try {\n    const model = String(payload.model || OMNIROUTE_MODEL).trim();\n    return await createWorkspaceCouncil().resume(payload.runId, { model, projectId: payload.projectId || 'default' });\n  } finally { activeProjectRun = false; }\n}

async function geminiChat(payload = {}) {
  const key = await readGeminiKey();
  if (!key) throw new Error('gemini_api_key_missing');
  const model = String(payload.model || GEMINI_MODEL_DEFAULT).trim();
  return createGeminiClient({ apiKey: key }).generateContent(payload.messages, model);
}


const candidates = [
  { id: 'opencode', name: 'OpenCode', commands: ['opencode'] },
  { id: 'claude', name: 'Claude Code', commands: ['claude'] },
  { id: 'cursor', name: 'Cursor', commands: ['cursor'] },
  { id: 'cline', name: 'Cline CLI', commands: ['cline'] },
  { id: 'aider', name: 'Aider', commands: ['aider'] },
  { id: 'gemini', name: 'Gemini CLI', commands: ['gemini'] },
  { id: 'git', name: 'Git', commands: ['git'] },
  { id: 'node', name: 'Node.js', commands: ['node'] },
  { id: 'python', name: 'Python', commands: ['python', 'py'] },
  { id: 'docker', name: 'Docker', commands: ['docker'] },
  { id: 'code', name: 'VS Code', commands: ['code'] }
];

function runCommand(command, args, timeout = 2500) {
  return new Promise(resolve => {
    execFile(command, args, { windowsHide: true, timeout }, (error, stdout, stderr) => {
      if (error) return resolve({ ok: false, error: error.code || 'not_found' });
      resolve({ ok: true, output: String(stdout || stderr || '').trim().split(/\r?\n/)[0].slice(0, 160) });
    });
  });
}

async function detectLocalTools() {
  const results = [];
  for (const candidate of candidates) {
    let found = null;
    for (const command of candidate.commands) {
      const probe = process.platform === 'win32' ? await runCommand('where.exe', [command]) : await runCommand('which', [command]);
      if (probe.ok) {
        const version = await runCommand(command, ['--version']);
        found = { command, path: probe.output, version: version.ok ? version.output : 'unknown' };
        break;
      }
    }
    results.push({
      id: candidate.id,
      name: candidate.name,
      status: found ? 'available' : 'not_found',
      capabilities: found ? inferCapabilities(candidate.id) : [],
      details: found || null
    });
  }
  return { platform: process.platform, hostname: require('node:os').hostname(), scannedAt: new Date().toISOString(), agents: results };
}

function inferCapabilities(id) {
  if (['opencode', 'claude', 'cursor', 'cline', 'aider', 'gemini'].includes(id)) return ['code', 'read_files', 'run_tests', 'git'];
  if (id === 'git') return ['branch', 'commit', 'diff'];
  if (id === 'docker') return ['sandbox', 'containers'];
  if (id === 'node' || id === 'python') return ['runtime', 'tests'];
  return ['detected'];
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#080f1b',
    title: 'Council Room',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
  secretVault = new EncryptedSecretVault({ safeStorage, filePath: path.join(app.getPath('userData'), 'connectors-vault.enc') });
  workspaceStore = new WorkspaceStore(path.join(app.getPath('userData'), 'workspaces'));
  await workspaceStore.recoverInterruptedRuns('default');
  connectorHost = createConnectorHost({ vault: secretVault });
  connectorHost.register(instagramConnector.manifest, instagramConnector.createInstagramConnector());
  connectorHost.register(notionConnector.manifest, notionConnector.createNotionConnector());
  connectorHost.register(githubConnector.manifest, githubConnector.createGitHubConnector());
  connectorHost.register(mcpConnector.manifest, mcpConnector.createMcpHttpConnector());

  ipcMain.handle('companion:detect', detectLocalTools);

  ipcMain.handle('connectors:list', async () => ({ ok: true, connectors: await connectorHost.list() }));
  ipcMain.handle('connectors:connect', async (_event, payload = {}) => {
    try { return { ok: true, result: await connectorHost.connect(payload.id, payload.credentials || {}) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_connect_failed' }; }
  });
  ipcMain.handle('connectors:disconnect', async (_event, id) => {
    try { return { ok: true, result: await connectorHost.disconnect(String(id || '')) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_disconnect_failed' }; }
  });
  ipcMain.handle('connectors:status', async (_event, id) => {
    try { return { ok: true, result: await connectorHost.status(String(id || '')) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_status_failed' }; }
  });
  ipcMain.handle('connectors:execute', async (_event, payload = {}) => {
    try { return { ok: true, result: await connectorHost.execute(payload.id, payload.operation, payload.input || {}) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_operation_failed' }; }
  });
  ipcMain.handle('connectors:pending', async () => ({ ok: true, requests: await connectorHost.listPending() }));
  ipcMain.handle('connectors:approve', async (_event, requestId) => {
    try { return { ok: true, result: await connectorHost.approve(String(requestId || '')) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_approval_failed' }; }
  });
  ipcMain.handle('connectors:deny', async (_event, requestId) => {
    try { return { ok: true, result: await connectorHost.deny(String(requestId || '')) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_denial_failed' }; }
  });

  ipcMain.handle('gemini:status', async () => { try { return { ok: true, configured: Boolean(await readGeminiKey()), secureStorage: safeStorage.isEncryptionAvailable(), defaultModel: GEMINI_MODEL_DEFAULT }; } catch (error) { return { ok: false, configured: false, error: error.message || 'gemini_status_failed' }; } });
  ipcMain.handle('gemini:save-key', async (_event, key) => { try { return { ok: true, result: await saveGeminiKey(key) }; } catch (error) { return { ok: false, error: error.message || 'gemini_key_save_failed' }; } });
  ipcMain.handle('gemini:clear-key', async () => { try { await fs.rm(GEMINI_KEY_FILE(), { force: true }); return { ok: true }; } catch (error) { return { ok: false, error: 'gemini_key_clear_failed' }; } });
  ipcMain.handle('gemini:chat', async (_event, payload) => { try { return { ok: true, result: await geminiChat(payload) }; } catch (error) { return { ok: false, error: error.message || 'gemini_request_failed' }; } });
  ipcMain.handle('council:run', async (_event, payload) => { try { return { ok: true, result: await runCouncilTask(payload) }; } catch (error) { return { ok: false, error: error.message || 'council_run_failed' }; } });
  ipcMain.handle('council:resume', async (_event, payload) => { try { return { ok: true, result: await resumeCouncilTask(payload) }; } catch (error) { return { ok: false, error: error.message || 'council_resume_failed' }; } });
  ipcMain.handle('omniroute:status', async () => { try { return { ok: true, result: await getOmniRouteStatus() }; } catch (error) { return { ok: false, error: error.message || 'omniroute_status_failed' }; } });
  ipcMain.handle('omniroute:save-key', async (_event, payload) => { try { return { ok: true, result: await saveOmniRouteKey(payload) }; } catch (error) { return { ok: false, error: error.message || 'omniroute_key_save_failed' }; } });
  ipcMain.handle('omniroute:models', async () => { try { return { ok: true, result: await listOmniRouteModels() }; } catch (error) { return { ok: false, error: error.message || 'omniroute_models_failed' }; } });
  ipcMain.handle('workspace:list-runs', async () => { try { return { ok: true, runs: await workspaceStore.listRuns('default', 50) }; } catch (error) { return { ok: false, error: error.message || 'workspace_runs_failed' }; } });
  ipcMain.handle('workspace:get-run', async (_event, runId) => { try { return { ok: true, run: await workspaceStore.getRun('default', String(runId || '')) }; } catch (error) { return { ok: false, error: error.message || 'workspace_run_failed' }; } });
  ipcMain.handle('workspace:get-events', async (_event, runId) => { try { return { ok: true, events: await workspaceStore.listEvents('default', { runId: String(runId || ''), limit: 500 }) }; } catch (error) { return { ok: false, error: error.message || 'workspace_events_failed' }; } });
  ipcMain.handle('workspace:get-memory', async () => { try { return { ok: true, memory: await workspaceStore.getMemory('default') }; } catch (error) { return { ok: false, error: error.message || 'workspace_memory_failed' }; } });
  ipcMain.handle('opencode:run-prompt', async (_event, payload = {}) => {
    try {
      return { ok: true, result: await runOpenCodePrompt(payload.prompt, { model: payload.model, cwd: payload.cwd }) };
    } catch (error) {
      return { ok: false, error: error.message || 'opencode_failed' };
    }
  });
  ipcMain.handle('provider:test', async (_event, payload = {}) => {
    try {
      const parsed = new URL(String(payload.baseUrl || ''));
      const allowedKeys = new Map([
        ['api.openai.com', 'OPENAI_API_KEY'],
        ['openrouter.ai', 'OPENROUTER_API_KEY'],
        ['api.openrouter.ai', 'OPENROUTER_API_KEY'],
        ['api.groq.com', 'GROQ_API_KEY'],
        ['api.z.ai', 'ZAI_API_KEY'],
        ['localhost', 'OMNIROUTE_API_KEY'],
        ['127.0.0.1', 'OMNIROUTE_API_KEY']
      ]);
      const expectedKey = allowedKeys.get(parsed.hostname);
      if (!expectedKey) throw new Error('provider_host_not_allowed');
      if (payload.apiKeyEnv !== expectedKey) throw new Error('provider_secret_mapping_not_allowed');
      if (parsed.protocol === 'http:' && (!['localhost', '127.0.0.1'].includes(parsed.hostname) || parsed.port !== '20128')) {
        throw new Error('provider_local_endpoint_not_allowed');
      }
      if (parsed.protocol === 'https:' && parsed.port && parsed.port !== '443') {
        throw new Error('provider_port_not_allowed');
      }
      const allowedPaths = {
        'api.openai.com': ['/v1'],
        'openrouter.ai': ['/api/v1'],
        'api.openrouter.ai': ['/api/v1', '/v1'],
        'api.groq.com': ['/openai/v1'],
        'api.z.ai': ['/v1', '/api/paas/v4']
      };
      if (allowedPaths[parsed.hostname] && !allowedPaths[parsed.hostname].includes(parsed.pathname.replace(/\/+$/, ''))) {
        throw new Error('provider_path_not_allowed');
      }
      if (['localhost', '127.0.0.1'].includes(parsed.hostname) && parsed.pathname.replace(/\/+$/, '') !== '/v1') {
        throw new Error('provider_local_path_not_allowed');
      }
      const provider = createOpenAICompatibleProvider({
        id: payload.id,
        baseUrl: payload.baseUrl,
        model: payload.model,
        apiKeyEnv: payload.apiKeyEnv
      }, { env: process.env });
      return { ok: true, result: await provider.healthCheck() };
    } catch (error) {
      return { ok: false, error: error.message || 'provider_test_failed' };
    }
  });
  ipcMain.handle('companion:open-path', (_event, target) => shell.openPath(target));
  createWindow();
  tray = new Tray(path.join(__dirname, 'tray-icon.png'));
  tray.setToolTip('Council Room — Windows Companion');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'باز کردن Council Room', click: () => mainWindow?.show() },
    { label: 'شناسایی ایجنت‌های ویندوز', click: () => mainWindow?.webContents.send('companion:scan-requested') },
    { type: 'separator' },
    { label: 'خروج', click: () => app.quit() }
  ]));
  app.on('activate', () => { if (!mainWindow) createWindow(); else mainWindow.show(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
