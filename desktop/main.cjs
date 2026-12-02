const { app, BrowserWindow, ipcMain, Menu, Tray, shell, safeStorage, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { runOpenCodePrompt, createOpenCodeLocalClient, runDetectedAgent, AGENT_COMMANDS, ensureOpenCodeAgentConfig } = require('./opencode-runner.cjs');
const { createOpenAICompatibleProvider } = require('../runtime/providers/openai-compatible.cjs');
const { createGeminiClient, DEFAULT_MODEL: GEMINI_MODEL_DEFAULT } = require('../runtime/providers/gemini-rest.cjs');
const { createConnectorHost } = require('../runtime/connectors/connector-host.cjs');
const { EncryptedSecretVault } = require('./secret-vault.cjs');
const instagramConnector = require('../runtime/connectors/instagram.cjs');
const notionConnector = require('../runtime/connectors/notion.cjs');
const githubConnector = require('../runtime/connectors/github.cjs');
const cloudflareConnector = require('../runtime/connectors/cloudflare.cjs');
const mcpConnector = require('../runtime/connectors/mcp-http.cjs');
const { createCouncilOrchestrator } = require('../runtime/orchestrator.cjs');
const { PRIMARY_AGENT_TOOL_GUIDE, createPrimaryAgentTools, runPrimaryAssistantTurn } = require('../runtime/primary-agent-tools.cjs');
const { createWindowsControl } = require('./windows-control.cjs');
const { services: MCP_CATALOG, getMcpService, getMcpConnectorId, createMcpConnectorManifest } = require('../runtime/connectors/mcp-catalog.cjs');
const { randomUUID } = require('node:crypto');
const { WorkspaceStore } = require('../runtime/workspace-store.cjs');
const { createOmniRouteClient, DEFAULT_BASE_URL: OMNIROUTE_BASE_URL, DEFAULT_MODEL: OMNIROUTE_MODEL } = require('../runtime/providers/omniroute.cjs');

const { createOllamaClient, DEFAULT_BASE_URL: OLLAMA_BASE_URL } = require('../runtime/providers/ollama.cjs');
const { createLocalOpenAIClient, scanLocalModelProviders } = require('../runtime/providers/local-openai.cjs');
const { normalizeChatMode, canUseTomTools, getChatModeInstruction } = require('../runtime/chat-mode.cjs');
const { buildSkillContext, ensureSkills } = require('../runtime/skills/auto-injector.cjs');
const { writeXlsx, writeDocx, writePdf } = require('../runtime/artifacts/file-generator.cjs');
const { createCloudBrowserClient } = require('../runtime/connectors/cloud-browser.cjs');
const { createMt5Client, DEFAULT_URL: MT5_BRIDGE_URL, calculateIndicators } = require('../runtime/market/mt5-client.cjs');
const { createCompanionServer } = require('./companion-server.cjs');
const { CHARACTERS, DEFAULT_AGENT_CHARACTERS, normalizeCharacterMap } = require('../runtime/agent-characters.cjs');

let mainWindow;
let tray;
let connectorHost;
let secretVault;
let workspaceStore;
let activeProjectRun = false;
let activeCouncilRunId = null;
let workspaceCouncil = null;
let isQuitting = false;
let mt5BridgeConfig = null;
let mobileCompanion = null;
let primaryWindowsControl = null;

let localAiProviders = [];
let localAiAgents = [];

function normalizeChatProvider(value) {
  const provider = String(value || 'opencode-local').trim().toLowerCase();
  return provider === 'opencode-free' ? 'opencode-local' : provider;
}

async function getAgentWorkspace() {
  const workspace = path.join(app.getPath('userData'), 'agent-workspace');
  return ensureOpenCodeAgentConfig(workspace);
}

async function refreshLocalAiCache() {
  const [providers, detected, geminiKey, omniConfig] = await Promise.all([
    scanLocalModelProviders().catch(() => []),
    detectLocalTools(),
    readGeminiKey().catch(() => ''),
    secretVault?.get('provider:omniroute').catch(() => null) || Promise.resolve(null)
  ]);
  localAiProviders = providers;
  localAiAgents = detected.agents || [];
  const configuredProviders = [];
  if (geminiKey) configuredProviders.push('gemini');
  if (omniConfig?.apiKey) configuredProviders.push('omniroute');
  return { providers, agents: localAiAgents, openCode: detected.openCode || null, configuredProviders };
}

async function chatWithProvider(providerValue, model, messages, signal) {
  const provider = normalizeChatProvider(providerValue);
  const cwd = await getAgentWorkspace();
  if (provider === 'gemini') {
    const geminiMessages = messages.map(message => ({ role: message.role, text: String(message.content || message.text || '') }));
    const result = await geminiChat({ messages: geminiMessages, model: model || GEMINI_MODEL_DEFAULT });
    return { ...result, provider: 'gemini' };
  }
  if (provider === 'opencode-local') {
    return createOpenCodeLocalClient({ cwd }).chat(messages, { model: model || undefined, signal });
  }
  if (provider.startsWith('agent-cli:')) {
    const id = provider.slice('agent-cli:'.length);
    if (!localAiAgents.length) await refreshLocalAiCache();
    const detected = localAiAgents.find(item => item.id === id && item.status === 'available');
    if (!detected || !detected.chatSupported) throw new Error('agent_cli_not_available:' + id);
    return runDetectedAgent(id, messages, { cwd, model: model || undefined, command: detected.details?.command, signal });
  }
  if (provider === 'ollama') {
    const credentials = await getOllamaConfig();
    const selectedModel = String(model || credentials.model || '').trim();
    if (!selectedModel) throw new Error('ollama_model_required');
    return createOllamaClient({ ...credentials, model: selectedModel }).chat(messages, { model: selectedModel, signal });
  }
  if (provider === 'omniroute') {
    const credentials = await getOmniRouteCredentials();
    const selectedModel = String(model || credentials.model || OMNIROUTE_MODEL).trim();
    return createOmniRouteClient({ ...credentials, model: selectedModel }).chat(messages, { model: selectedModel, maxTokens: 4096, temperature: 0.25, signal });
  }
  if (provider.startsWith('local:')) {
    const id = provider.slice('local:'.length);
    if (!localAiProviders.length) await refreshLocalAiCache();
    const discovered = localAiProviders.find(item => item.id === id);
    if (!discovered) throw new Error('local_provider_not_detected:' + id);
    if (discovered.type === 'ollama') {
      if (!model) throw new Error('ollama_model_required');
      return createOllamaClient({ baseUrl: discovered.baseUrl, model }).chat(messages, { model, signal });
    }
    return createLocalOpenAIClient({ id, baseUrl: discovered.baseUrl, model }).chat(messages, { model, signal });
  }
  throw new Error('assistant_provider_unsupported');
}

let agentCharacterProfile = { ...DEFAULT_AGENT_CHARACTERS };
const AGENT_CHARACTER_FILE = () => path.join(app.getPath('userData'), 'agent-characters.json');
async function loadAgentCharacters() { try { agentCharacterProfile = { ...DEFAULT_AGENT_CHARACTERS, ...normalizeCharacterMap(JSON.parse(await fs.readFile(AGENT_CHARACTER_FILE(), 'utf8'))) }; } catch (error) { if (error.code !== 'ENOENT') console.warn('Agent character preferences could not be loaded.'); } }
async function saveAgentCharacters(value = {}) { agentCharacterProfile = { ...agentCharacterProfile, ...normalizeCharacterMap(value) }; await fs.mkdir(app.getPath('userData'), { recursive: true }); await fs.writeFile(AGENT_CHARACTER_FILE(), JSON.stringify(agentCharacterProfile, null, 2), { mode: 0o600 }); mobileCompanion?.setProfile(agentCharacterProfile); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('agent-characters:updated', agentCharacterProfile); return agentCharacterProfile; }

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

const MCP_CATALOG_KEY = 'mcp:catalog';

async function registerSavedMcpConnectors() {
  let saved;
  try { saved = await secretVault.get(MCP_CATALOG_KEY); }
  catch (error) {
    console.warn('Saved MCP app connections could not be loaded:', error.message || 'unknown_error');
    return;
  }
  if (!Array.isArray(saved)) return;
  const existing = new Set((await connectorHost.list()).map(item => item.id));
  for (const serviceId of [...new Set(saved.map(String))]) {
    if (!getMcpService(serviceId)) continue;
    const id = getMcpConnectorId(serviceId);
    if (existing.has(id)) continue;
    connectorHost.register(createMcpConnectorManifest(serviceId), mcpConnector.createMcpHttpConnector());
    existing.add(id);
  }
}

async function addMcpCatalogConnector(payload = {}) {
  const service = getMcpService(payload.service);
  if (!service) throw new Error('mcp_catalog_service_not_found');
  const implementation = mcpConnector.createMcpHttpConnector();
  const credentials = await implementation.validateCredentials({
    serverUrl: payload.serverUrl,
    token: payload.token
  });
  const health = await implementation.healthCheck(credentials);
  if (!health.healthy) throw new Error(health.error || 'mcp_server_connection_failed');
  const id = getMcpConnectorId(service.id);
  const known = new Set((await connectorHost.list()).map(item => item.id));
  if (!known.has(id)) {
    connectorHost.register(createMcpConnectorManifest(service.id), implementation);
  }
  await connectorHost.connect(id, credentials);
  const saved = await secretVault.get(MCP_CATALOG_KEY);
  const serviceIds = Array.isArray(saved) ? saved.map(String) : [];
  if (!serviceIds.includes(service.id)) {
    serviceIds.push(service.id);
    await secretVault.set(MCP_CATALOG_KEY, serviceIds);
  }
  return { id, name: service.name, connected: true, toolCount: health.toolCount };
}

function createWorkspaceCouncil() {
  if (workspaceCouncil) return workspaceCouncil;
  workspaceCouncil = createCouncilOrchestrator({
    projectId: 'default',
    store: workspaceStore,
    onEvent: event => {
      if (event.type === 'run_created') activeCouncilRunId = event.runId;
      if (['run_completed', 'run_paused', 'run_cancelled'].includes(event.type) && activeCouncilRunId === event.runId) {
        if (event.type !== 'run_paused') activeCouncilRunId = null;
      }
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('council:event', event);
    },
    chat: async (messages, context) => chatWithProvider(context.provider, context.model, messages, context.signal)
  });
  return workspaceCouncil;
}

async function runCouncilTask(payload = {}) {
  if (activeProjectRun) throw new Error('project_run_already_active');
  activeProjectRun = true;
  try {
    const provider = normalizeChatProvider(payload.provider);
    if (!['opencode-local', 'omniroute', 'ollama', 'gemini'].includes(provider) && !provider.startsWith('agent-cli:') && !provider.startsWith('local:')) throw new Error('council_provider_unsupported');
    let model = String(payload.model || '').trim();
    if (provider === 'ollama') {
      const config = await getOllamaConfig();
      model = model || config.model;
      if (!model) throw new Error('ollama_model_required');
      await saveOllamaConfig({ baseUrl: config.baseUrl, model });
    } else if (provider === 'gemini') {
      model = model || GEMINI_MODEL_DEFAULT;
    } else if (provider === 'opencode-local' || provider.startsWith('agent-cli:')) {
      // Use the model configured in the selected local agent.
    } else if (provider.startsWith('local:')) {
      if (!model) throw new Error('local_provider_model_required');
    } else {
      model = model || OMNIROUTE_MODEL;
    }
    const skillContext = buildSkillContext(payload.task, { limit: 2 });
    return await createWorkspaceCouncil().run(payload.task, {
      model, provider, projectId: payload.projectId || 'default',
      agents: Array.isArray(payload.agents) ? payload.agents : [],
      skillInstructions: skillContext.instructions,
      selectedSkills: skillContext.skills
    });
  } finally {
    activeProjectRun = false;
    activeCouncilRunId = null;
  }
}

async function resumeCouncilTask(payload = {}) {
  if (activeProjectRun) throw new Error('project_run_already_active');
  activeProjectRun = true;
  try {
    const projectId = payload.projectId || 'default';
    const prior = await workspaceStore.getRun(projectId, String(payload.runId || ''));
    if (!prior) throw new Error('run_not_found');
    const provider = normalizeChatProvider(payload.provider || prior.provider);
    if (!['opencode-local', 'omniroute', 'ollama', 'gemini'].includes(provider) && !provider.startsWith('agent-cli:') && !provider.startsWith('local:')) throw new Error('council_provider_unsupported');
    let model = String(payload.model || prior.model || '').trim();
    if (provider === 'ollama') {
      const config = await getOllamaConfig();
      model = model || config.model;
      if (!model) throw new Error('ollama_model_required');
      await saveOllamaConfig({ baseUrl: config.baseUrl, model });
    } else if (provider === 'gemini') {
      model = model || GEMINI_MODEL_DEFAULT;
    } else if (provider === 'opencode-local' || provider.startsWith('agent-cli:')) {
      // Use the model configured in the selected local agent.
    } else if (provider.startsWith('local:')) {
      if (!model) throw new Error('local_provider_model_required');
    } else {
      model = model || OMNIROUTE_MODEL;
    }
    activeCouncilRunId = String(payload.runId);
    return await createWorkspaceCouncil().resume(payload.runId, { model, provider, projectId });
  } finally {
    activeProjectRun = false;
    activeCouncilRunId = null;
  }
}

function controlCouncilRun(action, payload = {}) {
  const runId = String(payload.runId || activeCouncilRunId || '');
  if (!runId || !workspaceCouncil) throw new Error('council_run_not_active');
  const accepted = action === 'pause' ? workspaceCouncil.pause(runId) : workspaceCouncil.cancel(runId);
  if (!accepted) throw new Error('council_run_not_active');
  return { accepted: true, runId, action };
}


async function saveOllamaConfig(payload = {}) {
  const baseUrl = String(payload.baseUrl || OLLAMA_BASE_URL).trim();
  const model = String(payload.model || '').trim();
  const client = createOllamaClient({ baseUrl, model });
  const health = await client.healthCheck();
  const models = await client.listModels();
  await secretVault.set('provider:ollama', { baseUrl, model });
  return { connected: true, baseUrl, model, modelsAvailable: models.length, health };
}
async function getOllamaConfig() { return await secretVault.get('provider:ollama') || { baseUrl: OLLAMA_BASE_URL, model: '' }; }
async function listOllamaModels() { const cfg=await getOllamaConfig(); const client=createOllamaClient(cfg); return { models:await client.listModels(),baseUrl:cfg.baseUrl }; }
async function ollamaChat(payload={}) { const cfg=await getOllamaConfig(); if(!cfg.model&&!payload.model)throw new Error('ollama_model_required');return createOllamaClient(cfg).chat(payload.messages,{model:payload.model||cfg.model,options:payload.options}); }
async function saveCloudBrowserConfig(payload={}) {
 const config={baseUrl:String(payload.baseUrl||'').trim(),token:String(payload.token||'').trim()};
 const client=createCloudBrowserClient(config); const health=await client.health(); const capabilities=await client.capabilities();
 await secretVault.set('connector:cloud-browser',config); return {connected:true,health,capabilities};
}
async function getCloudBrowserStatus(){const config=await secretVault.get('connector:cloud-browser');return{configured:Boolean(config?.baseUrl),baseUrl:config?.baseUrl||'',tokenConfigured:Boolean(config?.token)};}
async function exportArtifact(payload={}) {
 const type=String(payload.type||'').toLowerCase(),data=payload.data||{};
 const ext={xlsx:'.xlsx',docx:'.docx',pdf:'.pdf'}[type];if(!ext)throw new Error('artifact_format_unsupported');
 const choice=await dialog.showSaveDialog(mainWindow,{defaultPath:String(payload.name||'document')+ext,filters:[{name:type.toUpperCase(),extensions:[type]}]});
 if(choice.canceled||!choice.filePath)return{canceled:true};
 const outputDir=path.dirname(choice.filePath),name=path.basename(choice.filePath);
 const result=type==='xlsx'?await writeXlsx({outputDir,name,sheets:data.sheets||[]}):type==='docx'?await writeDocx({outputDir,name,title:data.title,paragraphs:data.paragraphs||[],tables:data.tables||[]}):await writePdf({outputDir,name,title:data.title,paragraphs:data.paragraphs||[]});
 return result;
}
async function requestPrimaryActionApproval(request = {}) {
  const action = String(request.action || '');
  const labels = {
    open_app: 'باز کردن برنامه ویندوز',
    open_path: 'باز کردن فایل یا پوشه',
    open_url: 'باز کردن نشانی وب',
    cancel_agents: 'لغو اجرای ایجنت‌ها'
  };
  const message = labels[action] || 'اجازه اجرای این اقدام';
  const detail = action === 'open_app'
    ? 'برنامه: ' + String(request.label || request.app || '').slice(0, 160)
    : action === 'open_path'
      ? 'مسیر: ' + String(request.path || '').slice(0, 400)
      : action === 'open_url'
        ? 'نشانی: ' + String(request.url || '').slice(0, 500)
        : action === 'cancel_agents'
          ? 'شناسه اجرا: ' + String(request.runId || 'اجرای فعال')
          : 'این اقدام از طرف ایجنت اصلی درخواست شده است.';
  const options = {
    type: 'warning',
    title: 'تأیید اقدام ایجنت اصلی',
    message,
    detail,
    buttons: ['لغو', 'تأیید و اجرا'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  };
  const result = mainWindow && !mainWindow.isDestroyed()
    ? await dialog.showMessageBox(mainWindow, options)
    : await dialog.showMessageBox(options);
  return result.response === 1;
}

function getPrimaryWindowsControl() {
  if (primaryWindowsControl) return primaryWindowsControl;
  primaryWindowsControl = createWindowsControl({
    platform: process.platform,
    homeDir: require('node:os').homedir(),
    openPath: async target => {
      const error = await shell.openPath(target);
      if (error) throw new Error('windows_open_path_failed');
      return '';
    },
    openExternal: target => shell.openExternal(target),
    requestApproval: requestPrimaryActionApproval,
    audit: async payload => {
      const entry = {
        eventId: randomUUID(),
        runId: activeCouncilRunId || 'primary-chat',
        projectId: 'default',
        type: 'primary_agent_windows_action',
        timestamp: Date.now(),
        payload
      };
      if (workspaceStore?.appendEvent) await workspaceStore.appendEvent('default', entry);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('primary-agent:tool-event', entry);
    }
  });
  return primaryWindowsControl;
}

function createPrimaryAssistantToolRuntime(provider, model, availableAgents) {
  return createPrimaryAgentTools({
    windows: getPrimaryWindowsControl(),
    connectors: connectorHost,
    availableAgents,
    delegateTask: ({ task, agents }) => runCouncilTask({ task, provider, model, agents }),
    getAgentStatus: async () => {
      const runs = await workspaceStore.listRuns('default', 10);
      return {
        activeRunId: activeCouncilRunId,
        runs: runs.map(run => ({
          id: run.id,
          task: String(run.task || '').slice(0, 240),
          status: run.status,
          currentStage: run.stages?.[run.stageIndex]?.agentName || null,
          completedStages: Number(run.stageIndex || 0),
          totalStages: Array.isArray(run.stages) ? run.stages.length : 0
        }))
      };
    },
    pauseAgentRun: runId => controlCouncilRun('pause', { runId }),
    cancelAgentRun: async runId => {
      const selectedRunId = String(runId || activeCouncilRunId || '');
      if (!selectedRunId) throw new Error('council_run_not_active');
      if (!await requestPrimaryActionApproval({ action: 'cancel_agents', runId: selectedRunId })) {
        return { accepted: false, denied: true, runId: selectedRunId };
      }
      return controlCouncilRun('cancel', { runId: selectedRunId });
    }
  });
}

async function directAssistantChat(payload = {}) {
  const provider = normalizeChatProvider(payload.provider);
  if (!['opencode-local', 'omniroute', 'ollama', 'gemini'].includes(provider) && !provider.startsWith('agent-cli:') && !provider.startsWith('local:')) {
    throw new Error('assistant_provider_unsupported');
  }
  const model = String(payload.model || '').trim();
  const mode = normalizeChatMode(payload.mode);
  const agent = payload.agent && typeof payload.agent === 'object' ? payload.agent : {};
  const name = String(agent.name || 'Tom').slice(0, 80);
  const role = String(agent.role || 'ایجنت اصلی').slice(0, 300);
  if (!Array.isArray(payload.messages) || !payload.messages.length) throw new Error('assistant_messages_required');
  const history = payload.messages.slice(-40).map(message => {
    const messageRole = message?.role === 'assistant' ? 'assistant' : 'user';
    const content = String(message?.content || '').slice(0, 12000);
    return { role: messageRole, content };
  }).filter(message => message.content);
  if (!history.length) throw new Error('assistant_messages_required');

  const isPrimary = agent.id === 'tom' && agent.primary === true;
  const canUseTomToolsForTurn = canUseTomTools(isPrimary, mode);
  const availableAgents = (Array.isArray(payload.availableAgents) ? payload.availableAgents : [])
    .filter(item => item && /^agent-[a-z0-9_-]{1,70}$/i.test(String(item.id || '')))
    .slice(0, 12)
    .map(item => ({
      id: String(item.id),
      name: String(item.name || 'ایجنت').slice(0, 48),
      role: String(item.role || 'ایجنت تخصصی').slice(0, 160)
    }));

  const systemContent = [
    'You are ' + name + '. Role: ' + role + '. You are an assistant inside Tom.',
    'Answer in the same language as the user. Use clear Persian when the user writes Persian.',
    'Normal chat is separate from project missions.',
    getChatModeInstruction(mode, isPrimary),
    canUseTomToolsForTurn ? PRIMARY_AGENT_TOOL_GUIDE :
      'You do not have permission to use Windows tools, connectors, or other agents in this mode. Do not output a tom_tool_call.',
    isPrimary && String(payload.personalInstructions || '').trim()
      ? 'User personal instructions: ' + String(payload.personalInstructions).trim().slice(0, 2000)
      : ''
  ];
  if (canUseTomToolsForTurn) {
    const connectedApps = connectorHost
      ? (await connectorHost.list()).filter(item => item.connected)
      : [];
    systemContent.push('Connected apps and their tool IDs: ' + (connectedApps.length
      ? connectedApps.map(item => item.id + ' | ' + item.name + ' | ' + item.operations.map(operation => operation.id + ':' + operation.risk).join(', ')).join('\n')
      : 'No apps are connected yet. Use list_connected_apps to check.'));
    systemContent.push('Available user-created agents: ' + (availableAgents.length
      ? availableAgents.map(item => item.id + ' | ' + item.name + ' | ' + item.role).join('\n')
      : 'No user-created agents are available. The built-in architect, builder and critic remain available.'));
  }

  const latestUserMessage = [...history].reverse().find(message => message.role === 'user')?.content || '';
  const skillContext = buildSkillContext(latestUserMessage, { limit: 2 });
  if (skillContext.instructions) systemContent.push(skillContext.instructions);
  const messages = [{ role: 'system', content: systemContent.join('\n\n') }, ...history];
  const chat = conversation => chatWithProvider(provider, model, conversation);

  if (!canUseTomToolsForTurn) return { ...(await chat(messages)), skills: skillContext.skills };
  const tools = createPrimaryAssistantToolRuntime(provider, model, availableAgents);
  return { ...(await runPrimaryAssistantTurn({ chat, messages, tools, maxToolCalls: 4 })), skills: skillContext.skills };
}
async function geminiChat(payload = {}) {
  const key = await readGeminiKey();
  if (!key) throw new Error('gemini_api_key_missing');
  const model = String(payload.model || GEMINI_MODEL_DEFAULT).trim();
  const messages = (Array.isArray(payload.messages) ? payload.messages : []).map(item => ({ ...item, text: String(item.text ?? item.content ?? '') }));
  return createGeminiClient({ apiKey: key }).generateContent(messages, model);
}


const candidates = [
  { id: 'opencode', name: 'OpenCode', commands: ['opencode'] },
  { id: 'claude', name: 'Claude Code', commands: ['claude'] },
  { id: 'codex', name: 'Codex CLI', commands: ['codex'] },
  { id: 'gemini', name: 'Gemini CLI', commands: ['gemini'] },
  { id: 'cursor', name: 'Cursor Agent', commands: ['cursor-agent', 'agent'] },
  { id: 'goose', name: 'Goose', commands: ['goose'] },
  { id: 'cline', name: 'Cline CLI', commands: ['cline'] },
  { id: 'aider', name: 'Aider', commands: ['aider'] },
  { id: 'qwen', name: 'Qwen Code', commands: ['qwen'] },
  { id: 'kimi', name: 'Kimi CLI', commands: ['kimi'] },
  { id: 'claude-acp', name: 'Claude ACP Adapter', commands: ['claude-agent-acp'] },
  { id: 'codex-acp', name: 'Codex ACP Adapter', commands: ['codex-acp'] },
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
        const version = await runExecutable(command, ['--version'], { cwd: app.getPath('userData'), timeout: 7000 }).catch(() => ({ output: '' }));
        found = { command, path: probe.output, version: version.output || 'installed' };
        break;
      }
    }
    const chatSupported = Boolean(found && (candidate.id === 'opencode' || Object.prototype.hasOwnProperty.call(AGENT_COMMANDS, candidate.id)));
    results.push({
      id: candidate.id,
      name: candidate.name,
      status: found ? 'available' : 'not_found',
      chatSupported,
      connection: found ? (chatSupported ? 'ready_to_connect' : 'detected_only') : 'not_installed',
      capabilities: found ? inferCapabilities(candidate.id) : [],
      details: found || null
    });
  }
  const opencodeDetected = results.some(item => item.id === 'opencode' && item.status === 'available');
  let openCode = null;
  if (opencodeDetected) {
    try { openCode = await createOpenCodeLocalClient({ cwd: await getAgentWorkspace() }).healthCheck(); }
    catch (error) { openCode = { ok: false, ready: false, error: error.message || 'opencode_check_failed' }; }
  }
  return { platform: process.platform, hostname: require('node:os').hostname(), scannedAt: new Date().toISOString(), agents: results, openCode };
}

function inferCapabilities(id) {
  if (['opencode', 'claude', 'codex', 'cursor', 'cline', 'aider', 'gemini', 'goose', 'qwen', 'kimi'].includes(id)) return ['chat', 'code', 'read_files'];
  if (id.endsWith('-acp')) return ['agent_protocol'];
  if (id === 'git') return ['branch', 'commit', 'diff'];
  if (id === 'docker') return ['sandbox', 'containers'];
  if (id === 'node' || id === 'python') return ['runtime', 'tests'];
  return ['detected'];
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#080f1b',
    title: 'Tom',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWindow.on('close', event => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
  secretVault = new EncryptedSecretVault({ safeStorage, filePath: path.join(app.getPath('userData'), 'connectors-vault.enc') });
  workspaceStore = new WorkspaceStore(path.join(app.getPath('userData'), 'workspaces'));
  await workspaceStore.listProjects();
  await loadAgentCharacters();
  for (const project of await workspaceStore.listProjects()) await workspaceStore.recoverInterruptedRuns(project.id);
  ensureSkills();
  connectorHost = createConnectorHost({ vault: secretVault });
  connectorHost.register(instagramConnector.manifest, instagramConnector.createInstagramConnector());
  connectorHost.register(notionConnector.manifest, notionConnector.createNotionConnector());
  connectorHost.register(githubConnector.manifest, githubConnector.createGitHubConnector());
  connectorHost.register(cloudflareConnector.manifest, cloudflareConnector.createCloudflareConnector());
  connectorHost.register(mcpConnector.manifest, mcpConnector.createMcpHttpConnector());
  await registerSavedMcpConnectors();

  ipcMain.handle('companion:detect', detectLocalTools);
  ipcMain.handle('skills:list', async () => {
    try {
      const skills = ensureSkills().map(({ id, name, description, capabilities }) => ({ id, name, description, capabilities }));
      return { ok: true, skills };
    } catch (error) {
      return { ok: false, error: error.message || 'skills_list_failed' };
    }
  });
  ipcMain.handle('local-ai:discover', async () => {
    try { return { ok: true, result: await refreshLocalAiCache() }; }
    catch (error) { return { ok: false, error: error.message || 'local_ai_discovery_failed' }; }
  });
  ipcMain.handle('local-ai:test-opencode', async () => {
    try {
      const client = createOpenCodeLocalClient({ cwd: await getAgentWorkspace() });
      const result = await client.chat([
        { role: 'system', content: 'این یک آزمون اتصال است. فقط عبارت TOM_READY را برگردان.' },
        { role: 'user', content: 'برای آزمون اتصال فقط بنویس TOM_READY.' }
      ], { timeout: 90000 });
      return { ok: true, result: { provider: 'opencode-local', model: result.model, text: String(result.text || '').slice(0, 120) } };
    } catch (error) {
      return { ok: false, error: error.message || 'opencode_connection_test_failed' };
    }
  });
  ipcMain.handle('mobile-companion:start', async () => { try { if (!mobileCompanion) mobileCompanion = createCompanionServer({ workspaceStore, runTask: runCouncilTask, resumeTask: resumeCouncilTask, isBusy: () => activeProjectRun, initialProfile: agentCharacterProfile, saveProfile: saveAgentCharacters }); return { ok: true, result: await mobileCompanion.start() }; } catch (error) { return { ok: false, error: error.message || 'mobile_companion_start_failed' }; } });
  ipcMain.handle('mobile-companion:stop', async () => { try { await mobileCompanion?.stop(); mobileCompanion = null; return { ok: true }; } catch (error) { return { ok: false, error: error.message || 'mobile_companion_stop_failed' }; } });
  ipcMain.handle('agent-characters:list', async () => ({ ok: true, characters: CHARACTERS, profile: agentCharacterProfile }));
  ipcMain.handle('agent-characters:set', async (_event, payload = {}) => { try { return { ok: true, profile: await saveAgentCharacters(payload.characters || {}) }; } catch (error) { return { ok: false, error: error.message || 'agent_character_save_failed' }; } });

  ipcMain.handle('connectors:list', async () => ({ ok: true, connectors: await connectorHost.list() }));
  ipcMain.handle('connectors:catalog', async () => ({ ok: true, catalog: MCP_CATALOG }));
  ipcMain.handle('connectors:mcp-add', async (_event, payload = {}) => {
    try { return { ok: true, result: await addMcpCatalogConnector(payload) }; }
    catch (error) { return { ok: false, error: error.message || 'mcp_connector_add_failed' }; }
  });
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




  ipcMain.handle('mt5:ai-analysis', async (_event, payload = {}) => { try { if (!mt5BridgeConfig) throw new Error('mt5_bridge_not_connected'); const market = await createMt5Client(mt5BridgeConfig).rates({ symbol: payload.symbol || 'XAUUSD', timeframe: payload.timeframe || 'M15', count: 100 }); const indicators = calculateIndicators(market.bars); const ai = createOpenCodeLocalClient({ cwd: await getAgentWorkspace() }); const compactBars = market.bars.slice(-40).map(x => ({ time: x.time, open: x.open, high: x.high, low: x.low, close: x.close, tickVolume: x.tickVolume })); const result = await ai.chat([{ role: 'system', content: 'تو تحلیلگر بازار طلا و فارکس هستی. فقط داده ورودی را تحلیل کن. قیمت یا خبر بیرونی جعل نکن. جهت، ساختار، مومنتوم، نوسان، سطوح قابل مشاهده، سناریوی صعودی و نزولی و شرایط ابطال را جدا کن. اگر داده کافی نیست بگو. هیچ دستور خرید یا فروش قطعی نده و هیچ سفارش اجرا نکن. پاسخ فارسی و خلاصه باشد.' }, { role: 'user', content: JSON.stringify({ symbol: market.symbol, timeframe: market.timeframe, quote: market.quote, indicators, recentBars: compactBars }) }], { model: undefined, maxTokens: 1800, temperature: 0.2 }); return { ok: true, result: { text: result.text, model: result.model, symbol: market.symbol, timeframe: market.timeframe, indicators } }; } catch (error) { return { ok: false, error: error.message || 'mt5_ai_analysis_failed' }; } });

  ipcMain.handle('mt5:connect', async (_event, payload = {}) => { try { const config = { baseUrl: String(payload.baseUrl || MT5_BRIDGE_URL), token: String(payload.token || '') }; const client = createMt5Client(config); const health = await client.health(); if (!health.connected) throw new Error('mt5_terminal_not_connected'); mt5BridgeConfig = config; return { ok: true, health }; } catch (error) { mt5BridgeConfig = null; return { ok: false, error: error.message || 'mt5_connect_failed' }; } });
  ipcMain.handle('mt5:status', async () => { if (!mt5BridgeConfig) return { ok: false, connected: false }; try { const health = await createMt5Client(mt5BridgeConfig).health(); return { ok: true, health }; } catch (error) { return { ok: false, connected: false, error: error.message || 'mt5_status_failed' }; } });
  ipcMain.handle('mt5:symbols', async () => { try { if (!mt5BridgeConfig) throw new Error('mt5_bridge_not_connected'); return { ok: true, result: await createMt5Client(mt5BridgeConfig).symbols() }; } catch (error) { return { ok: false, error: error.message || 'mt5_symbols_failed' }; } });
  ipcMain.handle('mt5:rates', async (_event, payload = {}) => { try { if (!mt5BridgeConfig) throw new Error('mt5_bridge_not_connected'); const result = await createMt5Client(mt5BridgeConfig).rates(payload); return { ok: true, result: { ...result, indicators: calculateIndicators(result.bars) } }; } catch (error) { return { ok: false, error: error.message || 'mt5_rates_failed' }; } });

  ipcMain.handle('ollama:status',async()=>{try{const cfg=await getOllamaConfig();const client=createOllamaClient(cfg);const h=await client.healthCheck();return{ok:true,config:cfg,health:h};}catch(error){return{ok:false,error:error.message||'ollama_status_failed'};}});
  ipcMain.handle('ollama:connect',async(_event,payload)=>{try{return{ok:true,result:await saveOllamaConfig(payload)};}catch(error){return{ok:false,error:error.message||'ollama_connect_failed'};}});
  ipcMain.handle('ollama:models',async()=>{try{return{ok:true,result:await listOllamaModels()};}catch(error){return{ok:false,error:error.message||'ollama_models_failed'};}});
  ipcMain.handle('ollama:chat',async(_event,payload)=>{try{return{ok:true,result:await ollamaChat(payload)};}catch(error){return{ok:false,error:error.message||'ollama_chat_failed'};}});
  ipcMain.handle('artifacts:export',async(_event,payload)=>{try{return{ok:true,result:await exportArtifact(payload)};}catch(error){return{ok:false,error:error.message||'artifact_export_failed'};}});
  ipcMain.handle('browser-worker:status',async()=>{try{return{ok:true,result:await getCloudBrowserStatus()};}catch(error){return{ok:false,error:error.message||'browser_worker_status_failed'};}});
  ipcMain.handle('browser-worker:connect',async(_event,payload)=>{try{return{ok:true,result:await saveCloudBrowserConfig(payload)};}catch(error){return{ok:false,error:error.message||'browser_worker_connect_failed'};}});
  ipcMain.handle('assistant:chat', async (_event, payload = {}) => { try { return { ok: true, result: await directAssistantChat(payload) }; } catch (error) { return { ok: false, error: error.message || 'assistant_chat_failed' }; } });
  ipcMain.handle('gemini:status', async () => { try { return { ok: true, configured: Boolean(await readGeminiKey()), secureStorage: safeStorage.isEncryptionAvailable(), defaultModel: GEMINI_MODEL_DEFAULT }; } catch (error) { return { ok: false, configured: false, error: error.message || 'gemini_status_failed' }; } });
  ipcMain.handle('gemini:save-key', async (_event, key) => { try { return { ok: true, result: await saveGeminiKey(key) }; } catch (error) { return { ok: false, error: error.message || 'gemini_key_save_failed' }; } });
  ipcMain.handle('gemini:clear-key', async () => { try { await fs.rm(GEMINI_KEY_FILE(), { force: true }); return { ok: true }; } catch (error) { return { ok: false, error: 'gemini_key_clear_failed' }; } });
  ipcMain.handle('gemini:chat', async (_event, payload) => { try { return { ok: true, result: await geminiChat(payload) }; } catch (error) { return { ok: false, error: error.message || 'gemini_request_failed' }; } });
  ipcMain.handle('council:run', async (_event, payload) => { try { return { ok: true, result: await runCouncilTask(payload) }; } catch (error) { return { ok: false, error: error.message || 'council_run_failed' }; } });
  ipcMain.handle('council:resume', async (_event, payload) => { try { return { ok: true, result: await resumeCouncilTask(payload) }; } catch (error) { return { ok: false, error: error.message || 'council_resume_failed' }; } });
  ipcMain.handle('council:pause', async (_event, payload = {}) => {
    try { return { ok: true, result: controlCouncilRun('pause', payload) }; }
    catch (error) { return { ok: false, error: error.message || 'council_pause_failed' }; }
  });
  ipcMain.handle('council:cancel', async (_event, payload = {}) => {
    try { return { ok: true, result: controlCouncilRun('cancel', payload) }; }
    catch (error) { return { ok: false, error: error.message || 'council_cancel_failed' }; }
  });
  ipcMain.handle('opencode-free:models', async () => { try { return { ok: true, result: { models: await createOpenCodeLocalClient({ cwd: await getAgentWorkspace() }).listModels(), defaultModel: '' } }; } catch (error) { return { ok: false, error: error.message || 'opencode_local_models_failed' }; } });
  ipcMain.handle('opencode-free:status', async () => { try { const result = await createOpenCodeLocalClient({ cwd: await getAgentWorkspace() }).healthCheck(); return { ok: true, result }; } catch (error) { return { ok: false, error: error.message || 'opencode_local_status_failed' }; } });
  ipcMain.handle('omniroute:status', async () => { try { return { ok: true, result: await getOmniRouteStatus() }; } catch (error) { return { ok: false, error: error.message || 'omniroute_status_failed' }; } });
  ipcMain.handle('omniroute:save-key', async (_event, payload) => { try { return { ok: true, result: await saveOmniRouteKey(payload) }; } catch (error) { return { ok: false, error: error.message || 'omniroute_key_save_failed' }; } });
  ipcMain.handle('omniroute:models', async () => { try { return { ok: true, result: await listOmniRouteModels() }; } catch (error) { return { ok: false, error: error.message || 'omniroute_models_failed' }; } });
  ipcMain.handle('workspace:list-projects', async () => { try { return { ok: true, projects: await workspaceStore.listProjects() }; } catch (error) { return { ok: false, error: error.message || 'workspace_projects_failed' }; } });
  ipcMain.handle('workspace:create-project', async (_event, name) => { try { return { ok: true, project: await workspaceStore.createProject(name) }; } catch (error) { return { ok: false, error: error.message || 'workspace_project_create_failed' }; } });
  ipcMain.handle('workspace:list-runs', async (_event, projectId = 'default') => { try { return { ok: true, runs: await workspaceStore.listRuns(String(projectId || 'default'), 50) }; } catch (error) { return { ok: false, error: error.message || 'workspace_runs_failed' }; } });
  ipcMain.handle('workspace:get-run', async (_event, payload = {}) => { try { return { ok: true, run: await workspaceStore.getRun(String(payload.projectId || 'default'), String(payload.runId || '')) }; } catch (error) { return { ok: false, error: error.message || 'workspace_run_failed' }; } });
  ipcMain.handle('workspace:get-events', async (_event, payload = {}) => { try { return { ok: true, events: await workspaceStore.listEvents(String(payload.projectId || 'default'), { runId: String(payload.runId || ''), limit: 500 }) }; } catch (error) { return { ok: false, error: error.message || 'workspace_events_failed' }; } });
  ipcMain.handle('workspace:get-memory', async (_event, projectId = 'default') => { try { return { ok: true, memory: await workspaceStore.getMemory(String(projectId || 'default')) }; } catch (error) { return { ok: false, error: error.message || 'workspace_memory_failed' }; } });
  ipcMain.handle('workspace:save-memory', async (_event, payload = {}) => {
    try { return { ok: true, result: await workspaceStore.saveMemory(String(payload.projectId || 'default'), String(payload.memory || '')) }; }
    catch (error) { return { ok: false, error: error.message || 'workspace_memory_save_failed' }; }
  });
  ipcMain.handle('connectors:audit', async (_event, limit = 100) => {
    try { return { ok: true, entries: await connectorHost.listAudit(limit) }; }
    catch (error) { return { ok: false, error: error.message || 'connector_audit_failed' }; }
  });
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
  tray.setToolTip('Tom — دستیار هوشمند');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'باز کردن Tom', click: () => { if (!mainWindow) createWindow(); else { mainWindow.show(); mainWindow.focus(); } } },
    { label: 'شناسایی ابزارهای ویندوز', click: () => { if (!mainWindow) createWindow(); mainWindow?.show(); mainWindow?.webContents.send('companion:scan-requested'); } },
    { type: 'separator' },
    { label: 'خروج کامل از Tom', click: () => { isQuitting = true; app.quit(); } }
  ]));
  tray.on('double-click', () => { if (!mainWindow) createWindow(); else { mainWindow.show(); mainWindow.focus(); } });
  app.on('activate', () => { if (!mainWindow) createWindow(); else mainWindow.show(); });
});

app.on('before-quit', () => { isQuitting = true; mobileCompanion?.stop().catch(() => {}); });
app.on('window-all-closed', () => { /* Keep Tom available in the tray until the user selects Exit. */ });
