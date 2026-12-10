(() => {
  if (window.__dieselCraftTelegramLeadsReady) return;
  window.__dieselCraftTelegramLeadsReady = true;

  const isRu = (document.documentElement.lang || '').toLowerCase().startsWith('ru');
  const t = (uk, ru) => (isRu ? ru : uk);

  const backupEndpoint = 'https://script.google.com/macros/s/AKfycbz8GGK0KJAMZnMXE-hHVzyO_VGtQmAyAAGIGeOg_4egQDyrk8Y53KJXe7E6ErxTAuztYA/exec';
  // Google Apps Script relay that posts leads to the Telegram group (see tools/telegram-relay/README.md).
  // The bot token lives only inside the relay; never put it into this public file.
  const telegramRelayEndpoint = 'https://script.google.com/macros/s/AKfycbwJw_TzkvRRBCvZjZj5xL8WObeCYvlDkzcfBT6YE__ngJbVzZsHo3lq55C5MbTj9i_H/exec';
  const defaultWhatsAppPhone = '380933838363';
  // Service points: the lead form's "branch" select uses these ids.
  const branchPhones = { primiska: '380933838363', liski: '380933838373' };
  const branchNames = { primiska: 'Приміська, 1', liski: t('с. Ліски', 'с. Лески') };
  const branchWord = t('Філіал', 'Филиал');

  const getVerifiedEndpoint = () => (
    window.DIESEL_CRAFT_LEAD_API_ENDPOINT
    || document.querySelector('meta[name="lead-api-endpoint"]')?.content
    || telegramRelayEndpoint
    || ''
  ).trim();

  const getBackupEndpoint = () => (
    window.DIESEL_CRAFT_TELEGRAM_ENDPOINT
    || document.querySelector('meta[name="telegram-leads-endpoint"]')?.content
    || backupEndpoint
  ).trim();

  const setButtonState = (button, pending) => {
    if (!button) return;
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent.trim();
    button.disabled = pending;
    button.style.opacity = pending ? '0.75' : '';
    button.style.cursor = pending ? 'wait' : '';
    if (pending) {
      button.textContent = t('Відправляємо...', 'Отправляем...');
    } else {
      button.textContent = button.dataset.originalText;
    }
  };

  const showFormStatus = (form, message, isError = false) => {
    let status = form.querySelector('[data-form-status]');
    if (!status) {
      status = document.createElement('p');
      status.dataset.formStatus = 'true';
      status.style.marginTop = '12px';
      status.style.fontSize = '0.9rem';
      status.style.fontWeight = '700';
      form.appendChild(status);
    }
    status.textContent = message;
    status.style.color = isError ? '#ef4444' : '#22c55e';
    return status;
  };

  const showFormFallback = (form) => {
    const status = showFormStatus(form, t('Не вдалося надіслати заявку. ', 'Не удалось отправить заявку. '), true);
    const callLink = document.createElement('a');
    const chosenBranch = form.querySelector('[name="branch"]')?.value;
    callLink.href = `tel:+${branchPhones[chosenBranch] || defaultWhatsAppPhone}`;
    callLink.textContent = t('Зателефонуйте нам', 'Позвоните нам');
    callLink.style.color = 'inherit';
    callLink.style.textDecoration = 'underline';

    const separator = document.createTextNode(t(' або ', ' или '));
    const messageLink = document.createElement('a');
    messageLink.href = `https://wa.me/${defaultWhatsAppPhone}`;
    messageLink.target = '_blank';
    messageLink.rel = 'noopener noreferrer';
    messageLink.textContent = t('напишіть у WhatsApp', 'напишите в WhatsApp');
    messageLink.style.color = 'inherit';
    messageLink.style.textDecoration = 'underline';

    status.replaceChildren(status.firstChild, callLink, separator, messageLink, '.');
  };

  const getLeadPayload = (form) => {
    const formData = new FormData(form);
    const serviceSelect = form.querySelector('[name="service"]');
    const service = serviceSelect?.value ? serviceSelect.selectedOptions[0].textContent.trim() : '';
    const branchSelect = form.querySelector('[name="branch"]');
    const branchId = branchSelect?.value || '';
    const branch = branchId ? branchSelect.selectedOptions[0].textContent.trim() : '';
    const attribution = typeof window.dieselCraftGetAttribution === 'function' ? window.dieselCraftGetAttribution() : {};

    return {
      source: form.dataset.leadSource || document.title,
      page_title: document.title,
      page_url: window.location.href,
      name: String(formData.get('name') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      service,
      branch,
      branch_id: branchId,
      car: String(formData.get('car') || '').trim(),
      message: String(formData.get('message') || '').trim(),
      submitted_at: new Date().toISOString(),
      lang: isRu ? 'ru' : 'uk',
      ...attribution,
    };
  };

  const addHoneypot = (form) => {
    if (form.querySelector('[data-lead-trap]')) return;
    const wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden;';
    const trap = document.createElement('input');
    trap.type = 'text';
    trap.name = 'company_website';
    trap.tabIndex = -1;
    trap.autocomplete = 'off';
    trap.setAttribute('data-lead-trap', '');
    wrap.appendChild(trap);
    form.appendChild(wrap);
  };

  document.querySelectorAll('form[data-lead-form]').forEach(addHoneypot);

  const attributionFields = ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

  const pushLeadEvent = (event, payload, channel) => {
    window.dataLayer = window.dataLayer || [];
    const base = {
      lead_source: payload.source,
      lead_service: payload.service || 'not_selected',
      lead_branch: payload.branch_id || 'not_selected',
      lead_channel: channel,
      landing_page: window.location.pathname,
      device_type: window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop',
    };
    attributionFields.forEach((key) => {
      if (payload[key]) base[key] = payload[key];
    });
    window.dataLayer.push({ event, ...base });
    // Unified conversion event: use this one (not the two below) as the Google Ads form conversion trigger.
    if (event === 'lead_form_submit_success' || event === 'lead_form_whatsapp_open') {
      window.dataLayer.push({ event: 'form_submit', ...base });
    }
  };

  // What goes over the wire. `source` is extended with the branch so that relays that do not know the
  // `branch` field yet still show it to the manager; `source_raw` keeps the original value.
  const toWire = (payload) => {
    if (!payload.branch_id) return payload;
    return {
      ...payload,
      source_raw: payload.source,
      source: `${payload.source} · ${branchWord}: ${branchNames[payload.branch_id] || payload.branch}`,
    };
  };

  const sendBackupLead = (payload) => {
    const endpoint = getBackupEndpoint();
    if (!endpoint) return;

    const body = JSON.stringify(toWire(payload));
    try {
      if (navigator.sendBeacon?.(endpoint, new Blob([body], { type: 'text/plain;charset=utf-8' }))) return;
      fetch(endpoint, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body,
      }).catch(() => {});
    } catch {
      // The user-facing fallback below remains available if the backup webhook is unavailable.
    }
  };

  const sendVerifiedLead = async (endpoint, payload) => {
    // text/plain keeps this a "simple" CORS request (no preflight), which Apps Script web apps require.
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(toWire(payload)),
    });
    if (!response.ok) throw new Error(`Lead endpoint returned ${response.status}`);
    const result = await response.json().catch(() => null);
    if (!result || result.ok !== true) throw new Error('Lead endpoint rejected the lead');
  };

  const notify = (form, type, payload) => {
    form.dispatchEvent(new CustomEvent(`dc:lead-${type}`, { bubbles: true, detail: { payload } }));
  };

  const openWhatsApp = (payload, form) => {
    const phone = form.dataset.whatsappPhone || defaultWhatsAppPhone;
    const lines = [
      'Нова заявка з сайту DIESEL-CRAFT',
      `Сторінка: ${payload.source}`,
      `Ім\'я: ${payload.name || 'не вказано'}`,
      `Телефон: ${payload.phone}`,
      payload.branch ? `Філіал: ${payload.branch}` : '',
      payload.service ? `Послуга: ${payload.service}` : '',
      payload.car ? `Авто: ${payload.car}` : '',
      payload.message ? `Проблема: ${payload.message}` : '',
      isRu ? 'Мова сайту: RU' : '',
    ].filter(Boolean);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
    const popup = window.open(url, '_blank');
    if (popup) popup.opener = null;
    if (!popup) window.location.assign(url);
  };

  const startedForms = new WeakSet();

  document.addEventListener('focusin', (event) => {
    const field = event.target instanceof Element ? event.target : null;
    const form = field?.closest('form[data-lead-form]');
    if (!form || startedForms.has(form)) return;

    startedForms.add(form);
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'lead_form_start',
      lead_source: form.dataset.leadSource || document.title,
      page_path: window.location.pathname,
      page_title: document.title,
    });
  }, { capture: true });

  document.addEventListener('submit', async (event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form?.matches('form[data-lead-form]')) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    // Bots fill hidden fields; pretend success so they do not retry, and send nothing.
    if (form.querySelector('[data-lead-trap]')?.value) {
      form.reset();
      showFormStatus(form, t('Заявку відправлено. Майстер скоро звʼяжеться з вами.', 'Заявка отправлена. Мастер скоро свяжется с вами.'));
      return;
    }

    const payload = getLeadPayload(form);
    const phoneField = form.querySelector('[name="phone"]');
    const phoneDigits = payload.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      phoneField?.focus();
      phoneField?.reportValidity();
      pushLeadEvent('lead_form_validation_error', payload, 'form');
      showFormStatus(form, t('Вкажіть коректний номер телефону для звʼязку.', 'Укажите корректный номер телефона для связи.'), true);
      return;
    }

    const branchField = form.querySelector('[name="branch"]');
    if (branchField && !payload.branch_id) {
      branchField.focus();
      branchField.reportValidity?.();
      pushLeadEvent('lead_form_validation_error', payload, 'form');
      showFormStatus(form, t('Оберіть філіал, до якого звертаєтесь.', 'Выберите филиал, в который обращаетесь.'), true);
      return;
    }

    const submitButton = form.querySelector('[type="submit"]');
    const verifiedEndpoint = getVerifiedEndpoint();

    if (!verifiedEndpoint) {
      sendBackupLead(payload);
      openWhatsApp(payload, form);
      pushLeadEvent('lead_form_whatsapp_open', payload, 'whatsapp');
      form.reset();
      showFormStatus(form, t('Відкрили WhatsApp. Надішліть повідомлення, щоб майстер отримав заявку.', 'Открыли WhatsApp. Отправьте сообщение, чтобы мастер получил заявку.'));
      notify(form, 'whatsapp', payload);
      return;
    }

    setButtonState(submitButton, true);

    try {
      await sendVerifiedLead(verifiedEndpoint, payload);

      form.reset();
      pushLeadEvent('lead_form_submit_success', payload, 'telegram');
      showFormStatus(form, t('Заявку відправлено. Майстер скоро звʼяжеться з вами.', 'Заявка отправлена. Мастер скоро свяжется с вами.'));
      notify(form, 'success', payload);
    } catch {
      sendBackupLead(payload);
      pushLeadEvent('lead_form_submit_error', payload, 'telegram');
      showFormFallback(form);
      notify(form, 'error', payload);
    } finally {
      setButtonState(submitButton, false);
    }
  }, { capture: true });
})();