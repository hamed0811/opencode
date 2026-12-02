const agents = [
  { id:'pm', name:'هماهنگ‌کننده', role:'تقسیم و پیگیری وظایف', initial:'ه', cls:'judge-avatar' },
  { id:'architect', name:'معمار نرم‌افزار', role:'طراحی ساختار سیستم', initial:'م', cls:'architect-avatar' },
  { id:'backend', name:'متخصص بک‌اند', role:'API و منطق اجرا', initial:'ب', cls:'backend-avatar' },
  { id:'frontend', name:'متخصص رابط کاربری', role:'UI و تجربه کاربر', initial:'ر', cls:'frontend-avatar' },
  { id:'db', name:'متخصص داده', role:'ذخیره‌سازی و رویدادها', initial:'د', cls:'db-avatar' },
  { id:'security', name:'متخصص امنیت', role:'مجوزها و حفاظت کلیدها', initial:'ا', cls:'security-avatar' },
  { id:'qa', name:'متخصص تست', role:'کیفیت و آزمون', initial:'ت', cls:'qa-avatar' },
  { id:'devops', name:'متخصص استقرار', role:'Git و CI/CD', initial:'ع', cls:'devops-avatar' },
  { id:'critic', name:'بازبین فنی', role:'نقد و بررسی تغییرات', initial:'ن', cls:'critic-avatar' }
];

const agentList = document.getElementById('agentList');
const timeline = document.getElementById('timeline');
const agentFilter = document.getElementById('agentFilter');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendBtn');
const toast = document.getElementById('toast');
let messages = [];
let isPaused = false;
let seconds = 0;
let toastTimer;

function digits(value) { return String(value).replace(/\d/g, n => '۰۱۲۳۴۵۶۷۸۹'[n]); }
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}
function renderAgents() {
  agentList.replaceChildren();
  agents.forEach(agent => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'agent-item';
    const avatar = document.createElement('span');
    avatar.className = 'agent-avatar ' + agent.cls;
    avatar.textContent = agent.initial;
    const copy = document.createElement('span');
    copy.className = 'agent-copy';
    const name = document.createElement('span');
    name.className = 'agent-name';
    name.textContent = agent.name;
    const role = document.createElement('span');
    role.className = 'agent-role';
    role.textContent = agent.role;
    const state = document.createElement('span');
    state.className = 'status-line';
    const dot = document.createElement('i');
    state.append(dot, document.createTextNode('نقش پیشنهادی'));
    copy.append(name, role, state);
    button.append(avatar, copy);
    button.addEventListener('click', () => {
      showToast('این نقش هنوز به اجرای مستقل متصل نشده است.');
    });
    agentList.append(button);
  });
}
function createMessage(message) {
  const item = document.createElement('article');
  item.className = 'timeline-item';
  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'timeline-avatar-wrap';
  const avatar = document.createElement('span');
  avatar.className = 'timeline-avatar agent-avatar ' + (message.kind === 'assistant' ? 'judge-avatar' : 'architect-avatar');
  avatar.textContent = message.kind === 'assistant' ? 'O' : 'ح';
  avatarWrap.append(avatar);
  const content = document.createElement('div');
  content.className = 'message-content';
  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const name = document.createElement('strong');
  name.textContent = message.kind === 'assistant' ? 'OpenCode محلی' : 'شما';
  const role = document.createElement('span');
  role.className = 'role-tag';
  role.textContent = message.kind === 'assistant' ? 'پاسخ مدل' : 'درخواست';
  const time = document.createElement('span');
  time.className = 'message-time';
  time.textContent = message.time;
  meta.append(name, role, time);
  const body = document.createElement('p');
  body.className = 'message-body';
  body.textContent = message.text;
  content.append(meta, body);
  if (message.error) {
    const tag = document.createElement('span');
    tag.className = 'msg-tag critical';
    tag.textContent = 'خطای اجرا';
    content.append(tag);
  }
  item.append(avatarWrap, content);
  return item;
}
function renderMessages() {
  timeline.replaceChildren();
  const filter = agentFilter.value;
  const visible = messages.filter(message => filter === 'all' || (filter === 'pm' && message.kind === 'user') || (filter === 'opencode' && message.kind === 'assistant'));
  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'welcome-state';
    const mark = document.createElement('div');
    mark.className = 'welcome-mark';
    const symbol = document.createElement('span');
    symbol.textContent = '⌘';
    mark.append(symbol);
    const title = document.createElement('h3');
    title.textContent = messages.length ? 'پیامی در این فیلتر نیست' : 'فضای کار آماده است';
    const description = document.createElement('p');
    description.textContent = messages.length ? 'فیلتر دیگری را انتخاب کن.' : 'یک درخواست بنویس تا از طریق OpenCode محلی اجرا شود. برای بررسی ابزارها و مدل‌ها، اسکن سیستم را اجرا کن.';
    empty.append(mark, title, description);
    if (!messages.length) {
      const suggestions = document.createElement('div');
      suggestions.className = 'welcome-suggestions';
      [
        ['بررسی ساختار مخزن', 'ساختار این مخزن را بررسی کن و نقاط ضعف اصلی را گزارش بده.'],
        ['بررسی تست‌ها', 'وضعیت تست‌ها و خطاهای پروژه را بررسی کن.'],
        ['برنامه بهبود UI', 'برای بهبود رابط کاربری این پروژه یک برنامه مرحله‌ای پیشنهاد بده.']
      ].forEach(([label, prompt]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.append(document.createTextNode(label + ' '));
        const arrow = document.createElement('span');
        arrow.textContent = '↗';
        button.append(arrow);
        button.addEventListener('click', () => { messageInput.value = prompt; messageInput.focus(); });
        suggestions.append(button);
      });
      empty.append(suggestions);
    }
    timeline.append(empty);
  } else {
    visible.forEach(message => timeline.append(createMessage(message)));
  }
  document.getElementById('messageCount').textContent = digits(messages.filter(m => m.kind === 'user').length);
  timeline.scrollTop = timeline.scrollHeight;
}
async function sendPrompt() {
  const prompt = messageInput.value.trim();
  if (!prompt) { showToast('درخواست را بنویس.'); messageInput.focus(); return; }
  if (isPaused) { showToast('ارسال درخواست متوقف است.'); return; }
  if (!window.councilCompanion?.isDesktop || typeof window.councilCompanion.runOpenCodePrompt !== 'function') {
    showToast('برای اجرای واقعی، نسخه دسکتاپ ویندوز را باز کن.');
    return;
  }
  messages.push({ kind:'user', text:prompt, time:'همین حالا' });
  messageInput.value = '';
  messageInput.style.height = 'auto';
  renderMessages();
  sendButton.disabled = true;
  sendButton.textContent = 'در حال اجرا…';
  try {
    const response = await window.councilCompanion.runOpenCodePrompt(prompt);
    if (!response?.ok) throw new Error(response?.error || 'اجرای OpenCode ناموفق بود.');
    messages.push({ kind:'assistant', text:response.result?.text || 'OpenCode پاسخ خالی برگرداند.', time:'همین حالا' });
  } catch (error) {
    messages.push({ kind:'assistant', text:error?.message || 'خطای نامشخص در اجرای OpenCode.', time:'همین حالا', error:true });
    showToast('اجرای درخواست با خطا روبه‌رو شد.');
  } finally {
    sendButton.disabled = false;
    sendButton.innerHTML = 'ارسال درخواست <svg viewBox="0 0 24 24"><path d="m5 12 14-7-3 14-4-5-7-2Zm7 2 3 2"/></svg>';
    renderMessages();
  }
}
sendButton.addEventListener('click', sendPrompt);
messageInput.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    sendPrompt();
  }
});
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 150) + 'px';
});
agentFilter.addEventListener('change', renderMessages);
document.getElementById('newSessionBtn').addEventListener('click', () => {
  messages = [];
  agentFilter.value = 'all';
  renderMessages();
  messageInput.focus();
  showToast('گفت‌وگوی جدید آماده است.');
});
document.getElementById('pauseBtn').addEventListener('click', event => {
  isPaused = !isPaused;
  event.currentTarget.classList.toggle('paused', isPaused);
  event.currentTarget.title = isPaused ? 'ادامه ارسال' : 'توقف ارسال';
  showToast(isPaused ? 'ارسال درخواست متوقف شد.' : 'ارسال درخواست فعال شد.');
});
document.getElementById('companionBtn').addEventListener('click', () => {
  document.getElementById('companionModal').classList.add('open');
  document.getElementById('companionModal').setAttribute('aria-hidden', 'false');
});
document.getElementById('openScanBtn').addEventListener('click', () => {
  document.getElementById('companionBtn').click();
  document.getElementById('scanCompanion').click();
});
document.getElementById('elapsed').textContent = '۰۰:۰۰:۰۰';
setInterval(() => {
  if (isPaused) return;
  seconds += 1;
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  document.getElementById('elapsed').textContent = digits(h + ':' + m + ':' + s);
}, 1000);
const runtimeStatus = document.getElementById('runtimeStatus');
if (runtimeStatus && !window.councilCompanion?.isDesktop) {
  runtimeStatus.textContent = 'برای اجرای درخواست، نسخه دسکتاپ لازم است';
}
renderAgents();
renderMessages();
