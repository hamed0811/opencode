const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appSource = fs.readFileSync(path.join(__dirname, '..', '..', 'app.js'), 'utf8');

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

test('Grok-style recent chat list follows the selected agent conversation', () => {
  assert.match(appSource, /recentChatsPanel/);
  assert.match(appSource, /function renderRecentChats\(\)/);
  assert.match(appSource, /selectedChatAgentId = row\.agent\.id/);
});
