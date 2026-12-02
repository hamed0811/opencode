const councilAgents = [
  { id: 'architect', name: 'معمار', role: 'برنامه و معماری', initial: 'م', cls: 'architect-avatar', status: 'آماده', statusCls: '' },
  { id: 'builder', name: 'مجری', role: 'پیاده‌سازی و تحویل', initial: 'م', cls: 'backend-avatar', status: 'آماده', statusCls: '' },
  { id: 'critic', name: 'منتقد', role: 'امنیت و کیفیت', initial: 'ن', cls: 'critic-avatar', status: 'آماده', statusCls: '' },
  { id: 'orchestrator', name: 'هماهنگ‌کننده', role: 'ترکیب و تصمیم نهایی', initial: 'ه', cls: 'judge-avatar', status: 'آماده', statusCls: '' }
];
function readCustomAgents() {
  try {
    const saved = JSON.parse(localStorage.getItem('tom-custom-agents') || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({ id: item.id, name: String(item.name).slice(0,48), role: String(item.role || 'ایجنت سفارشی').slice(0,160), initial: String(item.name).slice(0,1), cls: 'custom-agent-avatar', status: 'آماده', statusCls: '', custom: true }));
  } catch { return []; }
}
const builtInChatAgents = councilAgents.map(agent => ({ ...agent, custom: false, builtIn: true }));
let agents = [{ id: 'tom', name: 'Tom', role: 'ایجنت اصلی و دستیار مستقیم', initial: 'T', cls: 'judge-avatar', status: 'آماده', statusCls: '', main: true }, ...builtInChatAgents, ...readCustomAgents()];
const messages = [];
const characterCatalog = [{id:'robot',name:'ربات',glyph:'🤖'},{id:'human',name:'انسان',glyph:'🧑‍🚀'},{id:'cat',name:'گربه',glyph:'🐱'},{id:'fox',name:'روباه',glyph:'🦊'},{id:'owl',name:'جغد',glyph:'🦉'},{id:'alien',name:'فضایی',glyph:'👽'},{id:'orb',name:'گوی هوشمند',glyph:'🔮'},{id:'dragon',name:'اژدها',glyph:'🐉'}];
let agentCharacters = {tom:'cat',architect:'owl',builder:'robot',critic:'fox',orchestrator:'orb'};
let selectedCharacterAgent = 'tom';
function characterGlyph(id){return characterCatalog.find(item=>item.id===id)?.glyph||'🤖';}
function renderCharacterPicker(){const grid=document.getElementById('characterPickerGrid');if(!grid)return;const agent=agents.find(item=>item.id===selectedCharacterAgent)||agents[0];document.getElementById('characterAgentName').textContent=agent?.name||'';grid.innerHTML=characterCatalog.map(item=>`<button type="button" class="character-choice" data-character="${item.id}" title="${item.name}" aria-label="${item.name}" aria-pressed="${agentCharacters[selectedCharacterAgent]===item.id}">${item.glyph}</button>`).join('');}
async function loadAgentCharacterProfile(){try{const saved=JSON.parse(localStorage.getItem('council-agent-characters')||'{}');agentCharacters={...agentCharacters,...saved};if(window.councilCompanion?.listAgentCharacters){const response=await window.councilCompanion.listAgentCharacters();if(response?.ok)agentCharacters={...agentCharacters,...response.profile};}}catch(error){console.warn('Agent character preferences could not be loaded.');}renderAgents();renderLiveAgents();renderCharacterPicker();}
async function setAgentCharacter(agentId,characterId){if(!characterCatalog.some(item=>item.id===characterId)||!agents.some(item=>item.id===agentId))return;agentCharacters={...agentCharacters,[agentId]:characterId};localStorage.setItem('council-agent-characters',JSON.stringify(agentCharacters));renderAgents();renderLiveAgents();renderCharacterPicker();if(window.councilCompanion?.setAgentCharacters){const response=await window.councilCompanion.setAgentCharacters({[agentId]:characterId});if(!response?.ok)showToast('ظاهر ذخیره نشد: '+(response.error||'خطا'));}}

const defaultGatewayProfiles = [
  { id: 'opencode-local', name: 'OpenCode محلی', type: 'local-cli', command: 'opencode', model: 'کاتالوگ OpenCode', freeModelsOnly: true, enabled: true, keyConfigured: true, note: 'درگاه پیش‌فرض؛ پاسخ از CLI محلی OpenCode دریافت می‌شود', badge: 'Default / Local' },
  { id: 'openrouter', name: 'OpenRouter', type: 'openai-compatible', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', apiKeyEnv: 'OPENROUTER_API_KEY', enabled: false, keyConfigured: false, note: 'اختیاری؛ فقط پس از ثبت secret و فعال‌سازی کاربر', badge: 'Optional Cloud' },
  { id: 'omniroute', name: 'OmniRoute', type: 'openai-compatible', baseUrl: 'http://localhost:20128/v1', model: 'auto', apiKeyEnv: 'OMNIROUTE_API_KEY', enabled: false, keyConfigured: false, note: 'اختیاری؛ فقط پس از ثبت secret و فعال‌سازی کاربر', badge: 'Optional Local' }
];
const gatewayPresets = {
  openrouter: defaultGatewayProfiles[1],
  omniroute: defaultGatewayProfiles[2],
  custom: { id: '', name: 'OpenAI-compatible سفارشی', type: 'openai-compatible', baseUrl: '', model: 'auto', apiKeyEnv: 'CUSTOM_PROVIDER_API_KEY', enabled: true, keyConfigured: false, note: 'اتصال سفارشی با قرارداد OpenAI', badge: 'Custom' }
};

const agentList = document.getElementById('agentList');
const timeline = document.getElementById('timeline');
const agentFilter = document.getElementById('agentFilter');
const messageInput = document.getElementById('messageInput');
const toast = document.getElementById('toast');
const gatewayList = document.getElementById('gatewayList');
const gatewayForm = document.getElementById('gatewayForm');
const gatewayCount = document.getElementById('gatewayCount');
let currentView = 'all';
let messageTotal = 0;
let editingGatewayId = null;
let gatewayProfiles = loadStoredGateways();

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}
function toPersianDigits(value) { return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit]); }
function loadStoredGateways() {
  try {
    const stored = JSON.parse(localStorage.getItem('council-api-gateways') || 'null');
    if (Array.isArray(stored) && stored.length) return stored;
  } catch (error) { console.warn('Saved gateway metadata could not be loaded.', error); }
  return defaultGatewayProfiles.map(profile => ({ ...profile }));
}
function persistGateways() {
  localStorage.setItem('council-api-gateways', JSON.stringify(gatewayProfiles));
}
function renderAgents() {
  const count = document.getElementById('agentCount');
  if (count) count.textContent = toPersianDigits(agents.length);
  if (!agents.length) {
    agentList.innerHTML = '<div class="omni-empty">ایجنت‌ها پس از شروع کار فعال می‌شوند.</div>';
    return;
  }
  agentList.innerHTML = agents.map(agent => `<button class="agent-item ${agent.id===selectedCharacterAgent?'active':''}" data-agent="${escapeHtml(agent.id)}"><span class="agent-avatar ${escapeHtml(agent.cls)}" title="${escapeHtml(characterCatalog.find(item=>item.id===agentCharacters[agent.id])?.name||'ربات')}">${characterGlyph(agentCharacters[agent.id])}</span><span class="agent-copy"><span class="agent-name">${escapeHtml(agent.name)}</span><span class="agent-role">${escapeHtml(agent.role)}</span><span class="status-line ${escapeHtml(agent.statusCls)}"><i></i>${escapeHtml(agent.status)}</span></span></button>`).join('');
}
function renderMessages() {
  const selected = agentFilter.value;
  const filtered = messages.filter(message => (selected === 'all' || message.agent === selected) && (currentView === 'all' || message.tags.some(tag => tag.type === 'critical')));
  timeline.innerHTML = filtered.length ? filtered.map(message => `<article class="timeline-item" data-id="${message.id}"><div class="timeline-avatar-wrap"><span class="timeline-avatar agent-avatar ${message.cls}">${message.initial}</span></div><div class="message-content"><div class="message-meta"><strong>${message.name}</strong><span class="role-tag">${message.role}</span><span class="message-time">${message.time}</span></div><p class="message-body">${message.body}</p><div class="message-tags">${message.tags.map(tag => `<span class="msg-tag ${tag.type}">${tag.text}</span>`).join('')}</div></div></article>`).join('') : '<div class="empty-state">برای این فیلتر هنوز پیامی ثبت نشده است.</div>';
}
function showToast(text) { toast.textContent = text; toast.classList.add('show'); window.clearTimeout(showToast.timer); showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 3000); }
async function askOpenCode(prompt) {
  if (!window.councilCompanion?.isDesktop || typeof window.councilCompanion.runOpenCodePrompt !== 'function') {
    showToast('برای پاسخ واقعی OpenCode، نسخه دسکتاپ و OpenCode Companion را اجرا کنید.');
    return;
  }
  showToast('پرشین در حال دریافت پاسخ از OpenCode محلی است…');
  const response = await window.councilCompanion.runOpenCodePrompt(prompt);
  if (!response?.ok) {
    const errorText = response?.error || 'opencode_unavailable';
    messages.unshift({ id: Date.now() + 1, agent: 'pm', name: 'پرشین', role: 'OpenCode محلی', initial: 'پ', cls: 'judge-avatar', time: 'همین الان', body: `وضعیت اتصال OpenCode: <span class="highlight">${escapeHtml(errorText)}</span>. OpenCode را نصب و در PATH قرار دهید، سپس دوباره تلاش کنید.`, tags: [{ text: 'اتصال ناموفق', type: 'critical' }] });
    renderMessages();
    showToast(`پاسخ OpenCode دریافت نشد: ${errorText}`);
    return;
  }
  const answer = escapeHtml(response.result?.text || 'پاسخ خالی بود.').replace(/\r?\n/g, '<br>');
  messages.unshift({ id: Date.now() + 1, agent: 'pm', name: 'پرشین', role: `OpenCode محلی · ${escapeHtml(response.result?.model || 'catalog')}`, initial: 'پ', cls: 'judge-avatar', time: 'همین الان', body: answer, tags: [{ text: 'پاسخ واقعی OpenCode', type: '' }] });
  messageTotal += 1;
  document.getElementById('messageCount').textContent = toPersianDigits(messageTotal);
  renderMessages();
  showToast('پاسخ OpenCode در اتاق ثبت شد.');
}
function addMessage() {
  const value = messageInput.value.trim();
  if (!value) { showToast('اول یک پیام یا دستور برای اتاق بنویسید.'); messageInput.focus(); return; }
  messages.unshift({ id: Date.now(), agent: 'pm', name: 'شما · مالک پروژه', role: 'دستور به پرشین', initial: 'ح', cls: 'judge-avatar', time: 'همین الان', body: escapeHtml(value), tags: [{ text: 'دستور جدید', type: 'reply' }] });
  agentFilter.value = 'all'; currentView = 'all'; document.querySelectorAll('.view-toggle').forEach(button => button.classList.toggle('active', button.dataset.view === 'all')); renderMessages(); messageInput.value = ''; messageInput.style.height = 'auto'; messageTotal += 1; document.getElementById('messageCount').textContent = toPersianDigits(messageTotal); showToast('دستور شما به اتاق مشورت ارسال شد.');
  askOpenCode(value).catch(error => showToast(`خطای اجرای OpenCode: ${error.message || 'unknown_error'}`));
}
function gatewayStatus(profile) {
  if (profile.type === 'local-cli') return { label: profile.enabled ? 'پیش‌فرض' : 'غیرفعال', cls: profile.enabled ? 'gateway-ready' : 'gateway-neutral' };
  if (!profile.baseUrl || !profile.model || !profile.apiKeyEnv) return { label: 'ناقص', cls: 'gateway-warning' };
  if (!profile.keyConfigured) return { label: 'منتظر secret', cls: 'gateway-neutral' };
  return { label: 'آماده', cls: 'gateway-ready' };
}
function renderGatewayPresetOptions() {
  const select = document.getElementById('gatewayPreset');
  if (!select) return;
  const current = select.value;
  select.innerHTML = gatewayProfiles.map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}</option>`).join('') + '<option value="custom">OpenAI-compatible سفارشی</option>';
  select.value = gatewayProfiles.some(profile => profile.id === current) || current === 'custom' ? current : 'custom';
}
function renderGateways() {
  gatewayCount.textContent = toPersianDigits(gatewayProfiles.length);
  renderGatewayPresetOptions();
  gatewayList.innerHTML = gatewayProfiles.map(profile => {
    const status = gatewayStatus(profile);
    return `<article class="gateway-item ${profile.enabled ? '' : 'is-disabled'}" data-gateway-id="${escapeHtml(profile.id)}"><div class="gateway-item-head"><div class="gateway-logo ${profile.id === 'openrouter' ? 'openrouter-logo' : profile.id === 'omniroute' ? 'omniroute-logo' : 'custom-logo'}">${profile.id === 'openrouter' ? 'O' : profile.id === 'omniroute' ? 'Ω' : '↗'}</div><div class="gateway-title"><strong>${escapeHtml(profile.name)}</strong><span>${escapeHtml(profile.badge || 'OpenAI-compatible')}</span></div><span class="gateway-status ${status.cls}"><i></i>${status.label}</span></div><div class="gateway-details"><code>${escapeHtml(profile.baseUrl || 'Base URL وارد نشده')}</code><span class="gateway-model">model: ${escapeHtml(profile.model || '—')}</span></div><div class="gateway-item-footer"><span class="gateway-secret"><i></i>${escapeHtml(profile.apiKeyEnv || 'SECRET_ENV تنظیم نشده')}</span><button class="gateway-edit" data-edit-gateway="${escapeHtml(profile.id)}">ویرایش</button></div></article>`;
  }).join('');
  gatewayList.querySelectorAll('[data-edit-gateway]').forEach(button => button.addEventListener('click', () => openGatewayForm(button.dataset.editGateway)));
}
function applyPreset(presetId) {
  const preset = gatewayProfiles.find(profile => profile.id === presetId) || gatewayPresets[presetId] || gatewayPresets.custom;
  document.getElementById('gatewayName').value = preset.name;
  document.getElementById('gatewayBaseUrl').value = preset.baseUrl;
  document.getElementById('gatewayModel').value = preset.model;
  document.getElementById('gatewayKeyEnv').value = preset.apiKeyEnv;
}
function openGatewayForm(id = null) {
  editingGatewayId = id;
  const profile = id ? gatewayProfiles.find(item => item.id === id) : gatewayPresets.custom;
  if (!profile) return;
  if (profile.type === 'local-cli') { showToast('OpenCode محلی از طریق Companion اجرا می‌شود و تنظیمات API ندارد.'); return; }
  document.getElementById('gatewayFormTitle').textContent = id ? `ویرایش ${profile.name}` : 'افزودن درگاه';
  document.getElementById('gatewayPreset').value = id && gatewayProfiles.some(profile => profile.id === id) ? id : 'custom';
  document.getElementById('gatewayName').value = profile.name;
  document.getElementById('gatewayBaseUrl').value = profile.baseUrl;
  document.getElementById('gatewayModel').value = profile.model;
  document.getElementById('gatewayKeyEnv').value = profile.apiKeyEnv;
 
  gatewayForm.hidden = false;
  gatewayForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById('gatewayName').focus();
}
function closeGatewayForm() { editingGatewayId = null; gatewayForm.hidden = true; }
function validateGatewayForm(showMessage = true) {
  const baseUrl = document.getElementById('gatewayBaseUrl').value.trim();
  const model = document.getElementById('gatewayModel').value.trim();
  const apiKeyEnv = document.getElementById('gatewayKeyEnv').value.trim();
  const envPattern = /^[A-Z][A-Z0-9_]{1,127}$/;
  const urlOk = /^https?:\/\/[^\s]+$/i.test(baseUrl);
  const envOk = envPattern.test(apiKeyEnv);
  if (!urlOk || !model || !envOk) {
    if (showMessage) showToast('Base URL، مدل و نام secret را کامل و معتبر وارد کنید.');
    return false;
  }
  if (showMessage) showToast(`تنظیمات معتبر است؛ مقدار ${apiKeyEnv} باید در runtime موجود باشد.`);
  return true;
}
function saveGateway() {
  if (!validateGatewayForm(false)) { showToast('Base URL، مدل و نام secret را کامل و معتبر وارد کنید.'); return; }
  const previous = editingGatewayId ? gatewayProfiles.find(item => item.id === editingGatewayId) : null;
  const name = document.getElementById('gatewayName').value.trim() || 'درگاه سفارشی';
  const profile = { id: editingGatewayId || `custom-${Date.now()}`, name, type: 'openai-compatible', baseUrl: document.getElementById('gatewayBaseUrl').value.trim(), model: document.getElementById('gatewayModel').value.trim(), apiKeyEnv: document.getElementById('gatewayKeyEnv').value.trim(), enabled: previous?.enabled ?? true, keyConfigured: Boolean(previous && previous.baseUrl === document.getElementById('gatewayBaseUrl').value.trim() && previous.model === document.getElementById('gatewayModel').value.trim() && previous.apiKeyEnv === document.getElementById('gatewayKeyEnv').value.trim() && previous.keyConfigured), note: 'profile ساخته‌شده در Council Room', badge: previous?.badge || 'Custom' };
  if (editingGatewayId) gatewayProfiles = gatewayProfiles.map(item => item.id === editingGatewayId ? profile : item); else gatewayProfiles.push(profile);
  persistGateways(); renderGateways(); closeGatewayForm(); showToast(`profile «${name}» ذخیره شد؛ secret در رابط ذخیره نشد.`);
}
function exportGateways() {
  const safeConfig = { version: 1, default: gatewayProfiles[0]?.id || null, profiles: gatewayProfiles.map(({ keyConfigured, ...profile }) => ({ ...profile, secret: `<env:${profile.apiKeyEnv}>` })) };
  const blob = new Blob([JSON.stringify(safeConfig, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'council-api-gateways.json'; link.click(); URL.revokeObjectURL(url); showToast('JSON امن دانلود شد؛ مقدار کلید داخل فایل نیست.');
}
async function loadProjectGateways() {
  try {
    const response = await fetch('/config/council.config.json', { cache: 'no-store' });
    if (!response.ok) return;
    const config = await response.json();
    if (Array.isArray(config.apiGateways?.profiles) && config.apiGateways.profiles.length) {
      const stored = JSON.parse(localStorage.getItem('council-api-gateways') || '[]');
      const storedById = new Map(stored.map(profile => [profile.id, profile]));
      const configuredIds = new Set(config.apiGateways.profiles.map(profile => profile.id));
      gatewayProfiles = config.apiGateways.profiles.map(profile => ({ ...profile, ...(storedById.get(profile.id) || {}), keyConfigured: Boolean(storedById.get(profile.id)?.keyConfigured), badge: profile.badge || (profile.id === 'openrouter' ? 'Cloud Router' : profile.id === 'omniroute' ? 'Local Router' : profile.type === 'native-rest' ? 'Native REST' : 'OpenAI-compatible') })).concat(stored.filter(profile => !configuredIds.has(profile.id)));
      renderGateways();
    }
  } catch (error) { console.warn('Project gateway config could not be loaded.', error); }
}

agentFilter.addEventListener('change', renderMessages);
document.querySelectorAll('.view-toggle').forEach(button => button.addEventListener('click', () => { currentView = button.dataset.view; document.querySelectorAll('.view-toggle').forEach(item => item.classList.toggle('active', item === button)); renderMessages(); }));
document.getElementById('sendBtn').addEventListener('click', addMessage);
messageInput.addEventListener('keydown', event => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') { event.preventDefault(); addMessage(); } });
messageInput.addEventListener('input', () => { messageInput.style.height = 'auto'; messageInput.style.height = `${Math.min(messageInput.scrollHeight, 100)}px`; });
document.getElementById('approveBtn').addEventListener('click', () => { showToast('حکم تأیید شد؛ branch و Pull Request نمونه ساخته می‌شود.'); document.getElementById('approveBtn').innerHTML = 'حکم تأیید شد <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>'; document.getElementById('approveBtn').style.background = '#3a8b7e'; });
document.getElementById('approvalBtn').addEventListener('click', () => { showToast('تأیید شما ثبت شد و به قاضی اطلاع داده شد.'); document.getElementById('approvalBtn').textContent = 'تأیید شد'; document.getElementById('approvalBtn').disabled = true; });
document.querySelector('.decline-small').addEventListener('click', () => showToast('این درخواست برای بررسی بعدی علامت‌گذاری شد.'));
document.getElementById('detailsBtn').addEventListener('click', () => showToast('حکم کامل در فایل docs/opencode-council-scenario.md ثبت شده است.'));
document.getElementById('addGatewayBtn').addEventListener('click', () => openGatewayForm());
document.getElementById('cancelGatewayBtn').addEventListener('click', closeGatewayForm);
document.getElementById('gatewayPreset').addEventListener('change', event => { if (!editingGatewayId || event.target.value === 'custom') applyPreset(event.target.value); });
document.getElementById('checkGatewayBtn').addEventListener('click', async () => {
  if (!validateGatewayForm(false)) { showToast('Base URL، مدل و نام secret را کامل و معتبر وارد کنید.'); return; }
  if (!window.councilCompanion?.isDesktop || typeof window.councilCompanion.testProvider !== 'function') {
    showToast('تست اتصال واقعی فقط در نسخه دسکتاپ انجام می‌شود. کلید باید در متغیر محیطی ویندوز تنظیم شده باشد.');
    return;
  }
  const button = document.getElementById('checkGatewayBtn');
  button.disabled = true;
  button.textContent = 'در حال تست…';
  try {
    const result = await window.councilCompanion.testProvider({
      id: editingGatewayId || 'provider-test',
      baseUrl: document.getElementById('gatewayBaseUrl').value.trim(),
      model: document.getElementById('gatewayModel').value.trim(),
      apiKeyEnv: document.getElementById('gatewayKeyEnv').value.trim()
    });
    if (result.ok) {
      const currentId = editingGatewayId;
      if (currentId) {
        gatewayProfiles = gatewayProfiles.map(profile => profile.id === currentId ? { ...profile, keyConfigured: true, lastTestAt: new Date().toISOString() } : profile);
        persistGateways();
        renderGateways();
      }
      showToast(`اتصال موفق؛ ${result.result.models} مدل شناسایی شد.`);
    } else {
      showToast(`تست اتصال ناموفق: ${result.error}`);
    }
  } catch (error) {
    showToast(`تست اتصال ناموفق: ${error.message || 'provider_test_failed'}`);
  } finally {
    button.disabled = false;
    button.textContent = 'تست اتصال';
  }
});
document.getElementById('saveGatewayBtn').addEventListener('click', saveGateway);
document.getElementById('exportGatewayBtn').addEventListener('click', exportGateways);


const geminiSetup = document.getElementById('geminiSetup');
const geminiChat = document.getElementById('geminiChat');
const geminiMessages = document.getElementById('geminiMessages');
const geminiPrompt = document.getElementById('geminiPrompt');
const geminiStatus = document.getElementById('geminiStatus');
const geminiClearBtn = document.getElementById('geminiClearBtn');
const geminiHistory = [];

function setGeminiReady(ready, label) {
  geminiStatus.textContent = label || (ready ? 'کلید ذخیره شده' : 'در انتظار اتصال');
  geminiStatus.classList.toggle('is-ready', Boolean(ready));
  geminiChat.hidden = !ready;
  geminiClearBtn.hidden = !ready;
}
function addGeminiBubble(role, text, pending = false) {
  const item = document.createElement('article');
  item.className = `gemini-message ${role === 'user' ? 'from-user' : 'from-model'}`;
  const label = document.createElement('strong');
  label.textContent = role === 'user' ? 'شما' : 'Gemini';
  const body = document.createElement('div');
  body.className = 'gemini-message-body';
  body.textContent = text;
  if (pending) item.classList.add('is-pending');
  item.append(label, body);
  geminiMessages.append(item);
  geminiMessages.scrollTop = geminiMessages.scrollHeight;
  return body;
}
async function loadGeminiStatus() {
  if (!window.councilCompanion?.isDesktop || typeof window.councilCompanion.getGeminiStatus !== 'function') {
    geminiStatus.textContent = 'فقط در نسخه دسکتاپ';
    document.getElementById('geminiConnectBtn').disabled = true;
    geminiStatus.title = 'برای نگهداری امن کلید، نسخه دسکتاپ را اجرا کنید.';
    return;
  }
  try {
    const status = await window.councilCompanion.getGeminiStatus();
    if (status.ok && status.secureStorage) {
      setGeminiReady(status.configured, status.configured ? 'کلید آماده است' : 'در انتظار کلید');
    } else {
      setGeminiReady(false, 'ذخیره‌سازی امن در دسترس نیست');
      document.getElementById('geminiConnectBtn').disabled = true;
    }
  } catch {
    setGeminiReady(false, 'وضعیت اتصال نامشخص است');
  }
}
geminiSetup.addEventListener('submit', async event => {
  event.preventDefault();
  const keyInput = document.getElementById('geminiApiKey');
  const key = keyInput.value.trim();
  if (!key) { keyInput.focus(); return; }
  const button = document.getElementById('geminiConnectBtn');
  button.disabled = true; button.textContent = 'در حال ذخیره…';
  try {
    const result = await window.councilCompanion.saveGeminiKey(key);
    if (!result?.ok) throw new Error(result?.error || 'gemini_key_save_failed');
    keyInput.value = '';
    setGeminiReady(true, 'کلید ذخیره شد');
    document.getElementById('geminiActiveModel').textContent = document.getElementById('geminiModel').value.trim() || 'gemini-2.5-flash';
    geminiMessages.innerHTML = '';
    const intro = document.createElement('div');
    intro.className = 'gemini-empty';
    intro.textContent = 'کلید ذخیره شد. حالا پیام خود را بنویسید.';
    geminiMessages.append(intro);
    showToast('کلید Gemini به‌صورت رمزگذاری‌شده ذخیره شد.');
    geminiPrompt.focus();
  } catch (error) {
    showToast(`ذخیره کلید انجام نشد: ${error.message || 'unknown_error'}`);
  } finally { button.disabled = false; button.textContent = 'ذخیره و اتصال'; }
});
document.getElementById('geminiClearBtn').addEventListener('click', async () => {
  const result = await window.councilCompanion.clearGeminiKey();
  if (result?.ok) {
    geminiHistory.length = 0;
    geminiMessages.innerHTML = '';
    setGeminiReady(false, 'کلید حذف شد');
    showToast('کلید Gemini از حافظه امن حذف شد.');
  } else showToast('حذف کلید انجام نشد.');
});
async function sendGeminiPrompt() {
  const text = geminiPrompt.value.trim();
  if (!text) return;
  if (!window.councilCompanion?.sendGeminiMessage) { showToast('اجرای Gemini فقط در نسخه دسکتاپ ممکن است.'); return; }
  geminiPrompt.value = '';
  geminiPrompt.style.height = 'auto';
  const empty = geminiMessages.querySelector('.gemini-empty');
  if (empty) empty.remove();
  geminiHistory.push({ role: 'user', text });
  addGeminiBubble('user', text);
  const pendingBody = addGeminiBubble('model', 'Gemini در حال پاسخ است…', true);
  const button = document.getElementById('geminiSendBtn');
  button.disabled = true;
  try {
    const model = document.getElementById('geminiModel').value.trim() || 'gemini-2.5-flash';
    const result = await window.councilCompanion.sendGeminiMessage({ model, messages: geminiHistory });
    if (!result?.ok) throw new Error(result?.error || 'gemini_request_failed');
    const answer = String(result.result?.text || '');
    pendingBody.textContent = answer || 'پاسخ خالی بود.';
    pendingBody.parentElement.classList.remove('is-pending');
    geminiHistory.push({ role: 'model', text: answer });
    document.getElementById('geminiActiveModel').textContent = result.result?.model || model;
  } catch (error) {
    pendingBody.textContent = `خطا: ${error.message || 'gemini_request_failed'}`;
    pendingBody.parentElement.classList.remove('is-pending');
    geminiHistory.pop();
    showToast(`پاسخ Gemini دریافت نشد: ${error.message || 'unknown_error'}`);
  } finally { button.disabled = false; geminiPrompt.focus(); }
}

document.getElementById('geminiCouncilBtn').addEventListener('click', async () => {
  const task = geminiPrompt.value.trim();
  if (!task) { showToast('ابتدا درخواست خود را بنویسید.'); geminiPrompt.focus(); return; }
  const button = document.getElementById('geminiCouncilBtn');
  const sendButton = document.getElementById('geminiSendBtn');
  button.disabled = true; sendButton.disabled = true;
  geminiPrompt.value = ''; geminiPrompt.style.height = 'auto';
  const empty = geminiMessages.querySelector('.gemini-empty'); if (empty) empty.remove();
  addGeminiBubble('user', 'درخواست برای شورای ایجنت‌ها: ' + task);
  const progress = addGeminiBubble('model', 'سه ایجنت در حال بررسی موازی هستند…', true);
  try {
    const settings = selectedCouncilSettings();
    const response = await window.councilCompanion.runCouncilTask({ task, ...settings });
    if (!response?.ok) throw new Error(response?.error || 'council_run_failed');
    const result = response.result;
    progress.textContent = result.final;
    progress.parentElement.classList.remove('is-pending');
    for (const agent of result.agents || []) {
      addGeminiBubble('model', `گزارش ${agent.agentName}:\n${agent.text}`);
    }
    showToast('شورا کار را بررسی کرد و پاسخ نهایی را ساخت.');
  } catch (error) {
    progress.textContent = 'خطا در اجرای شورا: ' + (error.message || 'unknown_error');
    progress.parentElement.classList.remove('is-pending');
    showToast('اجرای شورای ایجنت‌ها ناموفق بود.');
  } finally { button.disabled = false; sendButton.disabled = false; geminiPrompt.focus(); }
});
document.getElementById('geminiComposer').addEventListener('submit', event => { event.preventDefault(); sendGeminiPrompt(); });
geminiPrompt.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); sendGeminiPrompt(); } });
geminiPrompt.addEventListener('input', () => { geminiPrompt.style.height = 'auto'; geminiPrompt.style.height = `${Math.min(geminiPrompt.scrollHeight, 140)}px`; });
loadGeminiStatus();


const connectorOutput = document.getElementById('connectorOutput');
const connectorLabels = { instagram: 'Instagram', notion: 'Notion', github: 'GitHub', cloudflare: 'Cloudflare', 'mcp-server': 'MCP Server' };
const cloudflareAuthType = document.getElementById('cloudflareAuthType');
cloudflareAuthType.addEventListener('change', () => {
  const globalMode = cloudflareAuthType.value === 'global-api-key';
  document.getElementById('cloudflareTokenFields').hidden = globalMode;
  document.getElementById('cloudflareGlobalFields').hidden = !globalMode;
});
function showConnectorOutput(value) {
  connectorOutput.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}
async function refreshConnectors() {
  if (!window.councilCompanion?.listConnectors) return;
  try {
    const response = await window.councilCompanion.listConnectors();
    if (!response?.ok) throw new Error('connector_list_failed');
    document.getElementById('connectorCount').textContent = toPersianDigits(response.connectors.length);
    for (const connector of response.connectors) {
      const state = document.getElementById(connector.id + 'State');
      if (state) {
        state.textContent = connector.connected ? 'متصل' : 'قطع';
        state.classList.toggle('is-connected', connector.connected);
      }
    }
  } catch (error) { showConnectorOutput('خطا در خواندن کانکتورها: ' + (error.message || 'unknown')); }
  await refreshConnectorApprovals();
}
async function refreshConnectorApprovalAudit(){
 const list=document.getElementById('approvalAuditList');if(!list||!window.councilCompanion?.getConnectorAudit)return;const response=await window.councilCompanion.getConnectorAudit(100);list.innerHTML='';
 if(!response?.ok){list.textContent='خواندن گزارش‌ها ناموفق بود: '+(response?.error||'unknown');return;}const entries=response.entries||[];if(!entries.length){list.textContent='هنوز رویدادی ثبت نشده است.';return;}
 const labels={requested:'درخواست تأیید',approved:'تأیید شد',executed:'اجرا شد',denied:'رد شد',expired:'منقضی شد',execution_failed:'اجرای ناموفق',cancelled_on_disconnect:'لغو پس از قطع اتصال'};
 for(const entry of entries){const row=document.createElement('article');row.className='approval-audit-row';const title=document.createElement('strong');title.textContent=(connectorLabels[entry.connectorId]||entry.connectorId)+' · '+(entry.operation||entry.operationId);const state=document.createElement('span');state.textContent=labels[entry.status]||entry.status;const time=document.createElement('time');time.dateTime=new Date(entry.timestamp).toISOString();time.textContent=new Date(entry.timestamp).toLocaleString('fa-IR');row.append(title,state,time);list.append(row);}
}
async function refreshActivityRunHistory(){
 const list=document.getElementById('activityRunList');if(!list||!window.councilCompanion?.listWorkspaceRuns)return;const response=await window.councilCompanion.listWorkspaceRuns(activeProjectId);list.innerHTML='';
 if(!response?.ok){list.textContent='خواندن تاریخچه ناموفق بود: '+(response?.error||'unknown');return;}const runs=response.runs||[];if(!runs.length){list.textContent='برای این پروژه هنوز مأموریتی ثبت نشده است.';return;}
 const states={running:'در حال اجرا',paused:'متوقف',completed:'تکمیل شد',cancelled:'لغو شد',queued:'در صف'};
 for(const run of runs.slice(0,30)){const row=document.createElement('article');row.className='activity-run-row';const details=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small');title.textContent=String(run.task||'مأموریت بدون عنوان').slice(0,140);meta.textContent=(states[run.status]||run.status)+' · '+new Date(run.updatedAt||run.createdAt||Date.now()).toLocaleString('fa-IR');details.append(title,meta);const open=document.createElement('button');open.type='button';open.className='omni-secondary';open.textContent='مشاهده';open.addEventListener('click',async()=>{document.querySelector('[data-tab="projects"]')?.click();workspaceRunSelect.value=run.id;await loadWorkspaceRun(run.id);});row.append(details,open);list.append(row);}
}
async function refreshConnectorApprovals() {
  const panel = document.getElementById('connectorApprovals');
  const list = document.getElementById('connectorApprovalList');
  if (!window.councilCompanion?.getPendingApprovals) return;
  const response = await window.councilCompanion.getPendingApprovals();
  const requests = response?.requests || [];
  panel.hidden = requests.length === 0;
  list.innerHTML = '';
  refreshConnectorApprovalAudit().catch(() => {});
  for (const request of requests) {
    const row = document.createElement('div');
    row.className = 'connector-approval-item';
    const label = document.createElement('span');
    label.textContent = `${connectorLabels[request.connectorId] || request.connectorId}: ${request.operation} · ${request.risk}${request.details?.toolName ? ' · ' + request.details.toolName : ''}${request.details?.caption ? ' · ' + request.details.caption : ''}`; 
    const approve = document.createElement('button');
    approve.textContent = 'تأیید و اجرا';
    approve.addEventListener('click', async () => {
      approve.disabled = true;
      const result = await window.councilCompanion.approveConnectorAction(request.requestId);
      showConnectorOutput(result?.ok ? result.result : 'خطا: ' + (result?.error || 'approval_failed'));
      await refreshConnectors();
    });
    const deny = document.createElement('button');
    deny.textContent = 'رد';
    deny.className = 'deny';
    deny.addEventListener('click', async () => {
      const result = await window.councilCompanion.denyConnectorAction(request.requestId);
      showConnectorOutput(result?.ok ? 'درخواست رد شد.' : result.error);
      await refreshConnectorApprovals();
    });
    row.append(label, approve, deny);
    list.append(row);
  }
}
function connectorCredentials(id) {
  if (id === 'instagram') return { accessToken: document.getElementById('instagramToken').value.trim() };
  if (id === 'notion') return { token: document.getElementById('notionToken').value.trim() };
  if (id === 'github') return { token: document.getElementById('githubToken').value.trim() };
  if (id === 'cloudflare') {
    if (cloudflareAuthType.value === 'global-api-key') return { authType: 'global-api-key', email: document.getElementById('cloudflareEmail').value.trim(), globalApiKey: document.getElementById('cloudflareApiKey').value.trim() };
    return { authType: 'api-token', apiToken: document.getElementById('cloudflareToken').value.trim() };
  }
  if (id === 'mcp-server') return { serverUrl: document.getElementById('mcpServerUrl').value.trim(), token: document.getElementById('mcpToken').value.trim() };
  return {};
}
document.querySelectorAll('[data-connect]').forEach(button => button.addEventListener('click', async () => {
  const id = button.dataset.connect;
  const credentials = connectorCredentials(id);
  if (!Object.values(credentials).some(Boolean)) { showToast('ابتدا توکن سرویس را وارد کنید.'); return; }
  button.disabled = true;
  try {
    const result = await window.councilCompanion.connectService({ id, credentials });
    if (!result?.ok) throw new Error(result?.error || 'connector_connect_failed');
    const tokenField = document.getElementById(id + 'Token');
    if (tokenField) tokenField.value = '';
    if (id === 'mcp-server') document.getElementById('mcpToken').value = '';
    if (id === 'cloudflare') document.getElementById('cloudflareApiKey').value = '';
    showToast(`اتصال ${connectorLabels[id]} ذخیره شد.`);
    const status = await window.councilCompanion.getConnectorStatus(id);
    document.getElementById(id + 'Detail').textContent = status?.result?.healthy
      ? (status.result.account?.username || status.result.account?.login || status.result.account?.name || (status.result.toolCount !== undefined ? `${status.result.toolCount} ابزار شناسایی شد.` : 'اتصال تأیید شد.'))
      : (status?.result?.error || 'توکن ذخیره شد؛ آزمایش اتصال را اجرا کنید.');
    await refreshConnectors();
  } catch (error) { showToast(`اتصال ناموفق: ${error.message || 'unknown_error'}`); }
  finally { button.disabled = false; }
}));
document.querySelectorAll('[data-disconnect]').forEach(button => button.addEventListener('click', async () => {
  const id = button.dataset.disconnect;
  const result = await window.councilCompanion.disconnectService(id);
  if (result?.ok) {
    document.getElementById(id + 'Detail').textContent = 'دسترسی این سرویس حذف شد.';
    showToast(`اتصال ${connectorLabels[id]} قطع شد.`);
    await refreshConnectors();
  } else showToast(result?.error || 'disconnect_failed');
}));
document.querySelectorAll('[data-test]').forEach(button => button.addEventListener('click', async () => {
  const id = button.dataset.test;
  button.disabled = true;
  try {
    const response = await window.councilCompanion.getConnectorStatus(id);
    if (!response?.ok) throw new Error(response?.error || 'connector_status_failed');
    const result = response.result;
    document.getElementById(id + 'Detail').textContent = result.healthy
      ? `متصل شد: ${result.account?.username || result.account?.login || result.account?.name || (result.toolCount !== undefined ? `${result.toolCount} ابزار MCP` : 'حساب معتبر')}`
      : `خطا: ${result.error || 'اتصال ناموفق'}`;
    showConnectorOutput(result);
    await refreshConnectors();
  } catch (error) { showToast(error.message || 'connector_test_failed'); }
  finally { button.disabled = false; }
}));
document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', async () => {
  const [id, operation] = button.dataset.action.split(':');
  let input = {};
  if (id === 'instagram' && operation === 'publish_image') {
    input = { imageUrl: document.getElementById('instagramImageUrl').value.trim(), caption: document.getElementById('instagramCaption').value };
  } else if (id === 'notion' && operation === 'search') {
    input = { query: document.getElementById('notionQuery').value.trim(), pageSize: 10 };
  } else if (id === 'mcp-server' && operation === 'call_tool') {
    const raw = document.getElementById('mcpToolArgs').value.trim() || '{}';
    try { input = { name: document.getElementById('mcpToolName').value.trim(), arguments: JSON.parse(raw) }; }
    catch { showToast('ساختار arguments باید JSON معتبر باشد.'); return; }
  } else if (id === 'cloudflare' && operation === 'list_dns_records') {
    input = { zoneId: document.getElementById('cloudflareZoneId').value.trim() };
  } else if (id === 'cloudflare' && operation === 'list_workers_scripts') {
    input = { accountId: document.getElementById('cloudflareAccountId').value.trim() };
  } else if (id === 'cloudflare' && operation === 'list_pages_projects') {
    input = { accountId: document.getElementById('cloudflareAccountId').value.trim() };
  } else if (id === 'cloudflare' && operation === 'create_dns_record') {
    input = {
      zoneId: document.getElementById('cloudflareZoneId').value.trim(),
      type: document.getElementById('cloudflareDnsType').value,
      name: document.getElementById('cloudflareRecordName').value.trim(),
      content: document.getElementById('cloudflareRecordContent').value.trim(),
      ttl: 1,
      proxied: document.getElementById('cloudflareProxied').checked
    };
  } else if (id === 'cloudflare' && operation === 'update_dns_record') {
    input = {
      zoneId: document.getElementById('cloudflareZoneId').value.trim(),
      recordId: document.getElementById('cloudflareRecordId').value.trim(),
      type: document.getElementById('cloudflareDnsType').value,
      name: document.getElementById('cloudflareRecordName').value.trim(),
      content: document.getElementById('cloudflareRecordContent').value.trim(),
      proxied: document.getElementById('cloudflareProxied').checked
    };
  } else if (id === 'cloudflare' && operation === 'delete_dns_record') {
    input = { zoneId: document.getElementById('cloudflareZoneId').value.trim(), recordId: document.getElementById('cloudflareRecordId').value.trim() };
  }
  button.disabled = true;
  try {
    const response = await window.councilCompanion.runConnectorOperation({ id, operation, input });
    if (!response?.ok) throw new Error(response?.error || 'connector_operation_failed');
    if (response.result?.requiresApproval) {
      showConnectorOutput('این عملیات اجرا نشده است. درخواست برای تأیید شما ثبت شد.');
      showToast('برای اجرای این عملیات، تأیید شما لازم است.');
      await refreshConnectorApprovals();
    } else {
      showConnectorOutput(response.result);
      showToast('عملیات با موفقیت انجام شد.');
    }
  } catch (error) { showConnectorOutput('خطا: ' + (error.message || 'connector_operation_failed')); }
  finally { button.disabled = false; }
}));

const omniSetup = document.getElementById('omniSetup');
const omniApiKey = document.getElementById('omniApiKey');
const omniStatus = document.getElementById('omniStatus');
const omniModel = document.getElementById('omniModel');
const omniModelHint = document.getElementById('omniModelHint');
const workspaceRunSelect = document.getElementById('workspaceRunSelect');
const workspaceResume = document.getElementById('workspaceResume');
const workspacePrompt = document.getElementById('workspacePrompt');
const workspaceProjectSelect = document.getElementById('workspaceProjectSelect');
const liveAgentBoard = document.getElementById('liveAgentBoard');
const liveEventTimeline = document.getElementById('liveEventTimeline');
const workspaceMemory = document.getElementById('workspaceMemory');
const agentRuntimeState = new Map(councilAgents.map(agent => [agent.id, { ...agent }]));
let activeRunId = null;
let activeProjectId = 'default';
let runClockActive = false;
let omniConfigured = false;
let ollamaConfigured = false;
let openCodeLocalReady = false;
let geminiConfigured = false;
let localAiDiscoveryState = null;
let liveEvents = [];

function readMissionAgentSelection(){try{const saved=JSON.parse(localStorage.getItem('tom-mission-agent-selection')||'null');return Array.isArray(saved)?saved.filter(id=>typeof id==='string'):null;}catch{return null;}}
function saveMissionAgentSelection(ids){try{localStorage.setItem('tom-mission-agent-selection',JSON.stringify(ids));}catch{}}
function renderMissionAgentPicker(){
 const container=document.getElementById('missionAgentOptions');if(!container)return;
 const customAgents=agents.filter(agent=>agent.custom),saved=readMissionAgentSelection(),selected=new Set(saved===null?customAgents.slice(0,12).map(agent=>agent.id):saved);
 container.innerHTML='';
 if(!customAgents.length){const note=document.createElement('p');note.className='mission-agent-empty';note.textContent='هنوز ایجنت سفارشی نساخته‌اید. از بخش «ایجنت‌ها» ایجنت بسازید.';container.append(note);updateMissionAgentCount();return;}
 for(const agent of customAgents){
  const label=document.createElement('label');label.className='mission-agent-option';
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=agent.id;checkbox.checked=selected.has(agent.id);
  checkbox.addEventListener('change',()=>{
   if(container.querySelectorAll('input[type="checkbox"]:checked').length>12){checkbox.checked=false;showToast('در هر مأموریت حداکثر ۱۲ ایجنت تخصصی انتخاب کنید.');}
   saveMissionAgentSelection([...container.querySelectorAll('input[type="checkbox"]:checked')].map(item=>item.value));
   updateMissionAgentCount();updateMissionAgentLimits();
  });
  const copy=document.createElement('span'),name=document.createElement('strong'),role=document.createElement('small');
  name.textContent=agent.name;role.textContent=agent.role;copy.append(name,role);label.append(checkbox,copy);container.append(label);
 }
 updateMissionAgentCount();updateMissionAgentLimits();
}
function updateMissionAgentCount(){const label=document.querySelector('.mission-agent-picker-head span'),container=document.getElementById('missionAgentOptions');if(label&&container)label.textContent=toPersianDigits(container.querySelectorAll('input[type="checkbox"]:checked').length)+' از ۱۲ ایجنت';}
function updateMissionAgentLimits(){const container=document.getElementById('missionAgentOptions');if(!container)return;const count=container.querySelectorAll('input[type="checkbox"]:checked').length;for(const checkbox of container.querySelectorAll('input[type="checkbox"]'))checkbox.disabled=!checkbox.checked&&count>=12;}
function getSelectedMissionAgents(){const container=document.getElementById('missionAgentOptions');if(!container)return[];return [...container.querySelectorAll('input[type="checkbox"]:checked')].slice(0,12).map(input=>{const agent=agents.find(item=>item.id===input.value);return agent?{id:agent.id,name:agent.name,role:agent.role}:null;}).filter(Boolean);}
function setMissionRunControls(state){
 const controls=document.getElementById('missionRunControls'),pause=document.getElementById('pauseMissionBtn'),cancel=document.getElementById('cancelMissionBtn'),status=document.getElementById('missionRunControlStatus');if(!controls||!pause||!cancel)return;
 const running=state==='running';controls.hidden=!['running','paused'].includes(state);pause.hidden=!running;cancel.hidden=!running;pause.disabled=false;cancel.disabled=false;
 if(status)status.textContent=running?'مأموریت در حال اجراست.':state==='paused'?'مأموریت متوقف شده است. می‌توانید آن را ادامه دهید.':'';
 workspaceResume.disabled=state!=='paused';
}
async function controlMissionRun(action,button){
 const runId=activeRunId||workspaceRunSelect.value;if(!runId)return;const original=button.textContent;button.disabled=true;button.textContent=action==='pause'?'در حال توقف…':'در حال لغو…';
 try{const method=action==='pause'?window.councilCompanion.pauseCouncilTask:window.councilCompanion.cancelCouncilTask;if(typeof method!=='function')throw new Error('mission_control_not_available');const response=await method({runId,projectId:activeProjectId});if(!response?.ok)throw new Error(response?.error||'mission_control_failed');showToast(action==='pause'?'درخواست توقف ثبت شد.':'درخواست لغو ثبت شد.');}
 catch(error){showToast('کنترل مأموریت انجام نشد: '+(error.message||'unknown'));button.disabled=false;}finally{button.textContent=original;}
}
function updateMissionProgress(stageIndex,totalStages){const percent=Math.min(100,Math.round(Math.max(0,Number(stageIndex)||0)/Math.max(1,Number(totalStages)||5)*100));const label=document.getElementById('missionProgressLabel'),bar=document.getElementById('missionProgressBar');if(label)label.textContent=toPersianDigits(percent)+'٪';if(bar)bar.style.width=percent+'%';}
function selectedCouncilSettings(){
 const provider=document.getElementById('agentProvider').value,localModel=document.getElementById('ollamaModels')?.value||'';
 const model=provider==='ollama'?localModel:(omniModel.value||(provider==='omniroute'?'auto':''));
 try{localStorage.setItem('tom-default-task-provider',provider);localStorage.setItem('tom-default-task-model',model);}catch{}
 return{provider,model};
}
function restoreMissionDefaults(){
 try{
  let provider=localStorage.getItem('tom-default-task-provider'),model=localStorage.getItem('tom-default-task-model');
  if(provider==='opencode-free'){provider='opencode-local';model='';}
  if(provider==='opencode-local'&&model==='deepseek-v4.1-flash-free')model='';
  if(provider==='opencode-local'&&localStorage.getItem('tom-default-task-model')==='deepseek-v4.1-flash-free')localStorage.setItem('tom-default-task-model','');
  if(provider&&[...document.getElementById('agentProvider').options].some(option=>option.value===provider))document.getElementById('agentProvider').value=provider;
  if(model&&[...omniModel.options].some(option=>option.value===model))omniModel.value=model;
 }catch{}
}
function updateCouncilAvailability() {
  const provider = document.getElementById('agentProvider')?.value || 'opencode-local';
  const ready = provider === 'opencode-local' ? openCodeLocalReady :
    provider === 'omniroute' ? omniConfigured :
    provider === 'ollama' ? ollamaConfigured :
    provider === 'gemini' ? geminiConfigured :
    provider.startsWith('local:') ? Boolean(localAiDiscoveryState?.providers?.some(item => 'local:'+item.id===provider)) :
    provider.startsWith('agent-cli:') ? Boolean(localAiDiscoveryState?.agents?.some(item => 'agent-cli:'+item.id===provider && item.chatSupported)) : false;
  const local = provider === 'ollama';
  document.getElementById('workspaceStart').disabled = !ready;
  omniModel.disabled = local || !ready;
  document.getElementById('omniRefreshModels').disabled = provider !== 'omniroute' || !omniConfigured;
  const localModels = document.getElementById('ollamaModels');
  if (localModels) localModels.disabled = !local || !ollamaConfigured;
}
function setOmniStatus(ready, text) {
  omniConfigured = Boolean(ready);
  const provider=document.getElementById('agentProvider')?.value||'opencode-local';
  omniStatus.textContent = provider==='opencode-local' ? (openCodeLocalReady?'OpenCode آماده':'OpenCode پیدا نشد') :
    provider.startsWith('agent-cli:') ? 'ایجنت محلی' :
    provider.startsWith('local:') ? 'مدل محلی' : (text || (ready ? 'متصل' : 'نیازمند کلید'));
  omniStatus.classList.toggle('is-ready', Boolean(ready || openCodeLocalReady));
  updateCouncilAvailability();
}

function ensureProviderOption(select, value, label) {
  if (!select || [...select.options].some(option => option.value === value)) return;
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  select.append(option);
}

function setModelOptions(select, models, defaultLabel = '') {
  if (!select) return;
  const preferred = select.value;
  select.innerHTML = '';
  if (defaultLabel) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = defaultLabel;
    select.append(option);
  }
  for (const model of models || []) {
    const id = typeof model === 'string' ? model : model.id;
    if (!id) continue;
    const option = document.createElement('option');
    option.value = id;
    option.textContent = typeof model === 'string' ? model : (model.name || model.id);
    select.append(option);
  }
  if ([...select.options].some(option => option.value === preferred)) select.value = preferred;
  else if (defaultLabel) select.value = '';
  else if (select.options.length) select.selectedIndex = 0;
}

async function useDiscoveredModelProvider(item) {
  const chatProvider = document.getElementById('chatProvider');
  const missionProvider = document.getElementById('agentProvider');
  if (item.type === 'ollama') {
    const firstModel = item.models?.[0]?.id || '';
    const response = await window.councilCompanion.connectOllama({ baseUrl: item.baseUrl, model: firstModel });
    if (!response?.ok) throw new Error(response?.error || 'ollama_connect_failed');
    ollamaConfigured = true;
    await loadOllamaModels();
    if (firstModel && [...ollamaModelsSelect.options].some(option => option.value === firstModel)) ollamaModelsSelect.value = firstModel;
    ensureProviderOption(chatProvider, 'ollama', 'Ollama محلی');
    ensureProviderOption(missionProvider, 'ollama', 'Ollama محلی');
    chatProvider.value = 'ollama';
    missionProvider.value = 'ollama';
    await loadDirectChatModels();
    updateCouncilAvailability();
    return;
  }
  const value = 'local:' + item.id;
  ensureProviderOption(chatProvider, value, item.name + ' · محلی');
  ensureProviderOption(missionProvider, value, item.name + ' · محلی');
  chatProvider.value = value;
  missionProvider.value = value;
  setModelOptions(document.getElementById('chatModel'), item.models || [], 'مدل پیش‌فرض سرویس محلی');
  setModelOptions(omniModel, item.models || [], 'انتخاب مدل محلی');
  try {
    localStorage.setItem('tom-default-chat-provider', value);
    localStorage.setItem('tom-default-task-provider', value);
    localStorage.setItem('tom-default-task-model', omniModel.value);
  } catch {}
  window.__tomPreferredChatModel = document.getElementById('chatModel').value;
  updateCouncilAvailability();
  showToast(item.name + ' در Tom آماده استفاده است.');
}

async function useDiscoveredAgent(item) {
  if (!item.chatSupported) throw new Error('برای این ایجنت هنوز رابط امن چت تعریف نشده است.');
  const value = item.id === 'opencode' ? 'opencode-local' : 'agent-cli:' + item.id;
  const label = item.name + (item.id === 'opencode' ? ' · محلی' : ' · CLI محلی');
  ensureProviderOption(document.getElementById('chatProvider'), value, label);
  ensureProviderOption(document.getElementById('agentProvider'), value, label);
  document.getElementById('chatProvider').value = value;
  document.getElementById('agentProvider').value = value;
  setModelOptions(document.getElementById('chatModel'), [], 'مدل پیش‌فرض ' + item.name);
  setModelOptions(omniModel, [], 'مدل پیش‌فرض ' + item.name);
  try {
    localStorage.setItem('tom-default-chat-provider', value);
    localStorage.setItem('tom-default-task-provider', value);
    localStorage.setItem('tom-default-task-model', '');
  } catch {}
  window.__tomPreferredChatModel = '';
  if (item.id === 'opencode') {
    openCodeLocalReady = Boolean(localAiDiscoveryState?.openCode?.ready);
  }
  updateCouncilAvailability();
  await loadDirectChatModels();
  showToast(item.name + ' برای چت و مأموریت انتخاب شد.');
}

function renderLocalAiDiscovery() {
  const grid = document.getElementById('localAiDiscoveryGrid');
  const status = document.getElementById('localAiDiscoveryStatus');
  const summary = document.getElementById('localAiDiscoverySummary');
  if (!grid || !localAiDiscoveryState) return;
  const providers = localAiDiscoveryState.providers || [];
  const agentsFound = (localAiDiscoveryState.agents || []).filter(item => item.status === 'available');
  const supportedAgents = agentsFound.filter(item => item.chatSupported);
  const configured = localAiDiscoveryState.configuredProviders || [];
  summary.textContent = providers.length + ' سرویس مدل محلی، ' + agentsFound.length + ' ابزار ایجنتی؛ ' + supportedAgents.length + ' مورد با اتصال مستقیم · ' + configured.length + ' Provider ابری با کلید ذخیره‌شده';
  status.textContent = localAiDiscoveryState.openCode?.ready
    ? 'OpenCode آماده است · ' + (localAiDiscoveryState.openCode.models?.length || 0) + ' مدل'
    : localAiDiscoveryState.openCode?.ok
      ? 'OpenCode نصب است؛ فهرست مدل یا ورود Provider را بررسی کن.'
      : 'OpenCode در PATH پیدا نشد.';
  grid.innerHTML = '';

  const addCard = (name, detail, badge, actionText, onClick, disabled = false) => {
    const card = document.createElement('article');
    card.className = 'local-ai-card';
    const head = document.createElement('div');
    head.className = 'local-ai-card-head';
    const title = document.createElement('strong');
    title.textContent = name;
    const state = document.createElement('span');
    state.className = 'local-ai-badge';
    state.textContent = badge;
    head.append(title, state);
    const description = document.createElement('p');
    description.textContent = detail;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = actionText;
    button.disabled = disabled;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await onClick(); }
      catch (error) { showToast('اتصال انجام نشد: ' + (error.message || 'unknown')); }
      finally { button.disabled = disabled; }
    });
    card.append(head, description, button);
    grid.append(card);
  };

  if (localAiDiscoveryState.openCode?.ok) {
    const open = localAiDiscoveryState.openCode;
    const auth = (open.authProviders || []).join('، ') || 'ورود Provider شناسایی نشد';
    addCard('OpenCode', 'نسخه ' + open.version + ' · ' + (open.models?.length || 0) + ' مدل · حساب‌ها: ' + auth,
      open.ready ? 'آماده' : 'نیازمند بررسی', 'استفاده در Tom', () => useDiscoveredAgent({ id: 'opencode', name: 'OpenCode', chatSupported: true }));
  }

  for (const item of providers) {
    addCard(item.name, item.modelsCount + ' مدل · 127.0.0.1:' + item.port,
      'متصل محلی', 'استفاده در چت و شورا', () => useDiscoveredModelProvider(item));
  }

  for (const item of agentsFound) {
    if (item.id === 'opencode') continue;
    const version = item.details?.version || 'نسخه مشخص نیست';
    const pathText = item.details?.path || '';
    addCard(item.name, version + (pathText ? ' · ' + pathText : ''),
      item.chatSupported ? 'قابل اتصال' : 'فقط شناسایی شد',
      item.chatSupported ? 'اتصال به Tom' : 'آداپتور موجود نیست',
      () => useDiscoveredAgent(item), !item.chatSupported);
  }
  if (!providers.length && !agentsFound.length) {
    grid.textContent = 'سرویس مدل یا ایجنت CLI پشتیبانی‌شده پیدا نشد. نصب و اجرای سرویس محلی را بررسی کن.';
  }
}

async function scanLocalAiEnvironment() {
  const status = document.getElementById('localAiDiscoveryStatus');
  const button = document.getElementById('localAiScanButton');
  if (button) { button.disabled = true; button.textContent = 'در حال اسکن…'; }
  if (status) status.textContent = 'در حال بررسی برنامه‌ها و درگاه‌های محلی…';
  try {
    const response = await window.councilCompanion.discoverLocalAI();
    if (!response?.ok) throw new Error(response?.error || 'local_ai_discovery_failed');
    localAiDiscoveryState = response.result;
    openCodeLocalReady = Boolean(response.result.openCode?.ok && response.result.openCode?.ready);
    const chatProvider = document.getElementById('chatProvider');
    const missionProvider = document.getElementById('agentProvider');
    if (response.result.openCode?.ok) {
      ensureProviderOption(chatProvider, 'opencode-local', 'OpenCode نصب‌شده');
      ensureProviderOption(missionProvider, 'opencode-local', 'OpenCode نصب‌شده');
    }
    for (const provider of response.result.providers || []) {
      const value = provider.type === 'ollama' ? 'ollama' : 'local:' + provider.id;
      ensureProviderOption(chatProvider, value, provider.name + ' · محلی');
      ensureProviderOption(missionProvider, value, provider.name + ' · محلی');
    }
    geminiConfigured = Boolean(response.result.configuredProviders?.includes('gemini'));
    if (geminiConfigured) {
      ensureProviderOption(chatProvider, 'gemini', 'Google Gemini · کلید ذخیره‌شده');
      ensureProviderOption(missionProvider, 'gemini', 'Google Gemini · کلید ذخیره‌شده');
    }
    if (response.result.configuredProviders?.includes('omniroute')) {
      ensureProviderOption(chatProvider, 'omniroute', 'OmniRoute · کلید ذخیره‌شده');
      ensureProviderOption(missionProvider, 'omniroute', 'OmniRoute · کلید ذخیره‌شده');
    }
    for (const agent of response.result.agents || []) {
      if (agent.status !== 'available' || !agent.chatSupported) continue;
      const value = agent.id === 'opencode' ? 'opencode-local' : 'agent-cli:' + agent.id;
      ensureProviderOption(chatProvider, value, agent.name + ' · CLI محلی');
      ensureProviderOption(missionProvider, value, agent.name + ' · CLI محلی');
    }
    if (!openCodeLocalReady && (response.result.providers || []).length) {
      const first = response.result.providers[0];
      if (first.type === 'ollama' || first.models?.length) {
        // Detected endpoints are available in both provider selectors; the user can choose one.
      }
    }
    renderLocalAiDiscovery();
    updateCouncilAvailability();
    if (status) status.textContent = 'اسکن کامل شد · فقط سرویس‌های محلی و فرمان‌های نصب‌شده بررسی شدند.';
  } catch (error) {
    if (status) status.textContent = 'اسکن ناموفق بود: ' + (error.message || 'unknown');
    showToast('شناسایی سرویس‌های محلی ناموفق بود.');
  } finally {
    if (button) { button.disabled = false; button.textContent = 'اسکن دوباره'; }
  }
}

function setupLocalAiDiscovery() {
  const section = document.querySelector('[data-settings-section="tools"]');
  if (!section || document.getElementById('localAiDiscoveryPanel')) return;
  const panel = document.createElement('section');
  panel.id = 'localAiDiscoveryPanel';
  panel.className = 'settings-card local-ai-discovery';
  panel.innerHTML = '<div class="local-ai-discovery-head"><div><strong>Jarvis · شناسایی هوشمند محیط</strong><p>Tom سرویس‌های مدل محلی و ابزارهای ایجنتی نصب‌شده را پیدا می‌کند. کلیدها و رمزها نمایش داده نمی‌شوند.</p></div><div class="local-ai-discovery-actions"><button type="button" id="localAiTestOpenCodeButton">آزمون واقعی OpenCode</button><button type="button" id="localAiScanButton">اسکن سیستم</button></div></div><div id="localAiDiscoveryStatus" class="local-ai-discovery-status">برای شروع، سیستم را اسکن کن.</div><div id="localAiDiscoverySummary" class="local-ai-discovery-summary"></div><div id="localAiDiscoveryGrid" class="local-ai-discovery-grid"></div><small class="settings-help">آزمون واقعی یک پیام کوتاه به مدل می‌فرستد و ممکن است از سهمیه یا اعتبار سرویس استفاده کند. اتصال ابری فقط با حساب و مجوز معتبر انجام می‌شود.</small>';
  const anchor = section.querySelector('#extendedToolsPanel');
  if (anchor) section.insertBefore(panel, anchor);
  else section.append(panel);
  document.getElementById('localAiScanButton').addEventListener('click', scanLocalAiEnvironment);
  document.getElementById('localAiTestOpenCodeButton').addEventListener('click', async event => {
    const button = event.currentTarget;
    const status = document.getElementById('localAiDiscoveryStatus');
    button.disabled = true;
    button.textContent = 'در حال آزمون…';
    if (status) status.textContent = 'در حال ارسال درخواست آزمایشی از طریق OpenCode CLI…';
    try {
      const response = await window.councilCompanion.testOpenCodeConnection();
      if (!response?.ok) throw new Error(response?.error || 'opencode_connection_test_failed');
      openCodeLocalReady = true;
      if (localAiDiscoveryState?.openCode) localAiDiscoveryState.openCode.ready = true;
      if (status) status.textContent = 'آزمون موفق بود · مدل: ' + (response.result?.model || 'OpenCode default') + ' · اتصال واقعی تأیید شد.';
      updateCouncilAvailability();
      showToast('OpenCode پاسخ واقعی داد. اتصال Tom تأیید شد.');
      if (document.getElementById('chatProvider').value === 'opencode-local') await loadDirectChatModels();
    } catch (error) {
      openCodeLocalReady = false;
      updateCouncilAvailability();
      if (status) status.textContent = 'آزمون اتصال ناموفق بود: ' + (error.message || 'unknown');
      showToast('اتصال OpenCode هنوز تأیید نشده است.');
    } finally {
      button.disabled = false;
      button.textContent = 'آزمون واقعی OpenCode';
    }
  });
  scanLocalAiEnvironment();
}


async function setupAutoSkillPanel() {
  const section = document.querySelector('[data-settings-section="tools"]');
  if (!section || document.getElementById('autoSkillPanel')) return;
  const panel = document.createElement('section');
  panel.id = 'autoSkillPanel';
  panel.className = 'settings-card auto-skill-panel';
  panel.innerHTML = '<div class="auto-skill-head"><div><strong>مهارت‌های هوشمند</strong><p>Tom از روی متن درخواست، مهارت‌های مرتبط را انتخاب می‌کند. مهارت‌ها روش کار را تغییر می‌دهند؛ سطح دسترسی را تغییر نمی‌دهند.</p></div><span id="autoSkillCount" class="auto-skill-count">در حال بارگذاری</span></div><div id="autoSkillGrid" class="auto-skill-grid"><div class="local-ai-discovery-status">در حال دریافت مهارت‌ها…</div></div>';
  const anchor = section.querySelector('#extendedToolsPanel');
  if (anchor) section.insertBefore(panel, anchor);
  else section.append(panel);
  try {
    const response = await window.councilCompanion.listAutoSkills();
    if (!response?.ok) throw new Error(response?.error || 'skills_list_failed');
    const grid = document.getElementById('autoSkillGrid');
    const skills = response.skills || [];
    document.getElementById('autoSkillCount').textContent = skills.length + ' مهارت فعال';
    grid.innerHTML = '';
    for (const skill of skills) {
      const card = document.createElement('article');
      card.className = 'auto-skill-card';
      const header = document.createElement('div');
      header.className = 'auto-skill-card-head';
      const name = document.createElement('strong');
      name.textContent = skill.name;
      const state = document.createElement('span');
      state.textContent = 'خودکار';
      header.append(name, state);
      const description = document.createElement('p');
      description.textContent = skill.description;
      const tags = document.createElement('div');
      tags.className = 'auto-skill-tags';
      for (const capability of (skill.capabilities || []).slice(0, 4)) {
        const tag = document.createElement('span');
        tag.textContent = capability;
        tags.append(tag);
      }
      card.append(header, description, tags);
      grid.append(card);
    }
  } catch (error) {
    document.getElementById('autoSkillCount').textContent = 'در دسترس نیست';
    document.getElementById('autoSkillGrid').textContent = 'فهرست مهارت‌ها بارگذاری نشد: ' + (error.message || 'unknown');
  }
}

function renderLiveAgents() {
  liveAgentBoard.innerHTML = '';
  for (const agent of agentRuntimeState.values()) {
    const publicAgent = councilAgents.find(item => item.id === agent.id);
    if (publicAgent) Object.assign(publicAgent, agent);
    const card = document.createElement('article');
    card.className = 'live-agent-card' + (agent.statusCls === 'active-status' ? ' is-running' : agent.statusCls === 'done-status' ? ' is-done' : agent.statusCls === 'error-status' ? ' is-error' : '');
    const avatar = document.createElement('span'); avatar.className = 'live-agent-avatar'; avatar.textContent = characterGlyph(agentCharacters[agent.id]);
    const copy = document.createElement('div'); copy.className = 'live-agent-copy';
    const name = document.createElement('strong'); name.textContent = agent.name;
    const role = document.createElement('span'); role.textContent = agent.role;
    const state = document.createElement('span'); state.className = 'agent-live-state'; state.textContent = agent.status;
    copy.append(name, role, state); card.append(avatar, copy);
    liveAgentBoard.append(card);
  }
  renderAgents();
}
function addLiveEvent(event) {
  const item = document.createElement('article');
  item.className = 'live-event';
  const head = document.createElement('div'); head.className = 'live-event-head';
  const title = document.createElement('strong');
  const route = document.createElement('div'); route.className = 'live-event-route';
  const time = document.createElement('span');
  const payload = event.payload || {};
  const labels = {
    run_created: 'کار جدید ایجاد شد', run_resumed: 'ادامه کار', agent_started: 'شروع فعالیت',
    agent_message: 'پیام بین ایجنت‌ها', agent_completed: 'مرحله تکمیل شد',
    synthesis_started: 'شروع جمع‌بندی', run_completed: 'کار تکمیل شد', run_paused: 'کار متوقف شد'
  };
  title.textContent = labels[event.type] || event.type;
  route.textContent = payload.fromName ? payload.fromName + '  ←  ' + (payload.to || 'تیم') : payload.agentName || payload.stage || '';
  time.textContent = new Date(event.timestamp || Date.now()).toLocaleTimeString('fa-IR');
  head.append(title, time);
  item.append(head);
  if (route.textContent) item.append(route);
  if (Array.isArray(payload.selectedSkills) && payload.selectedSkills.length) {
    const skills = document.createElement('div');
    skills.className = 'mission-skill-trace';
    for (const skill of payload.selectedSkills) {
      const tag = document.createElement('span');
      tag.textContent = skill.name || skill.id;
      skills.append(tag);
    }
    item.append(skills);
  }
  if (payload.text || payload.task || payload.error) {
    const body = document.createElement('div');
    body.className = 'live-event-body';
    body.textContent = payload.text || payload.task || payload.error;
    if (body.textContent.length > 1800) {
      body.classList.add('collapsed');
      const toggle = document.createElement('button'); toggle.className = 'live-event-toggle'; toggle.textContent = 'نمایش کامل پیام';
      toggle.addEventListener('click', () => { const collapsed = body.classList.toggle('collapsed'); toggle.textContent = collapsed ? 'نمایش کامل پیام' : 'بستن پیام'; });
      item.append(body, toggle);
    } else item.append(body);
  }
  liveEventTimeline.append(item);
  liveEventTimeline.scrollTop = liveEventTimeline.scrollHeight;
  document.getElementById('omniEventCount').textContent = toPersianDigits(liveEvents.length) + ' رویداد';
}
function resetLiveRun() {
  liveEvents = [];
  liveEventTimeline.innerHTML = '';
  for (const agent of agentRuntimeState.values()) {
    agent.status = 'آماده'; agent.statusCls = '';
  }
  renderLiveAgents();
}
function applyCouncilEvent(event){
 if(!event)return;const payload=event.payload||{};
 if(event.type==='run_created'){
  activeRunId=event.runId;runClockActive=true;document.getElementById('omniRunState').textContent='در حال اجرا';document.getElementById('projectStageState').textContent='در حال اجرا';document.getElementById('topLiveLabel').lastChild.textContent=' جلسه زنده';setMissionRunControls('running');
  for(const agent of payload.customAgents||[])if(!agentRuntimeState.has(agent.id))agentRuntimeState.set(agent.id,{id:agent.id,name:agent.name,role:agent.role,initial:String(agent.name||'?').slice(0,1),cls:'custom-agent-avatar',status:'در صف',statusCls:'',custom:true});
 }
 if(event.type==='run_resumed'){runClockActive=true;document.getElementById('omniRunState').textContent='ادامه کار';document.getElementById('projectStageState').textContent='ادامه کار';document.getElementById('topLiveLabel').lastChild.textContent=' جلسه زنده';setMissionRunControls('running');}
 if(event.type==='agent_started'){
  updateMissionProgress(payload.stageIndex||1,payload.totalStages||5);let agent=agentRuntimeState.get(payload.agentId);
  if(!agent){const saved=agents.find(item=>item.id===payload.agentId);agent={id:payload.agentId,name:payload.agentName||saved?.name||payload.agentId,role:payload.role||saved?.role||'ایجنت تخصصی',initial:String(payload.agentName||saved?.name||'?').slice(0,1),cls:'custom-agent-avatar',status:'در حال فعالیت',statusCls:'active-status',custom:true};agentRuntimeState.set(payload.agentId,agent);}
  else{agent.status='در حال فعالیت';agent.statusCls='active-status';if(payload.role)agent.role=payload.role;}
 }
 if(event.type==='agent_completed'){updateMissionProgress(payload.stageIndex||1,payload.totalStages||5);const agent=agentRuntimeState.get(payload.agentId);if(agent){agent.status='مرحله تکمیل شد';agent.statusCls='done-status';}}
 if(event.type==='run_paused'){runClockActive=false;document.getElementById('projectStageState').textContent='متوقف';document.getElementById('topLiveLabel').lastChild.textContent=' کار متوقف';document.getElementById('omniRunState').textContent='متوقف؛ قابل ادامه';workspaceResume.disabled=false;setMissionRunControls('paused');}
 if(event.type==='synthesis_started'){const coordinator=agentRuntimeState.get('orchestrator');if(coordinator){coordinator.status='در حال جمع‌بندی';coordinator.statusCls='active-status';}}
 if (['run_completed', 'run_paused', 'run_cancelled'].includes(event.type)) {
   let preferences = {};
   try { preferences = JSON.parse(localStorage.getItem('tom-ui-settings') || '{}') || {}; } catch {}
   if (preferences.runNotifications !== false) {
     const labels = { run_completed: 'مأموریت تکمیل شد.', run_paused: 'مأموریت متوقف شد.', run_cancelled: 'مأموریت لغو شد.' };
     showToast(labels[event.type]);
   }
 }
 if(event.type==='run_completed'){runClockActive=false;updateMissionProgress(100,100);document.getElementById('projectStageState').textContent='تکمیل شد';document.getElementById('topLiveLabel').lastChild.textContent=' کار تکمیل شد';const coordinator=agentRuntimeState.get('orchestrator');if(coordinator){coordinator.status='تکمیل شد';coordinator.statusCls='done-status';}document.getElementById('omniRunState').textContent='تکمیل شد';workspaceResume.disabled=true;setMissionRunControls('completed');}
 if(event.type==='run_cancelled'){runClockActive=false;document.getElementById('projectStageState').textContent='لغو شد';document.getElementById('topLiveLabel').lastChild.textContent=' مأموریت لغو شد';document.getElementById('omniRunState').textContent='لغو شد';workspaceResume.disabled=true;setMissionRunControls('cancelled');}
 liveEvents.push(event);messageTotal=liveEvents.length;document.getElementById('messageCount').textContent=toPersianDigits(messageTotal);addLiveEvent(event);renderLiveAgents();
 if(['run_paused','run_completed','run_cancelled'].includes(event.type)){refreshWorkspaceRuns(activeRunId).catch(error=>showToast('به‌روزرسانی مأموریت‌ها ناموفق بود: '+(error.message||'unknown')));refreshActivityRunHistory().catch(()=>{});}
}

async function refreshWorkspaceProjects(selectId = activeProjectId) {
 const response = await window.councilCompanion.listWorkspaceProjects();
 if (!response?.ok) throw new Error(response?.error || 'workspace_projects_failed');
 const projects = response.projects || [];
 workspaceProjectSelect.innerHTML = '';
 for (const project of projects) {
  const option = document.createElement('option');
  option.value = project.id; option.textContent = project.name; workspaceProjectSelect.append(option);
 }
 if (!projects.length) throw new Error('workspace_project_list_empty');
 activeProjectId = projects.some(project => project.id === selectId) ? selectId : projects[0].id;
 workspaceProjectSelect.value = activeProjectId;
 const label = document.querySelector('.session-id strong');
 if (label) label.textContent = projects.find(project => project.id === activeProjectId)?.name || activeProjectId;
}
workspaceProjectSelect.addEventListener('change', async () => {
 activeProjectId = workspaceProjectSelect.value || 'default';
 activeRunId = null; resetLiveRun(); workspaceMemory.hidden = true; setMissionRunControls('idle'); setMissionRunControls('idle');
 await refreshWorkspaceRuns();
});
document.getElementById('workspaceCreateProject').addEventListener('click',()=>{const panel=document.getElementById('projectCreatePanel');if(!panel)return;panel.hidden=!panel.hidden;if(!panel.hidden)document.getElementById('newProjectName')?.focus();});
async function refreshWorkspaceRuns(selectRunId = null) {
  if (!window.councilCompanion?.listWorkspaceRuns) return;
  const response = await window.councilCompanion.listWorkspaceRuns(activeProjectId);
  if (!response?.ok) return;
  const runs = response.runs || [];
  workspaceRunSelect.innerHTML = '';
  if (!runs.length) {
    const option = document.createElement('option'); option.value = ''; option.textContent = 'هنوز کاری ثبت نشده است'; workspaceRunSelect.append(option);
    workspaceResume.disabled = true;
    return;
  }
  for (const run of runs) {
    const option = document.createElement('option');
    option.value = run.id;
    option.textContent = (run.status === 'completed' ? '✓ ' : run.status === 'paused' ? 'Ⅱ ' : '◷ ') + String(run.task || '').slice(0, 90);
    workspaceRunSelect.append(option);
  }
  const chosen = selectRunId || activeRunId || runs[0].id;
  workspaceRunSelect.value = chosen;
  await loadWorkspaceRun(chosen);
  refreshActivityRunHistory().catch(() => {});
}
async function loadWorkspaceRun(runId) {
  if (!runId || !window.councilCompanion?.getWorkspaceRun) return;
  const response = await window.councilCompanion.getWorkspaceRun(runId, activeProjectId);
  if (!response?.ok || !response.run) return;
  const run = response.run;
  activeRunId = run.id;
  resetLiveRun();
  const events = await window.councilCompanion.getWorkspaceEvents(run.id, activeProjectId);
  if (events?.ok) for (const event of events.events || []) applyCouncilEvent(event);
  if (run.status === 'paused') {
    document.getElementById('omniRunState').textContent = 'متوقف؛ قابل ادامه';
    workspaceResume.disabled = false;
  } else if (run.status === 'completed') {
    document.getElementById('omniRunState').textContent = 'تکمیل شد';
    workspaceResume.disabled = true;
  } else {
    document.getElementById('omniRunState').textContent = run.status === 'running' ? 'در حال اجرا' : 'آماده';
    workspaceResume.disabled = run.status === 'running';
  }
  const providerSelect = document.getElementById('agentProvider');
  const savedProvider = run.provider === 'opencode-free' ? 'opencode-local' : run.provider;
  providerSelect.value = [...providerSelect.options].some(option => option.value === savedProvider) ? savedProvider : 'opencode-local';
  if (run.provider === 'ollama') {
    if (ollamaConfigured) {
      await loadOllamaModels();
      if ([...ollamaModelsSelect.options].some(option => option.value === run.model)) ollamaModelsSelect.value = run.model;
    }
  } else if (run.model) {
    const exists = [...omniModel.options].some(option => option.value === run.model);
    if (exists) omniModel.value = run.model;
  }
  updateCouncilAvailability();
}
async function refreshOmniModels() {
  if (!window.councilCompanion?.listOmniRouteModels) return;
  const button = document.getElementById('omniRefreshModels');
  button.disabled = true; button.textContent = 'در حال دریافت…';
  try {
    const response = await window.councilCompanion.listOmniRouteModels();
    if (!response?.ok) throw new Error(response?.error || 'omniroute_models_failed');
    const current = localStorage.getItem('council-omni-model') || omniModel.value || 'auto';
    const models = response.result?.models || [];
    omniModel.innerHTML = '';
    const auto = document.createElement('option'); auto.value = 'auto'; auto.textContent = 'auto (انتخاب خودکار)'; omniModel.append(auto);
    for (const model of models) {
      const option = document.createElement('option'); option.value = model.id; option.textContent = model.id; omniModel.append(option);
    }
    omniModel.value = [...omniModel.options].some(option => option.value === current) ? current : (models[0]?.id || 'auto');
    omniModel.disabled = false;
    localStorage.setItem('council-omni-model', omniModel.value);
    omniModelHint.textContent = toPersianDigits(models.length) + ' مدل از OmniRoute دریافت شد.';
    showToast('فهرست مدل‌های OmniRoute به‌روز شد.');
  } catch (error) {
    omniModelHint.textContent = error.message || 'خطا در دریافت مدل‌ها';
    showToast('دریافت مدل‌ها ناموفق بود: ' + (error.message || 'unknown'));
  } finally { button.disabled = !omniConfigured; button.textContent = 'بارگذاری مدل‌ها'; }
}
async function loadOpenCodeLocalModels() {
  const hint = document.getElementById('omniModelHint');
  const current = localStorage.getItem('tom-default-task-model') || '';
  try {
    const response = await window.councilCompanion.listOpenCodeLocalModels();
    if (!response?.ok) throw new Error(response?.error || 'opencode_cli_not_found');
    const models = response.result.models || [];
    omniModel.innerHTML = '';
    const configured = document.createElement('option'); configured.value = ''; configured.textContent = 'مدل پیش‌فرض OpenCode'; omniModel.append(configured);
    for (const model of models) { const option = document.createElement('option'); option.value = model.id; option.textContent = model.name || model.id; omniModel.append(option); }
    const migratedModel = current === 'deepseek-v4.1-flash-free' ? '' : current;
    omniModel.value = [...omniModel.options].some(x => x.value === migratedModel) ? migratedModel : '';
    openCodeLocalReady = models.length > 0;
    hint.textContent = models.length
      ? toPersianDigits(models.length) + ' مدل از تنظیمات OpenCode شناسایی شد. حساب‌ها داخل خود OpenCode مدیریت می‌شوند.'
      : 'OpenCode نصب است، اما مدلی برای پروژه فعلی پیدا نشد. در OpenCode وارد حساب شو و مدل را فعال کن.';
  } catch (error) {
    openCodeLocalReady = false;
    omniModel.innerHTML = '<option value="">مدل OpenCode در دسترس نیست</option>';
    hint.textContent = 'OpenCode محلی آماده نیست: ' + (error.message || 'CLI not found');
  }
  restoreMissionDefaults();
  updateCouncilAvailability();
}
async function loadOmniStatus() {
  if (!window.councilCompanion?.getOmniRouteStatus) { setOmniStatus(false, 'فقط نسخه دسکتاپ'); return; }
  const response = await window.councilCompanion.getOmniRouteStatus();
  if (!response?.ok) { setOmniStatus(false, 'وضعیت نامشخص'); return; }
  setOmniStatus(response.result.configured && response.result.secureStorage, response.result.configured ? 'کلید ذخیره شده' : 'نیازمند کلید');
  if (response.result.model && !localStorage.getItem('council-omni-model')) localStorage.setItem('council-omni-model', response.result.model);
  if (response.result.configured && response.result.secureStorage) await refreshOmniModels();
}
omniSetup.addEventListener('submit', async event => {
  event.preventDefault();
  const key = omniApiKey.value.trim();
  if (!key) { omniApiKey.focus(); return; }
  const button = document.getElementById('omniSaveKey');
  button.disabled = true; button.textContent = 'در حال ذخیره…';
  try {
    const response = await window.councilCompanion.saveOmniRouteKey({ apiKey: key, model: omniModel.value || 'auto' });
    if (!response?.ok) throw new Error(response?.error || 'omniroute_key_save_failed');
    omniApiKey.value = '';
    setOmniStatus(true, 'کلید رمزگذاری شد');
    await refreshOmniModels();
    showToast('کلید OmniRoute در حافظه امن ذخیره شد.');
  } catch (error) {
    showToast('اتصال OmniRoute انجام نشد: ' + (error.message || 'unknown'));
  } finally { button.disabled = false; button.textContent = 'ذخیره امن و اتصال'; }
});
omniModel.addEventListener('change',()=>{try{localStorage.setItem('council-omni-model',omniModel.value);localStorage.setItem('council-opencode-free-model',omniModel.value);localStorage.setItem('tom-default-task-model',omniModel.value);localStorage.setItem('tom-default-task-provider',document.getElementById('agentProvider').value);}catch{}});
document.getElementById('agentProvider')?.addEventListener('change',()=>{try{localStorage.setItem('tom-default-task-provider',document.getElementById('agentProvider').value);}catch{}updateCouncilAvailability();});
document.getElementById('omniRefreshModels').addEventListener('click', refreshOmniModels);
document.getElementById('workspaceStart').addEventListener('click', async event => {
  event.preventDefault();
  const task = workspacePrompt.value.trim();
  if (!task) { workspacePrompt.focus(); showToast('ابتدا هدف کار را بنویسید.'); return; }
  const button = document.getElementById('workspaceStart');
  button.disabled = true; button.textContent = 'در حال اجرای شورا…';
  resetLiveRun();
  document.getElementById('omniRunState').textContent = 'در حال اجرا';
  try {
    const response = await window.councilCompanion.runCouncilTask({ task, ...selectedCouncilSettings(), projectId: activeProjectId, agents: getSelectedMissionAgents() });
    if (!response?.ok) throw new Error(response?.error || 'council_run_failed');
    activeRunId = response.result.id;
    const appliedSkills = Array.isArray(response.result.selectedSkills) ? response.result.selectedSkills.map(skill => skill.name).filter(Boolean) : [];
    workspacePrompt.value = '';
    await refreshWorkspaceRuns(activeRunId);
    showToast((response.result?.status==='paused'?'مأموریت متوقف شد و بعداً قابل ادامه است.':response.result?.status==='cancelled'?'مأموریت لغو شد.':'مأموریت تکمیل شد و حافظه پروژه ذخیره شد.') + (appliedSkills.length ? ' مهارت‌ها: ' + appliedSkills.join('، ') : ''));
  } catch (error) {
    showToast('اجرای شورا متوقف شد: ' + (error.message || 'unknown'));
    await refreshWorkspaceRuns(activeRunId);
  } finally { updateCouncilAvailability(); button.textContent = 'شروع کار با شورا'; }
});
document.getElementById('workspaceComposer').addEventListener('submit', event => { event.preventDefault(); document.getElementById('workspaceStart').click(); });
workspaceResume.addEventListener('click', async () => {
  const runId = workspaceRunSelect.value;
  if (!runId) return;
  const button = workspaceResume;
  button.disabled = true; button.textContent = 'در حال ادامه…';
  try {
    const response = await window.councilCompanion.resumeCouncilTask({ runId, ...selectedCouncilSettings(), projectId: activeProjectId });
    if (!response?.ok) throw new Error(response?.error || 'council_resume_failed');
    await refreshWorkspaceRuns(runId);
    showToast('کار با مدل انتخاب‌شده ادامه یافت.');
  } catch (error) {
    showToast('ادامه کار ناموفق بود: ' + (error.message || 'unknown'));
    await refreshWorkspaceRuns(runId);
  } finally { button.disabled = false; button.textContent = 'ادامه با مدل فعال'; }
});
workspaceRunSelect.addEventListener('change', () => loadWorkspaceRun(workspaceRunSelect.value));
document.getElementById('workspaceMemoryBtn').addEventListener('click',async()=>{
 if(!workspaceMemory.hidden){workspaceMemory.hidden=true;return;}
 const response=await window.councilCompanion.getWorkspaceMemory(activeProjectId);if(!response?.ok){showToast('خواندن حافظه پروژه ناموفق بود.');return;}
 workspaceMemory.innerHTML='<div class="workspace-memory-editor"><label for="workspaceMemoryEditor">حافظه پروژه</label><textarea id="workspaceMemoryEditor" rows="12" maxlength="100000"></textarea><div class="workspace-memory-actions"><span id="workspaceMemoryStatus">این متن فقط در همین پروژه ذخیره می‌شود.</span><button type="button" id="saveWorkspaceMemory" class="omni-secondary">ذخیره حافظه</button><button type="button" id="closeWorkspaceMemory" class="omni-secondary">بستن</button></div></div>';
 document.getElementById('workspaceMemoryEditor').value=response.memory||'';workspaceMemory.hidden=false;
 document.getElementById('saveWorkspaceMemory').addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;try{const saved=await window.councilCompanion.saveWorkspaceMemory({projectId:activeProjectId,memory:document.getElementById('workspaceMemoryEditor').value});if(!saved?.ok)throw new Error(saved?.error||'workspace_memory_save_failed');document.getElementById('workspaceMemoryStatus').textContent='حافظه ذخیره شد.';showToast('حافظه پروژه ذخیره شد.');}catch(error){document.getElementById('workspaceMemoryStatus').textContent='ذخیره ناموفق بود: '+(error.message||'unknown');}finally{button.disabled=false;}});
 document.getElementById('closeWorkspaceMemory').addEventListener('click',()=>{workspaceMemory.hidden=true;});
});
if (window.councilCompanion?.onCouncilEvent) {
  window.councilCompanion.onCouncilEvent(event => {
    if (event.runId !== activeRunId && event.type !== 'run_created') return;
    applyCouncilEvent(event);
    if (event.type === 'run_created') activeRunId = event.runId;
    if (event.type === 'run_completed' || event.type === 'run_paused' || event.type === 'run_cancelled') refreshWorkspaceRuns(activeRunId);
  });
}

/* Direct chat sessions and workspace navigation */
let selectedChatAgentId = 'tom';
let selectedChatSessionId = null;

function createChatId() {
  return 'chat-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function loadDirectChatSessions() {
  try {
    const saved = JSON.parse(localStorage.getItem('tom-direct-chat-sessions') || 'null');
    if (Array.isArray(saved)) {
      return saved.filter(item => item && typeof item.id === 'string' && typeof item.agentId === 'string' && Array.isArray(item.messages))
        .map(item => ({
          id: item.id,
          agentId: item.agentId,
          title: String(item.title || 'گفتگوی جدید').slice(0, 72),
          createdAt: Number(item.createdAt || Date.now()),
          updatedAt: Number(item.updatedAt || item.createdAt || Date.now()),
          messages: item.messages.slice(-40).filter(message => message && ['user', 'assistant'].includes(message.role))
            .map(message => ({
              role: message.role,
              content: String(message.content || '').slice(0, 4500),
              createdAt: Number(message.createdAt || Date.now()),
              model: String(message.model || '').slice(0, 180),
              mode: String(message.mode || ''),
              toolCalls: Array.isArray(message.toolCalls) ? message.toolCalls.slice(0, 8) : []
            }))
        }));
    }
  } catch {}
  // One-time migration from the previous one-thread-per-agent format.
  try {
    const legacy = JSON.parse(localStorage.getItem('tom-direct-chat-history') || '{}') || {};
    return Object.entries(legacy).filter(([, messages]) => Array.isArray(messages) && messages.length)
      .map(([agentId, messages]) => ({
        id: createChatId(), agentId, title: String(messages.find(item => item.role === 'user')?.content || 'گفتگوی قبلی').slice(0, 72),
        createdAt: Number(messages[0]?.createdAt || Date.now()),
        updatedAt: Number(messages[messages.length - 1]?.createdAt || Date.now()),
        messages: messages.slice(-80)
      }));
  } catch { return []; }
}

let directChatSessions = loadDirectChatSessions();

function saveDirectChatSessions() {
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem('tom-ui-settings') || '{}') || {}; } catch {}
  if (settings.saveHistory === false) return;
  try {
    const compact = [...directChatSessions]
      .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))
      .slice(0, 20)
      .map(session => ({
        ...session,
        messages: session.messages.slice(-40).map(message => ({
          ...message,
          content: String(message.content || '').slice(0, 4500)
        }))
      }));
    directChatSessions = compact;
    localStorage.setItem('tom-direct-chat-sessions', JSON.stringify(compact));
    localStorage.removeItem('tom-direct-chat-history');
  } catch { showToast('ذخیره گفتگوها در این دستگاه ممکن نشد.'); }
  renderRecentChats();
}

function sessionsForAgent(agentId) {
  return directChatSessions.filter(session => session.agentId === agentId)
    .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
}

function getActiveChatSession(create = false) {
  const rows = sessionsForAgent(selectedChatAgentId);
  let active = rows.find(session => session.id === selectedChatSessionId);
  if (!active && rows.length) {
    active = rows[0];
    selectedChatSessionId = active.id;
  }
  if (!active && create) {
    const now = Date.now();
    active = {
      id: createChatId(),
      agentId: selectedChatAgentId,
      title: 'گفتگوی جدید',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
    directChatSessions.unshift(active);
    selectedChatSessionId = active.id;
  }
  return active || null;
}

function createChatSession(agentId = selectedChatAgentId) {
  selectedChatAgentId = agentId;
  const now = Date.now();
  const session = {
    id: createChatId(),
    agentId,
    title: 'گفتگوی جدید',
    createdAt: now,
    updatedAt: now,
    messages: []
  };
  directChatSessions.unshift(session);
  selectedChatSessionId = session.id;
  saveDirectChatSessions();
  renderDirectChat();
  document.getElementById('directChatPrompt')?.focus();
  return session;
}

function activateChatSession(sessionId) {
  const session = directChatSessions.find(item => item.id === sessionId);
  if (!session) return;
  selectedChatAgentId = session.agentId;
  selectedChatSessionId = session.id;
  renderAgents();
  renderDirectChat();
}

function selectChatAgent(agentId) {
  selectedChatAgentId = agentId;
  selectedChatSessionId = sessionsForAgent(agentId)[0]?.id || null;
  renderAgents();
  renderCharacterPicker();
  renderDirectChat();
}

function selectedDirectAgent() {
  return agents.find(agent => agent.id === selectedChatAgentId) || agents[0];
}

function renderRecentChats() {
  const list = document.getElementById('recentChatsList');
  if (!list) return;
  const rows = directChatSessions
    .filter(session => session.messages.length)
    .map(session => ({
      session,
      agent: agents.find(agent => agent.id === session.agentId),
      latest: [...session.messages].reverse().find(item => item.role === 'user') || session.messages[session.messages.length - 1]
    }))
    .filter(item => item.agent)
    .sort((a, b) => Number(b.session.updatedAt) - Number(a.session.updatedAt))
    .slice(0, 16);
  list.innerHTML = '';
  if (!rows.length) {
    list.innerHTML = '<div class="recent-chat-empty">هنوز گفتگویی ثبت نشده است.</div>';
    return;
  }
  for (const row of rows) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'recent-chat-item' + (row.session.id === selectedChatSessionId ? ' active' : '');
    button.dataset.chatSession = row.session.id;
    const title = document.createElement('strong');
    title.textContent = row.session.title || row.agent.name;
    const preview = document.createElement('span');
    preview.textContent = row.agent.name + ' · ' + String(row.latest?.content || 'گفتگوی قبلی').replace(/\s+/g, ' ').slice(0, 46);
    const count = document.createElement('small');
    count.textContent = String(row.session.messages.length);
    button.append(title, preview, count);
    button.addEventListener('click', () => {
      activateChatSession(row.session.id);
      document.querySelector('[data-tab="chat"]')?.click();
    });
    list.append(button);
  }
}

function chatModeLabel(mode) {
  return ({ agent: 'Agent', ask: 'Ask', plan: 'Plan', debug: 'Debug' })[mode] || 'Agent';
}

function renderDirectChat() {
  const agent = selectedDirectAgent();
  if (!agent) return;
  const session = getActiveChatSession(false);
  document.getElementById('directChatTitle').innerHTML = agent.main ? 'Tom <span class="chat-main-badge">ایجنت اصلی</span>' : escapeHtml(agent.name);
  document.getElementById('directChatSubtitle').textContent = session?.title && session.title !== 'گفتگوی جدید'
    ? session.title
    : agent.main ? 'ایجنت اصلی؛ چت، بررسی، برنامه‌ریزی و ابزارهای امن در یک محیط.' : agent.custom ? 'گفتگوی مستقل با ایجنت سفارشی؛ بدون دسترسی مستقیم به ویندوز.' : 'گفتگوی تخصصی با عضو داخلی شورا؛ بدون دسترسی مستقیم به ویندوز.';
  const list = document.getElementById('directChatMessages');
  const history = session?.messages || [];
  list.innerHTML = history.length ? history.map(item => {
    const mode = item.mode ? '<span class="chat-message-mode">' + escapeHtml(chatModeLabel(item.mode)) + '</span>' : '';
    const model = item.model ? '<span class="chat-message-model">' + escapeHtml(item.model) + '</span>' : '';
    const skillTrace = Array.isArray(item.skills) && item.skills.length ? '<div class="chat-skill-trace">' + item.skills.map(skill => '<span>' + escapeHtml(skill.name || skill.id) + '</span>').join('') + '</div>' : '';
    const toolCalls = Array.isArray(item.toolCalls) && item.toolCalls.length
      ? '<div class="chat-tool-trace">' + item.toolCalls.map(call => {
          const status = call.status === 'failed' ? 'خطا' : call.status === 'denied' ? 'رد شد' : call.status === 'pending_approval' ? 'در انتظار تأیید' : 'اجرا شد';
          return '<span class="chat-tool-chip">' + escapeHtml(call.name) + ' · ' + status + '</span>';
        }).join('') + '</div>' : '';
    return '<article class="direct-chat-message ' + (item.role === 'user' ? 'from-user' : 'from-agent') + '">' +
      '<div class="chat-message-head"><strong>' + (item.role === 'user' ? 'شما' : escapeHtml(agent.name)) + '</strong><div>' + mode + model + '</div></div>' +
      '<p>' + escapeHtml(item.content).replace(/\r?\n/g, '<br>') + '</p>' + skillTrace + toolCalls + '</article>';
  }).join('') : '<div class="direct-chat-empty">برای شروع، پیام خود را بنویسید یا یک میانبر را انتخاب کنید.</div>';
  list.scrollTop = list.scrollHeight;
  renderAgents();
  renderRecentChats();
}

async function loadDirectChatModels() {
  const provider = document.getElementById('chatProvider').value;
  const select = document.getElementById('chatModel');
  const current = select.value;
  const status = document.getElementById('directChatStatus');
  select.disabled = true;
  status.textContent = 'در حال بررسی اتصال و مدل‌ها…';
  try {
    let models = [];
    let defaultLabel = '';
    if (provider === 'opencode-local') {
      const result = await window.councilCompanion.listOpenCodeLocalModels();
      if (!result?.ok) throw new Error(result?.error || 'opencode_cli_not_found');
      models = result.result.models || [];
      defaultLabel = 'مدل پیش‌فرض تنظیم‌شده در OpenCode';
    } else if (provider.startsWith('agent-cli:')) {
      defaultLabel = 'مدل پیش‌فرض ایجنت نصب‌شده';
    } else if (provider === 'gemini') {
      defaultLabel = 'مدل پیش‌فرض Google Gemini';
    } else if (provider === 'omniroute') {
      const result = await window.councilCompanion.listOmniRouteModels();
      if (!result?.ok) throw new Error(result?.error || 'omniroute_models_failed');
      models = result.result.models || [];
      defaultLabel = 'auto (انتخاب در OmniRoute)';
    } else if (provider === 'ollama') {
      const result = await window.councilCompanion.listOllamaModels();
      if (!result?.ok) throw new Error(result?.error || 'ollama_models_failed');
      models = result.result.models || [];
    } else if (provider.startsWith('local:')) {
      const id = provider.slice('local:'.length);
      const discovered = localAiDiscoveryState?.providers?.find(item => item.id === id);
      if (!discovered) throw new Error('local_provider_not_detected:' + id);
      models = discovered.models || [];
    }
    setModelOptions(select, models, defaultLabel);
    if (!select.options.length) throw new Error('no_models_available');
    const preferred=window.__tomPreferredChatModel||current;
    if([...select.options].some(option=>option.value===preferred))select.value=preferred;
    status.textContent = defaultLabel && !models.length
      ? 'اتصال ایجنت آماده است؛ مدل از تنظیمات خود ایجنت می‌آید.'
      : models.length + ' مدل شناسایی شد';
  } catch (error) {
    select.innerHTML = '<option value="">مدل در دسترس نیست</option>';
    status.textContent = 'اتصال آماده نیست: ' + (error.message || 'unknown_error');
  } finally { select.disabled = false; }
}
async function handleChatSlashCommand(text) {
  const [command] = String(text || '').trim().split(/\s+/);
  const cmd = command.toLowerCase();
  const session = getActiveChatSession(true);
  const history = session.messages;
  const respond = message => {
    history.push({ role: 'assistant', content: message, createdAt: Date.now(), mode: 'ask' });
    session.updatedAt = Date.now();
    saveDirectChatSessions();
    renderDirectChat();
    showToast('دستور محلی اجرا شد.');
  };
  if (cmd === '/help') {
    respond('دستورهای محلی:\n/help راهنما\n/clear پاک‌کردن گفتگوی فعلی\n/scan اسکن Providerها و ایجنت‌های نصب‌شده\n/models تازه‌سازی فهرست مدل‌ها\n/mission رفتن به فضای مأموریت‌ها\n/settings باز کردن تنظیمات');
    return true;
  }
  if (cmd === '/clear') {
    if (!window.confirm('فقط این گفتگوی فعلی پاک شود؟')) return true;
    session.messages = [];
    session.title = 'گفتگوی جدید';
    session.updatedAt = Date.now();
    saveDirectChatSessions();
    renderDirectChat();
    showToast('گفتگوی فعلی پاک شد.');
    return true;
  }
  if (cmd === '/scan') {
    document.querySelector('[data-tab="tools"]')?.click();
    await scanLocalAiEnvironment();
    respond('اسکن محیط کامل شد. نتیجه در بخش ابزارها نمایش داده می‌شود.');
    return true;
  }
  if (cmd === '/models') {
    await loadDirectChatModels();
    respond('فهرست مدل‌های سرویس انتخاب‌شده به‌روزرسانی شد.');
    return true;
  }
  if (cmd === '/mission') {
    document.querySelector('[data-tab="projects"]')?.click();
    document.getElementById('workspacePrompt')?.focus();
    showToast('فضای مأموریت باز شد.');
    return true;
  }
  if (cmd === '/settings') {
    document.querySelector('[data-tab="settings"]')?.click();
    showToast('تنظیمات باز شد.');
    return true;
  }
  return false;
}

async function sendDirectChatMessage(event) {
  event.preventDefault();
  const input = document.getElementById('directChatPrompt');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  if (text.startsWith('/')) {
    input.value = '';
    try {
      const handled = await handleChatSlashCommand(text);
      if (!handled) { input.value = text; showToast('این دستور شناخته نشد. /help را بنویسید.'); }
    } catch (error) { showToast('اجرای دستور ناموفق بود: ' + (error.message || 'unknown')); }
    return;
  }
  const agent = selectedDirectAgent();
  if (!agent) return;
  const session = getActiveChatSession(true);
  const history = session.messages;
  const mode = document.getElementById('chatMode').value || 'agent';
  const provider = document.getElementById('chatProvider').value;
  const model = document.getElementById('chatModel').value;
  history.push({ role: 'user', content: text, createdAt: Date.now(), mode });
  session.updatedAt = Date.now();
  if (session.title === 'گفتگوی جدید') session.title = text.replace(/\s+/g, ' ').slice(0, 64);
  input.value = '';
  saveDirectChatSessions();
  renderDirectChat();
  const send = document.getElementById('directChatSend');
  const status = document.getElementById('directChatStatus');
  send.disabled = true;
  status.textContent = 'در حال دریافت پاسخ…';
  try {
    const response = await window.councilCompanion.sendAssistantMessage({
      provider,
      model,
      mode,
      agent: { id: agent.id, name: agent.name, role: agent.role, primary: Boolean(agent.main) },
      availableAgents: agents.filter(item => item.custom).map(({ id, name, role }) => ({ id, name, role })),
      personalInstructions: localStorage.getItem('tom-personal-instructions') || '',
      messages: history.slice(-40).map(item => ({ role: item.role, content: item.content }))
    });
    if (!response?.ok) throw new Error(response?.error || 'assistant_chat_failed');
    const toolCalls = Array.isArray(response.result?.toolCalls) ? response.result.toolCalls : [];
    const skills = Array.isArray(response.result?.skills) ? response.result.skills : [];
    history.push({
      role: 'assistant',
      content: response.result?.text || 'پاسخ خالی بود.',
      createdAt: Date.now(),
      model: response.result?.model || model,
      mode,
      skills,
      toolCalls
    });
    const toolSummary = toolCalls.length ? ' · ابزارها: ' + [...new Set(toolCalls.map(item => item.name))].join('، ') : '';
    const skillSummary = skills.length ? ' · مهارت‌ها: ' + skills.map(item => item.name).join('، ') : '';
    status.textContent = 'پاسخ دریافت شد · ' + (response.result?.model || model || 'مدل پیش‌فرض') + skillSummary + toolSummary;
  } catch (error) {
    const message = error.message || 'unknown_error';
    const friendly = message === 'agent_provider_rate_limited' ? 'سرویس مدل محدودیت درخواست اعمال کرد. حساب یا سهمیه Provider را بررسی کن.' :
      message === 'agent_provider_auth_required' ? 'ورود به Provider کامل نیست. در برنامه همان ایجنت وارد حساب شو.' :
      message === 'opencode_cli_not_found' ? 'OpenCode CLI نصب نیست یا در PATH پیدا نشد.' :
      message.includes('429') || message.toLowerCase().includes('rate') ? 'سرویس مدل درخواست را با محدودیت 429 رد کرد.' : message;
    history.push({ role: 'assistant', content: 'خطا در پاسخ سرویس: ' + friendly, createdAt: Date.now(), mode, error: true });
    status.textContent = 'ارسال ناموفق: ' + friendly;
  } finally {
    session.updatedAt = Date.now();
    saveDirectChatSessions();
    renderDirectChat();
    send.disabled = false;
    input.focus();
  }
}
function createCustomAgent() {
  const panel = document.getElementById('agentCreatePanel');
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (!panel.hidden) document.getElementById('newAgentName')?.focus();
}

function setupCommandPalette() {
  const trigger = document.getElementById('commandPaletteButton');
  if (!trigger || document.getElementById('tomCommandPalette')) return;
  const overlay = document.createElement('div');
  overlay.id = 'tomCommandPalette';
  overlay.className = 'command-palette-overlay';
  overlay.hidden = true;
  overlay.innerHTML = '<section class="command-palette" role="dialog" aria-modal="true" aria-labelledby="commandPaletteTitle"><div class="command-palette-head"><div><span class="eyebrow">TOM COMMAND CENTER</span><strong id="commandPaletteTitle">چه کاری انجام دهیم؟</strong></div><kbd>ESC</kbd></div><label class="command-palette-search"><span aria-hidden="true">⌕</span><input id="commandPaletteSearch" type="search" autocomplete="off" placeholder="جست‌وجوی بخش، ابزار یا دستور…"></label><div class="command-palette-group">پیشنهادها</div><div id="commandPaletteResults" class="command-palette-results"></div><div class="command-palette-footer"><span>↑ ↓ انتخاب</span><span>Enter اجرا</span><span>Ctrl K بستن</span></div></section>';
  document.body.append(overlay);
  const search = overlay.querySelector('#commandPaletteSearch');
  const results = overlay.querySelector('#commandPaletteResults');
  let activeIndex = 0;
  let visibleCommands = [];
  let returnFocus = null;
  const commands = [
    { id: 'chat', title: 'رفتن به چت', detail: 'گفتگوی مستقیم با Tom', group: 'ناوبری', keywords: 'chat گفتگو tom', run: () => document.querySelector('[data-tab="chat"]')?.click() },
    { id: 'new-chat', title: 'گفتگوی جدید', detail: 'ساخت جلسه مستقل برای ایجنت انتخاب‌شده', group: 'چت', keywords: 'new chat جلسه', run: () => { document.querySelector('[data-tab="chat"]')?.click(); createChatSession(selectedChatAgentId); } },
    { id: 'new-mission', title: 'مأموریت جدید', detail: 'شروع یک کار چندمرحله‌ای با شورا', group: 'پروژه‌ها', keywords: 'new mission task council', run: () => { document.querySelector('[data-tab="projects"]')?.click(); document.getElementById('workspacePrompt')?.focus(); } },
    { id: 'agents', title: 'مدیریت ایجنت‌ها', detail: 'ساخت و انتخاب ایجنت تخصصی', group: 'ناوبری', keywords: 'agents team', run: () => document.querySelector('[data-tab="agents"]')?.click() },
    { id: 'projects', title: 'پروژه و مأموریت‌ها', detail: 'اجرای کار چندمرحله‌ای', group: 'ناوبری', keywords: 'projects mission task', run: () => { document.querySelector('[data-tab="projects"]')?.click(); document.getElementById('workspacePrompt')?.focus(); } },
    { id: 'activity', title: 'فعالیت و تأییدها', detail: 'رویدادها و عملیات منتظر تأیید', group: 'ناوبری', keywords: 'activity approvals', run: () => document.querySelector('[data-tab="activity"]')?.click() },
    { id: 'models', title: 'مدیریت مدل‌ها', detail: 'مدل‌ها، OpenCode و Providerها', group: 'تنظیمات', keywords: 'models providers opencode', run: () => { document.querySelector('[data-tab="settings"]')?.click(); document.querySelector('[data-settings-tab="models"]')?.click(); } },
    { id: 'connections', title: 'اتصال برنامه‌ها', detail: 'MCP، GitHub، Notion و سرویس‌های دیگر', group: 'تنظیمات', keywords: 'connections mcp github notion apps', run: () => { document.querySelector('[data-tab="settings"]')?.click(); document.querySelector('[data-settings-tab="connections"]')?.click(); } },
    { id: 'local-scan', title: 'اسکن Providerها و ایجنت‌ها', detail: 'شناسایی سرویس‌های محلی و ابزارهای نصب‌شده', group: 'ابزارها', keywords: 'scan local ai jarvis', run: async () => { document.querySelector('[data-tab="tools"]')?.click(); await scanLocalAiEnvironment(); } },
    { id: 'opencode-test', title: 'آزمون واقعی OpenCode', detail: 'ارسال یک پیام آزمایشی به مدل', group: 'ابزارها', keywords: 'test connection opencode', run: async () => { document.querySelector('[data-tab="tools"]')?.click(); document.getElementById('localAiTestOpenCodeButton')?.click(); } },
    { id: 'settings', title: 'تنظیمات', detail: 'ظاهر، رفتار، داده و حریم خصوصی', group: 'ناوبری', keywords: 'settings preferences', run: () => document.querySelector('[data-tab="settings"]')?.click() },
    { id: 'tools', title: 'ابزارهای محلی', detail: 'Jarvis، ابزارهای ویندوز و Trading Room', group: 'ناوبری', keywords: 'tools windows trading', run: () => document.querySelector('[data-tab="tools"]')?.click() }
  ];
  const close = () => {
    overlay.hidden = true;
    search.value = '';
    returnFocus?.focus?.();
  };
  const execute = async command => {
    close();
    try { await command.run(); }
    catch (error) { showToast('اجرای فرمان ناموفق بود: ' + (error.message || 'unknown')); }
  };
  const render = () => {
    const query = search.value.trim().toLocaleLowerCase();
    const recentCommands = directChatSessions
      .filter(session => session.messages.length)
      .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))
      .slice(0, 10)
      .map(session => {
        const agent = agents.find(item => item.id === session.agentId);
        const preview = session.messages[session.messages.length - 1]?.content || '';
        return {
          id: 'session-' + session.id,
          title: session.title || 'گفتگوی قبلی',
          detail: (agent?.name || 'ایجنت') + ' · ' + String(preview).replace(/\\s+/g, ' ').slice(0, 54),
          group: 'گفتگوهای اخیر',
          keywords: (agent?.name || '') + ' ' + preview,
          run: () => { activateChatSession(session.id); document.querySelector('[data-tab="chat"]')?.click(); }
        };
      });
    visibleCommands = [...commands, ...recentCommands].filter(command => {
      const haystack = (command.title + ' ' + command.detail + ' ' + command.group + ' ' + command.keywords).toLocaleLowerCase();
      return !query || haystack.includes(query);
    });
    activeIndex = Math.min(activeIndex, Math.max(0, visibleCommands.length - 1));
    results.innerHTML = '';
    if (!visibleCommands.length) {
      const empty = document.createElement('div');
      empty.className = 'command-palette-empty';
      empty.textContent = 'فرمانی با این عبارت پیدا نشد.';
      results.append(empty);
      return;
    }
    visibleCommands.forEach((command, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'command-palette-item' + (index === activeIndex ? ' active' : '');
      button.dataset.commandIndex = String(index);
      const copy = document.createElement('span');
      copy.className = 'command-palette-item-copy';
      const title = document.createElement('strong');
      title.textContent = command.title;
      const detail = document.createElement('small');
      detail.textContent = command.detail;
      copy.append(title, detail);
      const group = document.createElement('span');
      group.className = 'command-palette-item-group';
      group.textContent = command.group;
      button.append(copy, group);
      button.addEventListener('click', () => execute(command));
      results.append(button);
    });
  };
  trigger.addEventListener('click', () => {
    returnFocus = trigger;
    overlay.hidden = false;
    activeIndex = 0;
    render();
    search.focus();
  });
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  search.addEventListener('input', () => { activeIndex = 0; render(); });
  search.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!visibleCommands.length) return;
      activeIndex = (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + visibleCommands.length) % visibleCommands.length;
      render();
      const activeButton = results.querySelector('[data-command-index="' + activeIndex + '"]');
      activeButton?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && visibleCommands[activeIndex]) {
      event.preventDefault();
      execute(visibleCommands[activeIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (overlay.hidden) trigger.click();
      else close();
    } else if (event.key === 'Escape' && !overlay.hidden) {
      close();
    }
  });
}

function setupWorkspaceTabs() {
  const mainColumn = document.querySelector('.main-column');
  if (!mainColumn || document.getElementById('workspaceTabs')) return;
  const tabKeys = ['chat', 'agents', 'projects', 'activity', 'settings', 'tools'];
  const tabLabels = { chat: 'چت', agents: 'ایجنت‌ها', projects: 'پروژه‌ها', activity: 'فعالیت', settings: 'تنظیمات', tools: 'ابزارها' };
  const pageCopy = {
    agents: ['تیم ایجنت‌ها', 'ایجنت‌ها را از ستون کناری انتخاب کنید. از این بخش می‌توانید ایجنت جدید بسازید و مسئولیت او را تعیین کنید.'],
    projects: ['پروژه‌ها و مأموریت‌ها', 'کارهای چندمرحله‌ای را از گفت‌وگوی عادی جدا نگه دارید. هر پروژه حافظه و تاریخچه مستقل خود را دارد.'],
    activity: ['فعالیت و تأییدها', 'وضعیت اجرای ایجنت‌ها، رویدادهای پروژه و درخواست‌های حساس را در یک جا ببینید.'],
    settings: ['تنظیمات و اتصال‌ها', 'Provider، مدل‌های پیش‌فرض، کلیدها و دسترسی سرویس‌ها را مدیریت کنید.'],
    tools: ['ابزارها', 'ابزارهای جانبی و اتصال‌های تخصصی در این بخش قرار دارند.']
  };
  const sidebarForHistory = document.querySelector('.sidebar');
  if (sidebarForHistory && !document.getElementById('recentChatsPanel')) {
    const recent = document.createElement('section');
    recent.id = 'recentChatsPanel';
    recent.className = 'recent-chat-section';
    recent.innerHTML = '<div class="recent-chat-heading"><strong>گفتگوهای اخیر</strong><span>CHATS</span></div><div id="recentChatsList"><div class="recent-chat-empty">هنوز گفتگویی ثبت نشده است.</div></div>';
    const footer = sidebarForHistory.querySelector('.sidebar-footer');
    if (footer) sidebarForHistory.insertBefore(recent, footer);
    else sidebarForHistory.append(recent);
  }

  const nav = document.createElement('nav');
  nav.id = 'workspaceTabs';
  nav.className = 'app-navigation';
  nav.setAttribute('aria-label', 'بخش‌های اصلی Tom');
  nav.setAttribute('role', 'tablist');
  const tabIcons = { chat: '✦', agents: '◈', projects: '▦', activity: '◷', settings: '⚙', tools: '⌘' };
  nav.innerHTML = tabKeys.map((key, index) => '<button type="button" role="tab" id="tab-' + key + '" aria-controls="tab-panel-' + key + '" aria-selected="' + (index === 0 ? 'true' : 'false') + '" class="' + (index === 0 ? 'active' : '') + '" data-tab="' + key + '"><span class="app-nav-icon" aria-hidden="true">' + tabIcons[key] + '</span><span class="app-nav-label">' + tabLabels[key] + '</span></button>').join('');
  const workspaceRoot = document.querySelector('.workspace');
  workspaceRoot.prepend(nav);

  const panes = {};
  for (const key of tabKeys) {
    const pane = document.createElement('section');
    pane.id = 'tab-panel-' + key;
    pane.className = 'workspace-tab-panel';
    pane.dataset.tabPanel = key;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', 'tab-' + key);
    pane.hidden = key !== 'chat';
    if (pageCopy[key]) {
      const intro = document.createElement('header');
      intro.className = 'workspace-page-intro';
      const title = document.createElement('h2');
      title.textContent = pageCopy[key][0];
      const description = document.createElement('p');
      description.textContent = pageCopy[key][1];
      intro.append(title, description);
      pane.append(intro);
    }
    panes[key] = pane;
    mainColumn.append(pane);
  }

  const move = (selector, tab) => {
    const node = document.querySelector(selector);
    if (node) panes[tab].append(node);
  };
  move('#directChatWorkspace', 'chat');
  move('.project-header', 'projects');
  move('#omnirouteWorkspace', 'projects');
  move('.progress-strip', 'projects');
  move('.discussion', 'projects');
  move('.omni-agent-area', 'activity');
  move('#connectorApprovals', 'activity');
  const settingsDefinitions = [
    ['account', 'حساب', 'مشخصات این نصب'],
    ['appearance', 'ظاهر', 'تم و چیدمان'],
    ['behavior', 'رفتار', 'تجربه چت و ارسال پیام'],
    ['customize', 'شخصی‌سازی', 'دستورهای Tom اصلی'],
    ['notifications', 'اعلان‌ها', 'هشدارهای داخل برنامه'],
    ['models', 'مدل‌ها و Providerها', 'مدل گفتگو و اتصال مدل'],
    ['connections', 'اتصال برنامه‌ها', 'GitHub، Notion و سایر سرویس‌ها'],
    ['data', 'داده و حریم خصوصی', 'تاریخچه و داده محلی'],
    ['tools', 'ابزارهای محلی', 'Ollama، MT5 و ابزارهای تکمیلی']
  ];
  const settingsShell = document.createElement('div');
  settingsShell.className = 'settings-shell';
  const settingsNav = document.createElement('nav');
  settingsNav.className = 'settings-subnav';
  settingsNav.id = 'settingsSubnav';
  settingsNav.setAttribute('aria-label', 'دسته‌های تنظیمات');
  settingsNav.setAttribute('role', 'tablist');
  const settingsContent = document.createElement('div');
  settingsContent.className = 'settings-content';
  const settingsSections = {};
  for (const [key, label, description] of settingsDefinitions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.role = 'tab';
    button.id = 'settings-tab-' + key;
    button.dataset.settingsTab = key;
    button.setAttribute('aria-controls', 'settings-section-' + key);
    button.setAttribute('aria-selected', String(key === 'account'));
    button.classList.toggle('active', key === 'account');
    button.textContent = label;
    settingsNav.append(button);
    const section = document.createElement('section');
    section.id = 'settings-section-' + key;
    section.className = 'settings-section';
    section.dataset.settingsSection = key;
    section.setAttribute('role', 'tabpanel');
    section.setAttribute('aria-labelledby', button.id);
    section.hidden = key !== 'account';
    const header = document.createElement('header');
    header.className = 'settings-section-head';
    const title = document.createElement('h3');
    title.textContent = label;
    const copy = document.createElement('p');
    copy.textContent = description;
    header.append(title, copy);
    section.append(header);
    settingsContent.append(section);
    settingsSections[key] = section;
  }
  settingsShell.append(settingsNav, settingsContent);
  panes.settings.append(settingsShell);

  const savedSettings = (() => {
    try { return JSON.parse(localStorage.getItem('tom-ui-settings') || '{}') || {}; }
    catch { return {}; }
  })();
  const setSetting = (key, value) => {
    savedSettings[key] = value;
    try { localStorage.setItem('tom-ui-settings', JSON.stringify(savedSettings)); } catch {}
  };
  const addSettingsCard = (key, html) => {
    settingsSections[key].insertAdjacentHTML('beforeend', html);
  };

  addSettingsCard('account',
    '<section class="settings-card"><strong>حساب این نصب</strong><p>نام نمایشی فقط در همین برنامه ذخیره می‌شود.</p><label for="settingDisplayName">نام نمایشی</label><div class="settings-inline-form"><input id="settingDisplayName" maxlength="48" autocomplete="off" placeholder="نام نمایشی"><button type="button" id="saveDisplayName">ذخیره</button></div><small class="settings-help">نسخه فعلی حساب ابری مشترک ندارد. داده‌ها روی این دستگاه ذخیره می‌شوند.</small></section>'
  );
  addSettingsCard('appearance',
    '<section class="settings-card"><strong>نمایش</strong><label for="settingTheme">تم برنامه</label><select id="settingTheme"><option value="dark">تیره</option><option value="light">روشن</option><option value="system">مطابق سیستم</option></select><div class="settings-check-row"><label><input type="checkbox" id="settingCompact"> چیدمان فشرده</label><small>فاصله بین کارت‌ها را کم می‌کند.</small></div><div class="settings-check-row"><label><input type="checkbox" id="settingReduceMotion"> کاهش حرکت</label><small>انیمیشن‌های تزئینی را محدود می‌کند.</small></div></section>'
  );
  addSettingsCard('behavior',
    '<section class="settings-card"><strong>رفتار چت</strong><div class="settings-check-row"><label><input type="checkbox" id="settingRequireCtrlEnter"> ارسال فقط با Ctrl + Enter</label><small>Enter خط جدید می‌سازد.</small></div><div class="settings-check-row"><label><input type="checkbox" id="settingSaveHistory" checked> ذخیره تاریخچه چت</label><small>با خاموش‌کردن، تاریخچه قبلی چت مستقیم پاک می‌شود.</small></div></section>'
  );
  addSettingsCard('customize',
    '<section class="settings-card"><strong>دستورهای شخصی برای Tom</strong><p>این دستورها فقط به ایجنت اصلی اضافه می‌شوند. رمز و کلید API وارد نکنید.</p><label for="settingPersonalInstructions">دستورهای شخصی</label><textarea id="settingPersonalInstructions" rows="7" maxlength="2000" placeholder="مثلاً قبل از تغییر فایل بکاپ بگیر. پاسخ‌ها را کوتاه و روشن بنویس."></textarea><div class="settings-form-footer"><small id="personalInstructionsStatus" class="settings-help">حداکثر ۲۰۰۰ نویسه</small><button type="button" id="savePersonalInstructions">ذخیره دستورها</button></div></section>'
  );
  addSettingsCard('notifications',
    '<section class="settings-card"><strong>اعلان‌های داخل برنامه</strong><div class="settings-check-row"><label><input type="checkbox" id="settingRunNotifications" checked> اعلان پایان یا توقف مأموریت</label><small>فقط داخل برنامه نمایش داده می‌شود.</small></div><div class="settings-note">اعلان ویندوز و اجرای زمان‌بندی‌شده هنوز پیاده‌سازی نشده است.</div></section>'
  );
  addSettingsCard('data',
    '<section class="settings-card settings-danger-card"><strong>داده‌های محلی</strong><p>این گزینه فقط تاریخچه چت مستقیم را پاک می‌کند. پروژه‌ها، حافظه پروژه، کلیدها و کانکتورها دست‌نخورده می‌مانند.</p><button type="button" id="clearDirectChatHistory" class="settings-danger-button">پاک‌کردن تاریخچه چت</button><small id="dataControlStatus" class="settings-help"></small></section>'
  );

  const placeSetting = (selector, key) => {
    const node = document.querySelector(selector);
    if (node) settingsSections[key].append(node);
  };
  placeSetting('.gateway-panel', 'models');
  placeSetting('#geminiWorkspace', 'models');
  placeSetting('#omniSetup', 'models');
  placeSetting('.omni-controls', 'models');
  placeSetting('#connectorsWorkspace', 'connections');
  placeSetting('#extendedToolsPanel', 'tools');
  const connectHeading = document.createElement('div');
  connectHeading.className = 'settings-connect-heading';
  connectHeading.textContent = 'اتصال‌های مستقیم Tom';
  const directConnectorGrid = document.querySelector('#connectorsWorkspace .connector-grid');
  if (directConnectorGrid) directConnectorGrid.parentElement.insertBefore(connectHeading, directConnectorGrid);

  const activateSettingsSection = key => {
    if (!settingsSections[key]) key = 'account';
    settingsNav.querySelectorAll('[data-settings-tab]').forEach(button => {
      const active = button.dataset.settingsTab === key;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    Object.entries(settingsSections).forEach(([sectionKey, section]) => {
      section.hidden = sectionKey !== key;
    });
    try { sessionStorage.setItem('tom-settings-section', key); } catch {}
  };
  settingsNav.addEventListener('click', event => {
    const button = event.target.closest('[data-settings-tab]');
    if (button) activateSettingsSection(button.dataset.settingsTab);
  });
  settingsNav.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...settingsNav.querySelectorAll('[data-settings-tab]')];
    const current = buttons.findIndex(button => button.getAttribute('aria-selected') === 'true');
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next].focus();
    activateSettingsSection(buttons[next].dataset.settingsTab);
  });
  let initialSettingsSection = 'account';
  try {
    const savedSection = sessionStorage.getItem('tom-settings-section');
    if (settingsSections[savedSection]) initialSettingsSection = savedSection;
  } catch {}
  activateSettingsSection(initialSettingsSection);

  const applySettings = () => {
    const theme = savedSettings.theme || 'dark';
    document.documentElement.dataset.theme = theme;
    document.body.classList.toggle('is-compact', Boolean(savedSettings.compact));
    document.body.classList.toggle('reduce-motion', Boolean(savedSettings.reduceMotion));
  };
  applySettings();
  const displayNameInput = document.getElementById('settingDisplayName');
  displayNameInput.value = savedSettings.displayName || document.querySelector('.owner-chip span:not(.avatar)')?.textContent || '';
  document.getElementById('saveDisplayName').addEventListener('click', () => {
    const name = displayNameInput.value.trim().slice(0, 48);
    if (!name) { displayNameInput.focus(); return; }
    setSetting('displayName', name);
    const label = document.querySelector('.owner-chip span:not(.avatar)');
    if (label) label.textContent = name;
    showToast('نام نمایشی ذخیره شد.');
  });
  const themeSelect = document.getElementById('settingTheme');
  themeSelect.value = savedSettings.theme || 'dark';
  themeSelect.addEventListener('change', () => { setSetting('theme', themeSelect.value); applySettings(); });
  const bindToggle = (id, key, fallback, effect) => {
    const input = document.getElementById(id);
    input.checked = savedSettings[key] === undefined ? fallback : Boolean(savedSettings[key]);
    input.addEventListener('change', () => { setSetting(key, input.checked); if (effect) effect(input.checked); });
  };
  bindToggle('settingCompact', 'compact', false, applySettings);
  bindToggle('settingReduceMotion', 'reduceMotion', false, applySettings);
  bindToggle('settingRequireCtrlEnter', 'requireCtrlEnter', true);
  bindToggle('settingSaveHistory', 'saveHistory', true, enabled => {
    if (!enabled) {
      directChatSessions = [];
      selectedChatSessionId = null;
      try { localStorage.removeItem('tom-direct-chat-sessions'); localStorage.removeItem('tom-direct-chat-history'); } catch {}
      renderDirectChat();
    }
  });
  if (savedSettings.saveHistory === false) {
    directChatSessions = [];
    selectedChatSessionId = null;
    try { localStorage.removeItem('tom-direct-chat-sessions'); localStorage.removeItem('tom-direct-chat-history'); } catch {}
  }
  bindToggle('settingRunNotifications', 'runNotifications', true);
  document.getElementById('settingPersonalInstructions').value = localStorage.getItem('tom-personal-instructions') || '';
  document.getElementById('savePersonalInstructions').addEventListener('click', () => {
    const value = document.getElementById('settingPersonalInstructions').value.trim().slice(0, 2000);
    try { localStorage.setItem('tom-personal-instructions', value); } catch {}
    document.getElementById('personalInstructionsStatus').textContent = 'دستورهای Tom ذخیره شد.';
    showToast('دستورهای شخصی ذخیره شد.');
  });
  document.getElementById('clearDirectChatHistory').addEventListener('click', () => {
    if (!window.confirm('فقط تاریخچه چت مستقیم پاک شود؟')) return;
    directChatSessions = [];
    selectedChatSessionId = null;
    try { localStorage.removeItem('tom-direct-chat-sessions'); localStorage.removeItem('tom-direct-chat-history'); } catch {}
    document.getElementById('dataControlStatus').textContent = 'تاریخچه چت پاک شد.';
    renderDirectChat();
  });

  const connectorsWorkspace = document.getElementById('connectorsWorkspace');
  if (connectorsWorkspace && !document.getElementById('mcpConnectorCatalog')) {
    const catalog = document.createElement('section');
    catalog.id = 'mcpConnectorCatalog';
    catalog.className = 'mcp-connector-catalog settings-card';
    catalog.innerHTML =
      '<div class="mcp-catalog-head"><div><strong>برنامه‌های بیشتر</strong><p>اتصال از طریق MCP Server سرویس شما انجام می‌شود. این صفحه OAuth مستقیم ندارد.</p></div><span id="mcpCatalogCount">۰ سرویس</span></div>' +
      '<div class="mcp-catalog-controls"><input id="mcpCatalogSearch" type="search" placeholder="جست‌وجوی برنامه…" autocomplete="off"><select id="mcpCatalogCategory" aria-label="دسته برنامه"><option value="all">همه دسته‌ها</option><option value="email">ایمیل</option><option value="calendar">تقویم</option><option value="files">فایل و فضای ابری</option><option value="communication">ارتباطات</option><option value="projects">مدیریت پروژه</option><option value="crm">CRM</option><option value="creative">طراحی و محتوا</option><option value="development">توسعه</option><option value="productivity">بهره‌وری</option></select><div class="mcp-catalog-filters" role="group" aria-label="وضعیت اتصال"><button type="button" data-mcp-filter="all" class="active">همه</button><button type="button" data-mcp-filter="connected">متصل</button><button type="button" data-mcp-filter="available">متصل نیست</button></div></div>' +
      '<div class="mcp-catalog-grid" id="mcpCatalogGrid"><div class="mcp-catalog-empty">در حال بارگذاری فهرست برنامه‌ها…</div></div>' +
      '<div class="mcp-connect-panel" id="mcpConnectPanel" hidden><div class="mcp-connect-head"><strong id="mcpConnectTitle">اتصال برنامه</strong><button type="button" id="mcpConnectClose" aria-label="بستن">×</button></div><p>نشانی MCP Server باید HTTPS عمومی باشد. اتصال به آدرس‌های محلی یا شبکه خصوصی مسدود است.</p><label for="mcpConnectUrl">نشانی MCP Server</label><input id="mcpConnectUrl" type="url" placeholder="https://your-mcp-server.example/mcp" dir="ltr" autocomplete="off"><label for="mcpConnectToken">Bearer Token (اختیاری)</label><input id="mcpConnectToken" type="password" autocomplete="new-password" dir="ltr"><div class="mcp-connect-actions"><button type="button" id="mcpConnectSubmit">اعتبارسنجی و اتصال</button><button type="button" id="mcpConnectCancel" class="omni-secondary">انصراف</button></div><small id="mcpConnectStatus" role="status"></small></div>';
    const catalogHost = document.createElement('div');
    catalogHost.className = 'mcp-catalog-host';
    settingsSections.connections.append(catalogHost);
    catalogHost.append(catalog);
    catalog.dataset.selectedService = '';
    let catalogItems = [];
    let connectorStates = new Map();
    let activeFilter = 'all';
    const renderCatalog = () => {
      const query = document.getElementById('mcpCatalogSearch').value.trim().toLocaleLowerCase();
      const visible = catalogItems.filter(item => {
        const connected = connectorStates.get('mcp-' + item.id)?.connected || connectorStates.get(item.id)?.connected || false;
        const matchesFilter = activeFilter === 'all' || (activeFilter === 'connected' ? connected : !connected);
        const category = document.getElementById('mcpCatalogCategory').value;
        const matchesCategory = category === 'all' || item.category === category;
        return matchesFilter && matchesCategory && (item.name.toLocaleLowerCase().includes(query) || item.description.toLocaleLowerCase().includes(query));
      });
      const grid = document.getElementById('mcpCatalogGrid');
      grid.innerHTML = '';
      document.getElementById('mcpCatalogCount').textContent = toPersianDigits(catalogItems.length) + ' سرویس';
      if (!visible.length) { grid.textContent = 'برنامه‌ای با این فیلتر پیدا نشد.'; return; }
      for (const item of visible) {
        const connectorId = 'mcp-' + item.id;
        const connected = connectorStates.get(connectorId)?.connected || false;
        const card = document.createElement('article');
        card.className = 'mcp-catalog-item';
        const title = document.createElement('strong');
        title.textContent = item.name;
        const desc = document.createElement('p');
        desc.textContent = item.description;
        const status = document.createElement('small');
        status.className = connected ? 'mcp-connected' : 'mcp-disconnected';
        status.textContent = connected ? 'متصل' : 'متصل نیست';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = connected ? 'قطع اتصال' : 'اتصال';
        button.addEventListener('click', async () => {
          if (connected) {
            if (!window.confirm('اتصال ' + item.name + ' قطع شود؟')) return;
            button.disabled = true;
            try {
              const result = await window.councilCompanion.disconnectService(connectorId);
              if (!result?.ok) throw new Error(result?.error || 'connector_disconnect_failed');
              showToast(item.name + ' قطع شد.');
              await loadCatalog();
              await refreshConnectors();
            } catch (error) { showToast('قطع اتصال ناموفق بود: ' + (error.message || 'unknown')); }
            finally { button.disabled = false; }
            return;
          }
          document.getElementById('mcpConnectPanel').hidden = false;
          document.getElementById('mcpConnectTitle').textContent = 'اتصال ' + item.name;
          document.getElementById('mcpConnectStatus').textContent = '';
          catalog.dataset.selectedService = item.id;
          document.getElementById('mcpConnectUrl').value = '';
          document.getElementById('mcpConnectToken').value = '';
          document.getElementById('mcpConnectPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
        card.append(title, desc, status, button);
        grid.append(card);
      }
    };
    const loadCatalog = async () => {
      const [catalogResponse, connectorResponse] = await Promise.all([
        window.councilCompanion.listMcpCatalog(),
        window.councilCompanion.listConnectors()
      ]);
      if (!catalogResponse?.ok || !connectorResponse?.ok) throw new Error('connector_catalog_load_failed');
      catalogItems = catalogResponse.catalog || [];
      connectorStates = new Map((connectorResponse.connectors || []).map(item => [item.id, item]));
      renderCatalog();
    };
    document.getElementById('mcpCatalogSearch').addEventListener('input', renderCatalog);
    document.getElementById('mcpCatalogCategory').addEventListener('change', renderCatalog);
    catalog.querySelectorAll('[data-mcp-filter]').forEach(button => button.addEventListener('click', () => {
      activeFilter = button.dataset.mcpFilter;
      catalog.querySelectorAll('[data-mcp-filter]').forEach(item => item.classList.toggle('active', item === button));
      renderCatalog();
    }));
    const closeConnectorForm = () => { document.getElementById('mcpConnectPanel').hidden = true; };
    document.getElementById('mcpConnectClose').addEventListener('click', closeConnectorForm);
    document.getElementById('mcpConnectCancel').addEventListener('click', closeConnectorForm);
    document.getElementById('mcpConnectSubmit').addEventListener('click', async event => {
      const button = event.currentTarget;
      const service = catalog.dataset.selectedService;
      const serverUrl = document.getElementById('mcpConnectUrl').value.trim();
      const token = document.getElementById('mcpConnectToken').value.trim();
      if (!service || !serverUrl) { document.getElementById('mcpConnectStatus').textContent = 'سرویس و نشانی MCP را وارد کنید.'; return; }
      button.disabled = true;
      document.getElementById('mcpConnectStatus').textContent = 'در حال اعتبارسنجی سرور…';
      try {
        const response = await window.councilCompanion.addMcpConnector({ service, serverUrl, token });
        if (!response?.ok) throw new Error(response?.error || 'mcp_connector_add_failed');
        document.getElementById('mcpConnectStatus').textContent = 'اتصال ذخیره شد.';
        document.getElementById('mcpConnectUrl').value = '';
        document.getElementById('mcpConnectToken').value = '';
        showToast((catalogItems.find(entry => entry.id === service)?.name || service) + ' متصل شد.');
        await loadCatalog();
        await refreshConnectors();
      } catch (error) {
        document.getElementById('mcpConnectStatus').textContent = 'اتصال انجام نشد: ' + (error.message || 'unknown');
      } finally { button.disabled = false; }
    });
    loadCatalog().catch(error => { document.getElementById('mcpCatalogGrid').textContent = 'بارگذاری ناموفق بود: ' + error.message; });
  }
  move('#tradingRoom', 'tools');
  panes.projects.insertAdjacentHTML('beforeend','<section class="project-create-panel panel" id="projectCreatePanel" hidden><form id="projectCreateForm"><strong>پروژهٔ جدید</strong><p>هر پروژه حافظه و تاریخچه مستقل دارد.</p><label for="newProjectName">نام پروژه</label><input id="newProjectName" name="name" maxlength="80" required placeholder="مثلاً Arina یا سامانه بودجه"><div class="project-create-actions"><button type="submit">ساخت پروژه</button><button type="button" id="cancelProjectCreate" class="omni-secondary">انصراف</button></div></form></section>');
  const createPanel=panes.projects.querySelector('#projectCreatePanel'),projectHeader=panes.projects.querySelector('.project-header');if(createPanel&&projectHeader)panes.projects.insertBefore(createPanel,projectHeader);
  const picker=document.createElement('section');picker.id='missionAgentPicker';picker.className='mission-agent-picker';picker.innerHTML='<div class="mission-agent-picker-head"><strong>ایجنت‌های این مأموریت</strong><span>۰ از ۱۲ ایجنت</span></div><p>Tom و ایجنت‌های اصلی شورا همیشه فعال هستند. ایجنت‌های تخصصی انتخابی نیز در مأموریت شرکت می‌کنند.</p><div id="missionAgentOptions" class="mission-agent-options"></div>';
  const missionForm=document.getElementById('workspaceComposer');if(missionForm)missionForm.parentElement.insertBefore(picker,missionForm);
  if(missionForm&&!document.getElementById('missionTemplateBar')){
    const templates=document.createElement('div');
    templates.id='missionTemplateBar';
    templates.className='mission-template-bar';
    templates.innerHTML='<div class="mission-template-heading"><strong>شروع سریع</strong><span>یک الگو را انتخاب و ویرایش کن</span></div><div class="mission-template-options"><button type="button" data-mission-template="research">تحقیق و گزارش</button><button type="button" data-mission-template="product">طراحی محصول</button><button type="button" data-mission-template="build">ساخت قابلیت</button><button type="button" data-mission-template="review">بازبینی امنیتی</button></div>';
    missionForm.parentElement.insertBefore(templates,missionForm);
    const taskTemplates={
      research:'موضوع را تحقیق کن. منابع معتبر را بررسی کن. یافته‌ها، اختلاف‌نظرها، محدودیت‌ها و توصیه نهایی را با منبع ارائه کن.',
      product:'برای این ایده یک طرح محصول کامل بساز. کاربران هدف، نیازها، جریان‌های اصلی، صفحه‌ها، حالت‌های خطا، معیار پذیرش و برنامه انتشار را مشخص کن.',
      build:'این قابلیت را در کد پروژه بررسی و پیاده‌سازی کن. ابتدا معماری و فایل‌های مرتبط را پیدا کن. برنامه بساز. تغییرها را مرحله‌ای اعمال کن. تست‌ها را اجرا کن و نتیجه واقعی را گزارش بده.',
      review:'پروژه را از نظر امنیت، کیفیت، پایداری، کارایی و نگه‌داری بررسی کن. یافته‌ها را با مسیر فایل و شدت ریسک مرتب کن. هیچ فایلی را تغییر نده.'
    };
    templates.addEventListener('click',event=>{
      const button=event.target.closest('[data-mission-template]');
      if(!button)return;
      workspacePrompt.value=taskTemplates[button.dataset.missionTemplate]||'';
      workspacePrompt.focus();
      workspacePrompt.setSelectionRange(workspacePrompt.value.length,workspacePrompt.value.length);
    });
  }
  if(missionForm)missionForm.insertAdjacentHTML('afterend','<div id="missionRunControls" class="mission-run-controls" hidden><span id="missionRunControlStatus">مأموریت در حال اجراست.</span><div><button type="button" id="pauseMissionBtn" class="mission-pause-button">توقف موقت</button><button type="button" id="cancelMissionBtn" class="mission-cancel-button">لغو مأموریت</button></div></div>');
  panes.activity.insertAdjacentHTML('beforeend','<section class="connector-approval-history panel" id="connectorApprovalHistory"><div class="activity-panel-head"><strong>گزارش تأییدها</strong><button type="button" id="refreshApprovalAudit" class="omni-secondary">به‌روزرسانی</button></div><div id="approvalAuditList">هنوز رویدادی ثبت نشده است.</div></section><section class="activity-run-history panel" id="activityRunHistory"><div class="activity-panel-head"><strong>مأموریت‌های اخیر</strong><button type="button" id="refreshActivityRuns" class="omni-secondary">به‌روزرسانی</button></div><div id="activityRunList">هنوز مأموریتی ثبت نشده است.</div></section>');

  panes.agents.insertAdjacentHTML('beforeend',
    '<section class="agent-create-panel panel" id="agentCreatePanel" hidden>' +
      '<form id="customAgentForm">' +
        '<div><strong>ایجنت جدید</strong><p>نام و مسئولیت ایجنت را مشخص کنید.</p></div>' +
        '<label for="newAgentName">نام ایجنت</label><input id="newAgentName" name="name" maxlength="48" required placeholder="مثلاً تحلیل‌گر داده">' +
        '<label for="newAgentRole">مسئولیت</label><input id="newAgentRole" name="role" maxlength="160" placeholder="مثلاً بررسی داده و تهیه گزارش">' +
        '<div class="agent-create-actions"><button type="submit">ساخت ایجنت</button><button type="button" id="cancelAgentCreate" class="omni-secondary">انصراف</button></div>' +
      '</form>' +
    '</section>'
  );

  const activateTab = key => {
    if (!tabKeys.includes(key)) key = 'chat';
    nav.querySelectorAll('[data-tab]').forEach(button => {
      const active = button.dataset.tab === key;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    Object.entries(panes).forEach(([paneKey, pane]) => { pane.hidden = paneKey !== key; });
    workspaceRoot.dataset.activeTab = key;
    try { sessionStorage.setItem('tom-active-tab', key); } catch {}
  };
  nav.addEventListener('click', event => {
    const button = event.target.closest('[data-tab]');
    if (button) activateTab(button.dataset.tab);
  });
  nav.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...nav.querySelectorAll('[data-tab]')];
    const current = buttons.findIndex(button => button.getAttribute('aria-selected') === 'true');
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next].focus();
    activateTab(buttons[next].dataset.tab);
  });
  let initialTab = 'chat';
  try {
    const savedTab = sessionStorage.getItem('tom-active-tab');
    if (tabKeys.includes(savedTab)) initialTab = savedTab;
  } catch {}
  activateTab(initialTab);renderMissionAgentPicker();
  const projectForm=document.getElementById('projectCreateForm');
  projectForm?.addEventListener('submit',async event=>{event.preventDefault();const name=String(projectForm.elements.name.value||'').trim();if(!name){projectForm.elements.name.focus();return;}const submit=projectForm.querySelector('button[type="submit"]');submit.disabled=true;try{const response=await window.councilCompanion.createWorkspaceProject(name);if(!response?.ok)throw new Error(response?.error||'workspace_project_create_failed');projectForm.reset();document.getElementById('projectCreatePanel').hidden=true;await refreshWorkspaceProjects(response.project.id);await refreshWorkspaceRuns();showToast('پروژه ساخته شد.');}catch(error){showToast('ساخت پروژه ناموفق بود: '+(error.message||'unknown'));}finally{submit.disabled=false;}});
  document.getElementById('cancelProjectCreate')?.addEventListener('click',()=>{projectForm?.reset();document.getElementById('projectCreatePanel').hidden=true;});
  document.getElementById('pauseMissionBtn')?.addEventListener('click',event=>controlMissionRun('pause',event.currentTarget));
  document.getElementById('cancelMissionBtn')?.addEventListener('click',event=>controlMissionRun('cancel',event.currentTarget));
  document.getElementById('refreshApprovalAudit')?.addEventListener('click',refreshConnectorApprovalAudit);
  document.getElementById('refreshActivityRuns')?.addEventListener('click',refreshActivityRunHistory);
  refreshActivityRunHistory().catch(()=>{});refreshConnectorApprovalAudit().catch(()=>{});
}
document.getElementById('directChatComposer').addEventListener('submit', sendDirectChatMessage);
document.getElementById('newChatSession')?.addEventListener('click', () => createChatSession(selectedChatAgentId));
document.querySelectorAll('[data-chat-template]').forEach(button => {
  button.addEventListener('click', () => {
    const input = document.getElementById('directChatPrompt');
    input.value = button.dataset.chatTemplate || '';
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
});
const chatModeSelect = document.getElementById('chatMode');
try {
  const savedMode = localStorage.getItem('tom-chat-mode');
  if (['agent', 'ask', 'plan', 'debug'].includes(savedMode)) chatModeSelect.value = savedMode;
} catch {}
chatModeSelect.addEventListener('change', () => {
  try { localStorage.setItem('tom-chat-mode', chatModeSelect.value); } catch {}
  const labels = { agent: 'Agent · ابزارهای Tom', ask: 'Ask · فقط پاسخ', plan: 'Plan · فقط برنامه', debug: 'Debug · عیب‌یابی' };
  document.getElementById('directChatStatus').textContent = 'حالت فعال: ' + labels[chatModeSelect.value];
});
document.getElementById('directChatPrompt').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey) return;
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem('tom-ui-settings') || '{}') || {}; } catch {}
  const requireShortcut = settings.requireCtrlEnter !== false;
  const shouldSubmit = requireShortcut ? (event.ctrlKey || event.metaKey) : !(event.ctrlKey || event.metaKey);
  if (shouldSubmit) {
    event.preventDefault();
    document.getElementById('directChatComposer').requestSubmit();
  }
});
try{let p=localStorage.getItem('tom-default-chat-provider');window.__tomPreferredChatModel=localStorage.getItem('tom-default-chat-model')||'';if(p==='opencode-free'){p='opencode-local';window.__tomPreferredChatModel='';}if(p&&[...document.getElementById('chatProvider').options].some(option=>option.value===p))document.getElementById('chatProvider').value=p;}catch{}
document.getElementById('chatProvider').addEventListener('change', loadDirectChatModels);
document.getElementById('chatProvider').addEventListener('change',value=>{try{localStorage.setItem('tom-default-chat-provider',value);}catch{}});
document.getElementById('chatModel').addEventListener('change',value=>{window.__tomPreferredChatModel=value;try{localStorage.setItem('tom-default-chat-model',value);}catch{}});
document.getElementById('chatRefreshModels').addEventListener('click', loadDirectChatModels);
document.getElementById('addAgentBtn').addEventListener('click', createCustomAgent);
document.getElementById('customAgentForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = String(form.elements.name.value || '').trim().slice(0, 48);
  const role = String(form.elements.role.value || 'ایجنت سفارشی').trim().slice(0, 160) || 'ایجنت سفارشی';
  if (!name) { form.elements.name.focus(); return; }
  const agent = { id: 'agent-' + Date.now().toString(36), name, role };
  agents.push({ ...agent, initial: name.slice(0, 1), cls: 'custom-agent-avatar', status: 'آماده', statusCls: '', custom: true });
  try { localStorage.setItem('tom-custom-agents', JSON.stringify(agents.filter(item => item.custom).map(({ id, name, role }) => ({ id, name, role })))); } catch {}
  agentCharacters[agent.id] = 'robot';
  selectChatAgent(agent.id);
  selectedCharacterAgent = agent.id;
  form.reset();
  document.getElementById('agentCreatePanel').hidden = true;
  renderAgents(); renderCharacterPicker(); renderDirectChat(); renderMissionAgentPicker();
  showToast('ایجنت جدید ساخته شد.');
});
document.getElementById('cancelAgentCreate')?.addEventListener('click', () => {
  const panel = document.getElementById('agentCreatePanel');
  const form = document.getElementById('customAgentForm');
  if (form) form.reset();
  if (panel) panel.hidden = true;
});
document.getElementById('agentList').addEventListener('click',event=>{
  const button=event.target.closest('[data-agent]');
  if(!button)return;
  selectedCharacterAgent=button.dataset.agent;
  selectChatAgent(button.dataset.agent);
});
setupWorkspaceTabs();
setupCommandPalette();
setupLocalAiDiscovery();
setupAutoSkillPanel();
renderDirectChat();
loadDirectChatModels();
restoreMissionDefaults();

loadAgentCharacterProfile();

document.getElementById('characterPickerGrid')?.addEventListener('click',event=>{const button=event.target.closest('[data-character]');if(button)setAgentCharacter(selectedCharacterAgent,button.dataset.character);});
window.councilCompanion?.onAgentCharactersUpdated?.(profile=>{agentCharacters={...agentCharacters,...profile};renderAgents();renderLiveAgents();renderCharacterPicker();});
loadOmniStatus();
loadOpenCodeLocalModels();
refreshWorkspaceProjects().then(() => refreshWorkspaceRuns()).catch(error => showToast('بارگذاری پروژه‌ها ناموفق بود: ' + error.message));

refreshConnectors();

renderAgents(); renderMessages(); renderGateways(); loadProjectGateways();
let seconds = 0;
setInterval(() => { if (runClockActive) { seconds += 1; const h = String(Math.floor(seconds / 3600)).padStart(2, '۰'); const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '۰'); const s = String(seconds % 60).padStart(2, '۰'); document.getElementById('elapsed').textContent = `${h}:${m}:${s}`; } }, 1000);

const ollamaUrlInput=document.getElementById('ollamaUrl'),ollamaConnectBtn=document.getElementById('ollamaConnect'),ollamaState=document.getElementById('ollamaState'),ollamaModelsSelect=document.getElementById('ollamaModels');
async function loadOllamaModels(){
 const res=await window.councilCompanion.listOllamaModels();
 if(!res?.ok)throw new Error(res.error||'ollama_models_failed');
 const current=ollamaModelsSelect.value;
 ollamaModelsSelect.innerHTML='';
 for(const model of res.result.models){const option=document.createElement('option');option.value=model.id;option.textContent=model.id;ollamaModelsSelect.append(option);}
 if([...ollamaModelsSelect.options].some(option=>option.value===current))ollamaModelsSelect.value=current;
 if(!ollamaModelsSelect.options.length)throw new Error('ollama_no_models_found');
}
async function restoreOllamaConnection(){
 try{
  const status=await window.councilCompanion.ollamaStatus();
  if(!status?.ok)return;
  ollamaConfigured=true;ollamaUrlInput.value=status.config.baseUrl||ollamaUrlInput.value;
  await loadOllamaModels();
  if(status.config.model&&[...ollamaModelsSelect.options].some(option=>option.value===status.config.model))ollamaModelsSelect.value=status.config.model;
  ollamaState.textContent='متصل؛ '+ollamaModelsSelect.options.length+' مدل در دسترس است';
 }catch(error){ollamaConfigured=false;ollamaState.textContent='Ollama در دسترس نیست: '+(error.message||'خطا');}
 finally{updateCouncilAvailability();}
}
document.getElementById('agentProvider').addEventListener('change',async()=>{
 const p=document.getElementById('agentProvider').value;
 document.getElementById('omniStatus').textContent=p==='opencode-local'?'OpenCode نصب‌شده':p==='ollama'?'Ollama محلی':p.startsWith('local:')?'Provider محلی':p.startsWith('agent-cli:')?'Agent محلی':'نیازمند کلید';
 try{
  if(p==='opencode-local')await loadOpenCodeLocalModels();
  else if(p==='omniroute'&&omniConfigured)await refreshOmniModels();
  else if(p==='gemini')setModelOptions(omniModel,[],'مدل پیش‌فرض Google Gemini');
  else if(p==='ollama'&&ollamaConfigured){await loadOllamaModels();setModelOptions(omniModel,[],'مدل را از فهرست Ollama انتخاب کن');}
  else if(p.startsWith('local:')){
   const item=localAiDiscoveryState?.providers?.find(entry=>'local:'+entry.id===p);
   setModelOptions(omniModel,item?.models||[],'مدل محلی را انتخاب کن');
  }else if(p.startsWith('agent-cli:'))setModelOptions(omniModel,[],'مدل پیش‌فرض ایجنت');
 }catch(error){omniModelHint.textContent='مدل‌ها بارگذاری نشدند: '+(error.message||'unknown');}
 updateCouncilAvailability();
});
ollamaModelsSelect.addEventListener('change',updateCouncilAvailability);
ollamaConnectBtn.addEventListener('click',async()=>{
 ollamaConnectBtn.disabled=true;ollamaState.textContent='در حال اتصال…';
 try{
  const res=await window.councilCompanion.connectOllama({baseUrl:ollamaUrlInput.value,model:ollamaModelsSelect.value||''});
  if(!res?.ok)throw new Error(res.error);
  ollamaConfigured=true;await loadOllamaModels();
  ollamaState.textContent='متصل؛ '+res.result.modelsAvailable+' مدل شناسایی شد';
 }catch(e){ollamaConfigured=false;ollamaState.textContent='خطا: '+e.message;}
 finally{ollamaConnectBtn.disabled=false;updateCouncilAvailability();}
});
restoreOllamaConnection();
async function exportCurrentRun(type){
 if(!activeRunId)throw new Error('اول یک کار را اجرا یا از فهرست انتخاب کنید.');
 const response=await window.councilCompanion.getWorkspaceRun(activeRunId, activeProjectId);
 if(!response?.ok||!response.run)throw new Error(response?.error||'workspace_run_not_found');
 const run=response.run;
 const names={architect:'معمار',builder:'مجری',critic:'منتقد',builder_revision:'اصلاح مجری',synthesis:'جمع‌بندی نهایی'};
 const reportRows=Object.entries(run.reports||{}).map(([stage,content])=>({stage:names[stage]||stage,content:String(content||'')}));
 if(!reportRows.length)throw new Error('هنوز گزارشی برای این کار ثبت نشده است.');
 const paragraphs=[
  'درخواست: '+String(run.task||''),
  'وضعیت: '+String(run.status||''),
  'مدل: '+String(run.model||''),
  'تأمین‌کننده: '+String(run.provider||'omniroute'),
  ...reportRows.map(row=>row.stage+'\n'+row.content)
 ];
 const data=type==='xlsx'?{sheets:[
  {name:'خلاصه',columns:[{header:'فیلد',key:'field',width:24},{header:'مقدار',key:'value',width:80}],rows:[
   {field:'درخواست',value:run.task||''},{field:'وضعیت',value:run.status||''},{field:'مدل',value:run.model||''},{field:'تأمین‌کننده',value:run.provider||'omniroute'}
  ]},
  {name:'گزارش ایجنت‌ها',columns:[{header:'مرحله',key:'stage',width:24},{header:'گزارش',key:'content',width:100}],rows:reportRows}
 ]}:{title:'گزارش Council Room',paragraphs};
 const res=await window.councilCompanion.exportArtifact({type,name:'Council-Room-report-'+run.id.slice(0,8),data});
 if(!res?.ok)throw new Error(res.error||'export_failed');
 document.getElementById('exportState').textContent=res.result.canceled?'لغو شد':'گزارش ذخیره شد: '+res.result.file;
}
for(const [id,type] of [['exportRunXlsx','xlsx'],['exportRunDocx','docx'],['exportRunPdf','pdf']])document.getElementById(id).addEventListener('click',async()=>{const state=document.getElementById('exportState');try{state.textContent='در حال آماده‌سازی گزارش واقعی کار…';await exportCurrentRun(type);}catch(e){state.textContent='خطا: '+e.message;}});

document.getElementById('browserWorkerConnect').addEventListener('click',async()=>{const btn=document.getElementById('browserWorkerConnect'),state=document.getElementById('browserWorkerState');btn.disabled=true;state.textContent='در حال بررسی Worker…';try{const res=await window.councilCompanion.connectCloudBrowser({baseUrl:document.getElementById('browserWorkerUrl').value,token:document.getElementById('browserWorkerToken').value});if(!res?.ok)throw new Error(res.error);state.textContent='اتصال بررسی شد؛ قابلیت‌ها: '+JSON.stringify(res.result.capabilities).slice(0,400);}catch(e){state.textContent='خطا: '+e.message;}finally{btn.disabled=false;}});
