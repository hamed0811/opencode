const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appSource = fs.readFileSync(path.join(__dirname, '..', '..', 'app.js'), 'utf8');
const mainSource = fs.readFileSync(path.join(__dirname, '..', '..', 'desktop', 'main.cjs'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');

test('Tom has six focused top-level workspace areas', () => {
  for (const key of ['chat', 'agents', 'projects', 'activity', 'settings', 'tools']) {
    assert.ok(appSource.includes("'" + key + "'"), 'missing tab: ' + key);
  }
  assert.match(appSource, /move\('#directChatWorkspace', 'chat'\)/);
  assert.match(appSource, /nav\.className = 'app-navigation'/);
  assert.match(appSource, /workspaceRoot\.prepend\(nav\)/);
  assert.doesNotMatch(appSource, /move\('\.sidebar', 'agents'\)/);
  assert.match(appSource, /move\('#omnirouteWorkspace', 'projects'\)/);
  assert.ok(appSource.indexOf("move('.project-header', 'projects')") < appSource.indexOf("move('#omnirouteWorkspace', 'projects')"), 'project title must render before project controls');
  assert.match(appSource, /move\('\.omni-agent-area', 'activity'\)/);
  assert.match(appSource, /move\('#connectorApprovals', 'activity'\)/);
});

test('ordinary direct chat uses the dedicated assistant route', () => {
  const start = appSource.indexOf('async function sendDirectChatMessage(event)');
  const end = appSource.indexOf('\nfunction createCustomAgent()', start);
  assert.ok(start >= 0 && end > start, 'direct chat handler must exist');
  const handler = appSource.slice(start, end);
  assert.match(handler, /sendAssistantMessage/);
  assert.doesNotMatch(handler, /runCouncilTask|resumeCouncilTask/);
});

test('custom agents are created from the in-app form', () => {
  assert.match(appSource, /customAgentForm/);
  assert.match(appSource, /agentCreatePanel/);
  const start = appSource.indexOf('function createCustomAgent()');
  const end = appSource.indexOf('function setupWorkspaceTabs()', start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(appSource.slice(start, end), /window\.prompt/);
});

test('mission and activity features are wired',()=>{
 assert.match(appSource,/getSelectedMissionAgents/);
 assert.match(appSource,/agents: getSelectedMissionAgents\(\)/);
 assert.match(appSource,/pauseCouncilTask/);
 assert.match(appSource,/cancelCouncilTask/);
 assert.match(appSource,/saveWorkspaceMemory/);
 assert.match(appSource,/refreshActivityRunHistory/);
});
test('project creation uses an in-app form rather than browser prompt',()=>{
 const start=appSource.indexOf("document.getElementById('workspaceCreateProject').addEventListener");
 const end=appSource.indexOf('async function refreshWorkspaceRuns',start);
 assert.ok(start>=0&&end>start);
 assert.doesNotMatch(appSource.slice(start,end),/window\.prompt/);
});

test('workspace navigation stays visible beside the agent context sidebar', () => {
  assert.match(appSource, /const tabIcons = \{ chat:/);
  assert.match(appSource, /workspaceRoot\.dataset\.activeTab = key/);
  assert.match(appSource, /nav\.className = 'app-navigation'/);
});

test('settings use category tabs for account, appearance, behavior and connections', () => {
  for (const key of ['account', 'appearance', 'behavior', 'customize', 'notifications', 'models', 'connections', 'data', 'tools']) {
    assert.ok(appSource.includes("['" + key + "'"), 'missing settings section: ' + key);
  }
  assert.match(appSource, /settingsSubnav/);
  assert.match(appSource, /settings-section-/);
});

test('connector catalogue is searchable and uses the MCP connection flow', () => {
  assert.match(appSource, /listMcpCatalog/);
  assert.match(appSource, /mcpCatalogSearch/);
  assert.match(appSource, /addMcpConnector/);
  assert.match(appSource, /disconnectService\(connectorId\)/);
  assert.match(appSource, /mcpCatalogCategory/);
});

test('personal instructions and local chat preferences are wired', () => {
  assert.match(appSource, /tom-personal-instructions/);
  assert.match(appSource, /personalInstructions: localStorage/);
  assert.match(appSource, /settingRequireCtrlEnter/);
  assert.match(appSource, /settingSaveHistory/);
});

test('recent chat list restores the selected independent chat session', () => {
  assert.match(appSource, /recentChatsPanel/);
  assert.match(appSource, /function renderRecentChats\(\)/);
  assert.match(appSource, /activateChatSession\(row\.session\.id\)/);
  assert.match(appSource, /function createChatSession\(/);
});

test('built-in council agents and custom agents are selectable in direct chat', () => {
  assert.match(appSource, /const builtInChatAgents = councilAgents\.map/);
  assert.match(appSource, /\.\.\.builtInChatAgents/);
  assert.match(appSource, /\.\.\.readCustomAgents\(\)/);
});


test('Tom routes OpenCode through the authenticated local CLI, not the public free inference endpoint', () => {
  assert.match(mainSource, /createOpenCodeLocalClient/);
  assert.match(mainSource, /runDetectedAgent/);
  assert.doesNotMatch(mainSource, /createOpenCodeFreeClient|OPENCODE_FREE_MODEL/);
  assert.match(indexSource, /value="opencode-local"/);
  assert.doesNotMatch(indexSource, /deepseek-v4\.1-flash-free/);
});

test('Jarvis-style discovery identifies local model endpoints and installed agent CLIs', () => {
  assert.match(mainSource, /scanLocalModelProviders/);
  assert.match(mainSource, /local-ai:discover/);
  assert.match(mainSource, /claude-agent-acp/);
  assert.match(mainSource, /codex/);
  assert.match(mainSource, /gemini/);
  assert.match(appSource, /setupLocalAiDiscovery/);
  assert.match(appSource, /testOpenCodeConnection/);
});

test('the direct chat composer has a focused Jarvis-inspired interface', () => {
  assert.match(appSource, /local-ai-discovery-grid/);
  const styles = fs.readFileSync(path.join(__dirname, '..', '..', 'styles.css'), 'utf8');
  assert.match(styles, /TOM\s+\/\s+NEURAL INTERFACE/);
  assert.match(styles, /direct-chat-composer:focus-within/);
});


test('Tom supports independent per-agent chat sessions with bounded local history', () => {
  assert.match(appSource, /tom-direct-chat-sessions/);
  assert.match(appSource, /function createChatSession\(/);
  assert.match(appSource, /function activateChatSession\(/);
  assert.match(appSource, /function sessionsForAgent\(/);
  assert.match(appSource, /id: createChatId\(\)/);
  assert.match(appSource, /slice\(0, 20\)/);
  assert.match(appSource, /slice\(0, 4500\)/);
  assert.match(appSource, /newChatSession/);
});

test('chat modes and the global command palette are connected to the UI', () => {
  for (const mode of ['agent', 'ask', 'plan', 'debug']) assert.ok(indexSource.includes('value="' + mode + '"'));
  assert.match(mainSource, /canUseTomToolsForTurn/);
  assert.match(mainSource, /getChatModeInstruction/);
  assert.match(appSource, /function setupCommandPalette\(\)/);
  assert.match(appSource, /Ctrl K/);
  assert.match(indexSource, /commandPaletteButton/);
  assert.match(appSource, /data-chat-template/);
});

test('mission starter templates fill the prompt without launching work', () => {
  assert.match(appSource, /missionTemplateBar/);
  assert.match(appSource, /data-mission-template="research"/);
  assert.match(appSource, /data-mission-template="build"/);
  assert.match(appSource, /taskTemplates\[button\.dataset\.missionTemplate\]/);
});


test('Tom lists and automatically injects workflow skills into chats and missions', () => {
  assert.match(mainSource, /buildSkillContext/);
  assert.match(mainSource, /skillInstructions: skillContext\.instructions/);
  assert.match(mainSource, /selectedSkills: skillContext\.skills/);
  assert.match(appSource, /function setupAutoSkillPanel\(\)/);
  assert.match(appSource, /listAutoSkills/);
  assert.match(appSource, /chat-skill-trace/);
  assert.match(appSource, /mission-skill-trace/);
});


test('command palette can open recent sessions and begin a new mission', () => {
  assert.match(appSource, /const recentCommands = directChatSessions/);
  assert.match(appSource, /activateChatSession\(session\.id\)/);
  assert.match(appSource, /id: 'new-mission'/);
  assert.match(appSource, /document\.querySelector\('\[data-tab="chat"\]'\)\?\.click\(\); createChatSession/);
});
