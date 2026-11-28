const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('councilCompanion', {
  isDesktop: true,
  platform: process.platform,
  detectLocalTools: () => ipcRenderer.invoke('companion:detect'),
  runOpenCodePrompt: (prompt, options = {}) => ipcRenderer.invoke('opencode:run-prompt', { prompt, ...options }),
  testProvider: (config) => ipcRenderer.invoke('provider:test', config),
  getGeminiStatus: () => ipcRenderer.invoke('gemini:status'),
  saveGeminiKey: (key) => ipcRenderer.invoke('gemini:save-key', key),
  clearGeminiKey: () => ipcRenderer.invoke('gemini:clear-key'),
  sendGeminiMessage: (payload) => ipcRenderer.invoke('gemini:chat', payload),
  runCouncilTask: (payload) => ipcRenderer.invoke('council:run', payload),
  listConnectors: () => ipcRenderer.invoke('connectors:list'),
  connectService: (payload) => ipcRenderer.invoke('connectors:connect', payload),
  disconnectService: (id) => ipcRenderer.invoke('connectors:disconnect', id),
  getConnectorStatus: (id) => ipcRenderer.invoke('connectors:status', id),
  runConnectorOperation: (payload) => ipcRenderer.invoke('connectors:execute', payload),
  getPendingApprovals: () => ipcRenderer.invoke('connectors:pending'),
  approveConnectorAction: (id) => ipcRenderer.invoke('connectors:approve', id),
  denyConnectorAction: (id) => ipcRenderer.invoke('connectors:deny', id),
  onScanRequested: (callback) => ipcRenderer.on('companion:scan-requested', callback)
});
