'use strict';

const API_ORIGIN = 'https://api.cloudflare.com/client/v4/';
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const DNS_TYPES = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'SRV', 'CAA']);

function requiredId(value, code) {
  const id = String(value || '').trim();
  if (!ID_PATTERN.test(id)) throw new Error(code);
  return id;
}

function pageValues(input = {}) {
  return {
    page: Math.min(Math.max(Number(input.page) || 1, 1), 100),
    per_page: Math.min(Math.max(Number(input.perPage) || 50, 1), 100)
  };
}

function createCloudflareConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  const timeoutMs = options.timeoutMs || 20000;

  function headersFor(credentials) {
    if (credentials.authType === 'global-api-key') {
      return {
        'X-Auth-Email': credentials.email,
        'X-Auth-Key': credentials.globalApiKey,
        accept: 'application/json',
        'content-type': 'application/json'
      };
    }
    return {
      authorization: 'Bearer ' + credentials.apiToken,
      accept: 'application/json',
      'content-type': 'application/json'
    };
  }

  async function request(path, method, credentials, body) {
    let url;
    try { url = new URL(path.startsWith('/') ? path.slice(1) : path, API_ORIGIN); } catch { throw new Error('cloudflare_invalid_api_path'); }
    if (url.origin !== new URL(API_ORIGIN).origin || !url.pathname.startsWith('/client/v4/') || url.pathname.includes('..')) {
      throw new Error('cloudflare_api_path_not_allowed');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: headersFor(credentials),
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error',
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('cloudflare_request_timeout');
      throw new Error('cloudflare_request_failed');
    } finally { clearTimeout(timer); }

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      if (response.status === 401) throw new Error('cloudflare_credentials_invalid');
      if (response.status === 403) throw new Error('cloudflare_permission_denied_check_token_scopes');
      if (response.status === 429) throw new Error('cloudflare_rate_limited');
      if (data.errors?.some(item => Number(item.code) === 10000)) throw new Error('cloudflare_credentials_invalid');
      throw new Error('cloudflare_api_error_' + response.status);
    }
    return data.result ?? data;
  }

  function validateCredentials(credentials = {}) {
    const authType = String(credentials.authType || 'api-token');
    if (authType === 'global-api-key') {
      const email = String(credentials.email || '').trim();
      const globalApiKey = String(credentials.globalApiKey || credentials.apiKey || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('cloudflare_email_invalid');
      if (!globalApiKey || globalApiKey.length > 4096) throw new Error('cloudflare_global_api_key_invalid');
      return { authType, email, globalApiKey };
    }
    if (authType !== 'api-token') throw new Error('cloudflare_auth_type_invalid');
    const apiToken = String(credentials.apiToken || credentials.token || '').trim();
    if (!apiToken || apiToken.length > 4096) throw new Error('cloudflare_api_token_invalid');
    return { authType, apiToken };
  }

  function validateInput(operationId, input = {}) {
    const page = pageValues(input);
    if (operationId === 'list_zones' || operationId === 'list_accounts') return page;
    if (operationId === 'list_dns_records') {
      const zoneId = requiredId(input.zoneId, 'cloudflare_zone_id_invalid');
      const name = String(input.name || '').trim();
      const type = String(input.type || '').trim().toUpperCase();
      const params = new URLSearchParams({ page: String(page.page), per_page: String(page.per_page) });
      if (name) params.set('name', name.slice(0, 253));
      if (type) {
        if (!DNS_TYPES.has(type)) throw new Error('cloudflare_dns_type_invalid');
        params.set('type', type);
      }
      return { zoneId, query: params.toString() };
    }
    if (operationId === 'list_workers_scripts' || operationId === 'list_pages_projects') {
      return { accountId: requiredId(input.accountId, 'cloudflare_account_id_invalid'), ...page };
    }
    if (operationId === 'create_dns_record') {
      const zoneId = requiredId(input.zoneId, 'cloudflare_zone_id_invalid');
      const type = String(input.type || '').toUpperCase();
      const name = String(input.name || '').trim();
      const content = String(input.content || '').trim();
      if (!DNS_TYPES.has(type)) throw new Error('cloudflare_dns_type_invalid');
      if (!name || name.length > 253 || !content || content.length > 2048) throw new Error('cloudflare_dns_record_fields_invalid');
      const ttl = Math.min(Math.max(Number(input.ttl) || 1, 1), 86400);
      return { zoneId, record: { type, name, content, ttl, proxied: Boolean(input.proxied) } };
    }
    if (operationId === 'update_dns_record') {
      const zoneId = requiredId(input.zoneId, 'cloudflare_zone_id_invalid');
      const recordId = requiredId(input.recordId, 'cloudflare_dns_record_id_invalid');
      const record = {};
      if (input.type !== undefined) {
        const type = String(input.type).toUpperCase();
        if (!DNS_TYPES.has(type)) throw new Error('cloudflare_dns_type_invalid');
        record.type = type;
      }
      if (input.name !== undefined) {
        const name = String(input.name).trim();
        if (!name || name.length > 253) throw new Error('cloudflare_dns_name_invalid');
        record.name = name;
      }
      if (input.content !== undefined) {
        const content = String(input.content).trim();
        if (!content || content.length > 2048) throw new Error('cloudflare_dns_content_invalid');
        record.content = content;
      }
      if (input.ttl !== undefined) record.ttl = Math.min(Math.max(Number(input.ttl) || 1, 1), 86400);
      if (input.proxied !== undefined) record.proxied = Boolean(input.proxied);
      if (!Object.keys(record).length) throw new Error('cloudflare_dns_update_empty');
      return { zoneId, recordId, record };
    }
    if (operationId === 'delete_dns_record') {
      return {
        zoneId: requiredId(input.zoneId, 'cloudflare_zone_id_invalid'),
        recordId: requiredId(input.recordId, 'cloudflare_dns_record_id_invalid')
      };
    }
    throw new Error('cloudflare_operation_not_supported');
  }

  async function healthCheck(credentials) {
    try {
      if (credentials.authType === 'global-api-key') {
        const user = await request('/user', 'GET', credentials);
        return { healthy: true, authType: credentials.authType, account: { email: user.email || credentials.email, name: user.username || user.first_name || '' } };
      }
      const token = await request('/user/tokens/verify', 'GET', credentials);
      if (token.status !== 'active') return { healthy: false, error: 'cloudflare_api_token_not_active', authType: credentials.authType };
      return { healthy: true, authType: credentials.authType, account: { name: 'Cloudflare API Token', tokenStatus: token.status } };
    } catch (error) {
      return { healthy: false, error: error.message || 'cloudflare_health_check_failed', authType: credentials.authType };
    }
  }

  return {
    validateCredentials,
    validateInput,
    healthCheck,
    describeApproval(operationId, input = {}) {
      if (operationId === 'create_dns_record') return { caption: ('DNS ' + (input.record?.type || '') + ' ' + (input.record?.name || '')).trim() };
      if (operationId === 'update_dns_record') return { caption: 'ویرایش DNS ' + (input.recordId || '') };
      if (operationId === 'delete_dns_record') return { caption: 'حذف DNS ' + (input.recordId || '') };
      return {};
    },
    operations: {
      list_zones(input, credentials) {
        const query = new URLSearchParams({ page: String(input.page), per_page: String(input.per_page) });
        return request('/zones?' + query.toString(), 'GET', credentials);
      },
      list_accounts(input, credentials) {
        const query = new URLSearchParams({ page: String(input.page), per_page: String(input.per_page) });
        return request('/accounts?' + query.toString(), 'GET', credentials);
      },
      list_dns_records(input, credentials) {
        return request('/zones/' + input.zoneId + '/dns_records?' + input.query, 'GET', credentials);
      },
      list_workers_scripts(input, credentials) {
        const query = new URLSearchParams({ page: String(input.page), per_page: String(input.per_page) });
        return request('/accounts/' + input.accountId + '/workers/scripts?' + query.toString(), 'GET', credentials);
      },
      list_pages_projects(input, credentials) {
        const query = new URLSearchParams({ page: String(input.page), per_page: String(input.per_page) });
        return request('/accounts/' + input.accountId + '/pages/projects?' + query.toString(), 'GET', credentials);
      },
      create_dns_record(input, credentials) {
        return request('/zones/' + input.zoneId + '/dns_records', 'POST', credentials, input.record);
      },
      update_dns_record(input, credentials) {
        return request('/zones/' + input.zoneId + '/dns_records/' + input.recordId, 'PATCH', credentials, input.record);
      },
      delete_dns_record(input, credentials) {
        return request('/zones/' + input.zoneId + '/dns_records/' + input.recordId, 'DELETE', credentials);
      }
    }
  };
}

const manifest = Object.freeze({
  id: 'cloudflare',
  name: 'Cloudflare',
  version: '1.0.0',
  description: 'Manage Cloudflare zones, DNS records, Workers scripts and Pages projects using a scoped API credential',
  capabilities: ['zones:read', 'dns:read', 'dns:write', 'workers:read', 'pages:read', 'accounts:read'],
  operations: [
    { id: 'list_accounts', name: 'فهرست حساب‌ها', risk: 'read' },
    { id: 'list_zones', name: 'فهرست دامنه‌ها و Zoneها', risk: 'read' },
    { id: 'list_dns_records', name: 'مشاهده رکوردهای DNS', risk: 'read' },
    { id: 'list_workers_scripts', name: 'فهرست Workers', risk: 'read' },
    { id: 'list_pages_projects', name: 'فهرست پروژه‌های Pages', risk: 'read' },
    { id: 'create_dns_record', name: 'ایجاد رکورد DNS', risk: 'write' },
    { id: 'update_dns_record', name: 'ویرایش رکورد DNS', risk: 'write' },
    { id: 'delete_dns_record', name: 'حذف رکورد DNS', risk: 'delete' }
  ]
});

module.exports = { manifest, createCloudflareConnector, API_ORIGIN };
