/* DIESEL-CRAFT landing helpers: live "open now" status and count-up numbers. */
(() => {
  const isRu = (document.documentElement.lang || '').toLowerCase().startsWith('ru');
  const t = (uk, ru) => (isRu ? ru : uk);

  // Mon–Fri 8:00–18:00, Sat 9:00–15:00, Sun closed (Europe/Kyiv). Index 0 = Sunday.
  const schedule = [null, [8, 18], [8, 18], [8, 18], [8, 18], [8, 18], [9, 15]];
  const dayNames = [t('Нд', 'Вс'), t('Пн', 'Пн'), t('Вт', 'Вт'), t('Ср', 'Ср'), t('Чт', 'Чт'), t('Пт', 'Пт'), t('Сб', 'Сб')];
  const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  const getOdesaTime = () => {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Kyiv',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23',
      }).formatToParts(new Date());
      const get = (type) => parts.find((p) => p.type === type)?.value;
      return { day: weekdayIndex[get('weekday')], minutes: Number(get('hour')) * 60 + Number(get('minute')) };
    } catch {
      const now = new Date();
      return { day: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
    }
  };

  const describeStatus = () => {
    const { day, minutes } = getOdesaTime();
    if (day === undefined || Number.isNaN(minutes)) return null;
    const today = schedule[day];
    if (today && minutes >= today[0] * 60 && minutes < today[1] * 60) {
      return { state: 'open', text: t(`Зараз відчинено · до ${today[1]}:00`, `Сейчас открыто · до ${today[1]}:00`) };
    }
    for (let offset = 0; offset < 7; offset += 1) {
      const target = (day + offset) % 7;
      const hours = schedule[target];
      if (!hours) continue;
      if (offset === 0 && minutes >= hours[1] * 60) continue;
      const when = offset === 0
        ? t('сьогодні', 'сегодня')
        : offset === 1
          ? t('завтра', 'завтра')
          : dayNames[target];
      return {
        state: 'closed',
        text: t(`Зараз зачинено · відчиняємось ${when} о ${hours[0]}:00`, `Сейчас закрыто · открываемся ${when} в ${hours[0]}:00`),
      };
    }
    return null;
  };

  const renderStatus = () => {
    const status = describeStatus();
    if (!status) return;
    document.querySelectorAll('[data-open-status]').forEach((box) => {
      box.dataset.state = status.state;
      const label = box.querySelector('[data-open-status-text]');
      if (label) label.textContent = status.text;
    });
  };

  const initCountUp = () => {
    const targets = document.querySelectorAll('[data-count-to]');
    if (!targets.length) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const run = (el) => {
      const to = Number(el.dataset.countTo);
      const from = Number(el.dataset.countFrom || 0);
      if (reduceMotion || !Number.isFinite(to)) { el.textContent = String(to); return; }
      const duration = 1400;
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = String(Math.round(from + (to - from) * eased));
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) { targets.forEach(run); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        run(entry.target);
      });
    }, { threshold: 0.6 });
    targets.forEach((el) => io.observe(el));
  };

  const init = () => {
    renderStatus();
    window.setInterval(renderStatus, 60 * 1000);
    initCountUp();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
