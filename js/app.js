(() => {
  'use strict';

  // V2 Google Calendar / Apps Script JSON swap: change only this URL.
  const DATA_URL = './data/tasks.json';

  const STORAGE_COMPLETED_KEY = 'deskGlance.completed.v1';
  const STORAGE_CACHE_KEY = 'deskGlance.tasksCache.v1';
  const CLOCK_INTERVAL_MS = 15 * 1000;
  const POLL_INTERVAL_MS = 15 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const landscapeQuery = window.matchMedia('(orientation: landscape) and (min-width: 560px)');

  const els = {
    topDate: document.getElementById('topDate'),
    topClock: document.getElementById('topClock'),
    railDate: document.getElementById('railDate'),
    railClock: document.getElementById('railClock'),
    syncBtnPortrait: document.getElementById('syncBtnPortrait'),
    syncDotPortrait: document.getElementById('syncDotPortrait'),
    syncLabelPortrait: document.getElementById('syncLabelPortrait'),
    syncBtnLandscape: document.getElementById('syncBtnLandscape'),
    syncDotLandscape: document.getElementById('syncDotLandscape'),
    syncLabelLandscape: document.getElementById('syncLabelLandscape'),
    spotlightSlot: document.getElementById('spotlightSlot'),
    statusBanner: document.getElementById('statusBanner'),
    activeList: document.getElementById('activeList'),
    emptyState: document.getElementById('emptyState'),
    completedSection: document.getElementById('completedSection'),
    completedCount: document.getElementById('completedCount'),
    completedList: document.getElementById('completedList'),
  };

  const state = {
    items: [],
    completedIds: loadCompletedState(),
    lastSyncAt: null,
    syncStatus: 'idle', // 'ok' | 'offline' | 'error' | 'idle'
    clockTimerId: null,
    pollTimerId: null,
    isFetching: false,
  };

  const dateFmtShort = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const monthDayFmt = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  });

  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  function loadCompletedState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_COMPLETED_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveCompletedState() {
    try {
      window.localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(state.completedIds));
    } catch (_) {
      // Ignore storage quota or private-mode errors.
    }
  }

  function loadCachedPayload() {
    try {
      const raw = window.localStorage.getItem(STORAGE_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.items) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveCachedPayload(payload) {
    try {
      window.localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage errors.
    }
  }

  function parseLocalDate(isoDate) {
    if (typeof isoDate !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const date = new Date(year, month, day);
    if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
      return null;
    }
    return date;
  }

  function getDaysUntil(isoDate, now) {
    const due = parseLocalDate(isoDate);
    if (!due) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((due.getTime() - today.getTime()) / MS_PER_DAY);
  }

  function getUrgencyTier(item, daysUntil) {
    if (item.type === 'bill_due') {
      if (daysUntil !== null && daysUntil <= 3) return 0;
      return 3;
    }
    if (item.type === 'stmt_ready') return 1;
    if (item.type === 'appointment') return 2;
    return 4;
  }

  function sortItems(items, now) {
    return items
      .map((item, idx) => {
        const daysUntil = getDaysUntil(item.dueDate, now);
        return {
          item,
          idx,
          daysUntil,
          tier: getUrgencyTier(item, daysUntil),
        };
      })
      .sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        const aHasDate = a.daysUntil !== null;
        const bHasDate = b.daysUntil !== null;
        if (aHasDate && bHasDate && a.daysUntil !== b.daysUntil) {
          return a.daysUntil - b.daysUntil;
        }
        if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
        return a.idx - b.idx;
      });
  }

  function buildPills(item, daysUntil) {
    const pills = [];
    const dueObj = parseLocalDate(item.dueDate);

    if (item.type === 'bill_due') {
      let label = 'Bill Due';
      if (daysUntil !== null) {
        if (daysUntil < 0) {
          label = `Overdue ${Math.abs(daysUntil)}d`;
        } else if (daysUntil === 0) {
          label = 'Due Today';
        } else if (daysUntil === 1) {
          label = 'Due Tomorrow';
        } else {
          label = `Due in ${daysUntil}d`;
        }
      }
      pills.push({ text: label, variant: 'bill_due' });
      if (dueObj && daysUntil !== null && daysUntil > 1) {
        pills.push({ text: monthDayFmt.format(dueObj), variant: 'neutral' });
      }
    } else if (item.type === 'stmt_ready') {
      pills.push({ text: 'Statement Ready', variant: 'stmt_ready' });
      if (daysUntil !== null) {
        let dueText = '';
        if (daysUntil < 0) dueText = `Overdue ${Math.abs(daysUntil)}d`;
        else if (daysUntil === 0) dueText = 'Due Today';
        else if (daysUntil === 1) dueText = 'Tomorrow';
        else if (dueObj) dueText = `Due ${monthDayFmt.format(dueObj)}`;
        if (dueText) pills.push({ text: dueText, variant: 'neutral' });
      }
    } else if (item.type === 'appointment') {
      let datePart = '';
      if (daysUntil === 0) datePart = 'Today';
      else if (daysUntil === 1) datePart = 'Tomorrow';
      else if (daysUntil !== null && daysUntil < 0) datePart = `${Math.abs(daysUntil)}d ago`;
      else if (dueObj) datePart = dateFmtShort.format(dueObj);

      const timePart = item.time ? String(item.time).trim() : '';
      const combined = [datePart, timePart].filter(Boolean).join(' • ');
      if (combined) {
        pills.push({ text: combined, variant: 'appointment' });
      }
    } else if (item.dueDate && daysUntil !== null) {
      let label = '';
      if (daysUntil < 0) label = `Overdue ${Math.abs(daysUntil)}d`;
      else if (daysUntil === 0) label = 'Today';
      else if (daysUntil === 1) label = 'Tomorrow';
      else label = `In ${daysUntil}d`;
      pills.push({ text: label, variant: 'neutral' });
    }

    return pills;
  }

  function createSvgUse(symbolId) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', `#${symbolId}`);
    svg.appendChild(use);
    return svg;
  }

  function createCardElement(entry, isDone) {
    const { item, daysUntil } = entry;
    const type = ['bill_due', 'stmt_ready', 'appointment', 'todo'].includes(item.type)
      ? item.type
      : 'todo';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `card card--${type}${isDone ? ' is-done' : ''}`;
    btn.setAttribute('role', 'listitem');
    btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
    btn.dataset.id = item.id;

    const iconWrap = document.createElement('span');
    iconWrap.className = 'card-icon';
    iconWrap.setAttribute('aria-hidden', 'true');

    if (type === 'todo') {
      const box = document.createElement('span');
      box.className = 'todo-box';
      if (isDone) {
        box.appendChild(createSvgUse('icon-check'));
      }
      iconWrap.appendChild(box);
    } else if (type === 'bill_due') {
      iconWrap.appendChild(createSvgUse(isDone ? 'icon-check' : 'icon-bill'));
    } else if (type === 'stmt_ready') {
      iconWrap.appendChild(createSvgUse(isDone ? 'icon-check' : 'icon-stmt'));
    } else {
      iconWrap.appendChild(createSvgUse(isDone ? 'icon-check' : 'icon-appt'));
    }

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = item.title ?? 'Untitled reminder';
    body.appendChild(title);

    if (item.subtitle && String(item.subtitle).trim() !== '') {
      const sub = document.createElement('p');
      sub.className = 'card-subtitle';
      sub.textContent = String(item.subtitle).trim();
      body.appendChild(sub);
    }

    const pills = buildPills(item, daysUntil);
    if (pills.length > 0) {
      const metaRow = document.createElement('div');
      metaRow.className = 'card-meta-row';
      for (const pill of pills) {
        const span = document.createElement('span');
        span.className = `pill pill--${pill.variant}`;
        span.textContent = pill.text;
        metaRow.appendChild(span);
      }
      body.appendChild(metaRow);
    }

    btn.appendChild(iconWrap);
    btn.appendChild(body);
    btn.addEventListener('click', () => toggleItemDone(item.id));
    return btn;
  }

  function toggleItemDone(id) {
    if (!id) return;
    if (state.completedIds[id]) {
      delete state.completedIds[id];
    } else {
      state.completedIds[id] = true;
    }
    saveCompletedState();
    render();
  }

  function updateClock() {
    const now = new Date();
    const dateStr = dateFmtShort.format(now);
    const timeStr = timeFmt.format(now);
    els.topDate.textContent = dateStr;
    els.topClock.textContent = timeStr;
    els.railDate.textContent = dateStr;
    els.railClock.textContent = timeStr;
  }

  function updateSyncIndicators() {
    const dots = [els.syncDotPortrait, els.syncDotLandscape];
    const labels = [els.syncLabelPortrait, els.syncLabelLandscape];

    let dotClass = 'sync-dot';
    let labelText = 'Sync';
    let bannerText = '';

    if (state.syncStatus === 'ok') {
      dotClass = 'sync-dot is-ok';
      labelText = state.lastSyncAt ? timeFmt.format(state.lastSyncAt) : 'Synced';
    } else if (state.syncStatus === 'offline') {
      dotClass = 'sync-dot is-offline';
      labelText = 'Offline';
      bannerText = 'Offline — showing saved reminders';
    } else if (state.syncStatus === 'error') {
      dotClass = 'sync-dot is-error';
      labelText = 'Retry';
      bannerText = 'Could not refresh reminders — tap Sync to retry';
    }

    for (const dot of dots) dot.className = dotClass;
    for (const label of labels) label.textContent = labelText;

    if (bannerText) {
      els.statusBanner.textContent = bannerText;
      els.statusBanner.hidden = false;
    } else {
      els.statusBanner.hidden = true;
    }
  }

  function render() {
    const now = new Date();
    const sorted = sortItems(state.items, now);
    const active = [];
    const completed = [];

    for (const entry of sorted) {
      if (state.completedIds[entry.item.id]) {
        completed.push(entry);
      } else {
        active.push(entry);
      }
    }

    const isLandscape = landscapeQuery.matches;
    let spotlightEntry = null;

    if (isLandscape) {
      spotlightEntry = active.find((e) => e.item.type !== 'todo') ?? active[0] ?? null;
    }

    // Render Landscape Spotlight
    els.spotlightSlot.textContent = '';
    if (spotlightEntry) {
      els.spotlightSlot.appendChild(createCardElement(spotlightEntry, false));
    } else {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'spotlight-empty';
      const t = document.createElement('p');
      t.className = 'empty-title';
      t.textContent = 'All caught up';
      const s = document.createElement('p');
      s.className = 'empty-sub';
      s.textContent = 'Nothing urgent right now';
      emptyBox.appendChild(t);
      emptyBox.appendChild(s);
      els.spotlightSlot.appendChild(emptyBox);
    }

    // Render Active Feed (exclude spotlighted item in landscape to prevent duplication)
    const feedItems = spotlightEntry
      ? active.filter((e) => e.item.id !== spotlightEntry.item.id)
      : active;

    els.activeList.textContent = '';
    for (const entry of feedItems) {
      els.activeList.appendChild(createCardElement(entry, false));
    }

    const showEmpty = active.length === 0 || (isLandscape && feedItems.length === 0 && completed.length === 0);
    els.emptyState.hidden = !showEmpty;
    if (showEmpty && isLandscape && spotlightEntry) {
      els.emptyState.querySelector('.empty-title').textContent = 'No other items';
      els.emptyState.querySelector('.empty-sub').textContent = 'Next Up is shown on the left';
    } else if (showEmpty) {
      els.emptyState.querySelector('.empty-title').textContent = 'All caught up';
      els.emptyState.querySelector('.empty-sub').textContent = 'No active reminders';
    }

    // Render Completed Section
    els.completedList.textContent = '';
    if (completed.length > 0) {
      els.completedSection.hidden = false;
      els.completedCount.textContent = String(completed.length);
      for (const entry of completed) {
        els.completedList.appendChild(createCardElement(entry, true));
      }
    } else {
      els.completedSection.hidden = true;
      els.completedCount.textContent = '0';
    }

    updateSyncIndicators();
  }

  async function loadTasks() {
    if (state.isFetching) return;
    state.isFetching = true;

    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!data || !Array.isArray(data.items)) {
        throw new Error('Invalid tasks payload');
      }
      state.items = data.items;
      state.lastSyncAt = new Date();
      state.syncStatus = navigator.onLine ? 'ok' : 'offline';
      saveCachedPayload(data);
    } catch (_) {
      const cached = loadCachedPayload();
      if (cached) {
        state.items = cached.items;
        state.syncStatus = 'offline';
      } else if (state.items.length > 0) {
        state.syncStatus = 'offline';
      } else {
        state.syncStatus = 'error';
      }
    } finally {
      state.isFetching = false;
      render();
    }
  }

  function startTimers() {
    stopTimers();
    state.clockTimerId = window.setInterval(() => {
      updateClock();
    }, CLOCK_INTERVAL_MS);

    state.pollTimerId = window.setInterval(() => {
      loadTasks();
    }, POLL_INTERVAL_MS);
  }

  function stopTimers() {
    if (state.clockTimerId !== null) {
      window.clearInterval(state.clockTimerId);
      state.clockTimerId = null;
    }
    if (state.pollTimerId !== null) {
      window.clearInterval(state.pollTimerId);
      state.pollTimerId = null;
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopTimers();
    } else {
      updateClock();
      loadTasks();
      startTimers();
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          // Ignore registration errors in unsupported contexts.
        });
      });
    }
  }

  function init() {
    // Hydrate immediately from local cache for instant first paint if available.
    const cached = loadCachedPayload();
    if (cached) {
      state.items = cached.items;
    }

    updateClock();
    render();

    els.syncBtnPortrait.addEventListener('click', loadTasks);
    els.syncBtnLandscape.addEventListener('click', loadTasks);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', loadTasks);
    window.addEventListener('offline', () => {
      state.syncStatus = 'offline';
      updateSyncIndicators();
    });

    if (typeof landscapeQuery.addEventListener === 'function') {
      landscapeQuery.addEventListener('change', render);
    } else if (typeof landscapeQuery.addListener === 'function') {
      landscapeQuery.addListener(render);
    }

    if (!document.hidden) {
      loadTasks();
      startTimers();
    }

    registerServiceWorker();
  }

  init();
})();
