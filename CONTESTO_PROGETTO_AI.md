# LaGraffa — contesto completo per una nuova AI

> Documento di handoff operativo. Consegnare questo file a un'altra AI insieme al repository, oppure incollarlo all'inizio di una nuova chat. Le informazioni sullo stato corrente sono uno snapshot del **5 dicembre 2026**: prima di modificare, pubblicare o descrivere come attuali feed, dipendenze, workflow, provider e produzione, verificarli nuovamente.

## 1. Istruzioni iniziali per l'AI

Stai lavorando su **LaGraffa**, una rassegna di notizie italiane e internazionali creata da Francesco Eramo. Prima di intervenire:

1. leggi questo documento e `README.md`;
2. esegui `git status --short --branch` e non sovrascrivere modifiche già presenti dell'utente;
3. ispeziona i file direttamente coinvolti, senza assumere che questo snapshot sia ancora aggiornato;
4. non leggere, stampare, committare o riportare il contenuto di `.env`;
5. non modificare manualmente `news.js`, `news.json` o il parametro `news.js?t=...` in `index.html`: sono generati dalla pipeline;
6. dopo ogni intervento esegui i controlli indicati nella sezione 12;
7. per azioni esterne o potenzialmente distruttive — push, merge, cancellazione di branch, deploy, modifica di variabili o domini — verifica prima target, autenticazione e stato corrente, e agisci solo se richiesto;
8. non dichiarare risolto o pubblicato qualcosa senza una verifica proporzionata: test locali per il codice, stato del workflow per GitHub Actions e risposta HTTP/DOM reale per la produzione.

## 2. Identità, obiettivo e vincoli editoriali

- **Nome:** LaGraffa.
- **Repository GitHub:** `https://github.com/francescoeramo/LaGraffa`.
- **URL pubblico configurato:** `https://lagraffa.vercel.app/` — il dominio corretto è senza trattino.
- **Autore:** Francesco Eramo.
- **Lingua principale dell'interfaccia:** italiano.
- **Scopo:** aggregare feed RSS pubblici, selezionare contenuti informativi, mostrare anteprime attribuite e rimandare sempre all'articolo originale.
- **Categorie pubbliche:** Italia, Mondo, Conflitti, Tecnologia, Economia, più le raccolte locali Preferiti e Leggi dopo.
- **Principio editoriale:** freschezza prima, poi pertinenza e priorità delle fonti italiane, mantenendo varietà tra editori.
- **Fonte autorevole:** l'articolo originale, non la sintesi del feed e non l'elaborazione AI.
- **Estrazione:** si usa solo testo accessibile dalla pagina pubblica dell'editore; non si aggirano blocchi o paywall.
- **Contenuti esclusi:** offerte, promozioni, gossip, consumer news poco pertinenti e duplicati.
- **Crediti media:** se foto o video non vengono ripubblicati, rimuovere dalla pipeline i relativi credit tecnici; preservare invece le normali frasi giornalistiche che parlano di fotografie o video.

Decisioni di prodotto da non invertire senza una richiesta esplicita:

- usare ovunque `https://lagraffa.vercel.app`, senza `-`, inclusi canonical, Open Graph, sitemap, robots, documentazione e user-agent;
- mantenere nel footer “Un progetto di Francesco Eramo” e il collegamento GitHub con icona;
- non reintrodurre la vecchia sezione “Metodo Editoriale” nel footer;
- mantenere il README pubblico descrittivo e trasparente, senza trasformarlo in una guida estesa per clonare, testare e distribuire autonomamente il progetto;
- non presentare le elaborazioni AI come verità o sostituti della fonte.

## 3. Stato del repository allo snapshot

- **Percorso locale:** `/home/fra/Projects/LaGraffa/webAppNotizie`.
- **Remote `origin`:** `https://github.com/francescoeramo/LaGraffa.git`.
- **Branch:** `main`.
- **Commit precedente rilevante su `origin/main` prima del lavoro di Fase 4:** `3a5371e` — `feat(ui): restyling editoriale, font self-hosted, Reader View e privacy aggiornata`.
- **Snapshot dati:** `news.json` conteneva 66 articoli da 26 fonti configurate. Questo numero cambia a ogni raccolta.

Il file `.env` e l'ambiente `.venv/` possono esistere localmente ma sono ignorati da Git. Non considerarli parte distribuibile del progetto.

## 4. Stack e architettura

Il progetto non usa framework frontend o bundler (`package.json` dichiara solo `engines.node: 26.x` insieme a `.node-version`).

- **Frontend:** HTML, CSS e JavaScript vanilla (`index.html`, `theme-init.js`, `style.css`, `app.js`, `refresh.js`, `sw.js`, font variable `.woff2` self-hosted in `fonts/`).
- **Dati client:** `news.js`, caricato come script statico leggero contenente `NEWS` (metadati, `preview`, `summary`, `body_hash`, `reading_time`, `is_analysis`, `related_sources`), `FEED_META`, `RSS_SOURCES` e `NEWS_TIMESTAMP`.
- **Dati server e lazy body:** `news.json`, JSON rigoroso letto da `/api/ai` server-side e caricato progressivamente in background/on-demand dal lettore `app.js` per il testo esteso (`body`).
- **Pipeline editoriale:** Python 3.12 (`requirements.txt`: `feedparser`, `requests`, `trafilatura`).
- **API serverless:** CommonJS Node.js 26 LTS in `api/ai.js` e `api/refresh.js` su Vercel.
- **Hosting:** Vercel per file statici, font locali e funzioni `/api/ai`, `/api/refresh`.
- **Automazione:** GitHub Actions per qualità e aggiornamento orario/manuale dei feed.

Flusso principale:

```text
Feed RSS pubblici
       |
       v
scripts/fetch_news.py
  - scarica in parallelo e classifica
  - filtra, deduplica e allega related_sources
  - prova a estrarre testo pubblico
  - salta riscrittura se invariato (< 75 min)
       |
       +--> news.js ----> index.html + app.js (+ lazy news.json) ----> browser + sw.js
       |
       +--> news.json --> api/ai.js --> DeepL / MyMemory / Groq (con cache CDN su GET)
                              ^
                              |
                 GET /api/ai?id=...&v=... dal browser
```

## 5. Mappa dei file

| File | Responsabilità | Note operative |
|---|---|---|
| `index.html` | Struttura della home, preload font, SEO/social metadata, barra categorie, prima pagina 2 colonne, modale lettore, footer | Il parametro cache-busting `news.js?t=...` viene aggiornato dalla pipeline |
| `theme-init.js` | Applica `data-theme` e `theme-color` prima del primo paint | Rispetta `script-src 'self'` (nessuno script inline) |
| `style.css` | Palette Warm Paper/Charcoal, `@font-face` locali (`Newsreader` + `Inter`), scala 4px, modale flex, accessibilità visiva | Nessuna risorsa esterna; CSP consente solo stili/font locali |
| `fonts/*.woff2` | Font variable self-hosted `Newsreader` e `Inter` (`latin`, `latin-ext`) | Cache immutabile configurata in `vercel.json` |
| `app.js` | Stato UI, filtri, ricerca, ordinamento, preferiti, letti, Leggi dopo, Reader View, lazy `news.json`, chiamate `GET /api/ai`, registrazione `sw.js` | Contenuti dinamici inseriti con escaping o `textContent`; URL validati `https:` |
| `refresh.js` | Aggiornamento manuale dalla testata via `/news.json` e `/api/refresh` | Preserva `#article=<id>` al reload |
| `sw.js` | Service Worker PWA offline (`lagraffa-static-v1`, `lagraffa-data-v1`) | Non intercetta `/api/*`, richieste non-GET, cross-origin o `no-store` |
| `news.js` | Indice leggero destinato al browser (senza `body` integrale) | **Generato automaticamente; non modificare a mano** |
| `news.json` | Dataset completo destinato a `/api/ai` e al caricamento lazy nel lettore | **Generato automaticamente; non modificare a mano** |
| `scripts/fetch_news.py` | Fonti RSS, fetch parallelo, selezione editoriale, SSRF guard, estrazione, metadati e generazione dataset | È la fonte di verità per feed, categorie e regole di raccolta |
| `scripts/check_refresh_cooldown.py` | Cooldown 30 minuti su `workflow_dispatch` dentro `fetch_news.yml` | Evita raccolte manuali ravvicinate |
| `api/ai.js` | Endpoint Vercel `GET`/`POST` per sintesi e traduzioni | Accetta solo un ID presente in `news.json`; fallback multi-modello Groq e cache CDN su `GET 200` |
| `api/refresh.js` | Endpoint Vercel `GET`/`POST` per avviare/monitorare `fetch_news.yml` | Usa `GITHUB_REFRESH_TOKEN`; cooldown 30 minuti |
| `tests/test_fetch_news.py`, `tests/test_download_security.py`, `tests/test_refresh_cooldown.py` | Test pipeline, SSRF/download, cooldown e skip | Suite Python `unittest` |
| `tests/test_api.js`, `tests/test_refresh.js`, `tests/test_refresh_ui.js`, `tests/test_sw_and_lazy.js` | Test API AI, API refresh, UI refresh, lazy-loading e Service Worker | Usa il test runner Node integrato (`node tests/...`) |
| `privacy.html` | Informativa privacy e note legali | `noindex,follow`; aggiornata al 5 dicembre 2026 |
| `vercel.json` | Durata funzioni (`api/ai.js` 60s, `api/refresh.js` 30s), header sicurezza, CSP (`worker-src 'self'`), cache `/fonts/` e `/sw.js` | `/api/refresh` `no-store`; dati e `sw.js` `must-revalidate` |
| `.github/workflows/fetch_news.yml` | Raccolta oraria (`17 * * * *`), test, generazione e commit con retry push | Scrive direttamente su `main` con il bot |
| `.github/workflows/quality.yml` | Test su pull request e push a `main` | Node 26 LTS + Python 3.12 |
| `.github/dependabot.yml` | Aggiornamenti settimanali pip e GitHub Actions | Massimo 5 PR aperte per ecosistema |
| `.env.example`, `.node-version`, `package.json`, `requirements.txt` | Configurazione variabili e runtime | Non contiene chiavi reali |
| `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `og.png`, `robots.txt`, `sitemap.xml` | Installabilità PWA, icone, social preview e indicizzazione | Mantengono il dominio `https://lagraffa.vercel.app` |

## 6. Funzionamento del frontend

`app.js` legge l'array globale `NEWS` (metadati compatti), applica un ulteriore filtro prudenziale contro contenuti promozionali e carica in idle/on-demand `news.json` per i corpi completi (`fullBodies`). Gestisce:

- barra categorie desktop/mobile scorrevole orizzontalmente con contatori su Preferiti e Leggi dopo;
- ricerca su titolo, sommario e fonte, filtro per editore, ordinamento per data o rilevanza;
- prima pagina a 2 colonne (notizia di apertura + fino a 3 spalla in "In breve") e card feature sugli approfondimenti;
- Reader View modale (`A−`/`A+`, `Serif`/`Sans`, barra progresso lettura, skeleton AI, banner trasparenza, altre fonti cross-publisher, navigazione `←`/`→`);
- URL condivisibili nel formato `#article=<id>`;
- aggiornamento dei tempi relativi ogni minuto e avvisi quando il feed è in ritardo o alcune fonti sono fallite;
- tema chiaro/scuro applicato senza flash via `theme-init.js`;
- focus trap, chiusura con Escape, ritorno del focus e attributi ARIA della modale.

Stato salvato soltanto nel browser tramite `localStorage`:

- `lagraffaFavoritesV2` — preferiti;
- `lagraffaReadLaterV2` — Leggi dopo;
- `lagraffaReadV2` — articoli letti;
- `lagraffaTheme` — tema;
- `lagraffaReaderPrefsV1` — dimensione testo e carattere nel lettore;
- `lagraffa-ai-v5-<id>-<hash>` — cache locale LRU (max 30 voci) della sintesi/traduzione AI, slegata da `NEWS_TIMESTAMP`.

Gli ID ammessi sono hash esadecimali di 20 caratteri e sono stabili rispetto all'URL/GUID, così preferiti e letture sopravvivono agli aggiornamenti. Non cambiare l'algoritmo degli ID senza pianificare una migrazione o accettare la perdita delle associazioni locali.

Il pulsante di aggiornamento verifica prima `news.json` e, se necessario, avvia la raccolta remota tramite `POST /api/refresh` seguendo lo stato del workflow (cooldown 30 minuti).

## 7. Pipeline RSS e selezione editoriale

### Fonti configurate allo snapshot

- Italia/politica e società: ANSA, AGI, Facta, Pagella Politica, Valigia Blu.
- Mondo/geopolitica: Internazionale, Limes, BBC World, The Economist, El Pais.
- Conflitti: Al Jazeera.
- Tecnologia/AI: The Verge, Wired IT, TechCrunch, Il Post Tech.
- Economia: Il Sole 24 Ore, Bloomberg Tech, Financial Times, The Economist Ec.

Gli URL completi e i domini permessi sono definiti in `RSS_SOURCES` e `PUBLISHER_DOMAINS` dentro `scripts/fetch_news.py`. Non aggiungere una fonte se feed e dominio pubblico non sono realmente accessibili e affidabili.

### Regole importanti

- Legge fino a 40 elementi per feed.
- Finestra normale: 48 ore.
- Finestra per Facta, Internazionale, Limes e Pagella Politica: 168 ore.
- Massimo 20 articoli per categoria e 3 per fonte in ciascuna categoria.
- Soglia minima complessiva: 10 articoli; sotto questa soglia la pipeline fallisce e preserva il dataset esistente.
- Preview: obiettivo minimo 280 caratteri, massimo rigido 560; elementi non arricchiti con preview sotto 220 caratteri vengono scartati.
- Testo articolo: massimo 50.000 caratteri.
- Estrazione parallela: 6 worker.
- Download HTML: massimo 5 MB, massimo 5 redirect, timeout connessione/lettura 5/20 secondi.
- User-agent identificabile: `LaGraffa/1.0 (+https://lagraffa.vercel.app)`.

### Sicurezza della raccolta

La pipeline canonicalizza gli URL, rimuove tracking e frammenti, rifiuta schemi non HTTP(S), credenziali negli URL, localhost, indirizzi privati/non globali e redirect fuori dai domini dell'editore. Questa è una difesa SSRF: non indebolirla per far passare un singolo feed.

### Classificazione e qualità

- I feed verticali restano nella loro categoria predefinita.
- I feed generalisti possono essere riclassificati in base a segnali forti.
- Regole specifiche impediscono che incidenti, incendi, eventi storici o metafore di guerra finiscano automaticamente in “Conflitti”.
- I duplicati sono riconosciuti tramite URL canonico e similarità dei token, con soglia più severa tra fonti diverse.
- Si scartano contenuti promozionali, gossip, sport e recensioni consumer non coerenti.
- Boilerplate, etichette di estrazione, titoli ripetuti, footer editoriali e credit di media non ripubblicati vengono rimossi.
- Se la pagina pubblica non fornisce testo sufficiente, si mantiene la sintesi RSS solo se abbastanza informativa.

### Output dati

`news.js` espone:

```js
var NEWS_TIMESTAMP = 1234567890;
const FEED_META = { /* stato raccolta */ };
const RSS_SOURCES = [ /* fonti */ ];
const NEWS = [ /* articoli */ ];
```

`news.json` usa questo schema concettuale:

```json
{
  "timestamp": 1234567890,
  "meta": {
    "successful_sources": 0,
    "failed_sources": [],
    "total_sources": 0,
    "total_articles": 0,
    "full_text_articles": 0
  },
  "articles": [
    {
      "id": "20-caratteri-hex",
      "cat": "politica-italiana",
      "title": "Titolo",
      "summary": "Sintesi RSS",
      "preview": "Anteprima fino a 560 caratteri",
      "body": "Testo feed o testo pubblico estratto",
      "content_status": "full oppure feed",
      "source": "Editore",
      "url": "https://...",
      "pub_ts": 1234567890,
      "published_at": "ISO-8601 oppure null",
      "language": "it, en o es",
      "score": 1
    }
  ]
}
```

## 8. API AI: contratto, provider e validazioni

Endpoint: `GET /api/ai?id=<20hex>&v=<8hex>` (cacheable su CDN Vercel su `200 OK`) e `POST /api/ai` (retrocompatibile).

Body `POST` consentito, senza campi aggiuntivi:

```json
{ "articleId": "356afa087879d288d9b5" }
```

L'API non accetta testo libero dal client. Cerca l'ID in `news.json`, legge server-side titolo, fonte e corpo, ripulisce il testo e sceglie il percorso:

- articolo straniero (`en`/`es`) fino a 1.400 caratteri: DeepL API Free se configurata, altrimenti MyMemory (con supporto opzionale a `MYMEMORY_EMAIL` via `de`); se DeepL fallisce prova MyMemory;
- articolo straniero più lungo e con `content_status: full`: traduzione integrale via Groq (chunking sequenziale a blocchi <= 7.000 caratteri, max 3 chunk, `max_completion_tokens: 3600`);
- articolo italiano con testo completo sufficiente: sintesi giornalistica approfondita via Groq (troncamento pulito a paragrafi max 15.000 caratteri, `max_completion_tokens: 2400`);
- testo o stato insufficienti: risposta 422, senza generazione approssimativa.

Provider e limiti allo snapshot:

- Groq endpoint compatibile OpenAI, catena fallback gratuita `openai/gpt-oss-120b` (`reasoning_effort: 'low'`) → `qwen/qwen3.8-27b` (`reasoning_effort: 'none'`) → `openai/gpt-oss-20b` (`reasoning_effort: 'low'`), temperatura 0;
- timeout Groq 22 secondi per singola chiamata;
- timeout provider breve 12 secondi;
- output massimo interno 40.000 caratteri;
- rate limit applicativo: 10 richieste per IP ogni 15 minuti;
- body HTTP massimo (`POST`): 1.024 byte;
- funzione Vercel: durata massima 60 secondi (`api/ai.js`), 30 secondi (`api/refresh.js`).

Variabili ambiente:

```dotenv
GROQ_API_KEY=...
DEEPL_API_KEY=...          # opzionale; DeepL API Free
MYMEMORY_EMAIL=...         # opzionale; eleva MyMemory gratuito da 5K a 50K char/giorno
GITHUB_REFRESH_TOKEN=...   # solo produzione; fine-grained Actions read/write su LaGraffa
```

Senza `GROQ_API_KEY`, le traduzioni brevi possono funzionare tramite DeepL/MyMemory, ma sintesi italiane e traduzioni lunghe restituiscono servizio non configurato. Le chiavi reali devono stare soltanto in `.env` locale o nelle variabili del progetto Vercel.

Difese API da preservare:

- solo `GET`/`POST` (`GET` con whitelist query `id`, `v` e nessun duplicato; `POST` `Content-Type: application/json`);
- origine HTTPS same-origin, inclusi controlli `Origin`, host e `Sec-Fetch-Site`;
- body `POST` con la sola proprietà `articleId`;
- ID esadecimale di 20 caratteri e lookup obbligatorio nel dataset;
- rate limit per IP e `Retry-After` su 429 (propagato anche da Groq su saturazione di tutti i modelli);
- `Cache-Control: no-store` su tutti gli errori e su `POST`; `s-maxage=86400` senza `X-RateLimit-Remaining` su `GET 200`;
- prompt che tratta il contenuto dell'articolo come non attendibile come istruzione;
- output JSON obbligatorio;
- rifiuto di output troppo corti, metacommenti e perdita eccessiva di valori numerici;
- nessuna esecuzione di `news.js`: il server legge `news.json` con `JSON.parse`.

Nota: il rate limit è in memoria nel singolo processo serverless; non è un limite globale distribuito tra tutte le istanze.

## 9. Sicurezza, privacy e aspetti legali

`vercel.json` applica CSP e header di sicurezza, tra cui HSTS, anti-framing, `nosniff`, referrer policy, COOP/CORP e Permissions Policy. La CSP (`worker-src 'self'`, `font-src 'self'`, `script-src 'self'`) permette risorse solo same-origin, immagini locali/data URI e nessun oggetto, frame o endpoint esterno dal browser. Le chiamate ai provider AI avvengono server-side.

Politica cache:

- `/api/refresh`: `Cache-Control: no-store`;
- `/api/ai`: `s-maxage=86400` su `GET 200`, `no-store` su `POST` e su tutti gli errori;
- `/fonts/*`: `public, max-age=31536000, immutable`;
- `news.js`, `news.json`, `sw.js`: `public, max-age=0, must-revalidate`.

Il sito non ha account, pubblicità, profilazione o cookie pubblicitari. Preferiti, letture, tema e cache AI restano nel browser. Quando l'utente richiede un'elaborazione, il testo pubblico dell'articolo viene inviato server-side a Groq, DeepL o MyMemory; i dati tecnici e l'IP possono essere trattati dalla piattaforma per funzionamento e sicurezza.

Se cambiano dati raccolti, local storage, provider, analytics, cookie, autenticazione o finalità, aggiornare anche `privacy.html` e la data “Ultimo aggiornamento”.

## 10. GitHub Actions, Dependabot e deploy

### Aggiornamento notizie

`.github/workflows/fetch_news.yml`:

- trigger cron `17 * * * *`, manuale `workflow_dispatch` e `push` sui percorsi rilevanti;
- controllo cooldown di 30 minuti su `workflow_dispatch` tramite `scripts/check_refresh_cooldown.py`;
- una sola esecuzione nel gruppo `fetch-rss-news`, senza cancellare quella in corso;
- runner Ubuntu, timeout job 20 minuti;
- Python 3.12 con cache pip (e Node 26 LTS su `push`);
- installazione requirements, test Python (e test Node su `push`), esecuzione della pipeline (con skip scrittura se dataset invariato e `< 75` min);
- commit di `news.js`, `news.json` e `index.html` solo se cambiano, con retry rebase/rigenerazione fino a 3 tentativi e push con `github-actions[bot]`;
- messaggio automatico: `chore: aggiornamento automatico notizie RSS [skip ci]`.

Poiché il workflow scrive direttamente su `main`, prima di cambiare la strategia Git o il workflow considerare collisioni con push contemporanei. Un errore “job was not acquired by Runner of type hosted” indica normalmente un problema di infrastruttura GitHub-hosted, non un bug di `fetch_news.py`: controllare stato del servizio e log prima di modificare codice.

### Qualità

`.github/workflows/quality.yml` gira su pull request e push a `main`, installa le dipendenze ed esegue test Python, sintassi JavaScript e suite API.

### Dependabot

Controlla ogni settimana dipendenze pip e GitHub Actions, con massimo cinque PR aperte per ecosistema. I branch `dependabot/...` sono temporanei e isolano gli aggiornamenti prima del merge. Se più PR partono dalla stessa base e confliggono, preservare l'unione delle versioni compatibili invece di scegliere un lato in blocco. Prima di cancellare branch, verificare che i commit siano contenuti in `main`.

### Vercel

Vercel serve la root come sito statico e riconosce `api/ai.js` e `api/refresh.js` come funzioni serverless. Il dominio configurato nei file è `lagraffa.vercel.app`. Prima di dichiarare un deploy riuscito verificare almeno:

1. deploy in stato Ready;
2. alias/dominio associato al progetto corretto;
3. risposta pubblica 200 della home e di `/privacy.html`;
4. caricamento reale di CSS, `news.js` e `app.js`;
5. assenza di errori console rilevanti;
6. chiamata `/api/ai` con un articolo adatto, se sono disponibili chiavi e il test è richiesto.

Non fidarsi soltanto dello stato del deploy o di un comando di ispezione dominio: verificare la risposta HTTP pubblica effettiva.

## 11. Sviluppo locale

Non c'è una fase di build. Per il solo frontend statico:

```bash
cd /home/fra/Projects/LaGraffa/webAppNotizie
python3 -m http.server 8000
```

Poi aprire `http://127.0.0.1:8000/`. Questo server non emula la funzione Vercel `/api/ai`.

Per preparare Python in un nuovo ambiente:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Per usare l'API localmente con il runtime Vercel, installare/avviare la Vercel CLI secondo l'ambiente disponibile e configurare le variabili in `.env`; non committare `.env`. Verificare la documentazione corrente della CLI prima di fissare comandi o opzioni in automazioni.

Per rigenerare realmente le notizie, operazione che usa la rete e modifica file tracciati:

```bash
.venv/bin/python scripts/fetch_news.py
```

Prima di eseguirla, controllare lo stato Git. Dopo l'esecuzione verificare quantità, fonti fallite, diff di `news.js`, `news.json` e `index.html`, e non committare automaticamente se l'utente ha chiesto soltanto una diagnosi.

## 12. Controlli obbligatori

Suite completa usata nello snapshot:

```bash
.venv/bin/python -m unittest discover -s tests -p 'test_*.py'
node --check theme-init.js && node --check app.js && node --check refresh.js && node --check sw.js && node --check api/ai.js && node --check api/refresh.js
node tests/test_api.js && node tests/test_refresh.js && node tests/test_refresh_ui.js && node tests/test_sw_and_lazy.js
python3 -m json.tool news.json >/dev/null
python3 -m json.tool vercel.json >/dev/null
git diff --check
```

Verifica dello snapshot **5 dicembre 2026**: fare riferimento al resoconto dell'ultima sessione (48 test Python + 17 test API AI + 6 test API refresh + 4 test UI refresh + test lazy/Service Worker).

Controlli aggiuntivi in base alla modifica:

- **UI/CSS/HTML:** avviare il sito, controllare desktop e mobile, tastiera, tema, filtri, modale e console;
- **pipeline:** eseguire test Python, poi una raccolta reale solo se autorizzata e verificare fonti/metadati/output;
- **API:** testare errori 400/403/415/422/429 e un successo senza stampare segreti;
- **privacy/sicurezza:** verificare CSP e header sul deploy reale;
- **workflow:** controllare YAML, log dell'esecuzione e commit prodotti;
- **deploy:** controllare URL pubblico e flusso end-to-end, non solo la build.

## 13. Rischi e limitazioni note

- Feed, URL degli editori e HTML delle pagine possono cambiare senza preavviso.
- L'estrazione può includere boilerplate o ripetizioni e va corretta in modo generale con test, non con modifiche manuali ai dataset generati.
- MyMemory è un fallback esterno con propri limiti; DeepL richiede una chiave; Groq è indispensabile per testi lunghi e sintesi.
- Le elaborazioni AI possono sbagliare: attribuzione e link originale devono restare visibili.
- Il rate limit in memoria può azzerarsi a un nuovo processo e non coordina istanze diverse.
- I test API usano il contenuto dello snapshot `news.json` per trovare almeno un articolo italiano completo e uno straniero breve; un dataset futuro molto diverso potrebbe richiedere fixture indipendenti.
- `news.json` contiene anche il testo usato dal server ed è un file statico pubblicabile; non inserirvi mai segreti o dati privati.
- La pipeline automatica committa dati su `main`, quindi può muovere il branch mentre un intervento locale è in corso.
- Il sito pubblico, i workflow e i provider sono stati descritti dai file e dallo storico del progetto; in questa sessione la verifica web diretta non è riuscita. Ricontrollarli live prima di considerarli attuali.

## 14. Metodo consigliato per modifiche future

1. Definire esattamente il comportamento richiesto e i file coinvolti.
2. Leggere implementazione, test e vincoli correlati.
3. Riprodurre il problema o creare un test che esponga il caso.
4. Fare la modifica minima coerente con l'architettura.
5. Non modificare output generati a mano.
6. Eseguire la suite completa e i controlli specifici.
7. Ispezionare `git diff --stat`, `git diff` e `git status`.
8. Separare chiaramente nel resoconto: modifiche fatte, test passati, verifiche esterne fatte e parti non verificate.
9. Committare, pushare o distribuire solo se richiesto, usando messaggi intenzionali e verificando il risultato remoto.

## 15. Prompt pronto per una nuova chat

Puoi accompagnare questo file con il seguente messaggio:

> Questo repository contiene LaGraffa. Leggi integralmente `CONTESTO_PROGETTO_AI.md` e `README.md`, poi controlla lo stato reale del repository prima di agire. Preserva le decisioni editoriali, di sicurezza, privacy e accessibilità descritte nel documento. Non leggere o esporre `.env`, non modificare manualmente i file dati generati e non eseguire push/deploy o altre azioni esterne se non richiesto. Se qualche informazione temporale è cambiata, usa lo stato corrente dei file e dei servizi e segnalalo. Alla fine riporta modifiche, test, verifiche esterne e qualsiasi parte rimasta non verificata.

