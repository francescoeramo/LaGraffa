(function () {
  'use strict';

  var CAT_LABELS = { 'politica-italiana': 'Italia', geopolitica: 'Mondo', conflitti: 'Conflitti', ai: 'Tecnologia', 'economia-tech': 'Economia', preferiti: 'Preferiti', 'leggi-dopo': 'Leggi dopo' };
  var CAT_DESCRIPTIONS = {
    all: ['Le notizie da seguire', 'Una selezione ordinata per freschezza, rilevanza e varietà delle fonti'],
    'politica-italiana': ['Dentro l’Italia', 'Politica, società e fatti rilevanti raccontati da fonti affidabili'],
    geopolitica: ['Scenari internazionali', 'Diplomazia, relazioni globali e cambiamenti che incidono anche sull’Italia'],
    conflitti: ['Le crisi aperte', 'Aggiornamenti distinti dal contesto: fatti, sviluppi e fonti da seguire'],
    ai: ['AI e innovazione', 'Tecnologie, ricerca e impatti concreti su lavoro, imprese e società'],
    'economia-tech': ['Mercati e imprese', 'Economia reale, finanza e innovazione con attenzione alle ricadute in Italia'],
    preferiti: ['Preferiti', 'Le notizie salvate su questo dispositivo'],
    'leggi-dopo': ['Leggi dopo', 'Gli articoli che hai scelto di approfondire']
  };
  var LANGUAGE_LABELS = { it: 'Italiano', en: 'English', es: 'Español' };
  var NO_HERO_CATS = { preferiti: true, 'leggi-dopo': true };
  var FAV_KEY = 'lagraffaFavoritesV2', LATER_KEY = 'lagraffaReadLaterV2', READ_KEY = 'lagraffaReadV2', THEME_KEY = 'lagraffaTheme', READER_KEY = 'lagraffaReaderPrefsV1';
  var READER_SIZES = ['sm', 'md', 'lg'];
  var REFRESH_MS = 60 * 60 * 1000;
  var activeCategory = 'all', currentModalNews = null, aiContent = null, showingAi = false;
  var searchTerm = '', sourceName = '', sortOrder = 'newest', lastFocusedElement = null, currentList = [];
  var LOW_VALUE_NEWS_RE = /\b(sconto|sconti|offerta|offerte|coupon|in saldo|discount|discounts|deal|deals|starter kit|lowest price|low price|price drop|percent off|where to buy|buy now|prime day|black friday|gossip|vip|celebrity|red carpet|oroscopo|reality show|phone accessories|fight stick|gaming controller)\b/i;
  var ALL_NEWS = (typeof NEWS === 'undefined' ? [] : NEWS).filter(function (news) {
    return news && news.id && news.title && news.url && !LOW_VALUE_NEWS_RE.test((news.title || '') + ' ' + (news.preview || '') + ' ' + (news.summary || ''));
  });
  var favs = readSet(FAV_KEY), later = readSet(LATER_KEY), read = readSet(READ_KEY);
  var readerPrefs = loadReaderPrefs();

  var ICONS = {
    moon: '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    sun: '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    bookmark: '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    fileText: '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>',
    languages: '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
    undo: '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
    loader: '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'
  };

  function setButtonLabel(button, iconName, text) {
    button.textContent = '';
    if (iconName && ICONS[iconName]) {
      var tpl = document.createElement('template');
      tpl.innerHTML = ICONS[iconName];
      if (tpl.content.firstChild) button.appendChild(tpl.content.firstChild);
    }
    if (text) button.appendChild(document.createTextNode(text));
  }

  function readSet(key) {
    try {
      return new Set(JSON.parse(localStorage.getItem(key) || '[]').filter(function (id) { return typeof id === 'string' && /^[a-f0-9]{20}$/.test(id); }));
    } catch (_) { return new Set(); }
  }
  function saveSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(Array.from(value))); } catch (_) { showToast('Impossibile salvare su questo dispositivo'); }
  }
  function loadReaderPrefs() {
    try {
      var raw = JSON.parse(localStorage.getItem(READER_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        return {
          size: READER_SIZES.indexOf(raw.size) !== -1 ? raw.size : 'md',
          serif: Boolean(raw.serif)
        };
      }
    } catch (_) { /* usa default */ }
    return { size: 'md', serif: false };
  }
  function saveReaderPrefs() {
    try { localStorage.setItem(READER_KEY, JSON.stringify(readerPrefs)); } catch (_) { /* opzionale */ }
  }
  function decodeEntities(value) { var area = document.createElement('textarea'), text = String(value || ''); area.innerHTML = text; text = area.value; area.innerHTML = text; return area.value; }
  function escapeHTML(value) { var d = document.createElement('div'); d.textContent = decodeEntities(value); return d.innerHTML; }
  function normalize(value) { return decodeEntities(value).toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function cleanText(text) { return decodeEntities(text).replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim(); }
  function formatBody(text) {
    return String(text || '').split(/\n{2,}/).map(cleanText).filter(Boolean).map(function (p) { return '<p>' + escapeHTML(p) + '</p>'; }).join('');
  }
  var AI_CACHE_PREFIX = 'lagraffa-ai-v5-', AI_CACHE_LEGACY_PREFIX = 'lagraffa-ai-v4-', AI_CACHE_MAX = 30;
  var fullBodies = new Map(), fullBodiesPromise = null;
  function getArticleBody(news) {
    if (news && typeof news.body === 'string' && news.body) return news.body;
    return (news && news.id && fullBodies.get(news.id)) || '';
  }
  function loadFullBodies() {
    if (fullBodiesPromise) return fullBodiesPromise;
    var ts = typeof NEWS_TIMESTAMP === 'undefined' ? 'current' : NEWS_TIMESTAMP;
    fullBodiesPromise = fetch('/news.json?t=' + encodeURIComponent(ts), { headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('Archivio non disponibile');
        return response.json();
      })
      .then(function (data) {
        if (data && Array.isArray(data.articles)) {
          data.articles.forEach(function (item) {
            if (item && typeof item.id === 'string' && /^[a-f0-9]{20}$/.test(item.id) && typeof item.body === 'string' && item.body) {
              fullBodies.set(item.id, item.body);
            }
          });
        }
        return fullBodies;
      })
      .catch(function () {
        fullBodiesPromise = null;
        return fullBodies;
      });
    return fullBodiesPromise;
  }
  function hashArticleContent(news) {
    if (news && typeof news.body_hash === 'string' && /^[a-f0-9]{8}$/.test(news.body_hash)) return news.body_hash;
    var input = String((news && news.title) || '') + '\n' + String((news && (getArticleBody(news) || news.summary)) || '');
    var hash = 2166136261;
    for (var i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
  }
  function cacheKey(news) { return AI_CACHE_PREFIX + news.id + '-' + hashArticleContent(news); }
  function pruneAiCache(maxEntries) {
    try {
      var keys = [], entries = [];
      for (var i = 0; i < localStorage.length; i += 1) keys.push(localStorage.key(i));
      keys.forEach(function (key) {
        if (!key) return;
        if (key.indexOf(AI_CACHE_LEGACY_PREFIX) === 0) { localStorage.removeItem(key); return; }
        if (key.indexOf(AI_CACHE_PREFIX) === 0) {
          var savedAt = 0;
          try {
            var item = JSON.parse(localStorage.getItem(key) || 'null');
            if (item && typeof item.savedAt === 'number') savedAt = item.savedAt;
          } catch (_) { savedAt = 0; }
          entries.push({ key: key, savedAt: savedAt });
        }
      });
      if (entries.length > maxEntries) {
        entries.sort(function (a, b) { return a.savedAt - b.savedAt; });
        for (var j = 0; j < entries.length - maxEntries; j += 1) localStorage.removeItem(entries[j].key);
      }
    } catch (_) { /* storage non disponibile */ }
  }
  function readAiCache(news) {
    try {
      var parsed = JSON.parse(localStorage.getItem(cacheKey(news)) || 'null');
      if (parsed && typeof parsed === 'object' && validGeneratedContent(parsed.data)) return parsed.data;
      return validGeneratedContent(parsed) ? parsed : null;
    } catch (_) { return null; }
  }
  function writeAiCache(news, data) {
    var key = cacheKey(news), payload = JSON.stringify({ savedAt: Date.now(), data: data });
    try {
      localStorage.setItem(key, payload);
      pruneAiCache(AI_CACHE_MAX);
    } catch (_) {
      pruneAiCache(Math.min(10, AI_CACHE_MAX));
      try { localStorage.setItem(key, payload); } catch (_ignored) { /* cache facoltativa */ }
    }
  }
  function safeExternalUrl(value) {
    try { var parsed = new URL(String(value || '')); return parsed.protocol === 'https:' ? parsed.href : ''; }
    catch (_) { return ''; }
  }
  function validGeneratedContent(value) {
    return value && typeof value === 'object' && typeof value.title === 'string' && typeof value.body === 'string'
      && value.title.length > 0 && value.title.length <= 600 && value.body.length > 0 && value.body.length <= 40000;
  }
  function articleLanguage(news, generated) {
    return generated ? 'it' : (LANGUAGE_LABELS[news && news.language] ? news.language : 'it');
  }
  function readingTime(news) {
    if (news && typeof news.reading_time === 'number' && news.reading_time >= 1) return Math.round(news.reading_time);
    var words = cleanText((news && (getArticleBody(news) || news.summary || news.preview)) || '').split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 220));
  }
  function isAnalysis(news) {
    return Boolean(news && (news.is_analysis || readingTime(news) >= 5));
  }
  function isFav(id) { return favs.has(id); }
  function isLater(id) { return later.has(id); }
  function isRead(id) { return read.has(id); }
  function markRead(id) { if (!isRead(id)) { read.add(id); saveSet(READ_KEY, read); } }

  var todayDate = document.getElementById('todayDate');
  var favCountEl = document.getElementById('favCount'), laterCountEl = document.getElementById('laterCount');
  var heroSection = document.getElementById('heroSection'), heroLayout = heroSection.querySelector('.hero-layout'), heroTitle = document.getElementById('heroTitle'), heroSummary = document.getElementById('heroSummary'), heroCat = document.getElementById('heroCat'), heroCatDot = document.getElementById('heroCatDot'), heroTime = document.getElementById('heroTime'), heroReadTime = document.getElementById('heroReadTime'), heroSource = document.getElementById('heroSource'), heroReadBtn = document.getElementById('heroReadBtn'), heroLaterBtn = document.getElementById('heroLaterBtn'), heroReadIndicator = document.getElementById('heroReadIndicator'), heroSide = document.getElementById('heroSide'), heroSideList = document.getElementById('heroSideList');
  var grid = document.getElementById('newsGrid'), modalOverlay = document.getElementById('modalOverlay'), modalEl = document.getElementById('modal'), modalScroll = document.getElementById('modalScroll') || modalEl, modalProgressBar = document.getElementById('modalProgressBar'), modalClose = document.getElementById('modalClose'), modalTitle = document.getElementById('modalTitle'), modalCat = document.getElementById('modalCat'), modalSource = document.getElementById('modalSource'), modalTime = document.getElementById('modalTime'), modalReadTime = document.getElementById('modalReadTime'), modalAiBanner = document.getElementById('modalAiBanner'), modalSkeleton = document.getElementById('modalSkeleton'), modalBody = document.getElementById('modalBody'), modalLink = document.getElementById('modalLink'), modalFavBtn = document.getElementById('modalFavBtn'), modalLaterBtn = document.getElementById('modalLaterBtn'), translateBtn = document.getElementById('translateBtn'), modalSourcesBlock = document.getElementById('modalSourcesBlock'), modalRelatedBlock = document.getElementById('modalRelatedBlock'), modalDisclosure = document.getElementById('modalDisclosure'), shareBtn = document.getElementById('shareBtn');
  var fontDecBtn = document.getElementById('fontDecBtn'), fontIncBtn = document.getElementById('fontIncBtn'), fontFaceBtn = document.getElementById('fontFaceBtn'), modalPrevBtn = document.getElementById('modalPrevBtn'), modalNextBtn = document.getElementById('modalNextBtn');
  var themeToggle = document.getElementById('themeToggle'), refreshBtn = document.getElementById('refreshBtn'), refreshTimer = document.getElementById('refreshTimer'), feedStatus = document.getElementById('feedStatus');
  var searchInput = document.getElementById('searchInput'), sourceFilter = document.getElementById('sourceFilter'), sortSelect = document.getElementById('sortOrder'), clearFilters = document.getElementById('clearFilters'), resultsCount = document.getElementById('resultsCount'), toast = document.getElementById('toast');

  function renderTodayDate() {
    if (!todayDate) return;
    var now = new Date();
    var formatted = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
    todayDate.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    todayDate.setAttribute('datetime', now.toISOString().slice(0, 10));
  }

  function updateSavedCounts() {
    var activeIds = new Set(ALL_NEWS.map(function (item) { return item.id; }));
    var favCount = 0, laterCount = 0;
    favs.forEach(function (id) { if (activeIds.has(id)) favCount += 1; });
    later.forEach(function (id) { if (activeIds.has(id)) laterCount += 1; });
    if (favCountEl) { favCountEl.textContent = String(favCount); favCountEl.hidden = favCount === 0; }
    if (laterCountEl) { laterCountEl.textContent = String(laterCount); laterCountEl.hidden = laterCount === 0; }
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () { toast.classList.remove('show'); }, 3500);
  }

  function formatRelativeTime(timestamp) {
    var seconds = Math.round((Number(timestamp || 0) * 1000 - Date.now()) / 1000);
    var absolute = Math.abs(seconds);
    var formatter = new Intl.RelativeTimeFormat('it', { numeric: 'auto' });
    if (absolute < 90) return 'poco fa';
    if (absolute < 3600) return formatter.format(Math.round(seconds / 60), 'minute');
    if (absolute < 86400) return formatter.format(Math.round(seconds / 3600), 'hour');
    return formatter.format(Math.round(seconds / 86400), 'day');
  }

  function updateFeedStatus() {
    if (refreshBtn.disabled) return;
    var generatedAt = Number(typeof NEWS_TIMESTAMP === 'undefined' ? 0 : NEWS_TIMESTAMP) * 1000;
    var ageMs = generatedAt ? Date.now() - generatedAt : Infinity;
    var meta = typeof FEED_META === 'undefined' ? null : FEED_META;
    var updateText = generatedAt ? 'Ultimo aggiornamento ' + formatRelativeTime(NEWS_TIMESTAMP) : 'Aggiornamento non disponibile';
    var sourceText = meta ? ' · ' + meta.successful_sources + '/' + meta.total_sources + ' fonti raggiunte' : '';
    feedStatus.className = 'feed-status';
    if (ageMs > 3 * REFRESH_MS) {
      feedStatus.classList.add('stale');
      feedStatus.textContent = updateText + '. Le notizie potrebbero essere obsolete' + sourceText;
      refreshTimer.textContent = 'Dati non aggiornati';
    } else if (ageMs > 90 * 60 * 1000) {
      feedStatus.classList.add('delayed');
      feedStatus.textContent = updateText + '. Aggiornamento in ritardo' + sourceText;
      refreshTimer.textContent = 'Aggiornamento in ritardo';
    } else {
      feedStatus.textContent = updateText + sourceText;
      var nextAt = generatedAt + REFRESH_MS;
      var minutes = Math.max(0, Math.ceil((nextAt - Date.now()) / 60000));
      refreshTimer.textContent = minutes ? 'Prossimo tra ~' + minutes + ' min' : 'Nuovi dati attesi';
    }
    if (meta && meta.failed_sources && meta.failed_sources.length) {
      feedStatus.title = 'Fonti temporaneamente non raggiunte: ' + meta.failed_sources.join(', ');
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#151412' : '#f7f4ee');
    setButtonLabel(themeToggle, theme === 'dark' ? 'sun' : 'moon', '');
    themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Usa tema chiaro' : 'Usa tema scuro');
    themeToggle.setAttribute('title', theme === 'dark' ? 'Tema chiaro' : 'Tema scuro');
  }
  var initialTheme = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(initialTheme === 'dark' ? 'dark' : 'light');
  themeToggle.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) { /* opzionale */ }
  });

  function selectCategory(category) {
    activeCategory = category;
    document.querySelectorAll('.cat-btn').forEach(function (button) {
      var selected = button.dataset.cat === activeCategory;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    renderAll();
  }
  document.querySelectorAll('.cat-btn').forEach(function (button) {
    button.addEventListener('click', function () { selectCategory(button.dataset.cat); document.getElementById('newsContent').scrollIntoView({ behavior: 'smooth' }); });
  });

  function populateSources() {
    Array.from(new Set(ALL_NEWS.map(function (news) { return news.source; }))).sort(function (a, b) { return a.localeCompare(b, 'it'); }).forEach(function (source) {
      var option = document.createElement('option');
      option.value = source;
      option.textContent = source;
      sourceFilter.appendChild(option);
    });
  }
  searchInput.addEventListener('input', function () { searchTerm = normalize(searchInput.value.trim()); renderAll(); });
  sourceFilter.addEventListener('change', function () { sourceName = sourceFilter.value; renderAll(); });
  sortSelect.addEventListener('change', function () { sortOrder = sortSelect.value; renderAll(); });
  clearFilters.addEventListener('click', function () {
    searchTerm = ''; sourceName = ''; sortOrder = 'newest';
    searchInput.value = ''; sourceFilter.value = ''; sortSelect.value = 'newest';
    searchInput.focus(); renderAll();
  });

  function toggleFav(id) {
    isFav(id) ? favs.delete(id) : favs.add(id);
    saveSet(FAV_KEY, favs); updateModalButtons(); renderAll();
    showToast(isFav(id) ? 'Aggiunta ai preferiti' : 'Rimossa dai preferiti');
  }
  function toggleLater(id) {
    isLater(id) ? later.delete(id) : later.add(id);
    saveSet(LATER_KEY, later); updateModalButtons(); renderAll();
    showToast(isLater(id) ? 'Aggiunta a Leggi dopo' : 'Rimossa da Leggi dopo');
  }

  function applyReaderPrefs() {
    modalBody.dataset.readerSize = readerPrefs.size;
    modalBody.classList.toggle('reader-serif', readerPrefs.serif);
    var sizeIdx = READER_SIZES.indexOf(readerPrefs.size);
    fontDecBtn.disabled = sizeIdx <= 0;
    fontIncBtn.disabled = sizeIdx >= READER_SIZES.length - 1;
    fontFaceBtn.setAttribute('aria-pressed', String(readerPrefs.serif));
    fontFaceBtn.textContent = readerPrefs.serif ? 'Sans' : 'Serif';
  }
  fontDecBtn.addEventListener('click', function () {
    var idx = READER_SIZES.indexOf(readerPrefs.size);
    if (idx > 0) { readerPrefs.size = READER_SIZES[idx - 1]; saveReaderPrefs(); applyReaderPrefs(); updateModalProgress(); }
  });
  fontIncBtn.addEventListener('click', function () {
    var idx = READER_SIZES.indexOf(readerPrefs.size);
    if (idx < READER_SIZES.length - 1) { readerPrefs.size = READER_SIZES[idx + 1]; saveReaderPrefs(); applyReaderPrefs(); updateModalProgress(); }
  });
  fontFaceBtn.addEventListener('click', function () {
    readerPrefs.serif = !readerPrefs.serif; saveReaderPrefs(); applyReaderPrefs(); updateModalProgress();
  });

  function updateModalButtons() {
    if (!currentModalNews) return;
    var favOn = isFav(currentModalNews.id), laterOn = isLater(currentModalNews.id);
    modalFavBtn.classList.toggle('fav-on', favOn);
    modalFavBtn.setAttribute('aria-pressed', String(favOn));
    modalFavBtn.setAttribute('aria-label', favOn ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti');
    modalLaterBtn.classList.toggle('later-on', laterOn);
    modalLaterBtn.setAttribute('aria-pressed', String(laterOn));
    modalLaterBtn.setAttribute('aria-label', laterOn ? 'Rimuovi da Leggi dopo' : 'Aggiungi a Leggi dopo');
    updateModalNav(currentModalNews);
  }

  function updateAiBanner(news, content) {
    if (!content) { modalAiBanner.hidden = true; modalAiBanner.textContent = ''; return; }
    modalAiBanner.hidden = false;
    var isTranslation = content.mode === 'translation' || (news && news.language !== 'it');
    modalAiBanner.textContent = isTranslation
      ? 'Traduzione integrale in italiano · Per verifiche e citazioni fa sempre fede l’articolo originale'
      : 'Sintesi AI generata dalla fonte originale · Per verifiche e citazioni fa sempre fede l’articolo originale';
  }

  function setModalContent(news, content) {
    modalTitle.textContent = decodeEntities(content && content.title || news.title);
    modalBody.innerHTML = formatBody(content && (content.body || content.summary) || getArticleBody(news) || news.preview || news.summary);
    modalTitle.lang = articleLanguage(news, Boolean(content));
    modalBody.lang = articleLanguage(news, Boolean(content));
    updateAiBanner(news, content);
    updateModalProgress();
  }

  function updateTranslateButton(news, hasCached, activeAi) {
    if (activeAi) {
      setButtonLabel(translateBtn, 'undo', 'Testo originale');
    } else if (hasCached) {
      setButtonLabel(translateBtn, news.language === 'it' ? 'fileText' : 'languages', news.language === 'it' ? 'Mostra sintesi AI' : 'Mostra traduzione');
    } else {
      setButtonLabel(translateBtn, news.language === 'it' ? 'fileText' : 'languages', news.language === 'it' ? 'Sintesi AI' : 'Traduci');
    }
  }

  function updateModalProgress() {
    if (!modalProgressBar || !modalScroll) return;
    var maxScroll = modalScroll.scrollHeight - modalScroll.clientHeight;
    var ratio = maxScroll > 8 ? Math.min(1, Math.max(0, modalScroll.scrollTop / maxScroll)) : 0;
    modalProgressBar.style.transform = 'scaleX(' + ratio.toFixed(3) + ')';
  }
  modalScroll.addEventListener('scroll', updateModalProgress, { passive: true });

  function updateModalNav(news) {
    var idx = currentList.findIndex(function (item) { return item.id === news.id; });
    modalPrevBtn.disabled = idx <= 0;
    modalNextBtn.disabled = idx === -1 || idx >= currentList.length - 1;
  }

  function navigateModal(delta) {
    if (!currentModalNews) return;
    var idx = currentList.findIndex(function (item) { return item.id === currentModalNews.id; });
    var nextIdx = idx + delta;
    if (idx !== -1 && nextIdx >= 0 && nextIdx < currentList.length) {
      openModal(currentList[nextIdx], null, true);
    }
  }
  modalPrevBtn.addEventListener('click', function () { navigateModal(-1); });
  modalNextBtn.addEventListener('click', function () { navigateModal(1); });

  function renderModalRelated(news) {
    modalRelatedBlock.textContent = '';
    var refs = Array.isArray(news.related_sources) ? news.related_sources : [];
    var validRefs = refs.filter(function (ref) { return ref && ref.source && safeExternalUrl(ref.url); });
    if (!validRefs.length) { modalRelatedBlock.hidden = true; return; }
    modalRelatedBlock.hidden = false;
    var strong = document.createElement('strong');
    strong.textContent = 'Altre fonti su questa storia:';
    modalRelatedBlock.appendChild(strong);
    validRefs.forEach(function (ref, index) {
      if (index > 0) modalRelatedBlock.appendChild(document.createTextNode('·'));
      var link = document.createElement('a');
      link.href = safeExternalUrl(ref.url);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = ref.source;
      modalRelatedBlock.appendChild(link);
    });
  }

  function openModal(news, trigger, updateHash) {
    if (!modalOverlay.classList.contains('open')) {
      lastFocusedElement = trigger || document.activeElement;
    }
    currentModalNews = news; aiContent = null; showingAi = false;
    markRead(news.id);
    modalCat.textContent = '';
    var dot = document.createElement('span');
    dot.className = 'cat-dot cat-dot-' + news.cat;
    dot.setAttribute('aria-hidden', 'true');
    modalCat.appendChild(dot);
    var catLabel = (CAT_LABELS[news.cat] || news.cat) + (news.language && news.language !== 'it' ? ' · ' + (LANGUAGE_LABELS[news.language] || news.language) : '');
    modalCat.appendChild(document.createTextNode(catLabel));
    modalCat.hidden = activeCategory !== 'all' && (!news.language || news.language === 'it');

    modalSource.textContent = news.source;
    modalTime.dataset.pubTs = news.pub_ts;
    modalTime.textContent = formatRelativeTime(news.pub_ts);
    modalReadTime.textContent = readingTime(news) + ' min di lettura';

    var safeNewsUrl = safeExternalUrl(news.url);
    modalLink.href = safeNewsUrl || '#'; modalLink.hidden = !safeNewsUrl;
    modalSkeleton.hidden = true; modalBody.hidden = false;
    applyReaderPrefs();
    setModalContent(news, null);
    if (!getArticleBody(news) && news.content_status === 'full') {
      loadFullBodies().then(function () {
        if (!currentModalNews || currentModalNews.id !== news.id || showingAi) return;
        if (getArticleBody(news)) setModalContent(news, null);
      });
    }

    modalDisclosure.textContent = news.content_status === 'full'
      ? 'Modalità lettura: testo esteso estratto dalla pagina pubblica dell’editore e ripulito dagli elementi di navigazione. Per citazioni e impaginazione fa sempre fede la fonte originale.'
      : 'La fonte non rende disponibile un testo esteso leggibile: qui è mostrata la sintesi completa del feed. Apri l’articolo originale per tutti i dettagli.';

    var cached = readAiCache(news);
    if (cached) aiContent = cached;
    updateTranslateButton(news, Boolean(cached), false);
    translateBtn.hidden = news.language === 'it' && news.content_status !== 'full';
    translateBtn.disabled = false;

    modalSourcesBlock.textContent = '';
    var strong = document.createElement('strong'); strong.textContent = 'Fonte utilizzata:';
    modalSourcesBlock.appendChild(strong);
    if (safeNewsUrl) {
      var sourceLink = document.createElement('a'); sourceLink.href = safeNewsUrl; sourceLink.target = '_blank'; sourceLink.rel = 'noopener noreferrer'; sourceLink.textContent = news.source;
      modalSourcesBlock.appendChild(sourceLink);
    } else {
      var sourceNameText = document.createElement('span'); sourceNameText.textContent = news.source; modalSourcesBlock.appendChild(sourceNameText);
    }
    renderModalRelated(news);

    modalFavBtn.onclick = function () { toggleFav(news.id); };
    modalLaterBtn.onclick = function () { toggleLater(news.id); };
    shareBtn.onclick = function () { shareNews(news); };
    updateModalButtons();
    updateModalNav(news);

    modalOverlay.classList.add('open'); modalOverlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modalScroll.scrollTop = 0;
    window.requestAnimationFrame(updateModalProgress);
    modalClose.focus();
    if (updateHash !== false && history.replaceState) history.replaceState(null, '', '#article=' + encodeURIComponent(news.id));
  }

  translateBtn.addEventListener('click', function () {
    if (!currentModalNews) return;
    if (aiContent) {
      showingAi = !showingAi;
      setModalContent(currentModalNews, showingAi ? aiContent : null);
      updateTranslateButton(currentModalNews, true, showingAi);
      return;
    }
    var requestedNews = currentModalNews;
    var aiUrl = '/api/ai?id=' + encodeURIComponent(requestedNews.id) + '&v=' + encodeURIComponent(hashArticleContent(requestedNews));
    translateBtn.disabled = true;
    setButtonLabel(translateBtn, 'loader', requestedNews.language === 'it' ? 'Sintesi in corso…' : 'Traduzione in corso…');
    modalSkeleton.hidden = false; modalBody.hidden = true;
    fetch(aiUrl, { method: 'GET', headers: { Accept: 'application/json' } })
      .then(function (response) { return response.json().catch(function () { return {}; }).then(function (data) { if (!response.ok) throw new Error(data.error || 'Servizio non disponibile'); return data; }); })
      .then(function (data) {
        if (!currentModalNews || currentModalNews.id !== requestedNews.id) return;
        if (!validGeneratedContent(data)) throw new Error('Risposta del servizio non valida');
        aiContent = data; showingAi = true;
        writeAiCache(requestedNews, data);
        modalSkeleton.hidden = true; modalBody.hidden = false;
        setModalContent(requestedNews, data);
        updateTranslateButton(requestedNews, true, true);
        translateBtn.disabled = false;
      })
      .catch(function (error) {
        if (currentModalNews && currentModalNews.id === requestedNews.id) {
          modalSkeleton.hidden = true; modalBody.hidden = false;
          setButtonLabel(translateBtn, requestedNews.language === 'it' ? 'fileText' : 'languages', 'Riprova');
          translateBtn.disabled = false;
        }
        showToast(error.message || 'Elaborazione non disponibile');
      });
  });

  function shareNews(news) {
    var shareUrl = location.origin + location.pathname + '#article=' + encodeURIComponent(news.id);
    if (navigator.share) {
      navigator.share({ title: decodeEntities(news.title), text: decodeEntities(news.summary), url: shareUrl }).catch(function () { /* annullamento volontario */ });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(function () { showToast('Link copiato'); }).catch(function () { showToast('Impossibile copiare il link'); });
    } else { showToast('Condivisione non supportata dal browser'); }
  }

  function closeModal() {
    var closingNewsId = currentModalNews && currentModalNews.id;
    modalOverlay.classList.remove('open'); modalOverlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = ''; currentModalNews = null;
    if (location.hash.indexOf('#article=') === 0 && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    renderAll();
    if (lastFocusedElement && document.contains(lastFocusedElement)) lastFocusedElement.focus();
    else if (closingNewsId) {
      var replacementTrigger = document.querySelector('[data-news-id="' + closingNewsId + '"] .card-open-btn');
      if (replacementTrigger) replacementTrigger.focus();
    }
  }
  modalClose.addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', function (event) { if (event.target === modalOverlay) closeModal(); });
  document.addEventListener('keydown', function (event) {
    if (!modalOverlay.classList.contains('open')) return;
    if (event.key === 'Escape') { closeModal(); return; }
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.altKey && !event.ctrlKey && !event.metaKey) {
      var activeTag = document.activeElement && document.activeElement.tagName;
      if (!activeTag || !/^(INPUT|SELECT|TEXTAREA)$/.test(activeTag)) {
        event.preventDefault();
        navigateModal(event.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
    }
    if (event.key !== 'Tab') return;
    var focusable = Array.from(modalOverlay.querySelectorAll('button:not([disabled]), a[href]')).filter(function (item) { return item.offsetParent !== null; });
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  function renderHero(list) {
    if (!list || !list.length) { heroSection.hidden = true; return 0; }
    var lead = list[0];
    var sideItems = list.slice(1, 4);
    heroSection.hidden = false;
    heroLayout.classList.toggle('hero-single', sideItems.length === 0);
    heroCatDot.className = 'cat-dot cat-dot-' + lead.cat;
    heroTitle.textContent = decodeEntities(lead.title);
    heroSummary.textContent = decodeEntities(lead.preview || lead.summary);
    heroTitle.lang = articleLanguage(lead, false);
    heroSummary.lang = articleLanguage(lead, false);
    heroCat.textContent = CAT_LABELS[lead.cat] || lead.cat;
    heroTime.dataset.pubTs = lead.pub_ts;
    heroTime.textContent = formatRelativeTime(lead.pub_ts);
    heroReadTime.textContent = readingTime(lead) + ' min';
    heroSource.textContent = lead.source;
    heroReadBtn.onclick = function () { openModal(lead, heroReadBtn); };

    var laterOn = isLater(lead.id);
    heroLaterBtn.classList.toggle('later-on', laterOn);
    heroLaterBtn.setAttribute('aria-pressed', String(laterOn));
    setButtonLabel(heroLaterBtn, 'bookmark', laterOn ? 'Salvata' : 'Leggi dopo');
    heroLaterBtn.onclick = function () { toggleLater(lead.id); };
    heroReadIndicator.hidden = !isRead(lead.id);

    heroSideList.textContent = '';
    heroSide.hidden = sideItems.length === 0;
    sideItems.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'hero-side-item';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hero-side-btn';
      btn.lang = articleLanguage(item, false);

      var meta = document.createElement('div');
      meta.className = 'hero-side-meta';
      if (activeCategory === 'all') {
        var dot = document.createElement('span');
        dot.className = 'cat-dot cat-dot-' + item.cat;
        dot.setAttribute('aria-hidden', 'true');
        meta.appendChild(dot);
      }
      var src = document.createElement('span'); src.textContent = item.source; meta.appendChild(src);
      var timeEl = document.createElement('time'); timeEl.dataset.pubTs = item.pub_ts; timeEl.textContent = formatRelativeTime(item.pub_ts); meta.appendChild(timeEl);
      var rt = document.createElement('span'); rt.textContent = readingTime(item) + ' min'; meta.appendChild(rt);

      var headline = document.createElement('h3');
      headline.className = 'hero-side-headline';
      headline.textContent = decodeEntities(item.title);

      btn.appendChild(meta);
      btn.appendChild(headline);
      btn.addEventListener('click', function () { openModal(item, btn); });
      li.appendChild(btn);
      heroSideList.appendChild(li);
    });
    return 1 + sideItems.length;
  }

  function buildCard(news, isFeature) {
    var card = document.createElement('article'), wasRead = isRead(news.id), laterOn = isLater(news.id);
    card.className = 'news-card cat-' + news.cat + (wasRead ? ' card-read' : '') + (isFeature ? ' card-feature' : '');
    card.dataset.newsId = news.id;
    var language = articleLanguage(news, false);
    var mins = readingTime(news);
    var analysisBadge = isAnalysis(news) ? '<span class="card-analysis-badge">Approfondimento</span>' : '';
    var languageBadge = language !== 'it' ? '<span class="card-language" lang="' + language + '">' + escapeHTML(LANGUAGE_LABELS[language]) + '</span>' : '';
    var readBadge = wasRead ? '<span class="card-read-badge" title="Già letta" aria-label="Già letta">' + ICONS.check + '</span>' : '';
    var relatedNote = '';
    if (Array.isArray(news.related_sources) && news.related_sources.length) {
      var names = news.related_sources.map(function (ref) { return ref && ref.source; }).filter(Boolean);
      if (names.length) relatedNote = '<p class="card-related-note">Anche su ' + escapeHTML(names.join(', ')) + '</p>';
    }

    card.innerHTML =
      '<div class="card-body">' +
        '<div class="card-topline">' +
          '<span class="card-cat-wrap"><span class="cat-dot" aria-hidden="true"></span><span class="card-cat-badge">' + escapeHTML(CAT_LABELS[news.cat] || news.cat) + '</span></span>' +
          '<span class="card-badges">' + analysisBadge + languageBadge + readBadge + '</span>' +
        '</div>' +
        '<h3 class="card-title"><button class="card-open-btn" type="button" lang="' + language + '">' + escapeHTML(news.title) + '</button></h3>' +
        '<p class="card-summary" lang="' + language + '">' + escapeHTML(news.preview || news.summary) + '</p>' +
        relatedNote +
      '</div>' +
      '<div class="card-footer">' +
        '<span class="card-source">' + escapeHTML(news.source) + '</span>' +
        '<span class="card-footer-right">' +
          '<time class="card-time" data-pub-ts="' + escapeHTML(news.pub_ts) + '" datetime="' + escapeHTML(news.published_at || '') + '">' + escapeHTML(formatRelativeTime(news.pub_ts)) + '</time>' +
          '<span class="card-readtime">' + mins + ' min</span>' +
          '<button class="card-later-btn' + (laterOn ? ' later-on' : '') + '" type="button" aria-pressed="' + String(laterOn) + '" aria-label="' + (laterOn ? 'Rimuovi da Leggi dopo' : 'Aggiungi a Leggi dopo') + '">' + ICONS.bookmark + '</button>' +
        '</span>' +
      '</div>';

    card.querySelector('.card-topline').hidden = activeCategory !== 'all' && !analysisBadge && !languageBadge && !wasRead;
    var openButton = card.querySelector('.card-open-btn');
    openButton.addEventListener('click', function () { openModal(news, openButton); });
    card.querySelector('.card-later-btn').addEventListener('click', function () { toggleLater(news.id); });
    return card;
  }

  function getFiltered() {
    var filtered = ALL_NEWS.filter(function (news) {
      if (activeCategory === 'preferiti' && !isFav(news.id)) return false;
      if (activeCategory === 'leggi-dopo' && !isLater(news.id)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'preferiti' && activeCategory !== 'leggi-dopo' && !(Array.isArray(news.categories) ? news.categories : [news.cat]).includes(activeCategory)) return false;
      if (sourceName && news.source !== sourceName) return false;
      if (searchTerm && normalize(news.title + ' ' + news.summary + ' ' + news.source).indexOf(searchTerm) === -1) return false;
      return true;
    });
    return filtered.sort(function (a, b) {
      if (sortOrder === 'relevance') return (b.score || 0) - (a.score || 0) || (b.pub_ts || 0) - (a.pub_ts || 0);
      return (b.pub_ts || 0) - (a.pub_ts || 0);
    });
  }

  function renderAll() {
    var description = CAT_DESCRIPTIONS[activeCategory], filtered = getFiltered();
    currentList = filtered;
    var hasFilters = Boolean(searchTerm || sourceName), noHero = NO_HERO_CATS[activeCategory] || hasFilters;
    document.body.classList.toggle('section-view', activeCategory !== 'all');
    document.getElementById('sectionTitle').textContent = description[0];
    document.getElementById('sectionDescription').textContent = description[1];
    updateSavedCounts();

    var heroConsumed = noHero ? renderHero(null) : renderHero(filtered);
    grid.textContent = '';
    var shown = noHero ? filtered : filtered.slice(heroConsumed);
    resultsCount.textContent = filtered.length + (filtered.length === 1 ? ' notizia trovata' : ' notizie trovate');

    if (!shown.length) {
      if (!noHero && heroConsumed > 0) return;
      var empty = document.createElement('p'); empty.className = 'empty-state';
      empty.textContent = hasFilters ? 'Nessuna notizia corrisponde ai filtri' : 'Non ci sono ancora notizie in questa sezione';
      grid.appendChild(empty); return;
    }

    var featureIndex = (!noHero && shown.length >= 4) ? shown.findIndex(isAnalysis) : -1;
    shown.forEach(function (news, index) { grid.appendChild(buildCard(news, index === featureIndex)); });
  }

  function updateVisibleTimes() {
    document.querySelectorAll('[data-pub-ts]').forEach(function (element) {
      element.textContent = formatRelativeTime(element.dataset.pubTs);
    });
  }

  renderTodayDate(); populateSources(); updateFeedStatus(); renderAll();
  window.setInterval(function () { updateFeedStatus(); updateVisibleTimes(); }, 60 * 1000);
  var scheduleIdle = window.requestIdleCallback || function (fn) { return window.setTimeout(fn, 1500); };
  if (ALL_NEWS.some(function (news) { return !news.body && news.content_status === 'full'; })) {
    scheduleIdle(function () { loadFullBodies(); });
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* offline opzionale */ });
    });
  }
  var hashMatch = location.hash.match(/^#article=([^&]+)$/);
  if (hashMatch) {
    try {
      var linkedId = decodeURIComponent(hashMatch[1]);
      if (/^[a-f0-9]{20}$/.test(linkedId)) {
        var linkedNews = ALL_NEWS.find(function (news) { return news.id === linkedId; });
        if (linkedNews) openModal(linkedNews, null, false);
      }
    } catch (_) { /* hash non valido: ignora */ }
  }
})();
