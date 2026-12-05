const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const appSource = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const swSource = fs.readFileSync(require.resolve('../sw.js'), 'utf8');

function setupApp(articles, fetchHandler) {
  const els = new Map();
  const storage = new Map();
  const localStorageMock = {
    get length() { return storage.size; },
    key(i) { return Array.from(storage.keys())[i] || null; },
    getItem(k) { return storage.has(k) ? storage.get(k) : null; },
    setItem(k, v) { storage.set(k, String(v)); },
    removeItem(k) { storage.delete(k); }
  };

  function makeEl(tag = 'div') {
    const el = {
      tagName: tag.toUpperCase(),
      classList: {
        _set: new Set(),
        add(...xs) { xs.forEach(x => this._set.add(x)); },
        remove(...xs) { xs.forEach(x => this._set.delete(x)); },
        toggle(x, f) { if (f === undefined) { if (this._set.has(x)) this._set.delete(x); else this._set.add(x); } else if (f) this._set.add(x); else this._set.delete(x); },
        contains(x) { return this._set.has(x); }
      },
      dataset: {},
      style: {},
      children: [],
      attrs: {},
      _listeners: {},
      _text: '',
      _innerHTML: '',
      get textContent() { return this._text; },
      set textContent(v) { this._text = String(v); },
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) {
        if (this.tagName === 'TEXTAREA') this.value = String(v);
        this._innerHTML = String(v);
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      addEventListener(ev, fn) { (this._listeners[ev] ||= []).push(fn); },
      querySelector() { return makeEl(); },
      querySelectorAll() { return []; },
      appendChild(child) {
        this.children.push(child);
        if (child && typeof child.textContent === 'string') this._text += child.textContent;
        return child;
      },
      focus() {}
    };
    return el;
  }

  const docMock = {
    documentElement: { setAttribute() {}, getAttribute() { return 'light'; } },
    body: { style: {}, classList: { toggle() {} } },
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl()); return els.get(id); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    createElement(tag) {
      if (tag === 'div') {
        const d = makeEl('div');
        return {
          set textContent(v) {
            d._text = String(v);
            d._innerHTML = String(v)
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
          },
          get innerHTML() { return d._innerHTML; }
        };
      }
      if (tag === 'template') return { content: { firstChild: makeEl('svg') }, innerHTML: '' };
      return makeEl(tag);
    },
    createTextNode(txt) { return { nodeType: 3, textContent: String(txt) }; },
    addEventListener() {},
    contains() { return true; }
  };

  const windowListeners = {};
  const swRegistrations = [];
  const ctx = vm.createContext({
    NEWS: articles,
    NEWS_TIMESTAMP: 1796471349,
    FEED_META: { successful_sources: 25, total_sources: 26, failed_sources: [] },
    localStorage: localStorageMock,
    document: docMock,
    window: {
      setTimeout: () => 1,
      clearTimeout() {},
      setInterval: () => 1,
      requestAnimationFrame: fn => fn(),
      addEventListener(ev, fn) { (windowListeners[ev] ||= []).push(fn); },
      matchMedia: () => ({ matches: false })
    },
    navigator: {
      serviceWorker: {
        register: async path => { swRegistrations.push(path); }
      }
    },
    location: { hash: '', origin: 'https://lagraffa.vercel.app', protocol: 'https:', hostname: 'lagraffa.vercel.app', pathname: '/', search: '' },
    history: { replaceState() {} },
    Intl, Math, Number, String, Array, Set, Map, JSON, Date, RegExp, URL, encodeURIComponent, decodeURIComponent,
    fetch: fetchHandler
  });
  vm.runInContext(appSource, ctx);
  return { els, windowListeners, swRegistrations };
}

test('app.js lazy-loads full body from news.json once and handles network failure gracefully', async () => {
  const id = 'a'.repeat(20);
  const article = {
    id, cat: 'politica-italiana', title: 'Notizia senza body inline',
    summary: 'Sommario RSS completo.', preview: 'Anteprima iniziale visibile subito.',
    content_status: 'full', source: 'ANSA', url: 'https://www.ansa.it/story',
    pub_ts: 1796471300, language: 'it', score: 2, reading_time: 4, body_hash: '11223344'
  };

  let failNext = true;
  const fetchUrls = [];
  const app = setupApp([article], async url => {
    fetchUrls.push(url);
    if (failNext) throw new Error('offline');
    return {
      ok: true,
      json: async () => ({
        articles: [{ id, body: 'Primo paragrafo completo.\n\nSecondo paragrafo dettagliato.' }]
      })
    };
  });

  // Trigger SW load listener
  assert.ok(app.windowListeners.load);
  await app.windowListeners.load[0]();
  assert.deepEqual(app.swRegistrations, ['/sw.js']);

  // First open during network failure keeps preview and resets promise so later retry works
  app.els.get('heroReadBtn').onclick();
  assert.match(app.els.get('modalBody').innerHTML, /Anteprima iniziale visibile subito/);
  await new Promise(r => setTimeout(r, 10));
  assert.equal(fetchUrls.length, 1);
  assert.equal(fetchUrls[0], '/news.json?t=1796471349');

  // Close and reopen when network recovers -> fetches once, upgrades modalBody
  app.els.get('modalClose')._listeners.click[0]();
  failNext = false;
  app.els.get('heroReadBtn').onclick();
  await new Promise(r => setTimeout(r, 10));
  assert.equal(fetchUrls.length, 2);
  assert.match(app.els.get('modalBody').innerHTML, /Primo paragrafo completo/);
  assert.match(app.els.get('modalBody').innerHTML, /Secondo paragrafo dettagliato/);

  // Reopen again -> reuses in-memory Map, no third fetch
  app.els.get('modalClose')._listeners.click[0]();
  app.els.get('heroReadBtn').onclick();
  await new Promise(r => setTimeout(r, 10));
  assert.equal(fetchUrls.length, 2);
  assert.match(app.els.get('modalBody').innerHTML, /Secondo paragrafo dettagliato/);
});

function setupSw(fetchImpl, initialCaches = {}) {
  const store = new Map();
  for (const [name, entries] of Object.entries(initialCaches)) {
    store.set(name, new Map(Object.entries(entries)));
  }
  const cachesMock = {
    async open(name) {
      if (!store.has(name)) store.set(name, new Map());
      const map = store.get(name);
      return {
        async match(key) { const k = typeof key === 'string' ? key : key.url; return map.get(k); },
        async put(key, val) { const k = typeof key === 'string' ? key : key.url; map.set(k, val); },
        async addAll(urls) { urls.forEach(u => map.set(u, new Response('cached', { status: 200 }))); }
      };
    },
    async keys() { return Array.from(store.keys()); },
    async delete(name) { return store.delete(name); }
  };

  const listeners = {};
  let skipped = false, claimed = false;
  const selfMock = {
    location: { origin: 'https://lagraffa.vercel.app' },
    addEventListener(type, fn) { listeners[type] = fn; },
    async skipWaiting() { skipped = true; },
    clients: { async claim() { claimed = true; } }
  };

  vm.runInNewContext(swSource, {
    self: selfMock,
    caches: cachesMock,
    fetch: fetchImpl,
    URL,
    Response,
    Promise,
    Set
  });

  return {
    listeners, store, cachesMock,
    get skipped() { return skipped; },
    get claimed() { return claimed; }
  };
}

test('sw.js handles install, activate cleanup, bypass rules, network-first data and cache-first assets', async () => {
  let online = true;
  const fetchCalls = [];
  const sw = setupSw(async req => {
    const url = typeof req === 'string' ? req : req.url;
    fetchCalls.push(url);
    if (!online) throw new Error('network down');
    const body = url.includes('news.js') ? 'var NEWS_TIMESTAMP=2;' : 'font-bytes';
    return {
      ok: true,
      status: 200,
      type: 'basic',
      body,
      clone() { return { ...this }; },
      async text() { return body; }
    };
  }, {
    'lagraffa-static-v0': { '/old.css': {} },
    'stale-temp': { '/x': {} }
  });

  // Install & activate
  let installWait;
  sw.listeners.install({ waitUntil(p) { installWait = p; } });
  await installWait;
  assert.equal(sw.skipped, true);
  assert.ok(sw.store.get('lagraffa-static-v1').has('/style.css?v=6'));

  let activateWait;
  sw.listeners.activate({ waitUntil(p) { activateWait = p; } });
  await activateWait;
  assert.equal(sw.claimed, true);
  assert.equal(sw.store.has('lagraffa-static-v0'), false);
  assert.equal(sw.store.has('stale-temp'), false);

  // Bypass rules
  for (const request of [
    { method: 'POST', url: 'https://lagraffa.vercel.app/api/ai', cache: 'default' },
    { method: 'GET', url: 'https://evil.example/news.js', cache: 'default' },
    { method: 'GET', url: 'https://lagraffa.vercel.app/api/ai?id=aaa', cache: 'default' },
    { method: 'GET', url: 'https://lagraffa.vercel.app/api/refresh?after=1', cache: 'default' },
    { method: 'GET', url: 'https://lagraffa.vercel.app/news.json?t=123', cache: 'no-store' }
  ]) {
    let responded = false;
    sw.listeners.fetch({ request, respondWith() { responded = true; } });
    assert.equal(responded, false, `must not intercept ${request.method} ${request.url}`);
  }

  // Network-first on /news.js?t=999 -> caches under /news.js and falls back offline
  let dataPromise;
  sw.listeners.fetch({
    request: { method: 'GET', url: 'https://lagraffa.vercel.app/news.js?t=999', cache: 'default', mode: 'no-cors' },
    respondWith(p) { dataPromise = p; }
  });
  const liveRes = await dataPromise;
  assert.equal(await liveRes.text(), 'var NEWS_TIMESTAMP=2;');
  assert.ok(sw.store.get('lagraffa-data-v1').has('/news.js'));

  online = false;
  let offlinePromise;
  sw.listeners.fetch({
    request: { method: 'GET', url: 'https://lagraffa.vercel.app/news.js?t=1000', cache: 'default', mode: 'no-cors' },
    respondWith(p) { offlinePromise = p; }
  });
  const offlineRes = await offlinePromise;
  assert.equal(await offlineRes.text(), 'var NEWS_TIMESTAMP=2;');

  // Cache-first on /fonts/newsreader-latin-ext.woff2 -> 1 fetch for 2 requests
  online = true;
  fetchCalls.length = 0;
  const fontReq = { method: 'GET', url: 'https://lagraffa.vercel.app/fonts/newsreader-latin-ext.woff2', cache: 'default' };
  let fontP1, fontP2;
  sw.listeners.fetch({ request: fontReq, respondWith(p) { fontP1 = p; } });
  await fontP1;
  sw.listeners.fetch({ request: fontReq, respondWith(p) { fontP2 = p; } });
  await fontP2;
  assert.equal(fetchCalls.length, 1);
});
