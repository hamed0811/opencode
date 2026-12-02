(() => {
  const button = document.getElementById('companionBtn');
  const modal = document.getElementById('companionModal');
  const close = document.getElementById('closeCompanion');
  const scan = document.getElementById('scanCompanion');
  const status = document.getElementById('companionStatus');
  const results = document.getElementById('companionResults');
  if (!button || !modal || !close || !scan || !status || !results) return;

  const open = () => { modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); };
  const hide = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); };
  button.addEventListener('click', open);
  close.addEventListener('click', hide);
  modal.addEventListener('click', event => { if (event.target === modal) hide(); });

  function makeSection(title, subtitle) {
    const section = document.createElement('section');
    section.className = 'discovery-section';
    const heading = document.createElement('div');
    heading.className = 'discovery-section-title';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('small');
    small.textContent = subtitle;
    heading.append(strong, small);
    section.append(heading);
    return section;
  }

  function makeItem(item, detail, state) {
    const card = document.createElement('article');
    card.className = 'companion-result ' + state;
    const name = document.createElement('strong');
    name.textContent = item.name;
    const meta = document.createElement('small');
    meta.textContent = detail || (state === 'available' ? 'در دسترس' : state === 'requires_auth' ? 'نیازمند احراز هویت' : 'در دسترس نیست');
    card.append(name, meta);
    return card;
  }

  function render(payload) {
    results.replaceChildren();
    const agentSection = makeSection('ایجنت‌های کدنویسی', 'ابزارهای نصب‌شده در PATH ویندوز');
    (payload.agents || []).forEach(item => {
      const detail = item.details ? item.details.version + ' · ' + item.details.path : 'نصب یا PATH پیدا نشد';
      agentSection.append(makeItem(item, detail, item.status === 'available' ? 'available' : 'not_found'));
    });
    results.append(agentSection);

    const providerSection = makeSection('مدل‌ها و سرویس‌های محلی', 'فقط endpointهای localhost بررسی می‌شوند');
    (payload.providers || []).forEach(item => {
      const detail = item.status === 'connected'
        ? item.models.length + ' مدل · ' + item.endpoint
        : item.status === 'auth_required'
          ? 'سرویس پاسخ داد؛ احراز هویت لازم است · ' + item.endpoint
          : 'آفلاین · ' + item.endpoint;
      providerSection.append(makeItem(item, detail, item.status === 'connected' ? 'available' : item.status === 'auth_required' ? 'requires_auth' : 'not_found'));
    });
    results.append(providerSection);

    const toolSection = makeSection('ابزارهای توسعه', 'Runtime، نسخه‌کنترل و محیط اجرا');
    (payload.tools || []).forEach(item => {
      const detail = item.details ? item.details.version + ' · ' + item.details.path : 'پیدا نشد';
      toolSection.append(makeItem(item, detail, item.status === 'available' ? 'available' : 'not_found'));
    });
    results.append(toolSection);

    const oc = payload.openCode || {};
    const detailSection = makeSection('وضعیت OpenCode', 'مدل‌ها و providerهای ثبت‌شده در OpenCode');
    const summary = document.createElement('div');
    summary.className = 'discovery-summary';
    summary.textContent = oc.installed
      ? 'نسخه ' + (oc.version || 'نامشخص') + ' · ' + (oc.models || []).length + ' مدل · ' + (oc.authenticatedProviders || []).length + ' اتصال ثبت‌شده'
      : 'OpenCode نصب نیست یا در PATH قرار ندارد.';
    detailSection.append(summary);
    if (oc.authenticatedProviders?.length) {
      const providers = document.createElement('small');
      providers.className = 'discovery-provider-list';
      providers.textContent = 'اتصال‌ها: ' + oc.authenticatedProviders.join('، ');
      detailSection.append(providers);
    }
    if (oc.models?.length) {
      const models = document.createElement('small');
      models.className = 'discovery-model-list';
      models.textContent = 'نمونه مدل‌ها: ' + oc.models.slice(0, 12).join(' · ');
      detailSection.append(models);
    }
    results.append(detailSection);
  }

  scan.addEventListener('click', async () => {
    if (!window.councilCompanion?.detectLocalTools) {
      status.textContent = 'این قابلیت فقط در نسخه دسکتاپ ویندوز فعال است.';
      results.replaceChildren();
      return;
    }
    scan.disabled = true;
    status.textContent = 'در حال بررسی ایجنت‌ها، ابزارها، مدل‌ها و endpointهای محلی…';
    results.replaceChildren();
    try {
      const payload = await window.councilCompanion.detectLocalTools();
      render(payload);
      const agents = (payload.agents || []).filter(item => item.status === 'available').length;
      const providers = (payload.providers || []).filter(item => item.status === 'connected').length;
      const tools = (payload.tools || []).filter(item => item.status === 'available').length;
      status.textContent = 'پویش کامل شد · ' + agents + ' ایجنت · ' + providers + ' سرویس مدل · ' + tools + ' ابزار · ' + payload.hostname;
    } catch (error) {
      status.textContent = 'شناسایی انجام نشد: ' + (error?.message || 'خطای ناشناخته');
    } finally {
      scan.disabled = false;
    }
  });

  if (window.councilCompanion?.isDesktop) {
    status.textContent = 'Companion فعال است؛ شناسایی خودکار آغاز می‌شود…';
    window.setTimeout(() => scan.click(), 450);
  } else {
    button.classList.add('browser-mode');
  }
})();