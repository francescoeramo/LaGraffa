# 🗞️ LaGraffa

LaGraffa è una rassegna di notizie italiane e internazionali aggiornata ogni ora. Aggrega feed RSS pubblici, mostra anteprime attribuite alle testate e rimanda sempre all’articolo originale. Vercel serve il sito statico e l’API server-side per traduzioni e sintesi AI.

**[Apri LaGraffa](https://lagraffa.vercel.app/)** · Italia e mondo · Conflitti · Tecnologia · Economia

Una rassegna, più prospettive: le notizie restano collegate alle fonti originali e gli strumenti di lettura sono disponibili direttamente nel browser.

## Fonti e copertura

La selezione comprende testate italiane e internazionali. Per ampliare la copertura geografica sono configurati anche The Japan Times e CNA per l’Asia, Africanews e Le Monde Afrique per l’Africa, e Middle East Eye per il Medio Oriente. Le fonti possono temporaneamente non essere raggiungibili: il riepilogo nell’interfaccia segnala quelle che non hanno risposto. La disponibilità di un feed non garantisce che ogni articolo superi i filtri editoriali o che il testo completo sia accessibile.

## Funzioni

- categorie Italia, Mondo, Conflitti, Tecnologia ed Economia, oltre alle raccolte locali Preferiti e Leggi dopo;
- notizie trasversali visibili in più sezioni pertinenti, senza duplicati nella panoramica, e segnalazione di altre testate sullo stesso tema;
- ricerca testuale, filtro per fonte e ordinamento per data o rilevanza;
- preferiti, articoli letti, coda “Leggi dopo” e preferenze del lettore (dimensione testo e carattere) salvati solo nel browser;
- indicatore dell’ultimo aggiornamento, stima dei minuti di lettura e avviso quando i dati diventano obsoleti;
- link diretti e condivisibili alle singole notizie e navigazione tra articoli nel lettore;
- anteprime compatte nella home, testo esteso caricato progressivamente da `news.json` nel lettore e cache offline PWA per consultare l’ultima rassegna disponibile;
- sintesi approfondita per le notizie italiane o traduzione integrale per quelle straniere, sempre su richiesta e con rimando esplicito alla fonte.

## Criteri editoriali

La selezione conserva prima la freschezza e poi considera pertinenza e priorità delle fonti italiane. Tra gli editori configurati ci sono anche Facta, Internazionale, Limes e Pagella Politica. Ogni testata ha un limite per categoria. URL canonici, similarità del testo e filtri tematici riducono duplicati, offerte commerciali, gossip e contenuti fuori linea.

I feed generalisti vengono classificati dal contenuto; quelli verticali conservano la propria sezione. Una notizia può comparire anche in altre sezioni quando titolo e sintesi indicano temi pertinenti. La classificazione è automatica e può richiedere correzioni. La pipeline prova a estrarre il testo leggibile dalla pagina pubblica dell’editore, senza aggirare blocchi o paywall. La home ne mostra soltanto un’anteprima di massimo 560 caratteri; il testo esteso compare nel lettore dopo il clic. Se la pagina non è accessibile, resta la sintesi del feed, purché sia abbastanza informativa: gli elementi troppo corti vengono esclusi. Per gli editori di analisi richiesti la finestra arriva a sette giorni, così le pubblicazioni meno frequenti non spariscono dalla rassegna. Gli ID derivano dall’URL o dal GUID del feed, quindi preferiti e letture restano associati alla stessa notizia dopo gli aggiornamenti.

Le fonti configurate si trovano in `scripts/fetch_news.py`. Gli URL non più pubblicati o non accessibili in modo affidabile non vengono mantenuti solo per aumentarne il numero.

## Aggiornamento feed

Il workflow `.github/workflows/fetch_news.yml` esegue `scripts/fetch_news.py` ogni ora. Ogni richiesta usa timeout, user-agent identificabile e controllo dello stato HTTP. Il file esistente non viene sovrascritto se la raccolta produce meno della soglia minima di articoli.

Feed e pagine degli articoli condividono il downloader: ogni redirect viene verificato contro i domini dell’editore e gli indirizzi pubblici; il corpo decodificato è limitato a 5 MB prima del parsing. Risposte rifiutate o fallite vengono chiuse e la raccolta prosegue con le altre fonti.

I collegamenti pubblicati devono appartenere ai domini configurati per la testata. Ogni download viene eseguito in un processo separato, terminato allo scadere del budget anche se DNS o lettura rimangono bloccati. Le risoluzioni usate dal trasporto vengono controllate al momento della connessione; sono consentiti solo indirizzi pubblici. I proxy ereditati dall'ambiente sono disabilitati, mentre la verifica del certificato HTTPS resta attiva.

`news.js` include data di generazione, numero di fonti raggiunte, nomi delle fonti fallite e metadati compatti delle notizie, mentre il testo esteso resta in `news.json` e viene caricato progressivamente dal lettore. L’interfaccia mostra questi dati e segnala ritardi superiori alle soglie previste. Il pulsante verifica i dati già pubblicati e avvia la raccolta con `POST /api/refresh`, quindi segue lo stato del workflow e attende un timestamp più recente in `news.json` prima di ricaricare la pagina. I collegamenti agli articoli vengono conservati. L’attesa termina dopo 20 minuti con un messaggio in caso di ritardo.

Su Vercel serve `GITHUB_REFRESH_TOKEN` come variabile sensibile solo in produzione: token fine-grained limitato a LaGraffa con Actions read/write. Repository, workflow e branch sono fissati sul server. L’API controlla l’origine e riutilizza le raccolte attive; la cronologia GitHub limita gli avvii a uno ogni 30 minuti. Un lock in memoria copre le richieste simultanee nella stessa istanza. Tra istanze resta una breve finestra prima che GitHub mostri il dispatch: la concorrenza del workflow e il controllo del timestamp, dopo il checkout aggiornato di `main`, impediscono raccolte manuali duplicate in quella finestra. Gli aggiornamenti programmati continuano ogni ora al minuto 17 (compatibilmente con la schedulazione GitHub).

## Sintesi AI e sicurezza

L’API accetta esclusivamente l’ID di una notizia presente nel `news.json` generato, sia via `GET /api/ai?id=...&v=...` (cacheable al bordo CDN Vercel sulle risposte valide) sia via `POST /api/ai`. Titolo, fonte e testo vengono letti lato server, senza valutare JavaScript e impedendo l’uso dell’endpoint con testo arbitrario. Le traduzioni brevi usano DeepL API Free quando `DEEPL_API_KEY` è configurata, altrimenti MyMemory (con supporto opzionale a `MYMEMORY_EMAIL` per estendere la quota gratuita giornaliera); in questo percorso Groq non viene chiamato. Gli articoli lunghi e le sintesi approfondite continuano a usare Groq, con troncamento per paragrafi sulle sintesi estese e traduzione sequenziale a blocchi sugli articoli stranieri lunghi per restare entro i limiti di token al minuto del piano gratuito. L’output viene rifiutato se è troppo breve, perde troppi dati numerici o contiene metacommenti. Sono inoltre presenti controllo same-origin, validazione stretta dei parametri, rate limiting per IP, timeout dei provider e istruzioni contro prompt injection.

Il modello primario configurato è `openai/gpt-oss-120b` tramite Groq (ragionamento basso e risposta JSON), con fallback automatico su `qwen/qwen3.8-27b` e `openai/gpt-oss-20b` in caso di saturazione delle quote. Usa la stessa `GROQ_API_KEY`; non richiede una chiave OpenAI. Tutti i modelli indicati rientrano nel piano gratuito Groq entro le quote dell’organizzazione; il modello non rende gratuito un eventuale account già a pagamento. Le sintesi sono automatiche e possono sbagliare; l’articolo originale resta la fonte autorevole.

Il limite di 10 richieste per IP ogni 15 minuti è locale a ciascuna istanza della funzione. Non garantisce un budget globale fra istanze o riavvii: prima di affidargli il controllo dei costi, verificare limiti condivisi al bordo o presso il provider. Le intestazioni di origine non autenticano un client non-browser.

I caratteri tipografici (`Newsreader` e `Inter`) sono serviti direttamente dallo stesso dominio senza richieste verso terze parti, rispettando la Content Security Policy stretta. Il Service Worker (`sw.js`) mantiene offline la shell statica e l’ultimo snapshot pubblico senza intercettare le API dinamiche né le richieste `no-store`.

L’audit del 19 ottobre 2026 e i suoi limiti sono riassunti in `SECURITY-AUDIT-2026-10-19.md`.

## Autore e progetto

LaGraffa è un progetto di Francesco Eramo ed è disponibile su [lagraffa.vercel.app](https://lagraffa.vercel.app/). Segnalazioni, rettifiche e richieste di rimozione possono essere aperte nella sezione Issues del repository.
