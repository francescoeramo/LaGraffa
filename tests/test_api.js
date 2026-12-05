const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const handler = require('../api/ai.js');

// Keep API tests independent of the changing RSS selection, while exercising
// the real news.json loader without touching the published archive.
const longItalianBody = Array.from({ length: 40 }, (_, i) => `Paragrafo italiano numero ${i + 10}: la fonte descrive fatti, dati economici del 2026 e dettagli verificabili sul territorio. `.repeat(6).trim()).join('\n\n');
const longEnglishBody = Array.from({ length: 16 }, (_, i) => `Paragraph ${i + 10}: researchers analyzed 2026 climate metrics showing a ${20 + i}% shift across 120 monitoring stations. `.repeat(6).trim()).join('\n\n');

const fixtureArticles = [
  { id: 'a'.repeat(20), title: 'Articolo italiano di prova', source: 'Test', language: 'it', content_status: 'full', body: 'Una notizia verificata descrive i fatti e il contesto della ricerca. '.repeat(20) },
  { id: 'b'.repeat(20), title: 'Research news', source: 'Test', language: 'en', content_status: 'feed', body: 'Researchers published a study explaining their methods and findings. '.repeat(8) },
  { id: 'c'.repeat(20), title: 'Approfondimento italiano esteso', source: 'Test', language: 'it', content_status: 'full', body: longItalianBody },
  { id: 'd'.repeat(20), title: 'Long international analysis', source: 'Test', language: 'en', content_status: 'full', body: longEnglishBody }
];
let originalCwd;
let fixtureDir;
test.before(() => {
  originalCwd = process.cwd();
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lagraffa-api-test-'));
  fs.writeFileSync(path.join(fixtureDir, 'news.json'), JSON.stringify({ articles: fixtureArticles }));
  process.chdir(fixtureDir);
});
test.after(() => {
  process.chdir(originalCwd);
  fs.rmSync(fixtureDir, { recursive: true, force: true });
});

function responseMock() {
  return {
    statusCode: 0, headers: {}, body: '',
    status(code) { this.statusCode = code; return this; },
    setHeader(key, value) { this.headers[key] = value; },
    end(value) { this.body = value; }
  };
}

function validHeaders(extra = {}) {
  return { host: 'example.com', origin: 'https://example.com', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...extra };
}

test('rejects methods other than GET and POST', async () => {
  const res = responseMock();
  await handler({ method: 'PUT', headers: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET, POST');
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('rejects cross-site and origin-less requests', async () => {
  let res = responseMock();
  await handler({ method: 'POST', headers: validHeaders({ 'sec-fetch-site': 'cross-site' }), body: {} }, res);
  assert.equal(res.statusCode, 403);
  res = responseMock();
  await handler({ method: 'POST', headers: { host: 'example.com', 'content-type': 'application/json' }, body: {} }, res);
  assert.equal(res.statusCode, 403);
});

test('requires a small JSON body containing only articleId', async () => {
  let res = responseMock();
  await handler({ method: 'POST', headers: validHeaders({ 'content-type': 'text/plain' }), body: { articleId: 'a'.repeat(20) } }, res);
  assert.equal(res.statusCode, 415);
  res = responseMock();
  await handler({ method: 'POST', headers: validHeaders(), body: { articleId: 'a'.repeat(20), text: 'arbitrary' } }, res);
  assert.equal(res.statusCode, 415);
});

test('rejects arbitrary or malformed article ids', async () => {
  const res = responseMock();
  await handler({ method: 'POST', headers: validHeaders(), body: { articleId: 'not-an-id' } }, res);
  assert.equal(res.statusCode, 400);
});

test('same-origin validation accepts only matching secure origins', () => {
  assert.equal(handler._test.isSameOrigin({ headers: validHeaders() }), true);
  assert.equal(handler._test.isSameOrigin({ headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' } }), true);
  assert.equal(handler._test.isSameOrigin({ headers: validHeaders({ origin: 'https://evil.example' }) }), false);
  assert.equal(handler._test.isSameOrigin({ headers: validHeaders({ origin: 'http://example.com' }) }), false);
});

test('rate limiter bounds active client records and frees expired entries', () => {
  const entries = handler._test.requestsByIp;
  entries.clear();
  try {
    for (let i = 0; i < 1000; i++) entries.set(`fixture-${i}`, [Date.now()]);
    assert.equal(handler._test.checkRateLimit({ headers: {}, socket: { remoteAddress: '192.0.2.20' } }).allowed, false);
    entries.set('fixture-0', [0]);
    assert.equal(handler._test.checkRateLimit({ headers: {}, socket: { remoteAddress: '192.0.2.20' } }).allowed, true);
    assert.equal(entries.size, 1000);
  } finally { entries.clear(); }
});

test('looks up article text in news.json before calling Groq', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  const article = handler._test.loadArticles().get('a'.repeat(20));
  assert.ok(article);
  let providerBody;
  global.fetch = async (_url, options) => {
    providerBody = JSON.parse(options.body);
    return {
      ok: true,
      async json() { return { choices: [{ message: { content: JSON.stringify({ title: 'Titolo', body: 'Sintesi verificata e fedele ai fatti della fonte. '.repeat(240) }) } }] }; }
    };
  };
  try {
    const res = responseMock();
    await handler({ method: 'POST', headers: validHeaders(), socket: { remoteAddress: '127.0.0.2' }, body: { articleId: article.id } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.match(providerBody.messages[1].content, /<articolo>/);
    assert.equal(providerBody.model, 'openai/gpt-oss-120b');
    assert.equal(providerBody.reasoning_effort, 'low');
    assert.equal(providerBody.include_reasoning, false);
    assert.equal(providerBody.max_completion_tokens, 2400);
    assert.equal(providerBody.response_format.type, 'json_object');
    assert.equal(JSON.parse(res.body).provider, 'groq');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('GET /api/ai returns CDN-cacheable JSON without rate limit headers', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  global.fetch = async () => ({
    ok: true,
    async json() { return { choices: [{ message: { content: JSON.stringify({ title: 'Titolo', body: 'Sintesi verificata e fedele ai fatti della fonte. '.repeat(240) }) } }] }; }
  });
  try {
    const res = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'a'.repeat(20)}&v=1a2b3c4d`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.10' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['Cache-Control'], /s-maxage=86400/);
    assert.match(res.headers['CDN-Cache-Control'], /s-maxage=86400/);
    assert.equal(res.headers['X-RateLimit-Remaining'], undefined);
    assert.equal(JSON.parse(res.body).provider, 'groq');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('GET /api/ai rejects unknown query params, duplicates, or malformed v', async () => {
  const cases = [
    `/api/ai?id=${'a'.repeat(20)}&extra=1`,
    `/api/ai?id=${'a'.repeat(20)}&id=${'a'.repeat(20)}`,
    `/api/ai?id=${'a'.repeat(20)}&v=bad`,
    `/api/ai?id=short`
  ];
  for (const url of cases) {
    const res = responseMock();
    await handler({
      method: 'GET',
      url,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.11' }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});

test('falls back across free Groq models on 429 and returns 429 with Retry-After when all fail', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  const calls = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ model: body.model, reasoning_effort: body.reasoning_effort });
    if (body.model === 'openai/gpt-oss-120b') {
      return { ok: false, status: 429, headers: new Headers({ 'retry-after': '18' }) };
    }
    return {
      ok: true,
      async json() { return { choices: [{ message: { content: JSON.stringify({ title: 'Titolo Qwen', body: 'Sintesi verificata e fedele ai fatti della fonte. '.repeat(240) }) } }] }; }
    };
  };
  try {
    const res = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'a'.repeat(20)}`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.12' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(calls, [
      { model: 'openai/gpt-oss-120b', reasoning_effort: 'low' },
      { model: 'qwen/qwen3.8-27b', reasoning_effort: 'none' }
    ]);
    assert.equal(JSON.parse(res.body).model, 'qwen/qwen3.8-27b');

    const exhaustedCalls = [];
    global.fetch = async (_url, options) => {
      exhaustedCalls.push(JSON.parse(options.body).model);
      return { ok: false, status: 429, headers: new Headers({ 'retry-after': '42' }) };
    };
    const res429 = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'a'.repeat(20)}`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.13' }
    }, res429);
    assert.equal(res429.statusCode, 429);
    assert.equal(res429.headers['Retry-After'], '42');
    assert.equal(res429.headers['Cache-Control'], 'no-store');
    assert.deepEqual(exhaustedCalls, handler._test.GROQ_MODELS);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('returns 413 with no-store when Groq rejects payload size', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  global.fetch = async () => ({ ok: false, status: 413, headers: new Headers() });
  try {
    const res = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'a'.repeat(20)}`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.14' }
    }, res);
    assert.equal(res.statusCode, 413);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('truncates long Italian articles at paragraph boundary within 15000 chars', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  assert.ok(longItalianBody.length > 15000);
  let sentContent = '';
  global.fetch = async (_url, options) => {
    sentContent = JSON.parse(options.body).messages[1].content;
    return {
      ok: true,
      async json() { return { choices: [{ message: { content: JSON.stringify({ title: 'Approfondimento', body: 'Sintesi completa dei fatti essenziali della notizia. '.repeat(80) }) } }] }; }
    };
  };
  try {
    const res = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'c'.repeat(20)}`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.15' }
    }, res);
    assert.equal(res.statusCode, 200);
    const articleSection = sentContent.split('<articolo>\n')[1].replace(/\n<\/articolo>$/, '');
    assert.ok(articleSection.length <= 15600);
    assert.ok(articleSection.length >= 12000);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('translates long foreign articles in sequential paragraph chunks', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = 'test';
  assert.ok(longEnglishBody.length > 7500);
  const requests = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    const chunkText = body.messages[1].content;
    const numbers = [...handler._test.numericTokens(chunkText)].join(' ');
    const filler = 'Traduzione integrale fedele in italiano di ogni passaggio della fonte originale. '.repeat(55);
    return {
      ok: true,
      async json() {
        return {
          choices: [{
            message: {
              content: JSON.stringify({
                title: 'Analisi internazionale estesa',
                body: `${filler} Dati: ${numbers}.`
              })
            }
          }]
        };
      }
    };
  };
  try {
    const res = responseMock();
    await handler({
      method: 'GET',
      url: `/api/ai?id=${'d'.repeat(20)}`,
      headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' },
      socket: { remoteAddress: '127.0.0.16' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(requests.length >= 2);
    assert.equal(requests[0].max_completion_tokens, 3600);
    assert.match(requests[1].messages[1].content, /Continua la traduzione integrale/);
    const payload = JSON.parse(res.body);
    assert.equal(payload.mode, 'translation');
    assert.equal(payload.title, 'Analisi internazionale estesa');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});

test('short foreign articles use free translation without a Groq key and pass valid MYMEMORY_EMAIL', async () => {
  const previousGroq = process.env.GROQ_API_KEY;
  const previousDeepL = process.env.DEEPL_API_KEY;
  const previousEmail = process.env.MYMEMORY_EMAIL;
  const previousFetch = global.fetch;
  delete process.env.GROQ_API_KEY;
  delete process.env.DEEPL_API_KEY;
  process.env.MYMEMORY_EMAIL = 'not-an-email';
  const article = handler._test.loadArticles().get('b'.repeat(20));
  assert.ok(article);
  const calledUrls = [];
  global.fetch = async url => {
    calledUrls.push(String(url));
    const source = new URL(String(url)).searchParams.get('q');
    return { ok: true, async json() { return { responseStatus: 200, responseData: { translatedText: `Traduzione italiana fedele: ${source}` } }; } };
  };
  try {
    let res = responseMock();
    await handler({ method: 'POST', headers: validHeaders(), socket: { remoteAddress: '127.0.0.3' }, body: { articleId: article.id } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(new URL(calledUrls[0]).searchParams.get('de'), null);

    calledUrls.length = 0;
    process.env.MYMEMORY_EMAIL = 'redazione@example.org';
    res = responseMock();
    await handler({ method: 'GET', url: `/api/ai?id=${article.id}`, headers: { host: 'example.com', 'sec-fetch-site': 'same-origin' }, socket: { remoteAddress: '127.0.0.17' } }, res);
    assert.equal(res.statusCode, 200);
    const payload = JSON.parse(res.body);
    assert.equal(payload.provider, 'mymemory');
    assert.equal(payload.mode, 'translation');
    assert.ok(calledUrls.length >= 2);
    assert.ok(calledUrls.every(url => new URL(url).searchParams.get('de') === 'redazione@example.org'));
  } finally {
    global.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousGroq;
    if (previousDeepL === undefined) delete process.env.DEEPL_API_KEY; else process.env.DEEPL_API_KEY = previousDeepL;
    if (previousEmail === undefined) delete process.env.MYMEMORY_EMAIL; else process.env.MYMEMORY_EMAIL = previousEmail;
  }
});

test('translation chunks respect the MyMemory 500-byte limit', () => {
  const chunks = handler._test.chunksByUtf8Bytes('È una frase con caratteri multibyte. '.repeat(40));
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(chunk => Buffer.byteLength(chunk, 'utf8') <= 450));
});

test('requests complete translations and rejects meta-commentary', () => {
  const messages = handler._test.buildMessages({
    title: 'Original title', text: 'A complete source article.', source: 'Publisher', language: 'en', mode: 'translation'
  });
  assert.match(messages[1].content, /Traduci integralmente/);
  assert.match(messages[1].content, /Non riassumere/);
  assert.throws(
    () => handler._test.validateGenerated({ title: 'Titolo', body: 'La notizia non è ben approfondita.' }, 'Testo fonte '.repeat(120), 'summary'),
    /metacommenti/
  );
});

test('numeric validation accepts localized punctuation and percent signs', () => {
  assert.deepEqual(
    [...handler._test.numericTokens('93 percent, 8.79 million and 100,000 people')],
    [...handler._test.numericTokens('93%, 8,79 milioni e 100.000 persone')]
  );
  assert.deepEqual(
    [...handler._test.numericTokens('list 1 of 4, then 93% and 2026')],
    ['93', '2026']
  );
});
