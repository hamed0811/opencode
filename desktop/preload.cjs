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
  onScanRequested: (callback) => ipcRenderer.on('companion:scan-requested', callback)
});
