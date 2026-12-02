'use strict';

const services = [
  { id: 'gmail', name: 'Gmail', category: 'email', description: 'جست‌وجو و مدیریت پیام‌ها از طریق MCP' },
  { id: 'google-calendar', name: 'Google Calendar', category: 'calendar', description: 'رویدادها و برنامه روزانه از طریق MCP' },
  { id: 'google-drive', name: 'Google Drive', category: 'files', description: 'فایل‌ها و اسناد Google از طریق MCP' },
  { id: 'outlook-mail', name: 'Outlook Mail', category: 'email', description: 'ایمیل‌های Microsoft 365 از طریق MCP' },
  { id: 'outlook-calendar', name: 'Outlook Calendar', category: 'calendar', description: 'تقویم Microsoft 365 از طریق MCP' },
  { id: 'onedrive', name: 'OneDrive', category: 'files', description: 'فایل‌های Microsoft از طریق MCP' },
  { id: 'microsoft-teams', name: 'Microsoft Teams', category: 'communication', description: 'پیام‌ها و کانال‌های تیم از طریق MCP' },
  { id: 'sharepoint', name: 'SharePoint', category: 'files', description: 'سایت‌ها و کتابخانه‌های سازمانی از طریق MCP' },
  { id: 'slack', name: 'Slack', category: 'communication', description: 'پیام‌ها و کانال‌های Slack از طریق MCP' },
  { id: 'linear', name: 'Linear', category: 'projects', description: 'مسئله‌ها، پروژه‌ها و نقشه راه از طریق MCP' },
  { id: 'jira', name: 'Jira', category: 'projects', description: 'تیکت‌ها و پروژه‌های Jira از طریق MCP' },
  { id: 'salesforce', name: 'Salesforce', category: 'crm', description: 'داده‌های CRM از طریق MCP' },
  { id: 'box', name: 'Box', category: 'files', description: 'فایل‌ها و پوشه‌های Box از طریق MCP' },
  { id: 'canva', name: 'Canva', category: 'creative', description: 'طرح‌ها و فایل‌های Canva از طریق MCP' },
  { id: 'gamma', name: 'Gamma', category: 'creative', description: 'ارائه‌ها و اسناد Gamma از طریق MCP' },
  { id: 'vercel', name: 'Vercel', category: 'development', description: 'پروژه‌ها، استقرارها و گزارش‌ها از طریق MCP' },
  { id: 'discord', name: 'Discord', category: 'communication', description: 'پیام‌ها و سرورهای Discord از طریق MCP' },
  { id: 'trello', name: 'Trello', category: 'projects', description: 'بردها و کارت‌های Trello از طریق MCP' },
  { id: 'granola', name: 'Granola', category: 'productivity', description: 'یادداشت‌های جلسه از طریق MCP' }
].map(item => Object.freeze(item));

const byId = new Map(services.map(item => [item.id, item]));

function getMcpService(id) {
  return byId.get(String(id || '').trim()) || null;
}

function getMcpConnectorId(serviceId) {
  const service = getMcpService(serviceId);
  if (!service) throw new Error('mcp_catalog_service_not_found');
  return 'mcp-' + service.id;
}

function createMcpConnectorManifest(serviceId) {
  const service = getMcpService(serviceId);
  if (!service) throw new Error('mcp_catalog_service_not_found');
  return Object.freeze({
    id: getMcpConnectorId(service.id),
    name: service.name,
    version: '1.0.0',
    description: service.description,
    capabilities: ['mcp:tools:list', 'mcp:tools:call'],
    operations: [
      { id: 'list_tools', name: 'فهرست ابزارها', risk: 'read' },
      { id: 'call_tool', name: 'اجرای ابزار MCP', risk: 'write' }
    ]
  });
}

module.exports = { services, getMcpService, getMcpConnectorId, createMcpConnectorManifest };
