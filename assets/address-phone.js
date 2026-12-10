(() => {
  if (window.__dieselCraftAddressPhoneReady) return;
  window.__dieselCraftAddressPhoneReady = true;

  const isRu = (document.documentElement.lang || '').toLowerCase().startsWith('ru');
  const t = (uk, ru) => (isRu ? ru : uk);

  const attributionKey = 'dieselCraftAttribution';
  const attributionTtlMs = 90 * 24 * 60 * 60 * 1000;
  const attributionParams = ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

  const readAttribution = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(attributionKey) || 'null');
      if (!saved || Date.now() - saved.captured_at > attributionTtlMs) return {};
      return saved;
    } catch {
      return {};
    }
  };

  const captureAttribution = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fresh = {};
      attributionParams.forEach((key) => {
        const value = params.get(key);
        if (value) fresh[key] = value.slice(0, 200);
      });
      if (!Object.keys(fresh).length) return;
      // A new ad click replaces the previous one so conversions are credited to the latest campaign.
      window.localStorage.setItem(attributionKey, JSON.stringify({
        ...fresh,
        landing_page: window.location.pathname,
        captured_at: Date.now(),
      }));
    } catch {
      // Storage can be unavailable in private mode; links still work without attribution.
    }
  };

  captureAttribution();
  window.dieselCraftGetAttribution = () => {
    const attribution = readAttribution();
    const result = {};
    attributionParams.concat('landing_page').forEach((key) => {
      if (attribution[key]) result[key] = attribution[key];
    });
    return result;
  };
  // Both service points. Every phone link on the site must keep pointing at its own number.
  const branches = [
    { id: 'primiska', tel: '+380933838363', label: '+380 93 383 83 63', local: '093 383 83 63', name: t('Приміська', 'Приміська'), full: t('Приміська, 1', 'Приміська, 1') },
    { id: 'liski', tel: '+380933838373', label: '+380 93 383 83 73', local: '093 383 83 73', name: t('Ліски', 'Лески'), full: t('с. Ліски', 'с. Лески') },
  ];
  const phone = branches[0]; // default for generic "call us" links
  const normalizeTel = (value) => String(value || '').replace(/^tel:/i, '').replace(/[\s()-]/g, '');
  const branchByTel = (value) => branches.find((branch) => branch.tel === normalizeTel(value));
  const branchByMapHref = (href) => (/%D0%97%D0%B0%D0%B1%D0%BE%D0%BB%D0%BE%D1%82%D0%BD|Заболотн/i.test(href || '') ? 'liski' : 'primiska');

  const getLeadClickData = (link) => {
    const rawHref = link.getAttribute('href') || '';
    const href = rawHref.trim();
    if (!href) return null;

    const normalizedHref = href.toLowerCase();
    if (normalizedHref.startsWith('tel:')) {
      return {
        event: 'click_phone',
        contact_channel: 'phone',
        contact_value: href.replace(/^tel:/i, ''),
        branch: (branchByTel(href) || phone).id,
      };
    }

    if (normalizedHref.startsWith('viber:')) {
      return {
        event: 'click_viber',
        contact_channel: 'viber',
      };
    }

    try {
      const url = new URL(href, window.location.href);
      const host = url.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 't.me' || normalizedHref.startsWith('tg:')) {
        return {
          event: 'click_telegram',
          contact_channel: 'telegram',
        };
      }
      if (host === 'wa.me' || host === 'api.whatsapp.com') {
        return {
          event: 'click_whatsapp',
          contact_channel: 'whatsapp',
        };
      }
      if ((host === 'google.com' || host === 'maps.google.com') && normalizedHref.includes('maps')) {
        return {
          event: 'click_map',
          contact_channel: 'map',
          branch: branchByMapHref(href),
        };
      }
    } catch {
      return null;
    }

    return null;
  };

  const pushLeadClickEvent = (link, clickData) => {
    try {
      window.dataLayer = window.dataLayer || [];
      const attribution = window.dieselCraftGetAttribution();
      const ctaLocation = link.closest('.dc-mobile-actions')
        ? 'mobile_sticky'
        : link.closest('#main-header')
          ? 'header'
          : link.closest('.hero-section, .page-hero')
            ? 'hero'
            : link.closest('.utp-section')
              ? 'utp'
              : link.closest('.callcta-section, .services-cta, .engine-cta')
                ? 'section_cta'
                : 'content';
      const deviceType = window.matchMedia('(max-width: 767px)').matches
        ? 'mobile'
        : window.matchMedia('(max-width: 1024px)').matches
          ? 'tablet'
          : 'desktop';
      window.dataLayer.push({
        ...clickData,
        phone_number: clickData.contact_channel === 'phone' ? clickData.contact_value : undefined,
        cta_location: ctaLocation,
        device_type: deviceType,
        landing_page: window.location.pathname,
        service: (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) || undefined,
        gclid: attribution.gclid,
        gbraid: attribution.gbraid,
        wbraid: attribution.wbraid,
        utm_source: attribution.utm_source,
        utm_medium: attribution.utm_medium,
        utm_campaign: attribution.utm_campaign,
        utm_term: attribution.utm_term,
        utm_content: attribution.utm_content,
        first_landing_page: attribution.landing_page,
        link_url: link.href || link.getAttribute('href') || '',
        link_text: link.textContent.trim().replace(/\s+/g, ' ').slice(0, 120),
        page_path: window.location.pathname,
        page_title: document.title,
      });
    } catch {
      // Analytics failures must never interfere with native link behavior.
    }
  };

  const trackLeadClick = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest('a[href]');
    if (!link) return;
    const clickData = getLeadClickData(link);
    if (clickData) pushLeadClickEvent(link, clickData);
  };

  const syncPhoneLinks = () => {
    document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
      // Links that already point at one of the branch numbers stay as they are;
      // only legacy / malformed numbers are normalised to the main line.
      if (branchByTel(link.getAttribute('href'))) return;
      link.setAttribute('href', `tel:${phone.tel}`);
    });
  };

  const initEngineMenuCollapse = () => {
    document.querySelectorAll('.engine-menu-panel').forEach((panel, index) => {
      if (panel.dataset.engineCollapseReady === 'true') return;
      const head = panel.querySelector('.engine-menu-head');
      const grid = panel.querySelector('.engine-menu-grid');
      const footer = panel.querySelector('.engine-menu-footer');
      if (!head || !grid) return;

      panel.dataset.engineCollapseReady = 'true';
      const contentId = `engine-menu-content-${index + 1}`;
      grid.id = grid.id || contentId;
      if (footer) footer.id = footer.id || `${contentId}-footer`;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'engine-menu-collapse';
      panel.classList.add('is-collapsed');
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', footer ? `${grid.id} ${footer.id}` : grid.id);
      button.innerHTML = '<span>' + t('Розгорнути', 'Развернуть') + '</span><svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 8L6 4L10 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      head.appendChild(button);

      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const collapsed = panel.classList.toggle('is-collapsed');
        button.setAttribute('aria-expanded', String(!collapsed));
        button.querySelector('span').textContent = collapsed ? t('Розгорнути', 'Развернуть') : t('Згорнути', 'Свернуть');
      });
    });
  };

  const getPartnersHref = (nav) => {
    const contactsLink = nav.querySelector('a[href$="contacts.html"], a[href*="contacts.html#"]');
    const contactsHref = contactsLink?.getAttribute('href') || '';
    if (contactsHref) return contactsHref.replace(/contacts\.html.*/, 'partners.html');

    const path = window.location.pathname.replace(/\\/g, '/');
    if (path.includes('/poslugy/dvyguny/')) return '../../partners.html';
    if (path.includes('/poslugy/')) return '../partners.html';
    return 'partners.html';
  };

  const initPartnersNavLink = () => {
    document.querySelectorAll('.desktop-nav').forEach((nav) => {
      if (nav.querySelector('a[href$="partners.html"]')) return;
      const contactsLink = Array.from(nav.querySelectorAll('a.nav-link')).find((link) => (link.getAttribute('href') || '').includes('contacts.html'));
      if (!contactsLink) return;

      const partnersLink = document.createElement('a');
      partnersLink.href = getPartnersHref(nav);
      partnersLink.className = 'nav-link dc-partners-nav-link';
      partnersLink.textContent = t('Партнерам', 'Партнёрам');
      nav.insertBefore(partnersLink, contactsLink);
    });

    document.querySelectorAll('#mobile-menu nav, .dc-site-mobile-menu nav').forEach((nav) => {
      if (nav.querySelector('a[href$="partners.html"]')) return;
      const contactsLink = Array.from(nav.querySelectorAll('a.mobile-nav-link')).find((link) => (link.getAttribute('href') || '').includes('contacts.html'));
      if (!contactsLink) return;

      const partnersLink = document.createElement('a');
      partnersLink.href = getPartnersHref(nav);
      partnersLink.className = 'mobile-nav-link dc-partners-nav-link';
      partnersLink.setAttribute('data-close-menu', '');
      partnersLink.textContent = t('Партнерам', 'Партнёрам');
      nav.insertBefore(partnersLink, contactsLink);
    });
  };

  const initMobileFloatingActions = () => {
    if (document.querySelector('.dc-mobile-actions')) return;

    const bar = document.createElement('div');
    bar.className = 'dc-mobile-actions';
    bar.setAttribute('aria-label', t('Швидкі дії DIESEL-CRAFT', 'Быстрые действия DIESEL-CRAFT'));
    bar.innerHTML = `
      <div class="dc-mobile-actions-shell">
        ${branches.map((branch) => `<a href="tel:${branch.tel}" class="dc-mobile-action-call" data-phone-fixed data-branch="${branch.id}" aria-label="${t('Подзвонити в DIESEL-CRAFT', 'Позвонить в DIESEL-CRAFT')}: ${branch.full}, ${branch.label}">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 8.81 19.79 19.79 0 01.09 2.19 2 2 0 012 0h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 14v2.92z" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span><strong>${branch.name}</strong><small>${branch.local}</small></span>
        </a>`).join('')}
        <button type="button" class="dc-mobile-action-message" data-open-lead aria-label="${t('Залишити онлайн-заявку', 'Оставить онлайн-заявку')}">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.5a8 8 0 01-11.78 7.05L4 20l1.45-4.12A8 8 0 1120 11.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
          <span><strong>${t('Заявка', 'Заявка')}</strong><small>${t('Передзвонимо', 'Перезвоним')}</small></span>
        </button>
      </div>
    `;
    document.body.appendChild(bar);

    const syncVisibility = () => {
      const menuIsOpen = Boolean(document.querySelector('#mobile-menu.open, .dc-site-mobile-menu.open'));
      const activeElement = document.activeElement;
      const formIsActive = activeElement instanceof Element && Boolean(activeElement.closest('form'));
      bar.classList.toggle('is-hidden', menuIsOpen || formIsActive);
    };

    document.querySelectorAll('#mobile-menu, .dc-site-mobile-menu').forEach((menu) => {
      new MutationObserver(syncVisibility).observe(menu, {
        attributes: true,
        attributeFilter: ['class'],
      });
    });
    document.addEventListener('focusin', syncVisibility);
    document.addEventListener('focusout', () => requestAnimationFrame(syncVisibility));
    syncVisibility();
  };

  const init = () => {
    initPartnersNavLink();
    initMobileFloatingActions();
    syncPhoneLinks();
    initEngineMenuCollapse();
    document.addEventListener('click', trackLeadClick, { capture: true, passive: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();