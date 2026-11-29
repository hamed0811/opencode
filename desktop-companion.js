(() => {
  const button = document.getElementById('companionBtn');
  const modal = document.getElementById('companionModal');
  const close = document.getElementById('closeCompanion');
  const scan = document.getElementById('scanCompanion');
  const status = document.getElementById('companionStatus');
  const results = document.getElementById('companionResults');
  if (!button || !modal) return;
  const open = () => { modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); };
  const hide = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); };
  button.addEventListener('click', open);
  close.addEventListener('click', hide);
  modal.addEventListener('click', event => { if (event.target === modal) hide(); });
  scan.addEventListener('click', async () => {
    if (!window.councilCompanion?.detectLocalTools) {
      status.textContent = 'این صفحه در حالت وب اجرا می‌شود؛ برای شناسایی ابزارهای ویندوز، برنامه دسکتاپ را اجرا کنید.';
      results.innerHTML = '';
      return;
    }
    scan.disabled = true; status.textContent = 'در حال بررسی PATH ویندوز و نسخه ابزارها…'; results.innerHTML = '';
    try {
      const payload = await window.councilCompanion.detectLocalTools();
      results.innerHTML = payload.agents.map(item => `<div class="companion-result ${item.status}"><strong>${item.name}</strong><small>${item.status === 'available' ? `${item.details.command} · ${item.details.version}` : 'پیدا نشد'}</small></div>`).join('');
      const count = payload.agents.filter(item => item.status === 'available').length;
      status.textContent = `${count} ابزار پیدا شد · ${payload.hostname} · فقط شناسایی، بدون خواندن Secret`;
    } catch (error) { status.textContent = 'شناسایی انجام نشد؛ دسترسی Companion را بررسی کنید.'; }
    scan.disabled = false;
  });

  // Desktop mode performs a safe discovery on startup. It only checks
  // executable names available through PATH and asks each tool for --version.
  // It never reads project files, credentials, prompts, or environment secrets.
  if (window.councilCompanion?.isDesktop) {
    status.textContent = 'Companion فعال است؛ شناسایی خودکار آغاز می‌شود…';
    window.setTimeout(() => scan.click(), 450);
  } else {
    button.classList.add('browser-mode');
  }

  const startMobile = document.getElementById('startMobileCompanion');
  const stopMobile = document.getElementById('stopMobileCompanion');
  const pairPanel = document.getElementById('mobilePairPanel');
  const pairCode = document.getElementById('mobilePairCode');
  const pairAddresses = document.getElementById('mobilePairAddresses');
  const pairExpiry = document.getElementById('mobilePairExpiry');
  startMobile?.addEventListener('click', async () => {
    startMobile.disabled = true;
    startMobile.textContent = 'در حال راه‌اندازی…';
    try {
      const result = await window.councilCompanion.startMobileCompanion();
      if (!result?.ok) throw new Error(result?.error || 'mobile_companion_start_failed');
      const info = result.result;
      pairCode.textContent = info.pairCode;
      pairAddresses.innerHTML = '';
      for (const address of (info.addresses || [])) {
        const line = document.createElement('div');
        line.textContent = 'http://' + address + ':' + info.port;
        pairAddresses.append(line);
      }
      pairExpiry.textContent = 'اعتبار کد: ' + Math.floor(info.expiresInSeconds / 60) + ' دقیقه. فقط شبکه خصوصی و مورد اعتماد.';
      pairPanel.hidden = false;
      status.textContent = 'سرویس موبایل فعال است. کد را فقط در دستگاه خود وارد کنید.';
    } catch (error) { status.textContent = 'راه‌اندازی موبایل ناموفق بود: ' + error.message; }
    finally { startMobile.disabled = false; startMobile.textContent = 'تولید کد اتصال موبایل'; }
  });
  stopMobile?.addEventListener('click', async () => {
    stopMobile.disabled = true;
    try {
      const result = await window.councilCompanion.stopMobileCompanion();
      if (!result?.ok) throw new Error(result?.error || 'mobile_companion_stop_failed');
      pairPanel.hidden = true;
      status.textContent = 'اتصال موبایل قطع شد و دستگاه‌های جفت‌شده باطل شدند.';
    } catch (error) { status.textContent = 'قطع اتصال ناموفق بود: ' + error.message; }
    finally { stopMobile.disabled = false; }
  });

})();
